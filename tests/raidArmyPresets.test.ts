import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  PRESET_SLOTS, clearPreset, emptyPresets, fitPreset, loadMessage, presetHousing, presetSummary, sanitizePresets, savePreset,
} from "../src/raid/armyPresets";
import {
  RaidBattle, bankCommanderDuel, bankRaid, buyUpgrade, freshProgress, loadRaidProgress, parseProgress, saveRaidProgress,
} from "../src/raid/engine";
import { TROOP_ORDER, armyHousing, troopUnlocked, type TroopId } from "../src/raid/model";

const KEY = "astra_raid_v1";
const EMPTY = [null, null, null];
let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("raid army preset slots", () => {
  it("saves, overwrites and clears through storage", () => {
    const p = freshProgress();
    expect(savePreset(p.armyPresets, 1, { padati: 5, gaja: 1, vanara: 0 })).toBe(true);
    expect(saveRaidProgress(p)).toBe(true);
    expect(loadRaidProgress().armyPresets).toEqual([null, { padati: 5, gaja: 1 }, null]);

    const q = loadRaidProgress();
    expect(savePreset(q.armyPresets, 1, { vanara: 3 })).toBe(true);
    saveRaidProgress(q);
    expect(loadRaidProgress().armyPresets).toEqual([null, { vanara: 3 }, null]);

    expect(clearPreset(q.armyPresets, 1)).toBe(true);
    expect(clearPreset(q.armyPresets, 1)).toBe(false);
    saveRaidProgress(q);
    expect(loadRaidProgress().armyPresets).toEqual(EMPTY);
  });

  it("copies the army, and refuses an empty army or a bad slot", () => {
    const slots = emptyPresets();
    const army = { padati: 5 };
    savePreset(slots, 0, army);
    army.padati = 9;
    expect(slots[0]).toEqual({ padati: 5 });
    expect(savePreset(slots, 0, { padati: 0 })).toBe(false);
    for (const bad of [-1, 0.5, NaN, PRESET_SLOTS]) {
      expect(savePreset(slots, bad, army)).toBe(false);
      expect(clearPreset(slots, bad)).toBe(false);
    }
    expect(slots).toEqual([{ padati: 5 }, null, null]);
  });

  it("reports when storage is unavailable", () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => { throw new Error("full"); } });
    expect(saveRaidProgress(freshProgress())).toBe(false);
  });
});

describe("raid army presets and other progress", () => {
  const old = {
    stars: [3, 2, 1, 0, 0, 0, 0, 0, 0, 0], gold: 1234, grain: 567, levels: { ...freshProgress().levels, gaja: 3 },
    guided: true, tips: ["slope", "moat"], duelsWon: [true, ...Array.from({ length: 9 }, () => false)],
  };

  it("loads saves from before presets with everything intact", () => {
    expect(parseProgress(JSON.stringify(old))).toEqual({ ...old, armyPresets: EMPTY });
    expect(parseProgress(null).armyPresets).toEqual(EMPTY);
    expect(parseProgress("not json").armyPresets).toEqual(EMPTY);
  });

  it("saving a preset keeps progress, and later progress saves keep the preset", () => {
    store.set(KEY, JSON.stringify(old));
    const p = loadRaidProgress();
    savePreset(p.armyPresets, 2, { padati: 4 });
    saveRaidProgress(p);
    expect(loadRaidProgress()).toEqual({ ...old, armyPresets: [null, null, { padati: 4 }] });

    const steps: ((q: ReturnType<typeof loadRaidProgress>) => void)[] = [
      (q) => bankRaid(q, 3, 2, 5000, 5000),
      (q) => q.tips.push("kantaka"),
      (q) => (q.guided = true),
      (q) => expect(buyUpgrade(q, "padati")).toBe(true),
      (q) => expect(bankCommanderDuel(q, 1)).toBe(true),
    ];
    for (const step of steps) {
      const q = loadRaidProgress();
      step(q);
      saveRaidProgress(q);
      expect(loadRaidProgress().armyPresets).toEqual([null, null, { padati: 4 }]);
    }
  });

  it("ignores corrupt preset data without touching progress", () => {
    for (const junk of [null, 7, "x", true, {}, { 0: { padati: 1 } }, [1, "a", []], [[5], null, { nope: 3 }]]) {
      expect(parseProgress(JSON.stringify({ ...old, armyPresets: junk }))).toEqual({ ...old, armyPresets: EMPTY });
    }
  });

  it("keeps only known troops with whole positive counts, in three slots", () => {
    expect(sanitizePresets([
      { padati: 3, gaja: -1, vanara: 1.5, garuda: "4", mantrika: null, narayani: 1e9, dragon: 5 },
      { padati: NaN, gaja: Infinity },
      { ashvarohi: 2 },
      { padati: 1 },
    ])).toEqual([{ padati: 3 }, null, { ashvarohi: 2 }]);
    expect(sanitizePresets([{ padati: 1 }])).toEqual([{ padati: 1 }, null, null]);
    expect(sanitizePresets(JSON.parse('[{"__proto__":{"padati":3},"constructor":2}]'))).toEqual(EMPTY);
  });
});

describe("loading a raid army preset into a durg", () => {
  it("restores a saved army exactly on the same durg", () => {
    const b = new RaidBattle(6);
    b.adjustArmy("padati", -1);
    b.adjustArmy("dhanurdhara", 1);
    const saved = { ...b.army };
    const slots = emptyPresets();
    savePreset(slots, 0, b.army);
    b.resetArmy();
    const fit = b.loadPreset(slots[0]!)!;
    expect(b.army).toEqual(saved);
    expect(loadMessage(0, fit)).toBe("Preset 1 loaded");
  });

  it("skips locked troops and says so", () => {
    const b = new RaidBattle(0);
    const fit = b.loadPreset({ padati: 4, garuda: 3 })!;
    expect(b.army.padati).toBe(4);
    expect(b.army.garuda).toBe(0);
    expect(armyHousing(b.army)).toBe(4);
    expect(loadMessage(1, fit)).toBe("Preset 2 loaded: 3 Garuda left out (locked)");
  });

  it("trims to the budget and keeps the preset's mix", () => {
    const b = new RaidBattle(0);
    const fit = b.loadPreset({ padati: 60, dhanurdhara: 30, gaja: 1, mahagaja: 2 })!;
    expect(armyHousing(b.army)).toBe(b.housingCap);
    expect(b.army.gaja).toBe(1);
    expect(b.army.padati).toBeGreaterThan(b.army.dhanurdhara);
    expect(b.army.dhanurdhara).toBeGreaterThan(0);
    expect(loadMessage(1, fit)).toBe("Preset 2 loaded: 2 Mahagaja left out (locked), trimmed to housing");
  });

  it("fits every late army and huge counts into every durg", () => {
    const huge = Object.fromEntries(TROOP_ORDER.map((id) => [id, 999])) as Record<TroopId, number>;
    for (let c = 0; c < 10; c++) {
      for (const preset of [huge, new RaidBattle(9).army]) {
        const b = new RaidBattle(c);
        b.loadPreset(preset);
        expect(armyHousing(b.army)).toBeLessThanOrEqual(b.housingCap);
        for (const id of TROOP_ORDER) {
          expect(Number.isInteger(b.army[id]) && b.army[id] >= 0 && b.army[id] <= (preset[id] ?? 0)).toBe(true);
          if (!troopUnlocked(c, id)) expect(b.army[id]).toBe(0);
        }
      }
    }
  });

  it("uses the Garuda Swarm bonus housing", () => {
    const plain = new RaidBattle(5);
    const swarm = new RaidBattle(5, undefined, undefined, undefined, "garuda");
    plain.loadPreset({ padati: 500 });
    swarm.loadPreset({ padati: 500 });
    expect(swarm.army.padati).toBe(plain.army.padati + 9);
  });

  it("keeps the garudas a swarm lends where garudas are locked", () => {
    const b = new RaidBattle(0, undefined, undefined, undefined, "garuda");
    const lent = { ...b.army };
    expect(loadMessage(0, b.loadPreset(lent)!)).toBe("Preset 1 loaded");
    expect(b.army).toEqual(lent);
    b.loadPreset({ padati: 500 });
    expect(b.army.garuda).toBe(3);
    expect(armyHousing(b.army)).toBe(b.housingCap);
  });

  it("leaves the army alone when nothing can be used", () => {
    const b = new RaidBattle(0);
    const before = { ...b.army };
    const fit = b.loadPreset({ garuda: 2 })!;
    expect(b.army).toEqual(before);
    expect(loadMessage(0, fit)).toContain("not loaded");
  });

  it("only works while scouting, and moves the selection off a missing troop", () => {
    const b = new RaidBattle(0);
    b.loadPreset({ vanara: 3 });
    expect(b.selected).toEqual({ kind: "troop", id: "vanara" });
    b.deploy("vanara", 0.5, 0.5);
    expect(b.stage).toBe("battle");
    const before = { ...b.army };
    expect(b.loadPreset({ padati: 5 })).toBeNull();
    expect(b.army).toEqual(before);
  });

  it("keeps messages and summaries short", () => {
    const fit = fitPreset({ padati: 1, garuda: 2, mahagaja: 1, mantrika: 4 }, new RaidBattle(0).army, 50, (id) => id === "padati");
    expect(loadMessage(2, fit)).toBe("Preset 3 loaded: 7 troops left out (locked)");
    const preset = { padati: 4, gaja: 2, vanara: 1, ashvarohi: 3 };
    expect(presetHousing(preset)).toBe(21);
    expect(presetSummary(preset)).toBe("2 Gaja, 3 Ashvarohi, 4 Padati +1 more");
  });
});
