/** Compact non-blocking FTUE objective pill with Skip Tutorial. */
import type { Hotspot } from "../engine/types";
import { FTUE_STEPS, nextFtueStep, type FtueState, type FtueStepDef } from "../progression/ftue";

const DISPLAY = "Cinzel, Palatino Linotype, Palatino, serif";
const FONT = "Inter, Segoe UI, sans-serif";

export function activeFtueStep(state: FtueState): FtueStepDef | null {
  return nextFtueStep(state);
}

export function drawFtuePill(
  ctx: CanvasRenderingContext2D,
  spots: Hotspot[],
  state: FtueState,
  w: number,
  y = 10,
): void {
  const step = nextFtueStep(state);
  if (!step) return;
  const pw = Math.min(520, w - 24);
  const ph = 46;
  const x = (w - pw) / 2;
  ctx.fillStyle = "rgba(18, 10, 8, 0.82)";
  ctx.strokeStyle = "#f0d78c";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, pw, ph, 10);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffe39a";
  ctx.font = `700 12px ${DISPLAY}`;
  ctx.fillText(`Step ${step.step}/${FTUE_STEPS.length}  ·  ${step.headline}`, x + 12, y + 16);
  ctx.fillStyle = "#f3e2bd";
  ctx.font = `500 11px ${FONT}`;
  ctx.fillText(step.detail, x + 12, y + 32, pw - 128);
  spots.push({ id: "ftue-skip", x: x + pw - 108, y: y + 9, w: 96, h: 28 });
  ctx.fillStyle = "#6d5a4a";
  ctx.beginPath();
  ctx.roundRect(x + pw - 108, y + 9, 96, 28, 6);
  ctx.fill();
  ctx.fillStyle = "#fff8e8";
  ctx.font = `700 11px ${DISPLAY}`;
  ctx.textAlign = "center";
  ctx.fillText("Skip Tutorial", x + pw - 60, y + 24);
}
