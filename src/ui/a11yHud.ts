/** Accessibility layout and high-contrast raid markers. */
import { hudFontScale, settings } from "../engine/settings";

export function scaledHudSize(size: number): number {
  return size * hudFontScale();
}

/** Narrow raid hero/order button: left thumb when left-handed HUD is on. */
export function raidActionButtonX(w: number, btnW: number, leftHanded = settings().leftHandedHud): number {
  return leftHanded ? 16 : w / 2 - btnW / 2;
}

export function dodgeButtonXs(w: number, bs: number, leftHanded = settings().leftHandedHud): { left: number; right: number } {
  if (leftHanded) return { left: w - 20 - bs - 62, right: w - 20 - bs };
  return { left: 20, right: w - 20 - bs };
}

export function colorblindDeployDash(k: number, safe = settings().colorblindSafe): number[] {
  return safe ? [10 * k, 4 * k, 2 * k, 4 * k] : [6 * k, 5 * k];
}

export function colorblindRangeDash(k: number, safe = settings().colorblindSafe): number[] {
  return safe ? [9 * k, 3 * k, 2 * k, 3 * k] : [7 * k, 5 * k];
}

export function drawColorblindDeployMarks(
  ctx: CanvasRenderingContext2D,
  points: { x: number; y: number }[],
  k: number,
  safe = settings().colorblindSafe,
): void {
  if (!safe || points.length === 0) return;
  ctx.save();
  ctx.fillStyle = "#fff4a8";
  ctx.strokeStyle = "#1a1208";
  ctx.lineWidth = 1.4 * k;
  for (let i = 0; i < points.length; i += 3) {
    const p = points[i];
    const s = 5.5 * k;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - s);
    ctx.lineTo(p.x + s, p.y);
    ctx.lineTo(p.x, p.y + s);
    ctx.lineTo(p.x - s, p.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawColorblindRangeBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  k: number,
  kind: "mandir" | "ward" | "defense",
  safe = settings().colorblindSafe,
): void {
  if (!safe) return;
  ctx.save();
  ctx.lineWidth = 2 * k;
  ctx.strokeStyle = "#fff8dc";
  ctx.fillStyle = kind === "mandir" ? "#ffe078" : kind === "ward" ? "#d6a4ff" : "#ff8c5a";
  const s = 8 * k;
  ctx.beginPath();
  if (kind === "mandir") {
    ctx.rect(x - s, y - s, s * 2, s * 2);
  } else if (kind === "ward") {
    ctx.moveTo(x, y - s);
    ctx.lineTo(x + s, y + s);
    ctx.lineTo(x - s, y + s);
    ctx.closePath();
  } else {
    ctx.arc(x, y, s, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawColorblindStarBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  filled: boolean,
  safe = settings().colorblindSafe,
): void {
  if (!safe) return;
  ctx.save();
  ctx.strokeStyle = filled ? "#fff8dc" : "#c8b48a";
  ctx.fillStyle = filled ? "#1a1208" : "transparent";
  ctx.lineWidth = Math.max(1.4, r * 0.12);
  const s = r * 0.38;
  ctx.beginPath();
  if (filled) {
    ctx.moveTo(x, y - s);
    ctx.lineTo(x + s, y);
    ctx.lineTo(x, y + s);
    ctx.lineTo(x - s, y);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.rect(x - s, y - s, s * 2, s * 2);
  }
  ctx.stroke();
  ctx.restore();
}
