/**
 * Articulated visual-only skeleton & Stickman Archer motion controller for duel warriors.
 *
 * Computes smooth keyframed phases (idle, nock, raise, draw, anchor, release, followThrough,
 * recover, hit, stagger, dodge), directional hit-impulse springs, grounded leg bracing, and
 * exact bow-grip / string-nock coupling so the painted arms, bow, and string never drift apart.
 *
 * Purely visual: does not modify gameplay state, hitboxes (pose.hits), damage, or determinism.
 */
import type { Archer, Pose, Side, Vec } from "../engine/types";
import { restAngle } from "../engine/math";
import { settings } from "../engine/settings";
import { BODY_SCALE } from "../entities/pose";

export type ArcherPhase =
  | "idle"
  | "nock"
  | "raise"
  | "draw"
  | "anchor"
  | "release"
  | "followThrough"
  | "recover"
  | "hit"
  | "stagger"
  | "dodge";

export interface SkeletonJoints {
  pelvis: Vec;
  spine: Vec;
  chest: Vec;
  neck: Vec;
  head: Vec;
  shoulderF: Vec;
  elbowF: Vec;
  wristF: Vec;
  shoulderB: Vec;
  elbowB: Vec;
  wristB: Vec;
  hipF: Vec;
  kneeF: Vec;
  ankleF: Vec;
  hipB: Vec;
  kneeB: Vec;
  ankleB: Vec;
}

export interface BowRigTarget {
  /** World-space position of the bow grip (locked to wristF). */
  grip: Vec;
  /** World-space position of the string nock (locked to wristB while drawing). */
  nock: Vec;
  /** World-space bow aim angle in radians. */
  aimAngle: number;
  /** String pull distance behind the bow's rest string line (px, >= 0). */
  pullDist: number;
  /** True while the draw hand holds the string (nock/raise/draw/anchor). */
  stringLocked: boolean;
  /** True while an arrow should be drawn nocked on the string. */
  showArrow: boolean;
}

export interface SkeletonPose {
  phase: ArcherPhase;
  phaseTime: number;
  /** Joint positions in world space. */
  joints: SkeletonJoints;
  /** Joint positions in archer-local space (origin at feet, +x forward, +y down). */
  local: SkeletonJoints;
  /** Torso lean angle (radians) in archer-local space. */
  torsoAngle: number;
  /** Head rotation angle (radians) relative to torso in archer-local space. */
  headAngle: number;
  /** Pelvis displacement from neutral waist in archer-local space. */
  pelvisOffset: Vec;
  /** Horizontal shear factor for grounded leg bracing (feet fixed at y = 0). */
  stanceShear: number;
  /** Vertical squash factor for grounded knee flex (feet fixed at y = 0). */
  stanceSquash: number;
  /** Visual vertical root lift in local px (negative = upward hop arc during dodge). */
  rootLiftY: number;
  /** Derived bow pose & string coupling. */
  bow: BowRigTarget;
  /** Current hit-impulse displacement in archer-local space (for diagnostics/tests). */
  hitImpulse: Vec;
}

export interface SkeletonMetrics {
  /** Distance from soles (y=0) to waist joint in local space. */
  legHeight: number;
  /** Front arm upper + forearm bone lengths in local space. */
  armFUp: number;
  armFFore: number;
  /** Back arm upper + forearm bone lengths in local space. */
  armBUp: number;
  armBFore: number;
  /** Shoulder positions relative to unleaned waist in local space. */
  shoulderFOff: Vec;
  shoulderBOff: Vec;
  /** Neck position relative to unleaned waist in local space. */
  neckOff: Vec;
  /** Distance from bow grip to bow string rest line (px). */
  braceHeight: number;
}

/** Default metrics matching Arjuna's rig at BASE_S = 0.21 (used in headless tests or fallback). */
export const DEFAULT_SKELETON_METRICS: SkeletonMetrics = {
  legHeight: 65.5,
  armFUp: 23.8,
  armFFore: 36.2,
  armBUp: 23.1,
  armBFore: 21.4,
  shoulderFOff: { x: 9.5, y: -29.7 },
  shoulderBOff: { x: -11.5, y: -26.8 },
  neckOff: { x: 1.0, y: -37.8 },
  braceHeight: 12.7,
};

/** Feature flag so reviewers can A/B compare the Stickman skeleton against the legacy rig. */
let stickmanEnabled = true;

export function isStickmanSkeletonEnabled(): boolean {
  const g = globalThis as { __ASTRA_STICKMAN__?: boolean };
  if (typeof g.__ASTRA_STICKMAN__ === "boolean") return g.__ASTRA_STICKMAN__;
  return stickmanEnabled;
}

export function setStickmanSkeletonEnabled(enabled: boolean): void {
  stickmanEnabled = enabled;
}

interface Spring1 {
  x: number;
  v: number;
}

interface SkeletonState {
  phase: ArcherPhase;
  phaseTime: number;
  lastTime: number;
  lastHp: number;
  lastDrawing: boolean;
  lastAimLocal: number;
  lastPower: number;
  /** Smoothed draw amount 0..1. */
  smoothPull: number;
  /** Smoothed local aim angle. */
  smoothAim: number;
  /** Aim angle captured at release for hold & follow-through. */
  releaseAim: number;
  /** Pull amount captured at release. */
  releasePull: number;
  /** Torso lean spring (local radians). */
  torso: Spring1;
  /** Head tilt spring (local radians). */
  head: Spring1;
  /** Pelvis X & Y bracing springs (local px). */
  pelvisX: Spring1;
  pelvisY: Spring1;
  /** Directional hit push springs (local px) affecting chest, head, arms. */
  hitX: Spring1;
  hitY: Spring1;
  /** Arm follow-through / jostle springs (local px). */
  drawHandOffX: Spring1;
  drawHandOffY: Spring1;
  bowHandOffX: Spring1;
  bowHandOffY: Spring1;
  /** Direction (-1 = backward from front impact, +1 = forward) & intensity of current hit reaction. */
  hitDir: -1 | 1;
  hitStrength: number;
  hitDuration: number;
  /** Visual root vertical lift spring (negative = upward hop during dodge). */
  rootLiftY: Spring1;
  /** Direction (-1 = backstep, +1 = forward lunge), elapsed time, & post-hop landing settle timer for dodge. */
  dodgeDir: -1 | 1;
  dodgeElapsed: number;
  dodgeSettle: number;
  /** Last computed pose for bow coupling. */
  lastPose: SkeletonPose | null;
}

function sp(x = 0): Spring1 {
  return { x, v: 0 };
}

function stepSpring(s: Spring1, target: number, stiffness: number, damping: number, dt: number): number {
  const acc = (target - s.x) * stiffness - s.v * damping;
  s.v += acc * dt;
  s.x += s.v * dt;
  return s.x;
}

function makeState(): SkeletonState {
  return {
    phase: "idle",
    phaseTime: 0,
    lastTime: -1,
    lastHp: -1,
    lastDrawing: false,
    lastAimLocal: -0.35,
    lastPower: 0,
    smoothPull: 0,
    smoothAim: -0.35,
    releaseAim: -0.35,
    releasePull: 0,
    torso: sp(0),
    head: sp(0),
    pelvisX: sp(0),
    pelvisY: sp(0),
    hitX: sp(0),
    hitY: sp(0),
    drawHandOffX: sp(0),
    drawHandOffY: sp(0),
    bowHandOffX: sp(0),
    bowHandOffY: sp(0),
    hitDir: -1,
    hitStrength: 0,
    hitDuration: 0.34,
    rootLiftY: sp(0),
    dodgeDir: -1,
    dodgeElapsed: 0,
    dodgeSettle: 0,
    lastPose: null,
  };
}

const STATES: Record<Side, SkeletonState> = {
  left: makeState(),
  right: makeState(),
};

export function resetSkeletons(): void {
  STATES.left = makeState();
  STATES.right = makeState();
}

export function getLastSkeletonPose(side: Side): SkeletonPose | null {
  return STATES[side].lastPose;
}

/** Injects a directional shockwave or hit impulse into the warrior's skeleton springs. */
export function impulseSkeleton(side: Side, localDirX: number, strength = 180): void {
  const st = STATES[side];
  const dir = localDirX >= 0 ? 1 : -1;
  const k = Math.min(1.6, Math.max(0.25, strength / 180));
  st.hitX.v += dir * 95 * k;
  st.hitY.v += 28 * k;
  st.torso.v += dir * 2.2 * k;
  st.head.v += dir * 3.4 * k;
  st.pelvisX.v += dir * 26 * k;
  st.pelvisY.v += 24 * k;
  st.drawHandOffX.v += dir * 65 * k;
  st.drawHandOffY.v += 35 * k;
  st.bowHandOffX.v += dir * 55 * k;
  st.bowHandOffY.v += 30 * k;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutCubic(t: number): number {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u;
}

function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function worldAngleToLocal(worldAngle: number, facing: 1 | -1): number {
  return Math.atan2(Math.sin(worldAngle), facing * Math.cos(worldAngle));
}

function localAngleToWorld(localAngle: number, facing: 1 | -1): number {
  return Math.atan2(Math.sin(localAngle), facing * Math.cos(localAngle));
}

function rotAround(p: Vec, pivot: Vec, ang: number): Vec {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const dx = p.x - pivot.x;
  const dy = p.y - pivot.y;
  return { x: pivot.x + dx * c - dy * s, y: pivot.y + dx * s + dy * c };
}

/** Two-bone planar IK solver shared with partsrig so skeleton elbows match painted arms. */
export function solveTwoBoneIK(
  root: Vec,
  target: Vec,
  l1: number,
  l2: number,
  bendDown: number,
  maxStretch = 0.985,
): { mid: Vec; end: Vec } {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  let d = Math.hypot(dx, dy) || 1e-4;
  const reach = l1 + l2;
  const minD = Math.max(2, Math.abs(l1 - l2) + 1.5);
  const maxD = reach * maxStretch;
  let end = target;
  if (d > maxD) {
    end = { x: root.x + (dx / d) * maxD, y: root.y + (dy / d) * maxD };
    d = maxD;
  } else if (d < minD) {
    end = { x: root.x + (dx / d) * minD, y: root.y + (dy / d) * minD };
    d = minD;
  }
  const dd = clamp(d, minD, reach * 0.999);
  const a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const ux = dx / (Math.hypot(dx, dy) || 1e-4);
  const uy = dy / (Math.hypot(dx, dy) || 1e-4);
  const mx = root.x + ux * a;
  const my = root.y + uy * a;
  let px = -uy;
  let py = ux;
  if (py * bendDown < 0) {
    px = -px;
    py = -py;
  }
  return { mid: { x: mx + px * h, y: my + py * h }, end };
}

const FEET_DY = 4;

/**
 * Advances the warrior's articulated skeleton by one visual frame and returns the solved pose
 * in both local and world coordinates, along with the locked bow & string targets.
 */
export function stepSkeleton(
  a: Archer,
  _pose: Pose,
  time: number,
  metrics: SkeletonMetrics = DEFAULT_SKELETON_METRICS,
): SkeletonPose {
  const st = STATES[a.side];
  const dt = st.lastTime < 0 ? 1 / 60 : clamp(time - st.lastTime, 0.001, 0.033);
  st.lastTime = time;

  const calm = settings().reducedMotion ? 0.35 : 1;
  const f = a.facing;
  const bodyScale = BODY_SCALE[a.warriorId] ?? 1;
  const restLocal = worldAngleToLocal(restAngle(f), f);
  const aimLocalRaw = worldAngleToLocal(a.aimAngle, f);
  const aimLocal = clamp(aimLocalRaw, -1.28, 0.72);

  // 1. Detect damage -> directional hit impulse (scaled by damage for crisp light flinches & heavy reels).
  let justHit = false;
  if (st.lastHp >= 0 && a.hp < st.lastHp - 0.01) {
    const dmg = st.lastHp - a.hp;
    const dmgFrac = clamp(dmg / Math.max(20, a.maxHp * 0.2), 0.65, 1.45);
    // Arrow comes from opponent unless recoil explicitly pushes forward.
    const impactDir: -1 | 1 = Math.abs(a.recoil) > 0.2 ? (a.recoil * f >= 0 ? 1 : -1) : -1;
    st.hitDir = impactDir;
    st.hitStrength = dmgFrac;
    st.hitDuration = lerp(0.34, 0.48, clamp((dmgFrac - 0.65) / 0.8, 0, 1));
    st.hitX.v += impactDir * (240 * dmgFrac) * calm;
    st.hitY.v += (82 * dmgFrac) * calm;
    st.torso.v += impactDir * (8.2 * dmgFrac) * calm;
    // Clear initial head inertia lag opposite the torso snap before the neck whips back.
    st.head.v -= impactDir * (3.6 * dmgFrac) * calm;
    st.pelvisX.v += impactDir * (92 * dmgFrac) * calm;
    st.pelvisY.v += (95 * dmgFrac) * calm;
    st.drawHandOffX.v += impactDir * (135 * dmgFrac) * calm;
    st.drawHandOffY.v += (55 * dmgFrac) * calm;
    st.bowHandOffX.v += impactDir * (125 * dmgFrac) * calm;
    st.bowHandOffY.v -= (40 * dmgFrac) * calm;
    justHit = true;
  }
  st.lastHp = a.hp;

  // 2. Detect release & dodge transitions.
  const justReleased = st.lastDrawing && !a.drawing && (st.lastPower > 0.03 || a.fireRecoil > 0.04);
  const justStartedDraw = !st.lastDrawing && a.drawing;
  const dodgeActive = a.dodgeTo !== null;
  if (dodgeActive) {
    const dir: -1 | 1 = (a.dodgeTo! - a.x) * f >= 0 ? 1 : -1;
    if (st.phase !== "dodge" || st.dodgeSettle < 0.22) {
      if (st.phase !== "dodge") {
        // Immediate athletic crouch & push-off impulse so frame 1 compresses and leans into the step.
        st.dodgeElapsed = 0;
        st.pelvisY.v += 220 * calm;
        st.pelvisX.v += dir * 190 * calm;
        st.torso.v += dir * 6.5 * calm;
        st.head.v -= dir * 3.8 * calm;
        st.bowHandOffX.v -= dir * 120 * calm;
        st.bowHandOffY.v += 70 * calm;
        st.drawHandOffX.v -= dir * 160 * calm;
      }
      st.dodgeDir = dir;
    }
    st.dodgeElapsed += dt;
    st.dodgeSettle = 0.24;
  } else if (st.dodgeSettle > 0) {
    st.dodgeElapsed += dt;
    st.dodgeSettle = Math.max(0, st.dodgeSettle - dt);
  } else {
    st.dodgeElapsed = 0;
  }

  // 3. Phase state machine.
  st.phaseTime += dt;
  const setPhase = (next: ArcherPhase): void => {
    if (st.phase !== next) {
      st.phase = next;
      st.phaseTime = 0;
    }
  };

  if (justHit) {
    // Always restart hit phase timer so consecutive hits re-snap cleanly.
    st.phase = "hit";
    st.phaseTime = 0;
    st.dodgeSettle = 0;
  } else if (dodgeActive) {
    setPhase("dodge");
  } else if (a.stun > 0 || a.bowed) {
    st.dodgeSettle = 0;
    setPhase("stagger");
  } else if (justReleased) {
    st.releaseAim = st.smoothAim;
    st.releasePull = Math.max(0.2, st.smoothPull);
    // Crisp release impulse: torso rebounds slightly upright, draw hand snaps back & slightly down.
    st.torso.v -= (1.5 + st.releasePull * 1.1) * calm;
    st.head.v += 0.65 * calm;
    st.pelvisY.v -= (18 + st.releasePull * 10) * calm;
    st.drawHandOffX.v -= (125 + st.releasePull * 65) * calm;
    st.drawHandOffY.v += (42 + st.releasePull * 24) * calm; // downward, NEVER upward
    st.bowHandOffX.v += (32 + st.releasePull * 18) * calm;
    st.bowHandOffY.v += (12 + st.releasePull * 8) * calm;
    setPhase("release");
  } else if (justStartedDraw) {
    st.dodgeSettle = 0;
    setPhase("nock");
  } else if (a.drawing) {
    st.dodgeSettle = 0;
    if (st.phase === "hit" && st.phaseTime < 0.16) {
      // Let hit snap read briefly before resuming draw.
    } else if (st.phase === "nock") {
      if (st.phaseTime >= 0.085 || a.aimPower > 0.25) setPhase("raise");
    } else if (st.phase === "raise") {
      if (st.phaseTime >= 0.11 || a.aimPower > 0.35) setPhase("draw");
    } else if (st.phase === "draw") {
      if (a.aimPower >= 0.88) setPhase("anchor");
    } else if (st.phase === "anchor") {
      if (a.aimPower < 0.82) setPhase("draw");
    } else {
      setPhase(a.aimPower >= 0.88 ? "anchor" : "draw");
    }
  } else {
    // Not drawing
    if (st.phase === "hit") {
      if (st.phaseTime >= st.hitDuration) setPhase("recover");
    } else if (st.phase === "dodge") {
      // Hold dodge briefly through the foot-plant / braking beat so the step reads as push-off -> stride -> plant.
      if (st.dodgeSettle <= 0) setPhase("recover");
    } else if (st.phase === "release") {
      if (st.phaseTime >= 0.065) setPhase("followThrough");
    } else if (st.phase === "followThrough") {
      if (st.phaseTime >= 0.26) setPhase("recover");
    } else if (st.phase === "recover") {
      if (st.phaseTime >= 0.34) setPhase("idle");
    } else if (st.phase === "stagger") {
      setPhase("recover");
    } else if (st.phase !== "idle") {
      setPhase("recover");
    }
  }

  st.lastDrawing = a.drawing;
  st.lastAimLocal = aimLocal;
  st.lastPower = a.aimPower;

  // 4. Smoothly track player pull and aim angle.
  const targetPull = a.drawing ? clamp(a.aimPower, 0, 1) : 0;
  if (a.drawing) {
    // Responsive yet silky-smooth pull tracking.
    st.smoothPull += (targetPull - st.smoothPull) * (1 - Math.exp(-dt * 20));
    st.smoothAim += (aimLocal - st.smoothAim) * (1 - Math.exp(-dt * 22));
  } else if (st.phase === "release" || st.phase === "followThrough") {
    st.smoothPull = 0;
    // Hold release aim briefly during release, then gently settle toward rest.
    const settle = st.phase === "release" ? 0 : easeOutCubic(st.phaseTime / 0.26) * 0.22;
    const goalAim = lerp(st.releaseAim, restLocal, settle);
    st.smoothAim += (goalAim - st.smoothAim) * (1 - Math.exp(-dt * 14));
  } else {
    st.smoothPull += (0 - st.smoothPull) * (1 - Math.exp(-dt * 16));
    const idleTarget = lerp(restLocal, aimLocal, 0.35);
    st.smoothAim += (idleTarget - st.smoothAim) * (1 - Math.exp(-dt * 9));
  }

  // 5. Phase-driven posture goals (torso lean, head tilt, pelvis bracing).
  const breath = a.alive ? Math.sin(time * 2.3 + (a.side === "left" ? 0 : 1.4)) * calm : 0;
  const aimDelta = clamp(st.smoothAim - restLocal, -0.55, 0.55);
  const pull = st.smoothPull;

  let torsoGoal = aimDelta * 0.36;
  let headGoal = 0;
  let pelvisXGoal = 0;
  let pelvisYGoal = breath * 0.9;
  let rootLiftYGoal = 0;
  let phaseBowTilt = 0;

  switch (st.phase) {
    case "idle":
      torsoGoal = aimDelta * 0.25 + breath * 0.012;
      headGoal = -torsoGoal * 0.45 + Math.sin(time * 1.4 + a.x) * 0.016 * calm;
      pelvisXGoal = 0;
      pelvisYGoal = breath * 1.1;
      break;
    case "nock": {
      const k = easeOutCubic(st.phaseTime / 0.085);
      torsoGoal = lerp(0.03, 0.06, k) * calm + aimDelta * 0.28;
      headGoal = 0.06 * k * calm;
      pelvisXGoal = -1.2 * k * calm;
      pelvisYGoal = 1.6 * k * calm;
      break;
    }
    case "raise": {
      const k = easeOutCubic(st.phaseTime / 0.11);
      torsoGoal = aimDelta * 0.42 - 0.03 * k * calm;
      headGoal = aimDelta * 0.25;
      pelvisXGoal = -2.2 * k * calm;
      pelvisYGoal = 2.6 * k * calm;
      break;
    }
    case "draw":
      // Classic archer brace: pelvis settles down & slightly back, chest opens into the draw.
      torsoGoal = aimDelta * 0.44 - (0.04 + 0.075 * pull) * calm;
      headGoal = -torsoGoal * 0.32 + aimDelta * 0.38;
      pelvisXGoal = -(2.0 + 3.8 * pull) * calm;
      pelvisYGoal = (2.2 + 3.4 * pull) * calm;
      break;
    case "anchor": {
      // Taut isometric hold at full draw with subtle high-tension micro-tremor.
      const tremor = Math.sin(time * 28) * 0.004 * calm;
      torsoGoal = aimDelta * 0.45 - 0.115 * calm + tremor;
      headGoal = -torsoGoal * 0.3 + aimDelta * 0.42;
      pelvisXGoal = -5.8 * calm;
      pelvisYGoal = 5.6 * calm;
      break;
    }
    case "release": {
      const k = easeOutCubic(st.phaseTime / 0.065);
      torsoGoal = aimDelta * 0.38 - (0.11 - 0.08 * k) * calm;
      headGoal = aimDelta * 0.35;
      pelvisXGoal = lerp(-5.5, -2.5, k) * calm;
      pelvisYGoal = lerp(5.2, 2.0, k) * calm;
      break;
    }
    case "followThrough": {
      const k = easeInOutCubic(st.phaseTime / 0.26);
      torsoGoal = aimDelta * 0.32 + lerp(-0.04, 0.015, k) * calm;
      headGoal = aimDelta * 0.3 * (1 - k * 0.5);
      pelvisXGoal = lerp(-2.5, -0.8, k) * calm;
      pelvisYGoal = lerp(2.0, 0.8, k) * calm;
      break;
    }
    case "recover": {
      const k = easeInOutCubic(st.phaseTime / 0.34);
      torsoGoal = lerp(torsoGoal, aimDelta * 0.25, k);
      headGoal = -torsoGoal * 0.4;
      pelvisXGoal = lerp(-0.8, 0, k);
      pelvisYGoal = lerp(0.8, breath * 1.0, k);
      break;
    }
    case "hit": {
      // Punchy directional snap-back with delayed head whiplash and knee buckle.
      const dur = Math.max(0.28, st.hitDuration);
      const snapIn = easeOutCubic(st.phaseTime / 0.075);
      const holdOut = 1 - easeInOutCubic(clamp((st.phaseTime - 0.085) / (dur - 0.085), 0, 1));
      const arc = snapIn * holdOut;
      const headLagIn = easeOutCubic(clamp((st.phaseTime - 0.035) / 0.09, 0, 1));
      const headHoldOut = 1 - easeInOutCubic(clamp((st.phaseTime - 0.13) / Math.max(0.12, dur - 0.11), 0, 1));
      const headArc = headLagIn * headHoldOut;
      const s = st.hitStrength;
      const d = st.hitDir;
      torsoGoal = aimDelta * 0.10 + d * (0.42 * s) * arc * calm;
      // Head initially lags opposite the torso snap, then whips back past torso angle.
      const initLag = (1 - headLagIn) * snapIn * (-d * 0.22 * s);
      headGoal = (initLag + d * (0.56 * s) * headArc) * calm;
      pelvisXGoal = d * (13.0 * s) * arc * calm;
      pelvisYGoal = (10.5 * s) * arc * calm;
      phaseBowTilt = d * (0.36 * s) * arc * calm;
      break;
    }
    case "stagger":
      if (a.bowed) {
        torsoGoal = 0.52;
        headGoal = 0.34;
        pelvisXGoal = 3.5;
        pelvisYGoal = 8.0;
        phaseBowTilt = 0.45 * calm;
      } else {
        // Heavy, woozy off-balance sway with phase-lagged head droop and buckled knees.
        const sway = Math.sin(time * 5.6) * calm;
        const swayLag = Math.sin(time * 5.6 - 0.8) * calm;
        torsoGoal = 0.22 * calm + sway * 0.16;
        headGoal = 0.24 * calm + swayLag * 0.21;
        pelvisXGoal = sway * 6.5;
        pelvisYGoal = (7.8 + Math.abs(sway) * 2.4) * calm;
        phaseBowTilt = (0.34 + sway * 0.1) * calm;
      }
      break;
    case "dodge": {
      const dir = st.dodgeDir;
      if (dodgeActive) {
        // 1) Crisp crouch compression at launch (0..0.04s), 2) athletic hop arc & strong lean into travel.
        const hopPhase = clamp((st.dodgeElapsed - 0.025) / 0.135, 0, 1);
        const hop = Math.sin(hopPhase * Math.PI);
        rootLiftYGoal = -12.5 * hop * bodyScale * calm;
        torsoGoal = dir * (0.44 + 0.08 * hop) * calm;
        headGoal = -dir * 0.30 * calm;
        pelvisXGoal = dir * 14.5 * calm;
        pelvisYGoal = lerp(16.0, 9.5, hop) * calm;
        // Bow dips and trails opposite the travel direction.
        phaseBowTilt = (0.30 - dir * 0.24) * calm;
      } else {
        // 3) Landing compression & braking counter-lean, then 4) smooth rise back to fighting guard.
        const k = clamp(1 - st.dodgeSettle / 0.24, 0, 1);
        rootLiftYGoal = 0;
        if (k < 0.45) {
          const pk = easeOutCubic(k / 0.45);
          torsoGoal = lerp(dir * 0.30, -dir * 0.14, pk) * calm;
          headGoal = -torsoGoal * 0.58;
          pelvisXGoal = lerp(dir * 12.0, -dir * 2.5, pk) * calm;
          pelvisYGoal = lerp(12.5, 16.5, pk) * calm;
          phaseBowTilt = lerp(0.28 - dir * 0.20, 0.22, pk) * calm;
        } else {
          const rk = easeInOutCubic((k - 0.45) / 0.55);
          torsoGoal = lerp(-dir * 0.14, 0, rk) * calm;
          headGoal = -torsoGoal * 0.55;
          pelvisXGoal = lerp(-dir * 2.5, 0, rk) * calm;
          pelvisYGoal = lerp(16.5, 1.5, rk) * calm;
          phaseBowTilt = lerp(0.22, 0, rk) * calm;
        }
      }
      break;
    }
  }

  // Incorporate game-level hit recoil & fire recoil subtly so external knocks always read.
  torsoGoal += (a.recoil * 0.008 * f - a.fireRecoil * 0.08) * calm;

  // Step 2nd-order damped springs (softer head spring during hit/stagger for organic lag).
  const headStiff = st.phase === "hit" || st.phase === "stagger" ? 120 : 165;
  const headDamp = st.phase === "hit" || st.phase === "stagger" ? 12.5 : 17;
  const torsoAngle = clamp(stepSpring(st.torso, torsoGoal, 155, 15.0, dt), -0.48, 0.56);
  const headAngle = clamp(stepSpring(st.head, headGoal, headStiff, headDamp, dt), -0.68, 0.68);
  const hitX = stepSpring(st.hitX, 0, 115, 13.5, dt);
  const hitY = stepSpring(st.hitY, 0, 125, 14.5, dt);
  const pelvisX = clamp(
    stepSpring(st.pelvisX, pelvisXGoal, 135, 14.5, dt) + hitX * 0.28,
    -18 * bodyScale,
    18 * bodyScale,
  );
  const pelvisY = clamp(
    stepSpring(st.pelvisY, pelvisYGoal, 140, 14.5, dt) + hitY * 0.26,
    -6 * bodyScale,
    18 * bodyScale,
  );
  const rootLiftY = clamp(
    stepSpring(st.rootLiftY, rootLiftYGoal, 220, 18.0, dt),
    -16 * bodyScale,
    2 * bodyScale,
  );
  const drawOffX = stepSpring(st.drawHandOffX, 0, 105, 13.5, dt);
  const drawOffY = stepSpring(st.drawHandOffY, 0, 105, 13.5, dt);
  const bowOffX = stepSpring(st.bowHandOffX, 0, 125, 15.5, dt);
  const bowOffY = stepSpring(st.bowHandOffY, 0, 125, 15.5, dt);

  // 6. Build articulated skeleton joints in archer-local space (origin at soles, +x forward, +y down).
  const legH = metrics.legHeight;
  const pelvis: Vec = { x: pelvisX, y: -legH + pelvisY };

  const spineRaw: Vec = { x: pelvis.x + metrics.neckOff.x * 0.45, y: pelvis.y + metrics.neckOff.y * 0.48 };
  const chestRaw: Vec = {
    x: pelvis.x + (metrics.shoulderFOff.x + metrics.shoulderBOff.x) * 0.5,
    y: pelvis.y + (metrics.shoulderFOff.y + metrics.shoulderBOff.y) * 0.5,
  };
  const neckRaw: Vec = { x: pelvis.x + metrics.neckOff.x, y: pelvis.y + metrics.neckOff.y };
  const shoulderFRaw: Vec = { x: pelvis.x + metrics.shoulderFOff.x, y: pelvis.y + metrics.shoulderFOff.y };
  const shoulderBRaw: Vec = { x: pelvis.x + metrics.shoulderBOff.x, y: pelvis.y + metrics.shoulderBOff.y };

  const spine = rotAround(spineRaw, pelvis, torsoAngle);
  const chest = rotAround(chestRaw, pelvis, torsoAngle);
  const neck = rotAround(neckRaw, pelvis, torsoAngle);
  const head: Vec = {
    x: neck.x + Math.sin(torsoAngle + headAngle) * 14 * bodyScale,
    y: neck.y - Math.cos(torsoAngle + headAngle) * 14 * bodyScale,
  };

  const shoulderF = rotAround(shoulderFRaw, pelvis, torsoAngle);
  const shoulderB = rotAround(shoulderBRaw, pelvis, torsoAngle);

  // Legs: ankles stay planted on the ground/chariot; knees flex with pelvis drop & weight shift.
  const footSpan = 16 * bodyScale;
  const ankleF: Vec = { x: footSpan, y: 0 };
  const ankleB: Vec = { x: -footSpan, y: 0 };
  const hipF: Vec = { x: pelvis.x + 6 * bodyScale, y: pelvis.y + 4 * bodyScale };
  const hipB: Vec = { x: pelvis.x - 6 * bodyScale, y: pelvis.y + 4 * bodyScale };
  const legSeg = legH * 0.54;
  const legF = solveTwoBoneIK(hipF, ankleF, legSeg, legSeg, 1, 0.995);
  const legB = solveTwoBoneIK(hipB, ankleB, legSeg, legSeg, 1, 0.995);
  const kneeF = legF.mid;
  const kneeB = legB.mid;

  // 7. Compute bow grip (front hand) and string nock (back hand) targets in local space.
  const bowAngleLocal = clamp(st.smoothAim + phaseBowTilt, -1.35, 0.95);
  const aimCos = Math.cos(bowAngleLocal);
  const aimSin = Math.sin(bowAngleLocal);

  const frontReach = metrics.armFUp + metrics.armFFore;

  // Desired front-arm extension fraction by phase (strictly <= 0.94 so arm never detaches from grip).
  let bowExt = 0.72;
  let bowDropLocal = 4 * bodyScale;
  let bowTrailX = 0;
  if (st.phase === "nock") {
    const k = easeOutCubic(st.phaseTime / 0.085);
    bowExt = lerp(0.72, 0.80, k);
    bowDropLocal = lerp(4, 1.5, k) * bodyScale;
  } else if (st.phase === "raise") {
    const k = easeOutCubic(st.phaseTime / 0.11);
    bowExt = lerp(0.80, 0.88, k);
    bowDropLocal = lerp(1.5, 0, k) * bodyScale;
  } else if (st.phase === "draw" || st.phase === "anchor") {
    bowExt = lerp(0.86, 0.93, pull);
    bowDropLocal = 0;
  } else if (st.phase === "release") {
    bowExt = 0.91;
    bowDropLocal = 1.5 * bodyScale;
  } else if (st.phase === "followThrough") {
    const k = easeOutCubic(st.phaseTime / 0.26);
    bowExt = lerp(0.91, 0.80, k);
    bowDropLocal = lerp(1.5, 4.5, k) * bodyScale;
  } else if (st.phase === "hit") {
    bowExt = 0.68;
    bowDropLocal = (7 + 6 * st.hitStrength) * bodyScale;
    bowTrailX = st.hitDir * 7 * st.hitStrength * bodyScale;
  } else if (st.phase === "stagger") {
    bowExt = a.bowed ? 0.62 : 0.68;
    bowDropLocal = (a.bowed ? 18 : 14) * bodyScale;
  } else if (st.phase === "dodge") {
    const settleK = dodgeActive ? 0 : clamp(1 - st.dodgeSettle / 0.24, 0, 1);
    bowExt = dodgeActive ? 0.62 : lerp(0.62, 0.72, settleK);
    bowDropLocal = (dodgeActive ? 14 : settleK < 0.45 ? lerp(14, 17, settleK / 0.45) : lerp(17, 4, (settleK - 0.45) / 0.55)) * bodyScale;
    bowTrailX = -st.dodgeDir * (dodgeActive ? 12 : lerp(10, 0, settleK)) * bodyScale * calm;
  }

  const gripDesired: Vec = {
    x: shoulderF.x + aimCos * (frontReach * bowExt) + bowTrailX + bowOffX + hitX * 0.38,
    y: shoulderF.y + aimSin * (frontReach * bowExt) + bowDropLocal + bowOffY + hitY * 0.38,
  };
  const frontIK = solveTwoBoneIK(shoulderF, gripDesired, metrics.armFUp, metrics.armFFore, 1, 0.96);
  const elbowF = frontIK.mid;
  const wristF = frontIK.end;

  // Back arm (string hand) target by phase.
  const brace = metrics.braceHeight;
  const stringLocked =
    st.phase === "nock" || st.phase === "raise" || st.phase === "draw" || st.phase === "anchor";

  let drawDesired: Vec;
  if (st.phase === "nock") {
    const k = easeOutCubic(st.phaseTime / 0.085);
    // Start slightly low near the quiver/hip and smoothly meet the string rest point.
    const restPt: Vec = { x: wristF.x - aimCos * (brace + 4 * bodyScale), y: wristF.y - aimSin * (brace + 4 * bodyScale) };
    const dipPt: Vec = { x: shoulderB.x + 8 * bodyScale, y: shoulderB.y + 18 * bodyScale };
    drawDesired = { x: lerp(dipPt.x, restPt.x, k), y: lerp(dipPt.y, restPt.y, k) };
  } else if (st.phase === "raise") {
    const k = easeOutCubic(st.phaseTime / 0.11);
    const pullPx = lerp(4, 10 + pull * 16, k) * bodyScale;
    drawDesired = {
      x: wristF.x - aimCos * (brace + pullPx),
      y: wristF.y - aimSin * (brace + pullPx),
    };
  } else if (st.phase === "draw" || st.phase === "anchor") {
    // Draw hand pulls straight back along -aimDir from the bow grip, scaling cleanly with player's pull.
    const maxPullPx = 30 * bodyScale;
    const pullPx = (5 + pull * maxPullPx);
    const tremor = st.phase === "anchor" ? Math.sin(time * 32) * 0.45 * calm : 0;
    drawDesired = {
      x: wristF.x - aimCos * (brace + pullPx) + tremor,
      y: wristF.y - aimSin * (brace + pullPx) + tremor * 0.5,
    };
  } else if (st.phase === "release") {
    // Crisp snap backward and slightly DOWNWARD past the anchor (never flung up!).
    const k = easeOutCubic(st.phaseTime / 0.065);
    const anchorPull = (8 + st.releasePull * 28) * bodyScale;
    const snapBack = lerp(anchorPull, anchorPull + 11 * bodyScale, k);
    drawDesired = {
      x: wristF.x - aimCos * (brace + snapBack) + drawOffX * 0.35,
      y: wristF.y - aimSin * (brace + snapBack) + lerp(2, 7 * bodyScale, k) + Math.max(0, drawOffY * 0.25),
    };
  } else if (st.phase === "followThrough") {
    // Natural archery follow-through: hand relaxes back behind shoulder and gently downward.
    const k = easeInOutCubic(st.phaseTime / 0.26);
    const endSnap: Vec = {
      x: shoulderB.x - 10 * bodyScale,
      y: shoulderB.y + 8 * bodyScale,
    };
    const relaxed: Vec = {
      x: shoulderB.x - 4 * bodyScale,
      y: shoulderB.y + 18 * bodyScale,
    };
    drawDesired = {
      x: lerp(endSnap.x, relaxed.x, k) + drawOffX * 0.25,
      y: lerp(endSnap.y, relaxed.y, k) + Math.max(0, drawOffY * 0.2),
    };
  } else if (st.phase === "hit") {
    // Natural recoil arm flinch/counterbalance pushed along hit direction.
    drawDesired = {
      x: shoulderB.x + (st.hitDir * 15 - 4) * bodyScale + hitX * 0.36 + drawOffX * 0.28,
      y: shoulderB.y + (26 + 5 * st.hitStrength) * bodyScale + hitY * 0.32 + drawOffY * 0.25,
    };
  } else if (st.phase === "stagger") {
    // Heavy, loose hanging arm that sways slightly with the dazed torso.
    const sway = Math.sin(time * 5.6 - 0.5) * calm;
    drawDesired = {
      x: shoulderB.x + (5 + sway * 6) * bodyScale,
      y: shoulderB.y + 34 * bodyScale,
    };
  } else if (st.phase === "dodge") {
    // Strong athletic counterbalance arm trailing behind the dodge direction, relaxing on settle.
    const settleK = dodgeActive ? 0 : clamp(1 - st.dodgeSettle / 0.24, 0, 1);
    const trail = dodgeActive ? 20 : lerp(17, 4, settleK);
    drawDesired = {
      x: shoulderB.x + (-st.dodgeDir * trail) * bodyScale + drawOffX * 0.22,
      y: shoulderB.y + (dodgeActive ? 24 : lerp(28, 30, settleK)) * bodyScale + drawOffY * 0.2,
    };
  } else {
    // Idle / recover: draw hand rests comfortably near the string / waist.
    const restPt: Vec = {
      x: wristF.x - aimCos * (brace + 2 * bodyScale),
      y: wristF.y - aimSin * (brace + 2 * bodyScale) + 6 * bodyScale + breath * 1.2,
    };
    const lowHang: Vec = {
      x: shoulderB.x + 6 * bodyScale,
      y: shoulderB.y + 29 * bodyScale + breath * 0.8,
    };
    const hipRest: Vec = {
      x: shoulderB.x + 12 * bodyScale,
      y: shoulderB.y + 19 * bodyScale + breath * 1.0,
    };
    const idleGoal: Vec = {
      x: lerp(hipRest.x, restPt.x, 0.45),
      y: lerp(hipRest.y, restPt.y, 0.45),
    };
    const k = st.phase === "recover" ? easeInOutCubic(st.phaseTime / 0.34) : 1;
    drawDesired = {
      x: lerp(lowHang.x, idleGoal.x, k) + drawOffX * 0.2,
      y: lerp(lowHang.y, idleGoal.y, k) + drawOffY * 0.2,
    };
  }

  // Clamp draw hand strictly within back-arm reach so it never detaches from the string nock.
  const backBend = stringLocked || st.phase === "release" ? -1 : 1;
  const backIK = solveTwoBoneIK(shoulderB, drawDesired, metrics.armBUp, metrics.armBFore, backBend, 0.96);
  const elbowB = backIK.mid;
  const wristB = backIK.end;

  // 8. Derive bow aim angle & exact string pull from the solved hands so grip and nock NEVER drift.
  let finalBowLocalAngle = bowAngleLocal;
  let pullDist = 0;
  if (stringLocked) {
    const vx = wristF.x - wristB.x;
    const vy = wristF.y - wristB.y;
    const handDist = Math.hypot(vx, vy);
    if (handDist > 6) {
      // Blend toward exact wristB -> wristF arrow axis so bow & arrow align cleanly with both hands.
      const handAngle = Math.atan2(vy, vx);
      const blend = st.phase === "nock" ? easeOutCubic(st.phaseTime / 0.085) * 0.65 : 0.85;
      finalBowLocalAngle = lerp(bowAngleLocal, handAngle, blend);
    }
    const fCos = Math.cos(finalBowLocalAngle);
    const fSin = Math.sin(finalBowLocalAngle);
    // Project (wristF - wristB) onto the bow's forward axis to get the exact string pull behind rest.
    const along = (wristF.x - wristB.x) * fCos + (wristF.y - wristB.y) * fSin;
    pullDist = Math.max(0, along - brace);
  }

  // Convert local joints to world space (including any vertical hop lift).
  const toWorld = (p: Vec): Vec => ({ x: a.x + p.x * f, y: a.y + FEET_DY + rootLiftY + p.y });
  const local: SkeletonJoints = {
    pelvis,
    spine,
    chest,
    neck,
    head,
    shoulderF,
    elbowF,
    wristF,
    shoulderB,
    elbowB,
    wristB,
    hipF,
    kneeF,
    ankleF,
    hipB,
    kneeB,
    ankleB,
  };
  const joints: SkeletonJoints = {
    pelvis: toWorld(pelvis),
    spine: toWorld(spine),
    chest: toWorld(chest),
    neck: toWorld(neck),
    head: toWorld(head),
    shoulderF: toWorld(shoulderF),
    elbowF: toWorld(elbowF),
    wristF: toWorld(wristF),
    shoulderB: toWorld(shoulderB),
    elbowB: toWorld(elbowB),
    wristB: toWorld(wristB),
    hipF: toWorld(hipF),
    kneeF: toWorld(kneeF),
    ankleF: toWorld(ankleF),
    hipB: toWorld(hipB),
    kneeB: toWorld(kneeB),
    ankleB: toWorld(ankleB),
  };

  const finalBowWorldAngle = localAngleToWorld(finalBowLocalAngle, f);
  const nockLocal: Vec = stringLocked
    ? {
        x: wristF.x - Math.cos(finalBowLocalAngle) * (brace + pullDist),
        y: wristF.y - Math.sin(finalBowLocalAngle) * (brace + pullDist),
      }
    : {
        x: wristF.x - Math.cos(finalBowLocalAngle) * brace,
        y: wristF.y - Math.sin(finalBowLocalAngle) * brace,
      };

  const stanceShear = clamp(pelvisX / Math.max(36, legH), -0.34, 0.34);
  const stanceSquash = clamp(pelvisY / Math.max(36, legH), -0.10, 0.28);

  const result: SkeletonPose = {
    phase: st.phase,
    phaseTime: st.phaseTime,
    joints,
    local,
    torsoAngle,
    headAngle,
    pelvisOffset: { x: pelvisX, y: pelvisY },
    stanceShear,
    stanceSquash,
    rootLiftY,
    bow: {
      grip: joints.wristF,
      nock: toWorld(nockLocal),
      aimAngle: finalBowWorldAngle,
      pullDist,
      stringLocked,
      showArrow: stringLocked,
    },
    hitImpulse: { x: hitX, y: hitY },
  };
  st.lastPose = result;
  return result;
}
