/**
 * Auto-aim for interception: given an enemy shaft in flight, find the launch angle and power
 * that put our own shaft on the same spot at the same moment.
 *
 * Both shafts are stepped through the same ballistic update the game uses (wind, gravity), so
 * a hit is predicted rather than guessed. Only plain ballistic astras are handled; homing,
 * diving and channelled ones are the caller's to avoid.
 */
import { ASTRAS } from "../astras/catalog";
import type { AstraId, Vec } from "./types";
import { GRAVITY, SIM_STEP, launchSpeed } from "./math";

export interface Incoming {
  x: number;
  y: number;
  vx: number;
  vy: number;
  gravityScale: number;
  windScale: number;
  radius: number;
}

export interface InterceptOpts {
  /** Where our bow is (the shaft leaves 24 px along the launch angle). */
  origin: Vec;
  facing: 1 | -1;
  astra: AstraId;
  /** Multiplier on how much wind moves our shaft (for any archer whose arrows the wind barely bends). */
  windFactor?: number;
  wind: number;
  surface: (x: number) => number;
  target: Incoming;
  /** Seconds between now and the shot leaving, e.g. the quick-draw delay. */
  lead?: number;
  /** Extra reach added to the touching distance (Drona's shafts clash from further away). */
  extraReach?: number;
  /** Prefer meeting the incoming shaft close to this world point (a tap on its trajectory). */
  near?: Vec;
}

export interface InterceptSolution {
  angle: number;
  power: number;
  /** Seconds after release at which the shafts meet. */
  time: number;
  /** Closest predicted approach in px. */
  miss: number;
}

export const DT = SIM_STEP;
const MAX_T = 2.6;

/** Predicted positions of a shaft, one per 1/60 s, stopping when it meets the ground if given. */
export function projectPath(t: Incoming, wind: number, seconds: number, surface?: (x: number) => number): Vec[] {
  let { x, y, vx, vy } = t;
  const pts: Vec[] = [];
  for (let time = 0; time < seconds; time += DT) {
    vx += wind * t.windScale * DT;
    vy += GRAVITY * t.gravityScale * DT;
    x += vx * DT;
    y += vy * DT;
    pts.push({ x, y });
    if (surface && y >= surface(x)) break;
  }
  return pts;
}

/** Positions of the incoming shaft at each step, starting `lead` seconds from now. */
function targetPath(t: Incoming, wind: number, lead: number): Vec[] {
  let { x, y, vx, vy } = t;
  const pts: Vec[] = [];
  const total = lead + MAX_T;
  for (let time = 0; time < total; time += DT) {
    vx += wind * t.windScale * DT;
    vy += GRAVITY * t.gravityScale * DT;
    x += vx * DT;
    y += vy * DT;
    if (time + DT >= lead) pts.push({ x, y });
  }
  return pts;
}

export function solveIntercept(o: InterceptOpts): InterceptSolution | null {
  if (o.near) {
    const at = o.near;
    const focused = solveInterceptFrom(o, (pt) => Math.hypot(pt.x - at.x, pt.y - at.y) < 90);
    if (focused) return focused;
  }
  return solveInterceptFrom(o, () => true);
}

function solveInterceptFrom(o: InterceptOpts, allow: (pt: Vec) => boolean): InterceptSolution | null {
  const def = ASTRAS[o.astra];
  const lead = o.lead ?? 0;
  const path = targetPath(o.target, o.wind, lead);
  const reach = def.radius + o.target.radius + (o.extraReach ?? 0);
  const windScale = def.windScale * (o.windFactor ?? 1);
  let best: InterceptSolution | null = null;

  const ANGLES = 70;
  const POWERS = 15;
  for (let pi = 0; pi < POWERS; pi++) {
    const power = 0.3 + (pi / (POWERS - 1)) * 0.7;
    const speed = launchSpeed(power, def.speedMul);
    for (let ai = 0; ai <= ANGLES; ai++) {
      // Forward is +x for a right-facing archer; sweep from steeply up to slightly down.
      const a = -1.5 + (ai / ANGLES) * 2.0;
      const angle = o.facing > 0 ? a : -Math.PI - a;
      let x = o.origin.x + Math.cos(angle) * 24;
      let y = o.origin.y + Math.sin(angle) * 24;
      let vx = Math.cos(angle) * speed;
      let vy = Math.sin(angle) * speed;
      let age = 0;
      for (let i = 0; i < path.length; i++) {
        vx += o.wind * windScale * DT;
        vy += GRAVITY * def.gravityScale * DT;
        x += vx * DT;
        y += vy * DT;
        age += DT;
        if (age > 0.07 && y >= o.surface(x)) break;
        const d = Math.hypot(x - path[i].x, y - path[i].y);
        if (allow(path[i]) && d < reach * 1.1 && (!best || d < best.miss - 1e-6 || (Math.abs(d - best.miss) < 1 && age < best.time))) {
          best = { angle, power, time: age, miss: d };
        }
        // Past the target and still drawing away: stop early.
        if (d > 900) break;
      }
    }
  }
  return best;
}
