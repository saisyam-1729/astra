/**
 * ASTRA v1 — Unified Campaign Renown & Siege Consequences (Raid -> Commander Duel).
 *
 * Driven directly from `shared/v1/economy_rules.json` so Web (TypeScript) and Godot (GDScript)
 * stay 100% consistent. Preserves Tapasya XP and Treasury (Gold/Grain) as distinct currencies
 * while uniting both pillars under one account-level Campaign Renown track.
 */
import economyRules from "../../shared/v1/economy_rules.json";

export interface RenownRankInfo {
  rank: number;
  title: string;
  points: number;
  minPoints: number;
  nextMinPoints: number | null;
  progress: number;
}

export type RenownSource =
  | "duel_win"
  | "raid_stars"
  | "commander_duel"
  | "bonus_objective"
  | "daily_durg";

export interface RenownAwardInput {
  source: RenownSource;
  /** True if this is the player's first clear of this chapter / duel / objective. */
  firstTime?: boolean;
  /** Newly earned raid stars (0..3) above previous best for `raid_stars`. */
  newStars?: number;
}

export const RENOWN_RANKS = economyRules.renown.ranks;
export const RENOWN_AWARDS = economyRules.renown.awards;
export const SIEGE_RULES = economyRules.siegeConsequences;

/** Resolves a player's current Campaign Renown rank and progress to the next rank. */
export function renownRankFor(points: number): RenownRankInfo {
  const pts = Math.max(0, Math.floor(Number(points) || 0));
  let idx = 0;
  for (let i = 0; i < RENOWN_RANKS.length; i++) {
    if (pts >= RENOWN_RANKS[i].minPoints) idx = i;
  }
  const cur = RENOWN_RANKS[idx];
  const next = RENOWN_RANKS[idx + 1] ?? null;
  const progress = next
    ? Math.max(0, Math.min(1, (pts - cur.minPoints) / Math.max(1, next.minPoints - cur.minPoints)))
    : 1;
  return {
    rank: cur.rank,
    title: cur.title,
    points: pts,
    minPoints: cur.minPoints,
    nextMinPoints: next ? next.minPoints : null,
    progress,
  };
}

/**
 * Calculates Campaign Renown earned from a single activity, enforcing diminishing returns
 * on repeated clears so trivial farming never breaks progression.
 */
export function calculateRenownAward(input: RenownAwardInput): number {
  switch (input.source) {
    case "duel_win":
      return input.firstTime ? RENOWN_AWARDS.duelWinFirst : RENOWN_AWARDS.duelWinRepeat;
    case "raid_stars": {
      const gained = Math.max(0, Math.min(3, Math.floor(input.newStars ?? 0)));
      return gained > 0 ? gained * RENOWN_AWARDS.raidStarFirst : RENOWN_AWARDS.raidReplayFlat;
    }
    case "commander_duel":
      return input.firstTime ? RENOWN_AWARDS.commanderDuelFirst : RENOWN_AWARDS.commanderDuelRepeat;
    case "bonus_objective":
      return input.firstTime ? RENOWN_AWARDS.bonusObjective : 0;
    case "daily_durg":
      return input.firstTime ? RENOWN_AWARDS.dailyDurg : 0;
  }
}

export interface RaidSiegeSummaryInput {
  stars: number;
  shivirDestroyed?: boolean;
  peethaOrTurretNeutralized?: boolean;
  bonusObjectiveCompleted?: boolean;
}

export interface SiegeConsequences {
  /** Starting Tapas bonus carried into the 1v1 Commander Duel (capped). */
  playerTapasBonus: number;
  /** Fraction of enemy chariot HP removed before the duel (0..0.30, capped). */
  enemyChariotDamagePct: number;
  /** Enemy starting Tapas reduction when their Astra Turret / Peetha was neutralized. */
  enemyTapasDrain: number;
  /** Concise player-facing bullet lines for the pre-duel "Siege Consequences" banner. */
  summaryLines: string[];
}

/**
 * Maps Fortress Raid outcomes into bounded, explainable Commander Duel modifiers
 * so every breach visibly shapes the ensuing 1v1 showdown without making it trivial.
 */
export function computeSiegeConsequences(input: RaidSiegeSummaryInput): SiegeConsequences {
  const stars = Math.max(0, Math.min(3, Math.floor(input.stars || 0)));
  let playerTapasBonus = 0;
  let enemyChariotDamagePct = 0;
  let enemyTapasDrain = 0;
  const summaryLines: string[] = [];

  if (stars >= 3) {
    playerTapasBonus += SIEGE_RULES.star3TapasBonus;
    enemyChariotDamagePct += SIEGE_RULES.star3ChariotDamagePct;
    summaryLines.push(`3★ Total Rout: +${SIEGE_RULES.star3TapasBonus} starting Tapas & -${Math.round(SIEGE_RULES.star3ChariotDamagePct * 100)}% enemy chariot HP`);
  } else if (stars === 2) {
    playerTapasBonus += SIEGE_RULES.star2TapasBonus;
    summaryLines.push(`2★ Siege Momentum: +${SIEGE_RULES.star2TapasBonus} starting Tapas`);
  } else if (stars === 1) {
    summaryLines.push("1★ Breach: Direct 1v1 showdown on standard terms");
  }

  if (input.shivirDestroyed) {
    enemyChariotDamagePct += SIEGE_RULES.shivirDestroyedChariotPct;
    summaryLines.push(`Sena Shivir razed: -${Math.round(SIEGE_RULES.shivirDestroyedChariotPct * 100)}% enemy chariot HP`);
  }
  if (input.peethaOrTurretNeutralized) {
    enemyTapasDrain += SIEGE_RULES.astraTurretOrPeethaTapasDrain;
    summaryLines.push(`Astra Turret silenced: -${SIEGE_RULES.astraTurretOrPeethaTapasDrain} enemy starting Tapas`);
  }
  if (input.bonusObjectiveCompleted) {
    playerTapasBonus += SIEGE_RULES.bonusObjectiveTapasBonus;
    summaryLines.push(`Bonus Objective met: +${SIEGE_RULES.bonusObjectiveTapasBonus} starting Tapas`);
  }

  return {
    playerTapasBonus: Math.min(SIEGE_RULES.maxPlayerTapasBonus, playerTapasBonus),
    enemyChariotDamagePct: Math.min(SIEGE_RULES.maxEnemyChariotDamagePct, Math.round(enemyChariotDamagePct * 1000) / 1000),
    enemyTapasDrain,
    summaryLines,
  };
}
