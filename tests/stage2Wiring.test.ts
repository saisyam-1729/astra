import { describe, expect, it, beforeEach } from "vitest";
import { applySiegeToDuel, raidSiegeFacts, siegeBannerLines, siegeFromRaid } from "../src/raid/siege";
import {
  awardCampaignDuelRenown,
  awardCommanderRenown,
  awardRaidRenown,
  bootAccountMeta,
  farmXpScale,
} from "../src/ui/account";
import { buyTreasuryCosmetic, cosmeticLockReason, equipTreasuryCosmetic } from "../src/ui/treasury";
import { applySaveCode, exportSaveCode, previewSaveCode } from "../src/ui/savePanel";
import { COSMETICS } from "../src/progression/cosmetics";
import { calculateRenownAward, renownRankFor } from "../src/progression/renown";
import { freshAccountMeta, saveAccountMeta } from "../src/progression/saveStore";
import { mapLayout } from "../src/raid/map";
import { clearAnalyticsBuffer, recentAnalyticsEvents, trackEvent } from "../src/telemetry/analytics";
import { trackLifecycle } from "../src/ui/lifecycle";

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

describe("Stage 2 Renown awards", () => {
  it("pays first-clear raid stars, then the replay flat rate", () => {
    const meta = freshAccountMeta("guest_renown");
    const first = awardRaidRenown(meta, { chapter: 0, stars: 2, prevStars: 0, bonusDone: false, daily: false, day: 1 });
    expect(first.gained).toBe(calculateRenownAward({ source: "raid_stars", newStars: 2 }));
    const replay = awardRaidRenown(first.meta, { chapter: 0, stars: 2, prevStars: 2, bonusDone: false, daily: false, day: 1 });
    expect(replay.gained).toBe(calculateRenownAward({ source: "raid_stars", newStars: 0 }));
    expect(replay.gained).toBeLessThan(first.gained);
  });

  it("applies diminishing returns on repeat commander and campaign clears", () => {
    const meta = freshAccountMeta("guest_duel");
    const cmd1 = awardCommanderRenown(meta, 1, true);
    const cmd2 = awardCommanderRenown(cmd1.meta, 1, false);
    expect(cmd1.gained).toBe(calculateRenownAward({ source: "commander_duel", firstTime: true }));
    expect(cmd2.gained).toBe(calculateRenownAward({ source: "commander_duel", firstTime: false }));
    const duel1 = awardCampaignDuelRenown(cmd2.meta, 0, true);
    const duel2 = awardCampaignDuelRenown(duel1.meta, 0, false);
    expect(duel1.gained).toBeGreaterThan(duel2.gained);
    expect(duel1.meta.claimedMilestones).toContain("chapter:0");
    expect(farmXpScale(false)).toBe(0.25);
  });

  it("awards a first Daily Durg and a first bonus objective once", () => {
    const meta = freshAccountMeta("guest_daily");
    const first = awardRaidRenown(meta, { chapter: 2, stars: 1, prevStars: 0, bonusDone: true, daily: true, day: 42 });
    const again = awardRaidRenown(first.meta, { chapter: 2, stars: 1, prevStars: 1, bonusDone: true, daily: true, day: 42 });
    expect(first.gained).toBeGreaterThan(again.gained);
    expect(again.meta.claimedMilestones).toEqual(expect.arrayContaining(["bonus:2", "daily:42"]));
  });
});

describe("Stage 2 siege bridge", () => {
  it("reads raid facts and applies bounded duel modifiers", () => {
    const battle = {
      stars: 3,
      percent: 100,
      bonusDone: true,
      stats: { peethaCaptured: true },
      buildings: [
        { kind: "shivir", destroyed: true },
        { kind: "mandir", destroyed: true },
        { kind: "trigger_peetha", destroyed: false, captured: true },
        { kind: "astra_turret", destroyed: false },
      ],
    } as Parameters<typeof raidSiegeFacts>[0];
    const facts = raidSiegeFacts(battle);
    expect(facts.shivirDestroyed).toBe(true);
    expect(facts.mandirDestroyed).toBe(true);
    const siege = siegeFromRaid(battle);
    expect(siege.playerTapasBonus).toBeGreaterThan(0);
    expect(siege.enemyChariotDamagePct).toBeGreaterThan(0);
    const lines = siegeBannerLines(facts, siege);
    expect(lines[0]).toContain("3★");
    const mods = applySiegeToDuel(siege, 30, 40, 100, 999);
    expect(mods.playerTapas).toBe(30 + siege.playerTapasBonus);
    expect(mods.enemyTapas).toBe(40 - siege.enemyTapasDrain);
    expect(mods.enemyChariotHp).toBe(Math.max(10, Math.round(100 * (1 - siege.enemyChariotDamagePct))));
  });
});

describe("Stage 2 Treasury shop", () => {
  it("lists 8 cosmetics and gates purchases by rank and funds", () => {
    expect(COSMETICS).toHaveLength(8);
    const meta = freshAccountMeta("guest_shop");
    expect(cosmeticLockReason(COSMETICS[0], meta, 5000, 5000)).toMatch(/Rank/);
    meta.renownPoints = 150;
    expect(renownRankFor(meta.renownPoints).rank).toBe(2);
    const bought = buyTreasuryCosmetic(meta, { gold: 2000, grain: 2000 }, "banner_saffron_lotus");
    expect(bought.ok).toBe(true);
    expect(bought.gold).toBe(800);
    expect(bought.meta.cosmetics.equipped.banner).toBe("banner_saffron_lotus");
    const equipped = equipTreasuryCosmetic(bought.meta, "banner_saffron_lotus");
    expect(equipped.cosmetics.equipped.banner).toBe("banner_saffron_lotus");
  });
});

describe("Stage 2 Save Code preview", () => {
  it("previews a valid envelope and rejects junk before overwrite", () => {
    const mem = makeMemoryStorage();
    const meta = freshAccountMeta("guest_save");
    meta.renownPoints = 220;
    saveAccountMeta(meta, mem);
    bootAccountMeta(mem);
    const code = exportSaveCode(mem);
    expect(previewSaveCode(code)).toMatchObject({ ok: true, renownPoints: 220 });
    expect(previewSaveCode("nope")).toMatchObject({ ok: false });
    const mem2 = makeMemoryStorage();
    expect(applySaveCode(code, mem2)).toBe(true);
  });
});

describe("Stage 2 map header room", () => {
  it("keeps durgs below the taller Renown header", () => {
    const lay = mapLayout(1280, 720);
    for (const n of lay.nodes) {
      expect(n.y - lay.r * 1.5).toBeGreaterThan(70);
    }
  });
});

describe("Stage 2 lifecycle analytics", () => {
  beforeEach(() => clearAnalyticsBuffer());

  it("records canonical non-PII lifecycle events", () => {
    trackLifecycle("session_started", { platform: "web" });
    trackLifecycle("raid_started", { chapter: 0, daily: false });
    trackEvent("raid_completed", { chapter: 0, stars: 2 });
    const names = recentAnalyticsEvents().map((e) => e.name);
    expect(names).toEqual(["session_started", "raid_started", "raid_completed"]);
    expect(recentAnalyticsEvents()[0].props.platform).toBe("web");
  });
});
