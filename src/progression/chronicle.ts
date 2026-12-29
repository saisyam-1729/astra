/**
 * ASTRA v1 — Battle Chronicle & Post-Match Statistics.
 *
 * Records a compact, offline-safe history of recent Duels and Fortress Raids (max 30 entries)
 * and produces structured post-match breakdowns with actionable tactical insights.
 */

const CHRONICLE_KEY = "astra_v1_chronicle";
export const MAX_CHRONICLE_ENTRIES = 30;

export interface DuelChronicleEntry {
  readonly id: string;
  readonly kind: "duel";
  readonly timestamp: number;
  readonly chapter: number;
  readonly opponentName: string;
  readonly warriorId: string;
  readonly won: boolean;
  readonly seconds: number;
  readonly shotsFired: number;
  readonly hitsLanded: number;
  readonly headshots: number;
  readonly accuracyPct: number;
  readonly astraShots: number;
  readonly clashesWon: number;
  readonly damageDealt: number;
  readonly damageTaken: number;
  readonly siegeApplied: boolean;
}

export interface RaidChronicleEntry {
  readonly id: string;
  readonly kind: "raid";
  readonly timestamp: number;
  readonly chapter: number;
  readonly fortName: string;
  readonly daily: boolean;
  readonly stars: number;
  readonly percent: number;
  readonly seconds: number;
  readonly heroId: string;
  readonly bonusDone: boolean;
  readonly peethaCaptured: boolean;
  readonly troopsDeployed: number;
  readonly troopsLost: number;
  readonly troopsLostByKind: Record<string, number>;
  readonly astrasCast: number;
  readonly damageByDefence: Record<string, number>;
}

export type ChronicleEntry = DuelChronicleEntry | RaidChronicleEntry;

export interface DuelSummaryInput {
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
  timestamp?: number;
}

export interface RaidSummaryInput {
  chapter: number;
  fortName: string;
  daily?: boolean;
  stars: number;
  percent: number;
  seconds: number;
  heroId: string;
  bonusDone: boolean;
  peethaCaptured: boolean;
  troopsDeployed: number;
  troopsLost: number;
  troopsLostByKind?: Record<string, number>;
  astrasCast: number;
  damageByDefence?: Record<string, number>;
  timestamp?: number;
}

function makeEntryId(prefix: string, ts: number): string {
  return `${prefix}_${ts.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export function buildDuelSummary(input: DuelSummaryInput): DuelChronicleEntry {
  const ts = input.timestamp ?? Date.now();
  const shots = Math.max(0, Math.round(input.shotsFired));
  const hits = Math.max(0, Math.min(shots || Math.round(input.hitsLanded), Math.round(input.hitsLanded)));
  const accuracyPct = shots > 0 ? Math.round((hits / shots) * 100) : 0;
  return {
    id: makeEntryId("duel", ts),
    kind: "duel",
    timestamp: ts,
    chapter: Math.max(0, Math.floor(input.chapter)),
    opponentName: input.opponentName,
    warriorId: input.warriorId,
    won: Boolean(input.won),
    seconds: Math.max(0, Math.round(input.seconds)),
    shotsFired: shots,
    hitsLanded: hits,
    headshots: Math.max(0, Math.round(input.headshots)),
    accuracyPct,
    astraShots: Math.max(0, Math.round(input.astraShots)),
    clashesWon: Math.max(0, Math.round(input.clashesWon)),
    damageDealt: Math.max(0, Math.round(input.damageDealt)),
    damageTaken: Math.max(0, Math.round(input.damageTaken)),
    siegeApplied: Boolean(input.siegeApplied),
  };
}

export function buildRaidSummary(input: RaidSummaryInput): RaidChronicleEntry {
  const ts = input.timestamp ?? Date.now();
  const deployed = Math.max(0, Math.round(input.troopsDeployed));
  const lost = Math.max(0, Math.min(deployed || Math.round(input.troopsLost), Math.round(input.troopsLost)));
  return {
    id: makeEntryId("raid", ts),
    kind: "raid",
    timestamp: ts,
    chapter: Math.max(0, Math.floor(input.chapter)),
    fortName: input.fortName,
    daily: Boolean(input.daily),
    stars: Math.max(0, Math.min(3, Math.floor(input.stars))),
    percent: Math.max(0, Math.min(100, Math.round(input.percent))),
    seconds: Math.max(0, Math.round(input.seconds)),
    heroId: input.heroId,
    bonusDone: Boolean(input.bonusDone),
    peethaCaptured: Boolean(input.peethaCaptured),
    troopsDeployed: deployed,
    troopsLost: lost,
    troopsLostByKind: { ...(input.troopsLostByKind ?? {}) },
    astrasCast: Math.max(0, Math.round(input.astrasCast)),
    damageByDefence: { ...(input.damageByDefence ?? {}) },
  };
}

export function loadChronicle(storage: Pick<Storage, "getItem"> = localStorage): ChronicleEntry[] {
  try {
    const raw = storage.getItem(CHRONICLE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is ChronicleEntry =>
        Boolean(e) && typeof e === "object" && (e.kind === "duel" || e.kind === "raid") && typeof e.timestamp === "number",
    );
  } catch {
    return [];
  }
}

export function recordChronicleEntry(
  entry: ChronicleEntry,
  storage: Pick<Storage, "getItem" | "setItem"> = localStorage,
): ChronicleEntry[] {
  const prev = loadChronicle(storage);
  const next = [entry, ...prev].slice(0, MAX_CHRONICLE_ENTRIES);
  try {
    storage.setItem(CHRONICLE_KEY, JSON.stringify(next));
  } catch {
    /* private mode / quota */
  }
  return next;
}

export function clearChronicle(storage: Pick<Storage, "removeItem"> = localStorage): void {
  try {
    storage.removeItem(CHRONICLE_KEY);
  } catch {
    /* ignore */
  }
}

export interface ChronicleTotals {
  readonly totalBattles: number;
  readonly duelsPlayed: number;
  readonly duelWinRatePct: number;
  readonly avgDuelAccuracyPct: number;
  readonly totalClashesWon: number;
  readonly raidsPlayed: number;
  readonly threeStarRaids: number;
  readonly avgRaidPercent: number;
}

export function chronicleTotals(entries: readonly ChronicleEntry[]): ChronicleTotals {
  const duels = entries.filter((e): e is DuelChronicleEntry => e.kind === "duel");
  const raids = entries.filter((e): e is RaidChronicleEntry => e.kind === "raid");
  const duelWins = duels.filter((d) => d.won).length;
  const duelWinRatePct = duels.length > 0 ? Math.round((duelWins / duels.length) * 100) : 0;
  const avgDuelAccuracyPct = duels.length > 0
    ? Math.round(duels.reduce((sum, d) => sum + d.accuracyPct, 0) / duels.length)
    : 0;
  const totalClashesWon = duels.reduce((sum, d) => sum + d.clashesWon, 0);
  const threeStarRaids = raids.filter((r) => r.stars >= 3).length;
  const avgRaidPercent = raids.length > 0
    ? Math.round(raids.reduce((sum, r) => sum + r.percent, 0) / raids.length)
    : 0;

  return {
    totalBattles: entries.length,
    duelsPlayed: duels.length,
    duelWinRatePct,
    avgDuelAccuracyPct,
    totalClashesWon,
    raidsPlayed: raids.length,
    threeStarRaids,
    avgRaidPercent,
  };
}

export interface PostMatchBreakdown {
  readonly headline: string;
  readonly stats: { label: string; value: string }[];
  readonly insight: string;
}

const DEFENCE_COUNTER_TIP: Record<string, string> = {
  dhanush_burj: "Archer towers dealt top damage — send Garudas or shield with Kavacha Dome.",
  sahasra_burj: "Sahasra-Dhanush volleys chewed your host — soak with Gaja or sleep with Sammohana.",
  agni_kund: "Agni Kund fire led the defence — quench it early with Varunastra.",
  jwala_yantra: "Jwala-Yantra fireballs hit hard — spread troops or drop Kavacha Dome.",
  astra_turret: "Astra Turrets dominated — capture the Sankalpa Peetha to silence them.",
  tapa_stambha: "Tapa-Stambha wards blunted your Astras — send Mantrikas to hex them.",
};

export function formatPostMatchBreakdown(entry: ChronicleEntry): PostMatchBreakdown {
  if (entry.kind === "duel") {
    const headline = entry.won
      ? `Victory vs ${entry.opponentName}`
      : `Defeat vs ${entry.opponentName}`;
    const stats = [
      { label: "Accuracy", value: `${entry.accuracyPct}% (${entry.hitsLanded}/${entry.shotsFired})` },
      { label: "Headshots", value: `${entry.headshots}` },
      { label: "Astras / Clashes", value: `${entry.astraShots} / ${entry.clashesWon}` },
      { label: "Damage Dealt / Taken", value: `${entry.damageDealt} / ${entry.damageTaken}` },
      { label: "Time", value: `${entry.seconds}s` },
    ];
    let insight = "Balanced exchange — keep reading incoming Astras with Focus.";
    if (!entry.won && entry.accuracyPct < 40) {
      insight = "Low shaft accuracy — trace the arc longer before loosing.";
    } else if (!entry.won && entry.clashesWon === 0) {
      insight = "Hold Focus to intercept enemy Astras mid-air instead of absorbing them.";
    } else if (entry.won && entry.damageTaken === 0) {
      insight = "Flawless duel — untouched by the rival host.";
    } else if (entry.won && entry.accuracyPct >= 65) {
      insight = `Sharp archery — ${entry.accuracyPct}% of shafts found their mark.`;
    }
    return { headline, stats, insight };
  }

  const headline = `${entry.fortName} — ${entry.stars}★ (${entry.percent}%)`;
  const topDef = Object.entries(entry.damageByDefence).sort((a, b) => b[1] - a[1])[0];
  const topLoss = Object.entries(entry.troopsLostByKind).sort((a, b) => b[1] - a[1])[0];
  const stats = [
    { label: "Destruction", value: `${entry.percent}% (${entry.stars}★)` },
    { label: "Troops Lost", value: `${entry.troopsLost} / ${entry.troopsDeployed}` },
    { label: "Astras Cast", value: `${entry.astrasCast}` },
    { label: "Time", value: `${entry.seconds}s` },
  ];
  if (topLoss && topLoss[1] > 0) {
    stats.push({ label: "Heaviest Losses", value: `${topLoss[0]} (${topLoss[1]})` });
  }
  let insight = "Solid siege — try capturing the Peetha or timing Kavacha Dome to preserve more regiments.";
  if (entry.stars >= 3) {
    insight = "Total rout — maximum Siege Consequences carried into the Commander Duel.";
  } else if (topDef && topDef[1] > 0 && DEFENCE_COUNTER_TIP[topDef[0]]) {
    insight = DEFENCE_COUNTER_TIP[topDef[0]];
  } else if (entry.stars === 0) {
    insight = "Scout tower ranges first, breach walls with Vanaras, and time your Hero ability.";
  }
  return { headline, stats, insight };
}
