/**
 * Warriors built from painted parts (see tools/build_part_rigs.py): legs and dhoti, torso, head and
 * two arms. Each arm is a two-bone chain solved from the shoulder to the bow grip (front arm) or the
 * string hand (back arm), so the arms follow the aim and the draw instead of being baked into a pose.
 */
import type { Archer, Pose, Vec } from "../engine/types";
import { restAngle } from "../engine/math";
import { settings } from "../engine/settings";
import { BODY_SCALE } from "../entities/pose";
import { getSheet } from "./assets";
import { RIG_PARTS } from "./rigparts.generated";
import type { SheetName } from "./assets";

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
export function drawPartsRig(ctx: CanvasRenderingContext2D, a: Archer, pose: Pose, time: number, wind: number): boolean {
  const rig = RIG_OF[rigKey(a.warriorId, a.name)];
  if (!rig) return false;
  const img = getSheet(rig.sheet);
  if (!img) return false;
  parts = RIG_PARTS[rig.id];
  S = BASE_S * (BODY_SCALE[a.warriorId] ?? 1);
  const calm = settings().reducedMotion ? 0.3 : 1;
  const f = a.facing;
  // Local frame: origin at the feet, x forward (mirrored for facing), y down.
  const loc = (p: Vec): Vec => ({ x: (p.x - a.x) * f, y: p.y - (a.y + FEET_DY) });

  const bob = Math.sin(time * 2.2 + a.x) * 1.2 * calm;
  const bowDrop = a.bowed ? 14 : 0;
  const pants = part("pants");
  const waist = joint("pants", "waist");
  const waistPt: Vec = { x: 0, y: -(pants.h - waist.y) * S + bob * 0.5 + bowDrop * 0.6 };

  ctx.save();
  ctx.translate(a.x, a.y + FEET_DY);
  ctx.scale(f, 1);

  // Cloth and legs.
  const sway = (Math.sin(time * 2.1 + a.x * 0.02) * 0.05 + wind * f * 0.00035) * calm;
  drawPart(ctx, img, "skirt", waistPt, "waist", sway * 0.6);
  drawPart(ctx, img, "pants", waistPt, "waist");

  // Upper body leans with aim, bows for Pranam, slumps when stunned, and kicks on release/hit.
  const delta = Math.max(-0.4, Math.min(0.45, a.aimAngle - restAngle(f)));
  const stunLean = a.stun > 0 ? 0.14 + Math.sin(time * 8) * 0.06 * calm : 0;
  const bowLean = a.bowed ? 0.52 : 0;
  const lean = (a.bowed ? bowLean : (f < 0 ? -delta : delta) * 0.5 + stunLean) + (a.recoil * 0.006 * f - a.fireRecoil * 0.12) * calm;
  ctx.save();
  ctx.translate(waistPt.x, waistPt.y);
  ctx.rotate(lean);
  ctx.translate(-waistPt.x, -waistPt.y);

  const torso = part("torso");
  const hip = joint("torso", "hip");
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

  const bone = (j0: string, j1: string, n: PartName): number => {
    const p0 = joint(n, j0);
    const p1 = joint(n, j1);
    return Math.hypot(p1.x - p0.x, p1.y - p0.y) * S;
  };
  const back = solveElbow(shoulderB, stringT, bone("top", "bottom", "armBUp"), bone("elbow", "hand", "armBFore"), -1);
  const front = solveElbow(shoulderF, gripT, bone("top", "bottom", "armFUp"), bone("elbow", "hand", "armFFore"), 1);

  drawPart(ctx, img, "sash", { x: waistPt.x, y: waistPt.y + 4 }, "knot", sway);
  drawBone(ctx, img, "armBUp", "top", "bottom", shoulderB, back.elbow);
  ctx.drawImage(img, torso.x, torso.y, torso.w, torso.h, torsoAt.x, torsoAt.y, torso.w * S, torso.h * S);
  drawPart(ctx, img, "head", neck, "neck", (a.bowed ? 0.35 : -lean * 0.4) + (a.stun > 0 ? Math.sin(time * 9) * 0.12 : Math.sin(time * 1.3 + a.x) * 0.015) * calm);
  drawBone(ctx, img, "armBFore", "elbow", "hand", back.elbow, back.hand);
  drawBone(ctx, img, "armFUp", "top", "bottom", shoulderF, front.elbow);
  drawBone(ctx, img, "armFFore", "elbow", "hand", front.elbow, front.hand);
  ctx.restore();
  ctx.restore();
  return true;
}
