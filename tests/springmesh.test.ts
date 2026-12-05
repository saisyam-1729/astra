import { describe, expect, it } from "vitest";
import { SpringMesh } from "../src/entities/springmesh";

function run(mesh: SpringMesh, seconds: number, wind = 0, flutter = 0, dt = 1 / 60): void {
  for (let t = 0; t < seconds; t += dt) mesh.step(dt, wind, t, flutter);
}

describe("SpringMesh", () => {
  it("stays at rest with no forces", () => {
    const m = new SpringMesh(7, 11);
    run(m, 2);
    expect(m.maxOffset()).toBe(0);
  });

  it("pins the feet and weights impulses toward the head", () => {
    const m = new SpringMesh(7, 11);
    m.kick(100);
    run(m, 0.1);
    const foot = (m.rows - 1) * m.cols + 3;
    expect(m.ox[foot]).toBe(0);
    expect(m.oy[foot]).toBe(0);
    const head = 3;
    const waist = 5 * m.cols + 3;
    expect(Math.abs(m.ox[head])).toBeGreaterThan(Math.abs(m.ox[waist]));
  });

  it("moves in the direction it was kicked, then settles back", () => {
    const m = new SpringMesh(7, 11);
    m.kick(120);
    run(m, 0.12);
    expect(m.ox[3]).toBeGreaterThan(1);
    run(m, 4);
    expect(m.maxOffset()).toBeLessThan(0.3);
  });

  it("spreads a disturbance through neighbours", () => {
    const m = new SpringMesh(7, 11);
    // Disturb only one node; its neighbours should pick up motion.
    const i = 4 * m.cols + 3;
    m.vx[i] = 200;
    run(m, 0.15);
    expect(Math.abs(m.ox[i + 1])).toBeGreaterThan(0.05);
    expect(Math.abs(m.ox[i - m.cols])).toBeGreaterThan(0.05);
  });

  it("lets cloth catch the wind far more than the torso", () => {
    const m = new SpringMesh(7, 11);
    run(m, 3, 40, 1);
    // Skirt hem on the trailing side versus the upper chest.
    const hem = 8 * m.cols;
    const chest = 3 * m.cols + 3;
    expect(m.cloth[hem]).toBeGreaterThan(m.cloth[chest]);
    expect(m.maxOffset()).toBeGreaterThan(1);
  });

  it("keeps idle flutter small and every offset bounded", () => {
    const m = new SpringMesh(7, 11);
    run(m, 10, 0, 1);
    expect(m.maxOffset()).toBeGreaterThan(0.2);
    expect(m.maxOffset()).toBeLessThan(10);
    m.kick(5000, 5000);
    run(m, 1, 50, 1);
    expect(m.maxOffset()).toBeLessThanOrEqual(Math.hypot(16, 16) + 1e-6);
    for (const v of m.ox) expect(Number.isFinite(v)).toBe(true);
  });

  it("is stable for long frames and tiny frames alike", () => {
    const a = new SpringMesh(7, 11);
    const b = new SpringMesh(7, 11);
    a.kick(80);
    b.kick(80);
    for (let i = 0; i < 20; i++) a.step(0.05, 0, i, 0);
    for (let i = 0; i < 600; i++) b.step(1 / 600, 0, i, 0);
    expect(Number.isFinite(a.maxOffset())).toBe(true);
    // Different frame rates should give similar motion, not wildly different results.
    expect(Math.abs(a.ox[3] - b.ox[3])).toBeLessThan(4);
  });

  it("does nothing for a zero time step", () => {
    const m = new SpringMesh(7, 11);
    m.kick(50);
    m.step(0, 10, 0, 1);
    expect(m.maxOffset()).toBe(0);
  });
});
