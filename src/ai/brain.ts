import { scoreShot } from "../engine/physics";
import type { Archer, AstraId, Projectile } from "../engine/types";
import { rand } from "../engine/math";

export function solveAim(opts: {
  fromX: number;
  fromY: number;
  facing: 1 | -1;
  targetX: number;
  targetY: number;
  wind: number;
  astra: AstraId;
  skill: number;
  surface: (x: number) => number;
}): { angle: number; power: number } {
  const mode = opts.astra === "garuda" ? "dive" : opts.astra === "indra" ? "apex" : "body";
  let best = Infinity;
  let bestAngle = opts.facing > 0 ? -0.7 : -Math.PI + 0.7;
  let bestPower = 0.78;
  const wind = opts.wind * (0.25 + opts.skill * 0.75);
  for (let pi = 0; pi <= 6; pi++) {
    const power = 0.42 + pi * 0.09;
    for (let ai = 0; ai <= 26; ai++) {
      const t = ai / 26;
      let angle = 0.28 - t * 1.5;
      if (opts.facing < 0) angle = -Math.PI - angle;
      const homing =
        opts.astra === "naga"
          ? { x: opts.targetX, y: opts.targetY, rate: 2.1, delay: 0.32 }
          : undefined;
      const score = scoreShot({
        origin: { x: opts.fromX, y: opts.fromY },
        angle,
        power,
        astra: opts.astra,
        wind,
        surface: opts.surface,
        target: { x: opts.targetX, y: opts.targetY },
        mode,
        homing,
      });
      if (score < best) {
        best = score;
        bestAngle = angle;
        bestPower = power;
      }
    }
  }
  const err = (1 - opts.skill) * 0.28 + 0.015;
  bestAngle += rand(-err, err);
  bestPower = Math.max(0.35, Math.min(1, bestPower + rand(-err, err) * 0.45));
  return { angle: bestAngle, power: bestPower };
}

export function pickCounter(archer: Archer, incoming: Projectile[]): AstraId | null {
  if (incoming.length === 0) return null;
  const diff = archer.diff;
  const tapas = archer.tapas;
  const ids = incoming.map((p) => p.astra);
  if (ids.includes("brahma") && tapas >= 100 && diff >= 5) return "brahma";
  if (ids.includes("naga") && tapas >= 30 && diff >= 3 && Math.random() < 0.45 + diff * 0.1) return "garuda";
  if (ids.includes("agni") && tapas >= 25 && diff >= 2 && Math.random() < 0.35 + diff * 0.12) return "varuna";
  if (diff >= 4 && tapas >= 30 && Math.random() < 0.4) return "vayu";
  if (diff >= 3 && tapas >= 25 && ids.some((id) => id !== "basic") && Math.random() < 0.25) return "vayu";
  return null;
}

export function pickOffense(archer: Archer, enemyHp: number): AstraId {
  const t = archer.tapas;
  const d = archer.diff;
  const roll = Math.random();
  if (d >= 5 && t >= 100 && (enemyHp < 70 || roll < 0.18)) return roll < 0.5 ? "narayana" : "brahma";
  if (d >= 5 && t >= 70 && roll < 0.22) return "bhargava";
  if (d >= 4 && t >= 60 && roll < 0.2) return "surya";
  if (d >= 4 && t >= 55 && roll < 0.24) return "vajra";
  if (d >= 4 && t >= 100 && (enemyHp < 78 || roll < 0.22)) return "brahma";
  if (d >= 3 && t >= 45 && roll < 0.28 + archer.skill * 0.15) return "indra";
  if (d >= 3 && t >= 40 && roll < 0.2) return roll < 0.5 ? "twashtra" : "sammohana";
  if (d >= 3 && t >= 40 && roll < 0.26) return "parvata";
  if (d >= 3 && t >= 35 && roll < 0.42) return "naga";
  if (d >= 2 && t >= 30 && roll < 0.34) return "parjanya";
  if (d >= 2 && t >= 30 && roll < 0.38) return "vayu";
  if (d >= 2 && t >= 25 && roll < 0.55) return roll < 0.28 ? "varuna" : "agni";
  if (d >= 4 && t >= 30 && enemyHp < 50) return "garuda";
  if (t >= 25 && roll < 0.3) return roll < 0.15 ? "agni" : "varuna";
  return "basic";
}
