import { describe, expect, it } from "vitest";
import {
  MAX_CHRONICLE_ENTRIES,
  buildDuelSummary,
  buildRaidSummary,
  chronicleTotals,
  clearChronicle,
  formatPostMatchBreakdown,
  loadChronicle,
  recordChronicleEntry,
} from "../src/progression/chronicle";
import { SpectacleController } from "../src/render/spectacle";
import { hudFontScale, settings } from "../src/engine/settings";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => { map.delete(k); },
    setItem: (k: string, v: string) => { map.set(k, v); },
  };
}

describe("Stage 4 Battle Chronicle & post-match statistics", () => {
  it("builds duel and raid summaries, persists up to MAX_CHRONICLE_ENTRIES, and computes totals", () => {
    const store = memoryStorage();
    const duel = buildDuelSummary({
      chapter: 0,
      opponentName: "Susharma",
      warriorId: "arjuna",
      won: true,
      seconds: 38,
      shotsFired: 10,
      hitsLanded: 7,
      headshots: 2,
      astraShots: 3,
      clashesWon: 2,
      damageDealt: 110,
      damageTaken: 0,
      siegeApplied: true,
      timestamp: 1000,
    });
    expect(duel.accuracyPct).toBe(70);

    const raid = buildRaidSummary({
      chapter: 2,
      fortName: "Pragjyotisha Durg",
      stars: 2,
      percent: 78,
      seconds: 94,
      heroId: "arjuna",
      bonusDone: true,
      peethaCaptured: false,
      troopsDeployed: 18,
      troopsLost: 7,
      troopsLostByKind: { padati: 5, vanara: 2 },
      astrasCast: 4,
      damageByDefence: { agni_kund: 420, dhanush_burj: 180 },
      timestamp: 2000,
    });

    recordChronicleEntry(duel, store);
    recordChronicleEntry(raid, store);
    const loaded = loadChronicle(store);
    expect(loaded).toHaveLength(2);
    expect(loaded[0].kind).toBe("raid");

    const totals = chronicleTotals(loaded);
    expect(totals.duelsPlayed).toBe(1);
    expect(totals.duelWinRatePct).toBe(100);
    expect(totals.avgDuelAccuracyPct).toBe(70);
    expect(totals.raidsPlayed).toBe(1);
    expect(totals.avgRaidPercent).toBe(78);

    const duelBreakdown = formatPostMatchBreakdown(duel);
    expect(duelBreakdown.insight).toContain("Flawless");
    const raidBreakdown = formatPostMatchBreakdown(raid);
    expect(raidBreakdown.insight).toContain("Varunastra");

    // Cap at MAX_CHRONICLE_ENTRIES
    for (let i = 0; i < MAX_CHRONICLE_ENTRIES + 5; i++) {
      recordChronicleEntry(buildDuelSummary({
        chapter: 0, opponentName: "Susharma", warriorId: "arjuna",
        won: true, seconds: 30, shotsFired: 5, hitsLanded: 4,
        headshots: 1, astraShots: 1, clashesWon: 1, damageDealt: 100, damageTaken: 10,
        timestamp: 3000 + i,
      }), store);
    }
    expect(loadChronicle(store)).toHaveLength(MAX_CHRONICLE_ENTRIES);

    clearChronicle(store);
    expect(loadChronicle(store)).toHaveLength(0);
  });
});

describe("Stage 4 Astra Spectacle controller", () => {
  it("applies slow-motion and zoom boost when normal, and respects reducedMotion", () => {
    const ctrl = new SpectacleController();
    ctrl.trigger("supreme_clash", 500, 300, false);
    const mid = ctrl.step(0.2);
    expect(mid.active).toBe(true);
    expect(mid.timeScale).toBeLessThan(0.7);
    expect(mid.zoomBoost).toBeGreaterThan(1.04);

    const end = ctrl.step(1.0);
    expect(end.active).toBe(false);
    expect(end.timeScale).toBe(1);

    ctrl.trigger("rajmahal_collapse", 200, 200, true);
    const rm = ctrl.step(0.1);
    expect(rm.active).toBe(true);
    expect(rm.timeScale).toBe(1);
    expect(rm.zoomBoost).toBe(1);
    expect(rm.vignetteAlpha).toBeGreaterThan(0);
  });
});

describe("Stage 4 Accessibility settings defaults", () => {
  it("exposes backward-compatible accessibility toggles and font scale helper", () => {
    const s = settings();
    expect(typeof s.colorblindSafe).toBe("boolean");
    expect(typeof s.largeText).toBe("boolean");
    expect(typeof s.leftHandedHud).toBe("boolean");
    expect(typeof s.haptics).toBe("boolean");
    const prev = s.largeText;
    s.largeText = true;
    expect(hudFontScale()).toBeCloseTo(1.15);
    s.largeText = false;
    expect(hudFontScale()).toBe(1);
    s.largeText = prev;
  });
});
