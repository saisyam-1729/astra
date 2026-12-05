import { describe, expect, it } from "vitest";
import { predict, scoreShot } from "../src/engine/physics";
import { solveAim } from "../src/ai/brain";
import { GROUND_Y } from "../src/engine/math";

const flat = () => GROUND_Y;

describe("predict", () => {
  const base = { origin: { x: 300, y: 600 }, angle: -0.7, power: 0.8, astra: "basic" as const, wind: 0, surface: flat };

  it("ends at the ground and moves toward the aim direction", () => {
    const pts = predict(base);
    const last = pts[pts.length - 1];
    expect(last.y).toBeGreaterThanOrEqual(GROUND_Y);
    expect(last.x).toBeGreaterThan(base.origin.x);
  });

  it("is deterministic", () => {
    expect(predict(base)).toEqual(predict(base));
  });

  it("is pushed by wind", () => {
    const calm = predict(base).at(-1)!;
    const gust = predict({ ...base, wind: 80 }).at(-1)!;
    expect(gust.x).toBeGreaterThan(calm.x);
  });

  it("ignores wind for Vayu", () => {
    const a = predict({ ...base, astra: "vayu", wind: 0 }).at(-1)!;
    const b = predict({ ...base, astra: "vayu", wind: 80 }).at(-1)!;
    expect(Math.abs(a.x - b.x)).toBeLessThan(2);
  });

  it("flies farther with more power", () => {
    const weak = predict({ ...base, power: 0.4 }).at(-1)!;
    const strong = predict({ ...base, power: 1 }).at(-1)!;
    expect(strong.x).toBeGreaterThan(weak.x);
  });
});

describe("AI aim solver", () => {
  it("lands a near-perfect shot close to the target", () => {
    const target = { x: 1200, y: 600 };
    const aim = solveAim({
      fromX: 400, fromY: 600, facing: 1, targetX: target.x, targetY: target.y,
      wind: 0, astra: "basic", skill: 1, surface: flat,
    });
    const miss = scoreShot({
      origin: { x: 400, y: 600 }, angle: aim.angle, power: aim.power, astra: "basic",
      wind: 0, surface: flat, target, mode: "body",
    });
    expect(miss).toBeLessThan(120);
  });

  it("aims leftward when facing left", () => {
    const aim = solveAim({
      fromX: 1300, fromY: 600, facing: -1, targetX: 500, targetY: 600,
      wind: 0, astra: "basic", skill: 1, surface: flat,
    });
    expect(Math.cos(aim.angle)).toBeLessThan(0);
  });
});
