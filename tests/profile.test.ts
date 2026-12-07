import { beforeEach, describe, expect, it, vi } from "vitest";

const KEY = "astra-profile-v2";

function stubStorage(initial?: unknown): Map<string, string> {
  const store = new Map<string, string>();
  if (initial !== undefined) store.set(KEY, typeof initial === "string" ? initial : JSON.stringify(initial));
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  return store;
}

// The profile module keeps a module-level cache, so load a fresh copy per test.
async function load(initial?: unknown) {
  vi.resetModules();
  const store = stubStorage(initial);
  const mod = await import("../src/progression/profile");
  return { mod, store };
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

describe("profile", () => {
  it("starts fresh with Arjuna and the basic arrow only", async () => {
    const { mod } = await load();
    const p = mod.profile();
    expect(p.unlockedWarriors).toEqual(["arjuna"]);
    expect(p.unlockedAstras).toEqual(["basic"]);
    expect(p.ladderCleared).toBe(0);
    expect(mod.hotbarAstras()).toEqual(["basic"]);
  });

  it("sanitizes corrupt saves", async () => {
    const { mod } = await load({
      battlesWon: -5,
      tapasyaXP: "lots",
      ladderCleared: 2.7,
      unlockedWarriors: ["arjuna", "not-a-warrior"],
      unlockedAstras: ["basic", "bogus"],
      selectedWarrior: "nobody",
      equippedLoadout: ["basic", "bogus", null, null, null],
    });
    const p = mod.profile();
    expect(p.battlesWon).toBe(0);
    expect(p.tapasyaXP).toBe(0);
    expect(p.ladderCleared).toBe(2);
    expect(p.unlockedWarriors).toEqual(["arjuna"]);
    expect(p.unlockedAstras).toEqual(["basic"]);
    expect(p.selectedWarrior).toBe("arjuna");
    expect(p.equippedLoadout).toEqual([null, null, null, null, null]);
  });

  it("falls back to a fresh profile on invalid JSON", async () => {
    const { mod } = await load("{not json");
    expect(mod.profile().battlesWon).toBe(0);
  });

  it("unlocks content from wins and auto-equips new astras", async () => {
    const { mod } = await load({ battlesWon: 1 });
    const p = mod.profile();
    expect(p.unlockedAstras).toContain("agni");
    expect(p.equippedLoadout).toContain("agni");
  });

  it("unlocks from active minutes as well as wins", async () => {
    const { mod } = await load({ totalPlaytimeSeconds: 4 * 60 });
    expect(mod.profile().unlockedAstras).toContain("agni");
  });

  it("buys an unlock with Tapasya and refuses when short", async () => {
    const { mod } = await load({ tapasyaXP: 100 });
    const rule = mod.astraRule("agni");
    expect(mod.spendUnlock(rule)).toBe(false);
    expect(mod.profile().tapasyaXP).toBe(100);
    mod.profile().tapasyaXP = rule.xp + 10;
    expect(mod.spendUnlock(rule)).toBe(true);
    expect(mod.profile().tapasyaXP).toBe(10);
    expect(mod.profile().unlockedAstras).toContain("agni");
    expect(mod.spendUnlock(rule)).toBe(false);
  });

  it("only allows equipping unlocked astras, one slot each", async () => {
    const { mod } = await load({ unlockedAstras: ["basic", "agni", "varuna"] });
    mod.setLoadoutSlot(0, "agni");
    mod.setLoadoutSlot(1, "agni");
    expect(mod.profile().equippedLoadout.filter((s) => s === "agni")).toHaveLength(1);
    mod.setLoadoutSlot(2, "brahma");
    expect(mod.profile().equippedLoadout).not.toContain("brahma");
  });

  it("records a match and persists it", async () => {
    const { mod, store } = await load();
    const xp = mod.recordMatch({ won: true, xp: 120.4, clashes: 2 });
    expect(xp).toBe(120);
    const saved = JSON.parse(store.get(KEY)!);
    // 120 from the match plus 100 for the First Blood feat the first win earns.
    expect(saved).toMatchObject({ battlesWon: 1, totalMatches: 1, tapasyaXP: 220, astraClashes: 2 });
    expect(saved.feats).toEqual(["first-blood"]);
  });

  it("never lowers the ladder", async () => {
    const { mod } = await load();
    mod.recordLadderClear(2);
    expect(mod.profile().ladderCleared).toBe(3);
    mod.recordLadderClear(0);
    expect(mod.profile().ladderCleared).toBe(3);
  });

  it("describes sealed content using duels and active minutes", async () => {
    const { mod } = await load();
    expect(mod.sealedHint({ id: "x", name: "x", wins: 1, minutes: 0, xp: 0, kind: "astra" })).toBe("Win 1 duel to awaken");
    expect(mod.sealedHint({ id: "x", name: "x", wins: 4, minutes: 12, xp: 0, kind: "astra" })).toContain("active minutes");
  });

  it("isolates blessed astras per warrior until each warrior attains them via their own tapas", async () => {
    const { mod } = await load({
      unlockedWarriors: ["arjuna", "karna"],
      selectedWarrior: "arjuna",
      tapasyaXP: 5000,
    });
    expect(mod.spendUnlock(mod.astraRule("garuda"))).toBe(true);
    expect(mod.astraUnlocked("garuda", "arjuna")).toBe(true);
    expect(mod.blessedAstras("arjuna")).toContain("garuda");
    // Switching to Karna: Karna has NOT attained Garudastra yet!
    mod.setWarrior("karna");
    expect(mod.astraUnlocked("garuda", "karna")).toBe(false);
    expect(mod.blessedAstras("karna")).toEqual(["basic"]);
    expect(mod.profile().equippedLoadout).not.toContain("garuda");
    // Once Karna attains Garudastra via his own Tapasya, he can invoke it too.
    expect(mod.spendUnlock(mod.astraRule("garuda"))).toBe(true);
    expect(mod.astraUnlocked("garuda", "karna")).toBe(true);
  });
});
