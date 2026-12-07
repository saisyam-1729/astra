import type { AstraId } from "../engine/types";

export type ClashKind = "sparks" | "steam" | "cosmic" | "feather" | "gust";

export interface ClashOutcome {
  killA: boolean;
  killB: boolean;
  text: string;
  sub: string;
  kind: ClashKind;
  purify: boolean;
  /** A surviving shaft keeps this fraction of its capability (1 = untouched). */
  keepA?: number;
  keepB?: number;
}

/** Supreme astras cannot be negated except by releasing the exact same astra in response. */
export const SUPREME_ASTRAS: ReadonlySet<AstraId> = new Set<AstraId>([
  "vajra",
  "brahma",
  "narayana",
  "pashupata",
  "vasavi",
  "vaishnava",
  "brahmashira",
]);

/**
 * True elemental / lore counters: `HARD_COUNTERS[incoming]` lists the astras that cleanly
 * negate `incoming`. Supreme astras have no external counters (mirror-only).
 */
export const HARD_COUNTERS: Partial<Record<AstraId, AstraId[]>> = {
  agni: ["varuna", "vayu", "parjanya", "somastra"],
  varuna: ["agni", "surya", "parvata"],
  vayu: ["parvata"],
  parjanya: ["vayu", "surya"],
  naga: ["garuda", "agni"],
  nagapasha: ["garuda", "agni"],
  garuda: ["vayu", "parjanya", "indra"],
  parvata: ["vayu", "vajra"],
  sammohana: ["surya", "vayu", "garuda"],
  twashtra: ["surya", "vayu", "indra", "shabdavedhi"],
  indra: ["vayu", "parvata", "bhargava"],
  surya: ["parjanya", "varuna", "somastra", "twashtra"],
  bhargava: ["parvata", "vayu", "indra"],
  somastra: ["surya", "parvata"],
  shabdavedhi: ["vayu", "parjanya"],
};

export function isSupremeAstra(id: AstraId): boolean {
  return SUPREME_ASTRAS.has(id);
}

/** True if `response` cleanly negates `incoming` (mirror match or true lore counter). */
export function isHardCounter(incoming: AstraId, response: AstraId): boolean {
  if (incoming === response && incoming !== "basic") return true;
  if (isSupremeAstra(incoming)) return false;
  return HARD_COUNTERS[incoming]?.includes(response) ?? false;
}

/** Astras that negate `incoming` (used by AI counter selection and HUD rim hints). */
export function countersFor(incoming: AstraId): AstraId[] {
  if (incoming === "basic") return [];
  if (isSupremeAstra(incoming)) return [incoming];
  const list = HARD_COUNTERS[incoming] ?? [];
  return list.includes(incoming) ? list : [...list, incoming];
}

function pair(a: AstraId, b: AstraId, x: AstraId, y: AstraId): boolean {
  return (a === x && b === y) || (a === y && b === x);
}

/** How much a shaft weighs in a clash: what it would hit with, and how fast it comes. */
export function clashMass(damage: number, radius: number, speedMul: number): number {
  return damage * radius * speedMul;
}

/** Retained capability fraction when a stronger non-counter shaft drives through a weaker one. */
function attenuatedKeep(strongerMass: number, weakerMass: number): number {
  const ratio = strongerMass > 0 ? Math.min(1, weakerMass / strongerMass) : 0.5;
  return Math.max(0.35, Math.min(0.85, 1 - ratio * 0.55));
}

export const OVERPOWER = 1.6;

export function resolveClash(a: AstraId, b: AstraId, massA = 1, massB = 1): ClashOutcome {
  // 1. Mirror matches always negate each other.
  if (a === b) {
    if (a === "brahma" || a === "brahmashira") {
      return {
        killA: true,
        killB: true,
        text: "COSMIC CLASH",
        sub: a === "brahmashira" ? "Two Brahmashirshas unmake each other" : "Two Brahmastras unmake each other",
        kind: "cosmic",
        purify: true,
      };
    }
    if (a === "pashupata") {
      return {
        killA: true,
        killB: true,
        text: "RUDRA EQUILIBRIUM",
        sub: "Two Pashupatastras annul in cosmic fire",
        kind: "cosmic",
        purify: true,
      };
    }
    if (a === "vaishnava") {
      return {
        killA: true,
        killB: true,
        text: "VAISHNAVA EQUILIBRIUM",
        sub: "Mirror Vaishnavastras dissolve in radiance",
        kind: "cosmic",
        purify: true,
      };
    }
    if (a === "vasavi") {
      return {
        killA: true,
        killB: true,
        text: "SHAKTI CLASH",
        sub: "Two Vasavi Shaktis shatter in golden thunder",
        kind: "cosmic",
        purify: false,
      };
    }
    if (a === "narayana") {
      return {
        killA: true,
        killB: true,
        text: "DIVINE STALEMATE",
        sub: "Mirror Narayanastras quiet the sky",
        kind: "cosmic",
        purify: false,
      };
    }
    if (a === "vajra") {
      return {
        killA: true,
        killB: true,
        text: "THUNDERCLAP",
        sub: "Two Vajrastras cancel in lightning",
        kind: "cosmic",
        purify: false,
      };
    }
    return {
      killA: true,
      killB: true,
      text: "ASTRA CLASH",
      sub: "Equal astras break on each other",
      kind: a === "vayu" ? "gust" : "sparks",
      purify: false,
    };
  }

  // 2. Supreme astras cannot be negated except by releasing the exact same astra.
  const supA = isSupremeAstra(a);
  const supB = isSupremeAstra(b);
  if (supA && supB) {
    // Two different supreme astras collide: neither is negated, both surge past slightly shaken.
    return {
      killA: false,
      killB: false,
      keepA: 0.75,
      keepB: 0.75,
      text: "SUPREME CLASH",
      sub: "Neither supreme astra yields",
      kind: "cosmic",
      purify: false,
    };
  }
  if (supA || supB) {
    const label = (supA ? a : b).toUpperCase() + "STRA";
    return {
      killA: !supA,
      killB: !supB,
      keepA: supA ? 1 : undefined,
      keepB: supB ? 1 : undefined,
      text: label.replace("BRAHMASTRA", "BRAHMASTRA").replace("NARAYANASTRA", "NARAYANASTRA"),
      sub: "Only its mirror can negate a supreme astra",
      kind: "cosmic",
      purify: false,
    };
  }

  // 3. True elemental / lore counters -> full negation of the countered astra.
  if (pair(a, b, "agni", "varuna") || pair(a, b, "agni", "parjanya") || pair(a, b, "agni", "somastra")) {
    return {
      killA: true,
      killB: true,
      text: "NEGATED",
      sub: pair(a, b, "agni", "somastra") ? "Lunar frost quenches the flame" : "Fire dies in the torrent",
      kind: "steam",
      purify: false,
    };
  }
  if (a === "garuda" && (b === "naga" || b === "nagapasha")) {
    return { killA: false, killB: true, keepA: 0.55, text: "GARUDA STRIKES", sub: "The serpent is torn from the sky", kind: "feather", purify: false };
  }
  if (b === "garuda" && (a === "naga" || a === "nagapasha")) {
    return { killA: true, killB: false, keepB: 0.55, text: "GARUDA STRIKES", sub: "The serpent is torn from the sky", kind: "feather", purify: false };
  }
  const bCountersA = HARD_COUNTERS[a]?.includes(b) ?? false;
  const aCountersB = HARD_COUNTERS[b]?.includes(a) ?? false;
  if (bCountersA && aCountersB) {
    return {
      killA: true,
      killB: true,
      text: "NEGATED",
      sub: "Opposing astras cancel cleanly",
      kind: pair(a, b, "surya", "varuna") || pair(a, b, "surya", "parjanya") ? "steam" : "sparks",
      purify: false,
    };
  }
  if (aCountersB) {
    const isWind = a === "vayu";
    const keep = isWind ? 0.45 : undefined;
    return {
      killA: !isWind,
      killB: true,
      keepA: keep,
      text: isWind ? "GUST NEGATES" : "NEGATED",
      sub: isWind ? "Vayavyastra disperses the incoming astra" : "The counter-astra neutralizes the threat",
      kind: isWind ? "gust" : "sparks",
      purify: false,
    };
  }
  if (bCountersA) {
    const isWind = b === "vayu";
    const keep = isWind ? 0.45 : undefined;
    return {
      killA: true,
      killB: !isWind,
      keepB: keep,
      text: isWind ? "GUST NEGATES" : "NEGATED",
      sub: isWind ? "Vayavyastra disperses the incoming astra" : "The counter-astra neutralizes the threat",
      kind: isWind ? "gust" : "sparks",
      purify: false,
    };
  }

  // 4. Non-counter mismatch: the stronger astra is NOT negated — it continues at reduced capability!
  if (a === "basic" && b === "basic") {
    return {
      killA: true,
      killB: true,
      text: "ASTRA CLASH",
      sub: "The shafts break on each other",
      kind: "sparks",
      purify: false,
    };
  }
  if (massA >= massB) {
    const keep = attenuatedKeep(massA, massB);
    return {
      killA: false,
      killB: true,
      keepA: keep,
      text: "WEAKENED",
      sub: `Not a true counter — breaks through at ${Math.round(keep * 100)}% power`,
      kind: "sparks",
      purify: false,
    };
  }
  const keep = attenuatedKeep(massB, massA);
  return {
    killA: true,
    killB: false,
    keepB: keep,
    text: "WEAKENED",
    sub: `Not a true counter — breaks through at ${Math.round(keep * 100)}% power`,
    kind: "sparks",
    purify: false,
  };
}
