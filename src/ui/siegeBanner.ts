/** Pre-duel Siege Consequences banner shown on raid victory and the commander-duel handoff. */
const DISPLAY = "Cinzel, Palatino Linotype, Palatino, serif";
const FONT = "Inter, Segoe UI, sans-serif";

export function drawSiegeBanner(
  ctx: CanvasRenderingContext2D,
  w: number,
  y: number,
  lines: readonly string[],
): void {
  if (!lines.length) return;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 13px ${DISPLAY}`;
  ctx.fillStyle = "#ffd86b";
  ctx.fillText("Siege Consequences", w / 2, y);
  ctx.font = `600 12px ${FONT}`;
  ctx.fillStyle = "#ffe9b0";
  lines.slice(0, 5).forEach((line, i) => {
    ctx.fillText(line, w / 2, y + 18 + i * 16);
  });
}
