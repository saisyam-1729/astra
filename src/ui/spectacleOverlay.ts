/** Canvas helpers for Astra Spectacle beats: camera push-in and radial vignette. */
import type { SpectacleSample } from "../render/spectacle";

export function idleSpectacleSample(): SpectacleSample {
  return { active: false, kind: null, timeScale: 1, zoomBoost: 1, vignetteAlpha: 0, focusX: 0, focusY: 0 };
}

/** Subtle camera push toward the beat focus. Zoom stays near 1 when reduced motion is on. */
export function applySpectacleCamera(
  camX: number,
  camY: number,
  zoom: number,
  sample: SpectacleSample,
): { camX: number; camY: number; zoom: number } {
  if (!sample.active || sample.zoomBoost === 1) return { camX, camY, zoom };
  const pull = Math.min(0.28, (sample.zoomBoost - 1) * 2.2);
  return {
    camX: camX + (sample.focusX - camX) * pull,
    camY: camY + (sample.focusY - camY) * pull,
    zoom: zoom * sample.zoomBoost,
  };
}

export function worldFocusToScreen(
  focusX: number,
  focusY: number,
  camX: number,
  camY: number,
  zoom: number,
  w: number,
  h: number,
): { x: number; y: number } {
  return {
    x: (focusX - camX) * zoom + w / 2,
    y: (focusY - camY) * zoom + h / 2,
  };
}

/** Gold/crimson radial vignette. Alpha 0 draws nothing. */
export function drawSpectacleVignette(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sample: SpectacleSample,
  focusScreen?: { x: number; y: number },
): void {
  if (sample.vignetteAlpha <= 0.01) return;
  const cx = focusScreen?.x ?? w / 2;
  const cy = focusScreen?.y ?? h / 2;
  const radius = Math.max(w, h) * 0.72;
  const g = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.18, cx, cy, radius);
  const a = Math.max(0, Math.min(0.45, sample.vignetteAlpha));
  g.addColorStop(0, "rgba(0,0,0,0)");
  g.addColorStop(0.55, `rgba(120, 48, 18, ${a * 0.28})`);
  g.addColorStop(1, `rgba(92, 18, 22, ${a})`);
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
