/**
 * The Durg map: the ten fortresses of the campaign laid along a winding road across a parchment map.
 * Layout and per-durg facts live here (pure, testable); RaidView draws them.
 */
import { RaidBattle, type RaidModifier } from "./engine";
import { BUILDINGS, FORTRESS_COUNT, commanderBounty, commanderFor, defaultFortressSeed, type FortressArchetype } from "./model";

/** Node positions on the map, as fractions of the map area, in campaign order (a road snaking east). */
export const MAP_NODES: readonly (readonly [number, number])[] = [
  [0.07, 0.8],
  [0.2, 0.56],
  [0.13, 0.24],
  [0.31, 0.16],
  [0.4, 0.46],
  [0.52, 0.78],
  [0.64, 0.5],
  [0.63, 0.17],
  [0.8, 0.28],
  [0.93, 0.62],
];

/**
 * A few words on what makes each durg its own, in campaign order. The card shows them after the durg's
 * Durgashastra archetype (model.ts ARCHETYPES), so each one fits its archetype.
 */
export const DURG_EPITHETS: readonly string[] = [
  "Camp of the oath-sworn",
  "Sindhu hill walls",
  "Heights of Pragjyotisha",
  "The night camp ablaze",
  "The Chakravyuha",
  "The grandsire's ring of wards",
  "Sun fort on the river",
  "The giant's moat",
  "Fort of illusions",
  "Lanka across the sea",
];

export interface MapLayout {
  /** Phone-height screen: tighter header and card. */
  short: boolean;
  /** Where the road and durgs are drawn. */
  area: { x: number; y: number; w: number; h: number };
  /** Durg centres on screen. */
  nodes: { x: number; y: number }[];
  /** Durg icon radius. */
  r: number;
  /** The bottom card for the chosen durg. */
  card: { x: number; y: number; w: number; h: number };
}

export function mapLayout(w: number, h: number): MapLayout {
  const short = h < 640;
  const head = short ? 96 : 156;
  const cardH = short ? 64 : 118;
  const cw = Math.min(short ? 640 : 600, w - 24);
  const card = { x: (w - cw) / 2, y: h - cardH - (short ? 6 : 14), w: cw, h: cardH };
  const r = Math.max(15, Math.min(short ? 20 : 30, Math.min(w, h) * 0.05));
  // Leave room for the name and stars under each durg, and the icon above its centre.
  const area = { x: 20 + r, y: head + r * 1.2, w: w - 40 - 2 * r, h: card.y - head - r * 1.2 - r * 1.6 - (short ? 10 : 18) };
  const nodes = MAP_NODES.map(([fx, fy]) => ({ x: area.x + fx * area.w, y: area.y + fy * area.h }));
  return { short, area, nodes, r, card };
}

/** The durg under a tap, or -1. */
export function nodeAt(lay: MapLayout, x: number, y: number): number {
  let best = -1;
  let bestD = (lay.r * 1.5) ** 2;
  lay.nodes.forEach((n, i) => {
    const d = (n.x - x) ** 2 + (n.y - y + lay.r * 0.3) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

export interface DurgInfo {
  name: string;
  foe: string;
  ability: string;
  color: string;
  trim: string;
  /** All the loot a full raid can carry off, the commander's bounty included. */
  gold: number;
  grain: number;
  defenses: number;
  /** Durgashastra archetype, the card's tag (the same one the scout panel names). */
  archetype: FortressArchetype;
  /** A few words on what makes this durg its own. */
  epithet: string;
}

/** Daily Durg twists, rotating with the UTC date. */
export const DAILY_MODIFIERS: readonly { id: RaidModifier; name: string; blurb: string }[] = [
  { id: "night", name: "Night Raid", blurb: "The durg fights under a dark sky." },
  { id: "garuda", name: "Garuda Swarm", blurb: "Three extra Garudas join the army." },
  { id: "agni", name: "Agni Storm", blurb: "Fire bursts scorch troops on the field." },
  { id: "open", name: "Open Ground", blurb: "Walls, slopes and the moat are gone." },
];

/** Whole UTC days since epoch, used as the Daily Durg seed. */
export function utcDaySeed(now = new Date()): number {
  return Math.floor(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 86400000);
}

export function dailyModifier(day = utcDaySeed()): (typeof DAILY_MODIFIERS)[number] {
  return DAILY_MODIFIERS[((day % DAILY_MODIFIERS.length) + DAILY_MODIFIERS.length) % DAILY_MODIFIERS.length];
}

/** A durg on the opened road, picked from today's UTC seed. */
export function dailyChapter(unlocked: number, day = utcDaySeed()): number {
  const open = Math.max(0, Math.min(FORTRESS_COUNT - 1, unlocked));
  return ((day % (open + 1)) + (open + 1)) % (open + 1);
}

export function dailySeed(chapter: number, day = utcDaySeed()): number {
  return (day * 9973 + defaultFortressSeed(chapter) + 17) >>> 0;
}

/** Alternate layout seed for re-raiding a cleared durg. */
export function remixSeed(chapter: number, n = 1): number {
  return (defaultFortressSeed(chapter) + 104729 * Math.max(1, n)) >>> 0;
}

const infoCache: DurgInfo[] = [];

export function durgInfo(chapter: number): DurgInfo {
  const c = Math.max(0, Math.min(FORTRESS_COUNT - 1, chapter));
  const hit = infoCache[c];
  if (hit) return hit;
  const battle = new RaidBattle(c);
  const plan = battle.plan;
  const cmd = commanderFor(c);
  const loot = battle.lootTotal;
  const gold = loot.gold + commanderBounty(c);
  const grain = loot.grain + commanderBounty(c);
  let defenses = 0;
  for (const b of plan.buildings) if (BUILDINGS[b.kind].role === "defense") defenses++;
  const info = {
    name: plan.name, foe: plan.foe, ability: cmd.abilityName, color: cmd.color, trim: cmd.trim, gold, grain, defenses,
    archetype: plan.archetype, epithet: DURG_EPITHETS[c],
  };
  infoCache[c] = info;
  return info;
}
