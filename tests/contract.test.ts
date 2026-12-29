import { describe, expect, it, beforeEach } from "vitest";
import clashFixtures from "../shared/v1/clash_fixtures.json";
import economyRules from "../shared/v1/economy_rules.json";
import unlockSchedule from "../shared/v1/unlock_schedule.json";
import { isSupremeAstra, resolveClash } from "../src/astras/clash";
import type { AstraId } from "../src/engine/types";
import { fortressPlan, type SpellId, type TroopId } from "../src/raid/model";
import { calculateRenownAward, computeSiegeConsequences, renownRankFor } from "../src/progression/renown";
import { canPurchaseCosmetic, equipCosmetic, freshCosmeticState, purchaseCosmetic } from "../src/progression/cosmetics";
import {
  exportSaveEnvelope,
  freshAccountMeta,
  importSaveEnvelope,
  loadAccountMeta,
  resolveEnvelopeConflict,
  saveAccountMeta,
} from "../src/progression/saveStore";
import { clearAnalyticsBuffer, recentAnalyticsEvents, setAnalyticsPlayer, trackEvent } from "../src/telemetry/analytics";

function makeMemoryStorage(): Storage {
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

describe("shared/v1 golden contract fixtures", () => {
  it("matches every canonical 4-tier Astra clash and Supreme mirror-only fixture", () => {
    for (const sup of clashFixtures.supremes) {
      expect(isSupremeAstra(sup as AstraId)).toBe(true);
    }
    for (const c of clashFixtures.cases) {
      const res = resolveClash(c.a as AstraId, c.b as AstraId, c.impA, c.impB);
      expect(res.killA, `${c.id}: killA`).toBe(c.killA);
      expect(res.killB, `${c.id}: killB`).toBe(c.killB);
      if ("kind" in c && c.kind !== undefined) expect(res.kind, `${c.id}: kind`).toBe(c.kind);
      if ("purify" in c && c.purify !== undefined) expect(res.purify, `${c.id}: purify`).toBe(c.purify);
      if ("keepA" in c && c.keepA !== undefined) expect(res.keepA, `${c.id}: keepA`).toBe(c.keepA);
      if ("keepB" in c && c.keepB !== undefined) expect(res.keepB, `${c.id}: keepB`).toBe(c.keepB);
      if ("text" in c && c.text !== undefined) expect(res.text, `${c.id}: text`).toBe(c.text);
    }
  });

  it("matches the progressive troop and raid astra unlock schedule across Chapters I-X", () => {
    for (const [troopId, unlockCh] of Object.entries(unlockSchedule.troopUnlockChapter)) {
      const id = troopId as TroopId;
      if (unlockCh > 0) {
        expect(fortressPlan(unlockCh - 1).army[id], `${id} before Ch.${unlockCh + 1}`).toBe(0);
      }
      expect(fortressPlan(unlockCh).army[id], `${id} at Ch.${unlockCh + 1}`).toBeGreaterThan(0);
    }
    for (const [spellId, unlockCh] of Object.entries(unlockSchedule.spellUnlockChapter)) {
      const id = spellId as SpellId;
      if (unlockCh > 0) {
        expect(fortressPlan(unlockCh - 1).spells[id], `${id} before Ch.${unlockCh + 1}`).toBe(0);
      }
      expect(fortressPlan(unlockCh).spells[id], `${id} at Ch.${unlockCh + 1}`).toBeGreaterThan(0);
    }
  });
});

describe("v1 Campaign Renown & Siege Consequences", () => {
  it("computes Campaign Renown ranks and enforces diminishing returns on repeated clears", () => {
    expect(renownRankFor(0)).toMatchObject({ rank: 1, title: "Padati Recruit" });
    expect(renownRankFor(400)).toMatchObject({ rank: 3, title: "Maharathi" });
    expect(renownRankFor(99999)).toMatchObject({ rank: 8, title: "Sovereign of Dharma", progress: 1 });

    expect(calculateRenownAward({ source: "duel_win", firstTime: true })).toBe(economyRules.renown.awards.duelWinFirst);
    expect(calculateRenownAward({ source: "duel_win", firstTime: false })).toBeLessThan(economyRules.renown.awards.duelWinFirst);
    expect(calculateRenownAward({ source: "raid_stars", newStars: 2 })).toBe(120);
    expect(calculateRenownAward({ source: "raid_stars", newStars: 0 })).toBe(economyRules.renown.awards.raidReplayFlat);
    expect(calculateRenownAward({ source: "bonus_objective", firstTime: false })).toBe(0);
  });

  it("maps raid outcomes to bounded Siege Consequences without trivializing the Commander Duel", () => {
    const oneStar = computeSiegeConsequences({ stars: 1 });
    expect(oneStar.playerTapasBonus).toBe(0);
    expect(oneStar.enemyChariotDamagePct).toBe(0);

    const maxSiege = computeSiegeConsequences({
      stars: 3,
      shivirDestroyed: true,
      peethaOrTurretNeutralized: true,
      bonusObjectiveCompleted: true,
    });
    expect(maxSiege.playerTapasBonus).toBe(35);
    expect(maxSiege.playerTapasBonus).toBeLessThanOrEqual(economyRules.siegeConsequences.maxPlayerTapasBonus);
    expect(maxSiege.enemyChariotDamagePct).toBe(0.25);
    expect(maxSiege.enemyChariotDamagePct).toBeLessThanOrEqual(economyRules.siegeConsequences.maxEnemyChariotDamagePct);
    expect(maxSiege.enemyTapasDrain).toBe(15);
    expect(maxSiege.summaryLines.length).toBe(4);
  });
});

describe("v1 Treasury Cosmetics, Save Store & Analytics", () => {
  beforeEach(() => {
    clearAnalyticsBuffer();
  });

  it("gates cosmetic sinks by Renown rank and Treasury without duplicating purchases", () => {
    const state = freshCosmeticState();
    expect(canPurchaseCosmetic("banner_saffron_lotus", 2000, 2000, 1, state.owned)).toMatchObject({ ok: false, reason: "renown" });
    expect(canPurchaseCosmetic("banner_saffron_lotus", 100, 100, 3, state.owned)).toMatchObject({ ok: false, reason: "funds" });

    const bought = purchaseCosmetic(state, "banner_saffron_lotus", { gold: 1500, grain: 1000 }, 2);
    expect(bought.ok).toBe(true);
    expect(bought.gold).toBe(300);
    expect(bought.grain).toBe(200);
    expect(bought.state.equipped.banner).toBe("banner_saffron_lotus");

    const dup = purchaseCosmetic(bought.state, "banner_saffron_lotus", { gold: 5000, grain: 5000 }, 8);
    expect(dup.ok).toBe(false);
    expect(dup.reason).toBe("owned");

    const reEquip = equipCosmetic(bought.state, "banner_saffron_lotus");
    expect(reEquip.equipped.banner).toBe("banner_saffron_lotus");
  });

  it("recovers from corrupted primary save via backup, exports/imports envelopes, and resolves cloud conflicts", () => {
    const mem = makeMemoryStorage();
    const m1 = freshAccountMeta("guest_test_1");
    m1.renownPoints = 450;
    saveAccountMeta(m1, mem);
    // Write a second save so backup holds m1, then corrupt primary key
    saveAccountMeta({ ...m1, renownPoints: 600 }, mem);
    mem.setItem("astra_v1_meta", "{corrupt_json");
    const recovered = loadAccountMeta(mem);
    expect(recovered.playerId).toBe("guest_test_1");
    expect(recovered.renownPoints).toBe(450);

    // Export -> import into clean storage
    saveAccountMeta({ ...m1, renownPoints: 800 }, mem);
    const env = exportSaveEnvelope(mem);
    const mem2 = makeMemoryStorage();
    expect(importSaveEnvelope(JSON.stringify(env), mem2)).toBe(true);
    expect(loadAccountMeta(mem2).renownPoints).toBe(800);
    expect(importSaveEnvelope("not-json", mem2)).toBe(false);

    // Cloud conflict keeps higher Renown
    const remote = { ...env, meta: { ...env.meta, renownPoints: 1200 } };
    expect(resolveEnvelopeConflict(env, remote).meta.renownPoints).toBe(1200);
  });

  it("tracks canonical v1 analytics events safely offline", () => {
    setAnalyticsPlayer("guest_abc");
    trackEvent("session_started", { platform: "web" });
    trackEvent("raid_completed", { chapter: 1, stars: 3 });
    const evs = recentAnalyticsEvents();
    expect(evs.length).toBe(2);
    expect(evs[0].playerId).toBe("guest_abc");
    expect(evs[1].name).toBe("raid_completed");
  });
});
