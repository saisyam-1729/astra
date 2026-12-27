import { afterEach, describe, expect, it, vi } from "vitest";
import { RaidBattle, buyUpgrade, distToBuilding, freshProgress, type RaidEvent, type Shot, type Troop } from "../src/raid/engine";
import {
  AGNI_CHAIN_RADIUS, BRIDGE_BURN_DUR, FORTRESS_COUNT, GRID, HOUSING, SETU_CHANNEL_DUR, SETU_CHANNEL_SLACK, SETU_MOAT_REACH,
  SETU_RETRY_DUR, TERRAIN_BRIDGE, TERRAIN_FLAT, TERRAIN_MOAT, TERRAIN_SLOPE, TRAIT_BHISHMA_ASPD_MUL, TROOPS, TROOP_ORDER,
  armyHousing, baseLevels, housingBudget, terrainSpeed, troopUnlocked, upgradeCost, type TroopId,
} from "../src/raid/model";
import {
  BUILD_HAMMER_SECONDS, CHOREO, RaidMotionTracker, choreoFor, corpsePose, isRaidMotionEnabled, setRaidMotionEnabled,
} from "../src/raid/unitMotion";

const DT = 0.05;
const GROUND: TroopId[] = ["padati", "ashvarohi", "gaja", "setu_vanara"];
const MOTION_ON = isRaidMotionEnabled();

type Tile = readonly [number, number];
const at = (x: number, y: number) => y * GRID + x;

/** A running battle on flat ground with no commander or defences, plus the given moat and causeway tiles. */
function arena(moat: Tile[] = [], bridge: Tile[] = [], hero: "arjuna" | "bhishma" = "arjuna"): RaidBattle {
  const b = new RaidBattle(0, undefined, hero);
  b.stage = "battle";
  b.commander.dead = true;
  for (const d of b.buildings) if (d.def.role === "defense") d.destroyed = true;
  b.terrain.fill(TERRAIN_FLAT);
  for (const [x, y] of moat) b.terrain[at(x, y)] = TERRAIN_MOAT;
  for (const [x, y] of bridge) b.terrain[at(x, y)] = TERRAIN_BRIDGE;
  return b;
}

/** Deploys a landed troop at (x, y). */
function put(b: RaidBattle, id: TroopId, x: number, y: number): Troop {
  b.army[id] = Math.max(1, b.army[id]);
  expect(b.deploy(id, 0.5, 0.5)).toBe(true);
  const t = b.troops[b.troops.length - 1];
  t.x = x;
  t.y = y;
  t.spawnT = 1;
  return t;
}

/** A Setu-Vanara that cannot walk. */
function mason(b: RaidBattle, x: number, y: number): Troop {
  const t = put(b, "setu_vanara", x, y);
  t.def = { ...t.def, speed: 0 };
  return t;
}

function steps(b: RaidBattle, n: number): RaidEvent[] {
  const out: RaidEvent[] = [];
  for (let i = 0; i < n; i++) {
    b.step(DT);
    out.push(...b.consumeEvents());
  }
  return out;
}

const seconds = (b: RaidBattle, s: number) => steps(b, Math.round(s / DT));
const setuEvents = (ev: RaidEvent[]) => ev.filter((e) => e.type === "terrain_bridge" && e.kind === "setu");
const bridges = (b: RaidBattle): string[] =>
  b.terrain.flatMap((k, i) => (k === TERRAIN_BRIDGE ? [`${i % GRID},${Math.floor(i / GRID)}`] : []));

/** Lands one shot at (x, y) on this step. */
function land(b: RaidBattle, x: number, y: number, over: Partial<Shot>): void {
  b.shots.push({ id: 90_000, kind: "arrow", x0: x, y0: y, x1: x, y1: y, t: 0.2, dur: 0.2, arc: 1, damage: 1, splash: 0, ...over });
  b.step(DT);
}

/** Checks a tile burns for 3 s from now, then is moat again. */
function expectBurnsDown(b: RaidBattle, x: number, y: number): void {
  expect(b.bridgeBurn[at(x, y)]).toBeGreaterThan(0);
  seconds(b, BRIDGE_BURN_DUR - 0.2);
  expect(b.terrain[at(x, y)]).toBe(TERRAIN_BRIDGE);
  seconds(b, 0.4);
  expect(b.terrain[at(x, y)]).toBe(TERRAIN_MOAT);
  expect(b.bridgeBurn[at(x, y)]).toBe(0);
}

afterEach(() => {
  vi.restoreAllMocks();
  setRaidMotionEnabled(MOTION_ON);
});

describe("Setu-Vanara data", () => {
  it("has the stated stats, housing and default level, and comes last in the troop order", () => {
    expect(TROOPS.setu_vanara).toMatchObject({
      id: "setu_vanara", hp: 110, damage: 18, interval: 0.9, speed: 2.1, range: 0.55, favourite: "any", favouriteMul: 1, radius: 0.3,
    });
    expect(TROOPS.setu_vanara.flying).toBeFalsy();
    expect(HOUSING.setu_vanara).toBe(2);
    expect(TROOP_ORDER[TROOP_ORDER.length - 1]).toBe("setu_vanara");
    expect(new Set(TROOP_ORDER).size).toBe(10);
    expect(baseLevels().setu_vanara).toBe(1);
    expect(RaidBattle.emptyStats().deployed.setu_vanara).toBe(0);
    expect(upgradeCost("setu_vanara", 1)).toEqual({ gold: 380, grain: 285 });
    const legacy = freshProgress();
    legacy.gold = 5000;
    legacy.grain = 5000;
    delete (legacy.levels as Partial<typeof legacy.levels>).setu_vanara;
    expect(buyUpgrade(legacy, "setu_vanara")).toBe(true);
    expect(legacy.levels.setu_vanara).toBe(2);
    expect(legacy.gold).toBe(5000 - 380);
    expect(legacy.grain).toBe(5000 - 285);
  });

  it("joins the army from the first moated durg on, and is counted in its housing", () => {
    for (let c = 0; c < FORTRESS_COUNT; c++) {
      const b = new RaidBattle(c);
      expect(troopUnlocked(c, "setu_vanara"), `durg ${c}`).toBe(c >= 6);
      expect(b.army.setu_vanara > 0, `durg ${c}`).toBe(c >= 6);
      expect(armyHousing(b.army)).toBe(housingBudget(c));
      const without = { ...b.army, setu_vanara: 0 };
      expect(armyHousing(b.army) - armyHousing(without)).toBe(2 * b.army.setu_vanara);
    }
  });
});

describe("Causeway terrain", () => {
  it("gives every troop its full speed", () => {
    expect(TERRAIN_BRIDGE).toBe(3);
    for (const id of TROOP_ORDER) expect(terrainSpeed(id, TERRAIN_BRIDGE), id).toBe(1);
  });

  it.each(GROUND)("%s crosses timber exactly as fast as flat ground", (id) => {
    const walk = (kind: number) => {
      const b = arena();
      b.terrain.fill(kind);
      const t = put(b, id, 2.5, 1.5);
      steps(b, 16);
      return { x: t.x, y: t.y };
    };
    const flat = walk(TERRAIN_FLAT);
    expect(Math.hypot(flat.x - 2.5, flat.y - 1.5)).toBeGreaterThan(0.4);
    expect(walk(TERRAIN_BRIDGE)).toEqual(flat);
  });
});

describe("Building a causeway", () => {
  const POOL: Tile[] = [[8, 0], [9, 0], [8, 1], [9, 1]];

  it("walks to the moat, channels for 1.2 s, then lays a 2x2 patch and reports it", () => {
    const b = arena(POOL);
    const t = put(b, "setu_vanara", 3.5, 1.5);
    let n = 0;
    while (!t.bridgeBuilding && n++ < 100) b.step(DT);
    expect(t.bridgeBuilding).toBe(true);
    expect(t.x).toBeGreaterThan(6);
    expect(b.terrain[at(t.bridgeTargetX!, t.bridgeTargetY!)]).toBe(TERRAIN_MOAT);
    b.consumeEvents();

    const early = seconds(b, SETU_CHANNEL_DUR - 0.15);
    expect(setuEvents(early)).toHaveLength(0);
    expect(bridges(b)).toEqual([]);
    expect(t.attacking).toBe(false);

    const done = setuEvents(seconds(b, 0.2));
    expect(done).toHaveLength(1);
    expect(done[0]).toMatchObject({ x: 9, y: 1, value: 4 });
    expect(bridges(b)).toEqual(["8,0", "9,0", "8,1", "9,1"]);
    expect(t.bridgeBuilding).toBe(false);
  });

  it("breaks distance ties by the smallest row, then the smallest column", () => {
    const rows = arena([[8, 0], [8, 1]]);
    const a = mason(rows, 7.2, 1);
    rows.step(DT);
    expect([a.bridgeTargetX, a.bridgeTargetY]).toEqual([8, 0]);
    const cols = arena([[7, 1], [9, 1]]);
    const c = mason(cols, 8.5, 1.5);
    cols.step(DT);
    expect([c.bridgeTargetX, c.bridgeTargetY]).toEqual([7, 1]);
  });

  it("picks the patch with the most water that still covers its target", () => {
    const b = arena([[7, 0], [8, 0], [7, 1], [8, 1]]);
    const t = mason(b, 10, 1.6);
    b.step(DT);
    expect([t.bridgeTargetX, t.bridgeTargetY]).toEqual([8, 1]);
    expect(setuEvents(seconds(b, 1.3))[0]).toMatchObject({ x: 8, y: 1, value: 4 });
    expect(bridges(b)).toEqual(["7,0", "8,0", "7,1", "8,1"]);
  });

  it("clamps the patch at the map edge and never overwrites ground that is not moat", () => {
    const b = arena([[23, 23]]);
    b.terrain[at(22, 23)] = TERRAIN_SLOPE;
    mason(b, 22.5, 22.5);
    expect(setuEvents(seconds(b, 1.4))[0]).toMatchObject({ x: 23, y: 23, value: 1 });
    expect(bridges(b)).toEqual(["23,23"]);
    expect(b.terrain[at(22, 23)]).toBe(TERRAIN_SLOPE);
    expect(b.terrain[at(22, 22)]).toBe(TERRAIN_FLAT);
    expect(b.terrain).toHaveLength(GRID * GRID);
  });

  it("places nothing when killed mid-channel", () => {
    const b = arena(POOL);
    const t = mason(b, 7.2, 1);
    seconds(b, 0.6);
    expect(t.bridgeBuilding).toBe(true);
    land(b, t.x, t.y, { damage: 10_000, troopId: t.id });
    const after = seconds(b, 3);
    expect(b.troops).not.toContain(t);
    expect(setuEvents(after)).toHaveLength(0);
    expect(bridges(b)).toEqual([]);
  });

  it("starts over on another tile when its target is bridged first", () => {
    const b = arena([[8, 0], [8, 1]]);
    const t = mason(b, 7.2, 1);
    seconds(b, 0.8);
    b.terrain[at(8, 0)] = TERRAIN_BRIDGE;
    b.step(DT);
    expect([t.bridgeTargetX, t.bridgeTargetY]).toEqual([8, 1]);
    expect(t.bridgeChannelT!).toBeLessThan(0.15);
    seconds(b, 1.3);
    expect(b.terrain[at(8, 1)]).toBe(TERRAIN_BRIDGE);
  });

  it("coordinates multiple builders simultaneously and retargets cleanly when another builder or Parvatastra bridges first", () => {
    const b = arena([[8, 0], [9, 0], [8, 1], [9, 1], [8, 3], [9, 3], [8, 4], [9, 4]]);
    const first = put(b, "setu_vanara", 7.2, 1.0);
    seconds(b, 0.5);
    expect(first.bridgeBuilding).toBe(true);
    expect([first.bridgeTargetX, first.bridgeTargetY]).toEqual([8, 0]);

    const second = put(b, "setu_vanara", 7.3, 1.0);
    steps(b, 2);
    expect(second.bridgeBuilding).toBe(true);
    expect([second.bridgeTargetX, second.bridgeTargetY]).toEqual([8, 0]);

    // First completes the upper 2x2 patch; second must drop its channel and retarget the lower moat.
    seconds(b, 0.85);
    expect(b.terrain[at(8, 0)]).toBe(TERRAIN_BRIDGE);
    expect(b.terrain[at(9, 1)]).toBe(TERRAIN_BRIDGE);
    expect(second.bridgeTargetY).toBeGreaterThanOrEqual(3);

    // Both finish the remaining moat and fall back cleanly into combat with no stuck state.
    seconds(b, 5.0);
    expect(b.terrain).not.toContain(TERRAIN_MOAT);
    expect(bridges(b)).toHaveLength(8);
    expect(first.bridgeBuilding).toBeFalsy();
    expect(second.bridgeBuilding).toBeFalsy();
    expect(first.target).not.toBeNull();
    expect(second.target).not.toBeNull();

    // Parvatastra turning a builder's target into stone mid-channel also triggers a clean retarget.
    const bp = arena([[8, 0], [9, 0], [8, 1], [9, 1], [8, 4], [9, 4]]);
    const m = mason(bp, 7.2, 1.0);
    seconds(bp, 0.6);
    expect([m.bridgeTargetX, m.bridgeTargetY]).toEqual([8, 0]);
    bp.spells.parvata = 1;
    expect(bp.cast("parvata", 8.5, 0.5)).toBe(true);
    bp.step(DT);
    expect(bp.terrain[at(8, 0)]).toBe(TERRAIN_FLAT);
    expect(m.bridgeBuilding).toBe(false);
    expect([m.bridgeTargetX, m.bridgeTargetY]).toEqual([8, 4]);
    expect(m.bridgeChannelT ?? 0).toBe(0);
  });

  it("resets channeling when knocked past slack, pauses while stunned, and falls back when moat is unreachable", () => {
    // 1. Knocked clear past SETU_MOAT_REACH + SETU_CHANNEL_SLACK drops the channel without placing a bridge.
    const bk = arena(POOL);
    const tk = put(bk, "setu_vanara", 7.2, 1.0);
    seconds(bk, 0.7);
    expect(tk.bridgeBuilding).toBe(true);
    expect(tk.bridgeChannelT!).toBeGreaterThan(0.5);
    tk.x = 8.5 - (SETU_MOAT_REACH + SETU_CHANNEL_SLACK + 0.4);
    bk.step(DT);
    expect(tk.bridgeBuilding).toBe(false);
    expect(tk.bridgeChannelT).toBe(0);
    expect(bridges(bk)).toEqual([]);
    seconds(bk, 2.5);
    expect(bridges(bk)).toEqual(["8,0", "9,0", "8,1", "9,1"]);

    // 2. Stun pauses channeling without losing progress, then resumes once stun expires.
    const bs = arena(POOL);
    const ts = mason(bs, 7.2, 1.0);
    seconds(bs, 0.5);
    const chBefore = ts.bridgeChannelT!;
    ts.stunT = 0.5;
    seconds(bs, 0.4);
    expect(ts.bridgeChannelT).toBeCloseTo(chBefore);
    expect(bridges(bs)).toEqual([]);
    seconds(bs, 1.0);
    expect(bridges(bs)).toEqual(["8,0", "9,0", "8,1", "9,1"]);

    // 3. Completely blocked moat triggers SETU_RETRY_DUR and combat fallback instead of freezing.
    const bu = arena([[23, 0]]);
    const blocker = bu.buildings.find((x) => !x.destroyed && x.def.role !== "wall")!;
    for (const [bx, by] of [[22, 0], [23, 1], [22, 1], [21, 0], [21, 1], [22, 2], [23, 2]] as const) {
      (bu as unknown as { cells: (typeof blocker | null)[] }).cells[at(bx, by)] = blocker;
    }
    const tu = put(bu, "setu_vanara", 18.5, 4.5);
    bu.step(DT);
    expect(tu.bridgeRetryT).toBeCloseTo(SETU_RETRY_DUR);
    expect(tu.bridgeBuilding).toBe(false);
    bu.step(DT);
    expect(tu.target).not.toBeNull();
  });
});

describe("Fighting once no moat remains", () => {
  it("attacks buildings with its mallet", () => {
    const b = arena();
    const t = put(b, "setu_vanara", 3.5, 1.5);
    const hp = () => b.buildings.reduce((s, x) => s + (x.destroyed ? 0 : x.hp), 0);
    const before = hp();
    const ev = seconds(b, 15);
    expect(t.target).not.toBeNull();
    expect(t.bridgeBuilding).toBeFalsy();
    expect(setuEvents(ev)).toHaveLength(0);
    expect(hp()).toBeLessThan(before);
  });

  it("turns to fighting after it lays the last causeway", () => {
    const b = arena([[8, 0], [9, 0], [8, 1], [9, 1]]);
    const t = put(b, "setu_vanara", 7.2, 1.5);
    seconds(b, 1.6);
    expect(b.terrain).not.toContain(TERRAIN_MOAT);
    expect(t.target).not.toBeNull();
  });

  it("obeys Focus-Fire", () => {
    const b = arena();
    const t = put(b, "setu_vanara", 3.5, 1.5);
    b.step(DT);
    const other = b.buildings.find((x) => !x.destroyed && x.def.role !== "wall" && x !== t.target && distToBuilding(t.x, t.y, x) > 1)!;
    vi.spyOn(b, "focusRadius").mockReturnValue(Infinity);
    b.setFocusTarget(other.id);
    b.step(DT);
    expect(t.target).toBe(other);
  });

  it("strikes faster under Bhishma's vow", () => {
    const cooldown = (vow: number) => {
      const b = arena([], [], "bhishma");
      const goal = b.buildings.find((x) => !x.destroyed && x.def.role !== "wall")!;
      const t = mason(b, goal.x + goal.size / 2, goal.y - 0.2);
      b.heroVowT = vow;
      t.target = goal;
      t.cd = 0;
      b.step(DT);
      expect(t.attacking).toBe(true);
      return t.cd;
    };
    expect(cooldown(0)).toBeCloseTo(0.9);
    expect(cooldown(5)).toBeCloseTo(0.9 / TRAIT_BHISHMA_ASPD_MUL);
  });
});

describe("Fire and rain", () => {
  const DECK: Tile[] = [[8, 0], [9, 0], [8, 1], [9, 1]];

  it("an Agni Kund fireball sets a causeway alight, and it falls into the moat after 3 s", () => {
    const b = arena([], DECK);
    land(b, 9, 1, { kind: "fireball", splash: 1.2 });
    for (const [x, y] of DECK) expect(b.bridgeBurn[at(x, y)]).toBeCloseTo(BRIDGE_BURN_DUR);
    expectBurnsDown(b, 8, 1);
    expect(bridges(b)).toEqual([]);
  });

  it("a Jwala fireball sets a causeway alight", () => {
    const b = arena([], DECK);
    land(b, 9, 1, { kind: "jwala_ball", splash: 1.1 });
    expectBurnsDown(b, 9, 1);
  });

  it("a ground-fire trail sets a causeway alight, without restarting its fire", () => {
    const b = arena([], DECK);
    b.zones.push({ id: 91_000, spell: "agneya", enemyFire: true, x: 9, y: 1, t: 0, dur: 2, radius: 1.1 });
    b.step(DT);
    expectBurnsDown(b, 9, 1);
  });

  it("a destroyed Agni Kund sets causeways in its blast alight", () => {
    const b = arena();
    const kund = b.buildings.find((x) => x.kind === "agni_kund") ?? b.buildings.find((x) => x.def.role === "defense")!;
    kund.kind = "agni_kund";
    kund.destroyed = false;
    const x = Math.floor(kund.x + kund.size / 2);
    const y = Math.floor(kund.y + kund.size / 2);
    const far = x + Math.ceil(AGNI_CHAIN_RADIUS) + 1;
    b.terrain[at(x, y)] = TERRAIN_BRIDGE;
    b.terrain[at(far, y)] = TERRAIN_BRIDGE;
    b.damageBuilding(kund, 1e9);
    expect(b.bridgeBurn[at(x, y)]).toBe(BRIDGE_BURN_DUR);
    expect(b.bridgeBurn[at(far, y)]).toBe(0);
  });

  it("arrows and stone shot do not burn timber, and fire leaves moat and flat ground alone", () => {
    const b = arena([[10, 1]], DECK);
    land(b, 9, 1, { kind: "ball", splash: 1.2 });
    land(b, 9, 1, { kind: "arrow" });
    expect(b.bridgeBurn.every((v) => v === 0)).toBe(true);
    b.igniteBridgesInRadius(10.5, 1.5, 0.6);
    expect(b.bridgeBurn.every((v) => v === 0)).toBe(true);
  });

  it("Varunastra puts out the fire, and the causeway stays fireproof after the rain ends (Setu-Varuna)", () => {
    const b = arena([], DECK);
    b.igniteBridgesInRadius(9, 1, 1.2);
    seconds(b, 1);
    b.spells.varuna = 1;
    expect(b.cast("varuna", 9, 1)).toBe(true);
    expect(b.bridgeBurn.every((v) => v === 0)).toBe(true);
    b.step(DT);
    land(b, 9, 1, { kind: "fireball", splash: 1.2 });
    expect(b.bridgeBurn.every((v) => v === 0)).toBe(true);
    seconds(b, 3.5);
    expect(bridges(b)).toHaveLength(4);
    b.zones.length = 0;
    b.igniteBridgesInRadius(9, 1, 1.2);
    expect(b.bridgeBurn.every((v) => v === 0)).toBe(true);
  });

  it("Parvatastra turns both non-burning and burning causeways to fireproof stone", () => {
    const b = arena([], DECK);
    b.spells.parvata = 1;
    expect(b.cast("parvata", 9, 1)).toBe(true);
    const ev = b.consumeEvents().filter((e) => e.type === "terrain_bridge");
    expect(ev).toHaveLength(1);
    expect(ev[0].kind).toBeUndefined();
    expect(ev[0].value).toBe(4);
    for (const [x, y] of DECK) expect(b.terrain[at(x, y)]).toBe(TERRAIN_FLAT);
    land(b, 9, 1, { kind: "fireball", splash: 1.5 });
    expect(b.bridgeBurn.every((v) => v === 0)).toBe(true);

    const bb = arena([], DECK);
    bb.igniteBridgesInRadius(9, 1, 1.2);
    bb.spells.parvata = 1;
    expect(bb.cast("parvata", 9, 1)).toBe(true);
    seconds(bb, 3.5);
    for (const [x, y] of DECK) {
      expect(bb.terrain[at(x, y)]).toBe(TERRAIN_FLAT);
      expect(bb.bridgeBurn[at(x, y)]).toBe(0);
    }
  });

  it("casting Varunastra on a non-burning bridge is a safe no-op and shields it from fire while rain lasts", () => {
    const b = arena([], DECK);
    expect(b.bridgeBurn.every((v) => v === 0)).toBe(true);
    b.spells.varuna = 1;
    expect(b.cast("varuna", 9, 1)).toBe(true);
    expect(b.bridgeBurn.every((v) => v === 0)).toBe(true);
    expect(bridges(b)).toHaveLength(4);
    land(b, 9, 1, { kind: "fireball", splash: 1.2 });
    land(b, 9, 1, { kind: "jwala_ball", splash: 1.2 });
    expect(b.bridgeBurn.every((v) => v === 0)).toBe(true);
    seconds(b, 3.5);
    expect(bridges(b)).toHaveLength(4);
  });

  it("collapsing a burning bridge under a standing ground troop smoothly drops its speed to moat speed, and a Setu-Vanara can re-bridge it", () => {
    // 1. Ground troop crossing a bridge that burns out beneath its feet.
    const b = arena();
    b.terrain.fill(TERRAIN_BRIDGE);
    b.igniteBridgesInRadius(5, 5, 10);
    seconds(b, BRIDGE_BURN_DUR - 0.3);
    const p = put(b, "padati", 2.5, 2.5);
    b.step(DT); // acquire path while still on timber
    const bx0 = p.x;
    const by0 = p.y;
    steps(b, 2);
    const bridgeStep = Math.hypot(p.x - bx0, p.y - by0);
    expect(b.terrainAt(p.x, p.y)).toBe(TERRAIN_BRIDGE);

    seconds(b, 0.4); // bridge collapses to moat under the troop
    expect(b.terrainAt(p.x, p.y)).toBe(TERRAIN_MOAT);
    expect(b.bridgeBurn[at(Math.floor(p.x), Math.floor(p.y))]).toBe(0);
    expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
    expect(p.hp).toBeGreaterThan(0);

    const mx0 = p.x;
    const my0 = p.y;
    steps(b, 2);
    const moatStep = Math.hypot(p.x - mx0, p.y - my0);
    expect(bridgeStep).toBeGreaterThan(0.1);
    expect(moatStep).toBeGreaterThan(0.03);
    expect(moatStep / bridgeStep).toBeCloseTo(terrainSpeed("padati", TERRAIN_MOAT), 1);

    // 2. A living Setu-Vanara returns to re-bridge the reverted moat tile.
    const br = arena([], DECK);
    const builder = put(br, "setu_vanara", 7.2, 1.0);
    br.step(DT);
    land(br, 9, 1, { kind: "fireball", splash: 1.2 });
    expectBurnsDown(br, 8, 1);
    expect(bridges(br)).toEqual([]);
    seconds(br, 7.0);
    expect(builder.hp).toBeGreaterThan(0);
    expect(bridges(br)).toEqual(["8,0", "9,0", "8,1", "9,1"]);
  });

  it("resets bridgeBurn, terrain, and channeling fields cleanly across consecutive battles", () => {
    const b1 = new RaidBattle(6);
    b1.stage = "battle";
    b1.commander.dead = true;
    for (const d of b1.buildings) if (d.def.role === "defense") d.destroyed = true;
    const moatIdx = b1.terrain.findIndex((k) => k === TERRAIN_MOAT);
    expect(moatIdx).toBeGreaterThanOrEqual(0);
    const mx = moatIdx % GRID;
    const my = Math.floor(moatIdx / GRID);
    const builder = mason(b1, Math.max(0.5, mx - 0.5), my + 0.5);
    seconds(b1, 0.5);
    expect(builder.bridgeBuilding).toBe(true);
    expect(builder.bridgeChannelT!).toBeGreaterThan(0);
    b1.terrain[moatIdx] = TERRAIN_BRIDGE;
    b1.igniteBridgesInRadius(mx + 0.5, my + 0.5, 1.0);
    expect(b1.bridgeBurn[moatIdx]).toBe(BRIDGE_BURN_DUR);

    // Consecutive battle on the same durg must start completely clean.
    const b2 = new RaidBattle(6);
    expect(b2.bridgeBurn.every((v) => v === 0)).toBe(true);
    expect(b2.terrain).not.toContain(TERRAIN_BRIDGE);
    expect(b2.terrain[moatIdx]).toBe(TERRAIN_MOAT);
    expect(b2.deploy("setu_vanara", 0.5, 0.5)).toBe(true);
    const fresh = b2.troops[0];
    expect(fresh.bridgeBuilding).toBeFalsy();
    expect(fresh.bridgeChannelT ?? 0).toBe(0);
    expect(fresh.bridgeTargetX).toBeUndefined();
    expect(fresh.bridgeTargetY).toBeUndefined();
  });
});

describe("Determinism", () => {
  it.each([6, 9])("two identical raids on durg %i build the same causeways, whatever Math.random returns", (c) => {
    const run = (random: number) => {
      vi.spyOn(Math, "random").mockReturnValue(random);
      const b = new RaidBattle(c);
      const log: unknown[] = [];
      let laid = 0;
      for (const id of ["setu_vanara", "padati", "gaja"] as TroopId[]) {
        for (let y = 1; y < GRID && b.army[id] > 0; y += 2) b.deploy(id, 0.5, y + 0.5);
      }
      expect(b.stats.deployed.setu_vanara).toBeGreaterThan(0);
      for (const t of b.troops) t.hp = t.maxHp = 5000; // sturdy enough to finish building under fire
      for (let i = 0; i < 500; i++) {
        b.step(DT);
        for (const e of setuEvents(b.consumeEvents())) {
          laid++;
          log.push([i, e.x, e.y, e.value]);
        }
        if (i % 50 === 0) log.push(b.terrain.join(""), Array.from(b.bridgeBurn), b.troops.map((t) => [t.id, t.x, t.y, t.hp]));
      }
      return { log, laid };
    };
    const first = run(0.1);
    expect(first.laid).toBeGreaterThan(0);
    expect(run(0.9)).toEqual(first);
  });
});

describe("Setu-Vanara motion", () => {
  it("has a melee choreography that fits its attack interval", () => {
    const { time, family } = CHOREO.setu_vanara;
    expect(choreoFor("setu_vanara")).toBe(CHOREO.setu_vanara);
    expect(family).toBe("melee");
    expect(time.windup + time.hold + time.strike + time.follow + time.recover).toBeLessThanOrEqual(TROOPS.setu_vanara.interval);
  });

  it("hammers while it builds, without touching the sim, and leaves a corpse", () => {
    setRaidMotionEnabled(true);
    const b = arena([[8, 0], [9, 0], [8, 1], [9, 1]]);
    const t = mason(b, 7.2, 1);
    const m = new RaidMotionTracker();
    const poses = new Set<string>();
    for (let i = 0; i < 20; i++) {
      b.step(DT);
      const { cd, sinceBlow, attacking } = t;
      m.update(DT, b);
      expect([t.cd, t.sinceBlow, t.attacking]).toEqual([cd, sinceBlow, attacking]);
      const pose = m.troopPose(t);
      for (const v of Object.values(pose)) if (typeof v === "number") expect(Number.isFinite(v)).toBe(true);
      poses.add(JSON.stringify(pose));
    }
    expect(t.bridgeBuilding).toBe(true);
    expect(t.bridgeChannelT!).toBeGreaterThan(BUILD_HAMMER_SECONDS);
    expect(poses.size).toBeGreaterThan(5);

    land(b, t.x, t.y, { damage: 10_000, troopId: t.id });
    b.step(DT);
    m.update(DT, b);
    expect(m.corpses()).toHaveLength(1);
    expect(m.corpses()[0]).toMatchObject({ kind: "setu_vanara", troopId: "setu_vanara" });
    for (let i = 0; i < 4; i++) m.update(0.1, b);
    expect(corpsePose(m.corpses()[0]).topple).toBeGreaterThan(0);
  });
});
