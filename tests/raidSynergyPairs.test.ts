import { afterEach, describe, expect, it, vi } from "vitest";
import { RaidBattle, type Building, type RaidEvent, type Troop } from "../src/raid/engine";
import {
  AGNEYA_TOTAL, BRIDGE_BURN_DUR, BUILDINGS, GRID, MANTRIKA_HEX_SECONDS, SPELLS, STAMBHA_RADIUS, SYNERGIES,
  SYNERGY_BREACH_SPRINT_DUR, SYNERGY_BREACH_SPRINT_MUL, SYNERGY_BREACH_WINDOW, SYNERGY_CALLOUT_COOLDOWN, SYNERGY_MANTRA_AGNI_MUL,
  SYNERGY_ORDER, SYNERGY_SETU_VARUNA_HEAL, SYNERGY_SETU_VARUNA_HEAL_RADIUS, SYNERGY_SHUNYA_PEETHA_TAPAS, TERRAIN_BRIDGE,
  TERRAIN_FLAT, TRIGGER_CAPTURE_SECONDS, TROOPS, type BuildingKind, type SynergyId, type TroopId,
} from "../src/raid/model";
import { RaidView } from "../src/raid/render";

const DT = 0.05;
const at = (x: number, y: number) => y * GRID + x;

type Spec = readonly [BuildingKind, number, number];

/** A running battle on flat ground holding only the given buildings and a far-off palace, with no commander. */
function field(...specs: Spec[]): { b: RaidBattle; built: Building[] } {
  const b = new RaidBattle(0);
  b.stage = "battle";
  b.commander.dead = true;
  b.terrain.fill(TERRAIN_FLAT);
  const cells = (b as unknown as { cells: (Building | null)[] }).cells;
  cells.fill(null);
  const base = b.buildings[0];
  b.buildings = [...specs, ["rajmahal", 19, 19] as const].map(([kind, x, y], i) => {
    const def = BUILDINGS[kind];
    return {
      ...base, id: 10_000 + i, kind, def, x, y, size: def.size, hp: def.hp, maxHp: def.hp, destroyed: false,
      goldLeft: 0, grainLeft: 0, goldMax: 0, grainMax: 0,
      captureProgress: kind === "trigger_peetha" ? 0 : undefined, captured: kind === "trigger_peetha" ? false : undefined,
    };
  });
  for (const d of b.buildings) {
    for (let i = d.x; i < d.x + d.size; i++) for (let j = d.y; j < d.y + d.size; j++) cells[at(i, j)] = d;
  }
  return { b, built: b.buildings.slice(0, specs.length) };
}

/** Deploys a landed troop at (x, y). */
function put(b: RaidBattle, id: TroopId, x: number, y: number, still = false): Troop {
  b.army[id] = Math.max(1, b.army[id]);
  expect(b.deploy(id, 0.5, 0.5)).toBe(true);
  const t = b.troops[b.troops.length - 1];
  t.x = x;
  t.y = y;
  t.spawnT = 1;
  if (still) t.def = { ...t.def, speed: 0 };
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
const synergies = (ev: RaidEvent[], id?: SynergyId) => ev.filter((e) => e.type === "synergy" && (!id || e.synergy === id));

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Synergy data", () => {
  it("names all four pairs in order, with their display text", () => {
    expect(SYNERGY_ORDER).toEqual(["mantra_agni", "setu_varuna", "breach_charge", "shunya_peetha"]);
    expect(SYNERGIES).toEqual({
      mantra_agni: { name: "MANTRA-AGNI", subtitle: "+25% Burn in Hexed Ward", color: "#ff8c42" },
      setu_varuna: { name: "SETU-VARUNA", subtitle: "Bridge Fireproofed + Healed", color: "#5cd6ff" },
      breach_charge: { name: "BREACH-CHARGE", subtitle: "Riders +30% Sprint (4s)", color: "#ffd166" },
      shunya_peetha: { name: "SHUNYA-PEETHA", subtitle: "+30 Instant Raid Tapas", color: "#c084fc" },
    });
  });

  it("exports the tuning constants", () => {
    expect(SYNERGY_MANTRA_AGNI_MUL).toBe(1.25);
    expect(SYNERGY_SETU_VARUNA_HEAL).toBe(45);
    expect(SYNERGY_SETU_VARUNA_HEAL_RADIUS).toBe(1.5);
    expect(SYNERGY_BREACH_WINDOW).toBe(5);
    expect(SYNERGY_BREACH_SPRINT_MUL).toBe(1.3);
    expect(SYNERGY_BREACH_SPRINT_DUR).toBe(4);
    expect(SYNERGY_SHUNYA_PEETHA_TAPAS).toBe(30);
    expect(SYNERGY_CALLOUT_COOLDOWN).toBe(2.5);
  });
});

describe("Mantra-Agni", () => {
  const TICK = (AGNEYA_TOTAL / SPELLS.agneya.duration) * DT;
  /** A Tapa-Stambha, a treasury inside its ward and one outside, all three touched by one Agneyastra. */
  const scene = () => {
    const { b, built } = field(["tapa_stambha", 4, 4], ["kosha", 6, 4], ["kosha", 10, 4]);
    b.zones.push({ id: 90_000, spell: "agneya", x: 8.3, y: 5, t: 0, dur: 3, radius: 2.4 });
    return { b, stambha: built[0], near: built[1], far: built[2] };
  };
  const lost = (d: Building) => d.maxHp - d.hp;

  it("burns a hexed Tapa-Stambha and the buildings in its ward 25% harder, and nothing outside it", () => {
    const { b, stambha, near, far } = scene();
    expect(Math.hypot(far.x + 1.5 - 5, far.y + 1.5 - 5)).toBeGreaterThan(STAMBHA_RADIUS);
    stambha.hexT = 2;
    const ev = synergies(steps(b, 1));
    expect(lost(stambha)).toBeCloseTo(TICK * 1.25);
    expect(lost(near)).toBeCloseTo(TICK * 1.25);
    expect(lost(far)).toBeCloseTo(TICK);
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ synergy: "mantra_agni", x: 8.3, y: 5 });
    expect(b.stats.synergies.mantra_agni).toBe(1);
  });

  it.each([
    ["never hexed", (s: Building) => void (s.hexT = undefined)],
    ["hex expired", (s: Building) => void (s.hexT = 0)],
    ["hex running out this very step", (s: Building) => void (s.hexT = DT)],
    ["destroyed while hexed", (s: Building) => { s.hexT = 2; s.destroyed = true; }],
  ])("gives no bonus when the Tapa-Stambha is: %s", (_, prepare) => {
    const { b, stambha, near } = scene();
    prepare(stambha);
    expect(synergies(steps(b, 1))).toHaveLength(0);
    if (!stambha.destroyed) expect(lost(stambha)).toBeCloseTo(TICK);
    expect(lost(near)).toBeCloseTo(TICK);
    expect(b.stats.synergies.mantra_agni).toBe(0);
  });

  it("does not fire when only buildings outside the ward burn", () => {
    const { b, stambha, near, far } = scene();
    stambha.hexT = 2;
    b.zones[0].x = 12;
    expect(synergies(steps(b, 1))).toHaveLength(0);
    expect(lost(near)).toBe(0);
    expect(lost(far)).toBeCloseTo(TICK);
  });

  it("follows from a real Mantrika bolt and a real cast", () => {
    const { b, built: [stambha] } = field(["tapa_stambha", 4, 4]);
    b.shots.push({
      id: 90_001, kind: "troop_arrow", x0: 5, y0: 5, x1: 5, y1: 5, t: 0.2, dur: 0.2, arc: 1, damage: 1, splash: 0,
      buildingId: stambha.id, hex: true,
    });
    b.step(DT);
    expect(stambha.hexT).toBe(MANTRIKA_HEX_SECONDS);
    b.spells.agneya = 1;
    b.cast("agneya", 5, 5);
    expect(synergies(seconds(b, 1), "mantra_agni")).toHaveLength(1);
  });

  it("limits the callout but keeps the bonus on every tick", () => {
    const { b, stambha } = scene();
    stambha.hexT = 10;
    const ev = seconds(b, 2);
    expect(synergies(ev)).toHaveLength(1);
    expect(lost(stambha)).toBeCloseTo(TICK * 1.25 * 40, 3);
    expect(synergies(seconds(b, 0.8))).toHaveLength(1);
    expect(b.stats.synergies.mantra_agni).toBe(2);
  });

  it("handles multiple Tapa-Stambhas (one hexed, one unhexed, and two overlapping hexed) without double-stacking", () => {
    const { b, built: [hexed, unhexed, inHexed, inUnhexed] } = field(
      ["tapa_stambha", 4, 4], ["tapa_stambha", 12, 4], ["kosha", 6, 4], ["kosha", 10, 4],
    );
    hexed.hexT = 3;
    unhexed.hexT = 0;
    b.zones.push({ id: 90_010, spell: "agneya", x: 9.5, y: 5.5, t: 0, dur: 3, radius: 4.5 });
    expect(synergies(steps(b, 1), "mantra_agni")).toHaveLength(1);
    expect(lost(inHexed)).toBeCloseTo(TICK * 1.25);
    expect(lost(inUnhexed)).toBeCloseTo(TICK);

    // Two overlapping hexed Tapa-Stambhas still apply 1.25x once, never 1.25^2.
    const overlap = field(["tapa_stambha", 4, 4], ["tapa_stambha", 7, 4], ["kosha", 5, 7]);
    overlap.built[0].hexT = 3;
    overlap.built[1].hexT = 3;
    overlap.b.zones.push({ id: 90_011, spell: "agneya", x: 6.5, y: 8.5, t: 0, dur: 3, radius: 2 });
    steps(overlap.b, 1);
    expect(lost(overlap.built[2])).toBeCloseTo(TICK * 1.25);
  });

  it("stacks multiplicatively on wooden buildings (1.35x), walls (0.4x), and normal defenses (1.0x)", () => {
    const { b, built: [stambha, shivir, anna, wall, tower] } = field(
      ["tapa_stambha", 4, 4], ["shivir", 6, 4], ["anna", 6, 7], ["wall", 5, 6], ["dhanush_burj", 2, 6],
    );
    stambha.hexT = 3;
    b.zones.push({ id: 90_012, spell: "agneya", x: 6, y: 6, t: 0, dur: 3, radius: 3.5 });
    steps(b, 1);
    expect(lost(shivir)).toBeCloseTo(TICK * 1.35 * 1.25);
    expect(lost(anna)).toBeCloseTo(TICK * 1.35 * 1.25);
    expect(shivir.burnT).toBe(4);
    expect(anna.burnT).toBe(4);
    expect(lost(wall)).toBeCloseTo(TICK * 0.4 * 1.25);
    expect(lost(tower)).toBeCloseTo(TICK * 1.25);
  });

  it("applies inclusively at exact STAMBHA_RADIUS and stops just beyond it", () => {
    const { b, built: [stambha, edgeIn, edgeOut] } = field(
      ["tapa_stambha", 4, 4], ["vayu_stambha", 9, 4], ["vayu_stambha", 11, 4],
    );
    stambha.hexT = 3;
    // Stambha centre is (5, 5); size-2 centres at (10.5, 5) and (10.51, 5) sit at exact 5.5 and 5.51.
    edgeIn.x = 9.5;
    edgeOut.x = 9.51;
    b.zones.push({ id: 90_013, spell: "agneya", x: 10.5, y: 5, t: 0, dur: 3, radius: 2.5 });
    steps(b, 1);
    expect(lost(edgeIn)).toBeCloseTo(TICK * 1.25);
    expect(lost(edgeOut)).toBeCloseTo(TICK);
  });
});

describe("Setu-Varuna", () => {
  const DECK = [[8, 0], [9, 0], [8, 1], [9, 1]] as const;
  const deck = (lit = true) => {
    const { b } = field();
    for (const [x, y] of DECK) b.terrain[at(x, y)] = TERRAIN_BRIDGE;
    if (lit) b.igniteBridgesInRadius(9, 1, 1.2);
    b.spells.varuna = 3;
    return b;
  };

  it("saves the burning causeway and heals each troop beside it once, up to its full health", () => {
    const b = deck();
    const hurt = put(b, "padati", 9, 1); // near all four tiles
    const scratched = put(b, "padati", 8.5, 1.5);
    const full = put(b, "padati", 8.5, 0.5);
    const far = put(b, "padati", 9.5 + SYNERGY_SETU_VARUNA_HEAL_RADIUS + 0.1, 1.5);
    const fallen = put(b, "padati", 9, 1);
    hurt.hp = 50;
    scratched.hp = scratched.maxHp - 10;
    far.hp = 50;
    fallen.hp = 0;
    b.consumeEvents();
    expect(b.cast("varuna", 9, 1)).toBe(true);

    for (const [x, y] of DECK) {
      expect(b.bridgeBurn[at(x, y)]).toBe(0);
      expect(b.bridgeSaved[at(x, y)]).toBe(1);
      expect(b.terrain[at(x, y)]).toBe(TERRAIN_BRIDGE);
    }
    expect(b.bridgeSaved.reduce((s, v) => s + v, 0)).toBe(4);
    expect(hurt.hp).toBe(50 + SYNERGY_SETU_VARUNA_HEAL);
    expect(scratched.hp).toBe(scratched.maxHp);
    expect(full.hp).toBe(full.maxHp);
    expect(far.hp).toBe(50);
    expect(fallen.hp).toBe(0);
    const ev = synergies(b.consumeEvents());
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ synergy: "setu_varuna", x: 9, y: 1, value: 4 });
    expect(b.stats.synergies.setu_varuna).toBe(1);
  });

  it("keeps saved causeways fireproof after the rain has passed", () => {
    const b = deck();
    b.terrain[at(12, 1)] = TERRAIN_BRIDGE; // untouched by the rain, so it can still burn
    b.quenchBridgesInRadius(9, 1, 1.2);
    b.cast("varuna", 9, 1);
    seconds(b, SPELLS.varuna.duration + 0.2);
    expect(b.zones).toHaveLength(0);
    b.igniteBridgesInRadius(10, 1, 4);
    for (const [x, y] of DECK) expect(b.bridgeBurn[at(x, y)]).toBe(0);
    expect(b.bridgeBurn[at(12, 1)]).toBe(BRIDGE_BURN_DUR);
    seconds(b, BRIDGE_BURN_DUR + 0.2);
    for (const [x, y] of DECK) expect(b.terrain[at(x, y)]).toBe(TERRAIN_BRIDGE);
    expect(b.terrain[at(12, 1)]).not.toBe(TERRAIN_BRIDGE);
  });

  it("does nothing for a causeway that is not burning", () => {
    const b = deck(false);
    const t = put(b, "padati", 9, 1);
    t.hp = 50;
    b.cast("varuna", 9, 1);
    expect(t.hp).toBe(50);
    expect(synergies(b.consumeEvents())).toHaveLength(0);
    expect(synergies(steps(b, 5))).toHaveLength(0);
    expect(b.bridgeSaved.every((v) => v === 0)).toBe(true);
    b.zones.length = 0;
    b.igniteBridgesInRadius(9, 1, 1.2);
    expect(b.bridgeBurn[at(8, 1)]).toBe(BRIDGE_BURN_DUR);
  });

  it("is cleared where Parvatastra turns the causeway to stone", () => {
    const b = deck();
    b.cast("varuna", 9, 1);
    b.spells.parvata = 1;
    b.cast("parvata", 9, 1);
    for (const [x, y] of DECK) {
      expect(b.terrain[at(x, y)]).toBe(TERRAIN_FLAT);
      expect(b.bridgeSaved[at(x, y)]).toBe(0);
    }
  });

  it("still saves and heals while the callout is on cooldown", () => {
    const b = deck();
    b.terrain[at(12, 1)] = TERRAIN_BRIDGE;
    const t = put(b, "padati", 11, 1.5); // within reach of both (9,1) and (12,1)
    t.hp = 10;
    b.quenchBridgesInRadius(9, 1, 1.2);
    b.igniteBridgesInRadius(12.5, 1.5, 0.4);
    b.quenchBridgesInRadius(12.5, 1.5, 0.4);
    expect(b.bridgeSaved[at(12, 1)]).toBe(1);
    expect(t.hp).toBe(10 + 2 * SYNERGY_SETU_VARUNA_HEAL);
    expect(synergies(b.consumeEvents())).toHaveLength(1);
    expect(b.stats.synergies.setu_varuna).toBe(1);
  });

  it("quenches a burning bridge inside an active rain zone on tick 0, while leaving bridges just outside burning", () => {
    const { b } = field();
    b.terrain[at(8, 1)] = TERRAIN_BRIDGE;
    b.terrain[at(12, 1)] = TERRAIN_BRIDGE;
    b.zones.push({ id: 90_020, spell: "varuna", x: 9, y: 1, t: 0, dur: 4.5, radius: 2 });
    // Rain shields (8,1) from ignition while (12,1) just outside ignites without triggering Setu-Varuna.
    b.igniteBridgesInRadius(8.5, 1.5, 0.5);
    b.igniteBridgesInRadius(12.5, 1.5, 0.5);
    expect(b.bridgeBurn[at(8, 1)]).toBe(0);
    expect(b.bridgeBurn[at(12, 1)]).toBe(BRIDGE_BURN_DUR);
    expect(synergies(steps(b, 1), "setu_varuna")).toHaveLength(0);
    expect(b.bridgeSaved[at(8, 1)]).toBe(0);

    // A bridge already alight inside the rain zone on frame 0 is quenched & saved on the next step.
    const hurt = put(b, "padati", 8.5, 1.5, true);
    hurt.hp = 40;
    b.bridgeBurn[at(8, 1)] = BRIDGE_BURN_DUR;
    const ev = synergies(steps(b, 1), "setu_varuna");
    expect(ev).toHaveLength(1);
    expect(b.bridgeBurn[at(8, 1)]).toBe(0);
    expect(b.bridgeSaved[at(8, 1)]).toBe(1);
    expect(b.bridgeSaved[at(12, 1)]).toBe(0);
    expect(b.bridgeBurn[at(12, 1)]).toBeGreaterThan(0);
    expect(hurt.hp).toBeGreaterThanOrEqual(40 + SYNERGY_SETU_VARUNA_HEAL);
  });
});

describe("Breach-Charge", () => {
  const wallScene = () => field(["wall", 8, 4]);

  it("marks a fresh breach where a Vanara's blast breaks a wall", () => {
    const { b, built: [wall] } = wallScene();
    put(b, "vanara", 7.6, 4.5).cd = 0;
    const ev = steps(b, 1);
    expect(ev.some((e) => e.type === "burst")).toBe(true);
    expect(wall.destroyed).toBe(true);
    expect(b.troops).toHaveLength(0);
    expect(b.freshBreach[at(8, 4)]).toBe(SYNERGY_BREACH_WINDOW);
    expect(b.freshBreach.filter((v) => v > 0)).toHaveLength(1);
    seconds(b, 2);
    expect(b.freshBreach[at(8, 4)]).toBeCloseTo(3, 3);
    seconds(b, 3.1);
    expect(b.freshBreach[at(8, 4)]).toBe(0);
  });

  it("marks one where a Vanara's plain melee blow breaks a wall", () => {
    const { b, built: [wall] } = wallScene();
    const t = put(b, "vanara", 7.6, 4.5);
    t.def = { ...t.def, burst: undefined };
    t.cd = 0;
    steps(b, 1);
    expect(wall.destroyed).toBe(true);
    expect(b.troops).toContain(t);
    expect(b.freshBreach[at(8, 4)]).toBe(SYNERGY_BREACH_WINDOW);
  });

  it("does not mark walls broken by other troops, by astras, or by a fire mortar the Vanara set off", () => {
    const melee = wallScene();
    melee.built[0].hp = 1;
    const t = put(melee.b, "padati", 7.6, 4.5);
    t.target = melee.built[0];
    t.cd = 0;
    steps(melee.b, 1);
    expect(melee.built[0].destroyed).toBe(true);
    expect(melee.b.freshBreach.every((v) => v === 0)).toBe(true);

    for (const spell of ["parvata", "indra"] as const) {
      const { b, built: [wall] } = wallScene();
      b.spells[spell] = 1;
      b.cast(spell, 8.5, 4.5);
      expect(wall.destroyed, spell).toBe(true);
      expect(b.rubble.has(at(8, 4)), spell).toBe(true);
      expect(b.freshBreach.every((v) => v === 0), spell).toBe(true);
    }

    const { b, built: [near, kund, chained] } = field(["wall", 8, 4], ["agni_kund", 8, 6], ["wall", 12, 7]);
    kund.hp = 1;
    put(b, "vanara", 8.5, 5.5).cd = 0;
    steps(b, 1);
    expect([near.destroyed, kund.destroyed, chained.destroyed]).toEqual([true, true, true]);
    expect(b.freshBreach[at(8, 4)]).toBe(SYNERGY_BREACH_WINDOW);
    expect(b.freshBreach[at(12, 7)]).toBe(0);
  });

  /** One step's travel for a troop starting on tile (8, 4), prepared as given. */
  const stride = (id: TroopId, prepare: (b: RaidBattle) => void) => {
    const { b } = field();
    prepare(b);
    const t = put(b, id, 8.5, 4.5);
    b.consumeEvents();
    const ev = synergies(steps(b, 1));
    return { b, t, ev, moved: Math.hypot(t.x - 8.5, t.y - 4.5) };
  };
  const rubble = (b: RaidBattle) => void b.rubble.add(at(8, 4));
  const fresh = (b: RaidBattle) => {
    rubble(b);
    b.freshBreach[at(8, 4)] = SYNERGY_BREACH_WINDOW;
  };
  const RIDE = TROOPS.ashvarohi.speed * DT;

  it("sends riders crossing fresh rubble off at 1.3x speed, with no rubble drag", () => {
    const { b, t, ev, moved } = stride("ashvarohi", fresh);
    expect(t.breachSprintT).toBe(SYNERGY_BREACH_SPRINT_DUR);
    expect(moved).toBeCloseTo(RIDE * SYNERGY_BREACH_SPRINT_MUL);
    expect(ev).toHaveLength(1);
    expect(ev[0]).toMatchObject({ synergy: "breach_charge", x: 8.5, y: 4.5 });
    expect(b.stats.synergies.breach_charge).toBe(1);
    expect(stride("ashvarohi", () => {}).moved).toBeCloseTo(RIDE);
    expect(stride("ashvarohi", rubble).moved).toBeCloseTo(RIDE * 0.72);
  });

  it("speeds the straight run at a wall too", () => {
    const { b, built: [wall] } = field(["wall", 14, 4]);
    const t = put(b, "ashvarohi", 8.5, 4.5);
    t.target = t.wall = wall;
    t.breachSprintT = 2;
    steps(b, 1);
    expect(t.x - 8.5).toBeCloseTo(RIDE * SYNERGY_BREACH_SPRINT_MUL);
  });

  it("lasts 4 s after the rider leaves the breach", () => {
    const { b, t } = stride("ashvarohi", fresh);
    b.freshBreach.fill(0);
    seconds(b, SYNERGY_BREACH_SPRINT_DUR - 0.1);
    expect(t.breachSprintT!).toBeGreaterThan(0);
    seconds(b, 0.2);
    expect(t.breachSprintT).toBe(0);
  });

  it("works end to end: a Vanara opens the wall and a rider charges through", () => {
    const { b } = field(["wall", 8, 4]);
    put(b, "vanara", 7.6, 4.5).cd = 0;
    steps(b, 1);
    const rider = put(b, "ashvarohi", 6.5, 4.5);
    rider.path = [{ x: 7.5, y: 4.5 }, { x: 8.5, y: 4.5 }, { x: 9.5, y: 4.5 }];
    rider.target = b.buildings[1];
    rider.repathIn = 9;
    expect(synergies(seconds(b, 1), "breach_charge")).toHaveLength(1);
    expect(rider.breachSprintT!).toBeGreaterThan(0);
  });

  it("gives nothing on rubble older than 5 s", () => {
    const { t, ev, moved } = stride("ashvarohi", (b) => {
      fresh(b);
      seconds(b, SYNERGY_BREACH_WINDOW + 0.1);
    });
    expect(t.breachSprintT ?? 0).toBe(0);
    expect(ev).toHaveLength(0);
    expect(moved).toBeCloseTo(RIDE * 0.72);
  });

  it("gives nothing to other troops", () => {
    const { t, ev, moved } = stride("padati", fresh);
    expect(t.breachSprintT ?? 0).toBe(0);
    expect(ev).toHaveLength(0);
    expect(moved).toBeCloseTo(TROOPS.padati.speed * DT * 0.72);
  });

  it("calls a squad out once, though every rider sprints", () => {
    const { b } = field();
    fresh(b);
    const squad = [0, 0.1, 0.2].map((d) => put(b, "ashvarohi", 8.4 + d, 4.5));
    expect(synergies(steps(b, 1))).toHaveLength(1);
    for (const t of squad) expect(t.breachSprintT).toBe(SYNERGY_BREACH_SPRINT_DUR);
    expect(b.stats.synergies.breach_charge).toBe(1);
  });

  it("refreshes an already-sprinting rider without re-emitting Breach-Charge even off cooldown", () => {
    const { b } = field();
    fresh(b);
    const rider = put(b, "ashvarohi", 8.5, 4.5);
    rider.breachSprintT = 2;
    b.synergyCooldown.breach_charge = 0;
    b.consumeEvents();
    const ev = synergies(steps(b, 1), "breach_charge");
    expect(rider.breachSprintT).toBe(SYNERGY_BREACH_SPRINT_DUR);
    expect(ev).toHaveLength(0);
    expect(b.stats.synergies.breach_charge).toBe(0);
  });

  it("clamps boundary coordinates safely and ignores fallen riders on a fresh breach", () => {
    const { b } = field();
    b.freshBreach[at(0, 0)] = SYNERGY_BREACH_WINDOW;
    b.freshBreach[at(GRID - 1, GRID - 1)] = SYNERGY_BREACH_WINDOW;
    const fallen = put(b, "ashvarohi", 0.5, 0.5);
    fallen.hp = 0;
    b.consumeEvents();
    expect(synergies(steps(b, 1), "breach_charge")).toHaveLength(0);
    expect(b.stats.synergies.breach_charge).toBe(0);

    const lo = put(b, "ashvarohi", -0.2, -0.2);
    b.consumeEvents();
    expect(synergies(steps(b, 1), "breach_charge")).toHaveLength(1);
    expect(lo.breachSprintT).toBe(SYNERGY_BREACH_SPRINT_DUR);

    b.synergyCooldown.breach_charge = 0;
    const hi = put(b, "ashvarohi", GRID + 0.2, GRID + 0.2);
    b.consumeEvents();
    expect(synergies(steps(b, 1), "breach_charge")).toHaveLength(1);
    expect(hi.breachSprintT).toBe(SYNERGY_BREACH_SPRINT_DUR);
  });
});

describe("Shunya-Peetha", () => {
  const capture = (tapas: number) => {
    const { b, built: [peetha] } = field(["trigger_peetha", 4, 4]);
    b.raidTapas = tapas;
    put(b, "padati", 5, 2.6, true); // inside the ring, too far to strike
    return { b, peetha, ev: seconds(b, TRIGGER_CAPTURE_SECONDS + 0.2) };
  };

  it("grants 30 Raid Tapas, once, on capture", () => {
    const { b, peetha, ev } = capture(0);
    expect(peetha.captured).toBe(true);
    expect(peetha.destroyed).toBe(false);
    expect(b.raidTapas).toBe(SYNERGY_SHUNYA_PEETHA_TAPAS);
    const syn = synergies(ev);
    expect(syn).toHaveLength(1);
    expect(syn[0]).toMatchObject({ synergy: "shunya_peetha", x: 5, y: 5, value: 30 });
    expect(b.stats.synergies.shunya_peetha).toBe(1);
    expect(ev.some((e) => e.type === "tapas_boon")).toBe(false);
    expect(synergies(seconds(b, 4))).toHaveLength(0);
    expect(b.raidTapas).toBe(30);
  });

  it("brings the Tapas boon on exact 100 and overflow, preserving event order", () => {
    for (const [start, rem] of [[70, 0], [80, 10], [85, 15]] as const) {
      const { b, ev } = capture(start);
      expect(ev.filter((e) => e.type === "tapas_boon")).toHaveLength(1);
      expect(b.raidTapas).toBe(rem);
      expect(b.stats.synergies.shunya_peetha).toBe(1);
      const iCap = ev.findIndex((e) => e.type === "trigger_captured");
      const iBoon = ev.findIndex((e) => e.type === "tapas_boon");
      const iSyn = ev.findIndex((e) => e.type === "synergy" && e.synergy === "shunya_peetha");
      expect(iCap).toBeGreaterThanOrEqual(0);
      expect(iBoon).toBeGreaterThan(iCap);
      expect(iSyn).toBeGreaterThan(iBoon);
    }
  });

  it("grants nothing when the shrine is razed instead", () => {
    const { b, built: [peetha] } = field(["trigger_peetha", 4, 4]);
    b.damageBuilding(peetha, 1e6);
    const ev = [...b.consumeEvents(), ...seconds(b, 1)];
    expect(peetha.captured).toBe(true);
    expect(ev.some((e) => e.type === "trigger_captured")).toBe(true);
    expect(synergies(ev)).toHaveLength(0);
    expect(b.raidTapas).toBe(8); // the ordinary share for a razed building
    expect(b.stats.synergies.shunya_peetha).toBe(0);
  });
});

describe("Callouts, determinism and reset", () => {
  it("holds back repeat callouts of one synergy for 2.5 s, independently of the others", () => {
    const { b } = field();
    expect(b.emitSynergy("mantra_agni", 1, 2, 3)).toBe(true);
    expect(b.emitSynergy("mantra_agni", 1, 2)).toBe(false);
    expect(b.emitSynergy("setu_varuna", 1, 2)).toBe(true);
    expect(b.stats.synergies).toEqual({ mantra_agni: 1, setu_varuna: 1, breach_charge: 0, shunya_peetha: 0 });
    expect(b.consumeEvents()).toEqual([
      { type: "synergy", synergy: "mantra_agni", x: 1, y: 2, value: 3 },
      { type: "synergy", synergy: "setu_varuna", x: 1, y: 2, value: undefined },
    ]);
    seconds(b, SYNERGY_CALLOUT_COOLDOWN - 0.1);
    expect(b.emitSynergy("mantra_agni", 1, 2)).toBe(false);
    seconds(b, 0.15);
    expect(b.synergyCooldown.mantra_agni).toBe(0);
    expect(b.emitSynergy("mantra_agni", 1, 2)).toBe(true);
  });

  it("two identical raids agree in every detail, whatever Math.random returns", () => {
    const run = (random: number) => {
      vi.spyOn(Math, "random").mockReturnValue(random);
      const { b, built } = field(["tapa_stambha", 13, 13], ["trigger_peetha", 4, 12], ["wall", 8, 4], ["kosha", 12, 3]);
      for (const x of [15, 16]) b.terrain[at(x, 1)] = TERRAIN_BRIDGE;
      b.igniteBridgesInRadius(16, 1.5, 1);
      put(b, "vanara", 7.6, 4.5);
      put(b, "padati", 5, 10.6);
      b.spells.varuna = b.spells.agneya = 1;
      const log: unknown[] = [];
      const seen = new Set<string>();
      for (let i = 0; i < 160; i++) {
        if (i === 10) b.cast("varuna", 16, 1.5);
        if (i === 15) {
          // The wall is down by now, so the straight way to the treasury runs through the breach.
          put(b, "ashvarohi", 6.5, 4.5);
          put(b, "ashvarohi", 5.5, 4.5);
        }
        if (i === 20) {
          built[0].hexT = MANTRIKA_HEX_SECONDS;
          b.cast("agneya", 14, 14);
        }
        for (const e of synergies(steps(b, 1))) {
          seen.add(e.synergy!);
          log.push([i, e]);
        }
        log.push(b.raidTapas, b.troops.map((t) => [t.id, t.x, t.y, t.hp, t.breachSprintT]), b.buildings.map((d) => d.hp));
      }
      return { log, seen, stats: b.stats, saved: Array.from(b.bridgeSaved) };
    };
    const first = run(0.1);
    expect([...first.seen].sort()).toEqual([...SYNERGY_ORDER].sort());
    expect(run(0.9)).toEqual(first);
  });

  it("starts every battle clean", () => {
    const { b } = field();
    b.bridgeSaved.fill(1);
    b.freshBreach.fill(5);
    for (const id of SYNERGY_ORDER) b.emitSynergy(id, 1, 1);
    const next = new RaidBattle(6);
    const zero = { mantra_agni: 0, setu_varuna: 0, breach_charge: 0, shunya_peetha: 0 };
    expect(next.bridgeSaved).toHaveLength(GRID * GRID);
    expect(next.freshBreach).toHaveLength(GRID * GRID);
    expect(next.bridgeSaved.every((v) => v === 0)).toBe(true);
    expect(next.freshBreach.every((v) => v === 0)).toBe(true);
    expect(next.synergyCooldown).toEqual(zero);
    expect(next.stats.synergies).toEqual(zero);
    expect(RaidBattle.emptyStats().synergies).toEqual(zero);
  });
});

describe("Synergy callout in the view", () => {
  it("floats the name over the field and shows a pill that fades within 2.2 s", () => {
    const { b } = field();
    const view = new RaidView();
    view.use3d = false;
    b.emitSynergy("setu_varuna", 9, 1, 4);
    view.update(DT, b, 1280, 720, () => {});
    expect(view.floaters).toMatchObject([{ text: "SETU-VARUNA", color: "#5cd6ff" }]);
    expect(view.particles.some((p) => p.kind === "spark" && p.color === "#5cd6ff")).toBe(true);
    expect(view.synergyBanner).toMatchObject({ id: "setu_varuna", max: 2.2 });
    for (let i = 0; i < 46; i++) view.update(DT, b, 1280, 720, () => {});
    expect(view.synergyBanner).toBeNull();
    b.synergyCooldown.setu_varuna = 0;
    b.emitSynergy("setu_varuna", 9, 1);
    view.update(DT, b, 1280, 720, () => {});
    expect(view.synergyBanner).not.toBeNull();
    view.reset();
    expect(view.synergyBanner).toBeNull();
  });
});
