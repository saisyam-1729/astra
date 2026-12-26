/**
 * Raid unit motion: a visual-only animation layer for troops, the deployed hero and the fortress commander.
 * It reads the battle and never writes to it, draws nothing, and uses no randomness (variation is hashed from ids).
 *
 * PUBLIC API (details, timing tables and renderer notes: docs/raid-unit-motion.md)
 *   isRaidMotionEnabled() / setRaidMotionEnabled(v)   A/B flag; globalThis.__ASTRA_RAID_MOTION__ overrides it.
 *   RaidMotionTracker
 *     .update(dt, battle, events?)   once per rendered frame, after the sim steps, with the scaled view dt.
 *     .troopPose(t) / .commanderPose(c)   the pose for this frame. The object is reused: read it, don't keep it.
 *     .corpses()                     renderer-only fall/fade records (empty when the flag is off).
 *     .reset()                       forget everything (also happens by itself when the battle object changes).
 *   corpsePose(ghost)                how far a ghost has toppled, slid, dropped, sunk and faded.
 *   stepUnitMotion(...) and the small curve functions are exported for tests.
 *
 * With the flag off the renderers must skip this layer and run their existing code: every getter then returns
 * NEUTRAL_POSE, which does not reproduce today's walk bob or swing by itself.
 */
import { settings } from "../engine/settings";
import type { WarriorId } from "../engine/types";
import type { Commander, RaidBattle, RaidEvent, Troop } from "./engine";
import type { CommanderStyle, HeroAbilityKind, TroopId } from "./model";

// --- A/B flag ---------------------------------------------------------------------------------------

let motionEnabled = true;

export function isRaidMotionEnabled(): boolean {
  const g = globalThis as { __ASTRA_RAID_MOTION__?: boolean };
  if (typeof g.__ASTRA_RAID_MOTION__ === "boolean") return g.__ASTRA_RAID_MOTION__;
  return motionEnabled;
}

export function setRaidMotionEnabled(v: boolean): void {
  motionEnabled = v;
}

/** Body movement is scaled by this under settings().reducedMotion (same factor as the duel skeleton). */
export const REDUCED_MOTION_SCALE = 0.35;

// --- Types ------------------------------------------------------------------------------------------

export type UnitMotionState =
  | "spawn" | "idle" | "walk" | "attack" | "hit" | "stunned" | "rooted" | "slowed" | "ability" | "dead";

export type UnitMotionKind = TroopId | "hero" | "commander";

/** What an ability looks like on the caster's body. */
export type AbilityMove = "volley" | "slam" | "roar" | "raise";

export interface UnitMotionInput {
  /** Stable visual key: "t:<id>", "hero:<id>" or "cmd". */
  key: string;
  kind: UnitMotionKind;
  style?: CommanderStyle;
  heroAbility?: HeroAbilityKind;
  x: number;
  y: number;
  facing: 1 | -1;
  walkPhase: number;
  sinceBlow: number;
  cd: number;
  interval: number;
  attacking: boolean;
  hp: number;
  hitFlash: number;
  spawnT: number;
  flying: boolean;
  boosted: boolean;
  bannerBoosted: boolean;
  stun: boolean;
  root: boolean;
  slow: boolean;
  cloaked: boolean;
  raging: boolean;
  /** Move to play while `abilityAge` is inside its length. */
  abilityMove: AbilityMove;
  /** Seconds since the ability was used; Infinity when it never was. */
  abilityAge: number;
}

/**
 * Offsets in unit-local space, neutral at 0 (1 for squash and alpha). Lengths are fractions of the unit's height.
 * +offsetX is the way the unit faces; +lean tips it that way; +bob is up.
 */
export interface UnitMotionPose {
  state: UnitMotionState;
  stateTime: number;
  bob: number;
  lean: number;
  roll: number;
  squashX: number;
  squashY: number;
  offsetX: number;
  /** Weapon arm angle in art.ts units: -1.7 fully wound up, 0.9 at contact, 0 at rest. */
  swing: number;
  /** The same attack as a plain curve: -1 wound up, +1 contact, 0 rest. For heads, trunks, lances and talons. */
  strike: number;
  /** Bow draw or staff charge, 0..1. */
  draw: number;
  shieldBrace: number;
  /** Leg phase in radians: walkPhase plus a per-unit offset. */
  stride: number;
  /** Garuda wings: -1 down, +1 up; held near -0.7 (folded) through the talon strike. */
  wing: number;
  /** Phase in radians for tails, capes, ears and banners: use sin(secondary) * swayAmp. */
  secondary: number;
  swayAmp: number;
  /** Contact accent: 1 at contact, then fades. */
  impact: number;
  /** True for exactly one update per blow, at visual contact. Spawn one-shot sparks and dust from this. */
  struck: boolean;
  flash: number;
  alpha: number;
}

export interface CorpseGhost {
  key: string;
  kind: UnitMotionKind;
  /** Which troop sprite or mesh to lay down; heroes and commanders use `style` and `heroId` instead. */
  troopId: TroopId | null;
  style?: CommanderStyle;
  heroId?: WarriorId;
  hero: boolean;
  x: number;
  y: number;
  facing: 1 | -1;
  age: number;
  life: number;
  flying: boolean;
  /** 0..1, from the unit's id. */
  seed: number;
  /** The pose it died in, so the fall starts from there. */
  pose: UnitMotionPose;
}

export interface CorpsePose {
  /** Radians fallen over, away from the way the unit faced. */
  topple: number;
  /** Tiles slid back from the killing blow. */
  slide: number;
  /** 0 = still at flying height, 1 = on the ground. Always 1 for ground units. */
  drop: number;
  /** 0..1 share of the body sunk into the ground. */
  sink: number;
  alpha: number;
}

const neutral = (): UnitMotionPose => ({
  state: "idle", stateTime: 0, bob: 0, lean: 0, roll: 0, squashX: 1, squashY: 1, offsetX: 0, swing: 0, strike: 0, draw: 0,
  shieldBrace: 0, stride: 0, wing: 0, secondary: 0, swayAmp: 0, impact: 0, struck: false, flash: 0, alpha: 1,
});

export const NEUTRAL_POSE: Readonly<UnitMotionPose> = Object.freeze(neutral());

// --- Small pure curves --------------------------------------------------------------------------------

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

export function smoothstep(v: number): number {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

/** Frame-rate independent ease toward a target; `tau` is the time to close about 63% of the gap. */
export function approach(cur: number, target: number, dt: number, tau: number): number {
  return target + (cur - target) * Math.exp(-dt / tau);
}

/** 0..1 from an integer id: neighbouring ids land far apart. */
export function hash01(n: number): number {
  let h = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Seconds of each attack phase. Contact is the moment the simulation deals the blow. */
export interface AttackTiming {
  windup: number;
  hold: number;
  strike: number;
  follow: number;
  recover: number;
}

/** Shrinks the timing when a unit's interval is too short for it. */
export function fitTiming(t: AttackTiming, interval: number): number {
  const total = t.windup + t.hold + t.strike + t.follow + t.recover;
  return Math.min(1, (interval * 0.96) / total);
}

/**
 * The melee curve: 0 at rest, -1 wound up, +1 at contact, a small overshoot, then back to 0.
 * `toBlow` is the time left until the next blow, `since` the time since the last one.
 */
export function attackCurve(t: AttackTiming, scale: number, toBlow: number, since: number): number {
  const S = t.strike * scale;
  const H = t.hold * scale;
  const W = t.windup * scale;
  if (toBlow <= S) {
    const u = clamp01(1 - toBlow / S);
    return -1 + 2 * u * u;
  }
  if (toBlow <= S + H) return -1;
  const F = t.follow * scale;
  const post = since < F ? 1 + 0.15 * Math.sin((Math.PI * since) / F) : 1 - smoothstep((since - F) / (t.recover * scale));
  const w = smoothstep(1 - (toBlow - S - H) / W);
  return post * (1 - w) - w;
}

/** Bow draw or staff charge: ramps up, holds full, and snaps to 0 just after the release. */
export function drawCurve(t: AttackTiming, scale: number, toBlow: number, since: number): number {
  const up = smoothstep(1 - (toBlow - (t.hold + t.strike) * scale) / (t.windup * scale));
  return Math.max(up, clamp01(1 - since / 0.05));
}

/** Kick after a release: 0 at the release, 1 shortly after, then back to 0. */
export function recoilCurve(since: number, peak: number, settle: number): number {
  if (since < 0) return 0;
  return since < peak ? Math.sin((since / peak) * (Math.PI / 2)) : 1 - smoothstep((since - peak) / settle);
}

/** Touchdown squash after the 0.35 s landing drop: 0..1..0 between 0.35 s and 0.5 s. */
export function landingSquash(spawnT: number): number {
  return spawnT <= 0.35 || spawnT >= 0.5 ? 0 : Math.sin(((spawnT - 0.35) / 0.15) * Math.PI);
}

export interface Spring {
  x: number;
  v: number;
}

const FLINCH_OMEGA = 22;
const FLINCH_ZETA = 0.55;
const FLINCH_DAMPED = FLINCH_OMEGA * Math.sqrt(1 - FLINCH_ZETA * FLINCH_ZETA);
/** Starting speed that makes a flinch from rest peak at 1. */
const FLINCH_KICK = FLINCH_OMEGA * Math.exp((FLINCH_ZETA / Math.sqrt(1 - FLINCH_ZETA * FLINCH_ZETA)) * Math.acos(FLINCH_ZETA));
const FLINCH_REST = 0.12;

/** Exact step of the damped flinch spring, so any split of the same time gives the same result. */
export function stepSpring(s: Spring, dt: number): void {
  if (dt <= 0) return;
  const a = FLINCH_ZETA * FLINCH_OMEGA;
  const e = Math.exp(-a * dt);
  const c = Math.cos(FLINCH_DAMPED * dt);
  const n = Math.sin(FLINCH_DAMPED * dt);
  const B = (s.v + a * s.x) / FLINCH_DAMPED;
  const x = e * (s.x * c + B * n);
  s.v = e * (FLINCH_DAMPED * (B * c - s.x * n)) - a * x;
  s.x = x;
}

// --- Choreography -------------------------------------------------------------------------------------

export type MotionFamily = "melee" | "bow" | "caster" | "leap" | "flyer";
export type ChoreoId = TroopId | "champion_blade" | "champion_bow" | "champion_giant";

export interface Choreo {
  family: MotionFamily;
  time: AttackTiming;
  /** Lean (radians) and step (heights) at full wind-up and at contact. */
  leanBack: number;
  leanFwd: number;
  stepBack: number;
  stepFwd: number;
  /** Crouch at wind-up / squash at contact. */
  crouch: number;
  brace: number;
  /** Walking: bob height, forward lean, pitch rocking and side roll. */
  walkBob: number;
  walkLean: number;
  walkPitch: number;
  walkRoll: number;
  /** How far a hit throws the unit: 1 for foot soldiers, less for heavy units. */
  flinch: number;
  /** Seconds the contact accent lasts. */
  impact: number;
  landing: number;
  corpseLife: number;
  /** Radians the body turns through as it falls. */
  topple: number;
}

const FOOT = { walkBob: 0.09, walkLean: 0.08, walkPitch: 0.03, walkRoll: 0.05, landing: 0.18, corpseLife: 0.9, topple: 1.5 };
const BEAST = { walkBob: 0.05, walkLean: 0.03, walkPitch: 0.035, walkRoll: 0.05, landing: 0.24, corpseLife: 1.3, topple: 1.25 };

export const CHOREO: Record<ChoreoId, Choreo> = {
  padati: {
    ...FOOT, family: "melee", time: { windup: 0.2, hold: 0.05, strike: 0.07, follow: 0.08, recover: 0.24 },
    leanBack: 0.13, leanFwd: 0.28, stepBack: 0.05, stepFwd: 0.16, crouch: 0.05, brace: 0.8, flinch: 1, impact: 0.12,
  },
  dhanurdhara: {
    ...FOOT, family: "bow", time: { windup: 0.42, hold: 0.14, strike: 0, follow: 0.06, recover: 0.22 },
    leanBack: 0.09, leanFwd: 0.05, stepBack: 0.06, stepFwd: 0, crouch: 0.03, brace: 0, flinch: 1.1, impact: 0.09,
  },
  ashvarohi: {
    ...FOOT, family: "melee", time: { windup: 0.18, hold: 0.03, strike: 0.07, follow: 0.07, recover: 0.26 },
    leanBack: 0.24, leanFwd: 0.2, stepBack: 0.08, stepFwd: 0.24, crouch: 0.03, brace: 0, flinch: 0.7, impact: 0.14,
    walkBob: 0.1, walkLean: 0.05, walkPitch: 0.11, walkRoll: 0.02, landing: 0.22, corpseLife: 1, topple: 1.4,
  },
  gaja: {
    ...BEAST, family: "melee", time: { windup: 0.5, hold: 0.1, strike: 0.12, follow: 0.14, recover: 0.5 },
    leanBack: 0.14, leanFwd: 0.2, stepBack: 0.07, stepFwd: 0.14, crouch: 0.05, brace: 0, flinch: 0.3, impact: 0.24,
  },
  vanara: {
    ...FOOT, family: "leap", time: { windup: 0.13, hold: 0.03, strike: 0.14, follow: 0.06, recover: 0.2 },
    leanBack: 0.1, leanFwd: 0.45, stepBack: 0.05, stepFwd: 0.5, crouch: 0.2, brace: 0, flinch: 1.2, impact: 0.12,
    walkBob: 0.22, walkLean: 0.12, walkPitch: 0.08, walkRoll: 0.03, corpseLife: 0.8, topple: 4.4,
  },
  garuda: {
    ...FOOT, family: "flyer", time: { windup: 0.28, hold: 0.04, strike: 0.12, follow: 0.08, recover: 0.32 },
    leanBack: 0.22, leanFwd: 0.55, stepBack: 0.1, stepFwd: 0.3, crouch: 0, brace: 0, flinch: 0.9, impact: 0.12,
    walkBob: 0, walkLean: 0.12, walkPitch: 0, walkRoll: 0.06, landing: 0, corpseLife: 1.1, topple: 1.9,
  },
  mahagaja: {
    ...BEAST, family: "melee", time: { windup: 0.6, hold: 0.14, strike: 0.13, follow: 0.16, recover: 0.58 },
    leanBack: 0.18, leanFwd: 0.24, stepBack: 0.09, stepFwd: 0.16, crouch: 0.07, brace: 0, flinch: 0.2, impact: 0.32,
    walkBob: 0.04, landing: 0.28, corpseLife: 1.4,
  },
  mantrika: {
    ...FOOT, family: "caster", time: { windup: 0.6, hold: 0.12, strike: 0.08, follow: 0.1, recover: 0.34 },
    leanBack: 0.12, leanFwd: 0.2, stepBack: 0.03, stepFwd: 0.06, crouch: 0, brace: 0, flinch: 1.1, impact: 0.14,
    walkBob: 0.05, walkRoll: 0.02,
  },
  narayani: {
    ...FOOT, family: "melee", time: { windup: 0.18, hold: 0.06, strike: 0.07, follow: 0.07, recover: 0.24 },
    leanBack: 0.08, leanFwd: 0.2, stepBack: 0.06, stepFwd: 0.2, crouch: 0.04, brace: 1, flinch: 0.55, impact: 0.13,
    walkBob: 0.06, walkLean: 0.04, walkRoll: 0.02,
  },
  setu_vanara: {
    ...FOOT, family: "melee", time: { windup: 0.2, hold: 0.04, strike: 0.08, follow: 0.07, recover: 0.26 },
    leanBack: 0.12, leanFwd: 0.26, stepBack: 0.04, stepFwd: 0.13, crouch: 0.06, brace: 0, flinch: 1.1, impact: 0.13,
    walkBob: 0.14, walkLean: 0.1, walkPitch: 0.05, walkRoll: 0.04,
  },
  champion_blade: {
    ...FOOT, family: "melee", time: { windup: 0.2, hold: 0.06, strike: 0.06, follow: 0.09, recover: 0.26 },
    leanBack: 0.17, leanFwd: 0.34, stepBack: 0.07, stepFwd: 0.22, crouch: 0.06, brace: 0.6, flinch: 0.5, impact: 0.16, corpseLife: 1.2,
  },
  champion_bow: {
    ...FOOT, family: "bow", time: { windup: 0.4, hold: 0.12, strike: 0, follow: 0.05, recover: 0.22 },
    leanBack: 0.12, leanFwd: 0.07, stepBack: 0.08, stepFwd: 0, crouch: 0.03, brace: 0, flinch: 0.5, impact: 0.1, corpseLife: 1.2,
  },
  champion_giant: {
    ...BEAST, family: "melee", time: { windup: 0.42, hold: 0.09, strike: 0.11, follow: 0.12, recover: 0.4 },
    leanBack: 0.22, leanFwd: 0.32, stepBack: 0.08, stepFwd: 0.16, crouch: 0.07, brace: 0, flinch: 0.28, impact: 0.28,
  },
};

export function choreoFor(kind: UnitMotionKind, style?: CommanderStyle): Choreo {
  if (kind !== "hero" && kind !== "commander") return CHOREO[kind];
  return style === "bow" ? CHOREO.champion_bow : style === "giant" ? CHOREO.champion_giant : CHOREO.champion_blade;
}

/** Seconds between a Setu-Vanara's mallet blows while it builds: three to a causeway. Visual only. */
export const BUILD_HAMMER_SECONDS = 0.4;

/** Seconds each ability move holds the body. */
export const ABILITY_SECONDS: Record<AbilityMove, number> = { volley: 0.95, slam: 0.95, roar: 0.9, raise: 0.8 };

/** The body move for a hero's ability. Bow heroes loose shafts, blades swing wide, giants slam. */
export function abilityMoveFor(ability: HeroAbilityKind, style: CommanderStyle): AbilityMove {
  if (ability === "quake") return "slam";
  if (ability === "volley" || ability === "cloak") return "volley";
  if (ability === "wrath") return style === "giant" ? "roar" : "slam";
  return "raise";
}

interface AbilityCurve {
  strike: number;
  draw: number;
  lift: number;
  impact: number;
}

const abilityOut: AbilityCurve = { strike: 0, draw: 0, lift: 0, impact: 0 };

/** The ability move at `age` seconds. The returned object is reused. */
export function abilityCurve(move: AbilityMove, age: number): AbilityCurve {
  const o = abilityOut;
  o.strike = o.draw = o.lift = o.impact = 0;
  if (age < 0 || age >= ABILITY_SECONDS[move]) return o;
  if (move === "volley") {
    // Three quick draws, each loosed at the end of its third.
    const shot = Math.min(2, Math.floor(age / 0.25));
    const u = (age - shot * 0.25) / 0.25;
    o.draw = u > 1 ? 0 : u < 0.8 ? smoothstep(u / 0.8) : clamp01((1 - u) / 0.2);
    o.lift = 0.3 * smoothstep(age / 0.08) * (1 - smoothstep((age - 0.75) / 0.2));
    o.impact = u > 0.8 ? clamp01(1 - (u - 0.8) / 0.4) : 0;
  } else if (move === "slam") {
    // The sim lands the damage as the ability fires, so the overhead slam is quick and the settle is long.
    if (age < 0.14) o.strike = -smoothstep(age / 0.14);
    else if (age < 0.24) o.strike = -1 + 2 * ((age - 0.14) / 0.1) ** 2;
    else o.strike = 1 - smoothstep((age - 0.32) / 0.6);
    o.lift = age < 0.24 ? 0.8 * Math.sin((age / 0.24) * Math.PI) : 0;
    o.impact = age < 0.24 ? 0 : clamp01(1 - (age - 0.24) / 0.34);
  } else {
    const hold = smoothstep(age / 0.16) * (1 - smoothstep((age - 0.45) / 0.35));
    o.strike = -hold * (move === "roar" ? 1 : 0.75);
    o.lift = hold * (move === "roar" ? 1 : 0.6);
    o.impact = move === "roar" ? hold * 0.6 : 0;
  }
  return o;
}

// --- Per-unit stepping --------------------------------------------------------------------------------

/** Visual timers the layer keeps for one unit. */
export interface UnitMotionMemory {
  seed: number;
  /** Seconds this unit's attack is shown late, so a squad does not strike as one. At most 0.04. */
  delay: number;
  started: boolean;
  lastHp: number;
  lastFlash: number;
  lastPhase: number;
  lastSince: number;
  /** Seconds since the walk phase last moved. */
  still: number;
  sinceHit: number;
  blowPending: boolean;
  attackW: number;
  moveW: number;
  stunW: number;
  rootW: number;
  slowW: number;
  bannerW: number;
  rageW: number;
  cloakW: number;
  flinch: Spring;
  pose: UnitMotionPose;
}

export function makeMemory(id: number, kind: UnitMotionKind): UnitMotionMemory {
  const seed = hash01(id);
  // Champions stay exact, and a Vanara dies on its blow, so a late strike would never be seen.
  const exact = kind === "hero" || kind === "commander" || kind === "vanara";
  return {
    seed, delay: exact ? 0 : hash01(id + 7919) * 0.04, started: false, lastHp: 0, lastFlash: 0, lastPhase: 0, lastSince: 0, still: 9,
    sinceHit: 9, blowPending: false, attackW: 0, moveW: 0, stunW: 0, rootW: 0, slowW: 0, bannerW: 0, rageW: 0, cloakW: 0,
    flinch: { x: 0, v: 0 }, pose: neutral(),
  };
}

const HIT_SHOWN = 0.18;

/** Advances one unit's visual timers by `dt` and writes its pose. Reads only `input` and `mem`; `calm` scales body movement. */
export function stepUnitMotion(mem: UnitMotionMemory, u: UnitMotionInput, dt: number, time: number, calm: number): UnitMotionPose {
  const p = mem.pose;
  const ch = choreoFor(u.kind, u.style);
  const landed = u.spawnT >= 0.35;

  // Hits. The sim only shows a decaying flash, and a rendered frame may hold no sim step at all, so look for a rise,
  // or for health lost while the flash did not fall.
  const first = !mem.started;
  const hit = !first && (u.hitFlash > mem.lastFlash + 1e-6 || (u.hp < mem.lastHp - 1e-6 && u.hitFlash > 0 && u.hitFlash >= mem.lastFlash - 1e-6));
  mem.sinceHit += dt;
  if (hit && mem.sinceHit >= FLINCH_REST) {
    // The flash fades at 5 per second, which tells how long ago inside this frame the hit fell.
    const age = Math.min(dt, Math.max(0, ((u.hitFlash > 0.5 ? 1 : 0.5) - u.hitFlash) / 5));
    stepSpring(mem.flinch, dt - age);
    mem.flinch.v = Math.min(FLINCH_KICK, mem.flinch.v + FLINCH_KICK);
    stepSpring(mem.flinch, age);
    mem.sinceHit = age;
  } else stepSpring(mem.flinch, dt);

  // Walking: the phase only advances while the unit really moves. Allow for frames without a sim step.
  mem.still = !first && u.walkPhase !== mem.lastPhase ? 0 : mem.still + dt;
  const moving = landed && !u.attacking && (u.flying || mem.still < 0.08);

  // One strike per blow, shown `delay` late.
  if (!first && u.sinceBlow < mem.lastSince) mem.blowPending = true;
  const since = u.sinceBlow - mem.delay;
  p.struck = mem.blowPending && since >= 0;
  if (p.struck) mem.blowPending = false;
  const toBlow = since < 0 ? -since : u.cd + mem.delay;

  mem.started = true;
  mem.lastHp = u.hp;
  mem.lastFlash = u.hitFlash;
  mem.lastPhase = u.walkPhase;
  mem.lastSince = u.sinceBlow;

  mem.attackW = approach(mem.attackW, u.attacking && landed ? 1 : 0, dt, u.attacking ? 0.035 : 0.06);
  mem.moveW = approach(mem.moveW, moving ? 1 : 0, dt, 0.045);
  mem.stunW = approach(mem.stunW, u.stun ? 1 : 0, dt, 0.06);
  mem.rootW = approach(mem.rootW, u.root ? 1 : 0, dt, 0.06);
  mem.slowW = approach(mem.slowW, u.slow ? 1 : 0, dt, 0.06);
  mem.bannerW = approach(mem.bannerW, u.bannerBoosted ? 1 : 0, dt, 0.12);
  mem.rageW = approach(mem.rageW, u.raging ? 1 : 0, dt, 0.12);
  mem.cloakW = approach(mem.cloakW, u.cloaked ? 1 : 0, dt, 0.08);

  const seedAngle = mem.seed * Math.PI * 2;
  const scale = fitTiming(ch.time, u.interval);
  const bow = ch.family === "bow";
  const charged = bow || ch.family === "caster";

  let strike = 0;
  let kick = 0;
  if (bow) kick = recoilCurve(since, 0.04, ch.time.recover * scale) * mem.attackW;
  else strike = attackCurve(ch.time, scale, toBlow, Math.max(0, since)) * mem.attackW;
  // Archers carry the bow a fifth drawn on the march, as today's art does.
  let draw = charged ? Math.max(drawCurve(ch.time, scale, toBlow, Math.max(0, since)) * mem.attackW, bow ? 0.2 * mem.moveW : 0) : 0;
  let impact = since >= 0 ? clamp01(1 - since / ch.impact) : 0;
  let lift = 0;

  // An ability takes the body over, easing in and out of whatever it was doing.
  const abilityLen = ABILITY_SECONDS[u.abilityMove];
  const casting = u.abilityAge >= 0 && u.abilityAge < abilityLen;
  if (casting) {
    const a = abilityCurve(u.abilityMove, u.abilityAge);
    const w = smoothstep(u.abilityAge / 0.06) * (1 - smoothstep((u.abilityAge - abilityLen + 0.2) / 0.2));
    strike += (a.strike - strike) * w;
    draw += (a.draw - draw) * w;
    kick *= 1 - w;
    lift = a.lift * w;
    impact = Math.max(impact, a.impact);
  }

  const wound = Math.max(0, -strike);
  const thrown = Math.max(0, strike);
  const stride = u.walkPhase + seedAngle;
  const sin = Math.sin(stride);
  const move = mem.moveW * (1 - 0.6 * mem.rootW) * (1 - 0.35 * mem.slowW);
  const idle = (1 - mem.moveW) * (1 - mem.attackW);
  const flinch = mem.flinch.x * ch.flinch;

  let bob = Math.abs(sin) * ch.walkBob * move + 0.06 * lift + 0.03 * mem.bannerW;
  let lean = ch.walkLean * mem.moveW + sin * ch.walkPitch * move - ch.leanBack * wound + ch.leanFwd * thrown;
  let offsetX = -ch.stepBack * wound + ch.stepFwd * thrown;
  let roll = sin * ch.walkRoll * move;
  let squash = 0.06 * Math.cos(stride * 2) * move - ch.crouch * (wound + 0.8 * impact * mem.attackW) - ch.landing * landingSquash(u.spawnT);
  // Breathing; mystics float instead.
  squash += 0.018 * Math.sin(time * 2.1 + seedAngle) * idle;

  if (charged) {
    lean += bow ? -ch.leanBack * draw - ch.leanFwd * kick : 0;
    offsetX -= bow ? ch.stepBack * kick : 0;
    if (!bow) bob += (0.03 + 0.03 * Math.sin(time * 1.9 + seedAngle)) * (1 - mem.moveW) + 0.05 * draw;
  }
  if (ch.family === "leap") {
    // Off the ground for the strike itself, landing on the wall as the blow falls.
    const S = ch.time.strike * scale;
    if (toBlow < S) bob += 0.55 * Math.sin((1 - toBlow / S) * Math.PI) * mem.attackW;
  }
  let wing = 0;
  if (ch.family === "flyer") {
    const flap = Math.sin(time * 9 + seedAngle);
    const fold = clamp01(thrown);
    wing = flap * (0.55 + 0.45 * mem.moveW) * (1 - fold) - 0.7 * fold;
    bob += 0.07 * Math.sin(time * 2.4 + seedAngle) - 0.03 * flap + 0.16 * wound - 0.4 * thrown;
  }

  lean += 0.09 * mem.rageW - 0.04 * mem.bannerW - 0.05 * mem.stunW + 0.07 * mem.rootW * (1 - mem.attackW) - 0.1 * lift - 0.24 * flinch;
  offsetX -= 0.12 * flinch;
  squash -= 0.07 * flinch - 0.05 * lift;
  roll += 0.08 * Math.sin(time * 13 + seedAngle) * mem.stunW;

  p.bob = bob * calm;
  p.lean = lean * calm;
  p.roll = roll * calm;
  p.offsetX = offsetX * calm;
  p.squashY = 1 + squash * calm;
  p.squashX = 1 - squash * calm;
  p.swayAmp = calm * (0.45 + 0.35 * mem.moveW + 0.35 * mem.attackW);
  // Weapons, draw and wings keep their full range under reduced motion: they are what tells the states apart.
  p.strike = strike;
  p.swing = strike < 0 ? strike * 1.7 : strike * 0.9;
  p.draw = clamp01(draw);
  p.shieldBrace = ch.brace * mem.attackW * (1 - 0.35 * thrown);
  p.stride = stride;
  p.wing = wing;
  p.secondary = time * 3.2 + seedAngle;
  p.impact = impact;
  p.flash = u.hitFlash;
  p.alpha = 1 - 0.5 * mem.cloakW;

  const state: UnitMotionState =
    u.spawnT < 0.35 || (u.spawnT < 0.5 && !u.attacking) ? "spawn"
    : casting ? "ability"
    : mem.sinceHit < HIT_SHOWN ? "hit"
    : u.attacking ? "attack"
    : u.stun ? "stunned"
    : u.root ? "rooted"
    : u.slow ? "slowed"
    : moving ? "walk"
    : "idle";
  p.stateTime = state === p.state ? p.stateTime + dt : 0;
  p.state = state;
  return p;
}

// --- Corpses ------------------------------------------------------------------------------------------

export const MAX_CORPSES = 48;

/** Where a ghost is in its fall. Reduced motion takes out the slide and the tumble, not the fall itself. */
export function corpsePose(g: CorpseGhost, calm = settings().reducedMotion ? REDUCED_MOTION_SCALE : 1): CorpsePose {
  const ch = choreoFor(g.kind, g.style);
  // Flyers fall out of the sky first; everything topples faster as it goes.
  const dropT = g.flying ? 0.4 : 0;
  const fallT = ch.corpseLife > 1.25 ? 0.5 : 0.34;
  const u = clamp01(g.age / Math.max(fallT, dropT));
  const settle = g.age > fallT ? 0.06 * Math.sin((g.age - fallT) * 22) * Math.exp(-(g.age - fallT) * 12) : 0;
  const turn = ch.topple > Math.PI ? (calm < 1 ? Math.PI / 2 : ch.topple) : ch.topple * (0.9 + 0.2 * g.seed);
  const fade = smoothstep((g.age / g.life - 0.55) / 0.45);
  return {
    topple: turn * u * u + settle * calm,
    slide: 0.28 * ch.flinch * calm * (1 - (1 - u) * (1 - u)),
    drop: dropT > 0 ? clamp01(g.age / dropT) ** 2 : 1,
    sink: fade * 0.5,
    alpha: 1 - fade,
  };
}

// --- Tracker ------------------------------------------------------------------------------------------

interface UnitRecord {
  troop: Troop | null;
  mem: UnitMotionMemory;
  input: UnitMotionInput;
  seen: number;
  lastActive: number;
}

function makeInput(key: string, kind: UnitMotionKind, style?: CommanderStyle, heroAbility?: HeroAbilityKind): UnitMotionInput {
  return {
    key, kind, style, heroAbility, x: 0, y: 0, facing: 1, walkPhase: 0, sinceBlow: 9, cd: 9, interval: 1, attacking: false, hp: 0,
    hitFlash: 0, spawnT: 9, flying: false, boosted: false, bannerBoosted: false, stun: false, root: false, slow: false,
    cloaked: false, raging: false, abilityMove: "raise", abilityAge: Infinity,
  };
}

const CMD_SEED = 104729;

export class RaidMotionTracker {
  private battle: RaidBattle | null = null;
  private units = new Map<number, UnitRecord>();
  private cmd: UnitRecord | null = null;
  private cmdDead = false;
  private ghosts: CorpseGhost[] = [];
  private frame = 0;
  private time = 0;

  /**
   * Call once per rendered frame, after the sim has stepped. `dt` is the view's dt, already scaled by raid speed and
   * slow motion (what RaidView.update receives). `events` are this frame's consumed raid events; they are optional and
   * only add the hero's ability cue when it is not visible in his timers.
   */
  update(dt: number, b: RaidBattle, events?: readonly RaidEvent[]): void {
    if (b !== this.battle) {
      this.reset();
      this.battle = b;
      this.cmdDead = b.commander.dead;
    }
    if (!isRaidMotionEnabled()) {
      // Drop everything, so switching back on starts clean and does not replay old deaths.
      this.clearUnits();
      this.cmdDead = b.commander.dead;
      return;
    }
    const step = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0;
    const calm = settings().reducedMotion ? REDUCED_MOTION_SCALE : 1;
    this.time += step;
    this.frame++;
    this.ageCorpses(step);

    let heroCue = false;
    if (events) for (const e of events) if (e.type === "hero_ability") heroCue = true;
    // The sim stops moving units once the raid is over: let them stand down instead of freezing mid-swing.
    const fighting = b.stage !== "over";

    for (const t of b.troops) {
      let r = this.units.get(t.id);
      if (!r) {
        const hero = t.heroDef;
        const kind: UnitMotionKind = t.heroId ? "hero" : t.def.id;
        r = {
          troop: t, mem: makeMemory(t.id, kind), seen: 0, lastActive: t.heroActiveT ?? 0,
          input: makeInput(t.heroId ? `hero:${t.id}` : `t:${t.id}`, kind, hero?.style, hero?.ability),
        };
        if (hero) r.input.abilityMove = abilityMoveFor(hero.ability, hero.style);
        this.units.set(t.id, r);
      }
      r.seen = this.frame;
      const u = r.input;
      u.x = t.x;
      u.y = t.y;
      u.facing = t.facing;
      u.walkPhase = t.walkPhase;
      u.sinceBlow = t.sinceBlow;
      u.cd = t.cd;
      u.interval = t.def.interval;
      u.attacking = t.attacking && fighting;
      if (t.bridgeBuilding && fighting) {
        // The sim deals no blows while it builds, so the mallet keeps time with the channel.
        const at = t.bridgeChannelT ?? 0;
        const since = at % BUILD_HAMMER_SECONDS;
        u.attacking = true;
        u.interval = BUILD_HAMMER_SECONDS;
        u.cd = BUILD_HAMMER_SECONDS - since;
        if (at >= BUILD_HAMMER_SECONDS) u.sinceBlow = since;
      }
      u.hp = t.hp;
      u.hitFlash = t.hitFlash;
      u.spawnT = t.spawnT;
      u.flying = !!t.def.flying;
      u.boosted = t.boosted;
      u.bannerBoosted = !!t.bannerBoosted;
      u.stun = (t.stunT ?? 0) > 0;
      u.root = (t.rootT ?? 0) > 0;
      u.slow = (t.slowT ?? 0) > 0;
      u.cloaked = (t.cloakedT ?? 0) > 0;
      if (t.heroId) {
        const active = t.heroActiveT ?? 0;
        u.abilityAge += step;
        if (active > r.lastActive + 1e-6 || (heroCue && u.abilityAge > step)) u.abilityAge = 0;
        r.lastActive = active;
      }
      stepUnitMotion(r.mem, u, step, this.time, calm);
    }

    for (const [id, r] of this.units) {
      if (r.seen === this.frame) continue;
      if (r.troop) this.addTroopCorpse(id, r.troop, r);
      this.units.delete(id);
    }

    this.stepCommander(b.commander, step, calm, fighting);
  }

  troopPose(t: Troop): Readonly<UnitMotionPose> {
    return this.units.get(t.id)?.mem.pose ?? NEUTRAL_POSE;
  }

  commanderPose(_c: Commander): Readonly<UnitMotionPose> {
    return this.cmd?.mem.pose ?? NEUTRAL_POSE;
  }

  corpses(): readonly CorpseGhost[] {
    return this.ghosts;
  }

  reset(): void {
    this.clearUnits();
    this.battle = null;
    this.cmdDead = false;
    this.frame = 0;
    this.time = 0;
  }

  private clearUnits(): void {
    this.units.clear();
    this.cmd = null;
    this.ghosts.length = 0;
  }

  private stepCommander(c: Commander, dt: number, calm: number, fighting: boolean): void {
    if (!this.cmd) {
      this.cmd = { troop: null, mem: makeMemory(CMD_SEED, "commander"), input: makeInput("cmd", "commander", c.def.style), seen: 0, lastActive: 0 };
      const a = c.def.ability;
      this.cmd.input.abilityMove = a === "quake" ? "slam" : a === "volley" ? "volley" : "roar";
    }
    const { mem, input: u } = this.cmd;
    if (c.dead) {
      if (!this.cmdDead) {
        this.cmdDead = true;
        this.pushCorpse({
          key: "cmd", kind: "commander", troopId: null, style: c.def.style, hero: false, x: c.x, y: c.y, facing: c.facing, age: 0,
          life: choreoFor("commander", c.def.style).corpseLife, flying: false, seed: mem.seed, pose: { ...mem.pose },
        });
        Object.assign(mem.pose, neutral(), { state: "dead" });
      } else mem.pose.state = "dead";
      mem.pose.stateTime += dt;
      return;
    }
    u.x = c.x;
    u.y = c.y;
    u.facing = c.facing;
    u.walkPhase = c.walkPhase;
    u.sinceBlow = c.sinceBlow;
    u.cd = c.cd;
    u.interval = c.def.interval;
    u.attacking = c.attacking && fighting;
    u.hp = c.hp;
    u.hitFlash = c.hitFlash;
    u.stun = (c.sleepT ?? 0) > 0;
    u.raging = c.rageT > 0;
    u.abilityAge = c.sinceAbility;
    stepUnitMotion(mem, u, dt, this.time, calm);
  }

  private addTroopCorpse(id: number, t: Troop, r: UnitRecord): void {
    const kind = r.input.kind;
    const style = t.heroDef?.style;
    this.pushCorpse({
      key: r.input.key, kind, troopId: t.heroId ? null : t.def.id, style, heroId: t.heroId, hero: !!t.heroId, x: t.x, y: t.y, facing: t.facing,
      age: 0, life: choreoFor(kind, style).corpseLife, flying: !!t.def.flying, seed: hash01(id), pose: { ...r.mem.pose },
    });
  }

  private pushCorpse(g: CorpseGhost): void {
    this.ghosts.push(g);
    if (this.ghosts.length > MAX_CORPSES) this.ghosts.splice(0, this.ghosts.length - MAX_CORPSES);
  }

  private ageCorpses(dt: number): void {
    let n = 0;
    for (const g of this.ghosts) {
      g.age += dt;
      if (g.age < g.life) this.ghosts[n++] = g;
    }
    this.ghosts.length = n;
  }
}
