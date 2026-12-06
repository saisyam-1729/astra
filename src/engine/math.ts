import type { Vec } from "./types";

export const GRAVITY = 1180;
/** The simulation always advances in steps of this size, so previews, the AI and the game agree. */
export const SIM_STEP = 1 / 120;
export const WORLD_W = 1680;
export const GROUND_Y = 720;

export function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function hypot(x: number, y: number): number {
  return Math.hypot(x, y);
}

export function dist(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function restAngle(facing: number): number {
  const right = -0.58;
  return facing > 0 ? right : -Math.PI - right;
}

export function launchSpeed(power: number, speedMul: number): number {
  return (580 + clamp(power, 0, 1) * 700) * speedMul;
}

export function elevationDeg(angle: number): number {
  const elev = Math.atan2(-Math.sin(angle), Math.abs(Math.cos(angle)));
  return elev * (180 / Math.PI);
}

export function other(side: "left" | "right"): "left" | "right" {
  return side === "left" ? "right" : "left";
}

export function rand(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

export function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}
