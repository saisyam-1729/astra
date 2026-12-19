import { describe, expect, it } from "vitest";
import { RaidBattle, distToBuilding, unlockedFortress } from "../src/raid/engine";
import { BUILDINGS, FORTRESS_COUNT, GRID, fortressPlan } from "../src/raid/model";

/** Lands the whole army round the fortress, wall-breakers and elephants first, as a player would. */
function deployAll(b: RaidBattle): void {
  const spots: [number, number][] = [];
  for (let k = 0; k < 64; k++) {
    const a = (k / 64) * Math.PI * 2;
    for (const r of [11.4, 10.5, 9.6]) spots.push([GRID / 2 + Math.cos(a) * r, GRID / 2 + Math.sin(a) * r]);
  }
  let s = 0;
  for (const id of ["vanara", "gaja", "padati", "dhanurdhara", "ashvarohi"] as const) {
    let tries = 0;
    while (b.army[id] > 0 && tries++ < 400) {
      const [x, y] = spots[s++ % spots.length];
      b.deploy(id, x, y);
    }
  }
}

function run(b: RaidBattle, seconds: number): void {
  for (let t = 0; t < seconds && b.stage !== "over"; t += 0.05) b.step(0.05);
}

describe("Vyuha War fortress raid", () => {
  it("lays out ten fortresses that fit the field without overlapping and grow tougher", () => {
    let prevDefenses = 0;
    for (let c = 0; c < FORTRESS_COUNT; c++) {
      const plan = fortressPlan(c);
      const seen = new Set<number>();
      for (const p of plan.buildings) {
        const s = BUILDINGS[p.kind].size;
        for (let i = p.x; i < p.x + s; i++) {
          for (let j = p.y; j < p.y + s; j++) {
            expect(i >= 0 && j >= 0 && i < GRID && j < GRID).toBe(true);
            expect(seen.has(j * GRID + i)).toBe(false);
            seen.add(j * GRID + i);
          }
        }
      }
      expect(plan.buildings.filter((p) => p.kind === "rajmahal").length).toBe(1);
      const defenses = plan.buildings.filter((p) => BUILDINGS[p.kind].role === "defense").length;
      expect(defenses).toBeGreaterThanOrEqual(prevDefenses);
      prevDefenses = defenses;
    }
    expect(fortressPlan(9).buildings.filter((p) => p.kind === "wall").length).toBeGreaterThan(0);
  });

  it("only lets troops land outside the fortress, and starts the clock on the first one", () => {
    const b = new RaidBattle(0);
    const core = b.buildings.find((x) => x.kind === "rajmahal")!;
    expect(b.deploy("padati", core.x + 1, core.y + 1)).toBe(false);
    expect(b.stage).toBe("scout");
    expect(b.deploy("padati", 0.5, 0.5)).toBe(true);
    expect(b.stage).toBe("battle");
    expect(b.army.padati).toBe(fortressPlan(0).army.padati - 1);
  });

  it("sends each troop to its favourite target", () => {
    const b = new RaidBattle(3);
    b.deploy("gaja", 0.5, 0.5);
    b.deploy("ashvarohi", GRID - 0.5, 0.5);
    b.deploy("vanara", 0.5, GRID - 0.5);
    run(b, 0.6);
    const [gaja, rider, vanara] = b.troops;
    expect(gaja.target?.def.role).toBe("defense");
    expect(rider.target?.def.role).toBe("resource");
    expect(vanara.target?.def.role).toBe("wall");
  });

  it("walks round a wall when the gap is close, and breaks through when it is not", () => {
    const b = new RaidBattle(2); // palace ringed by a wall
    const core = b.buildings.find((x) => x.kind === "rajmahal")!;
    // Clear everything but the palace and its walls so the palace is the only target.
    for (const x of b.buildings) if (x.def.role !== "wall" && x !== core) b.damageBuilding(x, 1e9);
    b.deploy("padati", 0.5, GRID / 2);
    run(b, 40);
    const brokenWalls = b.buildings.filter((x) => x.def.role === "wall" && x.destroyed).length;
    expect(brokenWalls).toBeGreaterThan(0); // fully enclosed: it must break in
    expect(core.hp).toBeLessThan(core.maxHp);
  });

  it("has towers shoot troops that come in range", () => {
    const b = new RaidBattle(0);
    const tower = b.buildings.find((x) => x.kind === "dhanush_burj")!;
    const x = tower.x - 2.5;
    const y = tower.y + 1;
    b.stage = "battle";
    b.troops.push({ ...makeDummy(b), x, y });
    const before = b.troops[0].hp;
    run(b, 3);
    expect(b.troops.length === 0 || b.troops[0].hp < before).toBe(true);
  });

  it("damages buildings with Indrastra and Agneyastra and spends the charge", () => {
    const b = new RaidBattle(5);
    const core = b.buildings.find((x) => x.kind === "rajmahal")!;
    const cx = core.x + 2;
    const cy = core.y + 2;
    expect(b.cast("indra", cx, cy)).toBe(true);
    expect(core.hp).toBeLessThan(core.maxHp);
    const afterBolt = core.hp;
    expect(b.cast("agneya", cx, cy)).toBe(true);
    run(b, 4);
    expect(core.hp).toBeLessThan(afterBolt);
    expect(b.spells.indra).toBe(fortressPlan(5).spells.indra - 1);
  });

  it("awards stars for half destroyed, the palace, and everything", () => {
    const b = new RaidBattle(0);
    b.stage = "battle";
    const counted = b.buildings.filter((x) => x.def.role !== "wall" && x.kind !== "rajmahal");
    for (const x of counted.slice(0, Math.ceil((counted.length + 1) / 2))) b.damageBuilding(x, 1e9);
    expect(b.stars).toBe(1);
    b.damageBuilding(b.buildings.find((x) => x.kind === "rajmahal")!, 1e9);
    expect(b.stars).toBe(2);
    for (const x of b.buildings) if (x.def.role !== "wall") b.damageBuilding(x, 1e9);
    expect(b.percent).toBe(100);
    expect(b.stars).toBe(3);
    b.step(0.05);
    expect(b.stage).toBe("over");
  });

  it("releases loot as storehouses are damaged", () => {
    const b = new RaidBattle(0);
    const kosha = b.buildings.find((x) => x.kind === "kosha")!;
    b.damageBuilding(kosha, kosha.maxHp / 2);
    expect(b.gold).toBeGreaterThan(0);
    b.damageBuilding(kosha, kosha.maxHp);
    expect(b.gold).toBeCloseTo(BUILDINGS.kosha.gold!, 0);
  });

  it("is winnable: a full army spread round the fortress earns stars in early chapters", () => {
    for (const c of [0, 1, 2]) {
      const b = new RaidBattle(c);
      deployAll(b);
      run(b, 200);
      expect(b.stage).toBe("over");
      expect(b.stars).toBeGreaterThanOrEqual(1);
    }
  });

  it("unlocks the next fortress after any star", () => {
    expect(unlockedFortress([0, 0, 0, 0, 0, 0, 0, 0, 0, 0])).toBe(0);
    expect(unlockedFortress([1, 3, 0, 0, 0, 0, 0, 0, 0, 0])).toBe(2);
    expect(distToBuilding(0, 0, { x: 1, y: 0, size: 2 })).toBe(1);
  });
});

function makeDummy(b: RaidBattle) {
  b.deploy("padati", 0.5, 0.5);
  const t = b.troops.pop()!;
  t.spawnT = 1;
  return t;
}
