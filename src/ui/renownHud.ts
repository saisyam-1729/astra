/** Campaign Renown rank title and progress bar for the Durg map header. */
import { renownRankFor } from "../progression/renown";
import type { AccountMeta } from "../progression/saveStore";
import { equippedCosmeticName } from "./cosmeticsView";

const DISPLAY = "Cinzel, Palatino Linotype, Palatino, serif";
const FONT = "Inter, Segoe UI, sans-serif";

export function renownHudLabel(meta: AccountMeta): { title: string; detail: string; progress: number } {
  const rank = renownRankFor(meta.renownPoints);
  const cosmetic = equippedCosmeticName(meta, "title");
  const title = cosmetic ? `${rank.title}  ·  ${cosmetic}` : rank.title;
  const detail = rank.nextMinPoints == null
    ? `${rank.points} Renown`
    : `${rank.points} / ${rank.nextMinPoints} Renown`;
  return { title, detail, progress: rank.progress };
}

export function drawRenownHud(
  ctx: CanvasRenderingContext2D,
  meta: AccountMeta,
  cx: number,
  y: number,
  width: number,
  short: boolean,
): void {
  const hud = renownHudLabel(meta);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${short ? 11 : 13}px ${DISPLAY}`;
  ctx.fillStyle = "#5a3418";
  ctx.fillText(hud.title, cx, y);
  const bw = Math.min(width, short ? 160 : 220);
  const bh = short ? 5 : 7;
  const x = cx - bw / 2;
  const by = y + (short ? 10 : 12);
  ctx.fillStyle = "rgba(70, 40, 15, 0.28)";
  ctx.fillRect(x, by, bw, bh);
  ctx.fillStyle = "#c9542a";
  ctx.fillRect(x, by, bw * Math.max(0.04, Math.min(1, hud.progress)), bh);
  ctx.font = `600 ${short ? 10 : 11}px ${FONT}`;
  ctx.fillStyle = "#6a4524";
  ctx.fillText(hud.detail, cx, by + bh + (short ? 9 : 11));
}
