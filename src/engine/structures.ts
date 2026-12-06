/**
 * The two parts of an archer's rig besides the archer: the horse team ahead of the chariot and the
 * chariot itself. Both can be shot, so they get hit shapes in world space (shared with the renderer).
 */
import type { Archer } from "./types";

export const HORSE_HP = 70;
export const CHARIOT_HP = 90;

export interface Ellipse {
  x: number;
  y: number;
  rx: number;
  ry: number;
}

export interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export function horseShape(a: Archer): Ellipse {
  return { x: a.x + a.facing * 190, y: a.y + 24, rx: 104, ry: 58 };
}

export function chariotBox(a: Archer): Box {
  return { x0: a.x - 150, x1: a.x + 150, y0: a.y + 22, y1: a.y + 96 };
}

export function chariotCentre(a: Archer): { x: number; y: number } {
  const b = chariotBox(a);
  return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
}

/** Which part of the rig a shaft of the given radius is touching, if any. */
export function structureAt(foe: Archer, x: number, y: number, r: number): "horse" | "chariot" | null {
  if (!foe.horsesDown) {
    const h = horseShape(foe);
    const dx = (x - h.x) / (h.rx + r);
    const dy = (y - h.y) / (h.ry + r);
    if (dx * dx + dy * dy <= 1) return "horse";
  }
  if (!foe.wrecked) {
    const b = chariotBox(foe);
    if (x >= b.x0 - r && x <= b.x1 + r && y >= b.y0 - r && y <= b.y1 + r) return "chariot";
  }
  return null;
}
