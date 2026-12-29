/** Build and persist Stage 4 chronicle entries from live duel/raid state. */
import {
  buildDuelSummary,
  buildRaidSummary,
  formatPostMatchBreakdown,
  recordChronicleEntry,
  type ChronicleEntry,
  type PostMatchBreakdown,
} from "../progression/chronicle";
import type { RaidBattle } from "../raid/engine";
import { RAID_SECONDS } from "../raid/engine";

export interface DuelChronicleStats {
  chapter: number;
  opponentName: string;
  warriorId: string;
  won: boolean;
  seconds: number;
  shotsFired: number;
  hitsLanded: number;
  headshots: number;
  astraShots: number;
  clashesWon: number;
  damageDealt: number;
  damageTaken: number;
  siegeApplied?: boolean;
}

export function damageByDefenceFromRaid(r: RaidBattle): Record<string, number> {
  const out: Record<string, number> = {};
  for (const b of r.buildings) {
    if (b.def.role !== "defense") continue;
    const dealt = Math.max(0, b.maxHp - Math.max(0, b.hp));
    if (dealt <= 0) continue;
    out[b.kind] = (out[b.kind] ?? 0) + dealt;
  }
  return out;
}

export function recordDuelChronicle(stats: DuelChronicleStats): { entry: ChronicleEntry; breakdown: PostMatchBreakdown } {
  const entry = buildDuelSummary(stats);
  recordChronicleEntry(entry);
  return { entry, breakdown: formatPostMatchBreakdown(entry) };
}

export function recordRaidChronicle(
  r: RaidBattle,
  daily: boolean,
): { entry: ChronicleEntry; breakdown: PostMatchBreakdown } {
  const deployed = Object.values(r.stats.deployed).reduce((s, n) => s + n, 0);
  const lost = Object.values(r.stats.lost).reduce((s, n) => s + n, 0);
  const entry = buildRaidSummary({
    chapter: r.chapter,
    fortName: r.plan.name,
    daily,
    stars: r.stars,
    percent: r.percent,
    seconds: Math.max(0, RAID_SECONDS - r.timeLeft),
    heroId: r.heroId,
    bonusDone: r.bonusDone,
    peethaCaptured: r.stats.peethaCaptured,
    troopsDeployed: deployed,
    troopsLost: lost,
    troopsLostByKind: { ...r.stats.lost },
    astrasCast: r.stats.spellsCast,
    damageByDefence: damageByDefenceFromRaid(r),
  });
  recordChronicleEntry(entry);
  return { entry, breakdown: formatPostMatchBreakdown(entry) };
}
