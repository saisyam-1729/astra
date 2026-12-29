/**
 * Maps a finished Fortress Raid onto the shared Siege Consequences contract
 * and the bounded Commander Duel modifiers applied at handoff.
 */
import { computeSiegeConsequences, type RaidSiegeSummaryInput, type SiegeConsequences } from "../progression/renown";
import type { RaidBattle } from "./engine";

export interface RaidSiegeFacts extends RaidSiegeSummaryInput {
  destructionPct: number;
  peethaCaptured: boolean;
  mandirDestroyed: boolean;
  shivirDestroyed: boolean;
  turretSilenced: boolean;
}

export function raidSiegeFacts(b: Pick<RaidBattle, "stars" | "percent" | "bonusDone" | "stats" | "buildings">): RaidSiegeFacts {
  const shivirDestroyed = b.buildings.some((bd) => bd.kind === "shivir" && bd.destroyed);
  const mandirDestroyed = b.buildings.some((bd) => bd.kind === "mandir" && bd.destroyed);
  const peethaCaptured = b.stats.peethaCaptured || b.buildings.some((bd) => bd.kind === "trigger_peetha" && bd.captured);
  const turretSilenced = b.buildings.some((bd) => bd.kind === "astra_turret" && bd.destroyed) || peethaCaptured;
  return {
    stars: b.stars,
    destructionPct: b.percent,
    peethaCaptured,
    mandirDestroyed,
    shivirDestroyed,
    turretSilenced,
    peethaOrTurretNeutralized: turretSilenced,
    bonusObjectiveCompleted: b.bonusDone,
  };
}

export function siegeFromRaid(b: Pick<RaidBattle, "stars" | "percent" | "bonusDone" | "stats" | "buildings">): SiegeConsequences {
  return computeSiegeConsequences(raidSiegeFacts(b));
}

export function siegeBannerLines(facts: RaidSiegeFacts, siege: SiegeConsequences): string[] {
  const lines = [...siege.summaryLines];
  lines.unshift(`Raid ${facts.stars}★  ·  ${facts.destructionPct}% razed`);
  if (facts.peethaCaptured) lines.push("Sankalpa Peetha captured");
  if (facts.mandirDestroyed) lines.push("Mandir destroyed");
  if (siege.enemyTapasDrain > 0) lines.push(`Commander debuff: -${siege.enemyTapasDrain} enemy starting Tapas`);
  return lines;
}

export interface SiegeDuelMods {
  playerTapas: number;
  enemyTapas: number;
  enemyChariotHp: number;
}

/** Applies bounded siege modifiers onto the freshly started Commander Duel. */
export function applySiegeToDuel(
  siege: SiegeConsequences,
  playerTapas: number,
  enemyTapas: number,
  enemyChariotHp: number,
  tapasMax: number,
): SiegeDuelMods {
  return {
    playerTapas: Math.max(0, Math.min(tapasMax, playerTapas + siege.playerTapasBonus)),
    enemyTapas: Math.max(0, enemyTapas - siege.enemyTapasDrain),
    enemyChariotHp: Math.max(10, Math.round(enemyChariotHp * (1 - siege.enemyChariotDamagePct))),
  };
}
