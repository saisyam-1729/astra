/**
 * ASTRA v1 — Stage 3 FTUE State Machine, Progressive Disclosure & Campaign Hub Objective Engine.
 *
 * Driven directly from shared/v1/unlock_schedule.json so Web and Godot share identical
 * onboarding steps, unlock pacing, contextual hints, and unified next-objective logic.
 */
import unlockSchedule from "../../shared/v1/unlock_schedule.json";

export type FtuePillar = "duel" | "raid" | "bridge";

export type FtueStepId =
  | "first_duel_aim"
  | "first_duel_counter"
  | "first_raid_deploy"
  | "first_raid_hero"
  | "first_breach_duel";

export interface FtueStepDef {
  readonly step: number;
  readonly id: FtueStepId;
  readonly pillar: FtuePillar;
  readonly teach: string;
  readonly headline: string;
  readonly detail: string;
  readonly cta: string;
}

export interface FtueState {
  completedSteps: FtueStepId[];
  dismissedHints: string[];
  skipped: boolean;
}

export type ContextualHintId =
  | "burning_bridge"
  | "peetha_turret"
  | "warded_tower"
  | "mandir_heal"
  | "focus_intercept"
  | "rally_focus";

export interface ContextualHintDef {
  readonly id: ContextualHintId;
  readonly title: string;
  readonly text: string;
  readonly pillar: FtuePillar;
}

const STEP_COPY: Record<FtueStepId, { headline: string; detail: string; cta: string }> = {
  first_duel_aim: {
    headline: "The Call to Kurukshetra",
    detail: "Drag back to draw your bow, trace the arc, and loose your first shaft.",
    cta: "Begin First Duel",
  },
  first_duel_counter: {
    headline: "Celestial Counterplay",
    detail: "Invoke an Astra from your quiver, or hold Focus to intercept an incoming divine shaft mid-air.",
    cta: "Invoke & Counter",
  },
  first_raid_deploy: {
    headline: "The Enemy's Fortress",
    detail: "Deploy Padati, Dhanurdhara, and Vanara along the outer ring to breach the Rajmahal.",
    cta: "Start First Raid",
  },
  first_raid_hero: {
    headline: "Summon Your Hero",
    detail: "Drop your Hero onto the field and trigger their signature command ability when the battle peaks.",
    cta: "Deploy Hero",
  },
  first_breach_duel: {
    headline: "Breach → Commander Duel",
    detail: "With the fortress breached, carry your Siege Consequences directly into a 1v1 showdown with its Commander.",
    cta: "Face Commander",
  },
};

export const FTUE_STEPS: readonly FtueStepDef[] = unlockSchedule.ftueSequence.map((raw) => {
  const id = raw.id as FtueStepId;
  const copy = STEP_COPY[id];
  return {
    step: raw.step,
    id,
    pillar: raw.pillar as FtuePillar,
    teach: raw.teach,
    headline: copy.headline,
    detail: copy.detail,
    cta: copy.cta,
  };
});

export const CONTEXTUAL_HINTS: Record<ContextualHintId, ContextualHintDef> = {
  burning_bridge: {
    id: "burning_bridge",
    pillar: "raid",
    title: "Burning Causeway",
    text: "The wooden bridge is burning. Cast Varunastra to extinguish the flames before it collapses.",
  },
  peetha_turret: {
    id: "peetha_turret",
    pillar: "raid",
    title: "Astra Turret Linked",
    text: "Capture the Sankalpa Peetha shrine to silence the fortress's Divya-Astra Turrets.",
  },
  warded_tower: {
    id: "warded_tower",
    pillar: "raid",
    title: "Warded Defence",
    text: "A Tapa-Stambha shields nearby towers from Astras. Hex it with Mantrikas or destroy the pillar first.",
  },
  mandir_heal: {
    id: "mandir_heal",
    pillar: "raid",
    title: "Sanctum Healing",
    text: "The Mandir is mending nearby defences and the Commander. Cut it down to stop the recovery.",
  },
  focus_intercept: {
    id: "focus_intercept",
    pillar: "duel",
    title: "Focus Interception",
    text: "Slow time with Focus and loose a counter-Astra to shatter the incoming shaft mid-flight.",
  },
  rally_focus: {
    id: "rally_focus",
    pillar: "raid",
    title: "Direct the Host",
    text: "Drop a Rally flag or tap a key defence to focus-fire your deployed regiments.",
  },
};

const VALID_STEP_IDS = new Set<string>(FTUE_STEPS.map((s) => s.id));

export function freshFtueState(): FtueState {
  return { completedSteps: [], dismissedHints: [], skipped: false };
}

export function sanitizeFtueState(raw: unknown): FtueState {
  if (!raw || typeof raw !== "object") return freshFtueState();
  const obj = raw as Partial<FtueState>;
  const completed = Array.isArray(obj.completedSteps)
    ? Array.from(new Set(obj.completedSteps.filter((x): x is FtueStepId => typeof x === "string" && VALID_STEP_IDS.has(x))))
    : [];
  const dismissed = Array.isArray(obj.dismissedHints)
    ? Array.from(new Set(obj.dismissedHints.filter((x): x is string => typeof x === "string" && x.length > 0)))
    : [];
  return {
    completedSteps: completed,
    dismissedHints: dismissed,
    skipped: Boolean(obj.skipped),
  };
}

export function isFtueComplete(state: FtueState): boolean {
  if (state.skipped) return true;
  return FTUE_STEPS.every((s) => state.completedSteps.includes(s.id));
}

export function nextFtueStep(state: FtueState): FtueStepDef | null {
  if (state.skipped) return null;
  return FTUE_STEPS.find((s) => !state.completedSteps.includes(s.id)) ?? null;
}

export function ftueProgressRatio(state: FtueState): number {
  if (state.skipped) return 1;
  return Math.min(1, state.completedSteps.length / Math.max(1, FTUE_STEPS.length));
}

export function completeFtueStep(state: FtueState, id: FtueStepId): FtueState {
  if (state.completedSteps.includes(id)) return state;
  return { ...state, completedSteps: [...state.completedSteps, id] };
}

export function skipFtue(state: FtueState): FtueState {
  return { ...state, skipped: true };
}

export function resetFtue(): FtueState {
  return freshFtueState();
}

export function shouldShowHint(state: FtueState, hintId: ContextualHintId): boolean {
  return !state.dismissedHints.includes(hintId);
}

export function dismissHint(state: FtueState, hintId: ContextualHintId): FtueState {
  if (state.dismissedHints.includes(hintId)) return state;
  return { ...state, dismissedHints: [...state.dismissedHints, hintId] };
}

export interface FtueAssists {
  readonly active: boolean;
  /** Multiplier applied to AI aggression in opening duels (< 1 = calmer). */
  readonly enemyAggressionScale: number;
  /** Extra Focus slow-motion window fraction during onboarding. */
  readonly focusWindowBonus: number;
  /** Bonus starting Tapas during the opening duels so players can test Astras freely. */
  readonly extraStartTapas: number;
}

/** Forgiving opening parameters during the first two duel steps; neutral once cleared or skipped. */
export function ftueAssists(state: FtueState): FtueAssists {
  if (state.skipped || state.completedSteps.includes("first_duel_counter")) {
    return { active: false, enemyAggressionScale: 1, focusWindowBonus: 0, extraStartTapas: 0 };
  }
  return {
    active: true,
    enemyAggressionScale: 0.78,
    focusWindowBonus: 0.35,
    extraStartTapas: 15,
  };
}

const TROOP_LABELS: Record<string, string> = {
  padati: "Padati Infantry",
  dhanurdhara: "Dhanurdhara Archers",
  ashvarohi: "Ashvarohi Riders",
  gaja: "Gaja War-Elephants",
  vanara: "Vanara Breachers",
  setu_vanara: "Setu-Bandha Engineers",
  garuda: "Garuda Air-Hunters",
  mantrika: "Mantrika Hex-Mages",
  mahagaja: "Mahagaja Multi-Tuskers",
  narayani: "Narayani Sena Phalanx",
};

const SPELL_LABELS: Record<string, string> = {
  agneya: "Agneyastra",
  indra: "Indrastra",
  vayavya: "Vayavyastra",
  parvata: "Parvatastra",
  varuna: "Varunastra",
  kavacha: "Kavacha Dome",
  sammohana: "Sammohanastra",
  pratibimba: "Pratibimba",
};

export function unlockedTroopsForChapter(chapter: number): string[] {
  const ch = Math.max(0, Math.floor(chapter));
  return Object.entries(unlockSchedule.troopUnlockChapter)
    .filter(([, unlockCh]) => unlockCh <= ch)
    .map(([id]) => id);
}

export function unlockedSpellsForChapter(chapter: number): string[] {
  const ch = Math.max(0, Math.floor(chapter));
  return Object.entries(unlockSchedule.spellUnlockChapter)
    .filter(([, unlockCh]) => unlockCh <= ch)
    .map(([id]) => id);
}

export interface ChapterUnlockNotice {
  readonly chapter: number;
  readonly troops: string[];
  readonly spells: string[];
  readonly summary: string[];
}

/** Returns what newly unlocks at a specific 0-based chapter, with human-readable explanations. */
export function newlyUnlockedAtChapter(chapter: number): ChapterUnlockNotice {
  const ch = Math.max(0, Math.floor(chapter));
  const troops = Object.entries(unlockSchedule.troopUnlockChapter)
    .filter(([, unlockCh]) => unlockCh === ch)
    .map(([id]) => id);
  const spells = Object.entries(unlockSchedule.spellUnlockChapter)
    .filter(([, unlockCh]) => unlockCh === ch)
    .map(([id]) => id);
  const summary: string[] = [];
  for (const id of troops) {
    summary.push(`New Regiment: ${TROOP_LABELS[id] ?? id} unlocked at Durg ${ch + 1}`);
  }
  for (const id of spells) {
    summary.push(`New Raid Astra: ${SPELL_LABELS[id] ?? id} unlocked at Durg ${ch + 1}`);
  }
  return { chapter: ch, troops, spells, summary };
}

export interface CampaignObjectiveInput {
  ftue: FtueState;
  ladderCleared: number;
  totalChapters?: number;
  raidBestStars: readonly number[];
  dailyDone: boolean;
}

export interface CampaignObjective {
  readonly kind: "ftue" | "raid" | "duel" | "daily" | "mastery";
  readonly title: string;
  readonly subtitle: string;
  readonly targetChapter?: number;
  readonly ftueStepId?: FtueStepId;
  readonly ctaLabel: string;
}

/** Single unified "What's Next?" objective for the Campaign Hub on both Web and Godot. */
export function nextCampaignObjective(input: CampaignObjectiveInput): CampaignObjective {
  const total = input.totalChapters ?? 10;
  const ftueStep = nextFtueStep(input.ftue);
  if (ftueStep) {
    return {
      kind: "ftue",
      title: `Step ${ftueStep.step} of ${FTUE_STEPS.length}: ${ftueStep.headline}`,
      subtitle: ftueStep.detail,
      targetChapter: 0,
      ftueStepId: ftueStep.id,
      ctaLabel: ftueStep.cta,
    };
  }

  for (let ch = 0; ch < total; ch++) {
    const stars = input.raidBestStars[ch] ?? 0;
    if (stars < 1) {
      return {
        kind: "raid",
        title: `Breach Durg ${ch + 1}`,
        subtitle: "Earn at least 1★ to shatter the fortress and unlock its Commander Duel.",
        targetChapter: ch,
        ctaLabel: `Scout Durg ${ch + 1}`,
      };
    }
    if (input.ladderCleared <= ch) {
      return {
        kind: "duel",
        title: `Confront Commander ${ch + 1}`,
        subtitle: "The fortress is breached. Defeat its commander in 1v1 combat to advance the campaign.",
        targetChapter: ch,
        ctaLabel: `Duel Chapter ${ch + 1}`,
      };
    }
  }

  if (!input.dailyDone) {
    return {
      kind: "daily",
      title: "Daily Durg Challenge",
      subtitle: "Clear today's rotating fortress modifier for bonus Treasury and Renown.",
      ctaLabel: "Scout Daily Durg",
    };
  }

  const unperfected = input.raidBestStars.findIndex((s) => s < 3);
  if (unperfected >= 0 && unperfected < total) {
    return {
      kind: "mastery",
      title: `Master Durg ${unperfected + 1} (3★)`,
      subtitle: "Re-raid for 3★ perfection, bonus objectives, and extra Campaign Renown.",
      targetChapter: unperfected,
      ctaLabel: `Re-Raid Durg ${unperfected + 1}`,
    };
  }

  return {
    kind: "mastery",
    title: "Sovereign of Kurukshetra",
    subtitle: "All ten Durgs and Commanders stand conquered. Revisit Daily Durgs or expand your Treasury.",
    ctaLabel: "Open Treasury",
  };
}
