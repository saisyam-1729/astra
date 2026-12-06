import type { AstraId } from "../engine/types";

export type ClashKind = "sparks" | "steam" | "cosmic" | "feather" | "gust";

export interface ClashOutcome {
  killA: boolean;
  killB: boolean;
  text: string;
  sub: string;
  kind: ClashKind;
  purify: boolean;
  /** A surviving shaft keeps this fraction of its punch (1 = untouched). */
  keepA?: number;
  keepB?: number;
}

function pair(a: AstraId, b: AstraId, x: AstraId, y: AstraId): boolean {
  return (a === x && b === y) || (a === y && b === x);
}

/** How much a shaft weighs in a clash: what it would hit with, and how fast it comes. */
export function clashMass(damage: number, radius: number, speedMul: number): number {
  return damage * radius * speedMul;
}

/** The heavier shaft must outweigh the other by this much to punch through. */
export const OVERPOWER = 1.6;

export function resolveClash(a: AstraId, b: AstraId, massA = 1, massB = 1): ClashOutcome {
  if (a === "brahma" && b === "brahma") {
    return {
      killA: true,
      killB: true,
      text: "ASTRA CLASH",
      sub: "Two Brahmastras unmake each other",
      kind: "cosmic",
      purify: true,
    };
  }
  if (a === "brahma" || b === "brahma") {
    const brahmaIsA = a === "brahma";
    return {
      killA: !brahmaIsA,
      killB: brahmaIsA,
      text: "BRAHMASTRA",
      sub: "Nothing lesser holds",
      kind: "cosmic",
      purify: false,
    };
  }
  if (pair(a, b, "agni", "varuna") || pair(a, b, "agni", "parjanya")) {
    return {
      killA: true,
      killB: true,
      text: "ASTRA CLASH",
      sub: "Fire dies in the rain",
      kind: "steam",
      purify: false,
    };
  }
  if (a === "garuda" && b === "naga") {
    return { killA: false, killB: true, text: "GARUDA STRIKES", sub: "The serpent is torn from the sky", kind: "feather", purify: false };
  }
  if (b === "garuda" && a === "naga") {
    return { killA: true, killB: false, text: "GARUDA STRIKES", sub: "The serpent is torn from the sky", kind: "feather", purify: false };
  }
  if (a === "vayu" && b !== "vayu") {
    return { killA: false, killB: true, text: "GUST", sub: "Vayavyastra scatters the shaft", kind: "gust", purify: false };
  }
  if (b === "vayu" && a !== "vayu") {
    return { killA: true, killB: false, text: "GUST", sub: "Vayavyastra scatters the shaft", kind: "gust", purify: false };
  }
  if (massA > massB * OVERPOWER) {
    return { killA: false, killB: true, keepA: Math.max(0.35, 1 - (massB / massA) * 0.8), text: "OVERPOWERED", sub: "The heavier shaft drives through", kind: "sparks", purify: false };
  }
  if (massB > massA * OVERPOWER) {
    return { killA: true, killB: false, keepB: Math.max(0.35, 1 - (massA / massB) * 0.8), text: "OVERPOWERED", sub: "The heavier shaft drives through", kind: "sparks", purify: false };
  }
  return {
    killA: true,
    killB: true,
    text: "ASTRA CLASH",
    sub: "The shafts break on each other",
    kind: "sparks",
    purify: false,
  };
}
