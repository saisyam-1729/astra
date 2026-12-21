/**
 * The Durg map: the ten fortresses of the campaign laid along a winding road across a parchment map.
 * Layout and per-durg facts live here (pure, testable); RaidView draws them.
 */
import { RaidBattle } from "./engine";
import { BUILDINGS, FORTRESS_COUNT, commanderBounty, commanderFor, type FortressArchetype } from "./model";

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
 * The six kinds of fort (durg) in the old texts on statecraft, as the map card names them.
 * Each durg on the road is one of them; the colour tints its tag.
 */
export type FortType = "mahi" | "dhanva" | "giri" | "vana" | "nara" | "jala";

export const FORT_TYPES: Record<FortType, { name: string; gloss: string; color: string }> = {
  mahi: { name: "Mahi durg", gloss: "earth fort", color: "#9a6a3c" },
  dhanva: { name: "Dhanva durg", gloss: "desert fort", color: "#c9962e" },
  giri: { name: "Giri durg", gloss: "hill fort", color: "#6f7f8c" },
  vana: { name: "Vana durg", gloss: "forest fort", color: "#4f8a3e" },
  nara: { name: "Nara durg", gloss: "fort held by men", color: "#b0452e" },
  jala: { name: "Jala durg", gloss: "water fort", color: "#3a7fb0" },
};

/** Each durg's kind of fort and a few words on what makes it its own, in campaign order. */
export const DURG_KINDS: readonly { type: FortType; epithet: string }[] = [
  { type: "mahi", epithet: "Camp of the oath-sworn" },
  { type: "dhanva", epithet: "Walls in the Sindhu sands" },
  { type: "giri", epithet: "Heights of Pragjyotisha" },
  { type: "vana", epithet: "The night camp" },
  { type: "nara", epithet: "The Chakravyuha" },
  { type: "jala", epithet: "Island in the Ganga" },
  { type: "nara", epithet: "Sun fort of Anga" },
  { type: "mahi", epithet: "The giant's walls" },
  { type: "vana", epithet: "Fort of illusions" },
  { type: "jala", epithet: "Lanka across the sea" },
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
  const head = short ? 46 : 78;
  const cardH = short ? 74 : 118;
  const cw = Math.min(short ? 640 : 600, w - 24);
  const card = { x: (w - cw) / 2, y: h - cardH - (short ? 6 : 14), w: cw, h: cardH };
  const r = Math.max(15, Math.min(30, Math.min(w, h) * 0.05));
  // Leave room for the name and stars under each durg, and the icon above its centre.
  const area = { x: 20 + r, y: head + r * 1.2, w: w - 40 - 2 * r, h: card.y - head - r * 1.2 - r * 1.6 - 18 };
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
  /** Kind of fort and its few words, for the card's tag. */
  fortType: FortType;
  /** Unified Durgashastra archetype shared between map card and scout panel. */
  archetype: FortressArchetype;
  epithet: string;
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
  const kind = DURG_KINDS[c];
  const info = {
    name: plan.name, foe: plan.foe, ability: cmd.abilityName, color: cmd.color, trim: cmd.trim, gold, grain, defenses,
    fortType: kind.type, archetype: plan.archetype, epithet: kind.epithet,
  };
  infoCache[c] = info;
  return info;
}
