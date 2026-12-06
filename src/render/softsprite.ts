import type { Archer } from "../engine/types";
import { SpringMesh } from "../entities/springmesh";
import { settings } from "../engine/settings";
import { getSheet } from "./assets";

/**
 * Physics-driven drawing of the painted warriors.
 *
 * The warrior sheet is cut into a grid; each frame the grid points are displaced by a
 * SpringMesh and the painted pixels are drawn as textured triangles, so the art itself bends:
 * hems and plumes sway in the wind, a hit ripples up the body, loosing a shaft kicks the
 * shoulders back. When a warrior falls, the sprite breaks into shards that ride the existing
 * ragdoll points.
 */

const COLS = 6;
const ROWS = 9;
/** The warped mesh is re-drawn this often (Hz) into a cached bitmap; physics still steps every frame. */
const MESH_HZ = 24;
/** Cache resolution in pixels per sprite pixel. */
const CACHE_SCALE = 2.5;
/** Room around the sprite for displaced nodes (the mesh clamps offsets to 16px). */
const CACHE_PAD = 18;
/** Fraction of a sheet cell that holds the warrior (the right part is the painted bow, drawn separately). */
const U_SPAN = 0.67;
const V_SPAN = 0.96;
const SHEET_COLS = 4;

interface BodyState {
  mesh: SpringMesh;
  lastT: number;
  prevRecoil: number;
  prevVib: number;
  /** Offscreen bitmap of the last-drawn mesh, blitted between re-draws. */
  cache: HTMLCanvasElement | null;
  cacheT: number;
  cacheColumn: number;
}

const bodies = new WeakMap<Archer, BodyState>();
let clothWind = 0;

/** Sets the world wind (the same value that pushes arrows) so cloth streams with it. */
export function getClothWind(): number {
  return clothWind;
}

export function setClothWind(wind: number): void {
  clothWind = wind;
}

function stateFor(a: Archer): BodyState {
  let s = bodies.get(a);
  if (!s) {
    s = { mesh: new SpringMesh(COLS, ROWS), lastT: -1, prevRecoil: 0, prevVib: 0, cache: null, cacheT: -Infinity, cacheColumn: -1 };
    bodies.set(a, s);
  }
  return s;
}

/** Feeds the archer's game events into the mesh, then advances its physics. */
function simulate(a: Archer, time: number): BodyState {
  const s = stateFor(a);
  const dt = s.lastT < 0 ? 0 : Math.max(0, Math.min(0.05, time - s.lastT));
  s.lastT = time;

  // A sudden jump in recoil is a hit or a blast; `facing` converts world x into the sprite's own frame.
  const dRecoil = a.recoil - s.prevRecoil;
  s.prevRecoil = a.recoil;
  if (Math.abs(dRecoil) > 1.8) s.mesh.kick(dRecoil * a.facing * 16, -Math.abs(dRecoil) * 3);
  // Loosing a shaft sets stringVib to 1: the body kicks back against the draw.
  if (a.stringVib > s.prevVib + 0.5) s.mesh.kick(-70, 10);
  s.prevVib = a.stringVib;

  const calm = settings().reducedMotion ? 0.3 : 1;
  s.mesh.step(dt, clothWind * a.facing, time + a.x * 0.01, calm);
  return s;
}

/**
 * Draws triangle (s0,s1,s2) of `img` onto (d0,d1,d2) using an affine transform.
 * The clip is grown slightly so neighbouring triangles overlap and leave no hairline seams.
 */
function drawTriangle(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  s: number[],
  d: number[],
): void {
  const [s0x, s0y, s1x, s1y, s2x, s2y] = s;
  const [d0x, d0y, d1x, d1y, d2x, d2y] = d;
  const det = (s1x - s0x) * (s2y - s0y) - (s2x - s0x) * (s1y - s0y);
  if (Math.abs(det) < 1e-6) return;
  const a = ((d1x - d0x) * (s2y - s0y) - (d2x - d0x) * (s1y - s0y)) / det;
  const b = ((d1y - d0y) * (s2y - s0y) - (d2y - d0y) * (s1y - s0y)) / det;
  const c = ((d2x - d0x) * (s1x - s0x) - (d1x - d0x) * (s2x - s0x)) / det;
  const dd = ((d2y - d0y) * (s1x - s0x) - (d1y - d0y) * (s2x - s0x)) / det;
  const e = d0x - a * s0x - c * s0y;
  const f = d0y - b * s0x - dd * s0y;

  const cx = (d0x + d1x + d2x) / 3;
  const cy = (d0y + d1y + d2y) / 3;
  const grow = (x: number, y: number): [number, number] => {
    const dx = x - cx;
    const dy = y - cy;
    const len = Math.hypot(dx, dy) || 1;
    return [x + (dx / len) * 0.7, y + (dy / len) * 0.7];
  };
  const [g0x, g0y] = grow(d0x, d0y);
  const [g1x, g1y] = grow(d1x, d1y);
  const [g2x, g2y] = grow(d2x, d2y);

  const minX = Math.floor(Math.min(s0x, s1x, s2x)) - 1;
  const minY = Math.floor(Math.min(s0y, s1y, s2y)) - 1;
  const maxX = Math.ceil(Math.max(s0x, s1x, s2x)) + 1;
  const maxY = Math.ceil(Math.max(s0y, s1y, s2y)) + 1;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(g0x, g0y);
  ctx.lineTo(g1x, g1y);
  ctx.lineTo(g2x, g2y);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, dd, e, f);
  ctx.drawImage(img, minX, minY, maxX - minX, maxY - minY, minX, minY, maxX - minX, maxY - minY);
  ctx.restore();
}

/**
 * Draws the warrior as a deformed mesh. The context must already be translated to the archer,
 * flipped for facing and rotated for aim. `width`/`height` are the sprite's full cell size in pixels.
 * Returns false if the sheet has not loaded, so the caller can fall back.
 */
export function drawSoftSprite(
  ctx: CanvasRenderingContext2D,
  a: Archer,
  column: number,
  width: number,
  height: number,
  time: number,
): boolean {
  const img = getSheet("warriors");
  if (!img) return false;
  const state = simulate(a, time);

  // Region of sprite space the mesh can cover, including room for displaced nodes.
  const left = -width / 2;
  const top = -height * 0.82;
  const regionW = U_SPAN * width + CACHE_PAD * 2;
  const regionH = V_SPAN * height + CACHE_PAD * 2;
  const originX = left - CACHE_PAD;
  const originY = top - CACHE_PAD;

  const stale = !state.cache || state.cacheColumn !== column || time - state.cacheT >= 1 / MESH_HZ || time < state.cacheT;
  if (stale) {
    if (!state.cache) state.cache = document.createElement("canvas");
    const cw = Math.ceil(regionW * CACHE_SCALE);
    const ch = Math.ceil(regionH * CACHE_SCALE);
    if (state.cache.width !== cw || state.cache.height !== ch) {
      state.cache.width = cw;
      state.cache.height = ch;
    }
    const cctx = state.cache.getContext("2d");
    if (!cctx) return false;
    cctx.setTransform(1, 0, 0, 1, 0, 0);
    cctx.clearRect(0, 0, cw, ch);
    cctx.setTransform(CACHE_SCALE, 0, 0, CACHE_SCALE, -originX * CACHE_SCALE, -originY * CACHE_SCALE);
    renderMesh(cctx, img, state.mesh, column, left, top, width, height);
    state.cacheT = time;
    state.cacheColumn = column;
  }
  ctx.drawImage(state.cache as HTMLCanvasElement, originX, originY, regionW, regionH);
  return true;
}

/** Draws the displaced mesh as textured triangles onto `ctx` (already in sprite space). */
function renderMesh(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  mesh: SpringMesh,
  column: number,
  left: number,
  top: number,
  width: number,
  height: number,
): void {
  const cellW = img.naturalWidth / SHEET_COLS;
  const cellH = img.naturalHeight;
  const sx0 = column * cellW;

  // Rest positions in source pixels and sprite space; displaced positions add the mesh offsets.
  const sxs = new Float32Array(COLS * ROWS);
  const sys = new Float32Array(COLS * ROWS);
  const dxs = new Float32Array(COLS * ROWS);
  const dys = new Float32Array(COLS * ROWS);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const i = r * COLS + c;
      const u = (c / (COLS - 1)) * U_SPAN;
      const v = (r / (ROWS - 1)) * V_SPAN;
      sxs[i] = sx0 + u * cellW;
      sys[i] = v * cellH;
      dxs[i] = left + u * width + mesh.ox[i];
      dys[i] = top + v * height + mesh.oy[i];
    }
  }
  for (let r = 0; r < ROWS - 1; r++) {
    for (let c = 0; c < COLS - 1; c++) {
      const i0 = r * COLS + c;
      const i1 = i0 + 1;
      const i2 = i0 + COLS;
      const i3 = i2 + 1;
      drawTriangle(
        ctx,
        img,
        [sxs[i0], sys[i0], sxs[i1], sys[i1], sxs[i2], sys[i2]],
        [dxs[i0], dys[i0], dxs[i1], dys[i1], dxs[i2], dys[i2]],
      );
      drawTriangle(
        ctx,
        img,
        [sxs[i1], sys[i1], sxs[i3], sys[i3], sxs[i2], sys[i2]],
        [dxs[i1], dys[i1], dxs[i3], dys[i3], dxs[i2], dys[i2]],
      );
    }
  }
}

/* ------------------------------------------------------------------------------------------ */
/* Shattering: the fallen warrior breaks into painted shards that follow the ragdoll points.   */
/* ------------------------------------------------------------------------------------------ */

const SHARD_COLS = 4;
const SHARD_ROWS = 6;

interface Shard {
  /** Index of the ragdoll point this shard travels with. */
  part: number;
  /** Shard centre relative to its ragdoll point at the moment of death. */
  offX: number;
  offY: number;
  /** Source rectangle in the sheet. */
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  /** Size on screen. */
  w: number;
  h: number;
}

interface ShatterState {
  shards: Shard[];
  /** Ragdoll points' start positions, used to detect each cluster's rotation. */
  born: number;
  /** Spin per ragdoll point, radians reached after settling. */
  spin: number[];
}

const shattered = new WeakMap<Archer, ShatterState>();

function buildShatter(a: Archer, column: number, width: number, height: number, time: number): ShatterState | null {
  const img = getSheet("warriors");
  const parts = a.ragdoll;
  if (!img || !parts || parts.length === 0) return null;
  const cellW = img.naturalWidth / SHEET_COLS;
  const cellH = img.naturalHeight;
  const sx0 = column * cellW;
  const left = -width / 2;
  const top = -height * 0.82;
  const shards: Shard[] = [];
  for (let j = 0; j < SHARD_ROWS; j++) {
    for (let i = 0; i < SHARD_COLS; i++) {
      const u0 = (i / SHARD_COLS) * U_SPAN;
      const u1 = ((i + 1) / SHARD_COLS) * U_SPAN;
      const v0 = (j / SHARD_ROWS) * V_SPAN;
      const v1 = ((j + 1) / SHARD_ROWS) * V_SPAN;
      // World position of the shard centre (the sprite is mirrored by facing).
      const wx = a.x + a.facing * (left + ((u0 + u1) / 2) * width);
      const wy = a.y + top + ((v0 + v1) / 2) * height;
      let best = 0;
      let bestD = Infinity;
      parts.forEach((p, k) => {
        const d = Math.hypot(p.x - wx, p.y - wy);
        if (d < bestD) {
          bestD = d;
          best = k;
        }
      });
      shards.push({
        part: best,
        offX: wx - parts[best].x,
        offY: wy - parts[best].y,
        sx: sx0 + u0 * cellW,
        sy: v0 * cellH,
        sw: (u1 - u0) * cellW,
        sh: (v1 - v0) * cellH,
        w: (u1 - u0) * width,
        h: (v1 - v0) * height,
      });
    }
  }
  const spin = parts.map(() => (Math.random() - 0.5) * 6);
  return { shards, born: time, spin };
}

/** Forgets the shards, so a warrior who respawns is whole again and can shatter anew. */
export function clearShatter(a: Archer): void {
  shattered.delete(a);
}

/** Draws a fallen warrior as shards. Returns false if it cannot (sheet not loaded, no ragdoll). */
export function drawShatter(
  ctx: CanvasRenderingContext2D,
  a: Archer,
  column: number,
  width: number,
  height: number,
  time: number,
): boolean {
  const img = getSheet("warriors");
  const parts = a.ragdoll;
  if (!img || !parts) return false;
  let st = shattered.get(a);
  if (!st) {
    st = buildShatter(a, column, width, height, time) ?? undefined;
    if (!st) return false;
    shattered.set(a, st);
  }
  const age = time - st.born;
  for (const sh of st.shards) {
    const p = parts[sh.part];
    // Each cluster tumbles to a resting angle: fast at first, then settling.
    const angle = (st.spin[sh.part] * (1 - Math.exp(-3.5 * age))) / 3.5;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const x = p.x + sh.offX * cos - sh.offY * sin;
    const y = p.y + sh.offX * sin + sh.offY * cos;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(a.facing, 1);
    ctx.drawImage(img, sh.sx, sh.sy, sh.sw, sh.sh, -sh.w / 2, -sh.h / 2, sh.w, sh.h);
    ctx.restore();
  }
  return true;
}
