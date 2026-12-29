/** Consolidated Achievements / Feats screen with Duel, Raid, and Campaign filters. */
import type { Hotspot } from "../engine/types";
import {
  listUnifiedAchievements,
  summarizeAchievements,
  type AchievementFilter,
} from "../progression/achievements";
import type { Profile } from "../progression/profile";
import type { AccountMeta } from "../progression/saveStore";

const DISPLAY = "Cinzel, Palatino Linotype, Palatino, serif";
const FONT = "Inter, Segoe UI, sans-serif";

const FILTERS: { id: AchievementFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "duel", label: "Duel" },
  { id: "raid", label: "Raid" },
  { id: "campaign", label: "Campaign" },
];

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

export function drawAchievements(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  profile: Pick<Profile, "feats" | "battlesWon" | "ladderCleared" | "totalHeadshots" | "totalDamage" | "astraClashes">,
  meta: AccountMeta,
  filter: AchievementFilter,
): Hotspot[] {
  const spots: Hotspot[] = [];
  const summary = summarizeAchievements(profile, meta);
  const items = listUnifiedAchievements(profile, meta, filter);
  ctx.fillStyle = "rgba(6, 3, 10, 0.82)";
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = "#f6e2a8";
  ctx.font = `700 30px ${DISPLAY}`;
  ctx.fillText("Achievements", w / 2, 40);
  ctx.font = `13px ${FONT}`;
  ctx.fillStyle = "#f0d8c0";
  ctx.fillText(
    `${summary.earned} / ${summary.total}   ·   Duel ${summary.byCategory.duel.earned}/${summary.byCategory.duel.total}   ·   Raid ${summary.byCategory.raid.earned}/${summary.byCategory.raid.total}   ·   Campaign ${summary.byCategory.campaign.earned}/${summary.byCategory.campaign.total}`,
    w / 2,
    64,
  );

  const tabW = Math.min(120, (w - 48) / 4);
  FILTERS.forEach((tab, i) => {
    const x = w / 2 - (tabW * 4 + 18) / 2 + i * (tabW + 6);
    spots.push({ id: `feats-filter-${tab.id}`, x, y: 78, w: tabW, h: 30 });
    ctx.fillStyle = filter === tab.id ? "rgba(240, 215, 140, 0.22)" : "rgba(10, 5, 12, 0.62)";
    ctx.strokeStyle = "#f0d78c";
    ctx.lineWidth = 1.4;
    round(ctx, x, 78, tabW, 30, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f8edd4";
    ctx.font = `600 13px ${DISPLAY}`;
    ctx.fillText(tab.label, x + tabW / 2, 94);
  });

  const cols = w >= 640 ? 2 : 1;
  const gap = 10;
  const cw = Math.min(420, (w - 40 - gap * (cols - 1)) / cols);
  const left = w / 2 - (cw * cols + gap * (cols - 1)) / 2;
  const top = 118;
  const rows = Math.ceil(items.length / cols);
  const rowH = Math.max(42, Math.min(62, (h - top - 70) / Math.max(1, rows) - 6));
  items.forEach((item, i) => {
    const col = Math.floor(i / rows);
    const row = i % rows;
    const x = left + col * (cw + gap);
    const y = top + row * (rowH + 6);
    ctx.globalAlpha = item.earned ? 1 : 0.5;
    ctx.fillStyle = "rgba(12, 6, 14, 0.88)";
    ctx.strokeStyle = item.earned ? "#e6c15a" : "rgba(240,215,140,0.35)";
    round(ctx, x, y, cw, rowH, 8);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.fillStyle = item.earned ? "#e6c15a" : "rgba(248,237,212,0.5)";
    ctx.font = `700 18px ${DISPLAY}`;
    ctx.fillText(item.earned ? "★" : "☆", x + 12, y + rowH / 2 + 2);
    ctx.fillStyle = item.earned ? "#f6e2a8" : "#f3e6d4";
    ctx.font = `700 14px ${DISPLAY}`;
    ctx.fillText(item.name, x + 38, y + 16);
    ctx.fillStyle = "#f3e6d4";
    ctx.font = `11px ${FONT}`;
    ctx.fillText(`${item.hint}  ·  ${item.rewardLabel}`, x + 38, y + 34, cw - 50);
    ctx.globalAlpha = 1;
  });

  spots.push({ id: "feats-back", x: w / 2 - 90, y: h - 56, w: 180, h: 40 });
  ctx.fillStyle = "rgba(10, 5, 12, 0.62)";
  ctx.strokeStyle = "#f0d78c";
  round(ctx, w / 2 - 90, h - 56, 180, 40, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f8edd4";
  ctx.font = `600 14px ${DISPLAY}`;
  ctx.textAlign = "center";
  ctx.fillText("Return", w / 2, h - 35);
  return spots;
}
