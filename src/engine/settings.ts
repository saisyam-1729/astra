const KEY = "astra-settings-v1";

export interface Settings {
  muted: boolean;
  /** Master volume, 0..1. */
  volume: number;
  /** Tones down screen shake and full-screen flashes. */
  reducedMotion: boolean;
  /** Slows time while an enemy shaft threatens you, so there is room to draw and intercept. */
  focus: FocusLevel;
  /** Picking an astra while a shaft flies at you answers it at once (pick = tap). */
  autoAnswer: boolean;
  /** Skip pre-astra mantra invocation cut-ins automatically. */
  skipMantras: boolean;
}

export type FocusLevel = "off" | "gentle" | "strong";

/** Simulation speed while Focus is active. */
export const FOCUS_SCALE: Record<FocusLevel, number> = { off: 1, gentle: 0.55, strong: 0.35 };
export const FOCUS_ORDER: FocusLevel[] = ["off", "gentle", "strong"];

function systemPrefersReducedMotion(): boolean {
  try {
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function defaults(): Settings {
  return { muted: false, volume: 0.85, reducedMotion: systemPrefersReducedMotion(), focus: "gentle", autoAnswer: false, skipMantras: false };
}

let cache: Settings | null = null;

export function settings(): Settings {
  if (cache) return cache;
  const base = defaults();
  cache = base;
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Settings>;
      if (typeof p.muted === "boolean") base.muted = p.muted;
      if (typeof p.volume === "number" && Number.isFinite(p.volume)) base.volume = Math.max(0, Math.min(1, p.volume));
      if (typeof p.reducedMotion === "boolean") base.reducedMotion = p.reducedMotion;
      if (typeof p.autoAnswer === "boolean") base.autoAnswer = p.autoAnswer;
      if (typeof p.skipMantras === "boolean") base.skipMantras = p.skipMantras;
      if (p.focus === "off" || p.focus === "gentle" || p.focus === "strong") base.focus = p.focus;
    }
  } catch {
    /* corrupt or unavailable storage: keep defaults */
  }
  return base;
}

export function saveSettings(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings()));
  } catch {
    /* private mode */
  }
}
