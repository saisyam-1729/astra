import { describe, it, expect, beforeEach } from "vitest";
import type { Archer } from "../src/engine/types";
import { computePose, restAngle } from "../src/entities/pose";
import {
  DEFAULT_SKELETON_METRICS,
  getLastSkeletonPose,
  impulseSkeleton,
  isStickmanSkeletonEnabled,
  resetSkeletons,
  setStickmanSkeletonEnabled,
  stepSkeleton,
} from "../src/render/skeleton";

function makeArcher(overrides: Partial<Archer> = {}): Archer {
  const facing = overrides.facing ?? 1;
  return {
    side: facing === 1 ? "left" : "right",
    name: "Arjuna",
    title: "Gandivadhari",
    tint: "#f5d782",
    hp: 100,
    maxHp: 100,
    tapas: 100,
    x: facing === 1 ? 260 : 1020,
    y: 560,
    anchor: facing === 1 ? 260 : 1020,
    facing,
    alive: true,
    selected: "basic",
    aimAngle: restAngle(facing),
    aimPower: 0,
    drawing: false,
    stringVib: 0,
    recoil: 0,
    burn: 0,
    burnDps: 0,
    poison: 0,
    poisonDps: 0,
    wheel: 0,
    damaged: false,
    ragdoll: null,
    skill: 1,
    diff: 1,
    aura: 0,
    warriorId: "arjuna",
    stun: 0,
    veil: 0,
    blind: 0,
    icchaUsed: false,
    basicCount: 0,
    regenAcc: 0,
    narayana: 0,
    bowed: false,
    enraged: false,
    shotLock: 0,
    horseHp: 100,
    chariotHp: 100,
    horsesDown: false,
    wrecked: false,
    dodgeCd: 0,
    dodgeTo: null,
    armor: 0,
    horseHit: 0,
    chariotHit: 0,
    fireRecoil: 0,
    hitFlash: 0,
    grace: 0,
    extraShots: 0,
    aggression: 0.5,
    bowId: "gandiva",
    ...overrides,
  };
}

function stepFrames(a: Archer, startT: number, frames: number, dt = 1 / 60) {
  let t = startT;
  let pose = stepSkeleton(a, computePose(a, t), t, DEFAULT_SKELETON_METRICS);
  for (let i = 1; i < frames; i++) {
    t += dt;
    pose = stepSkeleton(a, computePose(a, t), t, DEFAULT_SKELETON_METRICS);
  }
  return { pose, t };
}

describe("stickman duel skeleton", () => {
  beforeEach(() => {
    resetSkeletons();
    setStickmanSkeletonEnabled(true);
  });

  it("flows through idle -> nock -> raise -> draw -> anchor -> release -> followThrough -> recover -> idle", () => {
    const a = makeArcher();
    let t = 0;
    const seen = new Set<string>();

    // Idle
    let r = stepFrames(a, t, 5);
    t = r.t;
    seen.add(r.pose.phase);
    expect(r.pose.phase).toBe("idle");

    // Begin drawing: nock -> raise -> draw -> anchor
    a.drawing = true;
    a.aimAngle = -0.45;
    a.aimPower = 0.1;
    r = stepFrames(a, t + 1 / 60, 2);
    t = r.t;
    seen.add(r.pose.phase);
    expect(r.pose.phase).toBe("nock");

    // Advance into raise
    r = stepFrames(a, t + 1 / 60, 6);
    t = r.t;
    seen.add(r.pose.phase);
    expect(r.pose.phase).toBe("raise");

    // Draw smoothly to mid pull
    a.aimPower = 0.55;
    r = stepFrames(a, t + 1 / 60, 12);
    t = r.t;
    seen.add(r.pose.phase);
    expect(r.pose.phase).toBe("draw");
    expect(r.pose.bow.stringLocked).toBe(true);
    expect(r.pose.bow.pullDist).toBeGreaterThan(8);

    // Full draw -> anchor
    a.aimPower = 0.95;
    r = stepFrames(a, t + 1 / 60, 15);
    t = r.t;
    seen.add(r.pose.phase);
    expect(r.pose.phase).toBe("anchor");
    const anchorWristB = { ...r.pose.local.wristB };

    // Release -> snap
    a.drawing = false;
    a.aimPower = 0;
    a.fireRecoil = 0.5;
    r = stepFrames(a, t + 1 / 60, 2);
    t = r.t;
    seen.add(r.pose.phase);
    expect(r.pose.phase).toBe("release");
    expect(r.pose.bow.stringLocked).toBe(false);

    // Follow-through: draw hand moves back & slightly down (NEVER flung upward above head)
    r = stepFrames(a, t + 1 / 60, 10);
    t = r.t;
    seen.add(r.pose.phase);
    expect(r.pose.phase).toBe("followThrough");
    expect(r.pose.local.wristB.y).toBeGreaterThan(anchorWristB.y - 4);
    expect(r.pose.local.wristB.y).toBeGreaterThan(r.pose.local.head.y + 10);

    // Recover -> idle
    a.fireRecoil = 0;
    r = stepFrames(a, t + 1 / 60, 20);
    t = r.t;
    seen.add(r.pose.phase);
    expect(r.pose.phase).toBe("recover");

    r = stepFrames(a, t + 1 / 60, 30);
    t = r.t;
    seen.add(r.pose.phase);
    expect(r.pose.phase).toBe("idle");

    for (const ph of ["idle", "nock", "raise", "draw", "anchor", "release", "followThrough", "recover"]) {
      expect(seen.has(ph)).toBe(true);
    }
  });

  it("locks front hand to bow grip and back hand to string nock during draw for both facings", () => {
    for (const facing of [1, -1] as const) {
      resetSkeletons();
      const a = makeArcher({ facing, drawing: true, aimAngle: facing === 1 ? -0.5 : Math.PI + 0.5, aimPower: 0.8 });
      const { pose } = stepFrames(a, 0, 25);

      const gripErr = Math.hypot(pose.joints.wristF.x - pose.bow.grip.x, pose.joints.wristF.y - pose.bow.grip.y);
      expect(gripErr).toBeLessThan(0.01);

      const nockErr = Math.hypot(pose.joints.wristB.x - pose.bow.nock.x, pose.joints.wristB.y - pose.bow.nock.y);
      expect(nockErr).toBeLessThan(2.5);
      expect(pose.bow.pullDist).toBeGreaterThan(10);
      expect(getLastSkeletonPose(a.side)).toBe(pose);
    }
  });

  it("reacts directionally to hits and springs back, and supports stagger and dodge phases", () => {
    const a = makeArcher();
    let r = stepFrames(a, 0, 5);
    const neutralTorso = r.pose.torsoAngle;

    // Take a heavy hit pushing backward
    a.hp = 60;
    a.recoil = -18;
    r = stepFrames(a, r.t + 1 / 60, 3);
    expect(r.pose.phase).toBe("hit");
    expect(r.pose.hitImpulse.x).toBeLessThan(-1);
    expect(r.pose.torsoAngle).toBeLessThan(neutralTorso - 0.02);

    // Recover back toward neutral
    a.recoil = 0;
    r = stepFrames(a, r.t + 1 / 60, 45);
    expect(Math.abs(r.pose.hitImpulse.x)).toBeLessThan(1.5);

    // Stagger on stun
    a.stun = 1.5;
    r = stepFrames(a, r.t + 1 / 60, 4);
    expect(r.pose.phase).toBe("stagger");

    // Dodge
    a.stun = 0;
    a.dodgeTo = a.x - 60;
    r = stepFrames(a, r.t + 1 / 60, 3);
    expect(r.pose.phase).toBe("dodge");
  });

  it("exposes feature flag toggle cleanly", () => {
    expect(isStickmanSkeletonEnabled()).toBe(true);
    setStickmanSkeletonEnabled(false);
    expect(isStickmanSkeletonEnabled()).toBe(false);
    setStickmanSkeletonEnabled(true);
    expect(isStickmanSkeletonEnabled()).toBe(true);
  });

  it("scales hit reaction by damage, exhibits head lag, and keeps front hand locked to bow", () => {
    // Light hit vs heavy hit comparison
    const runHit = (dmg: number, facing: 1 | -1) => {
      resetSkeletons();
      const a = makeArcher({ facing, side: facing === 1 ? "left" : "right" });
      let r = stepFrames(a, 0, 10);
      const neutralTorso = r.pose.torsoAngle;
      a.hp = a.maxHp - dmg;
      a.recoil = -facing * (dmg * 0.2);
      // Immediate impact frame (t = +16ms): torso snaps back while head lags opposite
      const early = stepFrames(a, r.t + 1 / 60, 1);
      // Peak recoil (~100ms)
      let peakTorsoDelta = 0;
      let peakPelvisDrop = 0;
      let maxGripErr = 0;
      let cur = early;
      for (let i = 0; i < 12; i++) {
        cur = stepFrames(a, cur.t + 1 / 60, 1);
        peakTorsoDelta = Math.max(peakTorsoDelta, Math.abs(cur.pose.torsoAngle - neutralTorso));
        peakPelvisDrop = Math.max(peakPelvisDrop, cur.pose.pelvisOffset.y);
        const gripErr = Math.hypot(
          cur.pose.joints.wristF.x - cur.pose.bow.grip.x,
          cur.pose.joints.wristF.y - cur.pose.bow.grip.y,
        );
        maxGripErr = Math.max(maxGripErr, gripErr);
      }
      return { early: early.pose, peakTorsoDelta, peakPelvisDrop, maxGripErr, neutralTorso };
    };

    const light = runHit(12, 1);
    const heavy = runHit(30, 1);
    const enemyHit = runHit(14, -1);

    expect(heavy.peakTorsoDelta).toBeGreaterThan(light.peakTorsoDelta);
    expect(heavy.peakPelvisDrop).toBeGreaterThan(light.peakPelvisDrop);
    expect(light.peakTorsoDelta).toBeGreaterThan(0.08);
    expect(enemyHit.peakTorsoDelta).toBeGreaterThan(0.08);
    expect(heavy.maxGripErr).toBeLessThan(0.01);
    expect(enemyHit.maxGripErr).toBeLessThan(0.01);
    // On the first impact frame, head inertia lags slightly forward relative to the backward torso snap
    expect(heavy.early.torsoAngle).toBeLessThan(heavy.neutralTorso);
    expect(heavy.early.headAngle).toBeGreaterThan(heavy.early.torsoAngle);
  });

  it("drives directional crouch, counter-tilt, and foot-plant settle for both dodge directions", () => {
    for (const dir of [-1, 1] as const) {
      resetSkeletons();
      const a = makeArcher({ facing: 1 });
      let r = stepFrames(a, 0, 10);

      // Active dodge movement (~120ms): crouch, hop arc (rootLiftY < 0), lean into travel
      a.dodgeTo = a.x + dir * 76;
      let minRootLiftY = 0;
      for (let i = 0; i < 6; i++) {
        r = stepFrames(a, r.t + 1 / 60, 1);
        minRootLiftY = Math.min(minRootLiftY, r.pose.rootLiftY);
      }
      expect(r.pose.phase).toBe("dodge");
      expect(r.pose.pelvisOffset.y).toBeGreaterThan(4);
      expect(minRootLiftY).toBeLessThan(-2);
      expect(Math.sign(r.pose.torsoAngle)).toBe(dir);
      // Head counter-tilts opposite the torso drive to keep eyes on target
      expect(Math.sign(r.pose.headAngle)).toBe(-dir);

      // Movement finishes: stays in dodge briefly for foot-plant braking beat before recover -> idle
      a.x = a.dodgeTo;
      a.dodgeTo = null;
      r = stepFrames(a, r.t + 1 / 60, 3);
      expect(r.pose.phase).toBe("dodge");

      r = stepFrames(a, r.t + 1 / 60, 12);
      expect(r.pose.phase).toBe("recover");

      r = stepFrames(a, r.t + 1 / 60, 25);
      expect(r.pose.phase).toBe("idle");
      expect(Math.abs(r.pose.rootLiftY)).toBeLessThan(0.5);
    }
  });

  it("sways torso and droops bow naturally during stagger/stun without folding back arm", () => {
    resetSkeletons();
    const a = makeArcher({ facing: 1 });
    let r = stepFrames(a, 0, 10);
    const idleBowY = r.pose.local.wristF.y;

    a.stun = 1.6;
    const r1 = stepFrames(a, r.t + 1 / 60, 15);
    const r2 = stepFrames(a, r1.t + 1 / 60, 20);
    expect(r1.pose.phase).toBe("stagger");
    expect(r2.pose.phase).toBe("stagger");
    // Bow droops lower while stunned (larger +y in local coords)
    expect(r1.pose.local.wristF.y).toBeGreaterThan(idleBowY + 4);
    // Back hand hangs comfortably low (avoiding akimbo/chicken-wing fold near shoulder)
    const backHandDrop = r1.pose.local.wristB.y - r1.pose.local.shoulderB.y;
    expect(backHandDrop).toBeGreaterThan(22);
    // Torso visibly sways between frames
    expect(Math.abs(r2.pose.torsoAngle - r1.pose.torsoAngle)).toBeGreaterThan(0.02);
  });
});
