import { countersFor, isSupremeAstra } from "../astras/clash";
import { ASTRAS } from "../astras/catalog";
import { scoreShot } from "../engine/physics";
import type { Archer, AstraId, Projectile } from "../engine/types";
import { rand } from "../engine/math";
import { tapasCost } from "../progression/warriors";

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

/**
 * Picks a counter-astra against incoming projectiles using the head-to-head counter table.
 * Callers must latch this decision per incoming volley so it is rolled once, not every tick.
 */
export function pickCounter(
  archer: Archer,
  incoming: Projectile[],
  canUse?: (id: AstraId) => boolean,
): { astra: AstraId; target: Projectile } | null {
  if (incoming.length === 0) return null;
  const diff = archer.diff;
  const tapas = archer.tapas;
  const agg = archer.aggression ?? 0.5;
  const allowed = (id: AstraId): boolean =>
    tapas >= tapasCost(archer.warriorId, id) && (!canUse || canUse(id));

  // Prioritize supreme threats first, then highest-damage incoming shafts.
  const sorted = [...incoming].sort((a, b) => {
    const sa = isSupremeAstra(a.astra) ? 1 : 0;
    const sb = isSupremeAstra(b.astra) ? 1 : 0;
    if (sa !== sb) return sb - sa;
    return b.damage - a.damage;
  });

  for (const threat of sorted) {
    if (threat.astra === "basic") continue;
    // Supreme astras can only be negated by their exact mirror.
    if (isSupremeAstra(threat.astra)) {
      if (diff >= 5 && allowed(threat.astra) && Math.random() < 0.55 + agg * 0.35) {
        return { astra: threat.astra, target: threat };
      }
      continue;
    }
    const candidates = countersFor(threat.astra).filter((id) => {
      if (!allowed(id)) return false;
      if (diff < 2 && ASTRAS[id].cost >= 25) return false;
      if (diff < 3 && ASTRAS[id].cost >= 35) return false;
      if (diff < 4 && ASTRAS[id].cost >= 55) return false;
      return true;
    });
    if (candidates.length > 0) {
      const chance = Math.min(0.88, 0.22 + diff * 0.1 + agg * 0.22);
      if (Math.random() < chance) {
        // Prefer dedicated non-mirror elemental counters first (e.g. garuda vs naga, varuna vs agni).
        const pick = candidates[0];
        return { astra: pick, target: threat };
      }
    }
  }
  return null;
}

export function pickOffense(
  archer: Archer,
  enemyHp: number,
  canUse?: (id: AstraId) => boolean,
): AstraId {
  const t = archer.tapas;
  const d = archer.diff;
  const agg = archer.aggression ?? 0.5;
  const allowed = (id: AstraId): boolean =>
    t >= tapasCost(archer.warriorId, id) && (!canUse || canUse(id));

  // Aggression governs how eagerly the AI spends Tapas on special astras.
  const spendBias = 0.7 + agg * 0.6;

  // Tier 5: Supreme finishers (once-per-campaign respected via canUse).
  if (d >= 5 && (enemyHp < 72 || Math.random() < 0.16 * spendBias)) {
    const supremes = (["pashupata", "brahma", "narayana"] as AstraId[]).filter(allowed);
    if (supremes.length > 0 && Math.random() < 0.55) {
      return supremes[Math.floor(Math.random() * supremes.length)];
    }
  }
  if (d >= 5 && allowed("bhargava") && Math.random() < 0.2 * spendBias) return "bhargava";
  if (d >= 4 && allowed("surya") && Math.random() < 0.18 * spendBias) return "surya";
  if (d >= 4 && allowed("vajra") && Math.random() < 0.22 * spendBias) return "vajra";
  if (d >= 4 && allowed("garuda") && enemyHp < 52 && Math.random() < 0.4) return "garuda";
  if (d >= 4 && allowed("brahma") && (enemyHp < 75 || Math.random() < 0.18 * spendBias)) return "brahma";

  if (d >= 3) {
    if (allowed("indra") && Math.random() < (0.22 + archer.skill * 0.12) * spendBias) return "indra";
    if (allowed("sammohana") && Math.random() < 0.15 * spendBias) return "sammohana";
    if (allowed("twashtra") && Math.random() < 0.15 * spendBias) return "twashtra";
    if (allowed("parvata") && Math.random() < 0.2 * spendBias) return "parvata";
    if (allowed("naga") && Math.random() < 0.28 * spendBias) return "naga";
  }
  if (d >= 2) {
    if (allowed("parjanya") && Math.random() < 0.22 * spendBias) return "parjanya";
    if (allowed("vayu") && Math.random() < 0.24 * spendBias) return "vayu";
    if (allowed("agni") && Math.random() < 0.28 * spendBias) return "agni";
    if (allowed("varuna") && Math.random() < 0.22 * spendBias) return "varuna";
  }
  if (d === 1 && allowed("agni") && Math.random() < 0.2 * spendBias) return "agni";
  return "basic";
}
