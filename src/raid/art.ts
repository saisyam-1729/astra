/**
 * ASTRA — Vyuha War: Fortress Raid. Isometric camera and procedural cartoon art.
 *
 * Everything is drawn with canvas paths: chunky outlined characters with walk bounce, squash and
 * stretch and wind-up swings; sandstone buildings that wobble when struck and fall into rubble.
 */
import type { Building, Commander, Troop } from "./engine";
import { GRID, TERRAIN_BRIDGE, TERRAIN_MOAT, TRIGGER_CAPTURE_RADIUS, type SpellId, type TroopId } from "./model";
import { corpsePose, type CorpseGhost, type UnitMotionPose } from "./unitMotion";

/** Hover height of flying troops in the 2D isometric view, in tile-heights. */
export const AIR_LIFT = 2.4;

export interface IsoCam {
  w: number;
  h: number;
  /** Tile width and height on screen (2:1 diamond). */
  tw: number;
  th: number;
  ox: number;
  oy: number;
  /** Art scale relative to a 44 px tile. */
  k: number;
}

export const HUD_TOP = 58;

/** Height of the troop tray: slimmer on short (phone) screens. */
export function trayH(h: number): number {
  return h < 640 ? 88 : 112;
}

export function makeIsoCam(w: number, h: number): IsoCam {
  // Short screens fit the fortress rather than the whole field: the empty grass corners at the
  // top and bottom of the diamond may run under the HUD and the tray. The span is in (x + y)
  // tile units, centred on the middle row (x + y = GRID).
  const short = h < 640;
  const top = short ? 26 : HUD_TOP;
  const availH = h - top - trayH(h) - 6;
  const span = short ? 35 : GRID / 0.56;
  const tw = Math.min((w * 1.08) / GRID, (4 * availH) / span);
  const th = tw / 2;
  return { w, h, tw, th, ox: w / 2, oy: top + availH / 2 - (GRID / 2) * th + 2, k: tw / 44 };
}

/** Tile (x, y) at height z (in tile-heights) to screen. */
export function iso(cam: IsoCam, x: number, y: number, z = 0): { sx: number; sy: number } {
  return { sx: cam.ox + ((x - y) * cam.tw) / 2, sy: cam.oy + ((x + y) * cam.th) / 2 - z * cam.th };
}

export function screenToTile(cam: IsoCam, sx: number, sy: number): { x: number; y: number } {
  const a = (sx - cam.ox) / (cam.tw / 2);
  const b = (sy - cam.oy) / (cam.th / 2);
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

const INK = "rgba(42, 24, 14, 0.92)";

function shade(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  if (f >= 0) {
    r += (255 - r) * f;
    g += (255 - g) * f;
    b += (255 - b) * f;
  } else {
    r *= 1 + f;
    g *= 1 + f;
    b *= 1 + f;
  }
  return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
}

function outline(ctx: CanvasRenderingContext2D, k: number, w = 2): void {
  ctx.lineWidth = Math.max(1, w * k);
  ctx.strokeStyle = INK;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();
}

/** An extruded box on the ground: footprint (x..x+sx, y..y+sy), `h` tile-heights tall. */
export function isoBox(
  ctx: CanvasRenderingContext2D, cam: IsoCam, x: number, y: number, sx: number, sy: number, h: number, base: string, z0 = 0
): void {
  const n = iso(cam, x, y, z0);
  const e = iso(cam, x + sx, y, z0);
  const s = iso(cam, x + sx, y + sy, z0);
  const w = iso(cam, x, y + sy, z0);
  const lift = h * cam.th;
  // Left-front face (facing +y)
  ctx.beginPath();
  ctx.moveTo(w.sx, w.sy);
  ctx.lineTo(s.sx, s.sy);
  ctx.lineTo(s.sx, s.sy - lift);
  ctx.lineTo(w.sx, w.sy - lift);
  ctx.closePath();
  ctx.fillStyle = shade(base, -0.18);
  ctx.fill();
  outline(ctx, cam.k, 1.6);
  // Right-front face (facing +x)
  ctx.beginPath();
  ctx.moveTo(s.sx, s.sy);
  ctx.lineTo(e.sx, e.sy);
  ctx.lineTo(e.sx, e.sy - lift);
  ctx.lineTo(s.sx, s.sy - lift);
  ctx.closePath();
  ctx.fillStyle = shade(base, -0.34);
  ctx.fill();
  outline(ctx, cam.k, 1.6);
  // Top
  ctx.beginPath();
  ctx.moveTo(n.sx, n.sy - lift);
  ctx.lineTo(e.sx, e.sy - lift);
  ctx.lineTo(s.sx, s.sy - lift);
  ctx.lineTo(w.sx, w.sy - lift);
  ctx.closePath();
  ctx.fillStyle = shade(base, 0.08);
  ctx.fill();
  outline(ctx, cam.k, 1.6);
}

/** Battered/sloping extruded box whose top tapers inward by `taper` tiles on all sides. */
function isoTaperedBox(
  ctx: CanvasRenderingContext2D, cam: IsoCam, x: number, y: number, sx: number, sy: number, h: number, base: string, z0 = 0, taper = 0.06
): void {
  const n0 = iso(cam, x, y, z0);
  const e0 = iso(cam, x + sx, y, z0);
  const s0 = iso(cam, x + sx, y + sy, z0);
  const w0 = iso(cam, x, y + sy, z0);
  const tx = Math.min(taper, sx * 0.35);
  const ty = Math.min(taper, sy * 0.35);
  const n1 = iso(cam, x + tx, y + ty, z0 + h);
  const e1 = iso(cam, x + sx - tx, y + ty, z0 + h);
  const s1 = iso(cam, x + sx - tx, y + sy - ty, z0 + h);
  const w1 = iso(cam, x + tx, y + sy - ty, z0 + h);
  void n0;
  // Left-front face (+y)
  ctx.beginPath();
  ctx.moveTo(w0.sx, w0.sy);
  ctx.lineTo(s0.sx, s0.sy);
  ctx.lineTo(s1.sx, s1.sy);
  ctx.lineTo(w1.sx, w1.sy);
  ctx.closePath();
  ctx.fillStyle = shade(base, -0.18);
  ctx.fill();
  outline(ctx, cam.k, 1.5);
  // Right-front face (+x)
  ctx.beginPath();
  ctx.moveTo(s0.sx, s0.sy);
  ctx.lineTo(e0.sx, e0.sy);
  ctx.lineTo(e1.sx, e1.sy);
  ctx.lineTo(s1.sx, s1.sy);
  ctx.closePath();
  ctx.fillStyle = shade(base, -0.34);
  ctx.fill();
  outline(ctx, cam.k, 1.5);
  // Top face
  ctx.beginPath();
  ctx.moveTo(n1.sx, n1.sy);
  ctx.lineTo(e1.sx, e1.sy);
  ctx.lineTo(s1.sx, s1.sy);
  ctx.lineTo(w1.sx, w1.sy);
  ctx.closePath();
  ctx.fillStyle = shade(base, 0.08);
  ctx.fill();
  outline(ctx, cam.k, 1.5);
}

/** Rounded, notched Indian fort kangura battlement merlon centred at (sx, sy). */
function kangura(ctx: CanvasRenderingContext2D, k: number, sx: number, sy: number, w: number, h: number, color: string): void {
  const hw = w * 0.5;
  ctx.beginPath();
  ctx.moveTo(sx - hw, sy);
  ctx.lineTo(sx - hw, sy - h * 0.52);
  ctx.quadraticCurveTo(sx - hw * 0.85, sy - h, sx, sy - h * 1.12);
  ctx.quadraticCurveTo(sx + hw * 0.85, sy - h, sx + hw, sy - h * 0.52);
  ctx.lineTo(sx + hw, sy);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  outline(ctx, k, 1.2);
  // Central arrow-slit notch
  ctx.fillStyle = "#5a361e";
  ctx.beginPath();
  ctx.arc(sx, sy - h * 0.45, Math.max(1, w * 0.14), 0, Math.PI * 2);
  ctx.fill();
}

/** Cusped Indian arch doorway/window niche. */
function archNiche(ctx: CanvasRenderingContext2D, k: number, sx: number, sy: number, w: number, h: number, fill = "#5a2818", trim?: string): void {
  const hw = w * 0.5;
  ctx.beginPath();
  ctx.moveTo(sx - hw, sy);
  ctx.lineTo(sx - hw, sy - h * 0.62);
  ctx.quadraticCurveTo(sx - hw * 0.85, sy - h * 0.92, sx, sy - h);
  ctx.quadraticCurveTo(sx + hw * 0.85, sy - h * 0.92, sx + hw, sy - h * 0.62);
  ctx.lineTo(sx + hw, sy);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (trim) {
    ctx.strokeStyle = trim;
    ctx.lineWidth = Math.max(1, 1.4 * k);
    ctx.stroke();
  }
}

/** Small pillared Rajput chhatri kiosk with chhajja eaves and onion dome. */
function chhatri(ctx: CanvasRenderingContext2D, k: number, sx: number, sy: number, r: number, domeColor: string, pillarColor = "#f3dfb8"): void {
  const ph = r * 1.15;
  // Base plinth
  ctx.fillStyle = shade(pillarColor, -0.15);
  ctx.fillRect(sx - r * 0.85, sy - 2 * k, r * 1.7, 2.5 * k);
  // Two slender pillars
  for (const dx of [-r * 0.62, r * 0.62]) {
    ctx.fillStyle = pillarColor;
    ctx.fillRect(sx + dx - 1.3 * k, sy - ph, 2.6 * k, ph);
    ctx.strokeStyle = INK;
    ctx.lineWidth = Math.max(0.9, 1.1 * k);
    ctx.strokeRect(sx + dx - 1.3 * k, sy - ph, 2.6 * k, ph);
  }
  // Sloped chhajja eaves
  ctx.beginPath();
  ctx.moveTo(sx - r * 1.12, sy - ph + 1.5 * k);
  ctx.lineTo(sx - r * 0.82, sy - ph - 2.2 * k);
  ctx.lineTo(sx + r * 0.82, sy - ph - 2.2 * k);
  ctx.lineTo(sx + r * 1.12, sy - ph + 1.5 * k);
  ctx.closePath();
  ctx.fillStyle = "#c95a32";
  ctx.fill();
  outline(ctx, k, 1.1);
  dome(ctx, k, sx, sy - ph - 1.8 * k, r * 0.88, domeColor);
}

/** Golden kalasha finial (sacred pot + spire). */
function kalasha(ctx: CanvasRenderingContext2D, k: number, sx: number, sy: number, s: number): void {
  // Pot body
  ctx.beginPath();
  ctx.arc(sx, sy - 2.8 * s, 2.6 * s, 0, Math.PI * 2);
  ctx.fillStyle = "#ffd34d";
  ctx.fill();
  outline(ctx, k, 1.1);
  // Spire tip
  ctx.beginPath();
  ctx.moveTo(sx - 1.4 * s, sy - 4.8 * s);
  ctx.lineTo(sx, sy - 9.5 * s);
  ctx.lineTo(sx + 1.4 * s, sy - 4.8 * s);
  ctx.closePath();
  ctx.fillStyle = "#ffe882";
  ctx.fill();
  outline(ctx, k, 1.0);
}

/** A vertical cylinder centred at tile (cx, cy): radius in tiles, height in tile-heights. */
function isoCylinder(ctx: CanvasRenderingContext2D, cam: IsoCam, cx: number, cy: number, r: number, h: number, base: string, z0 = 0): void {
  const c = iso(cam, cx, cy, z0);
  const rx = r * cam.tw * 0.707;
  const ry = r * cam.th * 0.707;
  const lift = h * cam.th;
  const grad = ctx.createLinearGradient(c.sx - rx, 0, c.sx + rx, 0);
  grad.addColorStop(0, shade(base, -0.1));
  grad.addColorStop(0.45, shade(base, 0.05));
  grad.addColorStop(1, shade(base, -0.38));
  ctx.beginPath();
  ctx.moveTo(c.sx - rx, c.sy);
  ctx.ellipse(c.sx, c.sy, rx, ry, 0, Math.PI, 0, true);
  ctx.lineTo(c.sx + rx, c.sy - lift);
  ctx.ellipse(c.sx, c.sy - lift, rx, ry, 0, 0, Math.PI, true);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  outline(ctx, cam.k, 1.6);
  ctx.beginPath();
  ctx.ellipse(c.sx, c.sy - lift, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = shade(base, 0.12);
  ctx.fill();
  outline(ctx, cam.k, 1.6);
}

/** Onion dome with a gold finial, sitting at screen point (sx, sy). */
function dome(ctx: CanvasRenderingContext2D, k: number, sx: number, sy: number, r: number, color: string): void {
  ctx.beginPath();
  ctx.moveTo(sx - r, sy);
  ctx.bezierCurveTo(sx - r * 1.15, sy - r * 1.1, sx - r * 0.2, sy - r * 1.3, sx, sy - r * 1.75);
  ctx.bezierCurveTo(sx + r * 0.2, sy - r * 1.3, sx + r * 1.15, sy - r * 1.1, sx + r, sy);
  ctx.closePath();
  const g = ctx.createLinearGradient(sx - r, 0, sx + r, 0);
  g.addColorStop(0, shade(color, 0.25));
  g.addColorStop(0.5, color);
  g.addColorStop(1, shade(color, -0.35));
  ctx.fillStyle = g;
  ctx.fill();
  outline(ctx, k, 1.8);
  ctx.beginPath();
  ctx.arc(sx, sy - r * 1.85, Math.max(1.5, r * 0.14), 0, Math.PI * 2);
  ctx.fillStyle = "#ffd34d";
  ctx.fill();
  outline(ctx, k, 1.2);
}

function flag(ctx: CanvasRenderingContext2D, k: number, sx: number, sy: number, len: number, time: number, color = "#ff8a1f"): void {
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx, sy - len);
  ctx.lineWidth = 2 * k;
  ctx.strokeStyle = INK;
  ctx.stroke();
  const wv = Math.sin(time * 5) * 2.5 * k;
  ctx.beginPath();
  ctx.moveTo(sx, sy - len);
  ctx.quadraticCurveTo(sx + 9 * k, sy - len + 2 * k + wv, sx + 17 * k, sy - len + 5 * k);
  ctx.quadraticCurveTo(sx + 9 * k, sy - len + 7 * k - wv, sx, sy - len + 11 * k);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  outline(ctx, k, 1.3);
}

export function hpBar(ctx: CanvasRenderingContext2D, k: number, sx: number, sy: number, frac: number, wide: number, color = "#6ee05a"): void {
  const w = wide * k;
  const h = 6 * k;
  ctx.fillStyle = INK;
  ctx.beginPath();
  ctx.roundRect(sx - w / 2 - 1.5 * k, sy - 1.5 * k, w + 3 * k, h + 3 * k, 3 * k);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.fillRect(sx - w / 2, sy, w, h);
  ctx.fillStyle = frac > 0.5 ? color : frac > 0.25 ? "#f2c23a" : "#f0533a";
  ctx.fillRect(sx - w / 2, sy, w * Math.max(0, frac), h);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.fillRect(sx - w / 2, sy, w * Math.max(0, frac), h * 0.4);
}

// --- Ground -------------------------------------------------------------------------------------

let groundCacheCanvas: HTMLCanvasElement | null = null;
let groundCacheKey = "";

/** Grass field, dirt apron round the fortress and scattered trees and rocks at the edge. */
export function drawGround(
  ctx: CanvasRenderingContext2D, cam: IsoCam, time: number, fortress: Set<number>, terrain?: number[], lanka = false
): void {
  // Cache the static isometric tile checkerboard + diamond border to an offscreen canvas so we
  // don't stroke/fill 576 diamonds every single frame.
  let terrainHash = 0;
  if (terrain) {
    for (let i = 0; i < terrain.length; i++) terrainHash = (terrainHash * 31 + terrain[i]) | 0;
  }
  const key = `${Math.round(cam.w)}x${Math.round(cam.h)}@${cam.ox.toFixed(1)},${cam.oy.toFixed(1)},${cam.tw.toFixed(2)},${fortress.size},${terrainHash},${lanka ? 1 : 0}`;
  if (typeof document !== "undefined") {
    if (!groundCacheCanvas) groundCacheCanvas = document.createElement("canvas");
    if (groundCacheKey !== key) {
      groundCacheKey = key;
      groundCacheCanvas.width = Math.max(1, Math.ceil(cam.w));
      groundCacheCanvas.height = Math.max(1, Math.ceil(cam.h));
      const gctx = groundCacheCanvas.getContext("2d");
      if (gctx) {
        gctx.clearRect(0, 0, groundCacheCanvas.width, groundCacheCanvas.height);
        for (let x = 0; x < GRID; x++) {
          for (let y = 0; y < GRID; y++) {
            const n = iso(cam, x, y);
            const e = iso(cam, x + 1, y);
            const s = iso(cam, x + 1, y + 1);
            const w = iso(cam, x, y + 1);
            gctx.beginPath();
            gctx.moveTo(n.sx, n.sy);
            gctx.lineTo(e.sx, e.sy);
            gctx.lineTo(s.sx, s.sy);
            gctx.lineTo(w.sx, w.sy);
            gctx.closePath();
            const apron = fortress.has(y * GRID + x);
            const even = (x + y) % 2 === 0;
            gctx.fillStyle = lanka
              ? apron ? (even ? "#d6a85c" : "#cc9d50") : even ? "#3f7d4d" : "#377045"
              : apron ? (even ? "#c9a46a" : "#c29c62") : even ? "#7cbf4f" : "#74b649";
            gctx.fill();
          }
        }
        const top = iso(cam, 0, 0);
        const right = iso(cam, GRID, 0);
        const bottom = iso(cam, GRID, GRID);
        const left = iso(cam, 0, GRID);
        gctx.beginPath();
        gctx.moveTo(top.sx, top.sy);
        gctx.lineTo(right.sx, right.sy);
        gctx.lineTo(bottom.sx, bottom.sy);
        gctx.lineTo(left.sx, left.sy);
        gctx.closePath();
        gctx.lineWidth = 4 * cam.k;
        gctx.strokeStyle = lanka ? "rgba(180, 120, 40, 0.55)" : "rgba(40, 70, 25, 0.55)";
        gctx.stroke();
      }
    }
    ctx.drawImage(groundCacheCanvas, 0, 0);
  }
  if (terrain) drawTerrain(ctx, cam, time, terrain);
  // Grass tufts, deterministic.
  for (let i = 0; i < 90; i++) {
    const tx = ((i * 7919) % 997) / 997 * GRID;
    const ty = ((i * 104729) % 991) / 991 * GRID;
    if (fortress.has(Math.floor(ty) * GRID + Math.floor(tx))) continue;
    const p = iso(cam, tx, ty);
    const sway = Math.sin(time * 2 + i) * 1.2 * cam.k;
    ctx.strokeStyle = "rgba(60, 120, 40, 0.8)";
    ctx.lineWidth = 1.4 * cam.k;
    ctx.beginPath();
    ctx.moveTo(p.sx - 3 * cam.k, p.sy);
    ctx.lineTo(p.sx - 4 * cam.k + sway, p.sy - 5 * cam.k);
    ctx.moveTo(p.sx, p.sy);
    ctx.lineTo(p.sx + sway, p.sy - 7 * cam.k);
    ctx.moveTo(p.sx + 3 * cam.k, p.sy);
    ctx.lineTo(p.sx + 4 * cam.k + sway, p.sy - 5 * cam.k);
    ctx.stroke();
  }
}

/** Height of the banked slope, in tile-heights. */
export const SLOPE_LIFT = 0.55;

/**
 * Banked earthen slopes (dhalan) and the moat (parikha). Slope tiles are a raised, grassed bank
 * whose outer faces show bare earth scored with ramming lines; moat tiles are sunken water with a
 * shimmer and a dark lip where the bank drops into it.
 */
function drawTerrain(ctx: CanvasRenderingContext2D, cam: IsoCam, time: number, terrain: number[]): void {
  const k = cam.k;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= GRID || y >= GRID ? 0 : terrain[y * GRID + x]);
  const quad = (a: { sx: number; sy: number }, b: { sx: number; sy: number }, c: { sx: number; sy: number }, d: { sx: number; sy: number }) => {
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.lineTo(c.sx, c.sy);
    ctx.lineTo(d.sx, d.sy);
    ctx.closePath();
  };
  // Water first: it sits below everything.
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const bridge = at(x, y) === TERRAIN_BRIDGE;
      if (at(x, y) !== TERRAIN_MOAT && !bridge) continue;
      const n = iso(cam, x, y), e = iso(cam, x + 1, y), s = iso(cam, x + 1, y + 1), w = iso(cam, x, y + 1);
      quad(n, e, s, w);
      const g = ctx.createLinearGradient(n.sx, n.sy, s.sx, s.sy);
      g.addColorStop(0, "#2a6f9e");
      g.addColorStop(1, "#3f93c4");
      ctx.fillStyle = g;
      ctx.fill();
      if (bridge) {
        drawBridgeTile(ctx, cam, x, y);
        continue;
      }
      // Dark lip on the far edges where the bank drops into the water.
      ctx.strokeStyle = "rgba(30, 40, 35, 0.55)";
      ctx.lineWidth = 3 * k;
      ctx.beginPath();
      if (at(x, y - 1) !== 2) { ctx.moveTo(n.sx, n.sy); ctx.lineTo(e.sx, e.sy); }
      if (at(x - 1, y) !== 2) { ctx.moveTo(w.sx, w.sy); ctx.lineTo(n.sx, n.sy); }
      ctx.stroke();
      // Shimmer.
      const ph = time * 1.6 + x * 0.9 + y * 1.3;
      const c = iso(cam, x + 0.5, y + 0.5);
      ctx.strokeStyle = `rgba(220, 245, 255, ${0.25 + 0.2 * Math.sin(ph)})`;
      ctx.lineWidth = 1.4 * k;
      ctx.beginPath();
      ctx.moveTo(c.sx - 7 * k + Math.sin(ph) * 2 * k, c.sy);
      ctx.lineTo(c.sx + 3 * k + Math.sin(ph) * 2 * k, c.sy);
      ctx.stroke();
      // A lotus pad here and there.
      if ((x * 7 + y * 13) % 9 === 0) {
        ctx.fillStyle = "#4f9e4a";
        ctx.beginPath();
        ctx.ellipse(c.sx + 6 * k, c.sy + 2 * k, 4 * k, 2 * k, 0, 0.3, Math.PI * 2);
        ctx.lineTo(c.sx + 6 * k, c.sy + 2 * k);
        ctx.fill();
        ctx.fillStyle = "#f4a6c4";
        ctx.beginPath();
        ctx.arc(c.sx + 6 * k, c.sy + 1 * k, 1.6 * k, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  // Slopes, back to front so nearer banks overlap farther ones.
  const lift = SLOPE_LIFT;
  for (let d = 0; d < GRID * 2 - 1; d++) {
    for (let x = 0; x < GRID; x++) {
      const y = d - x;
      if (y < 0 || y >= GRID || at(x, y) !== 1) continue;
      const n = iso(cam, x, y, lift), e = iso(cam, x + 1, y, lift), s = iso(cam, x + 1, y + 1, lift), w = iso(cam, x, y + 1, lift);
      const s0 = iso(cam, x + 1, y + 1), e0 = iso(cam, x + 1, y), w0 = iso(cam, x, y + 1);
      // Outer faces: bare rammed earth, only where the bank ends.
      if (at(x, y + 1) !== 1) {
        quad(w, s, s0, w0);
        ctx.fillStyle = "#a9814f";
        ctx.fill();
        ctx.strokeStyle = "rgba(90, 60, 30, 0.45)";
        ctx.lineWidth = 1 * k;
        ctx.beginPath();
        ctx.moveTo((w.sx + w0.sx) / 2, (w.sy + w0.sy) / 2);
        ctx.lineTo((s.sx + s0.sx) / 2, (s.sy + s0.sy) / 2);
        ctx.stroke();
      }
      if (at(x + 1, y) !== 1) {
        quad(s, e, e0, s0);
        ctx.fillStyle = "#8d6a3f";
        ctx.fill();
        ctx.strokeStyle = "rgba(70, 45, 20, 0.45)";
        ctx.lineWidth = 1 * k;
        ctx.beginPath();
        ctx.moveTo((s.sx + s0.sx) / 2, (s.sy + s0.sy) / 2);
        ctx.lineTo((e.sx + e0.sx) / 2, (e.sy + e0.sy) / 2);
        ctx.stroke();
      }
      // Grassed top of the bank.
      quad(n, e, s, w);
      ctx.fillStyle = (x + y) % 2 === 0 ? "#b4a862" : "#ab9f5a";
      ctx.fill();
      // Contour strokes that read as a slope rising toward the fort.
      ctx.strokeStyle = "rgba(95, 80, 35, 0.4)";
      ctx.lineWidth = 1.1 * k;
      ctx.beginPath();
      for (let i = 1; i < 3; i++) {
        const f = i / 3;
        ctx.moveTo(n.sx + (w.sx - n.sx) * f, n.sy + (w.sy - n.sy) * f);
        ctx.lineTo(e.sx + (s.sx - e.sx) * f, e.sy + (s.sy - e.sy) * f);
      }
      ctx.stroke();
    }
  }
}

/** How high a timber causeway's deck stands over the water, in tile-heights. */
const BRIDGE_LIFT = 0.12;

/** One tile of timber causeway: two beams under a deck of four planks. */
function drawBridgeTile(ctx: CanvasRenderingContext2D, cam: IsoCam, x: number, y: number): void {
  const k = cam.k;
  const strip = (x0: number, y0: number, x1: number, y1: number, z: number, fill: string) => {
    const pts = [iso(cam, x0, y0, z), iso(cam, x1, y0, z), iso(cam, x1, y1, z), iso(cam, x0, y1, z)];
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p.sx, p.sy) : ctx.moveTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = Math.max(0.8, 1.1 * k);
    ctx.strokeStyle = "rgba(52, 30, 14, 0.8)";
    ctx.stroke();
  };
  strip(x, y + 0.12, x + 1, y + 0.26, 0, "#5a3519");
  strip(x, y + 0.74, x + 1, y + 0.88, 0, "#5a3519");
  for (let i = 0; i < 4; i++) {
    const tone = (i + x + y * 2) % 3;
    strip(x + i * 0.25 + 0.015, y + 0.02, x + i * 0.25 + 0.235, y + 0.98, BRIDGE_LIFT, tone === 0 ? "#b98548" : tone === 1 ? "#a87439" : "#c49256");
  }
}

/** Aqua sheen and border over a causeway tile that Setu-Varuna has made fireproof. */
export function drawBridgeBlessing(ctx: CanvasRenderingContext2D, cam: IsoCam, x: number, y: number, time: number): void {
  const a = 0.05;
  const pts = [
    iso(cam, x + a, y + a, BRIDGE_LIFT), iso(cam, x + 1 - a, y + a, BRIDGE_LIFT),
    iso(cam, x + 1 - a, y + 1 - a, BRIDGE_LIFT), iso(cam, x + a, y + 1 - a, BRIDGE_LIFT),
  ];
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(p.sx, p.sy) : ctx.moveTo(p.sx, p.sy)));
  ctx.closePath();
  ctx.fillStyle = "rgba(92, 214, 210, 0.16)";
  ctx.fill();
  ctx.lineWidth = Math.max(1, 1.5 * cam.k);
  ctx.strokeStyle = `rgba(130, 235, 235, ${0.5 + 0.12 * Math.sin(time * 2.2 + x * 0.9 + y * 1.3)})`;
  ctx.stroke();
}

/** Flickering flames over a burning causeway tile; `left` is its share of burn time remaining (1 = just lit). */
export function drawBridgeFlames(ctx: CanvasRenderingContext2D, cam: IsoCam, x: number, y: number, time: number, left: number): void {
  const k = cam.k;
  const n = iso(cam, x, y, BRIDGE_LIFT), e = iso(cam, x + 1, y, BRIDGE_LIFT), s = iso(cam, x + 1, y + 1, BRIDGE_LIFT), w = iso(cam, x, y + 1, BRIDGE_LIFT);
  // The timber chars as its time runs out.
  ctx.beginPath();
  ctx.moveTo(n.sx, n.sy);
  ctx.lineTo(e.sx, e.sy);
  ctx.lineTo(s.sx, s.sy);
  ctx.lineTo(w.sx, w.sy);
  ctx.closePath();
  ctx.fillStyle = `rgba(30, 12, 6, ${0.15 + 0.5 * (1 - left)})`;
  ctx.fill();
  const spots = [[0.3, 0.3], [0.72, 0.4], [0.45, 0.75]] as const;
  spots.forEach(([fx, fy], i) => {
    const p = iso(cam, x + fx, y + fy, BRIDGE_LIFT);
    const ph = time * 11 + x * 2.3 + y * 3.7 + i * 2.1;
    const tall = (11 + 3.5 * Math.sin(ph)) * k;
    const lean = Math.sin(ph * 0.7) * 2.2 * k;
    for (const [size, fill] of [[1, "rgba(255, 106, 28, 0.85)"], [0.55, "rgba(255, 214, 92, 0.95)"]] as const) {
      const r = 4 * k * size;
      ctx.beginPath();
      ctx.moveTo(p.sx - r, p.sy);
      ctx.quadraticCurveTo(p.sx - r, p.sy - tall * size * 0.5, p.sx + lean * size, p.sy - tall * size);
      ctx.quadraticCurveTo(p.sx + r, p.sy - tall * size * 0.5, p.sx + r, p.sy);
      ctx.quadraticCurveTo(p.sx, p.sy + r * 0.6, p.sx - r, p.sy);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
  });
}

/** Trees, rocks and thatched village huts round the rim of the field; drawn with depth-sorted entities. */
export function rimProps(): { x: number; y: number; kind: "tree" | "rock" | "palm" | "hut"; s: number }[] {
  const out: { x: number; y: number; kind: "tree" | "rock" | "palm" | "hut"; s: number }[] = [];
  for (let i = 0; i < 30; i++) {
    const side = i % 4;
    const t = ((i * 37) % 23) + 0.5;
    const d = ((i * 13) % 2) * 0.9 + 0.5;
    const x = side === 0 ? t : side === 1 ? GRID - d : side === 2 ? t : d;
    const y = side === 0 ? d : side === 1 ? t : side === 2 ? GRID - d : t;
    const kind = i % 7 === 1 ? "hut" : i % 5 === 0 ? "rock" : i % 3 === 0 ? "palm" : "tree";
    out.push({ x, y, kind, s: 0.85 + ((i * 17) % 10) / 25 });
  }
  return out;
}

export function drawProp(ctx: CanvasRenderingContext2D, cam: IsoCam, p: { x: number; y: number; kind: string; s: number }, time: number): void {
  const g = iso(cam, p.x, p.y);
  const k = cam.k * p.s;
  ctx.fillStyle = "rgba(20, 40, 10, 0.28)";
  ctx.beginPath();
  ctx.ellipse(g.sx, g.sy, 14 * k, 6 * k, 0, 0, Math.PI * 2);
  ctx.fill();
  if (p.kind === "hut") {
    // Mud-plastered round village hut with overhanging conical thatched roof.
    const rx = 11 * k;
    const ry = 5 * k;
    const wallH = 11 * k;
    // Wall cylinder
    ctx.beginPath();
    ctx.moveTo(g.sx - rx, g.sy);
    ctx.ellipse(g.sx, g.sy, rx, ry, 0, Math.PI, 0, true);
    ctx.lineTo(g.sx + rx, g.sy - wallH);
    ctx.lineTo(g.sx - rx, g.sy - wallH);
    ctx.closePath();
    ctx.fillStyle = "#d9be8e";
    ctx.fill();
    // Shaded right half
    ctx.fillStyle = "rgba(70, 45, 20, 0.18)";
    ctx.fillRect(g.sx, g.sy - wallH, rx, wallH + ry * 0.5);
    outline(ctx, k, 1.5);
    // Low arched timber doorway
    archNiche(ctx, k, g.sx - 2 * k, g.sy + 1.5 * k, 5.5 * k, 8 * k, "#4a2a16");
    // Overhanging conical thatched roof
    ctx.beginPath();
    ctx.moveTo(g.sx - 15 * k, g.sy - wallH + 2 * k);
    ctx.quadraticCurveTo(g.sx - 7 * k, g.sy - wallH - 9 * k, g.sx, g.sy - wallH - 16 * k);
    ctx.quadraticCurveTo(g.sx + 7 * k, g.sy - wallH - 9 * k, g.sx + 15 * k, g.sy - wallH + 2 * k);
    ctx.quadraticCurveTo(g.sx, g.sy - wallH + 7 * k, g.sx - 15 * k, g.sy - wallH + 2 * k);
    ctx.closePath();
    ctx.fillStyle = "#d8ae4e";
    ctx.fill();
    outline(ctx, k, 1.7);
    // Thatch rib lines
    ctx.strokeStyle = "rgba(130, 88, 25, 0.55)";
    ctx.lineWidth = 1.1 * k;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.moveTo(g.sx + i * 5 * k, g.sy - wallH + 3 * k);
      ctx.lineTo(g.sx + i * 1.1 * k, g.sy - wallH - 13 * k);
      ctx.stroke();
    }
    // Straw peak bundle
    ctx.beginPath();
    ctx.arc(g.sx, g.sy - wallH - 16 * k, 2.2 * k, 0, Math.PI * 2);
    ctx.fillStyle = "#b58932";
    ctx.fill();
    outline(ctx, k, 1.1);
    return;
  }
  if (p.kind === "rock") {
    ctx.beginPath();
    ctx.moveTo(g.sx - 12 * k, g.sy);
    ctx.lineTo(g.sx - 9 * k, g.sy - 9 * k);
    ctx.lineTo(g.sx + 2 * k, g.sy - 13 * k);
    ctx.lineTo(g.sx + 11 * k, g.sy - 6 * k);
    ctx.lineTo(g.sx + 12 * k, g.sy);
    ctx.closePath();
    ctx.fillStyle = "#9c9a92";
    ctx.fill();
    outline(ctx, k, 1.8);
    ctx.beginPath();
    ctx.moveTo(g.sx - 7 * k, g.sy - 8 * k);
    ctx.lineTo(g.sx + 2 * k, g.sy - 11 * k);
    ctx.lineTo(g.sx + 1 * k, g.sy - 5 * k);
    ctx.closePath();
    ctx.fillStyle = "#c2c0b8";
    ctx.fill();
    return;
  }
  const sway = Math.sin(time * 1.3 + p.x) * 1.5 * k;
  ctx.beginPath();
  ctx.roundRect(g.sx - 3 * k, g.sy - 16 * k, 6 * k, 16 * k, 2 * k);
  ctx.fillStyle = "#7a4b25";
  ctx.fill();
  outline(ctx, k, 1.6);
  if (p.kind === "palm") {
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.62;
      ctx.beginPath();
      ctx.moveTo(g.sx + sway, g.sy - 18 * k);
      ctx.quadraticCurveTo(
        g.sx + sway + Math.cos(a) * 14 * k, g.sy - 26 * k + Math.sin(a) * 6 * k,
        g.sx + sway + Math.cos(a) * 22 * k, g.sy - 14 * k + Math.sin(a) * 8 * k
      );
      ctx.lineWidth = 5 * k;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 3 * k;
      ctx.strokeStyle = "#4f9a38";
      ctx.stroke();
    }
    return;
  }
  for (const [dx, dy, r, c] of [[-7, -22, 10, "#3f8f33"], [7, -23, 10, "#3f8f33"], [0, -31, 11, "#52a640"], [-2, -24, 8, "#5fb84a"]] as const) {
    ctx.beginPath();
    ctx.arc(g.sx + dx * k + sway, g.sy + dy * k, r * k, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
    outline(ctx, k, 1.6);
  }
  ctx.beginPath();
  ctx.arc(g.sx - 3 * k + sway, g.sy - 34 * k, 4 * k, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.fill();
}

// --- Buildings ----------------------------------------------------------------------------------

/** Walls: battered rampart leaning slightly inward, topped with rounded kangura battlements. */
export function drawWall(ctx: CanvasRenderingContext2D, cam: IsoCam, b: Building, joinE: boolean, joinS: boolean): void {
  const k = cam.k;
  const flash = b.hitFlash > 0.3;
  const stone = flash ? "#fff3d6" : "#d4b98c";
  const cap = flash ? "#fff8e8" : "#e5cda0";
  const inset = 0.18;
  if (joinE) isoTaperedBox(ctx, cam, b.x + 0.48, b.y + inset, 1.04, 1 - inset * 2, 0.84, stone, 0, 0.05);
  if (joinS) isoTaperedBox(ctx, cam, b.x + inset, b.y + 0.48, 1 - inset * 2, 1.04, 0.84, stone, 0, 0.05);
  // Slightly battered main rampart block
  isoTaperedBox(ctx, cam, b.x + 0.12, b.y + 0.12, 0.76, 0.76, 1.0, stone, 0, 0.07);
  // Two rounded, notched kangura merlons crowning the rampart
  const m1 = iso(cam, b.x + 0.36, b.y + 0.66, 1.0);
  const m2 = iso(cam, b.x + 0.66, b.y + 0.36, 1.0);
  kangura(ctx, k, m1.sx, m1.sy, 7.5 * k, 7.5 * k, cap);
  kangura(ctx, k, m2.sx, m2.sy, 7.5 * k, 7.5 * k, cap);
  // Damage fracture cracks at <66% and <33% HP
  if (b.hp < b.maxHp * 0.66) {
    const cTop = iso(cam, b.x + 0.42, b.y + 0.86, 0.88);
    const cMid = iso(cam, b.x + 0.56, b.y + 0.86, 0.52);
    const cBot = iso(cam, b.x + 0.46, b.y + 0.86, 0.16);
    ctx.strokeStyle = "#3a2414";
    ctx.lineWidth = (b.hp < b.maxHp * 0.33 ? 2.1 : 1.4) * k;
    ctx.beginPath();
    ctx.moveTo(cTop.sx, cTop.sy);
    ctx.lineTo(cMid.sx, cMid.sy);
    ctx.lineTo(cBot.sx, cBot.sy);
    if (b.hp < b.maxHp * 0.33) {
      const rTop = iso(cam, b.x + 0.86, b.y + 0.38, 0.84);
      const rMid = iso(cam, b.x + 0.86, b.y + 0.56, 0.45);
      const rBot = iso(cam, b.x + 0.86, b.y + 0.46, 0.14);
      ctx.moveTo(rTop.sx, rTop.sy);
      ctx.lineTo(rMid.sx, rMid.sy);
      ctx.lineTo(rBot.sx, rBot.sy);
    }
    ctx.stroke();
  }
}

/** Kantaka Dwar: an arched sandstone gateway between two piers, with a spiked teak door. */
export function drawKantaka(ctx: CanvasRenderingContext2D, cam: IsoCam, b: Building, joinE: boolean, joinS: boolean): void {
  const k = cam.k;
  const flash = b.hitFlash > 0.3;
  const stone = flash ? "#fff3d6" : "#cfa974";
  const cap = flash ? "#fff8e8" : "#e4c592";
  const wood = flash ? "#ffe2b8" : "#663b1e";
  const inset = 0.18;
  if (joinE) isoTaperedBox(ctx, cam, b.x + 0.48, b.y + inset, 1.04, 1 - inset * 2, 0.84, stone, 0, 0.05);
  if (joinS) isoTaperedBox(ctx, cam, b.x + inset, b.y + 0.48, 1 - inset * 2, 1.04, 0.84, stone, 0, 0.05);
  // Two flanking stone gate piers
  isoTaperedBox(ctx, cam, b.x + 0.04, b.y + 0.06, 0.3, 0.34, 1.32, stone, 0, 0.03);
  isoTaperedBox(ctx, cam, b.x + 0.66, b.y + 0.6, 0.3, 0.34, 1.32, stone, 0, 0.03);
  // Recessed heavy teak door between the piers
  isoBox(ctx, cam, b.x + 0.18, b.y + 0.18, 0.64, 0.64, 1.08, wood);
  // Iron bands and elephant-deterrent spikes on both visible door faces
  const faces: [number, number, number, number][] = [
    [b.x + 0.18, b.y + 0.82, b.x + 0.82, b.y + 0.82],
    [b.x + 0.82, b.y + 0.82, b.x + 0.82, b.y + 0.18],
  ];
  for (const [ax, ay, bx, by] of faces) {
    for (const z of [0.32, 0.78]) {
      const p = iso(cam, ax, ay, z);
      const q = iso(cam, bx, by, z);
      ctx.strokeStyle = "#3b3a3f";
      ctx.lineWidth = 1.6 * k;
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy);
      ctx.lineTo(q.sx, q.sy);
      ctx.stroke();
      for (let i = 1; i < 4; i++) {
        const f = i / 4;
        const sx = p.sx + (q.sx - p.sx) * f;
        const sy = p.sy + (q.sy - p.sy) * f;
        ctx.beginPath();
        ctx.moveTo(sx - 1.6 * k, sy);
        ctx.lineTo(sx, sy + 4.5 * k);
        ctx.lineTo(sx + 1.6 * k, sy);
        ctx.closePath();
        ctx.fillStyle = "#d4dae2";
        ctx.fill();
        ctx.strokeStyle = "#2a2a30";
        ctx.lineWidth = 0.8 * k;
        ctx.stroke();
      }
    }
  }
  // Arched sandstone lintel header bridging the two piers
  isoBox(ctx, cam, b.x + 0.06, b.y + 0.06, 0.88, 0.88, 0.24, cap, 1.08);
  const archL = iso(cam, b.x + 0.5, b.y + 0.82, 0.96);
  const archR = iso(cam, b.x + 0.82, b.y + 0.5, 0.96);
  for (const a of [archL, archR]) {
    ctx.beginPath();
    ctx.moveTo(a.sx - 6 * k, a.sy + 2 * k);
    ctx.quadraticCurveTo(a.sx, a.sy - 5 * k, a.sx + 6 * k, a.sy + 2 * k);
    ctx.strokeStyle = "#d4a440";
    ctx.lineWidth = 2.0 * k;
    ctx.stroke();
  }
  // Pier kangura caps + central golden crest
  const p1 = iso(cam, b.x + 0.19, b.y + 0.23, 1.32);
  const p2 = iso(cam, b.x + 0.81, b.y + 0.77, 1.32);
  kangura(ctx, k, p1.sx, p1.sy, 6.2 * k, 6 * k, cap);
  kangura(ctx, k, p2.sx, p2.sy, 6.2 * k, 6 * k, cap);
  const top = iso(cam, b.x + 0.5, b.y + 0.5, 1.32);
  kalasha(ctx, k, top.sx, top.sy, 0.85 * k);
  if (b.hp < b.maxHp * 0.66) {
    const c1 = iso(cam, b.x + 0.36, b.y + 0.82, 0.92);
    const c2 = iso(cam, b.x + 0.54, b.y + 0.82, 0.48);
    const c3 = iso(cam, b.x + 0.44, b.y + 0.82, 0.14);
    ctx.strokeStyle = "#2b160a";
    ctx.lineWidth = (b.hp < b.maxHp * 0.33 ? 2.2 : 1.5) * k;
    ctx.beginPath();
    ctx.moveTo(c1.sx, c1.sy);
    ctx.lineTo(c2.sx, c2.sy);
    ctx.lineTo(c3.sx, c3.sy);
    ctx.stroke();
  }
}

/** A destroyed building: scorched ground and a heap of blocks. */
function drawRubble(ctx: CanvasRenderingContext2D, cam: IsoCam, b: Building): void {
  const c = iso(cam, b.x + b.size / 2, b.y + b.size / 2);
  ctx.fillStyle = "rgba(50, 35, 25, 0.38)";
  ctx.beginPath();
  ctx.ellipse(c.sx, c.sy, b.size * cam.tw * 0.36, b.size * cam.th * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  const n = b.def.role === "wall" ? 2 : 3 + b.size * 2;
  for (let i = 0; i < n; i++) {
    const a = ((b.id * 31 + i * 97) % 360) * (Math.PI / 180);
    const r = (((b.id * 13 + i * 53) % 100) / 100) * b.size * 0.32;
    const s = 0.16 + ((b.id + i * 7) % 5) * 0.05;
    isoBox(ctx, cam, b.x + b.size / 2 + Math.cos(a) * r - s / 2, b.y + b.size / 2 + Math.sin(a) * r - s / 2, s, s, s * 1.4, i % 3 === 0 ? "#9b8a74" : "#c3a77c");
  }
}

export function drawBuilding(ctx: CanvasRenderingContext2D, cam: IsoCam, b: Building, time: number, triggerActive = true): void {
  const collapse = b.destroyed ? Math.max(0, b.collapseT ?? 0) : 0;
  if (b.destroyed && collapse <= 0) {
    drawRubble(ctx, cam, b);
    return;
  }
  const k = cam.k;
  const cx = b.x + b.size / 2;
  const cy = b.y + b.size / 2;
  const base = iso(cam, cx, cy);
  if (b.destroyed && collapse > 0) drawRubble(ctx, cam, b);
  // Struck buildings wobble; freshly destroyed buildings squash down into dust before settling.
  const cFrac = collapse > 0 ? collapse / 0.45 : 1;
  const wob = collapse > 0 ? Math.max(0.12, cFrac * cFrac) : b.hitFlash > 0 ? 1 - Math.sin(b.hitFlash * Math.PI) * 0.05 : 1;
  ctx.save();
  if (collapse > 0) ctx.globalAlpha = Math.min(1, cFrac * 1.3);
  ctx.translate(base.sx, base.sy);
  ctx.scale(collapse > 0 ? 1 + (1 - cFrac) * 0.25 : 1 + (1 - wob) * 0.6, wob);
  ctx.translate(-base.sx, -base.sy);
  // Ground shadow
  ctx.fillStyle = "rgba(30, 20, 10, 0.25)";
  ctx.beginPath();
  ctx.ellipse(base.sx + 4 * k, base.sy + 2 * k, b.size * cam.tw * 0.42, b.size * cam.th * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  const flash = b.hitFlash > 0.4;
  const sand = flash ? "#fff0d0" : "#e6c48a";
  switch (b.kind) {
    case "rajmahal": {
      // Plinth + Storey 1 (palace hall)
      isoBox(ctx, cam, b.x + 0.12, b.y + 0.12, b.size - 0.24, b.size - 0.24, 0.4, sand);
      isoBox(ctx, cam, b.x + 0.35, b.y + 0.35, b.size - 0.7, b.size - 0.7, 1.25, flash ? "#fff6e6" : "#f2dcb4", 0.4);
      // Arched Torana entrance on front-left face
      const ent = iso(cam, b.x + b.size * 0.5, b.y + b.size - 0.35, 0.42);
      archNiche(ctx, k, ent.sx, ent.sy, 13 * k, 16 * k, "#4f2214", "#ffd24a");
      // Torana ornamental arch crest & flanking pilasters
      ctx.beginPath();
      ctx.moveTo(ent.sx - 9 * k, ent.sy - 14 * k);
      ctx.quadraticCurveTo(ent.sx, ent.sy - 22 * k, ent.sx + 9 * k, ent.sy - 14 * k);
      ctx.strokeStyle = "#c94326";
      ctx.lineWidth = 2.8 * k;
      ctx.stroke();
      // Jharokha projecting balconies on both front faces
      const jharokhas = [
        iso(cam, b.x + 1.0, b.y + b.size - 0.32, 1.05),
        iso(cam, b.x + b.size - 1.0, b.y + b.size - 0.32, 1.05),
        iso(cam, b.x + b.size - 0.32, b.y + 1.2, 1.05),
        iso(cam, b.x + b.size - 0.32, b.y + b.size - 1.2, 1.05),
      ];
      for (const j of jharokhas) {
        // Bracketed balcony sill
        ctx.fillStyle = "#d9b072";
        ctx.fillRect(j.sx - 5.5 * k, j.sy + 1 * k, 11 * k, 3.5 * k);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.1 * k;
        ctx.strokeRect(j.sx - 5.5 * k, j.sy + 1 * k, 11 * k, 3.5 * k);
        // Balcony arch niche
        archNiche(ctx, k, j.sx, j.sy + 1 * k, 7.5 * k, 8.5 * k, "#5e2b18");
        // Tiny terracotta chhajja canopy over jharokha
        ctx.beginPath();
        ctx.moveTo(j.sx - 6.5 * k, j.sy - 7 * k);
        ctx.lineTo(j.sx, j.sy - 10.5 * k);
        ctx.lineTo(j.sx + 6.5 * k, j.sy - 7 * k);
        ctx.closePath();
        ctx.fillStyle = "#c95a32";
        ctx.fill();
        outline(ctx, k, 1.0);
      }
      // Storey 2 (setback upper pavilion)
      isoBox(ctx, cam, b.x + 0.95, b.y + 0.95, b.size - 1.9, b.size - 1.9, 1.0, flash ? "#fffaf0" : "#f7e7c6", 1.65);
      // Upper storey arched windows
      for (let i = 0; i < 3; i++) {
        const f = 0.24 + i * 0.26;
        const uL = iso(cam, b.x + 0.95 + (b.size - 1.9) * f, b.y + b.size - 0.95, 1.85);
        const uR = iso(cam, b.x + b.size - 0.95, b.y + 0.95 + (b.size - 1.9) * f, 1.85);
        archNiche(ctx, k, uL.sx, uL.sy, 4.8 * k, 7 * k, "#5e2b18");
        archNiche(ctx, k, uR.sx, uR.sy, 4.8 * k, 7 * k, "#5e2b18");
      }
      // Back corner chhatris first, then central grand dome, then front chhatris
      const cNW = iso(cam, b.x + 0.55, b.y + 0.55, 1.65);
      const cNE = iso(cam, b.x + b.size - 0.55, b.y + 0.55, 1.65);
      const cSW = iso(cam, b.x + 0.55, b.y + b.size - 0.55, 1.65);
      const cSE = iso(cam, b.x + b.size - 0.55, b.y + b.size - 0.55, 1.65);
      chhatri(ctx, k, cNW.sx, cNW.sy, 6.2 * k, "#e6732c");
      const top = iso(cam, cx, cy, 2.65);
      // Lotus collar + central dome + kalasha + flag
      ctx.beginPath();
      ctx.ellipse(top.sx, top.sy + 1 * k, 18 * k, 7 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#d99b38";
      ctx.fill();
      outline(ctx, k, 1.4);
      dome(ctx, k, top.sx, top.sy, 18 * k, "#f2a63a");
      kalasha(ctx, k, top.sx, top.sy - 31 * k, 1.15 * k);
      flag(ctx, k, top.sx, top.sy - 41 * k, 15 * k, time);
      chhatri(ctx, k, cNE.sx, cNE.sy, 6.2 * k, "#e6732c");
      chhatri(ctx, k, cSW.sx, cSW.sy, 6.2 * k, "#e6732c");
      chhatri(ctx, k, cSE.sx, cSE.sy, 6.8 * k, "#e6732c");
      break;
    }
    case "sahasra_burj": {
      // Multi-tiered golden-crested archery bastion: stacked drums, gold merlons, twin archer decks.
      isoBox(ctx, cam, b.x + 0.18, b.y + 0.18, b.size - 0.36, b.size - 0.36, 0.32, sand);
      isoCylinder(ctx, cam, cx, cy, 1.05, 1.15, flash ? "#fff0d0" : "#c9a05c", 0.32);
      isoCylinder(ctx, cam, cx, cy, 0.88, 1.05, flash ? "#fff6e0" : "#d8b06a", 1.47);
      isoCylinder(ctx, cam, cx, cy, 0.72, 0.95, flash ? "#fff8ea" : "#e2bc78", 2.52);
      for (const a of [0.4, 1.2, 2.0, 2.8]) {
        const mid = iso(cam, cx, cy, 2.05);
        const sx = mid.sx + Math.cos(a) * 0.78 * cam.tw * 0.7;
        const sy = mid.sy + Math.sin(a) * 0.78 * cam.th * 0.7;
        ctx.fillStyle = "#3a2012";
        ctx.fillRect(sx - 1.4 * k, sy - 8 * k, 2.8 * k, 14 * k);
      }
      isoCylinder(ctx, cam, cx, cy, 0.98, 0.28, flash ? "#fff0d0" : "#e0b84a", 3.47);
      const top = iso(cam, cx, cy, 3.75);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.2;
        if (Math.sin(a) < -0.2) continue;
        kangura(ctx, k, top.sx + Math.cos(a) * 0.92 * cam.tw * 0.7, top.sy + Math.sin(a) * 0.92 * cam.th * 0.7, 6.2 * k, 6.2 * k, "#f0c85a");
      }
      const sdx = Math.cos(b.aim) - Math.sin(b.aim);
      const face: 1 | -1 = sdx >= 0 ? 1 : -1;
      drawArcher(ctx, k * 0.82, top.sx - 8 * k, top.sy - 2 * k, face, Math.min(1, b.sinceShot / 0.22), "#b8860b", "#ffe9a0", false);
      drawArcher(ctx, k * 0.82, top.sx + 8 * k, top.sy - 2 * k, face, Math.min(1, b.sinceShot / 0.22), "#c9a227", "#fff0b8", false);
      const crest = iso(cam, cx, cy, 4.55);
      dome(ctx, k, crest.sx, crest.sy + 4 * k, 12 * k, "#e8b42a");
      kalasha(ctx, k, crest.sx, crest.sy - 16 * k, 1.05 * k);
      flag(ctx, k, crest.sx, crest.sy - 26 * k, 13 * k, time, "#ffe066");
      break;
    }
    case "astra_turret": {
      isoBox(ctx, cam, b.x + 0.16, b.y + 0.16, b.size - 0.32, b.size - 0.32, 0.28, sand);
      isoCylinder(ctx, cam, cx, cy, 0.72, 0.85, flash ? "#fff0d0" : "#8a6a48", 0.28);
      isoCylinder(ctx, cam, cx, cy, 0.52, 0.7, flash ? "#ffe8c8" : "#6b4a78", 1.13);
      const gem = iso(cam, cx, cy, 2.15);
      const silenced = !triggerActive;
      const pulse = 0.7 + Math.sin(time * 5 + b.id) * 0.2;
      const astra = b.turretAstra;
      const liveCol = astra === "vajra" ? "#fff0a0" : astra === "naga_pasha" ? "#3dcc78" : astra === "soma_freeze" ? "#9fe6ff" : astra === "parvata" ? "#c4b49a" : astra === "shakti" ? "#ffd24a" : "#ff7846";
      ctx.beginPath();
      ctx.moveTo(gem.sx, gem.sy - 16 * k);
      ctx.lineTo(gem.sx + 11 * k, gem.sy);
      ctx.lineTo(gem.sx, gem.sy + 10 * k);
      ctx.lineTo(gem.sx - 11 * k, gem.sy);
      ctx.closePath();
      ctx.fillStyle = silenced ? "#7a8894" : liveCol;
      const alpha = ctx.globalAlpha; // below 1 while a Pratibimba phantom is drawn
      ctx.globalAlpha = silenced ? alpha : alpha * pulse;
      ctx.fill();
      ctx.globalAlpha = alpha;
      outline(ctx, k, 1.5);
      ctx.beginPath();
      ctx.ellipse(gem.sx, gem.sy + 14 * k, 16 * k, 6 * k, 0, 0, Math.PI * 2);
      ctx.strokeStyle = silenced ? "rgba(120, 160, 190, 0.55)" : "rgba(255, 170, 70, 0.85)";
      ctx.lineWidth = 2.2 * k;
      ctx.stroke();
      break;
    }
    case "trigger_peetha": {
      isoBox(ctx, cam, b.x + 0.22, b.y + 0.22, b.size - 0.44, b.size - 0.44, 0.22, sand);
      isoCylinder(ctx, cam, cx, cy, 0.7, 0.28, flash ? "#fff0d0" : "#c4a06a", 0.22);
      isoBox(ctx, cam, b.x + 0.55, b.y + 0.55, b.size - 1.1, b.size - 1.1, 0.55, flash ? "#fff6e0" : "#d8b888", 0.5);
      const shrine = iso(cam, cx, cy, 1.2);
      const captured = !!b.captured;
      ctx.beginPath();
      ctx.arc(shrine.sx, shrine.sy - 6 * k, 8 * k, 0, Math.PI * 2);
      ctx.fillStyle = captured ? "#7ec8e8" : "#ff8a3a";
      ctx.fill();
      outline(ctx, k, 1.4);
      kalasha(ctx, k, shrine.sx, shrine.sy - 16 * k, 0.85 * k);
      break;
    }
    case "jwala_yantra": {
      isoBox(ctx, cam, b.x + 0.14, b.y + 0.14, b.size - 0.28, b.size - 0.28, 0.32, sand);
      isoBox(ctx, cam, b.x + 0.38, b.y + 0.38, b.size - 0.76, b.size - 0.76, 0.28, flash ? "#fff0d0" : "#c49a58", 0.32);
      isoCylinder(ctx, cam, cx, cy, 0.92, 0.16, flash ? "#ffe8b0" : "#c4923a", 0.6);
      const pivot = iso(cam, cx, cy, 1.02);
      const sdx = Math.cos(b.aim) - Math.sin(b.aim);
      const sdy = (Math.cos(b.aim) + Math.sin(b.aim)) * 0.5;
      const ang = Math.atan2(sdy, sdx);
      const recoil = b.sinceShot < 0.22 ? (1 - b.sinceShot / 0.22) * 5 * k : 0;
      for (const wx of [-11, 11]) {
        ctx.beginPath();
        ctx.arc(pivot.sx + wx * k, pivot.sy + 6 * k, 5.4 * k, 0, Math.PI * 2);
        ctx.fillStyle = "#6b3e1f";
        ctx.fill();
        outline(ctx, k, 1.3);
        ctx.beginPath();
        ctx.arc(pivot.sx + wx * k, pivot.sy + 6 * k, 1.8 * k, 0, Math.PI * 2);
        ctx.fillStyle = "#e0b04a";
        ctx.fill();
      }
      ctx.save();
      ctx.translate(pivot.sx, pivot.sy - 2 * k);
      ctx.rotate(ang);
      ctx.translate(-recoil, 0);
      ctx.beginPath();
      ctx.roundRect(-10 * k, -6.2 * k, 32 * k, 12.4 * k, 5 * k);
      ctx.fillStyle = flash ? "#fff0c8" : "#c4923a";
      ctx.fill();
      outline(ctx, k, 1.6);
      ctx.beginPath();
      ctx.arc(20 * k, 0, 5.2 * k, 0, Math.PI * 2);
      ctx.fillStyle = "#ff8a28";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(20 * k, 0, 2.6 * k, 0, Math.PI * 2);
      ctx.fillStyle = "#ffe08a";
      ctx.fill();
      ctx.restore();
      break;
    }
    case "vayu_stambha": {
      isoBox(ctx, cam, b.x + 0.18, b.y + 0.18, b.size - 0.36, b.size - 0.36, 0.24, sand);
      isoCylinder(ctx, cam, cx, cy, 0.62, 0.28, flash ? "#eef4f8" : "#c5d0da", 0.24);
      isoCylinder(ctx, cam, cx, cy, 0.28, 2.35, flash ? "#d8fff8" : "#3cb8b0", 0.52);
      isoCylinder(ctx, cam, cx, cy, 0.34, 0.12, "#d5dee8", 1.15);
      isoCylinder(ctx, cam, cx, cy, 0.3, 0.12, "#d5dee8", 1.85);
      const cap = iso(cam, cx, cy, 3.05);
      ctx.beginPath();
      ctx.moveTo(cap.sx, cap.sy - 16 * k);
      ctx.lineTo(cap.sx + 7 * k, cap.sy);
      ctx.lineTo(cap.sx - 7 * k, cap.sy);
      ctx.closePath();
      ctx.fillStyle = "#e8f4ff";
      ctx.fill();
      outline(ctx, k, 1.3);
      for (let i = 0; i < 3; i++) {
        const spin = time * (2.2 + i * 0.5) + b.id;
        const ry = 1.2 + i * 0.55;
        const ring = iso(cam, cx, cy, ry);
        ctx.beginPath();
        ctx.ellipse(ring.sx, ring.sy, (14 + i * 3) * k, (5.5 + i) * k, spin * 0.15, 0, Math.PI * 2);
        ctx.strokeStyle = i === 1 ? "rgba(232, 244, 255, 0.9)" : "rgba(126, 232, 224, 0.9)";
        ctx.lineWidth = 2.1 * k;
        ctx.stroke();
      }
      break;
    }
    case "dhanush_burj": {
      // Stone bastion plinth + round burj cylinder
      isoBox(ctx, cam, b.x + 0.3, b.y + 0.3, b.size - 0.6, b.size - 0.6, 0.35, sand);
      isoCylinder(ctx, cam, cx, cy, 0.86, 2.55, flash ? "#fff0d0" : "#d6af74", 0.35);
      // Arrow slits (loopholes) on the round bastion wall
      for (const a of [0.55, 1.57, 2.58]) {
        const rx = 0.84 * cam.tw * 0.707;
        const ry = 0.84 * cam.th * 0.707;
        const mid = iso(cam, cx, cy, 1.65);
        const sx = mid.sx + Math.cos(a) * rx;
        const sy = mid.sy + Math.sin(a) * ry;
        ctx.fillStyle = "#3a2012";
        ctx.fillRect(sx - 1.5 * k, sy - 7 * k, 3 * k, 13 * k);
        ctx.fillRect(sx - 3.2 * k, sy - 2 * k, 6.4 * k, 2.4 * k);
      }
      // Flared parapet ring + kangura merlons
      isoCylinder(ctx, cam, cx, cy, 1.02, 0.4, flash ? "#fff0d0" : "#c79c5e", 2.9);
      const top = iso(cam, cx, cy, 3.3);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.25;
        if (Math.sin(a) < -0.15) continue;
        const px = top.sx + Math.cos(a) * 0.96 * cam.tw * 0.7;
        const py = top.sy + Math.sin(a) * 0.96 * cam.th * 0.7;
        kangura(ctx, k, px, py, 6.5 * k, 6.5 * k, "#d8b47c");
      }
      // Chhatri rear pillars behind the archer
      const can = iso(cam, cx, cy, 4.95);
      for (const dx of [-13 * k, 13 * k]) {
        ctx.fillStyle = "#e6c48a";
        ctx.fillRect(top.sx + dx - 1.8 * k, can.sy + 7 * k, 3.6 * k, top.sy - (can.sy + 7 * k) - 2 * k);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2 * k;
        ctx.strokeRect(top.sx + dx - 1.8 * k, can.sy + 7 * k, 3.6 * k, top.sy - (can.sy + 7 * k) - 2 * k);
      }
      // Tower archer turning to aim and draw
      const sdx = Math.cos(b.aim) - Math.sin(b.aim);
      const face: 1 | -1 = sdx >= 0 ? 1 : -1;
      drawArcher(ctx, k * 0.95, top.sx, top.sy - 1 * k, face, Math.min(1, b.sinceShot / 0.25), "#c0392b", "#ffd38a", false);
      // Chhatri eaves + crimson dome + kalasha + flag
      ctx.beginPath();
      ctx.moveTo(can.sx - 19 * k, can.sy + 10 * k);
      ctx.lineTo(can.sx - 13 * k, can.sy + 4 * k);
      ctx.lineTo(can.sx + 13 * k, can.sy + 4 * k);
      ctx.lineTo(can.sx + 19 * k, can.sy + 10 * k);
      ctx.quadraticCurveTo(can.sx, can.sy + 15 * k, can.sx - 19 * k, can.sy + 10 * k);
      ctx.closePath();
      ctx.fillStyle = "#f2c249";
      ctx.fill();
      outline(ctx, k, 1.4);
      dome(ctx, k, can.sx, can.sy + 6 * k, 13.5 * k, "#c93b26");
      flag(ctx, k, can.sx, can.sy - 19 * k, 12 * k, time, "#ffcf3a");
      break;
    }
    case "shataghni": {
      // Carved stone platform with stepped base + corner parapet merlons
      isoBox(ctx, cam, b.x + 0.14, b.y + 0.14, b.size - 0.28, b.size - 0.28, 0.38, sand);
      isoBox(ctx, cam, b.x + 0.34, b.y + 0.34, b.size - 0.68, b.size - 0.68, 0.44, flash ? "#fff0d0" : "#c49c66", 0.38);
      // Carved stone relief arches on platform front faces
      for (const f of [0.32, 0.68]) {
        const rL = iso(cam, b.x + 0.34 + (b.size - 0.68) * f, b.y + b.size - 0.34, 0.44);
        const rR = iso(cam, b.x + b.size - 0.34, b.y + 0.34 + (b.size - 0.68) * f, 0.44);
        archNiche(ctx, k, rL.sx, rL.sy, 5 * k, 5.5 * k, "#7d5b34");
        archNiche(ctx, k, rR.sx, rR.sy, 5 * k, 5.5 * k, "#7d5b34");
      }
      // Low corner stone parapet blocks framing the gun deck
      for (const [px, py] of [[0.34, 0.34], [b.size - 0.72, 0.34], [0.34, b.size - 0.72]] as const) {
        isoBox(ctx, cam, b.x + px, b.y + py, 0.38, 0.38, 0.34, "#d4b078", 0.82);
      }
      isoCylinder(ctx, cam, cx, cy, 0.84, 0.18, flash ? "#fff0d0" : "#a88252", 0.82);
      const pivot = iso(cam, cx, cy, 1.05);
      const sdx = Math.cos(b.aim) - Math.sin(b.aim);
      const sdy = (Math.cos(b.aim) + Math.sin(b.aim)) * 0.5;
      const ang = Math.atan2(sdy, sdx);
      const recoil = b.sinceShot < 0.25 ? (1 - b.sinceShot / 0.25) * 6 * k : 0;
      // Heavy teak carriage + iron-rimmed wheels
      ctx.beginPath();
      ctx.roundRect(pivot.sx - 12 * k, pivot.sy - 4 * k, 24 * k, 9 * k, 3 * k);
      ctx.fillStyle = "#7a4c24";
      ctx.fill();
      outline(ctx, k, 1.6);
      for (const wx of [-9, 9]) {
        ctx.beginPath();
        ctx.arc(pivot.sx + wx * k, pivot.sy + 5 * k, 5.2 * k, 0, Math.PI * 2);
        ctx.fillStyle = "#5c3718";
        ctx.fill();
        outline(ctx, k, 1.4);
        ctx.beginPath();
        ctx.arc(pivot.sx + wx * k, pivot.sy + 5 * k, 1.8 * k, 0, Math.PI * 2);
        ctx.fillStyle = "#c88a2c";
        ctx.fill();
      }
      // Ornate banded bronze Shataghni barrel
      ctx.save();
      ctx.translate(pivot.sx, pivot.sy - 4 * k);
      ctx.rotate(ang);
      ctx.translate(-recoil, 0);
      ctx.beginPath();
      ctx.roundRect(-9 * k, -5.8 * k, 31 * k, 11.6 * k, 5 * k);
      const g = ctx.createLinearGradient(0, -6 * k, 0, 6 * k);
      g.addColorStop(0, "#f5cc6a");
      g.addColorStop(0.5, "#c88a2c");
      g.addColorStop(1, "#744812");
      ctx.fillStyle = g;
      ctx.fill();
      outline(ctx, k, 1.8);
      // Decorative bronze reinforcement rings
      ctx.strokeStyle = "#5a340c";
      ctx.lineWidth = 1.6 * k;
      for (const rx of [-1, 8, 16]) {
        ctx.beginPath();
        ctx.moveTo(rx * k, -5.5 * k);
        ctx.lineTo(rx * k, 5.5 * k);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(22 * k, 0, 2.8 * k, 6.8 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#4d2f0c";
      ctx.fill();
      outline(ctx, k, 1.4);
      if (b.sinceShot < 0.1) {
        ctx.beginPath();
        ctx.arc(29 * k, 0, 9.5 * k * (1 - b.sinceShot * 6), 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255, 220, 120, 0.92)";
        ctx.fill();
      }
      ctx.restore();
      break;
    }
    case "agni_kund": {
      // Three-tier stepped stone fire altar (Yajna Kund)
      isoBox(ctx, cam, b.x + 0.14, b.y + 0.14, b.size - 0.28, b.size - 0.28, 0.34, flash ? "#fff0d0" : "#9e7b5e");
      isoBox(ctx, cam, b.x + 0.44, b.y + 0.44, b.size - 0.88, b.size - 0.88, 0.34, flash ? "#fff0d0" : "#866348", 0.34);
      isoBox(ctx, cam, b.x + 0.74, b.y + 0.74, b.size - 1.48, b.size - 1.48, 0.32, flash ? "#fff0d0" : "#6e4e38", 0.68);
      // Four corner brass oil-lamp posts (diyas) on tier 2
      for (const [dx, dy] of [[0.52, 0.52], [b.size - 0.52, 0.52], [0.52, b.size - 0.52], [b.size - 0.52, b.size - 0.52]] as const) {
        const dp = iso(cam, b.x + dx, b.y + dy, 0.68);
        ctx.fillStyle = "#c88a2c";
        ctx.fillRect(dp.sx - 2 * k, dp.sy - 5 * k, 4 * k, 5 * k);
        ctx.beginPath();
        ctx.arc(dp.sx, dp.sy - 6 * k, 2.3 * k, 0, Math.PI * 2);
        ctx.fillStyle = "#ffb830";
        ctx.fill();
      }
      // Recessed glowing ember bed + animated sacred flames
      const f = iso(cam, cx, cy, 1.0);
      ctx.beginPath();
      ctx.ellipse(f.sx, f.sy, 14 * k, 6.5 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#3b1a0c";
      ctx.fill();
      outline(ctx, k, 1.3);
      const surge = b.sinceShot < 0.5 ? 1.6 - b.sinceShot : 1;
      for (let i = 0; i < 5; i++) {
        const ox = (i - 2) * 5.6 * k;
        const hgt = (15 + Math.sin(time * 9 + i * 1.7) * 4) * k * surge * (i === 2 ? 1.35 : 1);
        ctx.beginPath();
        ctx.moveTo(f.sx + ox - 5 * k, f.sy);
        ctx.quadraticCurveTo(f.sx + ox - 4 * k, f.sy - hgt * 0.6, f.sx + ox + Math.sin(time * 7 + i) * 2 * k, f.sy - hgt);
        ctx.quadraticCurveTo(f.sx + ox + 4 * k, f.sy - hgt * 0.6, f.sx + ox + 5 * k, f.sy);
        ctx.closePath();
        ctx.fillStyle = i % 2 ? "#ffb12e" : "#ff6a1f";
        ctx.fill();
      }
      ctx.beginPath();
      ctx.ellipse(f.sx, f.sy - 2.5 * k, 10 * k, 4 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 245, 170, 0.92)";
      ctx.fill();
      break;
    }
    case "kosha": {
      // Treasury plinth + vault hall
      isoBox(ctx, cam, b.x + 0.2, b.y + 0.2, b.size - 0.4, b.size - 0.4, 0.26, sand);
      isoBox(ctx, cam, b.x + 0.38, b.y + 0.38, b.size - 0.76, b.size - 0.76, 1.15, flash ? "#fff3dc" : "#d9a252", 0.26);
      // Cusped arched doorway on front-left face
      const door = iso(cam, b.x + b.size * 0.5, b.y + b.size - 0.38, 0.28);
      archNiche(ctx, k, door.sx, door.sy, 11 * k, 14 * k, "#4a2210", "#ffd24a");
      // Teal treasury dome with gold trim
      const top = iso(cam, cx, cy, 1.41);
      dome(ctx, k, top.sx, top.sy + 3 * k, 15.5 * k, "#2f9c92");
      // Two iron-bound wooden coin chests overflowing with gold (shrinks as looted)
      const left = b.goldLeft / Math.max(1, b.goldMax);
      const chests = [
        iso(cam, b.x + b.size - 0.28, b.y + b.size * 0.35, 0.14),
        iso(cam, b.x + b.size - 0.28, b.y + b.size * 0.76, 0.14),
      ];
      for (let ci = 0; ci < chests.length; ci++) {
        const cp = chests[ci];
        // Chest box
        ctx.beginPath();
        ctx.roundRect(cp.sx - 7 * k, cp.sy - 5 * k, 14 * k, 8 * k, 2 * k);
        ctx.fillStyle = "#6e3f1d";
        ctx.fill();
        outline(ctx, k, 1.2);
        // Gold clasp band
        ctx.fillStyle = "#d4a440";
        ctx.fillRect(cp.sx - 1.5 * k, cp.sy - 5 * k, 3 * k, 8 * k);
        // Coins mounding out of open chest
        const coins = Math.ceil(left * 5);
        for (let i = 0; i < coins; i++) {
          const cxo = (i - (coins - 1) * 0.5) * 2.6 * k;
          const cyo = -5.5 * k - (i % 2) * 2.2 * k;
          ctx.beginPath();
          ctx.ellipse(cp.sx + cxo, cp.sy + cyo, 3.2 * k, 2.0 * k, 0, 0, Math.PI * 2);
          ctx.fillStyle = "#ffd24a";
          ctx.fill();
          outline(ctx, k, 0.9);
        }
      }
      break;
    }
    case "anna": {
      // Granary courtyard plinth + three clustered domed storage bins (kothis)
      isoBox(ctx, cam, b.x + 0.18, b.y + 0.18, b.size - 0.36, b.size - 0.36, 0.26, sand);
      const bins: [number, number, number, number][] = [
        [cx - 0.2, cy - 0.2, 0.62, 1.28],
        [cx + 0.58, cy - 0.36, 0.44, 0.94],
        [cx - 0.48, cy + 0.54, 0.44, 0.94],
      ];
      for (const [bxp, byp, br, bh] of bins) {
        isoCylinder(ctx, cam, bxp, byp, br, bh, flash ? "#fff3dc" : "#c9894c", 0.26);
        const btop = iso(cam, bxp, byp, 0.26 + bh);
        const rx = br * cam.tw * 0.707 * 1.12;
        const dh = 18 * br * k;
        ctx.beginPath();
        ctx.moveTo(btop.sx - rx, btop.sy);
        ctx.quadraticCurveTo(btop.sx - rx * 0.85, btop.sy - dh * 0.9, btop.sx, btop.sy - dh * 1.15);
        ctx.quadraticCurveTo(btop.sx + rx * 0.85, btop.sy - dh * 0.9, btop.sx + rx, btop.sy);
        ctx.quadraticCurveTo(btop.sx, btop.sy + 5 * k, btop.sx - rx, btop.sy);
        ctx.closePath();
        ctx.fillStyle = "#ebd06c";
        ctx.fill();
        outline(ctx, k, 1.6);
        // Clay dome finial
        ctx.beginPath();
        ctx.arc(btop.sx, btop.sy - dh * 1.2, 2.2 * k, 0, Math.PI * 2);
        ctx.fillStyle = "#b57a2e";
        ctx.fill();
        outline(ctx, k, 1.0);
      }
      // Grain sacks stacked at the front (shrink as looted)
      const sack = iso(cam, b.x + b.size - 0.38, b.y + b.size - 0.55, 0.26);
      const left = b.grainLeft / Math.max(1, b.grainMax);
      for (let i = 0; i < Math.ceil(left * 3); i++) {
        ctx.beginPath();
        ctx.ellipse(sack.sx - i * 7.5 * k, sack.sy - 3.5 * k, 4.8 * k, 5.6 * k, 0, 0, Math.PI * 2);
        ctx.fillStyle = "#e9dcb4";
        ctx.fill();
        outline(ctx, k, 1.2);
      }
      break;
    }
    case "shivir": {
      // Training yard: back tents, fenced red-earth akhara wrestling pit, and weapon rack
      // Back pavilion tents
      for (const [dx, dy, col] of [[0.72, 0.75, "#d9452b"], [2.05, 0.82, "#f2eee0"]] as const) {
        const p = iso(cam, b.x + dx, b.y + dy);
        ctx.beginPath();
        ctx.moveTo(p.sx - 14 * k, p.sy);
        ctx.lineTo(p.sx, p.sy - 21 * k);
        ctx.lineTo(p.sx + 14 * k, p.sy);
        ctx.closePath();
        ctx.fillStyle = flash ? "#fff" : col;
        ctx.fill();
        outline(ctx, k, 1.6);
        ctx.beginPath();
        ctx.moveTo(p.sx - 3.5 * k, p.sy);
        ctx.lineTo(p.sx, p.sy - 9 * k);
        ctx.lineTo(p.sx + 3.5 * k, p.sy);
        ctx.closePath();
        ctx.fillStyle = "#4a2a16";
        ctx.fill();
      }
      // Fenced Akhara (wrestling pit) in the centre-front
      const ax0 = b.x + 0.72, ay0 = b.y + 1.38, asz = 1.25;
      const an = iso(cam, ax0, ay0), ae = iso(cam, ax0 + asz, ay0);
      const as = iso(cam, ax0 + asz, ay0 + asz), aw = iso(cam, ax0, ay0 + asz);
      ctx.beginPath();
      ctx.moveTo(an.sx, an.sy);
      ctx.lineTo(ae.sx, ae.sy);
      ctx.lineTo(as.sx, as.sy);
      ctx.lineTo(aw.sx, aw.sy);
      ctx.closePath();
      ctx.fillStyle = flash ? "#ffccb8" : "#b85d38";
      ctx.fill();
      outline(ctx, k, 1.5);
      // Timber fence posts & rails around the akhara
      const posts = [an, ae, as, aw];
      ctx.strokeStyle = "#6e4325";
      ctx.lineWidth = 2.0 * k;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const p1 = posts[i], p2 = posts[(i + 1) % 4];
        ctx.moveTo(p1.sx, p1.sy - 5 * k);
        ctx.lineTo(p2.sx, p2.sy - 5 * k);
      }
      ctx.stroke();
      for (const pt of posts) {
        ctx.beginPath();
        ctx.moveTo(pt.sx, pt.sy);
        ctx.lineTo(pt.sx, pt.sy - 7 * k);
        ctx.strokeStyle = "#4a2a16";
        ctx.lineWidth = 2.4 * k;
        ctx.stroke();
      }
      // Weapon rack along the right-front edge (spears, bow, round shields)
      const rA = iso(cam, b.x + 2.35, b.y + 1.55);
      const rB = iso(cam, b.x + 2.35, b.y + 2.55);
      // Wooden rack crossbar + legs
      ctx.strokeStyle = "#5c3718";
      ctx.lineWidth = 2.4 * k;
      ctx.beginPath();
      ctx.moveTo(rA.sx, rA.sy);
      ctx.lineTo(rA.sx, rA.sy - 12 * k);
      ctx.moveTo(rB.sx, rB.sy);
      ctx.lineTo(rB.sx, rB.sy - 12 * k);
      ctx.moveTo(rA.sx, rA.sy - 9 * k);
      ctx.lineTo(rB.sx, rB.sy - 9 * k);
      ctx.stroke();
      // Three upright spears with steel tips
      for (const f of [0.22, 0.5, 0.78]) {
        const sx = rA.sx + (rB.sx - rA.sx) * f;
        const sy = rA.sy + (rB.sy - rA.sy) * f;
        ctx.strokeStyle = "#8a5a2e";
        ctx.lineWidth = 1.6 * k;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx, sy - 17 * k);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(sx - 1.8 * k, sy - 16 * k);
        ctx.lineTo(sx, sy - 21 * k);
        ctx.lineTo(sx + 1.8 * k, sy - 16 * k);
        ctx.closePath();
        ctx.fillStyle = "#dfe6ee";
        ctx.fill();
      }
      // Curved bow leaning on rack
      ctx.beginPath();
      ctx.arc(rA.sx - 4 * k, rA.sy - 7 * k, 6 * k, -1.2, 1.2);
      ctx.strokeStyle = "#a8662a";
      ctx.lineWidth = 1.8 * k;
      ctx.stroke();
      // Two round shields propped against the rack
      for (const f of [0.35, 0.72]) {
        const sx = rA.sx + (rB.sx - rA.sx) * f + 3 * k;
        const sy = rA.sy + (rB.sy - rA.sy) * f - 2 * k;
        ctx.beginPath();
        ctx.arc(sx, sy, 4.2 * k, 0, Math.PI * 2);
        ctx.fillStyle = "#ffd98a";
        ctx.fill();
        outline(ctx, k, 1.1);
        ctx.beginPath();
        ctx.arc(sx, sy, 1.4 * k, 0, Math.PI * 2);
        ctx.fillStyle = "#b5651d";
        ctx.fill();
      }
      const fp = iso(cam, b.x + 0.55, b.y + 2.45);
      flag(ctx, k, fp.sx, fp.sy, 24 * k, time);
      break;
    }
    case "tapa_stambha": {
      // Carved sandstone plinth + glowing levitating violet-gold mantric crystal obelisk
      isoBox(ctx, cam, b.x + 0.14, b.y + 0.14, b.size - 0.28, b.size - 0.28, 0.32, flash ? "#fff0ff" : "#8b729a");
      isoBox(ctx, cam, b.x + 0.42, b.y + 0.42, b.size - 0.84, b.size - 0.84, 1.05, flash ? "#fff0ff" : "#5e4675", 0.32);
      const bob = Math.sin(time * 4.5 + b.id) * 4 * k;
      const top = iso(cam, b.x + b.size / 2, b.y + b.size / 2, 1.85);
      // Pulsing mantric halo
      ctx.beginPath();
      ctx.arc(top.sx, top.sy - bob, (11 + Math.sin(time * 6) * 2) * k, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(195, 130, 255, 0.32)";
      ctx.fill();
      // Floating crystal diamond
      ctx.beginPath();
      ctx.moveTo(top.sx, top.sy - 13 * k - bob);
      ctx.lineTo(top.sx + 7 * k, top.sy - bob);
      ctx.lineTo(top.sx, top.sy + 10 * k - bob);
      ctx.lineTo(top.sx - 7 * k, top.sy - bob);
      ctx.closePath();
      ctx.fillStyle = flash ? "#ffffff" : "#e2b2ff";
      ctx.fill();
      outline(ctx, k, 1.5);
      break;
    }
    case "mandir": {
      // Stepped stone plinth + sanctum + 3-tier stepped temple tower (vimana/shikhara) + kalasha finial
      isoBox(ctx, cam, b.x + 0.12, b.y + 0.12, b.size - 0.24, b.size - 0.24, 0.3, sand);
      isoBox(ctx, cam, b.x + 0.34, b.y + 0.34, b.size - 0.68, b.size - 0.68, 0.72, flash ? "#fff3dc" : "#f2dfc0", 0.3);
      // Sanctum arched doorway
      const door = iso(cam, b.x + b.size * 0.5, b.y + b.size - 0.34, 0.32);
      archNiche(ctx, k, door.sx, door.sy, 7.5 * k, 10 * k, "#4a2210", "#e07a3a");
      // 3 stacked diminishing stepped tiers
      isoBox(ctx, cam, b.x + 0.42, b.y + 0.42, b.size - 0.84, b.size - 0.84, 0.46, flash ? "#fff0d0" : "#e2833c", 1.02);
      isoBox(ctx, cam, b.x + 0.58, b.y + 0.58, b.size - 1.16, b.size - 1.16, 0.44, flash ? "#fff0d0" : "#d97230", 1.48);
      isoBox(ctx, cam, b.x + 0.74, b.y + 0.74, b.size - 1.48, b.size - 1.48, 0.42, flash ? "#fff0d0" : "#cf6326", 1.92);
      // Amalaka ribbed disc + golden kalasha finial + temple pennant
      const top = iso(cam, cx, cy, 2.34);
      ctx.beginPath();
      ctx.ellipse(top.sx, top.sy, 7.5 * k, 3.6 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#e8a048";
      ctx.fill();
      outline(ctx, k, 1.3);
      kalasha(ctx, k, top.sx, top.sy - 2 * k, 1.1 * k);
      flag(ctx, k, top.sx + 2 * k, top.sy - 11 * k, 11 * k, time);
      break;
    }
    case "wall":
    case "kantaka":
      break;
    default: {
      isoBox(ctx, cam, b.x + 0.18, b.y + 0.18, b.size - 0.36, b.size - 0.36, 0.85, sand);
      break;
    }
  }
  ctx.restore();

  // Health bar while damaged.
  if (b.hp < b.maxHp && b.def.role !== "wall") {
    const tall = b.kind === "sahasra_burj" ? 7.2 : b.kind === "dhanush_burj" ? 6.6 : b.kind === "rajmahal" ? 5.4 : b.kind === "vayu_stambha" ? 4.4 : b.kind === "astra_turret" ? 3.6 : b.kind === "mandir" ? 3.4 : b.kind === "jwala_yantra" ? 2.6 : b.kind === "trigger_peetha" ? 2.4 : 2.8;
    const top = iso(cam, cx, cy, tall);
    hpBar(ctx, k, top.sx, top.sy - 4 * k, b.hp / b.maxHp, 14 + b.size * 8);
  }
}

// --- Troops -------------------------------------------------------------------------------------

function mix(a: string, b: string, f: number): string {
  if (f <= 0) return a;
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(((pa >> 16) & 255) * (1 - f) + ((pb >> 16) & 255) * f);
  const g = Math.round(((pa >> 8) & 255) * (1 - f) + ((pb >> 8) & 255) * f);
  const bl = Math.round((pa & 255) * (1 - f) + (pb & 255) * f);
  return `rgb(${r}, ${g}, ${bl})`;
}

/** Ease-out with overshoot, for snappy swings. */
function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function head(ctx: CanvasRenderingContext2D, k: number, x: number, y: number, r: number, skin: string, hat: string, trim: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = skin;
  ctx.fill();
  outline(ctx, k, 1.8);
  // Turban
  ctx.beginPath();
  ctx.arc(x, y - r * 0.15, r * 1.05, Math.PI * 1.05, Math.PI * 1.95);
  ctx.quadraticCurveTo(x, y - r * 1.9, x - r * 1.0, y - r * 0.45);
  ctx.closePath();
  ctx.fillStyle = hat;
  ctx.fill();
  outline(ctx, k, 1.6);
  ctx.beginPath();
  ctx.arc(x + r * 0.15, y - r * 0.95, r * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = trim;
  ctx.fill();
  outline(ctx, k, 1.1);
  // Eyes
  ctx.fillStyle = "#2a160c";
  ctx.beginPath();
  ctx.arc(x + r * 0.35, y + r * 0.05, r * 0.14, 0, Math.PI * 2);
  ctx.arc(x + r * 0.75, y + r * 0.05, r * 0.12, 0, Math.PI * 2);
  ctx.fill();
}

/** Archer figure shared by Dhanurdhara troops and the tower archers. draw: 0 just loosed .. 1 full draw. */
function drawArcher(
  ctx: CanvasRenderingContext2D, k: number, x: number, y: number, face: 1 | -1, draw: number, tunic: string, trim: string, legs: boolean, phase = 0
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(face, 1);
  if (legs) {
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(-3 * k + s * 3 * k + Math.sin(phase) * s * 2 * k, -7 * k, 4 * k, 8 * k, 2 * k);
      ctx.fillStyle = "#4a2e1c";
      ctx.fill();
      outline(ctx, k, 1.2);
    }
  }
  // Quiver
  ctx.beginPath();
  ctx.roundRect(-9 * k, -20 * k, 5 * k, 12 * k, 2 * k);
  ctx.fillStyle = "#8a5a2e";
  ctx.fill();
  outline(ctx, k, 1.2);
  // Body
  ctx.beginPath();
  ctx.roundRect(-7 * k, -19 * k, 14 * k, 14 * k, 5 * k);
  ctx.fillStyle = tunic;
  ctx.fill();
  outline(ctx, k, 1.8);
  head(ctx, k, 0, -24 * k, 6.5 * k, "#f0c07a", tunic, trim);
  // Bow and string
  const pull = 3 + draw * 7;
  ctx.beginPath();
  ctx.arc(9 * k, -15 * k, 10 * k, -1.25, 1.25);
  ctx.lineWidth = 2.6 * k;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = 1.6 * k;
  ctx.strokeStyle = "#a8662a";
  ctx.stroke();
  const tipA = { x: 9 * k + Math.cos(-1.25) * 10 * k, y: -15 * k + Math.sin(-1.25) * 10 * k };
  const tipB = { x: 9 * k + Math.cos(1.25) * 10 * k, y: -15 * k + Math.sin(1.25) * 10 * k };
  ctx.beginPath();
  ctx.moveTo(tipA.x, tipA.y);
  ctx.lineTo(9 * k - pull * k, -15 * k);
  ctx.lineTo(tipB.x, tipB.y);
  ctx.lineWidth = 0.9 * k;
  ctx.strokeStyle = "#fff6e0";
  ctx.stroke();
  if (draw > 0.35) {
    ctx.beginPath();
    ctx.moveTo(9 * k - pull * k, -15 * k);
    ctx.lineTo(20 * k, -15 * k);
    ctx.lineWidth = 1.4 * k;
    ctx.strokeStyle = "#5a3a1a";
    ctx.stroke();
  }
  // Drawing arm
  ctx.beginPath();
  ctx.moveTo(2 * k, -15 * k);
  ctx.lineTo(9 * k - pull * k, -15 * k);
  ctx.lineWidth = 3.4 * k;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.lineWidth = 2 * k;
  ctx.strokeStyle = "#f0c07a";
  ctx.stroke();
  ctx.restore();
}

/** Draw height in pixels: bob and offsetX are fractions of this. */
function troopDrawH(id: TroopId, k: number): number {
  if (id === "mahagaja" || id === "gaja") return 50 * k;
  if (id === "ashvarohi") return 40 * k;
  if (id === "setu_vanara") return 34 * k;
  return 32 * k;
}

/** One troop, standing at its ground point (with optional bank elevation lift). Flying troops hover above. */
export function drawTroop(ctx: CanvasRenderingContext2D, cam: IsoCam, t: Troop, zLift = 0, time = 0, motion?: UnitMotionPose): void {
  const flying = !!t.def.flying;
  const ground = iso(cam, t.x, t.y, flying ? 0 : zLift);
  const hover = flying ? AIR_LIFT + zLift * 0.15 + (motion ? 0 : Math.sin(time * 2.4 + t.id) * 0.08) : zLift;
  const g = iso(cam, t.x, t.y, hover);
  if (flying) {
    const lift = motion ? Math.max(-0.35, motion.bob) : 0;
    const shrink = 1 / (1 + lift * 1.8);
    ctx.fillStyle = `rgba(25, 18, 8, ${0.16 * (1 - Math.min(0.55, Math.max(0, lift) * 1.2))})`;
    ctx.beginPath();
    ctx.ellipse(ground.sx, ground.sy, 9 * cam.k * shrink, 3.6 * cam.k * shrink, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  drawTroopAt(ctx, cam.k, g.sx, g.sy, t.def.id, {
    phase: flying ? time * 8 + t.id : t.walkPhase, walking: flying || (!t.attacking && !t.bridgeBuilding && t.spawnT > 0.35), blow: t.sinceBlow, interval: t.def.interval,
    cd: t.cd, face: t.facing, flash: t.hitFlash, spawn: t.spawnT, boosted: t.boosted, flying, bannerBoosted: t.bannerBoosted,
    motion,
  });
  if ((t.rootT ?? 0) > 0) {
    ctx.beginPath();
    ctx.ellipse(ground.sx, ground.sy, 14 * cam.k, 6 * cam.k, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(40, 190, 110, 0.9)";
    ctx.lineWidth = 2.4 * cam.k;
    ctx.stroke();
  }
  if ((t.slowT ?? 0) > 0) {
    ctx.beginPath();
    ctx.ellipse(g.sx, g.sy, 16 * cam.k, 7 * cam.k, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(170, 230, 255, 0.9)";
    ctx.lineWidth = 2.2 * cam.k;
    ctx.stroke();
  }
  if ((t.stunT ?? 0) > 0) {
    ctx.strokeStyle = "#fff4a0";
    ctx.lineWidth = 1.8 * cam.k;
    ctx.beginPath();
    ctx.moveTo(g.sx - 6 * cam.k, g.sy - 28 * cam.k);
    ctx.lineTo(g.sx + 2 * cam.k, g.sy - 20 * cam.k);
    ctx.lineTo(g.sx - 3 * cam.k, g.sy - 20 * cam.k);
    ctx.lineTo(g.sx + 6 * cam.k, g.sy - 12 * cam.k);
    ctx.stroke();
  }
  const bigHp = t.def.id === "mahagaja" || t.def.id === "gaja";
  if (t.hp < t.maxHp) hpBar(ctx, cam.k, g.sx, g.sy - (t.def.id === "mahagaja" ? 60 : t.def.id === "gaja" ? 52 : flying ? 36 : 40) * cam.k, t.hp / t.maxHp, bigHp ? 28 : 16, "#58c8ff");
}

/** The fortress commander: a larger, crowned hero in his own colours, with a gold ring at his feet. */
export function drawCommander(ctx: CanvasRenderingContext2D, cam: IsoCam, c: Commander, time: number, zLift = 0, motion?: UnitMotionPose): void {
  const g = iso(cam, c.x, c.y, zLift);
  const k = cam.k;
  const d = c.def;
  const giant = d.style === "giant";
  const S = giant ? 1.85 : 1.45;
  const kk = k * S;
  const fl = Math.min(1, c.hitFlash);
  const walking = !c.attacking && (Math.abs(c.x - c.homeX) > 0.12 || Math.abs(c.y - c.homeY) > 0.12);
  const unitH = (giant ? 50 : 40) * k;
  // Shadow, royal ring, rage aura. Shadow stays under the true feet, not the lunge.
  const lift = motion ? Math.max(0, motion.bob) : 0;
  const shrink = motion ? 1 / (1 + lift * 2.2) : 1;
  ctx.fillStyle = `rgba(25, 18, 8, ${0.35 * (motion ? 1 - Math.min(0.5, lift * 1.1) : 1)})`;
  ctx.beginPath();
  ctx.ellipse(g.sx, g.sy, 14 * kk * shrink, 6 * kk * shrink, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(g.sx, g.sy, 15 * kk, 6.5 * kk, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255, 210, 74, 0.9)";
  ctx.lineWidth = 2.2 * k;
  ctx.stroke();
  if (c.rageT > 0) {
    const pulse = 1 + Math.sin(time * 14) * 0.08;
    ctx.beginPath();
    ctx.ellipse(g.sx, g.sy - 18 * kk, 20 * kk * pulse, 26 * kk * pulse, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 70, 40, 0.22)";
    ctx.fill();
  }
  const bob = motion ? motion.bob * unitH : walking ? Math.abs(Math.sin(c.walkPhase)) * 2.5 * kk : 0;
  const sq = motion ? motion.squashY : walking ? 1 + 0.06 * Math.cos(c.walkPhase * 2) : 1;
  const swing = motion ? motion.swing : c.sinceBlow < 0.22 ? -1.7 + 2.6 * easeOutBack(c.sinceBlow / 0.22) : 0.9 - Math.min(1, (c.sinceBlow - 0.22) / 0.35) * 0.9;
  const stride = motion ? motion.stride : c.walkPhase;
  const body = mix(d.color, "#ffffff", fl);
  const cape = mix(d.color, "#000000", 0.35);
  ctx.save();
  if (motion) {
    ctx.translate(g.sx + motion.offsetX * unitH * c.facing, g.sy - bob);
    ctx.rotate(motion.lean * c.facing + motion.roll);
    ctx.scale(motion.squashX, motion.squashY);
  } else {
    ctx.translate(g.sx, g.sy - bob);
    ctx.scale(2 - sq, sq);
  }
  ctx.scale(c.facing, 1);
  // Cape, blowing behind.
  const flap = motion ? Math.sin(motion.secondary) * motion.swayAmp * 5 * kk : Math.sin(time * 5 + c.walkPhase) * 2 * kk;
  ctx.beginPath();
  ctx.moveTo(-5 * kk, -20 * kk);
  ctx.lineTo(5 * kk, -20 * kk);
  ctx.lineTo(2 * kk, -2 * kk);
  ctx.lineTo(-13 * kk - flap, 0);
  ctx.closePath();
  ctx.fillStyle = cape;
  ctx.fill();
  outline(ctx, kk, 1.4);
  if (d.style === "bow") {
    const draw = c.sinceBlow < 0.12 ? 0 : Math.min(1, (d.interval - c.cd) / Math.max(0.2, d.interval * 0.8));
    const bowDraw = motion ? motion.draw : walking ? 0.2 : draw;
    drawArcher(ctx, kk, 0, 0, 1, bowDraw, body, d.trim, true, motion ? (walking ? stride : 0) : c.walkPhase);
  } else {
    for (const sd of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(-3 * kk + sd * 3 * kk + (walking ? Math.sin(stride) * sd * 2.5 * kk : 0), -7 * kk, 4.5 * kk, 8 * kk, 2 * kk);
      ctx.fillStyle = "#3a2214";
      ctx.fill();
      outline(ctx, kk, 1.2);
    }
    const brace = motion ? motion.shieldBrace : 0;
    const drawCmdShield = (sx: number) => {
      ctx.beginPath();
      ctx.arc(sx * kk, -13 * kk, 6.5 * kk, 0, Math.PI * 2);
      ctx.fillStyle = mix(d.trim, "#ffffff", fl);
      ctx.fill();
      outline(ctx, kk, 1.6);
      ctx.beginPath();
      ctx.arc(sx * kk, -13 * kk, 2.4 * kk, 0, Math.PI * 2);
      ctx.fillStyle = cape;
      ctx.fill();
    };
    if (d.style === "blade" && brace <= 0.15) drawCmdShield(-7);
    ctx.beginPath();
    ctx.roundRect(-7.5 * kk, -20 * kk, 15 * kk, 14.5 * kk, 5 * kk);
    ctx.fillStyle = body;
    ctx.fill();
    outline(ctx, kk, 1.8);
    ctx.fillStyle = d.trim;
    ctx.fillRect(-7.5 * kk, -10 * kk, 15 * kk, 2.4 * kk);
    if (d.style === "blade" && brace > 0.15) drawCmdShield(2 + brace * 5);
    head(ctx, kk, 0, -25 * kk, 6.8 * kk, mix("#e8b070", "#ffffff", fl), cape, d.trim);
    // Weapon arm: a sword, or a giant's mace.
    ctx.save();
    ctx.translate(5 * kk, -15 * kk);
    ctx.rotate(giant && motion ? motion.strike * 1.15 : swing);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, (giant ? -14 : -17) * kk);
    ctx.lineWidth = (giant ? 3.6 : 4) * kk;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.lineWidth = (giant ? 2.2 : 2.4) * kk;
    ctx.strokeStyle = giant ? "#7a4a22" : "#eef4fa";
    ctx.stroke();
    if (giant) {
      ctx.beginPath();
      ctx.arc(0, -16 * kk, 4.6 * kk, 0, Math.PI * 2);
      ctx.fillStyle = "#e0b040";
      ctx.fill();
      outline(ctx, kk, 1.4);
    } else {
      ctx.beginPath();
      ctx.moveTo(-3.5 * kk, -2 * kk);
      ctx.lineTo(3.5 * kk, -2 * kk);
      ctx.lineWidth = 2.6 * kk;
      ctx.strokeStyle = d.trim;
      ctx.stroke();
    }
    ctx.restore();
  }
  // Crown.
  const cy = -24 * kk - 6.5 * kk * 1.25;
  ctx.beginPath();
  ctx.moveTo(-5 * kk, cy + 3 * kk);
  ctx.lineTo(-5 * kk, cy - 2 * kk);
  ctx.lineTo(-2.5 * kk, cy + 0.5 * kk);
  ctx.lineTo(0, cy - 4 * kk);
  ctx.lineTo(2.5 * kk, cy + 0.5 * kk);
  ctx.lineTo(5 * kk, cy - 2 * kk);
  ctx.lineTo(5 * kk, cy + 3 * kk);
  ctx.closePath();
  ctx.fillStyle = "#ffd24a";
  ctx.fill();
  outline(ctx, kk, 1.1);
  ctx.restore();
  hpBar(ctx, k, g.sx, g.sy - 46 * kk, c.hp / c.maxHp, 34, "#ff7a4a");
}

export interface TroopPose {
  phase: number;
  walking: boolean;
  /** Seconds since the last blow. */
  blow: number;
  interval: number;
  cd: number;
  face: 1 | -1;
  flash: number;
  spawn: number;
  boosted: boolean;
  flying?: boolean;
  bannerBoosted?: boolean;
  /** Live raid pose. Icons omit this so tray, armoury and preview stay still. */
  motion?: UnitMotionPose;
}

/** Draws a troop kind at a screen point; also used for the tray card portraits. */
export function drawTroopAt(ctx: CanvasRenderingContext2D, k: number, sx: number, sy: number, id: TroopId, p: TroopPose): void {
  const drawId: TroopId = id;
  const big = drawId === "mahagaja" ? 1.18 : drawId === "gaja" ? 1.0 : drawId === "ashvarohi" ? 0.8 : drawId === "garuda" ? 0.78 : 0.62;
  // Landing: drop in from above with a squash on touchdown.
  const land = Math.min(1, p.spawn / 0.35);
  const drop = (1 - land) * (1 - land) * 46 * k;
  const squashLand = land < 1 ? 1 : p.spawn < 0.5 ? 1 - Math.sin(((p.spawn - 0.35) / 0.15) * Math.PI) * 0.18 : 1;
  const m = p.motion;
  if (!p.flying) {
    if (m) {
      const lift = Math.max(0, m.bob) + (1 - land) * 0.8;
      const shrink = 1 / (1 + lift * 2.2);
      ctx.fillStyle = `rgba(25, 18, 8, ${0.32 * (1 - Math.min(0.55, lift * 1.15))})`;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 13 * k * big * shrink * (1 + 0.6 * (1 - land)), 5.5 * k * big * shrink, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "rgba(25, 18, 8, 0.32)";
      ctx.beginPath();
      ctx.ellipse(sx, sy, 13 * k * big * (1 + 0.6 * (1 - land)), 5.5 * k * big, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (p.boosted) {
    ctx.beginPath();
    ctx.ellipse(sx, sy, 16 * k * big, 7 * k * big, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(200, 125, 255, 0.85)";
    ctx.lineWidth = 2.2 * k;
    ctx.stroke();
  }
  if (p.bannerBoosted) {
    ctx.beginPath();
    ctx.ellipse(sx, sy, 18 * k * big, 8 * k * big, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255, 216, 77, 0.92)";
    ctx.lineWidth = 2.4 * k;
    ctx.stroke();
  }
  const unitH = troopDrawH(drawId, k);
  const bob = m ? m.bob * unitH : p.walking ? Math.abs(Math.sin(p.phase)) * (drawId === "vanara" ? 7 : 3) * k : 0;
  const sq = m ? m.squashY : (p.walking ? 1 + 0.07 * Math.cos(p.phase * 2) : 1) * squashLand;
  const stride = m ? m.stride : p.phase;
  const sway = m ? Math.sin(m.secondary) * m.swayAmp : 0;
  ctx.save();
  if (m) {
    ctx.translate(sx + m.offsetX * unitH * p.face, sy - bob - drop);
    ctx.rotate(m.lean * p.face + m.roll);
    ctx.scale(m.squashX, m.squashY);
  } else {
    ctx.translate(sx, sy - bob - drop);
    ctx.scale(2 - sq, sq);
  }
  const fl = Math.min(1, p.flash);
  // Swing: wind up over the first part of the interval, strike with overshoot.
  const swing = m ? m.swing : p.blow < 0.22 ? -1.7 + 2.6 * easeOutBack(p.blow / 0.22) : 0.9 - Math.min(1, (p.blow - 0.22) / 0.35) * 0.9;
  switch (drawId) {
    case "padati": {
      ctx.scale(p.face, 1);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.roundRect(-3 * k + s * 3 * k + (p.walking ? Math.sin(stride) * s * 2.5 * k : 0), -7 * k, 4.5 * k, 8 * k, 2 * k);
        ctx.fillStyle = "#4a2e1c";
        ctx.fill();
        outline(ctx, k, 1.2);
      }
      // Shield: rests on the back while marching/icons; snaps forward in front of the torso when braced.
      const brace = m ? m.shieldBrace : 0;
      const drawPadatiShield = (sx: number) => {
        ctx.beginPath();
        ctx.arc(sx * k, -13 * k, 6.5 * k, 0, Math.PI * 2);
        ctx.fillStyle = mix("#ffd98a", "#ffffff", fl);
        ctx.fill();
        outline(ctx, k, 1.6);
        ctx.beginPath();
        ctx.arc(sx * k, -13 * k, 2.2 * k, 0, Math.PI * 2);
        ctx.fillStyle = "#b5651d";
        ctx.fill();
      };
      if (brace <= 0.15) drawPadatiShield(-7);
      ctx.beginPath();
      ctx.roundRect(-7 * k, -20 * k, 14 * k, 14 * k, 5 * k);
      ctx.fillStyle = mix("#e0873e", "#ffffff", fl);
      ctx.fill();
      outline(ctx, k, 1.8);
      ctx.fillStyle = "#ffd98a";
      ctx.fillRect(-7 * k, -10 * k, 14 * k, 2.4 * k);
      if (brace > 0.15) drawPadatiShield(2.5 + brace * 4.5);
      head(ctx, k, 0, -25 * k, 6.8 * k, mix("#f0c07a", "#ffffff", fl), "#c23a2a", "#ffd34d");
      // Sword arm
      ctx.save();
      ctx.translate(5 * k, -15 * k);
      ctx.rotate(swing);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -16 * k);
      ctx.lineWidth = 4 * k;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 2.4 * k;
      ctx.strokeStyle = "#e6eef5";
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-3.5 * k, -2 * k);
      ctx.lineTo(3.5 * k, -2 * k);
      ctx.lineWidth = 2.6 * k;
      ctx.strokeStyle = "#ffd34d";
      ctx.stroke();
      ctx.restore();
      break;
    }
    case "dhanurdhara": {
      const draw = m ? m.draw : p.blow < 0.12 ? 0 : Math.min(1, (p.interval - p.cd) / Math.max(0.2, p.interval * 0.8));
      drawArcher(ctx, k, 0, 0, p.face, m ? draw : p.walking ? 0.2 : draw, mix("#4fb07a", "#ffffff", fl), "#d8ffcf", true, m ? (p.walking ? stride : 0) : p.phase);
      if (m && m.impact > 0.45) {
        ctx.save();
        ctx.scale(p.face, 1);
        ctx.beginPath();
        ctx.arc(9 * k, -15 * k, 3.2 * k * m.impact, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 246, 210, ${0.55 * m.impact})`;
        ctx.fill();
        ctx.restore();
      }
      break;
    }
    case "ashvarohi": {
      ctx.scale(p.face, 1);
      const gal = p.walking ? Math.sin(stride * 1.4) * (m ? 0.55 + 0.45 * Math.abs(m.lean) * 4 : 1) : 0;
      // Legs
      for (const [lx, ph] of [[-10, 0], [-6, 2], [8, 1], [12, 3]] as const) {
        const sw = p.walking ? Math.sin(stride * 1.4 + ph) * 3.5 * k : 0;
        ctx.beginPath();
        ctx.moveTo(lx * k, -10 * k);
        ctx.lineTo(lx * k + sw, 0);
        ctx.lineWidth = 4 * k;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.lineWidth = 2.4 * k;
        ctx.strokeStyle = "#7a4a22";
        ctx.stroke();
      }
      ctx.save();
      ctx.rotate(gal * 0.06);
      ctx.beginPath();
      ctx.ellipse(0, -14 * k, 16 * k, 7.5 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = mix("#9a6332", "#ffffff", fl);
      ctx.fill();
      outline(ctx, k, 1.8);
      // Head and mane
      ctx.beginPath();
      ctx.moveTo(11 * k, -17 * k);
      ctx.quadraticCurveTo(17 * k, -30 * k, 23 * k, -24 * k);
      ctx.lineTo(24 * k, -19 * k);
      ctx.quadraticCurveTo(19 * k, -18 * k, 16 * k, -12 * k);
      ctx.closePath();
      ctx.fillStyle = mix("#9a6332", "#ffffff", fl);
      ctx.fill();
      outline(ctx, k, 1.6);
      ctx.beginPath();
      ctx.moveTo(10 * k, -20 * k);
      ctx.quadraticCurveTo(14 * k, -29 * k, 19 * k, -28 * k);
      ctx.lineWidth = 3 * k;
      ctx.strokeStyle = "#3a2210";
      ctx.stroke();
      // Saddle cloth
      ctx.beginPath();
      ctx.roundRect(-7 * k, -21 * k, 13 * k, 9 * k, 2 * k);
      ctx.fillStyle = "#3f7fd6";
      ctx.fill();
      outline(ctx, k, 1.4);
      // Rider
      ctx.beginPath();
      ctx.roundRect(-5 * k, -34 * k, 11 * k, 13 * k, 4 * k);
      ctx.fillStyle = mix("#3f7fd6", "#ffffff", fl);
      ctx.fill();
      outline(ctx, k, 1.6);
      head(ctx, k, 1 * k, -39 * k, 5.8 * k, "#f0c07a", "#f2eee0", "#3f7fd6");
      ctx.save();
      ctx.translate(5 * k, -29 * k);
      ctx.rotate(m ? 0.45 + m.strike * 0.95 : swing * 0.8 + 0.4);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -18 * k);
      ctx.lineWidth = 3.4 * k;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 2 * k;
      ctx.strokeStyle = "#dfe8f0";
      ctx.stroke();
      ctx.restore();
      ctx.restore();
      break;
    }
    case "gaja": {
      ctx.scale(p.face, 1);
      for (const [lx, ph] of [[-14, 0], [-6, 2], [8, 1], [15, 3]] as const) {
        const st = p.walking ? Math.max(0, Math.sin(stride + ph)) * 3 * k : 0;
        ctx.beginPath();
        ctx.roundRect(lx * k - 4 * k, -14 * k - st, 8.5 * k, 14 * k, 3 * k);
        ctx.fillStyle = mix("#8d8a99", "#ffffff", fl);
        ctx.fill();
        outline(ctx, k, 1.6);
      }
      ctx.beginPath();
      ctx.ellipse(0, -24 * k, 22 * k, 15 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = mix("#9a97a6", "#ffffff", fl);
      ctx.fill();
      outline(ctx, k, 2);
      // Caparison
      ctx.beginPath();
      ctx.moveTo(-14 * k, -34 * k);
      ctx.lineTo(10 * k, -34 * k);
      ctx.lineTo(12 * k, -18 * k);
      ctx.quadraticCurveTo(-1 * k, -14 * k, -16 * k, -18 * k);
      ctx.closePath();
      ctx.fillStyle = "#ff9d2e";
      ctx.fill();
      outline(ctx, k, 1.6);
      ctx.fillStyle = "#ffd34d";
      ctx.fillRect(-15 * k, -21 * k, 27 * k, 2.5 * k);
      // Howdah
      ctx.beginPath();
      ctx.roundRect(-9 * k, -46 * k, 16 * k, 10 * k, 2 * k);
      ctx.fillStyle = "#b8452a";
      ctx.fill();
      outline(ctx, k, 1.6);
      ctx.beginPath();
      ctx.moveTo(-11 * k, -46 * k);
      ctx.quadraticCurveTo(-1 * k, -58 * k, 9 * k, -46 * k);
      ctx.closePath();
      ctx.fillStyle = "#ffd34d";
      ctx.fill();
      outline(ctx, k, 1.4);
      // Head, ear, tusk and trunk (thrusts on each blow)
      const ear = m ? sway * 0.35 : Math.sin(p.phase * 0.7) * 0.15;
      if (m) {
        ctx.save();
        ctx.translate(18 * k, -28 * k);
        ctx.rotate(m.strike * 0.28);
        ctx.translate(-18 * k, 28 * k);
      }
      ctx.beginPath();
      ctx.arc(19 * k, -28 * k, 11 * k, 0, Math.PI * 2);
      ctx.fillStyle = mix("#9a97a6", "#ffffff", fl);
      ctx.fill();
      outline(ctx, k, 1.8);
      ctx.save();
      ctx.translate(15 * k, -29 * k);
      ctx.rotate(ear);
      ctx.beginPath();
      ctx.ellipse(-3 * k, 0, 7 * k, 10 * k, 0.2, 0, Math.PI * 2);
      ctx.fillStyle = mix("#85829a", "#ffffff", fl);
      ctx.fill();
      outline(ctx, k, 1.5);
      ctx.restore();
      const thrust = m ? m.strike : p.blow < 0.3 ? Math.sin((p.blow / 0.3) * Math.PI) : 0;
      ctx.beginPath();
      ctx.moveTo(26 * k, -26 * k);
      ctx.quadraticCurveTo(32 * k + thrust * 8 * k, -14 * k + thrust * 2 * k, 28 * k + thrust * 10 * k, -4 * k - thrust * 8 * k);
      ctx.lineWidth = 7 * k;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 5 * k;
      ctx.strokeStyle = mix("#9a97a6", "#ffffff", fl);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(24 * k, -21 * k);
      ctx.quadraticCurveTo(31 * k + thrust * 5 * k, -19 * k, 33 * k + thrust * 6 * k, -25 * k);
      ctx.lineWidth = 3.4 * k;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 2.2 * k;
      ctx.strokeStyle = "#fffaf0";
      ctx.stroke();
      ctx.fillStyle = "#2a160c";
      ctx.beginPath();
      ctx.arc(22 * k, -31 * k, 1.6 * k, 0, Math.PI * 2);
      ctx.fill();
      if (m) ctx.restore();
      break;
    }
    case "vanara": {
      ctx.scale(p.face, 1);
      // Tail
      ctx.beginPath();
      ctx.moveTo(-5 * k, -8 * k);
      ctx.quadraticCurveTo(-16 * k, -10 * k, -14 * k, -22 * k + (m ? sway * 4 * k : Math.sin(p.phase) * 2 * k));
      ctx.lineWidth = 3.4 * k;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 2 * k;
      ctx.strokeStyle = "#9a5b2e";
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -11 * k, 7 * k, 8 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = mix("#9a5b2e", "#ffffff", fl);
      ctx.fill();
      outline(ctx, k, 1.8);
      ctx.beginPath();
      ctx.arc(0, -22 * k, 6.5 * k, 0, Math.PI * 2);
      ctx.fillStyle = mix("#9a5b2e", "#ffffff", fl);
      ctx.fill();
      outline(ctx, k, 1.8);
      ctx.beginPath();
      ctx.ellipse(2 * k, -21 * k, 4.5 * k, 3.8 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#f2c79a";
      ctx.fill();
      ctx.fillStyle = "#2a160c";
      ctx.beginPath();
      ctx.arc(1 * k, -22.5 * k, 1.1 * k, 0, Math.PI * 2);
      ctx.arc(4 * k, -22.5 * k, 1.1 * k, 0, Math.PI * 2);
      ctx.fill();
      // Rock held overhead; with motion it drops through the leap-slam.
      const slam = m ? Math.max(0, m.strike) : 0;
      const crouch = m ? Math.max(0, -m.strike) : 0;
      ctx.beginPath();
      ctx.moveTo(-8 * k, (-32 + slam * 10 - crouch * 4) * k);
      ctx.lineTo(-4 * k, (-41 + slam * 14 - crouch * 3) * k);
      ctx.lineTo(6 * k, (-42 + slam * 14 - crouch * 3) * k);
      ctx.lineTo(10 * k, (-34 + slam * 12 - crouch * 4) * k);
      ctx.lineTo(4 * k, (-29 + slam * 10 - crouch * 4) * k);
      ctx.closePath();
      ctx.fillStyle = "#8f8d86";
      ctx.fill();
      outline(ctx, k, 1.8);
      ctx.beginPath();
      ctx.moveTo(-5 * k, -16 * k);
      ctx.lineTo(-6 * k, (-31 + slam * 12) * k);
      ctx.moveTo(5 * k, -16 * k);
      ctx.lineTo(7 * k, (-31 + slam * 12) * k);
      ctx.lineWidth = 3 * k;
      ctx.strokeStyle = INK;
      ctx.stroke();
      break;
    }
    case "setu_vanara": {
      ctx.scale(p.face, 1);
      const fur = mix("#b5733a", "#ffffff", fl);
      // Tail
      ctx.beginPath();
      ctx.moveTo(-5 * k, -8 * k);
      ctx.quadraticCurveTo(-15 * k, -7 * k, -14 * k, -17 * k + (m ? sway * 4 * k : Math.sin(p.phase) * 2 * k));
      ctx.lineWidth = 3.4 * k;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 2 * k;
      ctx.strokeStyle = "#b5733a";
      ctx.stroke();
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.roundRect(-2.2 * k + s * 3 * k + (p.walking ? Math.sin(stride) * s * 2.5 * k : 0), -7 * k, 4.4 * k, 8 * k, 2 * k);
        ctx.fillStyle = fur;
        ctx.fill();
        outline(ctx, k, 1.2);
      }
      // Timber beam slung across the back, with a pale sawn end.
      ctx.save();
      ctx.translate(-1 * k, -18 * k);
      ctx.rotate(-0.35 + sway * 0.05);
      ctx.beginPath();
      ctx.roundRect(-17 * k, -3 * k, 34 * k, 6 * k, 1.5 * k);
      ctx.fillStyle = "#8a5a2b";
      ctx.fill();
      outline(ctx, k, 1.6);
      ctx.beginPath();
      ctx.ellipse(16 * k, 0, 1.8 * k, 3 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#e2bd84";
      ctx.fill();
      outline(ctx, k, 1.1);
      ctx.restore();
      // Body with a saffron waistcloth
      ctx.beginPath();
      ctx.ellipse(0, -12.5 * k, 6.6 * k, 8 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = fur;
      ctx.fill();
      outline(ctx, k, 1.8);
      ctx.beginPath();
      ctx.roundRect(-6.8 * k, -10 * k, 13.6 * k, 5 * k, 2 * k);
      ctx.fillStyle = "#e87b28";
      ctx.fill();
      outline(ctx, k, 1.2);
      // Head, face and headband
      ctx.beginPath();
      ctx.arc(0, -24 * k, 6.3 * k, 0, Math.PI * 2);
      ctx.fillStyle = fur;
      ctx.fill();
      outline(ctx, k, 1.8);
      ctx.beginPath();
      ctx.ellipse(2 * k, -22.6 * k, 4.3 * k, 3.6 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#ffe0a0";
      ctx.fill();
      ctx.fillStyle = "#e87b28";
      ctx.fillRect(-6 * k, -28.4 * k, 12 * k, 2.4 * k);
      ctx.fillStyle = "#2a160c";
      ctx.beginPath();
      ctx.arc(1 * k, -23.8 * k, 1 * k, 0, Math.PI * 2);
      ctx.arc(4 * k, -23.8 * k, 1 * k, 0, Math.PI * 2);
      ctx.fill();
      // Mallet arm
      ctx.save();
      ctx.translate(5 * k, -16 * k);
      ctx.rotate(swing);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -14 * k);
      ctx.lineWidth = 3.8 * k;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 2.2 * k;
      ctx.strokeStyle = "#c79a5c";
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(-5.5 * k, -18.5 * k, 11 * k, 6.5 * k, 1.5 * k);
      ctx.fillStyle = "#7a4a22";
      ctx.fill();
      outline(ctx, k, 1.5);
      ctx.restore();
      break;
    }
    case "mahagaja": {
      ctx.scale(p.face, 1);
      for (const [lx, ph] of [[-16, 0], [-7, 2], [9, 1], [17, 3]] as const) {
        const st = p.walking ? Math.max(0, Math.sin(stride + ph)) * 3 * k : 0;
        ctx.beginPath();
        ctx.roundRect(lx * k - 4.4 * k, -15 * k - st, 9.2 * k, 15 * k, 3 * k);
        ctx.fillStyle = mix("#d4dce8", "#ffffff", fl);
        ctx.fill();
        outline(ctx, k, 1.6);
      }
      ctx.beginPath();
      ctx.ellipse(0, -26 * k, 25 * k, 16.5 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = mix("#dce4ee", "#ffffff", fl);
      ctx.fill();
      outline(ctx, k, 2);
      ctx.beginPath();
      ctx.moveTo(-16 * k, -38 * k);
      ctx.lineTo(12 * k, -38 * k);
      ctx.lineTo(14 * k, -20 * k);
      ctx.quadraticCurveTo(-1 * k, -15 * k, -18 * k, -20 * k);
      ctx.closePath();
      ctx.fillStyle = "#ffd452";
      ctx.fill();
      outline(ctx, k, 1.6);
      ctx.fillStyle = "#fff4c0";
      ctx.fillRect(-17 * k, -23 * k, 30 * k, 2.6 * k);
      ctx.beginPath();
      ctx.roundRect(-10 * k, -52 * k, 18 * k, 11 * k, 2 * k);
      ctx.fillStyle = "#e0b43a";
      ctx.fill();
      outline(ctx, k, 1.6);
      ctx.beginPath();
      ctx.moveTo(-12 * k, -52 * k);
      ctx.quadraticCurveTo(-1 * k, -66 * k, 10 * k, -52 * k);
      ctx.closePath();
      ctx.fillStyle = "#ffd452";
      ctx.fill();
      outline(ctx, k, 1.4);
      const ear = m ? sway * 0.35 : Math.sin(p.phase * 0.7) * 0.15;
      if (m) {
        ctx.save();
        ctx.translate(20 * k, -31 * k);
        ctx.rotate(m.strike * 0.3);
        ctx.translate(-20 * k, 31 * k);
      }
      ctx.beginPath();
      ctx.arc(21 * k, -31 * k, 12 * k, 0, Math.PI * 2);
      ctx.fillStyle = mix("#d4dce8", "#ffffff", fl);
      ctx.fill();
      outline(ctx, k, 1.8);
      ctx.save();
      ctx.translate(16 * k, -32 * k);
      ctx.rotate(ear);
      ctx.beginPath();
      ctx.ellipse(-3 * k, 0, 8 * k, 11 * k, 0.2, 0, Math.PI * 2);
      ctx.fillStyle = mix("#c5ceda", "#ffffff", fl);
      ctx.fill();
      outline(ctx, k, 1.5);
      ctx.restore();
      const thrust = m ? m.strike : p.blow < 0.3 ? Math.sin((p.blow / 0.3) * Math.PI) : 0;
      ctx.beginPath();
      ctx.moveTo(28 * k, -28 * k);
      ctx.quadraticCurveTo(35 * k + thrust * 8 * k, -15 * k + thrust * 2 * k, 30 * k + thrust * 10 * k, -4 * k - thrust * 8 * k);
      ctx.lineWidth = 7.4 * k;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 5.2 * k;
      ctx.strokeStyle = mix("#d4dce8", "#ffffff", fl);
      ctx.stroke();
      for (const [tx, ty] of [[26, -24], [28, -20], [25, -18], [29, -16]] as const) {
        ctx.beginPath();
        ctx.moveTo(tx * k, ty * k);
        ctx.quadraticCurveTo((tx + 8) * k + thrust * 5 * k, (ty + 2) * k, (tx + 10) * k + thrust * 6 * k, (ty - 4) * k);
        ctx.lineWidth = 2.6 * k;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.lineWidth = 1.6 * k;
        ctx.strokeStyle = "#fffaf0";
        ctx.stroke();
      }
      ctx.fillStyle = "#2a160c";
      ctx.beginPath();
      ctx.arc(24 * k, -34 * k, 1.7 * k, 0, Math.PI * 2);
      ctx.fill();
      if (m) ctx.restore();
      break;
    }
    case "mantrika": {
      ctx.scale(p.face, 1);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.roundRect(-3 * k + s * 3 * k + (p.walking ? Math.sin(stride) * s * 2.2 * k : 0), -7 * k, 4.4 * k, 8 * k, 2 * k);
        ctx.fillStyle = "#3a2458";
        ctx.fill();
        outline(ctx, k, 1.2);
      }
      ctx.beginPath();
      ctx.moveTo(-8 * k, -20 * k);
      ctx.lineTo(8 * k, -20 * k);
      ctx.lineTo(10 * k, -6 * k);
      ctx.lineTo(-10 * k, -6 * k);
      ctx.closePath();
      ctx.fillStyle = mix("#7a3db8", "#ffffff", fl);
      ctx.fill();
      outline(ctx, k, 1.7);
      ctx.fillStyle = "#ffd452";
      ctx.fillRect(-8 * k, -12 * k, 16 * k, 2.2 * k);
      ctx.beginPath();
      ctx.roundRect(-7 * k, -22 * k, 14 * k, 12 * k, 4 * k);
      ctx.fillStyle = mix("#8b4dcc", "#ffffff", fl);
      ctx.fill();
      outline(ctx, k, 1.6);
      head(ctx, k, 0, -27 * k, 6.4 * k, mix("#f0c07a", "#ffffff", fl), "#7a3db8", "#e5a8ff");
      const glow = m ? 0.45 + m.draw * 0.55 + m.impact * 0.35 : 0.65 + Math.sin(p.phase * 2) * 0.25;
      ctx.save();
      ctx.translate(8 * k, -16 * k);
      ctx.rotate(m ? -0.3 * m.draw + m.strike * 0.55 : swing * 0.35);
      ctx.beginPath();
      ctx.moveTo(0, 8 * k);
      ctx.lineTo(0, -22 * k);
      ctx.lineWidth = 3.2 * k;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 1.8 * k;
      ctx.strokeStyle = "#6b3e1f";
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -24 * k, 4.4 * k, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(229, 168, 255, ${glow})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -24 * k, 2.2 * k, 0, Math.PI * 2);
      ctx.fillStyle = "#fff4ff";
      ctx.fill();
      ctx.restore();
      break;
    }
    case "narayani": {
      ctx.scale(p.face, 1);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.roundRect(-3 * k + s * 3 * k + (p.walking ? Math.sin(stride) * s * 2.5 * k : 0), -7 * k, 4.5 * k, 8 * k, 2 * k);
        ctx.fillStyle = "#1a3358";
        ctx.fill();
        outline(ctx, k, 1.2);
      }
      if (m) {
        ctx.beginPath();
        ctx.moveTo(-2 * k, -28 * k);
        ctx.lineTo(-2 * k, -46 * k);
        ctx.lineWidth = 1.8 * k;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-2 * k, -46 * k);
        ctx.lineTo((-14 + sway * 6) * k, -42 * k);
        ctx.lineTo((-12 + sway * 5) * k, -36 * k);
        ctx.lineTo(-2 * k, -38 * k);
        ctx.closePath();
        ctx.fillStyle = "#ffd84d";
        ctx.fill();
        outline(ctx, k, 1.2);
      }
      const nBrace = m ? m.shieldBrace : 0;
      const drawNarayaniShield = (dx: number) => {
        ctx.beginPath();
        ctx.moveTo((-8 + dx) * k, -18 * k);
        ctx.lineTo((-14 + dx) * k, -12 * k);
        ctx.lineTo((-8 + dx) * k, -4 * k);
        ctx.lineTo((-2 + dx) * k, -12 * k);
        ctx.closePath();
        ctx.fillStyle = mix("#ffd84d", "#ffffff", fl);
        ctx.fill();
        outline(ctx, k, 1.5);
        ctx.beginPath();
        ctx.moveTo((-8 + dx) * k, -16 * k);
        ctx.lineTo((-12 + dx) * k, -12 * k);
        ctx.lineTo((-8 + dx) * k, -7 * k);
        ctx.lineTo((-4 + dx) * k, -12 * k);
        ctx.closePath();
        ctx.fillStyle = "#1f5aa6";
        ctx.fill();
      };
      if (nBrace <= 0.15) drawNarayaniShield(0);
      ctx.beginPath();
      ctx.roundRect(-7 * k, -21 * k, 14 * k, 15 * k, 4 * k);
      ctx.fillStyle = mix("#1f5aa6", "#ffffff", fl);
      ctx.fill();
      outline(ctx, k, 1.8);
      ctx.fillStyle = "#ffd84d";
      ctx.fillRect(-7 * k, -11 * k, 14 * k, 2.4 * k);
      if (nBrace > 0.15) drawNarayaniShield(10.5 + nBrace * 4.5);
      head(ctx, k, 0, -26 * k, 6.6 * k, mix("#f0c07a", "#ffffff", fl), "#1f5aa6", "#ffd84d");
      ctx.save();
      ctx.translate(6 * k, -16 * k);
      ctx.rotate(m ? 0.35 + m.strike * 0.85 : swing * 0.55);
      const spearPush = m ? m.strike * 6 * k : 0;
      ctx.beginPath();
      ctx.moveTo(0, 10 * k - spearPush);
      ctx.lineTo(0, -22 * k - spearPush);
      ctx.lineWidth = 3.4 * k;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.lineWidth = 1.8 * k;
      ctx.strokeStyle = "#dfe8f0";
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -26 * k - spearPush);
      ctx.lineTo(-3 * k, -20 * k - spearPush);
      ctx.lineTo(3 * k, -20 * k - spearPush);
      ctx.closePath();
      ctx.fillStyle = "#e6eef5";
      ctx.fill();
      ctx.restore();
      break;
    }
    case "garuda": {
      ctx.scale(p.face, 1);
      const flap = m ? m.wing * 0.55 : Math.sin(p.phase) * (p.walking ? 0.55 : 0.22);
      const bank = m ? 0 : p.walking ? Math.sin(p.phase * 0.5) * 0.12 : 0;
      ctx.rotate(bank);
      // Wings flap around the body.
      for (const side of [-1, 1] as const) {
        ctx.save();
        ctx.translate(side * 4 * k, -16 * k);
        ctx.rotate(side * (0.35 + flap));
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(side * 16 * k, -10 * k, side * 26 * k, 2 * k);
        ctx.quadraticCurveTo(side * 14 * k, 4 * k, 0, 3 * k);
        ctx.closePath();
        ctx.fillStyle = mix("#d99b26", "#ffffff", fl);
        ctx.fill();
        outline(ctx, k, 1.5);
        ctx.restore();
      }
      ctx.beginPath();
      ctx.ellipse(0, -14 * k, 9 * k, 7 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = mix("#d99b26", "#ffffff", fl);
      ctx.fill();
      outline(ctx, k, 1.7);
      ctx.beginPath();
      ctx.ellipse(1 * k, -13 * k, 5.5 * k, 4.2 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = mix("#fff0a8", "#ffffff", fl);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(7 * k, -18 * k, 5.2 * k, 0, Math.PI * 2);
      ctx.fillStyle = mix("#e0a830", "#ffffff", fl);
      ctx.fill();
      outline(ctx, k, 1.5);
      ctx.beginPath();
      ctx.moveTo(11 * k, -18 * k);
      ctx.lineTo(17 * k, -16.5 * k);
      ctx.lineTo(11 * k, -15 * k);
      ctx.closePath();
      ctx.fillStyle = "#f2c14e";
      ctx.fill();
      outline(ctx, k, 1.1);
      ctx.fillStyle = "#2a160c";
      ctx.beginPath();
      ctx.arc(8.2 * k, -19 * k, 1.1 * k, 0, Math.PI * 2);
      ctx.fill();
      if (m) {
        const talon = Math.max(0, m.strike);
        ctx.beginPath();
        ctx.moveTo(2 * k, -8 * k);
        ctx.lineTo((6 + talon * 8) * k, (-4 + talon * 6) * k);
        ctx.moveTo(-1 * k, -8 * k);
        ctx.lineTo((3 + talon * 8) * k, (-3 + talon * 6) * k);
        ctx.lineWidth = 2.2 * k;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.lineWidth = 1.2 * k;
        ctx.strokeStyle = "#f2c14e";
        ctx.stroke();
      }
      break;
    }
  }
  ctx.restore();
}

function corpseTroopId(g: CorpseGhost): TroopId {
  if (g.troopId) return g.troopId;
  if (g.style === "bow") return "dhanurdhara";
  if (g.style === "giant" && g.kind !== "commander") return "gaja";
  return "padati";
}

/** Fallen body: topples, flyers drop first, then sinks and fades. */
export function drawCorpse(ctx: CanvasRenderingContext2D, cam: IsoCam, g: CorpseGhost, zLift = 0): void {
  const fall = corpsePose(g);
  const id = corpseTroopId(g);
  const scale = g.kind === "commander" ? (g.style === "giant" ? 1.55 : 1.28) : 1;
  const flyingLift = g.flying ? zLift + AIR_LIFT * (1 - fall.drop) : zLift;
  const x = g.x - g.facing * fall.slide;
  const ground = iso(cam, x, g.y, zLift);
  const at = iso(cam, x, g.y, flyingLift);
  const fadePose = Math.min(1, g.age / 0.1);
  const pose: UnitMotionPose = {
    ...g.pose,
    bob: g.pose.bob * (1 - fadePose),
    lean: g.pose.lean * (1 - fadePose),
    roll: g.pose.roll * (1 - fadePose),
    offsetX: g.pose.offsetX * (1 - fadePose),
    squashX: 1 + (g.pose.squashX - 1) * (1 - fadePose),
    squashY: 1 + (g.pose.squashY - 1) * (1 - fadePose),
    swing: g.pose.swing * (1 - fadePose),
    strike: g.pose.strike * (1 - fadePose),
    draw: g.pose.draw * (1 - fadePose),
    shieldBrace: g.pose.shieldBrace * (1 - fadePose),
    struck: false,
  };
  ctx.save();
  ctx.globalAlpha = fall.alpha;
  ctx.fillStyle = `rgba(25, 18, 8, ${0.22 * fall.alpha})`;
  ctx.beginPath();
  ctx.ellipse(ground.sx, ground.sy, 12 * cam.k * scale, 4.5 * cam.k * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.translate(at.sx, at.sy + fall.sink * 10 * cam.k);
  ctx.rotate(-g.facing * fall.topple);
  drawTroopAt(ctx, cam.k * scale, 0, 0, id, {
    phase: 0, walking: false, blow: 9, interval: 1, cd: 1, face: g.facing, flash: 0, spawn: 1, boosted: false,
    flying: true, motion: pose,
  });
  ctx.restore();
}

/** Ground conduits, capture rings, and peetha glow for the 2D raid view. */
export function drawAstraField(
  ctx: CanvasRenderingContext2D,
  cam: IsoCam,
  buildings: Building[],
  time: number,
  triggerActive: boolean,
): void {
  const k = cam.k;
  const triggers = buildings.filter((b) => b.kind === "trigger_peetha" && !b.destroyed);
  const turrets = buildings.filter((b) => b.kind === "astra_turret" && !b.destroyed);
  for (const turret of turrets) {
    let nearest: Building | null = null;
    let best = Infinity;
    const tx = turret.x + turret.size / 2;
    const ty = turret.y + turret.size / 2;
    for (const tr of triggers) {
      const d = Math.hypot(tr.x + tr.size / 2 - tx, tr.y + tr.size / 2 - ty);
      if (d < best) {
        best = d;
        nearest = tr;
      }
    }
    if (!nearest) continue;
    const a = iso(cam, nearest.x + nearest.size / 2, nearest.y + nearest.size / 2);
    const b = iso(cam, tx, ty);
    const live = triggerActive && !nearest.captured;
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.strokeStyle = live ? "rgba(255, 70, 28, 0.38)" : "rgba(120, 150, 170, 0.22)";
    ctx.lineWidth = (live ? 9.5 : 5.5) * k;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.strokeStyle = live ? "rgba(255, 92, 48, 0.95)" : "rgba(120, 150, 170, 0.55)";
    ctx.lineWidth = (live ? 3.8 : 2.2) * k;
    ctx.setLineDash(live ? [8 * k, 5 * k] : [4 * k, 6 * k]);
    ctx.lineDashOffset = -time * (live ? 36 : 12);
    ctx.stroke();
    ctx.setLineDash([]);
    if (live) {
      ctx.beginPath();
      ctx.moveTo(a.sx, a.sy);
      ctx.lineTo(b.sx, b.sy);
      ctx.strokeStyle = "rgba(255, 220, 110, 0.88)";
      ctx.lineWidth = 1.6 * k;
      ctx.stroke();
    }
  }
  for (const tr of triggers) {
    const p = iso(cam, tr.x + tr.size / 2, tr.y + tr.size / 2);
    const rx = TRIGGER_CAPTURE_RADIUS * cam.tw * 0.707;
    const ry = TRIGGER_CAPTURE_RADIUS * cam.th * 0.707;
    ctx.beginPath();
    ctx.ellipse(p.sx, p.sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = tr.captured ? "rgba(120, 180, 210, 0.55)" : "rgba(255, 170, 70, 0.55)";
    ctx.lineWidth = 2 * k;
    ctx.stroke();
    const raw = tr.captureProgress ?? (tr.captured ? 1 : 0);
    const prog = Math.max(0, Math.min(1, raw > 1 ? raw / 100 : raw));
    if (prog > 0) {
      ctx.beginPath();
      ctx.ellipse(p.sx, p.sy, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
      ctx.strokeStyle = tr.captured ? "#7ec8e8" : "#ffe066";
      ctx.lineWidth = 3.4 * k;
      ctx.stroke();
    }
  }
}

// --- Spell emblems ------------------------------------------------------------------------------

export function drawSpellEmblem(ctx: CanvasRenderingContext2D, k: number, x: number, y: number, id: SpellId, color: string): void {
  const r = 17 * k;
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  g.addColorStop(0, shade(color, 0.55));
  g.addColorStop(0.7, color);
  g.addColorStop(1, shade(color, -0.4));
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  outline(ctx, k, 2);
  ctx.fillStyle = "#fffaf0";
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4 * k;
  ctx.beginPath();
  if (id === "agneya") {
    ctx.moveTo(x, y - 10 * k);
    ctx.quadraticCurveTo(x + 9 * k, y + 1 * k, x + 4 * k, y + 8 * k);
    ctx.quadraticCurveTo(x, y + 11 * k, x - 4 * k, y + 8 * k);
    ctx.quadraticCurveTo(x - 9 * k, y + 1 * k, x, y - 10 * k);
  } else if (id === "indra") {
    ctx.moveTo(x + 3 * k, y - 11 * k);
    ctx.lineTo(x - 6 * k, y + 1 * k);
    ctx.lineTo(x, y + 1 * k);
    ctx.lineTo(x - 3 * k, y + 11 * k);
    ctx.lineTo(x + 7 * k, y - 2 * k);
    ctx.lineTo(x + 1 * k, y - 2 * k);
    ctx.closePath();
  } else if (id === "vayavya") {
    ctx.arc(x, y, 8 * k, 0.3, Math.PI * 1.7);
    ctx.lineTo(x + 2 * k, y - 3 * k);
    ctx.arc(x, y, 3.5 * k, Math.PI * 1.7, 0.3, true);
    ctx.closePath();
  } else if (id === "parvata") {
    ctx.moveTo(x, y - 10 * k);
    ctx.lineTo(x + 10 * k, y + 8 * k);
    ctx.lineTo(x - 10 * k, y + 8 * k);
    ctx.closePath();
  } else if (id === "sammohana") {
    ctx.arc(x + 2 * k, y, 8.5 * k, 0.5, Math.PI * 1.85);
    ctx.arc(x + 6 * k, y - 2 * k, 6.5 * k, Math.PI * 1.7, 0.65, true);
    ctx.closePath();
  } else if (id === "kavacha") {
    ctx.moveTo(x, y - 10 * k);
    ctx.lineTo(x + 9 * k, y - 5 * k);
    ctx.lineTo(x + 7 * k, y + 5 * k);
    ctx.lineTo(x, y + 10 * k);
    ctx.lineTo(x - 7 * k, y + 5 * k);
    ctx.lineTo(x - 9 * k, y - 5 * k);
    ctx.closePath();
  } else if (id === "pratibimba") {
    // Twin crystals either side of a mirror line: the reflection in glassy cyan, the original in white.
    const crystal = (side: 1 | -1) => {
      ctx.beginPath();
      ctx.moveTo(x + side * 6 * k, y - 10 * k);
      ctx.lineTo(x + side * 10.5 * k, y);
      ctx.lineTo(x + side * 6 * k, y + 10 * k);
      ctx.lineTo(x + side * 1.5 * k, y);
      ctx.closePath();
    };
    crystal(1);
    ctx.fillStyle = "#a8f6ff";
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y - 12 * k);
    ctx.lineTo(x, y + 12 * k);
    ctx.stroke();
    ctx.fillStyle = "#fffaf0";
    crystal(-1);
  } else {
    ctx.moveTo(x, y - 11 * k);
    ctx.quadraticCurveTo(x + 8 * k, y + 1 * k, x + 7 * k, y + 4 * k);
    ctx.arc(x, y + 4 * k, 7 * k, 0, Math.PI);
    ctx.quadraticCurveTo(x - 8 * k, y + 1 * k, x, y - 11 * k);
  }
  ctx.fill();
  ctx.stroke();
}
