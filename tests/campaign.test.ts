import { beforeEach, describe, expect, it, vi } from "vitest";
import { DIFFICULTIES, DIFFICULTY_ORDER, LADDER, nextDifficulty, tuneOpponent } from "../src/ai/roster";
import { WARRIOR_ORDER } from "../src/progression/warriors";
import { FEATS, newlyEarned, type MatchStats } from "../src/progression/feats";

describe("campaign", () => {
  it("has valid, uniquely named opponents", () => {
    const names = new Set(LADDER.map((f) => f.name));
    expect(names.size).toBe(LADDER.length);
    for (const foe of LADDER) {
      expect(foe.warriorId === "none" || WARRIOR_ORDER.includes(foe.warriorId)).toBe(true);
      expect(foe.skill).toBeGreaterThan(0);
      expect(foe.skill).toBeLessThan(1);
      expect(foe.tapas).toBeGreaterThanOrEqual(0);
      expect(foe.tapas).toBeLessThanOrEqual(100);
    }
  });

  it("gets harder: skill and AI tier never decrease", () => {
    for (let i = 1; i < LADDER.length; i++) {
      expect(LADDER[i].skill).toBeGreaterThanOrEqual(LADDER[i - 1].skill);
      expect(LADDER[i].diff).toBeGreaterThanOrEqual(LADDER[i - 1].diff);
    }
  });

  it("gives later opponents warrior passives", () => {
    const withWarriors = LADDER.filter((f) => f.warriorId !== "none");
    expect(withWarriors.length).toBeGreaterThanOrEqual(5);
    expect(new Set(withWarriors.map((f) => f.warriorId)).size).toBe(withWarriors.length);
  });
});

describe("difficulty", () => {
  it("leaves Normal untouched", () => {
    for (const foe of LADDER) {
      expect(tuneOpponent(foe, "normal")).toEqual({ skill: foe.skill, tapas: foe.tapas });
    }
  });

  it("orders Easy < Normal < Hard for every opponent", () => {
    for (const foe of LADDER) {
      const easy = tuneOpponent(foe, "easy");
      const normal = tuneOpponent(foe, "normal");
      const hard = tuneOpponent(foe, "hard");
      expect(easy.skill).toBeLessThan(normal.skill);
      expect(hard.skill).toBeGreaterThan(normal.skill);
      expect(easy.tapas).toBeLessThanOrEqual(normal.tapas);
      expect(hard.tapas).toBeGreaterThanOrEqual(normal.tapas);
    }
  });

  it("keeps skill and Tapas in range", () => {
    for (const foe of LADDER) {
      for (const d of DIFFICULTY_ORDER) {
        const t = tuneOpponent(foe, d);
        expect(t.skill).toBeGreaterThanOrEqual(0.1);
        expect(t.skill).toBeLessThanOrEqual(0.99);
        expect(t.tapas).toBeGreaterThanOrEqual(0);
        expect(t.tapas).toBeLessThanOrEqual(100);
      }
    }
  });

  it("pays more Tapasya on harder settings and cycles through all three", () => {
    expect(DIFFICULTIES.easy.xp).toBeLessThan(DIFFICULTIES.normal.xp);
    expect(DIFFICULTIES.hard.xp).toBeGreaterThan(DIFFICULTIES.normal.xp);
    expect(nextDifficulty("easy")).toBe("normal");
    expect(nextDifficulty("normal")).toBe("hard");
    expect(nextDifficulty("hard")).toBe("easy");
  });
});

const KEY = "astra-profile-v2";

function stubStorage(initial?: unknown): Map<string, string> {
  const store = new Map<string, string>();
  if (initial !== undefined) store.set(KEY, JSON.stringify(initial));
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  return store;
}

async function load(initial?: unknown) {
  vi.resetModules();
  const store = stubStorage(initial);
  const mod = await import("../src/progression/profile");
  return { mod, store };
}

function stats(over: Partial<MatchStats> = {}): MatchStats {
  return {
    mode: "duel",
    won: true,
    ladder: 0,
    difficulty: "normal",
    damageTaken: 20,
    astraShots: 3,
    heads: 1,
    damage: 100,
    seconds: 90,
    ...over,
  };
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

describe("feats", () => {
  it("has unique ids and positive rewards", () => {
    expect(new Set(FEATS.map((f) => f.id)).size).toBe(FEATS.length);
    for (const f of FEATS) expect(f.xp).toBeGreaterThan(0);
  });

  it("awards Unbroken only for a duel won without damage", async () => {
    const { mod } = await load({ battlesWon: 1 });
    const p = mod.profile();
    const ids = (m: MatchStats) => newlyEarned(p, m).map((f) => f.id);
    expect(ids(stats({ damageTaken: 0 }))).toContain("unbroken");
    expect(ids(stats({ damageTaken: 1 }))).not.toContain("unbroken");
    expect(ids(stats({ damageTaken: 0, mode: "local" }))).not.toContain("unbroken");
    expect(ids(stats({ damageTaken: 0, won: false }))).not.toContain("unbroken");
  });

  it("awards Sadharan only past the second duel and with no astras", async () => {
    const { mod } = await load();
    const p = mod.profile();
    const ids = (m: MatchStats) => newlyEarned(p, m).map((f) => f.id);
    expect(ids(stats({ ladder: 2, astraShots: 0 }))).toContain("plain-bow");
    expect(ids(stats({ ladder: 1, astraShots: 0 }))).not.toContain("plain-bow");
    expect(ids(stats({ ladder: 2, astraShots: 1 }))).not.toContain("plain-bow");
  });

  it("requires Hard for the Hard feats", async () => {
    const { mod } = await load();
    const p = mod.profile();
    const last = LADDER.length - 1;
    const ids = (m: MatchStats) => newlyEarned(p, m).map((f) => f.id);
    expect(ids(stats({ difficulty: "hard" }))).toContain("hard-win");
    expect(ids(stats({ difficulty: "normal" }))).not.toContain("hard-win");
    expect(ids(stats({ difficulty: "hard", ladder: last }))).toContain("hard-campaign");
    expect(ids(stats({ difficulty: "hard", ladder: last - 1 }))).not.toContain("hard-campaign");
  });
});

describe("profile progression extras", () => {
  it("grants a feat once, with Tapasya, and reports it as a boon", async () => {
    const { mod } = await load();
    mod.recordMatch({ won: true, xp: 0, clashes: 0, stats: stats({ damageTaken: 0 }) });
    const p = mod.profile();
    expect(p.feats).toContain("first-blood");
    expect(p.feats).toContain("unbroken");
    const xp = p.tapasyaXP;
    expect(xp).toBeGreaterThanOrEqual(400);
    const boons = mod.takeBoons().filter((b) => b.kind === "feat").map((b) => b.id);
    expect(boons).toContain("unbroken");
    mod.recordMatch({ won: true, xp: 0, clashes: 0, stats: stats({ damageTaken: 0 }) });
    expect(mod.profile().feats.filter((f) => f === "unbroken")).toHaveLength(1);
  });

  it("only counts headshots, damage and clashes from real duels", async () => {
    const { mod } = await load();
    mod.recordMatch({ won: false, xp: 0, clashes: 3, stats: stats({ mode: "practice", heads: 9, damage: 500 }) });
    mod.recordMatch({ won: false, xp: 0, clashes: 3, stats: stats({ mode: "local", heads: 9, damage: 500 }) });
    let p = mod.profile();
    expect(p.totalHeadshots).toBe(0);
    expect(p.totalDamage).toBe(0);
    expect(p.astraClashes).toBe(0);
    mod.recordMatch({ won: false, xp: 0, clashes: 2, stats: stats({ heads: 4, damage: 120 }) });
    p = mod.profile();
    expect(p.totalHeadshots).toBe(4);
    expect(p.totalDamage).toBe(120);
    expect(p.astraClashes).toBe(2);
  });

  it("awards the tutorial feat once", async () => {
    const { mod } = await load();
    mod.completeTutorial();
    mod.completeTutorial();
    const p = mod.profile();
    expect(p.tutorialDone).toBe(true);
    expect(p.feats.filter((f) => f === "learner")).toHaveLength(1);
  });

  it("persists difficulty and rejects bad values on load", async () => {
    const a = await load();
    a.mod.setDifficulty("hard");
    expect(JSON.parse(a.store.get(KEY)!).difficulty).toBe("hard");
    const b = await load({ difficulty: "nightmare", rivalWarrior: "nobody", feats: ["bogus", "first-blood", "first-blood"] });
    expect(b.mod.profile().difficulty).toBe("normal");
    expect(b.mod.profile().rivalWarrior).toBe("none");
    expect(b.mod.profile().feats).toEqual(["first-blood"]);
  });

  it("limits the Pass & Play rival to unlocked warriors", async () => {
    const { mod } = await load();
    expect(mod.rivalChoices()).toEqual(["none", "arjuna"]);
    mod.setRival("karna");
    expect(mod.profile().rivalWarrior).toBe("none");
    mod.setRival("arjuna");
    expect(mod.profile().rivalWarrior).toBe("arjuna");
  });
});
