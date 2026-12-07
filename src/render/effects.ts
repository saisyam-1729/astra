/**
 * Painted impact effects. The sheet (Images/Gemini/Effects.png) is a 4x4 grid: one row per
 * element (fire, water, wind, light) and four frames from the start of the burst to its fade.
 * It is drawn additively over a black background, so no cut-out is needed.
 */
import type { AstraId } from "../engine/types";
import { getSheet } from "./assets";

const GRID = 4;

/** Rows of the second sheet (Effects3.png): clash, cosmic clash, wound, block. */
export const FX2 = { clash: 0, cosmic: 1, wound: 2, block: 3 } as const;

/** Row of the effects sheet for an astra, or -1 if it has no painted effect. */
export function effectRow(id: AstraId): number {
  switch (id) {
    case "agni":
    case "bhargava":
    case "vasavi":
      return 0;
    case "varuna":
    case "parjanya":
    case "somastra":
      return 1;
    case "vayu":
      return 2;
    case "surya":
    case "brahma":
    case "narayana":
    case "pashupata":
    case "vaishnava":
    case "brahmashira":
    case "shabdavedhi":
    case "indra":
    case "vajra":
      return 3;
    default:
      return -1;
  }
}

/**
 * Draws effect frame(s) for progress `t` (0..1), cross-fading neighbouring frames.
 * Returns false when the sheet has not loaded.
 */
export function drawEffect(
  ctx: CanvasRenderingContext2D,
  row: number,
  t: number,
  x: number,
  y: number,
  size: number,
  opts: { sheet?: "effects" | "effects2"; angle?: number; ax?: number } = {},
): boolean {
  const sheet = getSheet(opts.sheet ?? "effects");
  if (!sheet || row < 0 || row >= GRID) return false;
  const cell = sheet.naturalWidth / GRID;
  const f = Math.max(0, Math.min(GRID - 1, t * (GRID - 1)));
  const i = Math.floor(f);
  const frac = f - i;
  const grow = 0.85 + 0.3 * t;
  const d = size * grow;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  // Directional effects are painted with their origin left of centre and the spray pointing right.
  ctx.translate(x, y);
  if (opts.angle) ctx.rotate(opts.angle);
  const ox = -(opts.ax ?? 0.5) * d;
  for (const [frame, a] of [[i, 1 - frac], [Math.min(GRID - 1, i + 1), frac]] as const) {
    if (a <= 0.01) continue;
    ctx.globalAlpha = a;
    ctx.drawImage(sheet, frame * cell, row * cell, cell, cell, ox, -d / 2, d, d);
  }
  ctx.restore();
  return true;
}
