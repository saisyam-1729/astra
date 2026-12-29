/** Detect and draw one-time contextual hints and chapter unlock notices. */
import type { Hotspot } from "../engine/types";
import {
  CONTEXTUAL_HINTS,
  newlyUnlockedAtChapter,
  shouldShowHint,
  type ContextualHintId,
  type FtueState,
} from "../progression/ftue";
import type { RaidBattle } from "../raid/engine";

const DISPLAY = "Cinzel, Palatino Linotype, Palatino, serif";
const FONT = "Inter, Segoe UI, sans-serif";

export function detectRaidHint(b: RaidBattle): ContextualHintId | null {
  if (b.stage !== "battle" && b.stage !== "scout") return null;
  if (b.bridgeBurn.some((t) => t > 0)) return "burning_bridge";
  const turret = b.buildings.some((bd) => bd.kind === "astra_turret" && !bd.destroyed);
  const peetha = b.buildings.some((bd) => bd.kind === "trigger_peetha" && !bd.destroyed && !bd.captured);
  if (turret || peetha) return "peetha_turret";
  if (b.buildings.some((bd) => bd.kind === "tapa_stambha" && !bd.destroyed)) return "warded_tower";
  if (b.stage === "battle" && b.buildings.some((bd) => bd.kind === "mandir" && !bd.destroyed)) return "mandir_heal";
  if (b.stage === "battle" && (b.orderMode || b.focusTargetId != null)) return "rally_focus";
  return null;
}

export function detectDuelHint(incomingAstra: boolean): ContextualHintId | null {
  return incomingAstra ? "focus_intercept" : null;
}

export function visibleHint(state: FtueState, candidate: ContextualHintId | null): ContextualHintId | null {
  if (!candidate) return null;
  return shouldShowHint(state, candidate) ? candidate : null;
}

export function unlockNoticeLines(chapter: number): string[] {
  return newlyUnlockedAtChapter(chapter).summary;
}

export function drawHintBanner(
  ctx: CanvasRenderingContext2D,
  spots: Hotspot[],
  hintId: ContextualHintId,
  w: number,
  y: number,
): void {
  const hint = CONTEXTUAL_HINTS[hintId];
  const pw = Math.min(560, w - 24);
  const x = (w - pw) / 2;
  ctx.fillStyle = "rgba(22, 12, 8, 0.9)";
  ctx.strokeStyle = "#f0d78c";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, pw, 58, 10);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffe39a";
  ctx.font = `700 13px ${DISPLAY}`;
  ctx.fillText(hint.title, x + 12, y + 18);
  ctx.fillStyle = "#f3e2bd";
  ctx.font = `500 12px ${FONT}`;
  ctx.fillText(hint.text, x + 12, y + 38, pw - 88);
  spots.push({ id: "hint-dismiss", x: x + pw - 70, y: y + 15, w: 58, h: 28 });
  ctx.fillStyle = "#6d5a4a";
  ctx.beginPath();
  ctx.roundRect(x + pw - 70, y + 15, 58, 28, 6);
  ctx.fill();
  ctx.fillStyle = "#fff8e8";
  ctx.font = `700 11px ${DISPLAY}`;
  ctx.textAlign = "center";
  ctx.fillText("Got it", x + pw - 41, y + 30);
}

export function drawUnlockNotice(
  ctx: CanvasRenderingContext2D,
  spots: Hotspot[],
  lines: readonly string[],
  w: number,
  y: number,
): void {
  if (!lines.length) return;
  const pw = Math.min(560, w - 24);
  const ph = 52 + lines.length * 16;
  const x = (w - pw) / 2;
  ctx.fillStyle = "rgba(28, 18, 8, 0.92)";
  ctx.strokeStyle = "#ffd24a";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, pw, ph, 10);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffe39a";
  ctx.font = `700 13px ${DISPLAY}`;
  ctx.fillText("New forces unlocked", w / 2, y + 16);
  ctx.font = `600 12px ${FONT}`;
  ctx.fillStyle = "#f3e2bd";
  lines.forEach((line, i) => ctx.fillText(line, w / 2, y + 34 + i * 16, pw - 24));
  spots.push({ id: "unlock-dismiss", x: w / 2 - 40, y: y + ph - 30, w: 80, h: 22 });
  ctx.fillStyle = "#6d5a4a";
  ctx.beginPath();
  ctx.roundRect(w / 2 - 40, y + ph - 30, 80, 22, 6);
  ctx.fill();
  ctx.fillStyle = "#fff8e8";
  ctx.font = `700 11px ${DISPLAY}`;
  ctx.fillText("Got it", w / 2, y + ph - 18);
}
