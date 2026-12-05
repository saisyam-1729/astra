import type { AstraId } from "../engine/types";

export type ClashKind = "sparks" | "steam" | "cosmic" | "feather" | "gust";

export interface ClashOutcome {
  killA: boolean;
  killB: boolean;
  text: string;
  sub: string;
  kind: ClashKind;
  purify: boolean;
}

function pair(a: AstraId, b: AstraId, x: AstraId, y: AstraId): boolean {
  return (a === x && b === y) || (a === y && b === x);
}

export function resolveClash(a: AstraId, b: AstraId): ClashOutcome {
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
  return {
    killA: true,
    killB: true,
    text: "ASTRA CLASH",
    sub: "The shafts break on each other",
    kind: "sparks",
    purify: false,
  };
}
