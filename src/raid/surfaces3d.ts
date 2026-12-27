/**
 * Surfaces of the 3D raid view: seven tileable PBR texture sets painted from seeded noise, world-scale UVs, and
 * the shading baked into vertex colours (contact shadow, eaves, edge wear, soot, damp, and each building's tint).
 *
 * Everything is plain arrays in, plain arrays out: no canvas, no assets, no Math.random.
 */
import * as THREE from "three";
import { QUALITY_TIERS, type RaidQuality } from "./quality3d";

export type SurfaceKind = "sandstone" | "granite" | "plaster" | "terracotta" | "teak" | "brass" | "ground";

export interface SurfaceSpec {
  /** Texture width and height at full resolution. */
  size: number;
  /** World units one repeat covers. UVs are in world units, so every wall shows blocks of the same size. */
  tile: number;
  normalScale: number;
  seed: number;
}

export const SURFACES: Record<SurfaceKind, SurfaceSpec> = {
  sandstone: { size: 1024, tile: 2, normalScale: 0.75, seed: 11 },
  granite: { size: 512, tile: 2, normalScale: 0.7, seed: 23 },
  plaster: { size: 512, tile: 2, normalScale: 0.6, seed: 37 },
  terracotta: { size: 512, tile: 1.2, normalScale: 0.75, seed: 41 },
  teak: { size: 512, tile: 1, normalScale: 0.65, seed: 53 },
  brass: { size: 512, tile: 1, normalScale: 0.35, seed: 67 },
  ground: { size: 1024, tile: 6, normalScale: 0.7, seed: 79 },
};

export const SURFACE_KINDS = Object.keys(SURFACES) as SurfaceKind[];

// --- Noise -------------------------------------------------------------------------------------------

/** Deterministic hash of a lattice point, in [0, 1). */
export function hash01(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function ramp(lo: number, hi: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Smooth noise at a world point, in [0, 1). Does not repeat, so it breaks up the tiling of the textures. */
export function worldNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = ramp(0, 1, x - ix);
  const fz = ramp(0, 1, z - iz);
  const near = mix(hash01(ix, iz, seed), hash01(ix + 1, iz, seed), fx);
  const far = mix(hash01(ix, iz + 1, seed), hash01(ix + 1, iz + 1, seed), fx);
  return mix(near, far, fz);
}

/** n×n value noise in [0, 1) whose lattice wraps, so its left edge continues its right and its top its bottom. */
function tiledNoise(n: number, cellsX: number, cellsY: number, seed: number): Float32Array {
  const cx = Math.min(cellsX, n);
  const cy = Math.min(cellsY, n);
  const lattice = new Float32Array(cx * cy);
  for (let y = 0; y < cy; y++) for (let x = 0; x < cx; x++) lattice[y * cx + x] = hash01(x, y, seed);
  const x0 = new Int32Array(n);
  const x1 = new Int32Array(n);
  const wx = new Float32Array(n);
  for (let x = 0; x < n; x++) {
    const t = (x * cx) / n;
    x0[x] = Math.floor(t);
    x1[x] = (x0[x] + 1) % cx;
    wx[x] = ramp(0, 1, t - x0[x]);
  }
  const out = new Float32Array(n * n);
  for (let y = 0; y < n; y++) {
    const t = (y * cy) / n;
    const iy = Math.floor(t);
    const wy = ramp(0, 1, t - iy);
    const a = iy * cx;
    const b = ((iy + 1) % cy) * cx;
    for (let x = 0; x < n; x++) {
      const top = lattice[a + x0[x]] + (lattice[a + x1[x]] - lattice[a + x0[x]]) * wx[x];
      const low = lattice[b + x0[x]] + (lattice[b + x1[x]] - lattice[b + x0[x]]) * wx[x];
      out[y * n + x] = top + (low - top) * wy;
    }
  }
  return out;
}

/** Octaves of tiledNoise, each twice as fine and half as strong. */
function fractal(n: number, cells: number, octaves: number, seed: number): Float32Array {
  const out = new Float32Array(n * n);
  const total = 2 - Math.pow(2, 1 - octaves);
  for (let o = 0, amp = 1 / total; o < octaves; o++, amp /= 2) {
    const layer = tiledNoise(n, cells << o, cells << o, seed + o * 101);
    for (let i = 0; i < out.length; i++) out[i] += layer[i] * amp;
  }
  return out;
}

// --- Painting ----------------------------------------------------------------------------------------

/** One texel of a surface before it is encoded. */
interface Texel {
  /** Relief, in world units. */
  height: number;
  /** Linear brightness the material colour is multiplied by. Kept near 0.9 so palettes stay true. */
  tone: number;
  /** Shift toward ochre (positive) or cool grey (negative). */
  warm: number;
  /** Multiplies the material's roughness. */
  rough: number;
}

type Painter = (n: number, seed: number) => (u: number, v: number, i: number, out: Texel) => void;

const PAINTERS: Record<SurfaceKind, Painter> = {
  /** Coursed ashlar: 8 courses of 4 blocks, some split in two, each course shifted. */
  sandstone: (n, seed) => {
    const grain = fractal(n, 64, 3, seed + 1);
    const mottle = fractal(n, 4, 3, seed + 2);
    const pits = tiledNoise(n, 96, 96, seed + 3);
    const wobble = tiledNoise(n, 24, 24, seed + 4);
    return (u, v, i, out) => {
      const row = Math.floor(v * 8);
      const fv = v * 8 - row;
      const across = u * 4 + hash01(row, 0, seed);
      const col = Math.floor(across) % 4;
      let fu = across - Math.floor(across);
      let id = col * 2;
      let width = 0.5;
      if (hash01(col, row, seed + 5) < 0.3) {
        width = 0.25;
        id += fu < 0.5 ? 0 : 1;
        fu = (fu * 2) % 1;
      }
      const edge = Math.min(Math.min(fu, 1 - fu) * width, Math.min(fv, 1 - fv) * 0.25) + (wobble[i] - 0.5) * 0.012;
      const face = ramp(0.005, 0.03, edge);
      const pit = ramp(0.78, 0.93, pits[i]) * face;
      const block = hash01(id, row, seed + 6);
      out.height = face * (0.018 + block * 0.006 + (fu - 0.5) * (hash01(id, row, seed + 7) - 0.5) * 0.012) + grain[i] * 0.006 - pit * 0.007;
      out.tone = mix(0.52, 0.9 + (block - 0.5) * 0.16, face) * (1 + (grain[i] - 0.5) * 0.2 + (mottle[i] - 0.5) * 0.16) - pit * 0.12;
      out.warm = (hash01(id, row, seed + 8) - 0.5) * 0.18 + (mottle[i] - 0.5) * 0.12;
      out.rough = mix(1, 0.91 + (grain[i] - 0.5) * 0.12, face);
    };
  },

  /** Heavy chiselled blocks with dark and pale mineral specks. */
  granite: (n, seed) => {
    const chisel = tiledNoise(n, 36, 36, seed + 1);
    const chips = tiledNoise(n, 90, 90, seed + 2);
    const speck = tiledNoise(n, 256, 256, seed + 3);
    const mottle = fractal(n, 5, 3, seed + 4);
    return (u, v, i, out) => {
      const row = Math.floor(v * 5);
      const fv = v * 5 - row;
      const across = u * 4 + hash01(row, 1, seed);
      const col = Math.floor(across) % 4;
      const fu = across - Math.floor(across);
      const edge = Math.min(Math.min(fu, 1 - fu) * 0.5, Math.min(fv, 1 - fv) * 0.4) + (chips[i] - 0.5) * 0.02;
      const face = ramp(0.006, 0.045, edge);
      const facet = Math.abs(chisel[i] - 0.5) * 2;
      const dark = 1 - ramp(0.14, 0.32, speck[i]);
      const pale = ramp(0.74, 0.9, speck[i]);
      out.height = face * 0.028 + facet * 0.014 + chips[i] * 0.008;
      out.tone = mix(0.55, 0.88 + (hash01(col, row, seed + 5) - 0.5) * 0.14, face) * (1 + (mottle[i] - 0.5) * 0.2) - dark * 0.2 + pale * 0.12;
      out.warm = (hash01(col, row, seed + 6) - 0.5) * 0.08;
      out.rough = 0.95 - pale * 0.12 + (chips[i] - 0.5) * 0.06;
    };
  },

  /** Troweled lime wash with a few hairline cracks. */
  plaster: (n, seed) => {
    const sweep = tiledNoise(n, 5, 14, seed + 1);
    const strokes = tiledNoise(n, 11, 28, seed + 2);
    const grit = tiledNoise(n, 200, 200, seed + 3);
    const mottle = fractal(n, 4, 4, seed + 4);
    const veins = fractal(n, 5, 4, seed + 5);
    const where = tiledNoise(n, 4, 4, seed + 6);
    return (_u, _v, i, out) => {
      const crack = (1 - ramp(0.002, 0.012, Math.abs(veins[i] - 0.5))) * ramp(0.5, 0.7, where[i]);
      out.height = sweep[i] * 0.014 + strokes[i] * 0.008 + grit[i] * 0.0012 - crack * 0.006;
      out.tone = 0.91 + (mottle[i] - 0.5) * 0.24 + (grit[i] - 0.5) * 0.05 - crack * 0.24;
      out.warm = (mottle[i] - 0.4) * 0.16;
      out.rough = 0.92 + (strokes[i] - 0.5) * 0.12;
    };
  },

  /** Courses of half-round clay tiles, each course lapping over the one below. */
  terracotta: (n, seed) => {
    const grain = fractal(n, 48, 3, seed + 1);
    const mottle = fractal(n, 4, 3, seed + 2);
    return (u, v, i, out) => {
      const row = Math.floor(v * 6);
      const fv = v * 6 - row;
      const col = Math.floor(u * 8);
      const t = (u * 8 - col) * 2 - 1;
      const dome = Math.sqrt(1 - t * t * 0.96);
      // Thickest just above the lower edge, thinning upward until the next course covers it.
      const lap = fv < 0.1 ? ramp(0, 0.1, fv) : 1 - (fv - 0.1) / 0.9;
      out.height = dome * 0.026 + lap * 0.02 + grain[i] * 0.003;
      out.tone = (0.95 + (hash01(col, row, seed + 3) - 0.5) * 0.2) * (0.74 + 0.26 * dome) * (1 + (grain[i] - 0.5) * 0.2 + (mottle[i] - 0.5) * 0.14)
        - ramp(0.84, 1, fv) * 0.28;
      out.warm = (hash01(col, row, seed + 4) - 0.5) * 0.18;
      out.rough = 0.92 + (grain[i] - 0.5) * 0.14;
    };
  },

  /** Four planks with the grain along V, crossed by one faint iron strap with a stud in each plank. */
  teak: (n, seed) => {
    const fibre = tiledNoise(n, 128, 5, seed + 1);
    const figure = tiledNoise(n, 28, 3, seed + 2);
    const wear = fractal(n, 5, 3, seed + 3);
    return (u, v, i, out) => {
      const plank = Math.floor(u * 4);
      const fu = u * 4 - plank;
      const board = ramp(0.003, 0.012, Math.min(fu, 1 - fu) * 0.25);
      const strap = ramp(0.06, 0.07, 0.13 - Math.abs(v - 0.5));
      const stud = strap * (1 - ramp(0.014, 0.022, Math.hypot((fu - 0.5) * 0.25, v - 0.5)));
      out.height = board * 0.01 + fibre[i] * 0.0022 + figure[i] * 0.003 + strap * 0.003 + stud * 0.007;
      out.tone = mix(0.45, 0.9 + (hash01(plank, 0, seed + 4) - 0.5) * 0.16, board)
        * (1 + (fibre[i] - 0.5) * 0.26 + (figure[i] - 0.5) * 0.22 + (wear[i] - 0.5) * 0.12) * (1 - strap * 0.16) + stud * 0.1;
      out.warm = (figure[i] - 0.5) * 0.12 - strap * 0.08;
      out.rough = 0.93 + (fibre[i] - 0.5) * 0.12 - strap * 0.12;
    };
  },

  /** Hammered, brushed metal. Relief stays tiny so the sky still reads in it; the patina shows as roughness. */
  brass: (n, seed) => {
    const hammer = tiledNoise(n, 18, 18, seed + 1);
    const brush = tiledNoise(n, 6, 200, seed + 2);
    const scratches = tiledNoise(n, 14, 256, seed + 3);
    const age = fractal(n, 5, 4, seed + 4);
    return (_u, _v, i, out) => {
      const patina = ramp(0.5, 0.72, age[i]);
      const scratch = ramp(0.82, 0.96, scratches[i]);
      out.height = hammer[i] * 0.0035 + brush[i] * 0.0002 - scratch * 0.0004;
      out.tone = 0.95 + (brush[i] - 0.5) * 0.06 - patina * 0.14;
      out.warm = -patina * 0.06;
      out.rough = Math.max(0.56, 0.66 + (brush[i] - 0.5) * 0.14 + patina * 0.24 + scratch * 0.06);
    };
  },

  /** Packed dusty soil: soft ruts, grit, scattered pebbles, dry cracks and thin worn grass. */
  ground: (n, seed) => {
    const soil = fractal(n, 6, 5, seed + 1);
    const grit = tiledNoise(n, 360, 360, seed + 2);
    const ruts = tiledNoise(n, 4, 15, seed + 3);
    const veins = fractal(n, 9, 3, seed + 4);
    const cover = fractal(n, 8, 3, seed + 5);
    const blades = tiledNoise(n, 300, 110, seed + 6);
    return (u, v, i, out) => {
      const px = Math.floor(u * 64);
      const py = Math.floor(v * 64);
      let pebble = 0;
      if (hash01(px, py, seed + 7) < 0.3) {
        // Held inside its own cell, so no neighbours need checking.
        const r = 0.1 + hash01(px, py, seed + 8) * 0.18;
        const dx = u * 64 - px - 0.3 - 0.4 * hash01(px, py, seed + 9);
        const dy = v * 64 - py - 0.3 - 0.4 * hash01(px, py, seed + 10);
        pebble = Math.sqrt(Math.max(0, 1 - (dx * dx + dy * dy) / (r * r)));
      }
      const grass = ramp(0.5, 0.64, cover[i]);
      const crack = (1 - ramp(0.004, 0.02, Math.abs(veins[i] - 0.5))) * (1 - grass);
      out.height = ruts[i] * 0.05 + soil[i] * 0.05 + grit[i] * 0.005 + pebble * 0.014 + blades[i] * grass * 0.012 - crack * 0.012;
      out.tone = 0.87 + (soil[i] - 0.5) * 0.36 + (grit[i] - 0.5) * 0.14 + pebble * 0.08 - crack * 0.22 - grass * (0.04 + blades[i] * 0.16);
      out.warm = 0.14 + (soil[i] - 0.5) * 0.3 - grass * 0.14 - pebble * 0.08;
      out.rough = 0.95 + (grit[i] - 0.5) * 0.08 - pebble * 0.06;
    };
  },
};

/** Linear 0..1 to an sRGB byte. */
const SRGB = Uint8Array.from({ length: 1025 }, (_, i) => {
  const c = i / 1024;
  return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055));
});

function srgbByte(linear: number): number {
  return SRGB[Math.round(Math.min(1, Math.max(0, linear)) * 1024)];
}

function unitByte(v: number): number {
  return Math.round(Math.min(1, Math.max(0, v)) * 255);
}

/** RGBA pixels of one surface. `resolution` shrinks the image; the pattern and its relief stay the same. */
export function paintSurface(kind: SurfaceKind, resolution = 1) {
  const { size, tile, seed } = SURFACES[kind];
  const n = Math.max(16, Math.round(size * resolution));
  const paint = PAINTERS[kind](n, seed);
  const albedo = new Uint8Array(n * n * 4);
  const normal = new Uint8Array(n * n * 4);
  const rough = new Uint8Array(n * n * 4);
  const height = new Float32Array(n * n);
  const t: Texel = { height: 0, tone: 1, warm: 0, rough: 1 };
  let roughSum = 0;
  for (let y = 0, i = 0; y < n; y++) {
    for (let x = 0; x < n; x++, i++) {
      paint(x / n, y / n, i, t);
      const o = i * 4;
      height[i] = t.height;
      albedo[o] = srgbByte(t.tone * (1 + t.warm * 0.35));
      albedo[o + 1] = srgbByte(t.tone);
      albedo[o + 2] = srgbByte(t.tone * (1 - t.warm));
      albedo[o + 3] = 255;
      // Three.js reads roughness from green; red and blue stay full so the image is neutral as AO or metalness.
      rough[o] = 255;
      rough[o + 1] = unitByte(t.rough);
      rough[o + 2] = 255;
      rough[o + 3] = 255;
      roughSum += rough[o + 1];
    }
  }
  // Rows run up V, so +row is +Y in tangent space.
  const perUnit = n / (2 * tile);
  for (let y = 0; y < n; y++) {
    const up = ((y + 1) % n) * n;
    const down = ((y + n - 1) % n) * n;
    for (let x = 0; x < n; x++) {
      const nx = (height[y * n + ((x + n - 1) % n)] - height[y * n + ((x + 1) % n)]) * perUnit;
      const ny = (height[down + x] - height[up + x]) * perUnit;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const o = (y * n + x) * 4;
      normal[o] = unitByte(nx * inv * 0.5 + 0.5);
      normal[o + 1] = unitByte(ny * inv * 0.5 + 0.5);
      normal[o + 2] = unitByte(inv * 0.5 + 0.5);
      normal[o + 3] = 255;
    }
  }
  return { size: n, albedo, normal, rough, roughMean: roughSum / (n * n * 255) };
}

// --- Textures and materials --------------------------------------------------------------------------

export interface SurfaceSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  /** Average of the roughness map, standing in for it where the tier drops it. */
  roughMean: number;
}

function createSet(kind: SurfaceKind, resolution: number, anisotropy: number): SurfaceSet {
  const px = paintSurface(kind, resolution);
  const texture = (data: typeof px.albedo, name: string, colorSpace: THREE.ColorSpace): THREE.DataTexture => {
    const tex = new THREE.DataTexture(data, px.size, px.size, THREE.RGBAFormat, THREE.UnsignedByteType);
    tex.name = `${kind}-${name}`;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.colorSpace = colorSpace;
    tex.anisotropy = anisotropy;
    tex.repeat.setScalar(1 / SURFACES[kind].tile);
    tex.needsUpdate = true;
    return tex;
  };
  return {
    map: texture(px.albedo, "map", THREE.SRGBColorSpace),
    normalMap: texture(px.normal, "normal", THREE.NoColorSpace),
    roughnessMap: texture(px.rough, "roughness", THREE.NoColorSpace),
    roughMean: px.roughMean,
  };
}

/** The view's surface textures, painted once, and the materials wearing them. */
export class RaidSurfaces {
  readonly sets: Record<SurfaceKind, SurfaceSet>;
  private worn: { mat: THREE.MeshStandardMaterial; kind: SurfaceKind; roughness: number }[] = [];

  /** Resolution follows the starting tier and is then kept: stepping down must not repaint in mid-battle. */
  constructor(private quality: RaidQuality, private maxAnisotropy = 1, resolution = QUALITY_TIERS[quality].surfaceResolution) {
    const anisotropy = this.anisotropy;
    this.sets = Object.fromEntries(SURFACE_KINDS.map((k) => [k, createSet(k, resolution, anisotropy)])) as Record<SurfaceKind, SurfaceSet>;
  }

  get anisotropy(): number {
    return Math.max(1, Math.min(QUALITY_TIERS[this.quality].surfaceAnisotropy, this.maxAnisotropy));
  }

  get textures(): THREE.Texture[] {
    return SURFACE_KINDS.flatMap((k) => [this.sets[k].map, this.sets[k].normalMap, this.sets[k].roughnessMap]);
  }

  /** Put a surface on a material. The material's own roughness is what the roughness map multiplies. */
  apply(mat: THREE.MeshStandardMaterial, kind: SurfaceKind): void {
    const entry = { mat, kind, roughness: mat.roughness };
    this.worn.push(entry);
    this.fit(entry);
  }

  private fit({ mat, kind, roughness }: { mat: THREE.MeshStandardMaterial; kind: SurfaceKind; roughness: number }): void {
    const tier = QUALITY_TIERS[this.quality];
    const set = this.sets[kind];
    mat.map = set.map;
    // A bound normal map costs screen-space derivatives and a tangent frame on every fragment, even at scale 0,
    // so a tier without relief must unbind it. The low tier reads only the albedo.
    const useNormal = tier.surfaceNormal > 0;
    mat.normalMap = useNormal ? set.normalMap : null;
    mat.normalScale.setScalar(useNormal ? SURFACES[kind].normalScale * tier.surfaceNormal : 0);
    const mapped = tier.matteRoughnessMaps;
    mat.roughnessMap = mapped ? set.roughnessMap : null;
    mat.roughness = mapped ? roughness : roughness * set.roughMean;
    mat.needsUpdate = true;
  }

  setQuality(q: RaidQuality): void {
    if (q === this.quality) return;
    this.quality = q;
    const anisotropy = this.anisotropy;
    for (const tex of this.textures) {
      if (tex.anisotropy === anisotropy) continue;
      tex.anisotropy = anisotropy;
      tex.needsUpdate = true; // sampler settings are only sent along with an upload
    }
    for (const entry of this.worn) this.fit(entry);
  }

  dispose(): void {
    for (const { mat } of this.worn) {
      mat.map = null;
      mat.normalMap = null;
      mat.roughnessMap = null;
    }
    this.worn.length = 0;
    for (const tex of this.textures) tex.dispose();
  }
}

// --- Geometry ----------------------------------------------------------------------------------------

/** Heights at which a wall gets a ring of vertices: enough to carry the shading, plus a thin lip for edge wear. */
export function shadingRows(h: number): number[] {
  if (h < 0.2) return [0, h];
  const lip = 0.05;
  const steps = Math.ceil((h - lip) / 0.35);
  const rows = Array.from({ length: steps + 1 }, (_, i) => ((h - lip) * i) / steps);
  rows.push(h);
  return rows;
}

/** Move evenly spaced vertex rows to the given heights, keeping a straight taper straight. */
function placeRows(geo: THREE.BufferGeometry, h: number, rows: number[], top: number, bottom: number): THREE.BufferGeometry {
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const radius = (t: number): number => mix(bottom, top, t);
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / h + 0.5;
    const to = rows[Math.round(t * (rows.length - 1))] / h;
    const k = radius(t) > 1e-6 ? radius(to) / radius(t) : 1;
    pos.setXYZ(i, pos.getX(i) * k, (to - 0.5) * h, pos.getZ(i) * k);
  }
  return geo;
}

/** A centred box with the vertex rows of `shadingRows`. */
export function shadedBox(w: number, h: number, d: number): THREE.BufferGeometry {
  const rows = shadingRows(h);
  return placeRows(new THREE.BoxGeometry(w, h, d, 1, rows.length - 1, 1), h, rows, 1, 1);
}

/** A centred cylinder with the vertex rows of `shadingRows`. */
export function shadedCylinder(rt: number, rb: number, h: number, seg: number): THREE.BufferGeometry {
  const rows = shadingRows(h);
  return placeRows(new THREE.CylinderGeometry(rt, rb, h, seg, rows.length - 1), h, rows, rt, rb);
}

function flat(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!geo.index) return geo;
  const out = geo.toNonIndexed();
  geo.dispose();
  return out;
}

/**
 * UVs in world units, projected onto each face, with V running up the face (or, with `alongGrain`, along the
 * part's longest side, as timber is cut). Returns a non-indexed geometry and frees the input if it was indexed.
 */
export function worldUVs(input: THREE.BufferGeometry, alongGrain = false): THREE.BufferGeometry {
  const geo = flat(input);
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  const X = new THREE.Vector3(1, 0, 0);
  const Y = new THREE.Vector3(0, 1, 0);
  const Z = new THREE.Vector3(0, 0, 1);
  let main = Y;
  if (alongGrain) {
    geo.computeBoundingBox();
    const size = geo.boundingBox!.getSize(new THREE.Vector3());
    main = size.y >= size.x && size.y >= size.z ? Y : size.x >= size.z ? X : Z;
  }
  const spare = main === Z ? X : Z;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  const du = new THREE.Vector3();
  const dv = new THREE.Vector3();
  for (let i = 0; i + 2 < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    n.copy(b).sub(a).cross(du.copy(c).sub(a));
    if (n.lengthSq() < 1e-14) n.copy(Y);
    n.normalize();
    const ref = Math.abs(n.dot(main)) > 0.8 ? spare : main;
    dv.copy(ref).addScaledVector(n, -n.dot(ref)).normalize();
    du.copy(dv).cross(n);
    for (const [k, p] of [[i, a], [i + 1, b], [i + 2, c]] as const) {
      uv[k * 2] = p.dot(du);
      uv[k * 2 + 1] = p.dot(dv);
    }
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return geo;
}

/**
 * World-unit UVs that run unbroken round a cylinder or dome. `around` is snapped to a quarter of a tile, the
 * width of a block, so the joint where the texture meets itself lines up. Flat ends are projected from above.
 */
export function wrappedUVs(input: THREE.BufferGeometry, around: number, up: number, tile: number, flatEnds: boolean): THREE.BufferGeometry {
  const geo = flat(input);
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const nor = geo.getAttribute("normal") as THREE.BufferAttribute;
  const uv = geo.getAttribute("uv") as THREE.BufferAttribute;
  const quarter = tile / 4;
  const span = Math.max(1, Math.round(around / quarter)) * quarter;
  for (let i = 0; i < pos.count; i++) {
    if (flatEnds && Math.abs(nor.getY(i)) > 0.999) uv.setXY(i, pos.getX(i), pos.getZ(i));
    else uv.setXY(i, uv.getX(i) * span, uv.getY(i) * up);
  }
  return geo;
}

/** A material with vertexColors draws black on a geometry without colours, so give it white ones. */
export function ensureColors(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!geo.getAttribute("color")) {
    const count = geo.getAttribute("position").count;
    geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  }
  return geo;
}

// --- Shading baked into vertex colours ---------------------------------------------------------------

const CONTACT_REACH = 1.1;
const EAVE_REACH = 0.4;
const SEAT_REACH = 0.35;

/** How much light the earth blocks from a wall at this height: strongest at the foot, gone at CONTACT_REACH. */
export function groundOcclusion(y: number): number {
  return 0.46 * (1 - ramp(0, CONTACT_REACH, y));
}

export interface SootSource {
  x: number;
  y: number;
  z: number;
  radius: number;
  strength: number;
}

export interface ShadingOptions {
  /** Bounds of every part of the building; they shade each other. */
  parts?: THREE.Box3[];
  /** Bounds of the part this geometry is, as listed in `parts`. */
  self?: THREE.Box3;
  soot?: SootSource[];
  /** False for pieces that do not stand on the earth, such as a cannon on its pivot. */
  grounded?: boolean;
  /** Burnish faces turned to the sky, as handling does to brass. */
  metal?: boolean;
}

/** Write contact shadow, eave shadow, edge wear and soot into the geometry's `color` attribute. */
export function bakeShading(geo: THREE.BufferGeometry, opts: ShadingOptions = {}): THREE.BufferGeometry {
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const nor = geo.getAttribute("normal") as THREE.BufferAttribute;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const self = opts.self ?? geo.boundingBox!;
  const thick = self.max.y - self.min.y > 0.1;
  const color = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = nor.getY(i);
    let covered = 0;
    let seated = 0;
    for (const p of opts.parts ?? []) {
      if (p === self || x < p.min.x - 0.03 || x > p.max.x + 0.03 || z < p.min.z - 0.03 || z > p.max.z + 0.03) continue;
      const above = p.min.y - y;
      if (above > -0.02 && above < EAVE_REACH) covered = Math.max(covered, 0.42 * (1 - Math.max(0, above) / EAVE_REACH));
      const below = y - p.max.y;
      if (ny < 0.7 && below > -0.1 && below < SEAT_REACH) seated = Math.max(seated, 0.32 * (1 - Math.max(0, below) / SEAT_REACH));
    }
    let light = 1 - Math.max(covered, seated);
    // Open upward faces see the whole sky, so the earth shades them less.
    if (opts.grounded !== false) light *= 1 - groundOcclusion(y) * (ny > 0.7 ? 0.45 : 1);
    if (opts.metal) light *= 1 + 0.12 * Math.max(0, ny);
    const worn = thick && covered < 0.05 && y > self.max.y - 0.012 ? 0.1 : 0;
    let r = light * (1 + worn);
    let g = light * (1 + worn);
    let b = light * (1 + worn * 0.8);
    for (const s of opts.soot ?? []) {
      const k = s.strength * (1 - ramp(s.radius * 0.25, s.radius, Math.hypot(x - s.x, y - s.y, z - s.z)));
      r *= mix(1, 0.24, k);
      g *= mix(1, 0.22, k);
      b *= mix(1, 0.21, k);
    }
    color[i * 3] = r;
    color[i * 3 + 1] = g;
    color[i * 3 + 2] = b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(color, 3));
  return geo;
}

/** A building's own colour cast: every channel within 8% of neutral, always the same for the same building. */
export function buildingTint(id: number, x: number, y: number): [number, number, number] {
  const seed = Math.imul(id + 1, 7919);
  const value = (hash01(x, y, seed) - 0.5) * 0.1;
  const warm = (hash01(x, y, seed + 1) - 0.5) * 0.1;
  return [1 + value + warm * 0.5, 1 + value, 1 + value - warm * 0.6];
}

const MOSS = { normal: [0.62, 0.72, 0.48], lanka: [0.5, 0.64, 0.5] } as const;

/** Fold damp, mossy stone into a colour: `amount` 0 leaves it alone, 1 is a wall standing in water. */
export function dampen(rgb: [number, number, number], amount: number, lanka: boolean): void {
  const moss = lanka ? MOSS.lanka : MOSS.normal;
  for (let c = 0; c < 3; c++) rgb[c] *= mix(1, moss[c], amount);
}

export interface BuildingFinish {
  id: number;
  x: number;
  y: number;
  lanka: boolean;
  /** How strongly the building's tint shows on this material. */
  tint: number;
  /** Damp at the foot of the wall, 0 to 1. */
  damp: number;
}

/**
 * One building's own copy of a template part: tint and damp multiplied into the baked colours, and the texture
 * shifted by whole blocks so that neighbours do not match. The material stays shared.
 */
export function finishPart(template: THREE.BufferGeometry, f: BuildingFinish): THREE.BufferGeometry {
  const geo = ensureColors(template.clone());
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const color = geo.getAttribute("color") as THREE.BufferAttribute;
  const uv = geo.getAttribute("uv") as THREE.BufferAttribute | undefined;
  const tint = buildingTint(f.id, f.x, f.y).map((c) => mix(1, c, f.tint));
  const shiftU = Math.floor(hash01(f.x, f.y, f.id + 301) * 4) * 0.5;
  const shiftV = Math.floor(hash01(f.x, f.y, f.id + 302) * 8) * 0.25;
  const rgb: [number, number, number] = [1, 1, 1];
  for (let i = 0; i < pos.count; i++) {
    rgb[0] = color.getX(i) * tint[0];
    rgb[1] = color.getY(i) * tint[1];
    rgb[2] = color.getZ(i) * tint[2];
    const y = pos.getY(i);
    if (f.damp > 0 && y < 0.7) {
      const reach = 0.4 + 0.3 * worldNoise((f.x + pos.getX(i)) * 1.7, (f.y + pos.getZ(i)) * 1.7, 401);
      dampen(rgb, f.damp * (1 - ramp(0.04, reach, y)), f.lanka);
    }
    color.setXYZ(i, rgb[0], rgb[1], rgb[2]);
    uv?.setXY(i, uv.getX(i) + shiftU, uv.getY(i) + shiftV);
  }
  return geo;
}

// --- Ground ------------------------------------------------------------------------------------------

export interface Footprint {
  x: number;
  y: number;
  size: number;
}

export interface GroundScene {
  lanka: boolean;
  buildings: Footprint[];
  cannons: Footprint[];
  water: Footprint[];
}

/** Distance from a point to the nearest footprint; Infinity when there is none. */
function closest(list: Footprint[], x: number, z: number): number {
  let best = Infinity;
  for (const f of list) {
    const dx = Math.max(f.x - x, 0, x - f.x - f.size);
    const dz = Math.max(f.y - z, 0, z - f.y - f.size);
    best = Math.min(best, dx * dx + dz * dz);
  }
  return Math.sqrt(best);
}

/** Colour multiplier of the earth at a world point: drifting dust, contact shadow, scorched and damp ground. */
export function groundShade(x: number, z: number, scene: GroundScene, rgb: [number, number, number]): void {
  const drift = worldNoise(x / 5.3, z / 5.3, 501) - 0.5;
  const patch = worldNoise(x / 1.7, z / 1.7, 502) - 0.5;
  const dust = worldNoise(x / 3.1 + 40, z / 3.1, 503);
  const light = (1 + drift * 0.26 + patch * 0.16) * (1 - 0.42 * (1 - ramp(0, 0.6, closest(scene.buildings, x, z))));
  const scorch = 0.4 * (1 - ramp(0.1, 1.2, closest(scene.cannons, x, z)));
  const base = light * mix(1, 0.4, scorch);
  rgb[0] = base * (1 + dust * 0.18);
  rgb[1] = base;
  rgb[2] = base * (1 - dust * 0.12);
  dampen(rgb, 0.85 * (1 - ramp(0, 0.7, closest(scene.water, x, z))), scene.lanka);
}

/** Put world-unit UVs and `groundShade` on a level, world-placed geometry. */
export function shadeGround(geo: THREE.BufferGeometry, scene: GroundScene): THREE.BufferGeometry {
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const uv = new Float32Array(pos.count * 2);
  const color = new Float32Array(pos.count * 3);
  const rgb: [number, number, number] = [1, 1, 1];
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i);
    uv[i * 2 + 1] = pos.getZ(i);
    groundShade(pos.getX(i), pos.getZ(i), scene, rgb);
    color.set(rgb, i * 3);
  }
  geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.BufferAttribute(color, 3));
  return geo;
}

/**
 * The battlefield as one unbroken sheet, so the soil runs on from tile to tile. Each tile has its own 3×3
 * vertices: colours change crisply at tile edges, while the shading flows across them.
 */
export function buildField(grid: number, tileAt: (x: number, y: number) => { color: number; height: number; shaded: boolean }, scene: GroundScene): THREE.BufferGeometry {
  const tiles = grid * grid;
  const pos = new Float32Array(tiles * 27);
  const nor = new Float32Array(tiles * 27);
  const own = new Float32Array(tiles * 27);
  const plain = new Uint8Array(tiles);
  const index = new Uint32Array(tiles * 24);
  const c = new THREE.Color();
  let v = 0;
  let k = 0;
  for (let y = 0; y < grid; y++) {
    for (let x = 0; x < grid; x++) {
      const tile = tileAt(x, y);
      c.setHex(tile.color);
      plain[y * grid + x] = tile.shaded ? 0 : 1;
      const first = v;
      for (let j = 0; j < 3; j++) {
        for (let i = 0; i < 3; i++, v++) {
          pos.set([x + i / 2, tile.height, y + j / 2], v * 3);
          nor[v * 3 + 1] = 1;
          own.set([c.r, c.g, c.b], v * 3);
        }
      }
      for (let j = 0; j < 2; j++) {
        for (let i = 0; i < 2; i++, k += 6) {
          const a = first + j * 3 + i;
          index.set([a, a + 3, a + 4, a, a + 4, a + 1], k);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  shadeGround(geo, scene);
  const color = geo.getAttribute("color") as THREE.BufferAttribute;
  for (let i = 0; i < v; i++) {
    const shade = plain[Math.floor(i / 9)] === 0;
    color.setXYZ(
      i,
      own[i * 3] * (shade ? color.getX(i) : 1),
      own[i * 3 + 1] * (shade ? color.getY(i) : 1),
      own[i * 3 + 2] * (shade ? color.getZ(i) : 1),
    );
  }
  return geo;
}
