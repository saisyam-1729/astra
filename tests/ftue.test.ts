import { describe, expect, it } from "vitest";
import {
  CONTEXTUAL_HINTS,
  FTUE_STEPS,
  completeFtueStep,
  dismissHint,
  freshFtueState,
  ftueAssists,
  ftueProgressRatio,
  isFtueComplete,
  newlyUnlockedAtChapter,
  nextCampaignObjective,
  nextFtueStep,
  resetFtue,
  shouldShowHint,
  skipFtue,
  unlockedSpellsForChapter,
  unlockedTroopsForChapter,
} from "../src/progression/ftue";
import {
  featCategory,
  listUnifiedAchievements,
  summarizeAchievements,
} from "../src/progression/achievements";
import {
  freshAccountMeta,
  loadAccountMeta,
  saveAccountMeta,
} from "../src/progression/saveStore";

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

describe("Stage 3 FTUE state machine", () => {
  it("walks through all 5 canonical FTUE steps and supports skip & replay", () => {
    let state = freshFtueState();
    expect(isFtueComplete(state)).toBe(false);
    expect(ftueProgressRatio(state)).toBe(0);
    expect(nextFtueStep(state)?.id).toBe("first_duel_aim");

    for (const step of FTUE_STEPS) {
      expect(nextFtueStep(state)?.id).toBe(step.id);
      state = completeFtueStep(state, step.id);
    }
    expect(isFtueComplete(state)).toBe(true);
    expect(nextFtueStep(state)).toBeNull();
    expect(ftueProgressRatio(state)).toBe(1);

    const replayed = resetFtue();
    expect(isFtueComplete(replayed)).toBe(false);
    expect(nextFtueStep(replayed)?.id).toBe("first_duel_aim");

    const skipped = skipFtue(replayed);
    expect(isFtueComplete(skipped)).toBe(true);
    expect(nextFtueStep(skipped)).toBeNull();
  });

  it("provides forgiving opening duel assists and turns them off after step 2 or skip", () => {
    const start = freshFtueState();
    expect(ftueAssists(start).active).toBe(true);
    expect(ftueAssists(start).enemyAggressionScale).toBeLessThan(1);
    expect(ftueAssists(start).extraStartTapas).toBeGreaterThan(0);

    const afterCounter = completeFtueStep(start, "first_duel_counter");
    expect(ftueAssists(afterCounter)).toEqual({
      active: false,
      enemyAggressionScale: 1,
      focusWindowBonus: 0,
      extraStartTapas: 0,
    });

    expect(ftueAssists(skipFtue(start)).active).toBe(false);
  });

  it("tracks contextual hints without repeating dismissed hints", () => {
    let state = freshFtueState();
    expect(CONTEXTUAL_HINTS.burning_bridge.text).toContain("Varunastra");
    expect(shouldShowHint(state, "burning_bridge")).toBe(true);
    state = dismissHint(state, "burning_bridge");
    expect(shouldShowHint(state, "burning_bridge")).toBe(false);
    expect(shouldShowHint(state, "peetha_turret")).toBe(true);
  });
});

describe("Stage 3 progressive disclosure & campaign hub objective", () => {
  it("discloses troops and raid astras strictly by chapter schedule", () => {
    expect(unlockedTroopsForChapter(0)).toEqual(["padati", "dhanurdhara", "ashvarohi", "gaja", "vanara"]);
    expect(unlockedSpellsForChapter(0)).toEqual(["agneya", "indra"]);

    const ch4 = newlyUnlockedAtChapter(4);
    expect(ch4.troops).toEqual(["garuda", "mantrika"]);
    expect(ch4.spells).toEqual(["kavacha"]);
    expect(ch4.summary.length).toBe(3);

    const ch6 = newlyUnlockedAtChapter(6);
    expect(ch6.troops).toEqual(["setu_vanara", "narayani"]);
  });

  it("resolves a single unified next objective from FTUE -> Raid -> Duel -> Daily -> Mastery", () => {
    const objFtue = nextCampaignObjective({
      ftue: freshFtueState(),
      ladderCleared: 0,
      raidBestStars: [],
      dailyDone: false,
    });
    expect(objFtue.kind).toBe("ftue");
    expect(objFtue.ftueStepId).toBe("first_duel_aim");

    const doneFtue = skipFtue(freshFtueState());
    const objRaid = nextCampaignObjective({
      ftue: doneFtue,
      ladderCleared: 0,
      raidBestStars: [0, 0, 0],
      dailyDone: false,
    });
    expect(objRaid.kind).toBe("raid");
    expect(objRaid.targetChapter).toBe(0);

    const objDuel = nextCampaignObjective({
      ftue: doneFtue,
      ladderCleared: 0,
      raidBestStars: [1, 0, 0],
      dailyDone: false,
    });
    expect(objDuel.kind).toBe("duel");
    expect(objDuel.targetChapter).toBe(0);

    const objDaily = nextCampaignObjective({
      ftue: doneFtue,
      ladderCleared: 10,
      raidBestStars: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3],
      dailyDone: false,
    });
    expect(objDaily.kind).toBe("daily");

    const objMastery = nextCampaignObjective({
      ftue: doneFtue,
      ladderCleared: 10,
      raidBestStars: [3, 2, 3, 3, 3, 3, 3, 3, 3, 3],
      dailyDone: true,
    });
    expect(objMastery.kind).toBe("mastery");
    expect(objMastery.targetChapter).toBe(1);
  });
});

describe("Stage 3 unified achievements & saveStore FTUE persistence", () => {
  it("groups Duel, Raid, and Campaign achievements cleanly", () => {
    expect(featCategory({ id: "raid-breach" })).toBe("raid");
    expect(featCategory({ id: "kurukshetra" })).toBe("campaign");
    expect(featCategory({ id: "first-blood" })).toBe("duel");

    const meta = freshAccountMeta("guest_ach");
    meta.renownPoints = 450;
    meta.claimedMilestones = ["cmd:0"];
    meta.cosmetics.owned = ["banner_saffron_lotus"];
    meta.ftue = skipFtue(freshFtueState());

    const profile = { feats: ["first-blood", "raid-breach"] };
    const summary = summarizeAchievements(profile, meta);
    expect(summary.earned).toBe(6);
    expect(summary.byCategory.duel.earned).toBe(1);
    expect(summary.byCategory.raid.earned).toBe(1);
    expect(summary.byCategory.campaign.earned).toBe(4);

    const raidOnly = listUnifiedAchievements(profile, meta, "raid");
    expect(raidOnly.every((a) => a.category === "raid")).toBe(true);
  });

  it("persists and sanitizes ftue state through saveStore backward-compatibly", () => {
    const store = memoryStorage();
    const meta = freshAccountMeta("guest_ftue");
    meta.ftue = dismissHint(completeFtueStep(freshFtueState(), "first_duel_aim"), "burning_bridge");
    saveAccountMeta(meta, store);

    const loaded = loadAccountMeta(store);
    expect(loaded.ftue?.completedSteps).toEqual(["first_duel_aim"]);
    expect(loaded.ftue?.dismissedHints).toEqual(["burning_bridge"]);
    expect(loaded.ftue?.skipped).toBe(false);
  });
});
