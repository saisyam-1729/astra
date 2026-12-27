/**
 * Radiance rules for the 3D raid view while its picture goes through post-processing (post3d.ts).
 *
 * There the scene is drawn as linear light and tone mapped once, at the very end. Two things follow:
 * - Bloom picks out whatever is brighter than BLOOM_THRESHOLD, so each material says which side of it it is on.
 *   Ordinary surfaces are held under it whatever the sun does; fire, astras and glints on gold may pass it.
 * - Colours that are meant to skip tone mapping (sky, haze, hills, fog) no longer can. They are put through the
 *   inverse of the tone curve first, so that the final pass brings them back to exactly what was painted.
 *
 * Every rule hangs on one uniform, `post`. At 0, when drawing straight to the canvas, shaders act as if unhooked.
 */
import * as THREE from "three";

/** Linear luminance above which light blooms. */
export const BLOOM_THRESHOLD = 1.25;
/** Brightest an ordinary surface may be. */
export const MATTE_CEILING = 1.1;
/** Brightest a sun glint on gold may be: enough to bloom, not enough to blind. */
export const GLINT_CEILING = 2.4;

const GLOW_GAIN = 2.2;
const GLOW_FLOOR = 1.5;
const GLOW_CEILING = 2.4;
/** Strongest single channel of a glow. Past it the colour whitens, as hot things do. */
const GLOW_PEAK = 3.2;

type RGB = THREE.Color;

const LUMA = [0.2126, 0.7152, 0.0722] as const;

export function luminance(c: RGB): number {
  return c.r * LUMA[0] + c.g * LUMA[1] + c.b * LUMA[2];
}

/** Same as raidCap in the shader. */
export function capRadiance(c: RGB, ceiling: number): RGB {
  const l = luminance(c);
  return l > ceiling ? c.multiplyScalar(ceiling / l) : c;
}

/** Same as raidGlow in the shader. */
export function glowRadiance(c: RGB): RGB {
  const l = Math.max(luminance(c), 1e-4);
  const want = Math.min(GLOW_CEILING, Math.max(GLOW_FLOOR, l * GLOW_GAIN));
  c.multiplyScalar(Math.min(want / l, GLOW_PEAK / Math.max(c.r, c.g, c.b, 1e-4)));
  return c.addScalar(Math.max(0, want - luminance(c)));
}

// --- The tone curve and its inverse ------------------------------------------------------------------

// three.js's ACESFilmicToneMapping, row by row.
const ACES_IN = new THREE.Matrix3(0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777);
const ACES_OUT = new THREE.Matrix3(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602);
const ACES_IN_INV = ACES_IN.clone().invert();
const ACES_OUT_INV = ACES_OUT.clone().invert();
/** The curve flattens out toward white, where its inverse runs off to infinity. */
const FIT_MAX = 0.98;

const fit = (v: number): number => (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);

function unfit(y: number): number {
  const t = Math.min(FIT_MAX, Math.max(0, y));
  const a = 1 - 0.983729 * t;
  const b = 0.0245786 - 0.432951 * t;
  const c = -(0.000090537 + 0.238081 * t);
  return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
}

const vec = new THREE.Vector3();

/** three.js's ACES tone mapping, on linear colours. */
export function toneMap(c: RGB, exposure: number): RGB {
  vec.set(c.r, c.g, c.b).multiplyScalar(exposure / 0.6).applyMatrix3(ACES_IN);
  vec.set(fit(vec.x), fit(vec.y), fit(vec.z)).applyMatrix3(ACES_OUT).clampScalar(0, 1);
  return c.setRGB(vec.x, vec.y, vec.z);
}

/** The light that `toneMap` turns into this colour. */
export function inverseToneMap(c: RGB, exposure: number): RGB {
  vec.set(c.r, c.g, c.b).applyMatrix3(ACES_OUT_INV);
  vec.set(unfit(vec.x), unfit(vec.y), unfit(vec.z)).applyMatrix3(ACES_IN_INV).multiplyScalar(0.6 / exposure);
  return c.setRGB(Math.max(0, vec.x), Math.max(0, vec.y), Math.max(0, vec.z));
}

// --- Shader side -------------------------------------------------------------------------------------

const num = (v: number): string => v.toFixed(8);
/** Both three.js and GLSL store matrices column by column. */
const mat3 = (m: THREE.Matrix3): string => `mat3(${m.elements.map(num).join(", ")})`;

const PARS = /* glsl */ `
uniform float uRaidPost;
uniform float uRaidExposure;
uniform float uRaidGlow;
float raidLum(vec3 c) { return dot(c, vec3(${LUMA.map(num).join(", ")})); }
vec3 raidCap(vec3 c, float top) {
  float l = raidLum(c);
  return l > top ? c * (top / l) : c;
}
vec3 raidGlow(vec3 c) {
  float l = max(raidLum(c), 0.0001);
  float want = clamp(l * ${num(GLOW_GAIN)}, ${num(GLOW_FLOOR)}, ${num(GLOW_CEILING)});
  c *= min(want / l, ${num(GLOW_PEAK)} / max(max(c.r, c.g), max(c.b, 0.0001)));
  return c + max(0.0, want - raidLum(c));
}
vec3 raidUntone(vec3 c) {
  vec3 y = clamp(${mat3(ACES_OUT_INV)} * c, 0.0, ${num(FIT_MAX)});
  vec3 a = 1.0 - 0.983729 * y;
  vec3 b = 0.0245786 - 0.432951 * y;
  vec3 k = -(0.000090537 + 0.238081 * y);
  vec3 v = (-b + sqrt(b * b - 4.0 * a * k)) / (2.0 * a);
  return max(vec3(0.0), ${mat3(ACES_IN_INV)} * v) * (0.6 / uRaidExposure);
}`;

const RULES = {
  matte: `gl_FragColor.rgb = raidCap(gl_FragColor.rgb, ${num(MATTE_CEILING)});`,
  glint: `gl_FragColor.rgb = raidCap(gl_FragColor.rgb, ${num(GLINT_CEILING)});`,
  // See-through effects are made up for what they let through, until they have mostly faded.
  glow: `gl_FragColor.rgb = uRaidGlow > 0.5
      ? raidGlow(gl_FragColor.rgb) / max(gl_FragColor.a, 0.5)
      : raidCap(gl_FragColor.rgb, ${num(MATTE_CEILING)});`,
  display: "gl_FragColor.rgb = raidUntone(gl_FragColor.rgb);",
} as const;

type Uniform = { value: number };

/** The rules of one view. Call its marking methods before a material is first drawn. */
export class RaidTone {
  /** 1 while the scene is drawn for post-processing, 0 while it goes straight to the canvas. */
  readonly post: Uniform = { value: 0 };
  readonly exposure: Uniform = { value: 1 };
  private glows = new WeakMap<THREE.Material, Uniform>();

  /** An ordinary surface: never blooms. */
  matte(...mats: THREE.Material[]): void {
    for (const m of mats) this.hook(m, "matte");
  }

  /** Polished gold: blooms where it catches the sun. */
  glint(mat: THREE.Material): void {
    this.hook(mat, "glint");
  }

  /** Fire and astras: always bloom, unless switched off with setGlow. */
  glow<T extends THREE.Material>(mat: T): T {
    this.hook(mat, "glow");
    return mat;
  }

  /** Colours painted as they should appear on screen, on a material that skips tone mapping. */
  display(...mats: THREE.Material[]): void {
    for (const m of mats) this.hook(m, "display");
  }

  /** A quenched cauldron or a dormant crystal is an ordinary surface until it is lit again. */
  setGlow(mat: THREE.Material, on: boolean): void {
    const u = this.glows.get(mat);
    if (u) u.value = on ? 1 : 0;
  }

  /** Adds a rule to whatever the material's shader already does. */
  private hook(mat: THREE.Material, rule: keyof typeof RULES): void {
    const glow: Uniform = { value: 1 };
    this.glows.set(mat, glow);
    const before = mat.onBeforeCompile;
    // Read now: by default the key is the text of the hook about to be replaced.
    const key = `${mat.customProgramCacheKey()}|raid-${rule}`;
    mat.customProgramCacheKey = () => key;
    mat.onBeforeCompile = (shader, renderer) => {
      before.call(mat, shader, renderer);
      shader.uniforms.uRaidPost = this.post;
      shader.uniforms.uRaidExposure = this.exposure;
      shader.uniforms.uRaidGlow = glow;
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${PARS}`)
        .replace("#include <tonemapping_fragment>", `if (uRaidPost > 0.5) {\n    ${RULES[rule]}\n  }\n  #include <tonemapping_fragment>`);
    };
  }
}
