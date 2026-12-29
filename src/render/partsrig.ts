/**
 * Warriors built from painted parts (see tools/build_part_rigs.py): legs and dhoti, torso, head and
 * two arms. Each arm is a two-bone chain solved from the shoulder to the bow grip (front arm) or the
 * string hand (back arm), so the arms follow the aim and the draw instead of being baked into a pose.
 */
import type { Archer, Pose, Side, Vec } from "../engine/types";
import { restAngle } from "../engine/math";
import { settings } from "../engine/settings";
import { BODY_SCALE } from "../entities/pose";
import { getSheet } from "./assets";
import { RIG_PARTS } from "./rigparts.generated";
import {
  impulseSkeleton,
  isStickmanSkeletonEnabled,
  resetSkeletons,
  stepSkeleton,
  type SkeletonMetrics,
} from "./skeleton";
import type { SheetName } from "./assets";

interface ClothRibbon {
  x: number[];
  px: number[];
  impulse: number;
}

interface RigPhys {
  lean: number;
  leanV: number;
  headRot: number;
  headV: number;
  stanceY: number;
  stanceV: number;
  lastHp: number;
  lastDrawing: boolean;
  lastX: number;
  lastTime: number;
  skirt: ClothRibbon;
  sash: ClothRibbon;
}

const BANDS = 6;

function makeRibbon(): ClothRibbon {
  return {
    x: new Array(BANDS + 1).fill(0),
    px: new Array(BANDS + 1).fill(0),
    impulse: 0,
  };
}

function makeRigPhys(): RigPhys {
  return {
    lean: 0,
    leanV: 0,
    headRot: 0,
    headV: 0,
    stanceY: 0,
    stanceV: 0,
    lastHp: -1,
    lastDrawing: false,
    lastX: 0,
    lastTime: -1,
    skirt: makeRibbon(),
    sash: makeRibbon(),
  };
}

const PHYS: Record<Side, RigPhys> = {
  left: makeRigPhys(),
  right: makeRigPhys(),
};

export function resetRigPhysics(): void {
  PHYS.left = makeRigPhys();
  PHYS.right = makeRigPhys();
  resetSkeletons();
}

/** Injects a shockwave impulse into a warrior's cloth ribbons and stance/torso springs. */
export function impulseRigShockwave(side: Side, dirX: number, strength = 220): void {
  const st = PHYS[side];
  const s = dirX >= 0 ? 1 : -1;
  st.skirt.impulse += s * strength * 0.65;
  st.sash.impulse += s * strength;
  st.leanV += -s * Math.min(1.8, strength * 0.004);
  st.headV += -s * Math.min(2.4, strength * 0.006);
  st.stanceV += Math.min(22, strength * 0.07);
  impulseSkeleton(side, dirX, strength);
}

function stepRibbon(
  r: ClothRibbon,
  localWind: number,
  bodyVelX: number,
  dt: number,
  time: number,
  phase: number,
  stiffness: number,
  flutter: number,
  calm: number
): void {
  const dt2 = dt * dt;
  const windForce = Math.max(-95, Math.min(95, localWind)) * 1.45 * calm;
  const drag = Math.max(-220, Math.min(220, -bodyVelX * 0.55)) * calm;
  r.x[0] = 0;
  r.px[0] = 0;
  for (let i = 1; i <= BANDS; i++) {
    const vf = i / BANDS;
    const cur = r.x[i];
    const vel = (cur - r.px[i]) * 0.88;
    r.px[i] = cur;
    const wave = Math.sin(time * (5.2 + Math.abs(localWind) * 0.035) - vf * 4.2 + phase) * flutter * vf * calm;
    const force =
      windForce * (0.3 + 0.7 * vf) +
      wave +
      (drag + r.impulse * calm) * vf -
      cur * stiffness * (1.2 - 0.6 * vf);
    let next = cur + vel + force * dt2;
    // Soft neighbor smoothing keeps adjacent horizontal strips seamless.
    next = next * 0.82 + r.x[i - 1] * 0.18;
    r.x[i] = Math.max(-34 * vf, Math.min(34 * vf, next));
  }
  r.impulse *= Math.max(0, 1 - dt * 10);
}

/** Draws a flowing cloth part (`skirt` or `sash`) as BANDS sheared horizontal strips driven by Verlet physics. */
function drawClothPart(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  name: PartName,
  at: Vec,
  anchor: string,
  ribbon: ClothRibbon
): void {
  const p = part(name);
  const j = joint(name, anchor);
  const sh = p.h / BANDS;
  const dh = sh * S;
  const dw = p.w * S;
  const baseX = at.x - j.x * S;
  const baseY = at.y - j.y * S;

  for (let i = 0; i < BANDS; i++) {
    const dx0 = ribbon.x[i];
    const dx1 = ribbon.x[i + 1];
    const midX = (dx0 + dx1) * 0.5;
    const shear = (dx1 - dx0) / Math.max(dh, 1);
    ctx.save();
    ctx.translate(baseX + midX, baseY + i * dh);
    ctx.transform(1, 0, shear * 0.75, 1, 0, 0);
    // 1px vertical overlap eliminates subpixel hairline seams between strips.
    ctx.drawImage(img, p.x, p.y + i * sh, p.w, sh + 0.8, 0, 0, dw, dh + 0.6);
    ctx.restore();
  }
}

type RigId = keyof typeof RIG_PARTS;
type PartName = keyof (typeof RIG_PARTS)["arjuna"];

/** Which rig (atlas + joints) a warrior is drawn with; warriors not listed keep their soft-body sprite. */
const RIG_OF: Partial<Record<string, { id: RigId; sheet: SheetName }>> = {
  arjuna: { id: "arjuna", sheet: "arjunaRig" },
  karna: { id: "karna", sheet: "karnaRig" },
  bhishma: { id: "bheeshma", sheet: "bheeshmaRig" },
  ashwatthama: { id: "ashwathama", sheet: "ashwathamaRig" },
  drona: { id: "drona", sheet: "dronaRig" },
  ekalavya: { id: "ekalavya", sheet: "ekalavyaRig" },
  indrajit: { id: "indrajit", sheet: "indrajitRig" },
  ravana: { id: "ravana", sheet: "ravanaRig" },
  bhagadatta: { id: "bhagadatta", sheet: "bhagadattaRig" },
  kumbhakarna: { id: "kumbhakarna", sheet: "kumbhakarnaRig" },
  uttara: { id: "uttara", sheet: "uttaraRig" },
  jayadratha: { id: "jayadratha", sheet: "jayadrathaRig" },
};

/** Opponents with no warrior identity (Uttara, Jayadratha) are matched by name. */
function rigKey(warriorId: string, name: string): string {
  if (warriorId !== "none") return warriorId;
  return /uttara/i.test(name) ? "uttara" : /jayadratha/i.test(name) ? "jayadratha" : "none";
}

export function hasPartsRig(warriorId: string, name = ""): boolean {
  return RIG_OF[rigKey(warriorId, name)] !== undefined;
}

let parts: (typeof RIG_PARTS)[RigId] = RIG_PARTS.arjuna;

/** World pixels per atlas pixel. */
const BASE_S = 0.21;
let S = BASE_S;
/** How far the soles sit below the archer's standing line. */
const FEET_DY = 4;

interface Joint {
  x: number;
  y: number;
}

function part(name: PartName): (typeof RIG_PARTS)["arjuna"][PartName] {
  return parts[name] as (typeof RIG_PARTS)["arjuna"][PartName];
}

function joint(name: PartName, key: string): Joint {
  const j = (part(name).joints as Record<string, readonly [number, number]>)[key];
  return { x: j[0], y: j[1] };
}

function drawPart(ctx: CanvasRenderingContext2D, img: HTMLImageElement, name: PartName, at: Vec, anchor: string, angle = 0, scale = 1): void {
  const p = part(name);
  const j = joint(name, anchor);
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.drawImage(img, p.x, p.y, p.w, p.h, -j.x * S, -j.y * S, p.w * S, p.h * S);
  ctx.restore();
}

/** Draws a part so that its joint `a` lands on A and joint `b` on B (rotating and stretching along the bone). */
function drawBone(ctx: CanvasRenderingContext2D, img: HTMLImageElement, name: PartName, a: string, b: string, A: Vec, B: Vec): void {
  const ja = joint(name, a);
  const jb = joint(name, b);
  const rest = Math.atan2(jb.y - ja.y, jb.x - ja.x);
  const restLen = Math.hypot(jb.x - ja.x, jb.y - ja.y) * S;
  const ang = Math.atan2(B.y - A.y, B.x - A.x);
  const len = Math.hypot(B.x - A.x, B.y - A.y);
  const p = part(name);
  ctx.save();
  ctx.translate(A.x, A.y);
  ctx.rotate(ang - rest);
  ctx.scale(len / restLen, 1);
  ctx.drawImage(img, p.x, p.y, p.w, p.h, -ja.x * S, -ja.y * S, p.w * S, p.h * S);
  ctx.restore();
}

/** Two-bone IK in the plane: elbow position for shoulder S0, hand target T, bone lengths l1, l2. */
function solveElbow(s0: Vec, t: Vec, l1: number, l2: number, bendDown: number): { elbow: Vec; hand: Vec } {
  const dx = t.x - s0.x;
  const dy = t.y - s0.y;
  let d = Math.hypot(dx, dy) || 1e-3;
  const reach = l1 + l2;
  const maxD = reach * 1.12;
  let hand = t;
  if (d > maxD) {
    hand = { x: s0.x + (dx / d) * maxD, y: s0.y + (dy / d) * maxD };
    d = maxD;
  }
  const dd = Math.min(d, reach * 0.999);
  const a = (l1 * l1 - l2 * l2 + dd * dd) / (2 * dd);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const ux = dx / d;
  const uy = dy / d;
  const mx = s0.x + ux * a;
  const my = s0.y + uy * a;
  // Perpendicular, picked so the elbow sits on the requested side (positive = lower on screen).
  let px = -uy;
  let py = ux;
  if (py * bendDown < 0) {
    px = -px;
    py = -py;
  }
  return { elbow: { x: mx + px * h, y: my + py * h }, hand };
}

/**
 * Draws the warrior at the archer's position. The context is in world space; the figure is mirrored
 * for facing inside. Returns false until the part atlas has loaded.
 */
export function drawPartsRig(
  ctx: CanvasRenderingContext2D,
  a: Archer,
  pose: Pose,
  time: number,
  wind: number,
  braceHeight = 12.7,
): boolean {
  const rig = RIG_OF[rigKey(a.warriorId, a.name)];
  if (!rig) return false;
  const img = getSheet(rig.sheet);
  if (!img) return false;
  parts = RIG_PARTS[rig.id];
  S = BASE_S * (BODY_SCALE[a.warriorId] ?? 1);
  const calm = settings().reducedMotion ? 0.3 : 1;
  const f = a.facing;
  const st = PHYS[a.side];
  const dt = st.lastTime < 0 ? 1 / 60 : Math.min(0.033, Math.max(0.001, time - st.lastTime));
  const bodyVelX = st.lastTime < 0 ? 0 : ((a.x - st.lastX) * f) / dt;
  st.lastTime = time;
  st.lastX = a.x;

  // Detect hit damage -> directional hit-stagger & cloth impulse.
  if (st.lastHp >= 0 && a.hp < st.lastHp - 0.01) {
    const dmg = st.lastHp - a.hp;
    st.leanV -= Math.min(3.2, Math.max(0.7, dmg * 0.085)) * calm;
    st.headV -= Math.min(4.8, Math.max(1.3, dmg * 0.15)) * calm;
    st.stanceV += Math.min(32, Math.max(8, dmg * 0.8)) * calm;
    st.skirt.impulse -= Math.min(180, dmg * 5.0);
    st.sash.impulse -= Math.min(240, dmg * 6.5);
  }
  st.lastHp = a.hp;

  // Detect arrow release -> follow-through recoil snap.
  if (st.lastDrawing && !a.drawing) {
    st.leanV -= 1.3 * calm;
    st.headV += 0.55 * calm;
    st.stanceV -= 13 * calm;
    st.sash.impulse -= 115;
    st.skirt.impulse -= 75;
  }
  st.lastDrawing = a.drawing;

  // Local frame: origin at the feet, x forward (mirrored for facing), y down.
  const loc = (p: Vec): Vec => ({ x: (p.x - a.x) * f, y: p.y - (a.y + FEET_DY) });

  const pull = a.drawing ? a.aimPower : 0;
  const stanceGoal = pull * 4.2 * calm;
  st.stanceV += ((stanceGoal - st.stanceY) * 95 - st.stanceV * 14) * dt;
  st.stanceY += st.stanceV * dt;

  const bob = Math.sin(time * 2.2 + a.x) * 1.2 * calm;
  const bowDrop = a.bowed ? 14 : 0;
  const pants = part("pants");
  const waist = joint("pants", "waist");
  const torso = part("torso");
  const hip = joint("torso", "hip");
  const bone = (j0: string, j1: string, n: PartName): number => {
    const p0 = joint(n, j0);
    const p1 = joint(n, j1);
    return Math.hypot(p1.x - p0.x, p1.y - p0.y) * S;
  };

  if (isStickmanSkeletonEnabled()) {
    const legHeight = (pants.h - waist.y) * S;
    const jSF = joint("torso", "shoulderF");
    const jSB = joint("torso", "shoulderB");
    const jNeck = joint("torso", "neck");
    const metrics: SkeletonMetrics = {
      legHeight,
      armFUp: bone("top", "bottom", "armFUp"),
      armFFore: bone("elbow", "hand", "armFFore"),
      armBUp: bone("top", "bottom", "armBUp"),
      armBFore: bone("elbow", "hand", "armBFore"),
      shoulderFOff: { x: (jSF.x - hip.x) * S, y: (jSF.y - hip.y) * S },
      shoulderBOff: { x: (jSB.x - hip.x) * S, y: (jSB.y - hip.y) * S },
      neckOff: { x: (jNeck.x - hip.x) * S, y: (jNeck.y - hip.y) * S },
      braceHeight,
    };
    const skel = stepSkeleton(a, pose, time, metrics);
    const waistPt: Vec = skel.local.pelvis;

    // Step Verlet cloth ribbons for skirt & sash.
    stepRibbon(st.skirt, wind * f, bodyVelX, dt, time, a.x * 0.03, 22, 22, calm);
    stepRibbon(st.sash, wind * f - st.leanV * 24, bodyVelX, dt, time, a.x * 0.05 + 1.4, 14, 34, calm);

    ctx.save();
    ctx.translate(a.x, a.y + FEET_DY + skel.rootLiftY);
    ctx.scale(f, 1);

    // Flowing Verlet skirt anchored at pelvis.
    drawClothPart(ctx, img, "skirt", waistPt, "waist", st.skirt);

    // Grounded legs/dhoti bracing: soles stay planted at y = 0 while pelvis shifts & bends knees.
    ctx.save();
    ctx.transform(1 + skel.stanceSquash * 0.35, 0, -skel.stanceShear, 1 - skel.stanceSquash, 0, 0);
    drawPart(ctx, img, "pants", { x: 0, y: -legHeight }, "waist");
    ctx.restore();

    const lean = skel.torsoAngle;
    ctx.save();
    ctx.translate(waistPt.x, waistPt.y);
    ctx.rotate(lean);
    ctx.translate(-waistPt.x, -waistPt.y);

    const torsoAt: Vec = { x: waistPt.x - hip.x * S, y: waistPt.y - hip.y * S };
    const at = (j: Joint): Vec => ({ x: torsoAt.x + j.x * S, y: torsoAt.y + j.y * S });
    const shoulderB = at(jSB);
    const shoulderF = at(jSF);
    const neck = at(jNeck);

    // Bring solved skeleton elbows/wrists back into the unrotated torso frame so painted bones sit on them exactly.
    const unlean = (p: Vec): Vec => {
      const c = Math.cos(-lean);
      const s = Math.sin(-lean);
      const dx = p.x - waistPt.x;
      const dy = p.y - waistPt.y;
      return { x: waistPt.x + dx * c - dy * s, y: waistPt.y + dx * s + dy * c };
    };
    const backElbow = unlean(skel.local.elbowB);
    const backHand = unlean(skel.local.wristB);
    const frontElbow = unlean(skel.local.elbowF);
    const frontHand = unlean(skel.local.wristF);

    drawClothPart(ctx, img, "sash", { x: waistPt.x, y: waistPt.y + 4 }, "knot", st.sash);
    drawBone(ctx, img, "armBUp", "top", "bottom", shoulderB, backElbow);
    ctx.drawImage(img, torso.x, torso.y, torso.w, torso.h, torsoAt.x, torsoAt.y, torso.w * S, torso.h * S);
    drawPart(ctx, img, "head", neck, "neck", skel.headAngle);
    drawBone(ctx, img, "armBFore", "elbow", "hand", backElbow, backHand);
    drawBone(ctx, img, "armFUp", "top", "bottom", shoulderF, frontElbow);
    drawBone(ctx, img, "armFFore", "elbow", "hand", frontElbow, frontHand);
    ctx.restore();
    ctx.restore();
    return true;
  }

  // Legacy rig path (kept behind isStickmanSkeletonEnabled() flag for A/B comparison).
  const waistPt: Vec = { x: 0, y: -(pants.h - waist.y) * S + bob * 0.5 + bowDrop * 0.6 + st.stanceY };

  // Step Verlet cloth ribbons for skirt & sash.
  stepRibbon(st.skirt, wind * f, bodyVelX, dt, time, a.x * 0.03, 22, 22, calm);
  stepRibbon(st.sash, wind * f - st.leanV * 24, bodyVelX, dt, time, a.x * 0.05 + 1.4, 14, 34, calm);

  ctx.save();
  ctx.translate(a.x, a.y + FEET_DY);
  ctx.scale(f, 1);

  // Flowing Verlet skirt and legs.
  drawClothPart(ctx, img, "skirt", waistPt, "waist", st.skirt);
  drawPart(ctx, img, "pants", waistPt, "waist");

  // Upper body: 2nd-order damped spring lean for weight, draw brace, recoil overshoot & settle.
  const delta = Math.max(-0.4, Math.min(0.45, a.aimAngle - restAngle(f)));
  const aimLean = (f < 0 ? -delta : delta) * 0.5;
  const drawBrace = -0.075 * pull * calm;
  const stunLean = a.stun > 0 ? 0.14 + Math.sin(time * 8) * 0.06 * calm : 0;
  const bowLean = a.bowed ? 0.52 : 0;
  const leanGoal =
    (a.bowed ? bowLean : aimLean + drawBrace + stunLean) +
    (a.recoil * 0.006 * f - a.fireRecoil * 0.12) * calm;
  st.leanV += ((leanGoal - st.lean) * 115 - st.leanV * 15) * dt;
  st.lean += st.leanV * dt;
  const lean = st.lean;

  ctx.save();
  ctx.translate(waistPt.x, waistPt.y);
  ctx.rotate(lean);
  ctx.translate(-waistPt.x, -waistPt.y);

  const torsoAt: Vec = { x: waistPt.x - hip.x * S, y: waistPt.y - hip.y * S + bob };
  const at = (j: Joint): Vec => ({ x: torsoAt.x + j.x * S, y: torsoAt.y + j.y * S });
  const shoulderB = at(joint("torso", "shoulderB"));
  const shoulderF = at(joint("torso", "shoulderF"));
  const neck = at(joint("torso", "neck"));

  // The shoulders live in the leaned frame; bring the game's targets into it as well.
  const unlean = (p: Vec): Vec => {
    const c = Math.cos(-lean);
    const s = Math.sin(-lean);
    const dx = p.x - waistPt.x;
    const dy = p.y - waistPt.y;
    return { x: waistPt.x + dx * c - dy * s, y: waistPt.y + dx * s + dy * c };
  };
  const gripT = unlean(loc(pose.bow));
  const stringT = unlean(loc(pose.hand));

  const back = solveElbow(shoulderB, stringT, bone("top", "bottom", "armBUp"), bone("elbow", "hand", "armBFore"), -1);
  const front = solveElbow(shoulderF, gripT, bone("top", "bottom", "armFUp"), bone("elbow", "hand", "armFFore"), 1);

  drawClothPart(ctx, img, "sash", { x: waistPt.x, y: waistPt.y + 4 }, "knot", st.sash);
  drawBone(ctx, img, "armBUp", "top", "bottom", shoulderB, back.elbow);
  ctx.drawImage(img, torso.x, torso.y, torso.w, torso.h, torsoAt.x, torsoAt.y, torso.w * S, torso.h * S);

  // Independent head spring: sights subtly along aim elevation and snaps crisply on hit/recoil.
  const sightTilt = a.drawing ? aimLean * 0.42 : 0;
  const headGoal =
    (a.bowed ? 0.35 : -lean * 0.4 + sightTilt) +
    (a.stun > 0 ? Math.sin(time * 9) * 0.12 : Math.sin(time * 1.3 + a.x) * 0.015) * calm;
  st.headV += ((headGoal - st.headRot) * 150 - st.headV * 16) * dt;
  st.headRot += st.headV * dt;
  drawPart(ctx, img, "head", neck, "neck", st.headRot);
  drawBone(ctx, img, "armBFore", "elbow", "hand", back.elbow, back.hand);
  drawBone(ctx, img, "armFUp", "top", "bottom", shoulderF, front.elbow);
  drawBone(ctx, img, "armFFore", "elbow", "hand", front.elbow, front.hand);
  ctx.restore();
  ctx.restore();
  return true;
}
