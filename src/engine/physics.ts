import { ASTRAS } from "../astras/catalog";
import type { AstraId, Vec } from "./types";
import { GRAVITY, SIM_STEP, clamp, launchSpeed } from "./math";

export interface PredictOpts {
  origin: Vec;
  angle: number;
  power: number;
  astra: AstraId;
  wind: number;
  surface: (x: number) => number;
  maxTime?: number;
  homing?: { x: number; y: number; rate: number; delay: number };
  garuda?: { diveX: number; diveY: number; after: number };
}

export const GARUDA_MIN_POWER = 0.62;
export const GARUDA_CLIMB_MUL = 1.15;
export const GARUDA_DIVE_SPEED = 1080;

export function garudaLaunchAngle(facing: number): number {
  return facing > 0 ? -1.28 : -Math.PI + 1.28;
}

export function garudaDiveX(originX: number, angle: number, power: number, facing: number): number {
  const c = Math.cos(angle);
  const forward = c * facing > 0.12 ? c : facing * 0.22;
  return originX + forward * (340 + clamp(power, 0, 1) * 700);
}

export function predict(opts: PredictOpts): Vec[] {
  const def = ASTRAS[opts.astra];
  const pts: Vec[] = [];
  let x = opts.origin.x;
  let y = opts.origin.y;
  let angle = opts.angle;
  let speed = launchSpeed(opts.power, def.speedMul);
  if (opts.astra === "garuda") {
    angle = garudaLaunchAngle(Math.cos(opts.angle) >= 0 ? 1 : -1);
    speed = launchSpeed(Math.max(opts.power, GARUDA_MIN_POWER), GARUDA_CLIMB_MUL);
  }
  let vx = Math.cos(angle) * speed;
  let vy = Math.sin(angle) * speed;
  const dt = SIM_STEP;
  const max = opts.maxTime ?? 2.4;
  let age = 0;
  let diving = false;
  for (let t = 0; t < max; t += dt) {
    age += dt;
    if (opts.garuda && !diving && age > opts.garuda.after) {
      diving = true;
      const ang = Math.atan2(opts.garuda.diveY - y, opts.garuda.diveX - x);
      const sp = GARUDA_DIVE_SPEED;
      vx = Math.cos(ang) * sp;
      vy = Math.sin(ang) * sp;
    }
    if (opts.homing && age > opts.homing.delay) {
      const desired = Math.atan2(opts.homing.y - y, opts.homing.x - x);
      const current = Math.atan2(vy, vx);
      let delta = desired - current;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      const step = clamp(delta, -opts.homing.rate * dt, opts.homing.rate * dt);
      const sp = Math.hypot(vx, vy);
      const na = current + step;
      vx = Math.cos(na) * sp;
      vy = Math.sin(na) * sp;
    }
    vx += opts.wind * def.windScale * dt;
    vy += GRAVITY * def.gravityScale * dt;
    x += vx * dt;
    y += vy * dt;
    pts.push({ x, y });
    if (y >= opts.surface(x)) break;
  }
  return pts;
}

export function scoreShot(opts: PredictOpts & { target: Vec; mode: "body" | "apex" | "dive" }): number {
  const def = ASTRAS[opts.astra];
  let x = opts.origin.x;
  let y = opts.origin.y;
  let angle = opts.angle;
  let speed = launchSpeed(opts.power, def.speedMul);
  if (opts.mode === "dive") {
    return Math.abs(garudaDiveX(opts.origin.x, opts.angle, opts.power, Math.cos(opts.angle) >= 0 ? 1 : -1) - opts.target.x);
  }
  if (opts.astra === "garuda") {
    angle = garudaLaunchAngle(Math.cos(opts.angle) >= 0 ? 1 : -1);
    speed = launchSpeed(1, 1.15);
  }
  let vx = Math.cos(angle) * speed;
  let vy = Math.sin(angle) * speed;
  const dt = SIM_STEP;
  let best = Infinity;
  let apexX = x;
  let apexY = y;
  let age = 0;
  for (let t = 0; t < 2.6; t += dt) {
    age += dt;
    if (opts.homing && age > opts.homing.delay) {
      const desired = Math.atan2(opts.homing.y - y, opts.homing.x - x);
      const current = Math.atan2(vy, vx);
      let delta = desired - current;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      const step = clamp(delta, -opts.homing.rate * dt, opts.homing.rate * dt);
      const sp = Math.hypot(vx, vy);
      const na = current + step;
      vx = Math.cos(na) * sp;
      vy = Math.sin(na) * sp;
    }
    const prevVy = vy;
    vx += opts.wind * def.windScale * dt;
    vy += GRAVITY * def.gravityScale * dt;
    if (prevVy < 0 && vy >= 0) {
      apexX = x;
      apexY = y;
    }
    x += vx * dt;
    y += vy * dt;
    const d = Math.hypot(x - opts.target.x, y - opts.target.y);
    if (d < best) best = d;
    if (y >= opts.surface(x)) break;
  }
  if (opts.mode === "apex") return Math.abs(apexX - opts.target.x) + Math.abs(apexY - (opts.target.y - 160)) * 0.05;
  return best;
}
