/** Unified Campaign Hub "What's Next?" objective card and CTA routing. */
import type { Hotspot } from "../engine/types";
import {
  nextCampaignObjective,
  type CampaignObjective,
  type FtueState,
} from "../progression/ftue";
import { freshFtueState } from "../progression/ftue";
import type { AccountMeta } from "../progression/saveStore";

const DISPLAY = "Cinzel, Palatino Linotype, Palatino, serif";
const FONT = "Inter, Segoe UI, sans-serif";

export type HubCtaKind = "duel" | "raid" | "daily" | "treasury";

export interface HubCta {
  kind: HubCtaKind;
  chapter: number;
}

export function ftueOf(meta: AccountMeta): FtueState {
  return meta.ftue ?? freshFtueState();
}

export function campaignObjectiveFor(
  meta: AccountMeta,
  ladderCleared: number,
  raidBestStars: readonly number[],
  dailyDone: boolean,
): CampaignObjective {
  return nextCampaignObjective({
    ftue: ftueOf(meta),
    ladderCleared,
    raidBestStars,
    dailyDone,
  });
}

export function hubCtaFor(objective: CampaignObjective): HubCta {
  if (objective.kind === "daily") return { kind: "daily", chapter: objective.targetChapter ?? 0 };
  if (objective.kind === "mastery" && objective.ctaLabel === "Open Treasury") return { kind: "treasury", chapter: 0 };
  if (objective.kind === "duel" || objective.ftueStepId === "first_duel_aim" || objective.ftueStepId === "first_duel_counter") {
    return { kind: "duel", chapter: objective.targetChapter ?? 0 };
  }
  if (objective.ftueStepId === "first_breach_duel") return { kind: "duel", chapter: objective.targetChapter ?? 0 };
  return { kind: "raid", chapter: objective.targetChapter ?? 0 };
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

export function drawNextObjectiveCard(
  ctx: CanvasRenderingContext2D,
  spots: Hotspot[],
  objective: CampaignObjective,
  x: number,
  y: number,
  w: number,
  h: number,
  parchment = false,
): void {
  ctx.fillStyle = parchment ? "rgba(255, 244, 214, 0.88)" : "rgba(16, 8, 14, 0.82)";
  ctx.strokeStyle = parchment ? "#8a5a28" : "#f0d78c";
  ctx.lineWidth = 1.5;
  round(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = parchment ? "#6a3e18" : "#f6e2a8";
  ctx.font = `700 ${h < 52 ? 12 : 14}px ${DISPLAY}`;
  ctx.fillText("What's Next?", x + 12, y + 14);
  ctx.font = `700 ${h < 52 ? 12 : 13}px ${FONT}`;
  ctx.fillStyle = parchment ? "#3e2410" : "#fff4d8";
  ctx.fillText(objective.title, x + 12, y + (h < 52 ? 28 : 34), w - 128);
  if (h >= 36) {
    ctx.font = `500 ${h < 52 ? 10 : 11}px ${FONT}`;
    ctx.fillStyle = parchment ? "#6a4524" : "#f0d8c0";
    ctx.fillText(objective.subtitle, x + 12, y + (h < 52 ? 40 : 52), w - 128);
  }
  const bw = Math.min(112, w * 0.34);
  const bh = Math.min(32, h - 16);
  const bx = x + w - bw - 10;
  const by = y + (h - bh) / 2;
  spots.push({ id: "hub-cta", x: bx, y: by, w: bw, h: bh });
  ctx.fillStyle = "#c9542a";
  round(ctx, bx, by, bw, bh, 6);
  ctx.fill();
  ctx.fillStyle = "#fff8e8";
  ctx.font = `700 11px ${DISPLAY}`;
  ctx.textAlign = "center";
  ctx.fillText(objective.ctaLabel, bx + bw / 2, by + bh / 2 + 1, bw - 8);
}
