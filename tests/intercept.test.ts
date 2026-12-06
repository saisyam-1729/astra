import { describe, expect, it } from "vitest";
import { ASTRAS } from "../src/astras/catalog";
import { GRAVITY, launchSpeed } from "../src/engine/math";
import { projectPath, solveIntercept, type Incoming } from "../src/engine/intercept";

const flat = () => 720;

function enemyShot(): Incoming {
  // A shaft loosed from the right archer toward the left one.
  return { x: 1300, y: 560, vx: -900, vy: -260, gravityScale: 1, windScale: 1, radius: 7 };
}

/** Flies our shaft and the enemy's with the game's own update and reports their closest approach. */
function closest(angle: number, power: number, target: Incoming, wind: number, lead = 0): number {
  const def = ASTRAS.basic;
  const dt = 1 / 120;
  let ex = target.x, ey = target.y, evx = target.vx, evy = target.vy;
  let t = 0;
  for (; t < lead; t += dt) {
    evx += wind * target.windScale * dt;
    evy += GRAVITY * target.gravityScale * dt;
    ex += evx * dt;
    ey += evy * dt;
  }
  const speed = launchSpeed(power, def.speedMul);
  let x = 380 + Math.cos(angle) * 24, y = 560 + Math.sin(angle) * 24;
  let vx = Math.cos(angle) * speed, vy = Math.sin(angle) * speed;
  let best = Infinity;
  for (let i = 0; i < 200; i++) {
    evx += wind * target.windScale * dt;
    evy += GRAVITY * target.gravityScale * dt;
    ex += evx * dt;
    ey += evy * dt;
    vx += wind * def.windScale * dt;
    vy += GRAVITY * def.gravityScale * dt;
    x += vx * dt;
    y += vy * dt;
    best = Math.min(best, Math.hypot(x - ex, y - ey));
  }
  return best;
}

describe("solveIntercept", () => {
  it("finds a shot that meets an incoming shaft", () => {
    const target = enemyShot();
    const s = solveIntercept({ origin: { x: 380, y: 560 }, facing: 1, astra: "basic", wind: 0, surface: flat, target });
    expect(s).not.toBeNull();
    expect(s!.miss).toBeLessThan(20);
    expect(closest(s!.angle, s!.power, target, 0)).toBeLessThan(20);
  });

  it("accounts for wind and a quick-draw delay", () => {
    const target = enemyShot();
    const s = solveIntercept({ origin: { x: 380, y: 560 }, facing: 1, astra: "basic", wind: 90, surface: flat, target, lead: 0.07 });
    expect(s).not.toBeNull();
    expect(closest(s!.angle, s!.power, target, 90, 0.07)).toBeLessThan(22);
  });

  it("works for a left-facing archer by mirroring", () => {
    const target: Incoming = { x: 380, y: 560, vx: 900, vy: -260, gravityScale: 1, windScale: 1, radius: 7 };
    const s = solveIntercept({ origin: { x: 1300, y: 560 }, facing: -1, astra: "basic", wind: 0, surface: flat, target });
    expect(s).not.toBeNull();
    expect(Math.cos(s!.angle)).toBeLessThan(0);
  });

  it("gives up on a shaft that cannot be reached", () => {
    const target: Incoming = { x: 1300, y: -2000, vx: -900, vy: -900, gravityScale: 0, windScale: 0, radius: 7 };
    expect(solveIntercept({ origin: { x: 380, y: 560 }, facing: 1, astra: "basic", wind: 0, surface: flat, target })).toBeNull();
  });

  it("meets the shaft near a tapped spot on its trajectory", () => {
    const target = enemyShot();
    const path = projectPath(target, 0, 1.6, flat);
    const near = path[Math.floor(path.length * 0.7)];
    const sol = solveIntercept({ origin: { x: 380, y: 560 }, facing: 1, astra: "basic", wind: 0, surface: flat, target, near });
    expect(sol).not.toBeNull();
    // The solution's meeting time must correspond to a path point close to the tap.
    const hit = path[Math.min(path.length - 1, Math.round((sol?.time ?? 0) * 120))];
    expect(Math.hypot(hit.x - near.x, hit.y - near.y)).toBeLessThan(140);
  });
});
