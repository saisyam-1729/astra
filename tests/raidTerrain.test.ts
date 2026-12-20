import { describe, expect, it } from "vitest";
import { RaidBattle } from "../src/raid/engine";
import {
  FORTRESS_COUNT, GRID, KANTAKA_RECOIL, TERRAIN_MOAT, TERRAIN_SLOPE, fortressPlan, mulberry32, terrainSpeed, type TroopId,
} from "../src/raid/model";

const count = (c: number, kind: number) => fortressPlan(c).terrain.filter((t) => t === kind).length;

describe("Indian fortress ground: banked slopes, moats and spiked gates", () => {
  it("lays slopes from the second durg, a moat from the seventh and a spiked gate on walled forts", () => {
    expect(count(0, TERRAIN_SLOPE)).toBe(0);
    for (let c = 1; c < FORTRESS_COUNT; c++) expect(count(c, TERRAIN_SLOPE)).toBeGreaterThan(20);
    for (let c = 0; c < 6; c++) expect(count(c, TERRAIN_MOAT)).toBe(0);
    for (let c = 6; c < FORTRESS_COUNT; c++) expect(count(c, TERRAIN_MOAT)).toBeGreaterThan(20);
    for (let c = 0; c < FORTRESS_COUNT; c++) {
      const gates = fortressPlan(c).buildings.filter((b) => b.kind === "kantaka").length;
      expect(gates > 0).toBe(c >= 4);
    }
  });

  it("never puts ground features under a building", () => {
    for (let c = 0; c < FORTRESS_COUNT; c++) {
      const b = new RaidBattle(c);
      for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
        if (b.buildingAt(i + 0.5, j + 0.5)) expect(b.terrain[j * GRID + i]).toBe(0);
      }
    }
  });

  it("forbids landing in the moat", () => {
    const b = new RaidBattle(7);
    const i = b.terrain.indexOf(TERRAIN_MOAT);
    expect(i).toBeGreaterThanOrEqual(0);
    expect(b.canDeploy((i % GRID) + 0.5, Math.floor(i / GRID) + 0.5)).toBe(false);
  });

  it("slows troops on the bank and in water, except climbers and elephants", () => {
    expect(terrainSpeed("padati", TERRAIN_SLOPE)).toBeLessThan(1);
    expect(terrainSpeed("vanara", TERRAIN_SLOPE)).toBe(1);
    expect(terrainSpeed("padati", TERRAIN_MOAT)).toBeLessThan(terrainSpeed("padati", TERRAIN_SLOPE));
    expect(terrainSpeed("gaja", TERRAIN_MOAT)).toBe(1);
    // In the engine: a footman on the bank covers about half the ground he would on the flat.
    const walk = (onSlope: boolean) => {
      const b = new RaidBattle(4);
      const i = onSlope ? b.terrain.indexOf(TERRAIN_SLOPE) : b.terrain.indexOf(0);
      b.deploy("padati", 0.5, 0.5);
      const t = b.troops[0];
      t.x = (i % GRID) + 0.5;
      t.y = Math.floor(i / GRID) + 0.5;
      t.spawnT = 1;
      t.path = [{ x: t.x + 3, y: t.y }];
      t.repathIn = 99;
      t.target = b.buildings.find((x) => x.def.role === "core")!;
      const x0 = t.x;
      b.step(0.1);
      return t.x - x0;
    };
    expect(walk(true)).toBeCloseTo(walk(false) * 0.5, 2);
  });

  it("bites back at elephants ramming the spiked gate", () => {
    const b = new RaidBattle(5);
    const gate = b.buildings.find((x) => x.kind === "kantaka")!;
    b.deploy("gaja", 0.5, 0.5);
    const g = b.troops[0];
    g.x = gate.x + 0.5;
    g.y = gate.y - 0.9;
    if (b.buildingAt(g.x, g.y)) g.y = gate.y + 1.9;
    g.spawnT = 1;
    g.cd = 0;
    g.target = gate;
    b.commander.dead = true;
    const hp = g.hp;
    const gateHp = gate.hp;
    b.step(0.02);
    const dealt = gateHp - gate.hp;
    expect(dealt).toBeGreaterThan(0);
    expect(hp - g.hp).toBeCloseTo(dealt * KANTAKA_RECOIL, 3);
    expect(b.consumeEvents().some((e) => e.type === "spikes")).toBe(true);
  });

  it("keeps every troop busy: none stands about while buildings remain", () => {
    for (const c of [2, 6, 9]) {
      const b = new RaidBattle(c, { padati: 3, dhanurdhara: 3, ashvarohi: 3, gaja: 3, vanara: 3 });
      const rng = mulberry32(c + 7);
      for (const id of ["padati", "dhanurdhara", "ashvarohi", "gaja"] as TroopId[]) {
        for (let tries = 0; tries < 4000 && b.army[id] > 0; tries++) {
          const a = rng() * Math.PI * 2, r = 9 + rng() * 3;
          const x = GRID / 2 + Math.cos(a) * r, y = GRID / 2 + Math.sin(a) * r;
          if (b.canDeploy(x, y)) b.deploy(id, x, y);
        }
      }
      const last = new Map<number, { x: number; y: number; still: number }>();
      let idle = 0;
      for (let f = 0; f < 60 * 150 && b.stage !== "over"; f++) {
        b.step(1 / 60);
        for (const t of b.troops) {
          const s = last.get(t.id) ?? { x: t.x, y: t.y, still: 0 };
          const moved = Math.hypot(t.x - s.x, t.y - s.y);
          s.still = !t.attacking && moved < 0.002 && t.spawnT > 0.5 ? s.still + 1 / 60 : 0;
          if (s.still > 2) idle++;
          s.x = t.x;
          s.y = t.y;
          last.set(t.id, s);
        }
      }
      expect(idle).toBe(0);
    }
  }, 20_000);
});
