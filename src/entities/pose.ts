import type { Archer, Pose, RagdollPart } from "../engine/types";
import { restAngle } from "../engine/math";

/** Warriors drawn larger than the rest; their hit shapes grow with them. */
export const BODY_SCALE: Partial<Record<string, number>> = { kumbhakarna: 1.24, ravana: 1.1, bhagadatta: 1.05 };

export function computePose(a: Archer, time: number): Pose {
  const k = BODY_SCALE[a.warriorId] ?? 1;
  const facing = a.facing;
  const bob = a.alive ? Math.sin(time * 2.2 + (a.side === "left" ? 0 : 1.3)) * 1.6 : 0;
  const bowDrop = a.bowed ? 18 : 0;
  const stunSway = a.stun > 0 ? Math.sin(time * 9) * 4 : 0;
  const lean = a.recoil - a.fireRecoil * facing * 8 + stunSway;
  const hip = { x: a.x + lean * 0.3, y: a.y - 30 + bob + bowDrop * 0.55 };
  const chest = { x: hip.x + facing * (a.bowed ? 14 : 1) + lean * 0.5, y: hip.y - 34 + bowDrop * 0.45 + (a.stun > 0 ? 5 : 0) };
  const head = { x: chest.x + facing * (a.bowed ? 12 : 1) + stunSway * 0.6, y: chest.y - (a.bowed ? 14 : 24) + (a.stun > 0 ? 4 : 0) };
  const shoulder = { x: chest.x + facing * 2, y: chest.y - 2 };
  const rest = restAngle(facing);
  const angle = a.bowed
    ? facing > 0 ? 0.85 : Math.PI - 0.85
    : a.drawing
      ? a.aimAngle
      : rest + (a.aimAngle - rest) * 0.72;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const reach = 36;
  const bow = { x: shoulder.x + cos * reach, y: shoulder.y + sin * reach };
  const pull = a.drawing ? 12 + a.aimPower * 30 : 8 + Math.sin(time * 40) * a.stringVib * 6;
  const hand = { x: bow.x - cos * pull, y: bow.y - sin * pull };
  const elbow = {
    x: (shoulder.x + hand.x) * 0.5 - sin * facing * 10,
    y: (shoulder.y + hand.y) * 0.5 + 6,
  };
  const px = -sin;
  const py = cos;
  const bowLen = 28;
  const tipA = { x: bow.x + px * bowLen, y: bow.y + py * bowLen };
  const tipB = { x: bow.x - px * bowLen, y: bow.y - py * bowLen };
  const bowCtrl = { x: bow.x + cos * 14, y: bow.y + sin * 14 };
  const footL = { x: a.x - 16, y: a.y };
  const footR = { x: a.x + 18, y: a.y };
  const kneeL = { x: a.x - 12 + Math.sin(time * 1.4) * 2, y: a.y - 16 };
  const kneeR = { x: a.x + 14, y: a.y - 16 };
  const hits = [
    { x: head.x, y: head.y - (k - 1) * 46, r: 13 * k, kind: "head" as const },
    { x: chest.x, y: chest.y + 2 - (k - 1) * 22, r: 14 * k, kind: "torso" as const },
    { x: hip.x, y: hip.y, r: 12 * k, kind: "torso" as const },
    { x: elbow.x, y: elbow.y, r: 7, kind: "limb" as const },
    { x: hand.x, y: hand.y, r: 6, kind: "limb" as const },
    { x: kneeL.x, y: kneeL.y, r: 7, kind: "limb" as const },
    { x: kneeR.x, y: kneeR.y, r: 7, kind: "limb" as const },
    { x: (kneeL.x + footL.x) / 2, y: (kneeL.y + footL.y) / 2, r: 6, kind: "limb" as const },
    { x: (kneeR.x + footR.x) / 2, y: (kneeR.y + footR.y) / 2, r: 6, kind: "limb" as const },
  ];
  return { hip, chest, head, shoulder, elbow, bow, hand, kneeL, kneeR, footL, footR, tipA, tipB, bowCtrl, hits };
}

export function makeRagdoll(a: Archer, time: number): RagdollPart[] {
  const pose = computePose(a, time);
  const pts = [pose.head, pose.chest, pose.hip, pose.hand, pose.elbow, pose.kneeL, pose.footL, pose.kneeR, pose.footR];
  return pts.map((p) => ({
    x: p.x,
    y: p.y,
    vx: (Math.random() - 0.5) * 280 + a.facing * -40,
    vy: -160 - Math.random() * 220,
    r: 5,
  }));
}

export function idleAim(a: Archer): void {
  if (a.drawing) return;
  const rest = restAngle(a.facing);
  a.aimAngle += (rest - a.aimAngle) * 0.08;
  a.aimPower += (0 - a.aimPower) * 0.12;
}

export { restAngle };
