/**
 * ASTRA v1 — Astra Spectacle Controller.
 *
 * Drives brief, dramatic slow-motion + camera push-in beats on Supreme Astra clashes,
 * Rajmahal collapses, and Commander defeats, while automatically softening when
 * reducedMotion is enabled.
 */

export type SpectacleKind = "supreme_clash" | "rajmahal_collapse" | "commander_defeat";

export interface SpectacleBeat {
  readonly kind: SpectacleKind;
  readonly x: number;
  readonly y: number;
  readonly duration: number;
  elapsed: number;
  readonly reducedMotion: boolean;
}

export interface SpectacleSample {
  readonly active: boolean;
  readonly kind: SpectacleKind | null;
  /** Simulation time multiplier (1.0 = normal, <1.0 = slow-motion). */
  readonly timeScale: number;
  /** Camera zoom boost multiplier (1.0 = normal). */
  readonly zoomBoost: number;
  /** Subtle radial vignette intensity (0..0.45). */
  readonly vignetteAlpha: number;
  /** Target world focus coordinates. */
  readonly focusX: number;
  readonly focusY: number;
}

const BEAT_CONFIG: Record<SpectacleKind, { duration: number; minScale: number; maxZoom: number; vignette: number }> = {
  supreme_clash: { duration: 0.75, minScale: 0.30, maxZoom: 1.12, vignette: 0.36 },
  rajmahal_collapse: { duration: 0.90, minScale: 0.38, maxZoom: 1.10, vignette: 0.32 },
  commander_defeat: { duration: 0.85, minScale: 0.34, maxZoom: 1.14, vignette: 0.38 },
};

export class SpectacleController {
  private beat: SpectacleBeat | null = null;

  trigger(kind: SpectacleKind, x: number, y: number, reducedMotion: boolean): void {
    const cfg = BEAT_CONFIG[kind];
    this.beat = {
      kind,
      x,
      y,
      duration: reducedMotion ? 0.32 : cfg.duration,
      elapsed: 0,
      reducedMotion,
    };
  }

  clear(): void {
    this.beat = null;
  }

  step(realDt: number): SpectacleSample {
    if (!this.beat) {
      return { active: false, kind: null, timeScale: 1, zoomBoost: 1, vignetteAlpha: 0, focusX: 0, focusY: 0 };
    }
    this.beat.elapsed += Math.max(0, realDt);
    if (this.beat.elapsed >= this.beat.duration) {
      this.beat = null;
      return { active: false, kind: null, timeScale: 1, zoomBoost: 1, vignetteAlpha: 0, focusX: 0, focusY: 0 };
    }
    const t = this.beat.elapsed / this.beat.duration;
    // Smooth bell curve: peaks quickly (~20% in), eases back out to 0.
    const env = Math.sin(Math.pow(t, 0.7) * Math.PI);
    const cfg = BEAT_CONFIG[this.beat.kind];

    if (this.beat.reducedMotion) {
      return {
        active: true,
        kind: this.beat.kind,
        timeScale: 1,
        zoomBoost: 1,
        vignetteAlpha: env * 0.16,
        focusX: this.beat.x,
        focusY: this.beat.y,
      };
    }

    return {
      active: true,
      kind: this.beat.kind,
      timeScale: 1 - (1 - cfg.minScale) * env,
      zoomBoost: 1 + (cfg.maxZoom - 1) * env,
      vignetteAlpha: cfg.vignette * env,
      focusX: this.beat.x,
      focusY: this.beat.y,
    };
  }
}
