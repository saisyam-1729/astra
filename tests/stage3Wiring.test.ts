import { describe, expect, it } from "vitest";
import { campaignObjectiveFor, ftueOf, hubCtaFor } from "../src/ui/campaignHub";
import { activeFtueStep } from "../src/ui/ftueHud";
import { detectDuelHint, detectRaidHint, unlockNoticeLines, visibleHint } from "../src/ui/hints";
import { compactAstraTray, isNarrowRaid, mobileHeroActionLabel } from "../src/ui/raidMobile";
import { completeFtueStep, dismissHint, freshFtueState, skipFtue } from "../src/progression/ftue";
import { listUnifiedAchievements, summarizeAchievements } from "../src/progression/achievements";
import { freshAccountMeta } from "../src/progression/saveStore";
import { RaidBattle } from "../src/raid/engine";
import { mapLayout } from "../src/raid/map";
import type { Profile } from "../src/progression/profile";

describe("Stage 3 campaign hub wiring", () => {
  it("reads a fresh FTUE state when AccountMeta has none", () => {
    const meta = freshAccountMeta("guest_hub");
    expect(ftueOf(meta).completedSteps).toEqual([]);
    const objective = campaignObjectiveFor(meta, 0, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], false);
    expect(objective.kind).toBe("ftue");
    expect(objective.ftueStepId).toBe("first_duel_aim");
    expect(hubCtaFor(objective)).toEqual({ kind: "duel", chapter: 0 });
  });

  it("routes later FTUE, raid, duel, daily, and treasury CTAs", () => {
    const meta = { ...freshAccountMeta("guest_cta"), ftue: completeFtueStep(completeFtueStep(freshFtueState(), "first_duel_aim"), "first_duel_counter") };
    const raidStep = campaignObjectiveFor(meta, 0, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], false);
    expect(raidStep.ftueStepId).toBe("first_raid_deploy");
    expect(hubCtaFor(raidStep).kind).toBe("raid");

    const skipped = { ...freshAccountMeta("guest_skip"), ftue: skipFtue(freshFtueState()) };
    const raid = campaignObjectiveFor(skipped, 0, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], false);
    expect(raid.kind).toBe("raid");
    expect(hubCtaFor(raid)).toEqual({ kind: "raid", chapter: 0 });

    const duel = campaignObjectiveFor(skipped, 0, [1, 0, 0, 0, 0, 0, 0, 0, 0, 0], false);
    expect(duel.kind).toBe("duel");
    expect(hubCtaFor(duel).kind).toBe("duel");

    const daily = campaignObjectiveFor(skipped, 10, [3, 3, 3, 3, 3, 3, 3, 3, 3, 3], false);
    expect(daily.kind).toBe("daily");
    expect(hubCtaFor(daily).kind).toBe("daily");

    const treasury = campaignObjectiveFor(skipped, 10, [3, 3, 3, 3, 3, 3, 3, 3, 3, 3], true);
    expect(treasury.ctaLabel).toBe("Open Treasury");
    expect(hubCtaFor(treasury).kind).toBe("treasury");
  });
});

describe("Stage 3 FTUE HUD helpers", () => {
  it("exposes the active guided step until skip or completion", () => {
    expect(activeFtueStep(freshFtueState())?.id).toBe("first_duel_aim");
    expect(activeFtueStep(skipFtue(freshFtueState()))).toBeNull();
  });
});

describe("Stage 3 contextual hints and unlock notices", () => {
  it("detects raid encounters and respects dismissed hints", () => {
    const battle = new RaidBattle(0);
    battle.stage = "battle";
    battle.bridgeBurn[0] = 4;
    expect(detectRaidHint(battle)).toBe("burning_bridge");

    const turret = new RaidBattle(0);
    turret.stage = "scout";
    turret.bridgeBurn.fill(0);
    turret.buildings.forEach((b) => {
      if (b.kind !== "astra_turret" && b.kind !== "trigger_peetha") b.destroyed = true;
    });
    if (turret.buildings.some((b) => b.kind === "astra_turret" || b.kind === "trigger_peetha")) {
      expect(detectRaidHint(turret)).toBe("peetha_turret");
    }

    const ward = new RaidBattle(0);
    ward.stage = "scout";
    ward.buildings.forEach((b) => {
      if (b.kind !== "tapa_stambha") b.destroyed = true;
    });
    if (ward.buildings.some((b) => b.kind === "tapa_stambha")) {
      expect(detectRaidHint(ward)).toBe("warded_tower");
    }

    const rally = new RaidBattle(0);
    rally.stage = "battle";
    rally.buildings.forEach((b) => { b.destroyed = true; });
    rally.orderMode = true;
    expect(detectRaidHint(rally)).toBe("rally_focus");

    expect(detectDuelHint(true)).toBe("focus_intercept");
    expect(detectDuelHint(false)).toBeNull();

    const dismissed = dismissHint(freshFtueState(), "burning_bridge");
    expect(visibleHint(dismissed, "burning_bridge")).toBeNull();
    expect(visibleHint(freshFtueState(), "burning_bridge")).toBe("burning_bridge");
  });

  it("explains newly unlocked regiments and raid astras", () => {
    expect(unlockNoticeLines(1).some((line) => line.includes("Vayavyastra"))).toBe(true);
    expect(unlockNoticeLines(4).some((line) => line.includes("Garuda") || line.includes("Mantrika"))).toBe(true);
    expect(unlockNoticeLines(0).length).toBeGreaterThan(0);
  });
});

describe("Stage 3 achievements and mobile raid controls", () => {
  it("summarizes unified achievements and filters by category", () => {
    const profile = { feats: ["first-blood", "raid-breach"] } as Pick<Profile, "feats">;
    const meta = freshAccountMeta("guest_feats");
    const summary = summarizeAchievements(profile, meta);
    expect(summary.total).toBeGreaterThan(summary.byCategory.duel.total);
    expect(summary.byCategory.raid.earned).toBe(1);
    expect(listUnifiedAchievements(profile, meta, "duel").every((item) => item.category === "duel")).toBe(true);
    expect(listUnifiedAchievements(profile, meta, "campaign").every((item) => item.category === "campaign")).toBe(true);
  });

  it("keeps troop deployment primary on narrow raid viewports", () => {
    expect(isNarrowRaid(779)).toBe(true);
    expect(isNarrowRaid(780)).toBe(false);
    expect(compactAstraTray(640)).toBe(true);
    expect(mobileHeroActionLabel(false, false)).toBe("Deploy Hero");
    expect(mobileHeroActionLabel(true, true)).toBe("Hero Ability");
    expect(mobileHeroActionLabel(true, false)).toBeNull();
  });

  it("leaves room under the Durg map header for the What's Next card", () => {
    const tall = mapLayout(1280, 720);
    const short = mapLayout(780, 360);
    for (const n of tall.nodes) expect(n.y - tall.r * 1.5).toBeGreaterThan(148);
    for (const n of short.nodes) expect(n.y - short.r * 1.5).toBeGreaterThan(84);
  });
});
