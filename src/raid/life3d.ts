/**
 * Life around the 3D fort: drifting dust, fires, embers, smoke over ruins, flags, moat ripples, stones and
 * grass, and the hills beyond the meadow.
 *
 * Everything is allocated once at the high tier's size and reused for every fort. The low tier draws fewer
 * instances of the same buffers, so stepping down is only a matter of lowering counts.
 */
import * as THREE from "three";
import type { Building, RaidBattle } from "./engine";
import { LANKA_MOOD, NORMAL_MOOD, sunDirection } from "./light3d";
import { GRID, TERRAIN_BRIDGE, TERRAIN_FLAT, TERRAIN_MOAT } from "./model";
import { QUALITY_TIERS, type LifeBudget, type RaidQuality } from "./quality3d";
import { hash01 } from "./surfaces3d";
import type { RaidTone } from "./tone3d";
import { settings } from "../engine/settings";

const CAP: LifeBudget = QUALITY_TIERS.high.life;
const smooth = THREE.MathUtils.smoothstep;

/** The wind blows toward the right of the overview, so flags show their face to the camera. */
const WIND_YAW = Math.PI / 4;
const WIND_X = Math.cos(WIND_YAW);
const WIND_Z = -Math.sin(WIND_YAW);

/** How long a building takes to fall, in seconds. */
const COLLAPSE = 0.45;

/** Vertical scale of a building's body: it flinches when hit and is crushed flat as it falls. */
export function bodySquash(bd: Building): number {
  const falling = bd.destroyed ? Math.max(0, bd.collapseT ?? 0) : 0;
  if (falling > 0) {
    const f = falling / COLLAPSE;
    return Math.max(0.12, f * f);
  }
  return bd.hitFlash > 0 ? 1 - Math.sin(bd.hitFlash * Math.PI) * 0.08 : 1;
}

// --- Hills -------------------------------------------------------------------------------------------

/**
 * The hills rise out of the meadow, past the trees and the props. The landscape overview looks steeply down: its
 * upper corners see the ground out to about 45 from the centre, but anything 4 tall from about 35, so it is the
 * inner slopes that show there, not the peaks.
 */
export const HILLS_INNER = 30;
export const HILLS_OUTER = 64;
export const HILLS_MAX_HEIGHT = 11;
/** Between the ground haze (-2) and the standing haze (-1) of RaidSky: over the one, veiled by the other. */
export const HILLS_ORDER = -1.5;

/** Each row's share of the foothills and of the main ridge. The dip between them sets the two apart. */
const HILL_ROWS = [
  { r: HILLS_INNER, foot: 0, main: 0 }, { r: 32.4, foot: 1, main: 0 }, { r: 34.8, foot: 0.3, main: 0.2 },
  { r: 38, foot: 0, main: 0.65 }, { r: 42, foot: 0, main: 1 }, { r: 47, foot: 0, main: 0.8 },
  { r: 55, foot: 0, main: 0.45 }, { r: HILLS_OUTER, foot: 0, main: 0 },
];
const HILL_SEGMENTS = 96;
/** Height by which a slope has risen clear of the dust at its foot. */
const HILL_CLEAR = 2.2;

/** A row of `count` uneven teeth round the ring, each 0 to 1. */
function teeth(angle: number, count: number, shift: number, salt: number): number {
  const at = (angle / (Math.PI * 2)) * count + shift;
  const tooth = Math.floor(at);
  const peak = 1 - Math.abs(2 * (at - tooth) - 1);
  return Math.pow(peak, 1.4) * (0.45 + 0.55 * hash01(tooth % count, 3, salt));
}

/**
 * Height of the main ridge at an angle: rolling hills, or Lanka's basalt teeth. Both are turned so that high
 * ground stands where the upper corners of the overview look.
 */
function ridge(angle: number, row: number, lanka: boolean): number {
  if (lanka) return 2.6 + (HILLS_MAX_HEIGHT - 2.6) * teeth(angle, 11, 0.22 + 0.13 * row, 71);
  const n = 0.5 + 0.25 * Math.sin(3 * angle + 5.5) + 0.15 * Math.sin(7 * angle + row * 0.6) + 0.1 * Math.sin(13 * angle + row * 1.1);
  return 3.5 + 6 * n;
}

/** Height of the foothills in front of it. */
function foothill(angle: number, lanka: boolean): number {
  if (lanka) return 0.7 + 2.8 * teeth(angle, 23, 0, 37);
  return 1.7 + 0.7 * Math.sin(9 * angle + 0.4) + 0.4 * Math.sin(17 * angle + 2);
}

/**
 * A ring of low-poly hills around the origin, as one mesh. Light and haze are baked in, and both feet are the
 * horizon colour. The inner foot is also clear, so the hills fade in over whatever ground they stand on; the
 * outer one meets the sky.
 */
export function buildHills(lanka: boolean): THREE.BufferGeometry {
  const mood = lanka ? LANKA_MOOD : NORMAL_MOOD;
  const rows = HILL_ROWS.length;
  const points: THREE.Vector3[] = [];
  for (let s = 0; s < HILL_SEGMENTS; s++) {
    for (let k = 0; k < rows; k++) {
      const row = HILL_ROWS[k];
      const angle = (s / HILL_SEGMENTS) * Math.PI * 2;
      const edge = k === 0 || k === rows - 1;
      const r = row.r + (edge ? 0 : (hash01(s, k, 29) - 0.5) * 1.8);
      const rough = 0.88 + 0.24 * hash01(s, k, 31);
      const y = (row.foot * foothill(angle, lanka) + row.main * ridge(angle, k, lanka)) * rough;
      points.push(new THREE.Vector3(Math.cos(angle) * r, Math.min(HILLS_MAX_HEIGHT, y), Math.sin(angle) * r));
    }
  }
  const verts = HILL_SEGMENTS * (rows - 1) * 6;
  const pos = new Float32Array(verts * 3);
  const col = new Float32Array(verts * 4);
  const horizon = new THREE.Color(mood.horizon);
  const rock = new THREE.Color(lanka ? 0x2c2027 : 0x765438);
  const sunlit = new THREE.Color(lanka ? 0xbe5c38 : 0xe8a350);
  const sun = sunDirection(mood.skySunElevation);
  const face = new THREE.Color();
  const c = new THREE.Color();
  const u = new THREE.Vector3();
  const v = new THREE.Vector3();
  let o = 0;
  const triangle = (p: THREE.Vector3, q: THREE.Vector3, r: THREE.Vector3): void => {
    const lit = Math.max(0, u.subVectors(q, p).cross(v.subVectors(r, p)).normalize().dot(sun));
    face.copy(rock).lerp(sunlit, smooth(lit, 0.1, 0.8)).multiplyScalar(0.92 + 0.16 * hash01(o, 5, 43));
    for (const w of [p, q, r]) {
      const clear = smooth(w.y, 0, HILL_CLEAR) * (lanka ? 0.88 : 0.78);
      c.copy(horizon).lerp(face, clear);
      const innerFoot = w.y === 0 && Math.hypot(w.x, w.z) < HILLS_INNER + 1;
      pos.set([w.x, w.y, w.z], o * 3);
      col.set([c.r, c.g, c.b, innerFoot ? 0 : 1], o * 4);
      o++;
    }
  };
  for (let s = 0; s < HILL_SEGMENTS; s++) {
    const next = (s + 1) % HILL_SEGMENTS;
    for (let k = 0; k < rows - 1; k++) {
      const near = points[s * rows + k];
      const far = points[s * rows + k + 1];
      const near2 = points[next * rows + k];
      const far2 = points[next * rows + k + 1];
      triangle(near, near2, far);
      triangle(near2, far2, far);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 4));
  return geo;
}

// --- Stones and grass --------------------------------------------------------------------------------

export interface Prop {
  x: number;
  y: number;
  z: number;
  scale: number;
  yaw: number;
  /** Shade, 0 to 1. */
  tone: number;
  /** On the battlefield, tucked against a wall or a bank, rather than outside it. */
  inner: boolean;
}

/** How far past the field's edge props reach, and how far from its centre: short of the hills, corners included. */
export const SCATTER_REACH = 12;
export const SCATTER_RADIUS = HILLS_INNER - 0.6;
/** Upper bounds on the size of props that share the field with troops. */
export const INNER_STONE = 0.09;
export const INNER_GRASS = 0.45;

const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;

/** One edge of a tile, for props to hug: its middle, and the direction away from the wall or water. */
interface Nook {
  x: number;
  z: number;
  dx: number;
  dz: number;
}

/**
 * Edges of flat ground, against a wall or the moat, on tiles where no troop may land. Tiles beside gates,
 * causeways and Peethas are left out: those are where the fighting goes.
 */
function findNooks(b: RaidBattle): Nook[] {
  const NONE = 0;
  const SOLID = 1;
  const LANE = 2;
  const cover = new Uint8Array(GRID * GRID);
  for (const bd of b.buildings) {
    const lane = bd.kind === "kantaka" || bd.kind === "trigger_peetha";
    for (let y = bd.y; y < bd.y + bd.size; y++) for (let x = bd.x; x < bd.x + bd.size; x++) cover[y * GRID + x] = lane ? LANE : SOLID;
  }
  const out: Nook[] = [];
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const cell = y * GRID + x;
      if (cover[cell] !== NONE || b.terrain[cell] !== TERRAIN_FLAT || b.canDeploy(x + 0.5, y + 0.5)) continue;
      const from = out.length;
      for (const [dx, dy] of SIDES) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
        const beside = ny * GRID + nx;
        if (cover[beside] === LANE || b.terrain[beside] === TERRAIN_BRIDGE) {
          out.length = from;
          break;
        }
        if (cover[beside] === SOLID || b.terrain[beside] === TERRAIN_MOAT) {
          out.push({ x: x + 0.5 + dx * 0.5, z: y + 0.5 + dy * 0.5, dx: -dx, dz: -dy });
        }
      }
    }
  }
  return out;
}

/**
 * Places stones and grass for a fort: the same fort always gets the same ones. Any leading part of a list is
 * spread as evenly as the whole, so a lower tier just draws fewer.
 */
export function scatterProps(b: RaidBattle, stones = CAP.stones, grass = CAP.grass): { stones: Prop[]; grass: Prop[] } {
  const nooks = findNooks(b);
  const place = (count: number, salt: number, stone: boolean): Prop[] => {
    const out: Prop[] = [];
    for (let i = 0; i < count; i++) {
      const rnd = (k: number): number => hash01(i, k, b.seed + salt);
      const yaw = rnd(0) * Math.PI * 2;
      const tone = rnd(1);
      if (i % 3 === 2 && nooks.length > 0) {
        const n = nooks[Math.floor(rnd(2) * nooks.length)];
        const along = (rnd(3) - 0.5) * 0.8;
        const off = 0.1 + rnd(4) * 0.12;
        const max = stone ? INNER_STONE : INNER_GRASS;
        out.push({
          x: n.x + n.dx * off + n.dz * along, y: 0, z: n.z + n.dz * off + n.dx * along,
          scale: max * (0.55 + 0.45 * rnd(5)), yaw, tone, inner: true,
        });
        continue;
      }
      // Outside the field, thinning out with distance.
      const gap = 0.4 + Math.pow(rnd(2), 1.7) * (SCATTER_REACH - 0.4);
      const along = -gap + rnd(3) * (GRID + gap * 2);
      const side = Math.floor(rnd(4) * 4);
      const far = side % 2 === 0 ? -gap : GRID + gap;
      const size = rnd(5);
      const mid = GRID / 2;
      const pull = Math.min(1, SCATTER_RADIUS / Math.hypot(far - mid, along - mid));
      const across = mid + (far - mid) * pull;
      const down = mid + (along - mid) * pull;
      out.push({
        x: side < 2 ? across : down, y: 0, z: side < 2 ? down : across,
        scale: stone ? 0.13 + 0.28 * size * size : 0.55 + 0.6 * size, yaw, tone, inner: false,
      });
    }
    return out;
  };
  return { stones: place(stones, 101, true), grass: place(grass, 202, false) };
}

/** A squashed boulder of radius 1. Its underside is buried, so it never floats over the slightly lower meadow. */
function stoneGeometry(): THREE.BufferGeometry {
  return new THREE.DodecahedronGeometry(1, 0).scale(1, 0.62, 0.8).translate(0, 0.22, 0);
}

/** A tuft of seven blades about 0.36 tall, rooted below ground. Normals point up, so it is lit like the soil. */
function grassGeometry(): THREE.BufferGeometry {
  const BLADES = 7;
  const pos = new Float32Array(BLADES * 9);
  const nor = new Float32Array(BLADES * 9);
  const col = new Float32Array(BLADES * 9);
  for (let i = 0; i < BLADES; i++) {
    const a = (i / BLADES) * Math.PI * 2 + hash01(i, 0, 7) * 0.7;
    const lean = 0.08 + hash01(i, 1, 7) * 0.13;
    const tall = 0.24 + hash01(i, 2, 7) * 0.12;
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    pos.set([
      cx * 0.03 - cz * 0.026, -0.09, cz * 0.03 + cx * 0.026,
      cx * 0.03 + cz * 0.026, -0.09, cz * 0.03 - cx * 0.026,
      cx * lean, tall, cz * lean,
    ], i * 9);
    nor.set([0, 1, 0, 0, 1, 0, 0, 1, 0], i * 9);
    col.set([0.45, 0.42, 0.34, 0.45, 0.42, 0.34, 1, 1, 1], i * 9);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}

// --- Soft sprites ------------------------------------------------------------------------------------

/** A soft, slightly lumpy puff: white, with its shape in the alpha channel. */
function puffTexture(): THREE.DataTexture {
  const n = 64;
  const data = new Uint8Array(n * n * 4).fill(255);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = ((x + 0.5) / n) * 2 - 1;
      const v = ((y + 0.5) / n) * 2 - 1;
      const a = Math.atan2(v, u);
      const r = Math.hypot(u, v) * (1 + 0.07 * Math.sin(a * 3 + 0.8) + 0.05 * Math.sin(a * 5 + 2.1));
      const lumps = 0.88 + 0.12 * Math.sin(u * 6 + 1) * Math.sin(v * 5 + 2);
      data[(y * n + x) * 4 + 3] = Math.round(255 * lumps * Math.pow(1 - smooth(r, 0, 0.88), 1.3));
    }
  }
  const tex = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/** Sprites face the camera. Only the position and the uniform scale of each instance matrix are read. */
const SPRITE_VERTEX = /* glsl */ `
attribute vec4 aTint;
varying vec2 vPuffUv;
varying vec4 vTint;
void main() {
  vPuffUv = uv;
  vTint = aTint;
  vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
  mvPosition.xy += position.xy * instanceMatrix[0][0];
  gl_Position = projectionMatrix * mvPosition;
}`;

const SPRITE_FRAGMENT = /* glsl */ `
uniform sampler2D uPuff;
varying vec2 vPuffUv;
varying vec4 vTint;
void main() {
  float alpha = texture2D(uPuff, vPuffUv).a * vTint.a;
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(vTint.rgb, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Put instance `i` of a billboard mesh at a point, with a size. */
function placeSprite(mesh: THREE.InstancedMesh, i: number, x: number, y: number, z: number, size: number): void {
  const m = mesh.instanceMatrix.array;
  const o = i * 16;
  m[o] = size;
  m[o + 5] = size;
  m[o + 10] = size;
  m[o + 12] = x;
  m[o + 13] = y;
  m[o + 14] = z;
}

/** Fixed-size pool of camera-facing puffs, drawn in one call. Live ones fill the first `live` slots. */
class SpritePool {
  readonly mesh: THREE.InstancedMesh;
  readonly tint: THREE.InstancedBufferAttribute;
  /** How many may live at once on the current tier. */
  limit: number;
  live = 0;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  readonly rise: Float32Array;
  readonly life: Float32Array;
  readonly max: Float32Array;
  readonly size: Float32Array;
  readonly phase: Float32Array;

  constructor(readonly capacity: number, material: THREE.Material, renderOrder: number) {
    const geo = new THREE.PlaneGeometry(1, 1);
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
    this.tint.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aTint", this.tint);
    this.mesh = new THREE.InstancedMesh(geo, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = renderOrder;
    this.mesh.count = 0;
    this.limit = capacity;
    this.x = new Float32Array(capacity);
    this.y = new Float32Array(capacity);
    this.z = new Float32Array(capacity);
    this.rise = new Float32Array(capacity);
    this.life = new Float32Array(capacity);
    this.max = new Float32Array(capacity);
    this.size = new Float32Array(capacity);
    this.phase = new Float32Array(capacity);
  }

  setLimit(n: number): void {
    this.limit = Math.min(n, this.capacity);
    this.live = Math.min(this.live, this.limit);
    this.mesh.count = this.live;
  }

  /** Claims a slot, or returns -1 when the pool is full. */
  spawn(x: number, y: number, z: number, rise: number, life: number, size: number, phase: number): number {
    if (this.live >= this.limit) return -1;
    const i = this.live++;
    this.x[i] = x;
    this.y[i] = y;
    this.z[i] = z;
    this.rise[i] = rise;
    this.life[i] = life;
    this.max[i] = life;
    this.size[i] = size;
    this.phase[i] = phase;
    return i;
  }

  /** Frees a slot by moving the last live one into it. */
  kill(i: number): void {
    const last = --this.live;
    this.x[i] = this.x[last];
    this.y[i] = this.y[last];
    this.z[i] = this.z[last];
    this.rise[i] = this.rise[last];
    this.life[i] = this.life[last];
    this.max[i] = this.max[last];
    this.size[i] = this.size[last];
    this.phase[i] = this.phase[last];
  }

  write(i: number, size: number, r: number, g: number, b: number, a: number): void {
    placeSprite(this.mesh, i, this.x[i], this.y[i], this.z[i], size);
    const t = this.tint.array;
    const o = i * 4;
    t[o] = r;
    t[o + 1] = g;
    t[o + 2] = b;
    t[o + 3] = a;
  }

  /** Hand this frame's slots to the GPU. */
  commit(): void {
    this.mesh.count = this.live;
    if (this.live === 0) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.tint.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}

// --- Fire --------------------------------------------------------------------------------------------

/** One quad per fire carries both its tongue of flame and its glow. aFire is (phase, strength). */
const FIRE_VERTEX = /* glsl */ `
attribute vec2 aFire;
uniform float uLifeTime;
uniform float uFlicker;
varying vec2 vAt;
varying vec4 vFire;
void main() {
  float t = uLifeTime;
  float ph = aFire.x;
  float tall = 1.0 + uFlicker * (0.16 * sin(t * 9.0 + ph) + 0.09 * sin(t * 17.3 + ph * 2.3));
  float glow = 1.0 + uFlicker * (0.14 * sin(t * 7.1 + ph * 1.7) + 0.10 * sin(t * 13.7 + ph));
  vAt = position.xy;
  vFire = vec4(ph, aFire.y, tall, glow);
  vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
  mvPosition.xy += position.xy * instanceMatrix[0][0];
  gl_Position = projectionMatrix * mvPosition;
}`;

/** Fire as linear light, for post-processing: only the core is bright enough to bloom. */
export const FIRE_CORE = [3.2, 1.5, 0.24] as const;
export const FIRE_EDGE = [2.4, 0.42, 0.03] as const;
/** How solid a flame is. */
export const FIRE_ALPHA = 0.88;
const glslVec3 = (c: readonly number[]): string => `vec3(${c.map((v) => v.toFixed(3)).join(", ")})`;

/**
 * Drawn straight to the canvas, colours are display values: fire is its own light, so it skips tone mapping.
 * Under post-processing they are light, tone mapped later with everything else. Output is premultiplied.
 */
const FIRE_FRAGMENT = /* glsl */ `
uniform float uRaidPost;
uniform float uLifeTime;
uniform float uFlicker;
varying vec2 vAt;
varying vec4 vFire;
void main() {
  float h = clamp((vAt.y + 0.06) / (0.72 * vFire.z), 0.0, 1.0);
  float sway = 0.07 * h * (0.4 + uFlicker * sin(uLifeTime * 8.0 + vFire.x + vAt.y * 7.0));
  float wide = 0.19 * (1.0 - h) * smoothstep(0.0, 0.22, h) + 0.0005;
  float across = abs(vAt.x - sway) / wide;
  float flame = 1.0 - smoothstep(0.55, 1.0, across);
  float core = 1.0 - smoothstep(0.1, 0.75, across + h * 0.7);
  vec2 g = vAt - vec2(0.0, 0.1);
  float glow = max(0.0, exp(-dot(g, g) * 14.0) - 0.05) * 0.42 * vFire.w;
  vec3 tongue = mix(vec3(1.0, 0.40, 0.08), vec3(1.0, 0.86, 0.46), core);
  vec3 halo = vec3(1.0, 0.48, 0.14);
  if (uRaidPost > 0.5) {
    tongue = mix(${glslVec3(FIRE_EDGE)}, ${glslVec3(FIRE_CORE)}, core);
    // The bloom adds the rest of the halo.
    halo = vec3(0.60, 0.12, 0.01);
  }
  float a = flame * ${FIRE_ALPHA.toFixed(2)};
  gl_FragColor = vec4(tongue * a + halo * glow, a) * vFire.y;
}`;

/** Where the flames stand on a burning causeway tile, and their phases. */
const BRIDGE_SPOTS = [[0.44, 0.76, 0], [0.74, 0.42, 2.1], [0.28, 0.3, 4.2]] as const;

// --- Flags and braziers ------------------------------------------------------------------------------

/** Length of the flag geometry; larger and smaller flags are scaled instances. */
export const FLAG_LENGTH = 0.9;
const FLAG_HEIGHT = 0.42;

/** A swallow-tailed pennant from the pole at x = 0 to its tips, hanging down from y = 0, with a gold border. */
function flagGeometry(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(FLAG_LENGTH, FLAG_HEIGHT, 10, 4).translate(FLAG_LENGTH / 2, 0, 0);
  const pos = geo.getAttribute("position");
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const along = pos.getX(i) / FLAG_LENGTH;
    const up = pos.getY(i) / (FLAG_HEIGHT / 2);
    const border = Math.abs(up) > 0.9 || along < 0.05;
    col.set(border ? [1.0, 0.86, 0.42] : [1, 1, 1], i * 3);
    // The notch at the free end is cut deepest along the middle.
    const notch = 1 - 0.34 * smooth(along, 0.5, 1) * (1 - Math.abs(up));
    pos.setXY(i, pos.getX(i) * notch, pos.getY(i) * (1 - 0.3 * along) - FLAG_HEIGHT / 2);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return geo;
}

const FLAG_PARS = /* glsl */ `
attribute float aPhase;
uniform float uLifeTime;
uniform float uWind;
float lifeFlagWave(float x) {
  // Pinned at the pole: no motion at x = 0, most at the tip.
  float pin = clamp(x / ${FLAG_LENGTH.toFixed(2)}, 0.0, 1.0);
  return uWind * pin * (0.11 * sin(x * 7.0 - uLifeTime * 5.2 + aPhase) + 0.045 * sin(x * 13.0 - uLifeTime * 8.7 + aPhase * 1.7));
}`;

/** What a building carries, in its own coordinates. */
interface Fitting {
  type: "flag" | "torch";
  x: number;
  y: number;
  z: number;
  /** Size of the flag or flame. */
  size: number;
  /** Height of its pole or bowl. 0 for fire that burns in the building's own hearth. */
  mast: number;
  /** Lower ones are kept first when the tier allows fewer. */
  order: number;
}

interface Fixture extends Fitting {
  bd: Building;
  phase: number;
  /** Place among fittings of the same type, in order of importance. */
  rank: number;
  /** The building's vertical scale when last placed; 0 once it is gone. -1 forces a refresh. */
  shown: number;
}

function fittingsOf(bd: Building, seed: number): Fitting[] {
  const flag = (y: number, mast: number, size: number, order: number, x = 0, z = 0): Fitting => ({ type: "flag", x, y, z, size, mast, order });
  const torch = (x: number, y: number, z: number, order: number): Fitting => ({ type: "torch", x, y, z, size: 0.62, mast: 0.15, order });
  const hearth = (x: number, y: number, size: number): Fitting => ({ type: "torch", x, y, z: 0, size, mast: 0, order: 0 });
  switch (bd.kind) {
    case "rajmahal": {
      const edge = bd.size / 2 - 0.18;
      return [
        flag(3.95, 0.8, 1, 0),
        torch(edge, 0.36, 0.9, 1), torch(0.9, 0.36, edge, 1), torch(edge, 0.36, -0.9, 3), torch(-0.9, 0.36, edge, 3),
      ];
    }
    case "sahasra_burj": return [flag(4.28, 0.5, 0.8, 1)];
    case "dhanush_burj": return [flag(3.8, 0.6, 0.8, 2)];
    case "mandir": return [flag(2.78, 0.6, 0.8, 1)];
    case "shivir": return [flag(1.74, 0.6, 0.75, 3, -0.18, -0.18)];
    case "kosha": return [flag(2.16, 0.55, 0.7, 4)];
    case "agni_kund": return [hearth(0, 1.28, 1.5)];
    case "jwala_yantra": return [hearth(0.55, 1.16, 0.75)];
    case "kantaka": return [torch(-0.34, 1.35, 0, 2), torch(0.34, 1.35, 0, 2)];
    case "wall": {
      const pick = hash01(bd.x, bd.y, seed);
      return pick < 0.16 ? [torch(0, 1, 0, 4 + pick)] : [];
    }
    default: return [];
  }
}

// --- Moat --------------------------------------------------------------------------------------------

/** Slope of the water (xy) and how high its crest stands (z), from three crossing swells in world space. */
const WAVES = /* glsl */ `
uniform float uLifeTime;
vec3 lifeWaves(vec2 p) {
  float a = dot(p, vec2(2.3, 1.1)) + uLifeTime * 1.25;
  float b = dot(p, vec2(-1.7, 3.4)) + uLifeTime * 1.6;
  float c = dot(p, vec2(5.2, -4.1)) - uLifeTime * 2.3;
  vec2 slope = cos(a) * vec2(2.3, 1.1) * 0.030 + cos(b) * vec2(-1.7, 3.4) * 0.018 + cos(c) * vec2(5.2, -4.1) * 0.010;
  return vec3(-slope, (sin(a) + sin(b) + sin(c)) / 3.0);
}`;

type Uniform<T> = { value: T };

// --- The whole ---------------------------------------------------------------------------------------

const DUST_MARGIN = 3;
const DUST_LOW = 0.5;
const DUST_HIGH = 6;
/** Ambient embers may fill only this share of the pool, so bursts always find room. */
const AMBIENT_EMBERS = 0.6;
const SMOKE_LIFE = 4.2;
/** Smoke at its thickest: dark enough to read against the soil, thin enough to see troops through. */
export const SMOKE_ALPHA = 0.54;
/** Share of its first smoke that an old ruin keeps giving off. */
const SMOULDER_FLOOR = 0.6;
/** How fast smoke and embers move when motion is reduced. */
const CALM = 0.2;

export class RaidLife {
  readonly group = new THREE.Group();

  private readonly uTime: Uniform<number> = { value: 0 };
  private readonly uWind: Uniform<number> = { value: 1 };
  private readonly uFlicker: Uniform<number> = { value: 1 };
  private readonly uGlint: Uniform<THREE.Color> = { value: new THREE.Color() };

  private readonly puff = puffTexture();
  private readonly softMat = this.spriteMaterial(THREE.NormalBlending);
  private readonly emberMat = this.spriteMaterial(THREE.AdditiveBlending);
  private readonly fireMat = new THREE.ShaderMaterial({
    vertexShader: FIRE_VERTEX, fragmentShader: FIRE_FRAGMENT,
    uniforms: { uLifeTime: this.uTime, uFlicker: this.uFlicker, uRaidPost: { value: 0 } },
    transparent: true, depthWrite: false, toneMapped: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  private readonly flagMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 });
  private readonly mastMat = new THREE.MeshStandardMaterial({ color: 0x8a6034, roughness: 0.5, metalness: 0.45 });
  private readonly stoneMat = new THREE.MeshStandardMaterial({ roughness: 0.96 });
  private readonly grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.95 });
  // Fog is blended in after tone mapping, so the baked colours skip it too and meet the horizon exactly.
  // Blended for the clear inner foot, but still solid to everything drawn later.
  private readonly hillMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, depthWrite: true });

  readonly dust = new SpritePool(CAP.dust, this.softMat, 2);
  readonly embers = new SpritePool(CAP.embers, this.emberMat, 3);
  readonly smoke = new SpritePool(CAP.smoke, this.softMat, 1);
  readonly fires: THREE.InstancedMesh;
  readonly flags: THREE.InstancedMesh;
  readonly masts: THREE.InstancedMesh;
  readonly stones: THREE.InstancedMesh;
  readonly grass: THREE.InstancedMesh;
  readonly hills: THREE.Mesh;
  private readonly fireAttr = new THREE.InstancedBufferAttribute(new Float32Array(CAP.fires * 2), 2);
  private readonly flagPhase = new THREE.InstancedBufferAttribute(new Float32Array(CAP.flags), 1);
  /** Built on the first fort of each kind, then kept. */
  private hillGeos: { normal: THREE.BufferGeometry | null; lanka: THREE.BufferGeometry | null } = { normal: null, lanka: null };

  private water: THREE.MeshStandardMaterial | null = null;
  private quality: RaidQuality = "high";
  private budget: LifeBudget = CAP;
  private lanka = false;
  private fixtures: Fixture[] = [];
  /** Seconds since each building fell, by its place in `b.buildings`; 0 while it stands. */
  private ruinAge = new Float32Array(0);
  private propCount = { stones: 0, grass: 0 };
  /** Ambient time. It stands still when motion is reduced. */
  private clock = 0;
  private emberDue = 0;
  private smokeDue = 0;
  private rngState = 1;

  private readonly m4 = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly tone = new THREE.Color();
  private readonly dustTone = new THREE.Color();
  private readonly smokeTone = new THREE.Color();

  constructor() {
    this.fireAttr.setUsage(THREE.DynamicDrawUsage);
    // Taller than wide: the flame's foot is near the bottom, and the glow reaches a little below it.
    const quad = new THREE.PlaneGeometry(1, 1.2).translate(0, 0.25, 0);
    quad.setAttribute("aFire", this.fireAttr);
    this.fires = this.instanced(quad, this.fireMat, CAP.fires, 2);
    this.fires.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    const cloth = flagGeometry();
    cloth.setAttribute("aPhase", this.flagPhase);
    this.flags = this.instanced(cloth, this.flagMat, CAP.flags);
    // Flared at the top: a pole when drawn thin, a fire bowl when drawn short.
    this.masts = this.instanced(new THREE.CylinderGeometry(1, 0.65, 1, 7).translate(0, 0.5, 0), this.mastMat, CAP.flags + CAP.torches);
    this.stones = this.instanced(stoneGeometry(), this.stoneMat, CAP.stones);
    this.grass = this.instanced(grassGeometry(), this.grassMat, CAP.grass);
    for (const m of [this.flags, this.stones, this.grass]) m.setColorAt(0, this.tone.setHex(0xffffff));
    for (const m of [this.flags, this.masts, this.stones, this.grass]) m.receiveShadow = true;

    this.flagMat.onBeforeCompile = (shader) => {
      shader.uniforms.uLifeTime = this.uTime;
      shader.uniforms.uWind = this.uWind;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${FLAG_PARS}`)
        .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
          objectNormal = normalize(vec3((lifeFlagWave(position.x) - lifeFlagWave(position.x + 0.03)) / 0.03, 0.0, 1.0));`)
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          transformed.z += lifeFlagWave(position.x);`);
    };

    this.hills = new THREE.Mesh(new THREE.BufferGeometry(), this.hillMat);
    this.hills.position.set(GRID / 2, 0, GRID / 2);
    this.hills.renderOrder = HILLS_ORDER;
    this.hills.frustumCulled = false;
    this.hills.visible = false;
    this.group.add(this.hills, this.dust.mesh, this.embers.mesh, this.smoke.mesh);
    this.setQuality("high");
  }

  private spriteMaterial(blending: THREE.Blending): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      vertexShader: SPRITE_VERTEX, fragmentShader: SPRITE_FRAGMENT, uniforms: { uPuff: { value: this.puff } },
      transparent: true, depthWrite: false, blending,
    });
  }

  private instanced(geo: THREE.BufferGeometry, mat: THREE.Material, n: number, renderOrder = 0): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geo, mat, n);
    mesh.frustumCulled = false;
    mesh.renderOrder = renderOrder;
    mesh.count = 0;
    this.group.add(mesh);
    return mesh;
  }

  /** Follow the view's radiance rules. Call once, before the first frame. Embers are bright enough as they are. */
  linkTone(tone: RaidTone): void {
    this.fireMat.uniforms.uRaidPost = tone.post;
    tone.matte(this.flagMat, this.mastMat, this.stoneMat, this.grassMat);
    tone.display(this.hillMat);
  }

  /** Teaches the moat's material to ripple. The material and its texture stay the caller's to dispose. */
  dressWater(mat: THREE.MeshStandardMaterial): void {
    this.water = mat;
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uLifeTime = this.uTime;
      shader.uniforms.uGlint = this.uGlint;
      // Mapped by world position, so the ripples run on from tile to tile.
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${WAVES}\nvarying vec2 vLifeXZ;\nvarying float vLifeCrest;`)
        .replace("#include <uv_vertex>", `#include <uv_vertex>
          vec4 lifeAt = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            lifeAt = instanceMatrix * lifeAt;
          #endif
          vLifeXZ = (modelMatrix * lifeAt).xz;
          #ifdef USE_MAP
            vMapUv = vLifeXZ * 0.42 + uLifeTime * vec2(0.040, 0.026);
          #endif`)
        // The low tier tilts the surface at the tile corners only.
        .replace("#include <defaultnormal_vertex>", `#include <defaultnormal_vertex>
          vLifeCrest = 0.0;
          #ifndef LIFE_WATER_FINE
            vec3 lifeWave = lifeWaves(vLifeXZ);
            vLifeCrest = lifeWave.z;
            transformedNormal = normalize(transformedNormal + (viewMatrix * vec4(lifeWave.x, 0.0, lifeWave.y, 0.0)).xyz);
          #endif`);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${WAVES}\nuniform vec3 uGlint;\nvarying vec2 vLifeXZ;\nvarying float vLifeCrest;`)
        .replace("#include <map_fragment>", `#include <map_fragment>
          #if defined(LIFE_WATER_FINE) && defined(USE_MAP)
            diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(map, vLifeXZ.yx * 0.27 - uLifeTime * vec2(0.021, 0.015)).rgb, 0.5);
          #endif`)
        .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
          #ifdef LIFE_WATER_FINE
            vec3 lifeWave = lifeWaves(vLifeXZ);
            normal = normalize(normal + (viewMatrix * vec4(lifeWave.x, 0.0, lifeWave.y, 0.0)).xyz);
            float lifeShine = smoothstep(0.45, 0.95, lifeWave.z);
          #else
            float lifeShine = smoothstep(0.1, 0.9, vLifeCrest) * 0.6;
          #endif`)
        // Low sun caught on the crests, brightest along the painted ripples.
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
          totalEmissiveRadiance += uGlint * lifeShine * (0.25 + smoothstep(0.03, 0.25, diffuseColor.r));`);
    };
    this.applyWater();
  }

  private applyWater(): void {
    if (!this.water) return;
    const defines = (this.water.defines ??= {});
    if (this.budget.waterFine) defines.LIFE_WATER_FINE = "";
    else delete defines.LIFE_WATER_FINE;
    this.water.needsUpdate = true;
  }

  /** Takes effect at once: what no longer fits the tier disappears this frame. */
  setQuality(q: RaidQuality): void {
    this.quality = q;
    this.budget = QUALITY_TIERS[q].life;
    this.dust.setLimit(this.budget.dust);
    this.embers.setLimit(this.budget.embers);
    this.smoke.setLimit(this.budget.smoke);
    this.fires.count = Math.min(this.fires.count, this.budget.fires);
    this.stones.count = Math.min(this.propCount.stones, this.budget.stones);
    this.grass.count = Math.min(this.propCount.grass, this.budget.grass);
    for (const f of this.fixtures) f.shown = -1;
    this.placeFixtures();
    this.applyWater();
  }

  /** Dress a new fort. Reuses every buffer of the last one. */
  reset(b: RaidBattle, lanka: boolean): void {
    this.lanka = lanka;
    this.rngState = (b.seed | 0) || 1;
    this.clock = 0;
    this.emberDue = 0;
    this.smokeDue = 0;
    this.embers.setLimit(this.budget.embers);
    this.embers.live = 0;
    this.smoke.live = 0;
    this.embers.commit();
    this.smoke.commit();
    this.fires.count = 0;

    this.uGlint.value.setHex(lanka ? LANKA_MOOD.sunColor : NORMAL_MOOD.sunColor).multiplyScalar(0.5);
    this.dustTone.setHex(lanka ? 0xe08a58 : 0xffe0a4);
    this.smokeTone.setHex(lanka ? 0x261e20 : 0x3f3834);

    this.ruinAge = new Float32Array(b.buildings.length);
    // Ruins from before this view opened have already burned down.
    b.buildings.forEach((bd, i) => { this.ruinAge[i] = bd.destroyed ? 60 : 0; });

    this.dust.live = 0;
    for (let i = 0; i < this.dust.capacity; i++) this.dust.phase[i] = this.random() * Math.PI * 2;
    this.dressFort(b);
    this.scatter(b);

    const key = lanka ? "lanka" : "normal";
    if (!this.hillGeos[key]) this.hillGeos[key] = buildHills(lanka);
    if (this.hills.geometry !== this.hillGeos[key]) {
      const last = this.hills.geometry;
      this.hills.geometry = this.hillGeos[key]!;
      if (last !== this.hillGeos.normal && last !== this.hillGeos.lanka) last.dispose();
    }
    this.hills.visible = true;
  }

  private scatter(b: RaidBattle): void {
    const props = scatterProps(b);
    const fill = (mesh: THREE.InstancedMesh, list: Prop[], dark: number, light: number): void => {
      const lightTone = this.dustTone.clone().setHex(light);
      list.forEach((p, i) => {
        this.turn.setFromAxisAngle(this.up, p.yaw);
        mesh.setMatrixAt(i, this.m4.compose(this.at.set(p.x, p.y, p.z), this.turn, this.scale.setScalar(p.scale)));
        mesh.setColorAt(i, this.tone.setHex(dark).lerp(lightTone, p.tone));
      });
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    fill(this.stones, props.stones, this.lanka ? 0x4a4040 : 0x8a7458, this.lanka ? 0x76625a : 0xc4a67a);
    fill(this.grass, props.grass, this.lanka ? 0x5c6236 : 0x8d8a40, this.lanka ? 0x9a7f48 : 0xd8b45c);
    this.propCount.stones = props.stones.length;
    this.propCount.grass = props.grass.length;
    this.stones.count = Math.min(props.stones.length, this.budget.stones);
    this.grass.count = Math.min(props.grass.length, this.budget.grass);
  }

  /** Raise flags and light torches. */
  private dressFort(b: RaidBattle): void {
    this.fixtures = [];
    for (const bd of b.buildings) {
      for (const f of fittingsOf(bd, b.seed)) {
        this.fixtures.push({ ...f, bd, phase: hash01(bd.id, this.fixtures.length, 17) * Math.PI * 2, rank: 0, shown: -1 });
      }
    }
    this.fixtures.sort((p, q) => p.order - q.order);
    let flags = 0;
    let torches = 0;
    for (const f of this.fixtures) f.rank = f.type === "flag" ? flags++ : torches++;
    // Past what the largest tier can show.
    this.fixtures = this.fixtures.filter((f) => f.rank < (f.type === "flag" ? CAP.flags : CAP.torches));
    for (const f of this.fixtures) {
      if (f.type !== "flag") continue;
      this.flagPhase.setX(f.rank, f.phase);
      this.flags.setColorAt(f.rank, this.tone.setHex(f.rank % 3 === 1 ? 0xc23a22 : 0xf08a24));
    }
    this.flagPhase.needsUpdate = true;
    this.flags.instanceColor!.needsUpdate = true;
    this.flags.count = Math.min(flags, CAP.flags);
    this.masts.count = CAP.flags + CAP.torches;
    // Slots no fixture owns must not keep the last fort's poles.
    this.m4.makeScale(0, 0, 0);
    for (let i = 0; i < this.masts.count; i++) this.masts.setMatrixAt(i, this.m4);
    this.placeFixtures();
  }

  private allowed(f: Fixture): boolean {
    return f.rank < (f.type === "flag" ? this.budget.flags : this.budget.torches);
  }

  /** Follow each building as it flinches, falls and is gone. Touches the GPU only when something moved. */
  private placeFixtures(): void {
    let moved = false;
    for (let i = 0; i < this.fixtures.length; i++) {
      const f = this.fixtures[i];
      const gone = !this.allowed(f) || (f.bd.destroyed && (f.bd.collapseT ?? 0) <= 0);
      const shown = gone ? 0 : bodySquash(f.bd);
      if (shown === f.shown) continue;
      f.shown = shown;
      moved = true;
      const s = gone ? 0 : 1;
      const x = f.bd.x + f.bd.size / 2 + f.x;
      const z = f.bd.y + f.bd.size / 2 + f.z;
      const foot = f.y * shown;
      this.turn.identity();
      if (f.mast > 0) {
        const wide = (f.type === "flag" ? 0.024 : 0.12) * s;
        this.m4.compose(this.at.set(x, foot, z), this.turn, this.scale.set(wide, f.mast * s, wide));
        this.masts.setMatrixAt(f.type === "flag" ? f.rank : CAP.flags + f.rank, this.m4);
      }
      if (f.type === "flag") {
        this.turn.setFromAxisAngle(this.up, WIND_YAW + (f.phase / Math.PI - 1) * 0.18);
        this.m4.compose(this.at.set(x, foot + f.mast - 0.02, z), this.turn, this.scale.setScalar(f.size * s));
        this.flags.setMatrixAt(f.rank, this.m4);
      }
    }
    if (!moved) return;
    this.masts.instanceMatrix.needsUpdate = true;
    this.flags.instanceMatrix.needsUpdate = true;
  }

  /** Per-view random numbers, so a fort plays out the same way twice. */
  private random(): number {
    this.rngState = (this.rngState + 0x6d2b79f5) | 0;
    let t = Math.imul(this.rngState ^ (this.rngState >>> 15), 1 | this.rngState);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** One ember thrown up near a point: burning buildings, fire astras and falling walls. */
  spawnEmber(x: number, z: number, spread: number, y = 0.3): void {
    if (settings().reducedMotion && this.random() < 0.7) return;
    this.addEmber(x + (this.random() - 0.5) * spread, y + this.random() * 0.4, z + (this.random() - 0.5) * spread);
  }

  private addEmber(x: number, y: number, z: number): void {
    this.embers.spawn(x, y, z, 0.7 + this.random() * 0.8, 0.7 + this.random() * 0.8, 0.13 + this.random() * 0.1, this.random() * Math.PI * 2);
  }

  /** Advance everything by `dt` seconds. Call once per frame, before drawing. Allocates nothing. */
  update(b: RaidBattle, dt: number): void {
    const calm = settings().reducedMotion;
    if (!calm) this.clock += dt;
    this.uTime.value = this.clock;
    this.uWind.value = calm ? 0.25 : 1;
    this.uFlicker.value = calm ? 0 : 1;
    const flow = calm ? dt * CALM : dt;

    this.placeFixtures();
    this.updateFires(b);
    this.updateDust();
    this.updateRuins(b, flow, calm);
    this.updateEmbers(b, flow, calm);
    this.updateSmoke(flow);
  }

  private updateFires(b: RaidBattle): void {
    let n = 0;
    for (let i = 0; i < this.fixtures.length && n < this.budget.fires; i++) {
      const f = this.fixtures[i];
      if (f.type !== "torch" || f.shown <= 0 || (f.bd.quenchT ?? 0) > 0) continue;
      const x = f.bd.x + f.bd.size / 2 + f.x;
      const z = f.bd.y + f.bd.size / 2 + f.z;
      this.writeFire(n++, x, f.y * f.shown + f.mast, z, f.size, f.phase);
    }
    // Every burning tile gets its first flame before any gets a second.
    for (let k = 0; k < this.budget.bridgeFlames; k++) {
      const spot = BRIDGE_SPOTS[k];
      for (let cell = 0; cell < b.bridgeBurn.length && n < this.budget.fires; cell++) {
        if (b.bridgeBurn[cell] <= 0) continue;
        const x = cell % GRID;
        const z = (cell - x) / GRID;
        this.writeFire(n++, x + spot[0], 0.1, z + spot[1], 0.95, x * 2.3 + z * 3.7 + spot[2]);
      }
    }
    this.fires.count = n;
    if (n === 0) return;
    this.fires.instanceMatrix.needsUpdate = true;
    this.fireAttr.needsUpdate = true;
  }

  private writeFire(i: number, x: number, y: number, z: number, size: number, phase: number): void {
    placeSprite(this.fires, i, x, y, z, size);
    this.fireAttr.array[i * 2] = phase;
    this.fireAttr.array[i * 2 + 1] = 1;
  }

  /** Motes drift along closed paths of the ambient clock, so they simply hang still when it stops. */
  private updateDust(): void {
    const d = this.dust;
    d.live = d.limit;
    const span = GRID + DUST_MARGIN * 2;
    const t = this.clock;
    const { r, g, b } = this.dustTone;
    for (let i = 0; i < d.live; i++) {
      const ph = d.phase[i];
      const u = (hash01(i, 0, 57) + (t * (0.22 + 0.16 * hash01(i, 1, 57))) / span) % 1;
      const across = hash01(i, 2, 57);
      const height = hash01(i, 3, 57);
      // Along the wind (+x, -z) while `across` spreads them over the field.
      d.x[i] = -DUST_MARGIN + u * span;
      d.z[i] = -DUST_MARGIN + ((across + 1 - u) % 1) * span + Math.sin(t * 0.31 + ph) * 0.35;
      d.y[i] = DUST_LOW + height * (DUST_HIGH - DUST_LOW) + Math.sin(t * 0.43 + ph * 2) * 0.3;
      // Fade at the borders, where a mote wraps round to the other side.
      const v = (across + 1 - u) % 1;
      const edge = smooth(Math.min(u, 1 - u, v, 1 - v), 0, 0.08);
      const twinkle = 0.6 + 0.4 * Math.sin(t * 0.9 + ph * 3);
      d.write(i, 0.09 + 0.09 * hash01(i, 4, 57), r, g, b, 0.42 * edge * twinkle);
    }
    d.commit();
  }

  /** Ages the ruins, and lets them smoke: big ones and fresh ones most. */
  private updateRuins(b: RaidBattle, flow: number, calm: boolean): void {
    let total = 0;
    const count = Math.min(b.buildings.length, this.ruinAge.length);
    for (let i = 0; i < count; i++) {
      const bd = b.buildings[i];
      if (!bd.destroyed) {
        this.ruinAge[i] = 0;
        continue;
      }
      if (this.ruinAge[i] === 0) {
        const burst = bd.def.role === "wall" ? 2 : 4 + bd.size * 2;
        for (let k = 0; k < burst; k++) this.spawnEmber(bd.x + bd.size / 2, bd.y + bd.size / 2, bd.size * 0.8);
      }
      this.ruinAge[i] += Math.max(flow, 1e-4);
      total += this.smoulder(bd, i);
    }
    if (total <= 0) {
      this.smokeDue = 0;
      return;
    }
    this.smokeDue += flow * Math.min(total * 0.9, (this.smoke.limit * 0.9) / SMOKE_LIFE);
    while (this.smokeDue >= 1) {
      this.smokeDue--;
      let pick = this.random() * total;
      for (let i = 0; i < count; i++) {
        const bd = b.buildings[i];
        if (!bd.destroyed) continue;
        pick -= this.smoulder(bd, i);
        if (pick > 0) continue;
        const reach = bd.size * 0.5;
        const x = bd.x + bd.size / 2 + (this.random() - 0.5) * reach;
        const z = bd.y + bd.size / 2 + (this.random() - 0.5) * reach;
        this.smoke.spawn(
          x, 0.35, z, 0.55 + this.random() * 0.3, SMOKE_LIFE * (0.85 + this.random() * 0.3),
          bd.def.role === "wall" ? 0.8 : 1.2 + bd.size * 0.28, this.random() * Math.PI * 2,
        );
        // Lanka's ruins stay hot.
        if (!calm && this.random() < (this.lanka ? 0.8 : 0.4)) this.ambientEmber(x, 0.3, z);
        break;
      }
    }
  }

  private smoulder(bd: Building, i: number): number {
    return (bd.def.role === "wall" ? 0.3 : bd.size) * (SMOULDER_FLOOR + (1 - SMOULDER_FLOOR) * Math.exp(-this.ruinAge[i] / 12));
  }

  private ambientEmber(x: number, y: number, z: number): void {
    if (this.embers.live < this.embers.limit * AMBIENT_EMBERS) this.addEmber(x, y, z);
  }

  private updateEmbers(b: RaidBattle, flow: number, calm: boolean): void {
    const e = this.embers;
    const sources = this.fires.count;
    if (!calm && sources > 0 && b.stage !== "over") {
      const rate = Math.min(sources * (this.lanka ? 0.9 : 0.5), e.limit * 0.35);
      this.emberDue += flow * rate;
      while (this.emberDue >= 1) {
        this.emberDue--;
        const o = Math.floor(this.random() * sources) * 16;
        const at = this.fires.instanceMatrix.array;
        this.ambientEmber(at[o + 12] + (this.random() - 0.5) * 0.2, at[o + 13] + 0.25, at[o + 14] + (this.random() - 0.5) * 0.2);
      }
    }
    for (let i = e.live - 1; i >= 0; i--) {
      e.life[i] -= flow;
      if (e.life[i] <= 0) e.kill(i);
    }
    for (let i = 0; i < e.live; i++) {
      const f = e.life[i] / e.max[i];
      const wobble = Math.sin(this.clock * 7 + e.phase[i]) * 0.25;
      e.y[i] += e.rise[i] * flow;
      e.x[i] += (WIND_X * 0.3 + wobble) * flow;
      e.z[i] += (WIND_Z * 0.3 + wobble) * flow;
      // Gold when fresh, dull red as it cools.
      e.write(i, e.size[i] * (0.5 + 0.5 * f), 2.4, 0.35 + 1.0 * f, 0.06 + 0.24 * f, Math.min(1, f * 2.5));
    }
    e.commit();
  }

  private updateSmoke(flow: number): void {
    const s = this.smoke;
    const { r, g, b } = this.smokeTone;
    for (let i = s.live - 1; i >= 0; i--) {
      s.life[i] -= flow;
      if (s.life[i] <= 0) s.kill(i);
    }
    for (let i = 0; i < s.live; i++) {
      const age = 1 - s.life[i] / s.max[i];
      s.y[i] += s.rise[i] * flow;
      s.x[i] += (WIND_X * 0.28 * age + Math.cos(s.phase[i]) * 0.05) * flow;
      s.z[i] += (WIND_Z * 0.28 * age + Math.sin(s.phase[i]) * 0.05) * flow;
      const alpha = SMOKE_ALPHA * smooth(age, 0, 0.18) * (1 - smooth(age, 0.35, 1));
      s.write(i, s.size[i] * (0.65 + 1.2 * age), r, g, b, alpha);
    }
    s.commit();
  }

  /** What the view is showing now, for tests and captures. */
  get stats() {
    return {
      quality: this.quality, clock: this.clock, wind: this.uWind.value, flicker: this.uFlicker.value,
      dust: this.dust.live, embers: this.embers.live, smoke: this.smoke.live, fires: this.fires.count,
      stones: this.stones.count, grass: this.grass.count,
      flags: this.fixtures.filter((f) => f.type === "flag" && f.shown > 0).length,
    };
  }

  /** Free every GPU resource made here. The moat's material belongs to the view. */
  dispose(): void {
    this.group.clear();
    this.fixtures = [];
    for (const pool of [this.dust, this.embers, this.smoke]) pool.dispose();
    for (const m of [this.fires, this.flags, this.masts, this.stones, this.grass]) {
      m.geometry.dispose();
      m.dispose();
    }
    this.hills.geometry.dispose();
    this.hillGeos.normal?.dispose();
    this.hillGeos.lanka?.dispose();
    this.hillGeos = { normal: null, lanka: null };
    for (const m of [this.softMat, this.emberMat, this.fireMat, this.flagMat, this.mastMat, this.stoneMat, this.grassMat, this.hillMat]) m.dispose();
    this.puff.dispose();
    this.water = null;
  }
}
