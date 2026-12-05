/**
 * Parallax battlefield drawn from the painted layers (see tools/build_scenes.py): sky with a
 * low sun, mountains, the camp on the horizon, and a foreground of grass and broken weapons.
 * Far layers drift slowly with the camera; the foreground moves faster than the action.
 */
import { WORLD_W } from "../engine/math";
import { getSheet } from "./assets";

const CORE_W = 1600;
let fadedSky: HTMLCanvasElement | null = null;

/** The sky strip with its top and bottom edges faded out so it melts into the gradient behind. */
function skyStrip(img: HTMLImageElement): HTMLCanvasElement {
  if (fadedSky) return fadedSky;
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext("2d");
  if (!g) return c;
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = "destination-in";
  const ramp = g.createLinearGradient(0, 0, 0, c.height);
  ramp.addColorStop(0, "rgba(0,0,0,0)");
  ramp.addColorStop(0.3, "rgba(0,0,0,1)");
  ramp.addColorStop(0.9, "rgba(0,0,0,1)");
  ramp.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = ramp;
  g.fillRect(0, 0, c.width, c.height);
  fadedSky = c;
  return c;
}

/** Tiles a strip across the screen, mirroring alternate copies so the joins are seamless. */
function tile(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  iw: number,
  ih: number,
  w: number,
  baseY: number,
  scale: number,
  shift: number,
  alpha = 1,
): void {
  const dw = iw * scale;
  const dh = ih * scale;
  const start = Math.floor((-shift) / dw) - 1;
  ctx.globalAlpha = alpha;
  for (let i = start; i * dw + shift < w + dw; i++) {
    const x = i * dw + shift;
    if (x > w || x + dw < 0) continue;
    if (i % 2 === 0) {
      ctx.drawImage(img, x, baseY - dh, dw + 1, dh);
    } else {
      ctx.save();
      ctx.translate(x + dw, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, baseY - dh, dw + 1, dh);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}

/** Draws sky, mountains and camp. Returns false (draw nothing) until the layers have loaded. */
export function drawSceneBack(ctx: CanvasRenderingContext2D, w: number, h: number, camX: number, time: number): boolean {
  const sky = getSheet("sceneSky");
  const mountains = getSheet("sceneMountains");
  const camp = getSheet("sceneCamp");
  if (!sky || !mountains || !camp) return false;
  const par = camX - WORLD_W / 2;
  const k = Math.max(w / CORE_W, 0.55);

  const strip = skyStrip(sky);
  const sw = Math.max(w * 1.25, CORE_W * k);
  const sh = (strip.height / strip.width) * sw;
  const sx = (w - sw) / 2 - par * 0.02;
  ctx.drawImage(strip, sx, h * 0.44 - sh / 2, sw, sh);

  // Mountains and camp share a horizon; their bases are filled so nothing shows through below.
  const mBase = h * 0.7;
  ctx.fillStyle = "#2b1722";
  ctx.fillRect(0, mBase - 1, w, h - mBase + 1);
  tile(ctx, mountains, mountains.naturalWidth, mountains.naturalHeight, w, mBase, k * 1.3, -par * 0.06);

  const cBase = h * 0.79;
  ctx.fillStyle = "#150a10";
  ctx.fillRect(0, cBase - 1, w, h - cBase + 1);
  const drift = Math.sin(time * 0.4) * 1.5;
  tile(ctx, camp, camp.naturalWidth, camp.naturalHeight, w, cBase, k * 1.15, -par * 0.14 + drift);
  return true;
}

/** Foreground grass and wreckage along the bottom edge, passing faster than the action. */
export function drawSceneFront(ctx: CanvasRenderingContext2D, w: number, h: number, camX: number): void {
  const fore = getSheet("sceneFore");
  if (!fore) return;
  const k = Math.max(w / CORE_W, 0.55);
  tile(ctx, fore, fore.naturalWidth, fore.naturalHeight, w, h + 6, k * 1.25, -(camX - WORLD_W / 2) * 0.9, 0.92);
}
