/**
 * Quality tiers of the 3D raid view: which one to start on, what each one costs, and when to step down.
 * No three.js here, so all of it can be tested without a GPU.
 */
export type RaidQuality = "high" | "low";

/** How much of the scene's ambient life a tier draws; see life3d.ts. The high tier's numbers size the buffers. */
export interface LifeBudget {
  dust: number;
  embers: number;
  smoke: number;
  stones: number;
  grass: number;
  flags: number;
  torches: number;
  /** Flames drawn at once: torches, hearths and burning causeways together. */
  fires: number;
  /** Flames on each burning causeway tile, at most 3. */
  bridgeFlames: number;
  /** The moat ripples per pixel, with a second layer of water; otherwise per vertex, with one. */
  waterFine: boolean;
}

export interface QualityTier {
  /** Upper bound on the canvas pixel ratio. */
  maxPixelRatio: number;
  shadowMapSize: number;
  shadowBias: number;
  shadowNormalBias: number;
  /** The standing dust haze around the field. */
  heightHaze: boolean;
  /** Troops cast sun shadows (one extra shadow-pass draw per kind); otherwise only their soft blobs ground them. */
  troopShadows: boolean;
  /** Surface texture size, as a share of full size, when the view starts on this tier. */
  surfaceResolution: number;
  /** Upper bound on the surface textures' anisotropic filtering. */
  surfaceAnisotropy: number;
  /** Strength of the surface relief, as a share of each surface's own. At 0 the normal maps are not bound at all. */
  surfaceNormal: number;
  /** Surfaces, metal included, read a roughness map; otherwise they use its average. */
  matteRoughnessMaps: boolean;
  life: LifeBudget;
}

export const QUALITY_TIERS: Record<RaidQuality, QualityTier> = {
  high: {
    maxPixelRatio: 2, shadowMapSize: 2048, shadowBias: -0.0004, shadowNormalBias: 0.03, heightHaze: true, troopShadows: true,
    surfaceResolution: 1, surfaceAnisotropy: 4, surfaceNormal: 1, matteRoughnessMaps: true,
    life: { dust: 110, embers: 96, smoke: 64, stones: 140, grass: 420, flags: 24, torches: 24, fires: 96, bridgeFlames: 3, waterFine: true },
  },
  // Coarser shadow texels need a little more bias to stay free of acne.
  low: {
    maxPixelRatio: 1.25, shadowMapSize: 512, shadowBias: -0.0006, shadowNormalBias: 0.05, heightHaze: false, troopShadows: false,
    surfaceResolution: 0.5, surfaceAnisotropy: 1, surfaceNormal: 0, matteRoughnessMaps: false,
    life: { dust: 24, embers: 28, smoke: 16, stones: 36, grass: 90, flags: 10, torches: 8, fires: 32, bridgeFlames: 1, waterFine: false },
  },
};

export interface QualityEnv {
  /** Value of `__ASTRA_RAID_QUALITY__`. */
  override?: unknown;
  /** The page's query string. */
  search?: string;
  width: number;
  coarsePointer: boolean;
}

export interface QualityChoice {
  quality: RaidQuality;
  /** Chosen explicitly, so the automatic step-down must leave it alone. */
  pinned: boolean;
}

function asQuality(v: unknown): RaidQuality | null {
  return v === "high" || v === "low" ? v : null;
}

/** The global override wins, then `?quality=`, then the device: low on phones and touch screens, high elsewhere. */
export function chooseQuality(env: QualityEnv): QualityChoice {
  const explicit = asQuality(env.override) ?? asQuality(new URLSearchParams(env.search ?? "").get("quality"));
  if (explicit) return { quality: explicit, pinned: true };
  return { quality: env.width < 768 || env.coarsePointer ? "low" : "high", pinned: false };
}

/** `chooseQuality` for the current page. */
export function detectQuality(): QualityChoice {
  if (typeof window === "undefined") return { quality: "high", pinned: false };
  return chooseQuality({
    override: (window as Window & { __ASTRA_RAID_QUALITY__?: unknown }).__ASTRA_RAID_QUALITY__,
    search: window.location?.search,
    width: window.innerWidth,
    coarsePointer: window.matchMedia?.("(pointer: coarse)").matches ?? false,
  });
}

export function pixelRatioFor(q: RaidQuality, devicePixelRatio: number): number {
  return Math.min(devicePixelRatio || 1, QUALITY_TIERS[q].maxPixelRatio);
}

export const WARMUP_FRAMES = 25;
export const SLOW_FRAME_MS = 28;
/** How long the rolling average must stay slow before stepping down. */
export const SLOW_HOLD_MS = 1750;
const WINDOW = 45;
/** A longer gap means the view was not being drawn (hidden tab, a menu), not that a frame was slow. */
const PAUSE_MS = 1000;
/** Caps one hitch, so a single long frame cannot carry the average on its own. */
const MAX_SAMPLE_MS = 250;

/** Watches the time between frames and says, once, when the view should step down. Allocates nothing per frame. */
export class FrameGovernor {
  private samples = new Float32Array(WINDOW);
  private count = 0;
  private next = 0;
  private sum = 0;
  private warmup = WARMUP_FRAMES;
  private slowFor = 0;

  /** Start over, e.g. for a new battle whose first frames compile shaders. */
  reset(): void {
    this.count = 0;
    this.next = 0;
    this.sum = 0;
    this.warmup = WARMUP_FRAMES;
    this.slowFor = 0;
  }

  get average(): number {
    return this.count > 0 ? this.sum / this.count : 0;
  }

  /** Feed one frame time. True when the rolling average has stayed slow for the whole hold time. */
  sample(ms: number): boolean {
    if (!(ms >= 0) || ms > PAUSE_MS) return false;
    if (this.warmup > 0) {
      this.warmup--;
      return false;
    }
    const v = Math.min(ms, MAX_SAMPLE_MS);
    if (this.count === WINDOW) this.sum -= this.samples[this.next];
    else this.count++;
    this.samples[this.next] = v;
    this.sum += this.samples[this.next];
    this.next = (this.next + 1) % WINDOW;
    this.slowFor = this.average > SLOW_FRAME_MS ? this.slowFor + v : 0;
    return this.slowFor >= SLOW_HOLD_MS;
  }
}
