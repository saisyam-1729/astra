/** Battle Chronicle: totals plus a paged list of recent duels and raids. */
import type { Hotspot } from "../engine/types";
import { hudFontScale } from "../engine/settings";
import {
  chronicleTotals,
  loadChronicle,
  type ChronicleEntry,
  type ChronicleTotals,
} from "../progression/chronicle";

const DISPLAY = "Cinzel, Palatino Linotype, Palatino, serif";
const FONT = "Inter, Segoe UI, sans-serif";

export const CHRONICLE_PAGE_SIZE = 5;

export function chroniclePageCount(entries: readonly ChronicleEntry[], pageSize = CHRONICLE_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(entries.length / pageSize));
}

export function chroniclePageSlice(
  entries: readonly ChronicleEntry[],
  page: number,
  pageSize = CHRONICLE_PAGE_SIZE,
): ChronicleEntry[] {
  const pages = chroniclePageCount(entries, pageSize);
  const safe = Math.max(0, Math.min(page, pages - 1));
  return entries.slice(safe * pageSize, safe * pageSize + pageSize);
}

export function chronicleRowTitle(entry: ChronicleEntry): string {
  if (entry.kind === "duel") return `${entry.won ? "Victory" : "Defeat"} vs ${entry.opponentName}`;
  return `${entry.fortName}  ·  ${entry.stars}★`;
}

export function chronicleRowDetail(entry: ChronicleEntry): string {
  if (entry.kind === "duel") {
    return `Accuracy ${entry.accuracyPct}%  ·  ${entry.hitsLanded}/${entry.shotsFired} hits  ·  ${entry.seconds}s`;
  }
  return `${entry.percent}%  ·  Lost ${entry.troopsLost}/${entry.troopsDeployed}  ·  ${entry.seconds}s`;
}

function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function button(ctx: CanvasRenderingContext2D, spots: Hotspot[], id: string, x: number, y: number, w: number, h: number, label: string): void {
  spots.push({ id, x, y, w, h });
  ctx.fillStyle = "rgba(10, 5, 12, 0.62)";
  ctx.strokeStyle = "#f0d78c";
  ctx.lineWidth = 1.5;
  round(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f8edd4";
  ctx.font = `600 ${Math.round(14 * hudFontScale())}px ${DISPLAY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textBaseline = "alphabetic";
}

function drawTotals(ctx: CanvasRenderingContext2D, totals: ChronicleTotals, x: number, y: number, w: number): void {
  const scale = hudFontScale();
  ctx.fillStyle = "rgba(16, 8, 14, 0.88)";
  ctx.strokeStyle = "#f0d78c";
  ctx.lineWidth = 1.4;
  round(ctx, x, y, w, 78, 10);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#f6e2a8";
  ctx.font = `700 ${Math.round(14 * scale)}px ${DISPLAY}`;
  ctx.fillText(`${totals.totalBattles} battles recorded`, x + w / 2, y + 20);
  ctx.font = `600 ${Math.round(12 * scale)}px ${FONT}`;
  ctx.fillStyle = "#f3e6d4";
  ctx.fillText(
    `Duels ${totals.duelsPlayed}  ·  Win ${totals.duelWinRatePct}%  ·  Acc ${totals.avgDuelAccuracyPct}%  ·  Clashes ${totals.totalClashesWon}`,
    x + w / 2,
    y + 42,
  );
  ctx.fillText(
    `Raids ${totals.raidsPlayed}  ·  3★ ${totals.threeStarRaids}  ·  Avg destruction ${totals.avgRaidPercent}%`,
    x + w / 2,
    y + 62,
  );
}

export function drawChronicle(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  page: number,
  entries: readonly ChronicleEntry[] = loadChronicle(),
): Hotspot[] {
  const spots: Hotspot[] = [];
  const scale = hudFontScale();
  ctx.fillStyle = "rgba(6, 3, 10, 0.78)";
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = "#f6e2a8";
  ctx.font = `700 ${Math.round(34 * scale)}px ${DISPLAY}`;
  ctx.fillText("Battle Chronicle", w / 2, 48);

  const panelW = Math.min(640, w - 36);
  const x = (w - panelW) / 2;
  drawTotals(ctx, chronicleTotals(entries), x, 68, panelW);

  const pages = chroniclePageCount(entries);
  const safePage = Math.max(0, Math.min(page, pages - 1));
  const slice = chroniclePageSlice(entries, safePage);
  const compact = h < 640;
  const rowH = compact ? 52 : 60;
  let y = 160;
  if (!slice.length) {
    ctx.fillStyle = "#f0d8c0";
    ctx.font = `${Math.round(15 * scale)}px ${FONT}`;
    ctx.fillText("No battles recorded yet. Finish a duel or raid to write the first page.", w / 2, y + 40);
  } else {
    for (const entry of slice) {
      ctx.fillStyle = "rgba(16, 8, 14, 0.86)";
      ctx.strokeStyle = entry.kind === "duel" ? "rgba(240, 215, 140, 0.45)" : "rgba(255, 170, 110, 0.45)";
      ctx.lineWidth = 1.2;
      round(ctx, x, y, panelW, rowH - 8, 8);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = "left";
      ctx.fillStyle = "#f6e2a8";
      ctx.font = `700 ${Math.round(15 * scale)}px ${DISPLAY}`;
      ctx.fillText(chronicleRowTitle(entry), x + 16, y + 20);
      ctx.fillStyle = "#f0d8c0";
      ctx.font = `${Math.round(12 * scale)}px ${FONT}`;
      ctx.fillText(chronicleRowDetail(entry), x + 16, y + 40);
      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(240, 215, 140, 0.7)";
      ctx.font = `600 ${Math.round(11 * scale)}px ${FONT}`;
      ctx.fillText(entry.kind === "duel" ? "Duel" : entry.daily ? "Daily Raid" : "Raid", x + panelW - 16, y + 22);
      y += rowH;
    }
  }

  const by = compact ? h - 52 : h - 72;
  button(ctx, spots, "chronicle-back", 28, by, 120, 36, "Return");
  if (pages > 1) {
    button(ctx, spots, "chronicle-prev", w / 2 - 180, by, 80, 36, "Prev");
    button(ctx, spots, "chronicle-next", w / 2 + 100, by, 80, 36, "Next");
    ctx.fillStyle = "#f6e2a8";
    ctx.font = `${Math.round(14 * scale)}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText(`${safePage + 1} / ${pages}`, w / 2, by + 24);
  }
  return spots;
}
