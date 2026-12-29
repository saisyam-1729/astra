/** Concise Battle Breakdown card for duel and raid victory/defeat overlays. */
import { hudFontScale } from "../engine/settings";
import type { ChronicleEntry, PostMatchBreakdown } from "../progression/chronicle";
import { formatPostMatchBreakdown } from "../progression/chronicle";

const DISPLAY = "Cinzel, Palatino Linotype, Palatino, serif";
const FONT = "Inter, Segoe UI, sans-serif";

export function breakdownFor(entry: ChronicleEntry | null): PostMatchBreakdown | null {
  return entry ? formatPostMatchBreakdown(entry) : null;
}

export function postMatchCardHeight(breakdown: PostMatchBreakdown | null, compact = false): number {
  if (!breakdown) return 0;
  const rows = Math.min(breakdown.stats.length, compact ? 4 : 5);
  return (compact ? 28 : 34) + rows * (compact ? 16 : 18) + (compact ? 28 : 34);
}

export function drawPostMatchCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  breakdown: PostMatchBreakdown,
  compact = false,
): number {
  const scale = hudFontScale();
  const h = postMatchCardHeight(breakdown, compact);
  ctx.save();
  ctx.fillStyle = "rgba(18, 10, 8, 0.82)";
  ctx.strokeStyle = "rgba(240, 215, 140, 0.55)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  const r = 10;
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f6e2a8";
  ctx.font = `700 ${Math.round((compact ? 13 : 15) * scale)}px ${DISPLAY}`;
  ctx.fillText("Battle Breakdown", x + w / 2, y + (compact ? 14 : 16));

  const stats = breakdown.stats.slice(0, compact ? 4 : 5);
  const rowH = compact ? 16 : 18;
  let sy = y + (compact ? 30 : 36);
  ctx.font = `600 ${Math.round((compact ? 11 : 12) * scale)}px ${FONT}`;
  for (const row of stats) {
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(248, 237, 212, 0.72)";
    ctx.fillText(row.label, x + 14, sy);
    ctx.textAlign = "right";
    ctx.fillStyle = "#fff4d8";
    ctx.fillText(row.value, x + w - 14, sy);
    sy += rowH;
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "#e8d8bc";
  ctx.font = `italic ${Math.round((compact ? 11 : 12) * scale)}px ${FONT}`;
  const insight = breakdown.insight.length > 92 ? `${breakdown.insight.slice(0, 90)}…` : breakdown.insight;
  ctx.fillText(insight, x + w / 2, y + h - (compact ? 14 : 16));
  ctx.restore();
  return h;
}
