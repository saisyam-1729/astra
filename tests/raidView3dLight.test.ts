import { describe, expect, it } from "vitest";
import * as THREE from "three";
import {
  CASTER_HEIGHT, CASTER_MARGIN, createSkyPainter, fitShadowBox, fogDensityAt, LANKA_MOOD, NORMAL_MOOD, sunDirection,
} from "../src/raid/light3d";
import { GRID } from "../src/raid/model";
import {
  chooseQuality, FrameGovernor, pixelRatioFor, QUALITY_TIERS, SLOW_HOLD_MS, WARMUP_FRAMES,
} from "../src/raid/quality3d";

const desktop = { width: 1280, coarsePointer: false };
const phone = { width: 390, coarsePointer: true };

describe("quality tier choice", () => {
  it("picks by device when nothing is asked for", () => {
    expect(chooseQuality(desktop)).toEqual({ quality: "high", pinned: false });
    expect(chooseQuality(phone)).toEqual({ quality: "low", pinned: false });
    expect(chooseQuality({ width: 767, coarsePointer: false }).quality).toBe("low");
    expect(chooseQuality({ width: 768, coarsePointer: false }).quality).toBe("high");
    expect(chooseQuality({ width: 1280, coarsePointer: true }).quality).toBe("low");
  });

  it("puts the global override above the URL, and the URL above the device", () => {
    expect(chooseQuality({ ...phone, search: "?quality=high" })).toEqual({ quality: "high", pinned: true });
    expect(chooseQuality({ ...desktop, override: "low", search: "?quality=high" })).toEqual({ quality: "low", pinned: true });
  });

  it("ignores values it does not know", () => {
    expect(chooseQuality({ ...desktop, override: "ultra", search: "?quality=max" })).toEqual({ quality: "high", pinned: false });
    expect(chooseQuality({ ...desktop, override: "ultra", search: "?quality=low" })).toEqual({ quality: "low", pinned: true });
  });

  it("caps the pixel ratio and shadow map by tier", () => {
    expect(pixelRatioFor("high", 3)).toBe(2);
    expect(pixelRatioFor("low", 2)).toBe(1.25);
    expect(pixelRatioFor("low", 1)).toBe(1);
    expect(QUALITY_TIERS.high.shadowMapSize).toBe(2048);
    expect(QUALITY_TIERS.low.shadowMapSize).toBe(512);
  });
});

describe("automatic step-down", () => {
  /** Feeds a steady frame time and returns how much time passed before it fired, or null. */
  function run(g: FrameGovernor, ms: number, totalMs: number): number | null {
    for (let t = ms; t <= totalMs; t += ms) if (g.sample(ms)) return t;
    return null;
  }

  function warmed(): FrameGovernor {
    const g = new FrameGovernor();
    for (let i = 0; i < WARMUP_FRAMES; i++) expect(g.sample(200)).toBe(false);
    return g;
  }

  it("ignores the warm-up frames", () => {
    expect(warmed().average).toBe(0);
  });

  it("fires after a sustained slow spell of 1.5 to 2 seconds", () => {
    const at = run(warmed(), 40, 10_000);
    expect(at).not.toBeNull();
    expect(at!).toBeGreaterThanOrEqual(1500);
    expect(at!).toBeLessThanOrEqual(2000);
  });

  it("never fires at 60 fps, or right at the threshold", () => {
    expect(run(warmed(), 16.7, 20_000)).toBeNull();
    expect(run(warmed(), 28, 20_000)).toBeNull();
  });

  it("shrugs off a single hitch", () => {
    const g = warmed();
    expect(run(g, 16, 2000)).toBeNull();
    expect(g.sample(900)).toBe(false);
    expect(run(g, 16, 5000)).toBeNull();
  });

  it("starts the hold again once frames recover", () => {
    const g = warmed();
    expect(run(g, 40, SLOW_HOLD_MS - 200)).toBeNull();
    expect(run(g, 8, 2000)).toBeNull();
    expect(g.average).toBeLessThan(28);
    expect(run(g, 40, SLOW_HOLD_MS - 200)).toBeNull();
  });

  it("does not count a hidden tab or an open menu as a slow frame", () => {
    const g = warmed();
    for (let i = 0; i < 20; i++) expect(g.sample(5000)).toBe(false);
    expect(g.average).toBe(0);
  });

  it("warms up again after a reset", () => {
    const g = warmed();
    run(g, 40, 1000);
    g.reset();
    expect(g.average).toBe(0);
    for (let i = 0; i < WARMUP_FRAMES; i++) g.sample(200);
    expect(g.average).toBe(0);
  });
});

describe.each([["normal", NORMAL_MOOD], ["lanka", LANKA_MOOD]] as const)("%s light", (_name, mood) => {
  const target = new THREE.Vector3(GRID / 2, 0, GRID / 2);
  const toSun = sunDirection(mood.sunElevation);
  const sunPos = toSun.clone().multiplyScalar(40).add(target);
  const box = fitShadowBox(sunPos, target);
  const camera = new THREE.OrthographicCamera(box.left, box.right, box.top, box.bottom, box.near, box.far);
  camera.position.copy(sunPos);
  camera.lookAt(target);
  camera.updateMatrixWorld(true);
  const inside = (p: THREE.Vector3): boolean => {
    const v = p.clone().project(camera);
    return Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) <= 1;
  };

  it("keeps the sun low", () => {
    expect(toSun.length()).toBeCloseTo(1);
    expect(mood.sunElevation).toBeGreaterThanOrEqual(22);
    expect(mood.sunElevation).toBeLessThanOrEqual(26);
    expect(THREE.MathUtils.radToDeg(Math.asin(toSun.y))).toBeCloseTo(mood.sunElevation);
  });

  it("holds every caster, and the ground its shadow lands on, inside the shadow box", () => {
    for (const x of [-CASTER_MARGIN, GRID / 2, GRID + CASTER_MARGIN]) {
      for (const z of [-CASTER_MARGIN, GRID / 2, GRID + CASTER_MARGIN]) {
        for (const y of [0, CASTER_HEIGHT / 2, CASTER_HEIGHT]) {
          const p = new THREE.Vector3(x, y, z);
          expect(inside(p)).toBe(true);
          expect(inside(p.addScaledVector(toSun, -y / toSun.y))).toBe(true);
        }
      }
    }
  });

  it("fits far tighter than the old 40 x 40 box", () => {
    expect((box.right - box.left) * (box.top - box.bottom)).toBeLessThan(40 * 40 * 0.45);
    expect(box.near).toBeGreaterThan(1);
    expect(box.far - box.near).toBeLessThan(69);
  });

  it("meets the fog colour at the horizon", () => {
    const paint = createSkyPainter(mood);
    const c = new THREE.Color();
    for (let a = 0; a < 8; a++) {
      paint(new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), c);
      expect(c.getHex()).toBe(mood.horizon);
    }
    expect(paint(new THREE.Vector3(0, 1, 0), c).getHex()).not.toBe(mood.horizon);
  });

  it("keeps the fort clear of fog however far back the camera stands", () => {
    for (const d of [8, 30, 60, 120]) {
      const amount = 1 - Math.exp(-((fogDensityAt(mood.fogDensity, d) * d) ** 2));
      expect(amount).toBeLessThan(0.06);
    }
  });
});
