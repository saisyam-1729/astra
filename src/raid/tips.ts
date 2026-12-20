/**
 * First-meeting tips: the first time a player scouts a durg with ground they have not met before
 * (banked slopes, a spiked Kantaka gate, a moat), a one-off panel explains it and points at it.
 * Features are read from the fortress itself, not from durg numbers, so new layouts still work.
 */
import type { RaidBattle } from "./engine";
import { GRID, TERRAIN_MOAT, TERRAIN_SLOPE } from "./model";

export type TipId = "slope" | "kantaka" | "moat";

/** The order tips come in when one durg brings several at once. */
export const TIP_ORDER: TipId[] = ["slope", "kantaka", "moat"];

export const TIPS: Record<TipId, { title: string; text: string }> = {
  slope: {
    title: "Banked earth",
    text: "The walls stand on earthen banks. Troops climb them at half speed, so they stay longer under the archers. Vanara scramble up at full speed.",
  },
  kantaka: {
    title: "Kantaka Dwar",
    text: "An iron-spiked gate. War elephants that ram it are wounded by its spikes. Let Vanara or Padati break it, or send the Gaja another way.",
  },
  moat: {
    title: "The moat",
    text: "No troop can land in the water, and wading is slow. Gaja wade at full pace, riders are slowest. The causeway to the gate stays dry.",
  },
};

/** Tile to point at for each feature the durg has, picked toward the right corner of the view (clear of the HUD and tray). */
export function tipAnchors(b: RaidBattle): Partial<Record<TipId, { x: number; y: number }>> {
  const out: Partial<Record<TipId, { x: number; y: number }>> = {};
  const score = (x: number, y: number) => x - y - Math.abs(x + y - GRID) * 0.3;
  const best: Partial<Record<TipId, number>> = {};
  const consider = (id: TipId, x: number, y: number) => {
    const s = score(x, y);
    if (best[id] === undefined || s > best[id]!) {
      best[id] = s;
      out[id] = { x, y };
    }
  };
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const t = b.terrainAt(x + 0.5, y + 0.5);
      if (t === TERRAIN_SLOPE) consider("slope", x + 0.5, y + 0.5);
      else if (t === TERRAIN_MOAT) consider("moat", x + 0.5, y + 0.5);
    }
  }
  for (const bd of b.buildings) if (bd.kind === "kantaka") consider("kantaka", bd.x + 0.5, bd.y + 0.5);
  return out;
}

/** The first tip this durg has that the player has not seen yet, or null. */
export function pendingTip(b: RaidBattle, seen: readonly string[]): TipId | null {
  const here = tipAnchors(b);
  return TIP_ORDER.find((id) => here[id] && !seen.includes(id)) ?? null;
}
