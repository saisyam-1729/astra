import { describe, expect, it } from "vitest";
import { RaidBattle, distToBuilding } from "../src/raid/engine";
import { EXPECTED_LEVEL, FORTRESS_COUNT, GRID, SPELLS, mulberry32, type SpellId, type TroopId, type TroopLevels } from "../src/raid/model";

function uniformLevels(lvl: number): TroopLevels {
  return {
    padati: lvl, dhanurdhara: lvl, ashvarohi: lvl, gaja: lvl, vanara: lvl, garuda: lvl,
    mahagaja: lvl, mantrika: lvl, narayani: lvl, setu_vanara: lvl,
  };
}

/** Finds valid deployable spots near the fortress edge, sorted around the perimeter. */
export function buildEdgeSpots(b: RaidBattle, rng: () => number): { x: number; y: number }[] {
  const spots: { x: number; y: number }[] = [];
  const angleOffset = rng() * Math.PI * 2;
  for (let k = 0; k < 72; k++) {
    const a = angleOffset + (k / 72) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    // Walk inward from the rim to find the closest legal landing spot to the fortress.
    for (let r = 11.6; r >= 4.0; r -= 0.45) {
      const x = GRID / 2 + ca * r;
      const y = GRID / 2 + sa * r;
      if (b.canDeploy(x, y)) {
        spots.push({ x, y });
        break;
      }
    }
  }
  if (spots.length === 0) {
    spots.push({ x: 0.5, y: 0.5 }, { x: GRID - 0.5, y: 0.5 }, { x: 0.5, y: GRID - 0.5 }, { x: GRID - 0.5, y: GRID - 0.5 });
  }
  return spots;
}

/** Finds legal landing spots closest to standing walls (falls back to general edge spots). */
export function buildWallSpots(b: RaidBattle, edgeSpots: { x: number; y: number }[]): { x: number; y: number }[] {
  const walls = b.buildings.filter((x) => !x.destroyed && x.def.role === "wall");
  if (walls.length === 0) return edgeSpots;
  const scored = edgeSpots.map((pt) => {
    let minD = Infinity;
    for (const w of walls) {
      const d = distToBuilding(pt.x, pt.y, w);
      if (d < minD) minD = d;
    }
    return { pt, minD };
  });
  scored.sort((a, c) => a.minD - c.minD);
  return scored.slice(0, Math.max(8, Math.ceil(scored.length / 3))).map((s) => s.pt);
}

/** Finds the point that covers the densest group of standing defences within `radius`. */
function densestDefensePoint(b: RaidBattle, radius: number): { x: number; y: number } {
  const defs = b.buildings.filter((x) => !x.destroyed && x.def.role === "defense");
  const pool = defs.length > 0 ? defs : b.buildings.filter((x) => !x.destroyed && x.def.role !== "wall");
  if (pool.length === 0) return { x: GRID / 2, y: GRID / 2 };

  let best = { x: pool[0].x + pool[0].size / 2, y: pool[0].y + pool[0].size / 2 };
  let bestScore = -1;

  for (let i = 0; i < pool.length; i++) {
    const a = pool[i];
    const ax = a.x + a.size / 2;
    const ay = a.y + a.size / 2;
    // Test each defence centre and midpoints between nearby pairs.
    const candidates: { x: number; y: number }[] = [{ x: ax, y: ay }];
    for (let j = i + 1; j < pool.length; j++) {
      const c = pool[j];
      const cx = c.x + c.size / 2;
      const cy = c.y + c.size / 2;
      if (Math.hypot(cx - ax, cy - ay) <= radius * 2.2) {
        candidates.push({ x: (ax + cx) / 2, y: (ay + cy) / 2 });
      }
    }
    for (const pt of candidates) {
      let score = 0;
      for (const d of pool) {
        const dist = distToBuilding(pt.x, pt.y, d);
        if (dist <= radius) score += 10 + (radius - dist);
      }
      if (score > bestScore) {
        bestScore = score;
        best = pt;
      }
    }
  }
  return best;
}

function deployWave(b: RaidBattle, id: TroopId, spots: { x: number; y: number }[], startIdx: number): number {
  let s = startIdx;
  let tries = 0;
  while (b.army[id] > 0 && tries++ < 300) {
    const pt = spots[s++ % spots.length];
    b.deploy(id, pt.x, pt.y);
  }
  return s;
}

function stepSeconds(b: RaidBattle, seconds: number, dt = 0.1): void {
  for (let t = 0; t < seconds && b.stage !== "over"; t += dt) {
    b.step(dt);
  }
}

/** Runs one seeded battle with the scripted wave + astra attacker. */
export function runScriptedRaid(
  chapter: number,
  lvl: number,
  seed: number,
  edgeSpots: { x: number; y: number }[],
  wallSpots: { x: number; y: number }[],
  full = true,
): { stars: number; percent: number } {
  const rng = mulberry32(seed);
  const origRandom = Math.random;
  Math.random = rng;
  try {
    const b = new RaidBattle(chapter, uniformLevels(lvl));
    const startOffset = Math.floor(rng() * edgeSpots.length);

    // Wave 1: Vanara at the walls first.
    deployWave(b, "vanara", wallSpots, startOffset % wallSpots.length);
    stepSeconds(b, 1.5, 0.15);

    // Wave 2: Gaja & Mahagaja to soak tower/cannon fire and smash defences.
    let idx = deployWave(b, "mahagaja", edgeSpots, startOffset);
    idx = deployWave(b, "gaja", edgeSpots, idx);
    stepSeconds(b, 1.0, 0.15);

    // Wave 3: Remaining army (Setu-Vanara, Narayani Sena, Padati, Dhanurdhara, Mantrika, Ashvarohi, Garuda) + Hero.
    idx = deployWave(b, "setu_vanara", edgeSpots, idx);
    idx = deployWave(b, "narayani", edgeSpots, idx);
    idx = deployWave(b, "padati", edgeSpots, idx);
    idx = deployWave(b, "dhanurdhara", edgeSpots, idx);
    idx = deployWave(b, "mantrika", edgeSpots, idx);
    idx = deployWave(b, "ashvarohi", edgeSpots, idx);
    idx = deployWave(b, "garuda", edgeSpots, idx);
    if (full && !b.heroDeployed) {
      const hpt = edgeSpots[idx % edgeSpots.length];
      b.deployHero(hpt.x, hpt.y);
    }

    // Cast tactical & offensive Astras on the densest group of defences.
    for (const sid of (full ? ["parvata", "sammohana", "kavacha", "indra", "agneya", "vayavya", "varuna"] : []) as SpellId[]) {
      while (b.spells[sid] > 0 && b.stage !== "over") {
        const pt = densestDefensePoint(b, SPELLS[sid].radius);
        if (!b.cast(sid, pt.x, pt.y)) break;
        stepSeconds(b, 0.45, 0.15);
      }
    }

    stepSeconds(b, 6, 0.15);
    if (full && b.stage === "battle" && b.hero && !b.heroAbilityUsed) b.triggerHeroAbility();
    stepSeconds(b, 174, 0.15);
    return { stars: b.stars, percent: b.percent };
  } finally {
    Math.random = origRandom;
  }
}

/** Average stars and percent over `seeds` seeded raids on one durg. */
function averageRaid(c: number, lvl: number, seeds: number, full = true): { stars: number; percent: number } {
  const probe = new RaidBattle(c);
  const edgeSpots = buildEdgeSpots(probe, mulberry32(c + 1));
  const wallSpots = buildWallSpots(probe, edgeSpots);
  let stars = 0;
  let percent = 0;
  for (let s = 0; s < seeds; s++) {
    const r = runScriptedRaid(c, lvl, 10007 * (c + 1) + 997 * lvl + 131 * (s + 1), edgeSpots, wallSpots, full);
    stars += r.stars;
    percent += r.percent;
  }
  return { stars: stars / seeds, percent: percent / seeds };
}

describe("Fortress Raid difficulty curve", () => {
  it("at the troop level its loot affords, each durg is won, and from Durg 4 each clears a little less than the one before", () => {
    const rows = Array.from({ length: FORTRESS_COUNT }, (_, c) => averageRaid(c, EXPECTED_LEVEL[c], 8));
    console.log(
      ["", "Durg | level | stars | cleared", ...rows.map((r, c) => `  ${String(c + 1).padStart(2)} |   ${EXPECTED_LEVEL[c]}   | ${r.stars.toFixed(1)}★  | ${r.percent.toFixed(0)}%`)].join("\n"),
    );
    for (let c = 0; c < FORTRESS_COUNT; c++) {
      // Always winnable at the expected level. Durgs 1-3 are learning forts and may fall whole;
      // from Durg 4 on, none is a walkover.
      expect(rows[c].stars).toBeGreaterThanOrEqual(1);
      if (c >= 3) expect(rows[c].percent).toBeLessThan(100);
      // No spikes: never more than 12 points harder than the durg before, and the road ends hardest.
      if (c > 0) expect(rows[c].percent).toBeGreaterThan(rows[c - 1].percent - 12);
    }
    expect(rows[FORTRESS_COUNT - 1].percent).toBeLessThanOrEqual(Math.min(...rows.slice(0, 5).map((r) => r.percent)));
  }, 120_000);

  it("the first durg falls to troops alone, without the hero or astras", () => {
    expect(averageRaid(0, 1, 5, false).stars).toBeGreaterThanOrEqual(2);
  }, 60_000);
});

describe("Fortress Raid balance report", () => {
  it("evaluates fortresses 0-9 at troop levels 1, 3 and 5 across 5 seeded battles", () => {
    const LEVELS = [1, 3, 5] as const;
    const SEEDS_PER_CASE = 5;

    const results: Record<number, Record<number, { avgStars: number; avgPct: number }>> = {};
    const lines: string[] = [
      "",
      "Fortress Raid Balance Report (5 seeded runs per cell)",
      "Fortress | Lvl 1 (★ / %)  | Lvl 3 (★ / %)  | Lvl 5 (★ / %)",
      "---------+----------------+----------------+----------------",
    ];

    for (let c = 0; c < FORTRESS_COUNT; c++) {
      const probe = new RaidBattle(c);
      const edgeSpots = buildEdgeSpots(probe, mulberry32(c + 1));
      const wallSpots = buildWallSpots(probe, edgeSpots);
      results[c] = {};
      const cells: string[] = [];
      for (const lvl of LEVELS) {
        let sumStars = 0;
        let sumPct = 0;
        for (let s = 0; s < SEEDS_PER_CASE; s++) {
          const seed = 10007 * (c + 1) + 997 * lvl + 131 * (s + 1);
          const r = runScriptedRaid(c, lvl, seed, edgeSpots, wallSpots);
          sumStars += r.stars;
          sumPct += r.percent;
        }
        const avgStars = sumStars / SEEDS_PER_CASE;
        const avgPct = sumPct / SEEDS_PER_CASE;
        results[c][lvl] = { avgStars, avgPct };
        cells.push(`${avgStars.toFixed(2)}★ / ${avgPct.toFixed(0).padStart(3)}%`);
      }
      lines.push(`   ${String(c).padStart(2)}    | ${cells[0].padEnd(14)} | ${cells[1].padEnd(14)} | ${cells[2].padEnd(14)}`);
    }
    console.log(lines.join("\n"));

    // 1. Fortress 0 at level 1 averages at least 2 stars.
    expect(results[0][1].avgStars).toBeGreaterThanOrEqual(2);
    // 2. Fortress 9 at level 1 averages under 2 stars.
    expect(results[9][1].avgStars).toBeLessThan(2);
    // 3. Level 5 never does worse than level 1 on the same fortress.
    for (let c = 0; c < FORTRESS_COUNT; c++) {
      expect(results[c][5].avgStars).toBeGreaterThanOrEqual(results[c][1].avgStars);
    }
  }, 60_000);
});
