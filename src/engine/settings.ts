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
  /** High-contrast color-blind-safe markers for deploy zones, range rings, and stars. */
  colorblindSafe: boolean;
  /** Scales HUD labels and card typography up for readability. */
  largeText: boolean;
  /** Mirrors thumb-side controls in mobile raid/duel HUDs. */
  leftHandedHud: boolean;
  /** Enables mobile web haptic pulses (navigator.vibrate) on impacts and breaches. */
  haptics: boolean;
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
  return {
    muted: false,
    volume: 0.85,
    reducedMotion: systemPrefersReducedMotion(),
    focus: "gentle",
    autoAnswer: false,
    skipMantras: false,
    colorblindSafe: false,
    largeText: false,
    leftHandedHud: false,
    haptics: true,
  };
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
      if (typeof p.colorblindSafe === "boolean") base.colorblindSafe = p.colorblindSafe;
      if (typeof p.largeText === "boolean") base.largeText = p.largeText;
      if (typeof p.leftHandedHud === "boolean") base.leftHandedHud = p.leftHandedHud;
      if (typeof p.haptics === "boolean") base.haptics = p.haptics;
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

/** Multiplier for HUD typography when largeText accessibility mode is enabled. */
export function hudFontScale(): number {
  return settings().largeText ? 1.15 : 1;
}

/** Fires a short mobile haptic pulse when haptics are enabled and supported. */
export function triggerHaptic(pattern: number | number[]): void {
  if (!settings().haptics) return;
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(pattern);
    }
  } catch {
    /* unsupported or blocked */
  }
}
