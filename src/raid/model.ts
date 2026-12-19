/**
 * ASTRA — Vyuha War: Fortress Raid. Data model.
 *
 * Troops, fortress buildings, battlefield astras (spells) and the ten fortress layouts, one per
 * campaign foe. Coordinates are tiles on a GRID x GRID square; a building at (x, y) with size s
 * covers tiles x..x+s-1, y..y+s-1.
 */
import { LADDER } from "../ai/roster";

export const GRID = 24;

// --- Troops -----------------------------------------------------------------------------------

export type TroopId = "padati" | "dhanurdhara" | "ashvarohi" | "gaja" | "vanara";
/** What a troop walks to first. Falls back to "any" when none of its favourites stand. */
export type TroopFavourite = "any" | "defense" | "resource" | "wall";

export interface TroopDef {
  id: TroopId;
  name: string;
  blurb: string;
  hp: number;
  damage: number;
  /** Seconds between blows. */
  interval: number;
  /** Tiles per second. */
  speed: number;
  /** Reach in tiles, measured to the target building's edge. */
  range: number;
  favourite: TroopFavourite;
  /** Damage multiplier against its favourite target. */
  favouriteMul: number;
  /** Footprint radius in tiles (also scales the drawing). */
  radius: number;
  /** Explodes on its first blow, damaging walls in this radius (Vanara rock-breakers). */
  burst?: number;
  color: string;
  trim: string;
}

export const TROOPS: Record<TroopId, TroopDef> = {
  padati: {
    id: "padati", name: "Padati", blurb: "Sword infantry. Strikes the nearest building.",
    hp: 120, damage: 14, interval: 0.9, speed: 1.55, range: 0.55, favourite: "any", favouriteMul: 1,
    radius: 0.32, color: "#e0873e", trim: "#ffd98a",
  },
  dhanurdhara: {
    id: "dhanurdhara", name: "Dhanurdhara", blurb: "Archers. Shoot over walls from range.",
    hp: 50, damage: 11, interval: 1.0, speed: 1.75, range: 3.4, favourite: "any", favouriteMul: 1,
    radius: 0.28, color: "#4fb07a", trim: "#d8ffcf",
  },
  ashvarohi: {
    id: "ashvarohi", name: "Ashvarohi", blurb: "Riders. Race for treasuries and granaries, 2x damage there.",
    hp: 95, damage: 16, interval: 0.8, speed: 2.9, range: 0.6, favourite: "resource", favouriteMul: 2,
    radius: 0.36, color: "#3f7fd6", trim: "#cfe3ff",
  },
  gaja: {
    id: "gaja", name: "Gaja", blurb: "War elephants. Huge and slow; go only for towers and cannons.",
    hp: 1100, damage: 42, interval: 1.6, speed: 0.95, range: 0.75, favourite: "defense", favouriteMul: 1,
    radius: 0.62, color: "#8d8a99", trim: "#ff9d2e",
  },
  vanara: {
    id: "vanara", name: "Vanara", blurb: "Rock-breakers. Leap at walls and shatter them.",
    hp: 45, damage: 70, interval: 1.0, speed: 2.6, range: 0.5, favourite: "wall", favouriteMul: 14,
    radius: 0.28, burst: 1.4, color: "#9a5b2e", trim: "#ffcf7a",
  },
};

export const TROOP_ORDER: TroopId[] = ["padati", "dhanurdhara", "ashvarohi", "gaja", "vanara"];

// --- Astras (spells) --------------------------------------------------------------------------

export type SpellId = "agneya" | "indra" | "vayavya" | "varuna";

export interface SpellDef {
  id: SpellId;
  name: string;
  blurb: string;
  radius: number;
  /** Seconds the effect lasts (0 = instant). */
  duration: number;
  color: string;
}

export const SPELLS: Record<SpellId, SpellDef> = {
  agneya: { id: "agneya", name: "Agneyastra", blurb: "Rain of fire on buildings.", radius: 2.4, duration: 3, color: "#ff7a2e" },
  indra: { id: "indra", name: "Indrastra", blurb: "A thunderbolt for one stronghold.", radius: 1.4, duration: 0, color: "#ffe45c" },
  vayavya: { id: "vayavya", name: "Vayavyastra", blurb: "Wind of fury: troops inside move and strike faster.", radius: 3.0, duration: 8, color: "#c77dff" },
  varuna: { id: "varuna", name: "Varunastra", blurb: "Healing rain for troops inside.", radius: 3.0, duration: 6, color: "#4fd0ff" },
};

export const SPELL_ORDER: SpellId[] = ["agneya", "indra", "vayavya", "varuna"];
/** Damage the fire rain deals to each building over its whole duration. */
export const AGNEYA_TOTAL = 520;
export const INDRA_DAMAGE = 700;
export const VAYAVYA_BOOST = 1.6;
export const VARUNA_HEAL_PER_SEC = 70;

// --- Buildings --------------------------------------------------------------------------------

export type BuildingKind =
  | "rajmahal" // the palace: the fortress core
  | "dhanush_burj" // archer tower
  | "shataghni" // bronze cannon
  | "agni_kund" // fire mortar
  | "kosha" // treasury
  | "anna" // granary
  | "shivir" // army camp
  | "mandir" // shrine
  | "wall";

export type BuildingRole = "core" | "defense" | "resource" | "other" | "wall";

export interface BuildingDef {
  kind: BuildingKind;
  name: string;
  role: BuildingRole;
  size: number;
  hp: number;
  /** Defences only. */
  range?: number;
  minRange?: number;
  damage?: number;
  interval?: number;
  splash?: number;
  /** Loot stored, released in proportion to damage. */
  gold?: number;
  grain?: number;
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  rajmahal: { kind: "rajmahal", name: "Rajmahal", role: "core", size: 4, hp: 2600, gold: 500, grain: 500 },
  dhanush_burj: { kind: "dhanush_burj", name: "Dhanush Burj", role: "defense", size: 3, hp: 900, range: 7, damage: 15, interval: 0.85 },
  shataghni: { kind: "shataghni", name: "Shataghni", role: "defense", size: 3, hp: 1050, range: 6.5, damage: 44, interval: 1.8, splash: 0.9 },
  agni_kund: { kind: "agni_kund", name: "Agni Kund", role: "defense", size: 3, hp: 900, range: 9.5, minRange: 3.5, damage: 36, interval: 4.6, splash: 1.6 },
  kosha: { kind: "kosha", name: "Kosha", role: "resource", size: 3, hp: 800, gold: 700 },
  anna: { kind: "anna", name: "Anna Bhandar", role: "resource", size: 3, hp: 800, grain: 700 },
  shivir: { kind: "shivir", name: "Sena Shivir", role: "other", size: 3, hp: 600 },
  mandir: { kind: "mandir", name: "Mandir", role: "other", size: 2, hp: 450 },
  wall: { kind: "wall", name: "Wall", role: "wall", size: 1, hp: 300 },
};

export interface BuildingPlan {
  kind: BuildingKind;
  x: number;
  y: number;
}

export interface FortressPlan {
  chapter: number;
  name: string;
  foe: string;
  /** Hit points and damage multiplier for the whole fortress. */
  level: number;
  buildings: BuildingPlan[];
  army: Record<TroopId, number>;
  spells: Record<SpellId, number>;
}

export const FORTRESS_COUNT = LADDER.length;

/** Small deterministic PRNG, so each fortress is laid out the same way every time. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The fortress for chapter `c` (0..9): defences and walls grow with the chapter. */
export function fortressPlan(chapter: number): FortressPlan {
  const c = Math.max(0, Math.min(FORTRESS_COUNT - 1, chapter));
  const rand = mulberry32(7919 * (c + 1));
  const occupied = new Set<number>();
  const buildings: BuildingPlan[] = [];
  const key = (x: number, y: number) => y * GRID + x;
  const free = (x: number, y: number, s: number, pad: number) => {
    for (let i = x - pad; i < x + s + pad; i++) {
      for (let j = y - pad; j < y + s + pad; j++) {
        if (i < 3 || j < 3 || i > GRID - 4 || j > GRID - 4) return false;
        if (occupied.has(key(i, j))) return false;
      }
    }
    return true;
  };
  const put = (kind: BuildingKind, x: number, y: number) => {
    const s = BUILDINGS[kind].size;
    for (let i = x; i < x + s; i++) for (let j = y; j < y + s; j++) occupied.add(key(i, j));
    buildings.push({ kind, x, y });
  };
  const mid = GRID / 2;
  const core = BUILDINGS.rajmahal.size;
  put("rajmahal", mid - core / 2, mid - core / 2);

  // Inner wall hugging the palace from chapter 2 on.
  const innerWall = c >= 2;
  if (innerWall) {
    const a = mid - core / 2 - 1;
    const b = mid + core / 2;
    for (let i = a; i <= b; i++) {
      for (let j = a; j <= b; j++) {
        if (i === a || i === b || j === a || j === b) put("wall", i, j);
      }
    }
  }

  // Ring placement: try angles around the palace at a radius until the footprint fits.
  const ring = (kind: BuildingKind, radius: number, angle0: number) => {
    const s = BUILDINGS[kind].size;
    for (let attempt = 0; attempt < 48; attempt++) {
      const ang = angle0 + attempt * 0.39;
      const r = radius + (attempt % 3) * 0.8;
      const x = Math.round(mid + Math.cos(ang) * r - s / 2);
      const y = Math.round(mid + Math.sin(ang) * r - s / 2);
      if (free(x, y, s, 1)) {
        put(kind, x, y);
        return;
      }
    }
  };

  const towers = Math.min(6, 2 + Math.floor((c + 1) / 2));
  const cannons = Math.min(4, 1 + Math.floor(c / 3));
  const mortars = c >= 3 ? 1 + Math.floor((c - 3) / 4) : 0;
  const defenses: BuildingKind[] = [];
  for (let i = 0; i < Math.max(towers, cannons); i++) {
    if (i < towers) defenses.push("dhanush_burj");
    if (i < cannons) defenses.push("shataghni");
  }
  for (let i = 0; i < mortars; i++) defenses.push("agni_kund");
  const spin = rand() * Math.PI * 2;
  defenses.forEach((k, i) => ring(k, innerWall ? 5.6 : 4.8, spin + (i / defenses.length) * Math.PI * 2));

  const extra = c >= 5 ? 1 : 0;
  const outer: BuildingKind[] = [];
  for (let i = 0; i < 2 + extra; i++) outer.push("kosha", "anna");
  outer.push("shivir", "mandir");
  if (c >= 4) outer.push("mandir");
  const spin2 = rand() * Math.PI * 2;
  outer.forEach((k, i) => ring(k, 8.2, spin2 + (i / outer.length) * Math.PI * 2));

  // Outer wall around the defences (not the outlying treasuries) from chapter 4 on.
  if (c >= 4) {
    let x0 = GRID, y0 = GRID, x1 = 0, y1 = 0;
    for (const b of buildings) {
      const d = BUILDINGS[b.kind];
      if (d.role !== "defense" && d.role !== "core") continue;
      x0 = Math.min(x0, b.x);
      y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + d.size - 1);
      y1 = Math.max(y1, b.y + d.size - 1);
    }
    x0 = Math.max(2, x0 - 1);
    y0 = Math.max(2, y0 - 1);
    x1 = Math.min(GRID - 3, x1 + 1);
    y1 = Math.min(GRID - 3, y1 + 1);
    const gateShift = rand();
    const gateSides = rand() < 0.5 ? 0 : 1;
    const gateFirst = rand() < 0.5;
    for (let i = x0; i <= x1; i++) {
      for (let j = y0; j <= y1; j++) {
        if (!(i === x0 || i === x1 || j === y0 || j === y1) || occupied.has(key(i, j))) continue;
        // Two open gates (Dwara), on opposite sides, chosen per fortress.
        const gateX = Math.round((x0 + x1) / 2 + (gateShift - 0.5) * 4);
        const gateY = Math.round((y0 + y1) / 2 - (gateShift - 0.5) * 4);
        const onGate = gateSides === 0
          ? (j === y0 || j === y1) && Math.abs(i - gateX) <= 1 && !(i === x0 || i === x1)
          : (i === x0 || i === x1) && Math.abs(j - gateY) <= 1 && !(j === y0 || j === y1);
        if (onGate && (gateSides === 0 ? j === (gateFirst ? y0 : y1) : i === (gateFirst ? x0 : x1))) continue;
        put("wall", i, j);
      }
    }
  }

  const army: Record<TroopId, number> = {
    padati: 16 + c * 2,
    dhanurdhara: 14 + c * 2,
    ashvarohi: 6 + Math.floor(c / 2) * 2,
    gaja: 2 + Math.floor(c / 3),
    vanara: c >= 2 ? 4 + Math.floor(c / 3) * 2 : 2,
  };
  const spells: Record<SpellId, number> = {
    agneya: 1 + Math.floor(c / 4),
    indra: 1 + Math.floor(c / 5),
    vayavya: c >= 1 ? 1 : 0,
    varuna: c >= 3 ? 1 : 0,
  };
  const foe = LADDER[c]?.name ?? "Foe";
  return { chapter: c, name: `${foe}'s Durg`, foe, level: 1 + c * 0.09, buildings, army, spells };
}
