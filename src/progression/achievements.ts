/**
 * ASTRA v1 — Consolidated Achievements & Feats Model.
 *
 * Unifies existing Duel Feats, Raid Feats (src/progression/feats.ts), and v1 Campaign
 * milestones (FTUE, Renown, Treasury, Bridge) behind one filterable interface for the
 * Campaign Hub and Feats screen without mutating the existing Feat contract.
 */
import { FEATS, type Feat } from "./feats";
import { isFtueComplete, freshFtueState } from "./ftue";
import { renownRankFor } from "./renown";
import type { Profile } from "./profile";
import type { AccountMeta } from "./saveStore";

export type AchievementCategory = "duel" | "raid" | "campaign";
export type AchievementFilter = "all" | AchievementCategory;

export interface UnifiedAchievement {
  readonly id: string;
  readonly name: string;
  readonly hint: string;
  readonly category: AchievementCategory;
  readonly rewardLabel: string;
  readonly earned: boolean;
}

export interface AchievementSummary {
  readonly total: number;
  readonly earned: number;
  readonly byCategory: Record<AchievementCategory, { total: number; earned: number }>;
}

const CAMPAIGN_FEAT_IDS = new Set(["kurukshetra", "all-warriors", "all-astras", "learner"]);

export function featCategory(feat: Pick<Feat, "id">): AchievementCategory {
  if (feat.id.startsWith("raid-")) return "raid";
  if (CAMPAIGN_FEAT_IDS.has(feat.id)) return "campaign";
  return "duel";
}

interface CampaignMilestoneDef {
  id: string;
  name: string;
  hint: string;
  rewardLabel: string;
  check: (meta: AccountMeta) => boolean;
}

const CAMPAIGN_MILESTONES: readonly CampaignMilestoneDef[] = [
  {
    id: "v1-ftue-complete",
    name: "Initiated of Kurukshetra",
    hint: "Complete the guided first-session sequence (Duel, Raid, and Commander Showdown).",
    rewardLabel: "Campaign Hub",
    check: (meta) => isFtueComplete(meta.ftue ?? freshFtueState()),
  },
  {
    id: "v1-bridge-victor",
    name: "Siegebreaker",
    hint: "Defeat a Fortress Commander in 1v1 combat after breaching their Durg.",
    rewardLabel: "+140 Renown",
    check: (meta) => meta.claimedMilestones.some((m) => m.startsWith("cmd:")),
  },
  {
    id: "v1-renown-maharathi",
    name: "Maharathi Standing",
    hint: "Reach Campaign Renown Rank 3 (Maharathi).",
    rewardLabel: "Rank III",
    check: (meta) => renownRankFor(meta.renownPoints).rank >= 3,
  },
  {
    id: "v1-treasury-patron",
    name: "Patron of the Sabha",
    hint: "Acquire any ceremonial cosmetic from the Treasury.",
    rewardLabel: "Cosmetic",
    check: (meta) => meta.cosmetics.owned.length > 0,
  },
];

/** Returns the consolidated list of Duel, Raid, and Campaign achievements. */
export function listUnifiedAchievements(
  profile: Pick<Profile, "feats">,
  meta: AccountMeta,
  filter: AchievementFilter = "all",
): UnifiedAchievement[] {
  const fromFeats: UnifiedAchievement[] = FEATS.map((f) => ({
    id: f.id,
    name: f.name,
    hint: f.hint,
    category: featCategory(f),
    rewardLabel: `+${f.xp} Tapasya`,
    earned: profile.feats.includes(f.id),
  }));

  const fromCampaign: UnifiedAchievement[] = CAMPAIGN_MILESTONES.map((m) => ({
    id: m.id,
    name: m.name,
    hint: m.hint,
    category: "campaign",
    rewardLabel: m.rewardLabel,
    earned: m.check(meta),
  }));

  const all = [...fromFeats, ...fromCampaign];
  if (filter === "all") return all;
  return all.filter((a) => a.category === filter);
}

/** Counts earned vs. total achievements overall and per category. */
export function summarizeAchievements(
  profile: Pick<Profile, "feats">,
  meta: AccountMeta,
): AchievementSummary {
  const all = listUnifiedAchievements(profile, meta, "all");
  const byCategory: Record<AchievementCategory, { total: number; earned: number }> = {
    duel: { total: 0, earned: 0 },
    raid: { total: 0, earned: 0 },
    campaign: { total: 0, earned: 0 },
  };
  let earned = 0;
  for (const item of all) {
    byCategory[item.category].total += 1;
    if (item.earned) {
      earned += 1;
      byCategory[item.category].earned += 1;
    }
  }
  return { total: all.length, earned, byCategory };
}
