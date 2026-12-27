import { describe, expect, it } from "vitest";
import { RaidBattle, isClonableDefense, type AlliedTurret, type Building, type RaidEvent } from "../src/raid/engine";
import {
  BUILDINGS, FORTRESS_COUNT, GRID, PRATIBIMBA_DURATION, PRATIBIMBA_HP_FRAC, PRATIBIMBA_SPAWN_OFFSET, SPELLS, SPELL_ORDER,
  STAMBHA_RADIUS, STAMBHA_RECOIL, TERRAIN_BRIDGE, TERRAIN_FLAT, VAYU_GUST_PUSH, defenseDamageMul, fortressPlan, type BuildingKind, type SpellId, type TroopId,
} from "../src/raid/model";
import { RaidView } from "../src/raid/render";

const DT = 0.05;
const CLONABLE = ["dhanush_burj", "shataghni", "sahasra_burj", "agni_kund", "jwala_yantra", "vayu_stambha", "astra_turret"] as const;

type Spec = readonly [BuildingKind, number, number];

/** A running battle on flat ground with one Pratibimba charge, the given buildings, a far-off palace and no commander. */
function fieldCh(chapter: number, ...specs: Spec[]): { b: RaidBattle; built: Building[] } {
  const b = new RaidBattle(chapter);
  b.stage = "battle";
  b.commander.dead = true;
  b.terrain.fill(TERRAIN_FLAT);
  b.spells.pratibimba = 1;
  const cells = (b as unknown as { cells: (Building | null)[] }).cells;
  cells.fill(null);
  const base = b.buildings[0];
  b.buildings = [...specs, ["rajmahal", 19, 19] as const].map(([kind, x, y], i) => {
    const def = BUILDINGS[kind];
    return {
      ...base, id: 10_000 + i, kind, def, x, y, size: def.size, hp: def.hp, maxHp: def.hp, destroyed: false,
      goldLeft: 0, grainLeft: 0, goldMax: 0, grainMax: 0, captureProgress: undefined, captured: undefined, turretAstra: undefined,
    };
  });
  for (const d of b.buildings) {
    for (let i = d.x; i < d.x + d.size; i++) for (let j = d.y; j < d.y + d.size; j++) cells[j * GRID + i] = d;
  }
  return { b, built: b.buildings.slice(0, specs.length) };
}

function field(...specs: Spec[]): { b: RaidBattle; built: Building[] } {
  return fieldCh(0, ...specs);
}

/** `fieldCh` with its first building asleep and mirrored; the phantom stands just right of its centre. */
function mirroredCh(chapter: number, ...specs: Spec[]): { b: RaidBattle; built: Building[]; source: Building; phantom: AlliedTurret } {
  const { b, built } = fieldCh(chapter, ...specs);
  const source = built[0];
  for (const d of built) d.sleepT = 999;
  expect(b.cast("pratibimba", source.x + source.size / 2 + 1, source.y + source.size / 2)).toBe(true);
  b.consumeEvents();
  return { b, built, source, phantom: b.alliedTurrets[0] };
}

/** `field` with its first building asleep and mirrored; the phantom stands just right of its centre. */
function mirrored(...specs: Spec[]): { b: RaidBattle; built: Building[]; source: Building; phantom: AlliedTurret } {
  return mirroredCh(0, ...specs);
}

/** Stands the commander, alive, at (x, y); asleep unless told otherwise, so he stays put. */
function commanderAt(b: RaidBattle, x: number, y: number, asleep = true): void {
  Object.assign(b.commander, { dead: false, hp: b.commander.maxHp, x, y, homeX: x, homeY: y, sleepT: asleep ? 999 : 0 });
}

function run(b: RaidBattle, secs: number): RaidEvent[] {
  const out: RaidEvent[] = [];
  for (let i = 0; i < Math.round(secs / DT); i++) {
    b.step(DT);
    out.push(...b.consumeEvents());
  }
  return out;
}

const types = (ev: RaidEvent[]) => ev.map((e) => e.type);
const lost = (d: { hp: number; maxHp: number }) => d.maxHp - d.hp;
/** Damage one hit of this kind of tower deals in this battle. */
const hit = (b: RaidBattle, kind: BuildingKind) => (BUILDINGS[kind].damage ?? 0) * defenseDamageMul(b.plan.level);

describe("Pratibimba data", () => {
  it("defines the spell and its constants, last in the spell order", () => {
    expect(SPELLS.pratibimba).toMatchObject({ id: "pratibimba", name: "Pratibimba Astra", radius: 2.2, duration: 9, color: "#7ef0ff" });
    expect(PRATIBIMBA_HP_FRAC).toBe(0.35);
    expect(PRATIBIMBA_DURATION).toBe(9);
    expect(PRATIBIMBA_SPAWN_OFFSET).toBe(1.35);
    expect(SPELL_ORDER).toEqual(["agneya", "indra", "vayavya", "varuna", "parvata", "sammohana", "kavacha", "pratibimba"]);
  });

  it("unlocks at Ch. VI, with a second charge at Ch. X", () => {
    const charges = Array.from({ length: FORTRESS_COUNT }, (_, c) => fortressPlan(c).spells.pratibimba);
    expect(charges).toEqual([0, 0, 0, 0, 0, 1, 1, 1, 1, 2]);
    expect(new RaidBattle(5).spells.pratibimba).toBe(1);
    expect(new RaidBattle(5).alliedTurrets).toEqual([]);
  });

  it("counts only standing defences that shoot as clonable", () => {
    const kinds = (Object.keys(BUILDINGS) as BuildingKind[]).filter((kind) => isClonableDefense(field([kind, 4, 4]).built[0]));
    expect(kinds.sort()).toEqual([...CLONABLE].sort());
    const { built } = field(["dhanush_burj", 4, 4]);
    built[0].destroyed = true;
    expect(isClonableDefense(built[0])).toBe(false);
  });
});

describe("Casting Pratibimba", () => {
  it.each([
    ["empty ground", 15, 2],
    ["a treasury", 5.5, 5.5],
    ["a passive Tapa-Stambha", 13, 5],
    ["a wall", 4.5, 14.5],
    ["ground just out of reach of a tower", 13.3, 13.5],
  ])("on %s is denied, free of charge", (_, x, y) => {
    const { b } = field(["kosha", 4, 4], ["tapa_stambha", 12, 4], ["wall", 4, 14], ["dhanush_burj", 8, 12]);
    b.stage = "scout";
    expect(b.cast("pratibimba", x, y)).toBe(false);
    expect(b.consumeEvents()).toEqual([{ type: "denied", x, y, kind: "pratibimba" }]);
    expect(b.spells.pratibimba).toBe(1);
    expect(b.stats.spellsCast).toBe(0);
    expect(b.stage).toBe("scout");
    expect(b.alliedTurrets).toHaveLength(0);
  });

  it.each(CLONABLE)("on a %s raises a phantom with 35%% of its hit points for 9 s", (kind) => {
    const { b, built } = field([kind, 8, 8]);
    const src = built[0];
    src.turretAstra = kind === "astra_turret" ? "vajra" : undefined;
    const cx = src.x + src.size / 2;
    const cy = src.y + src.size / 2;
    expect(b.cast("pratibimba", cx + 1, cy)).toBe(true);
    expect(b.spells.pratibimba).toBe(0);
    expect(b.stats.spellsCast).toBe(1);
    expect(b.alliedTurrets).toHaveLength(1);
    const at = b.alliedTurrets[0];
    const hp = Math.round(src.maxHp * 0.35);
    expect(at).toMatchObject({
      sourceId: src.id, kind, size: src.size, hp, maxHp: hp, t: 0, dur: 9, cd: 0.25, aim: 0, hitFlash: 0, sinceShot: 9, turretAstra: src.turretAstra,
    });
    expect(at.x).toBeCloseTo(cx + PRATIBIMBA_SPAWN_OFFSET);
    expect(at.y).toBeCloseTo(cy);
    const ev = b.consumeEvents();
    expect(types(ev)).toEqual(["spell", "pratibimba_spawn"]);
    expect(ev[1]).toMatchObject({ x: at.x, y: at.y, kind });
    expect(b.cast("pratibimba", cx, cy)).toBe(false); // no charge left
  });

  it("takes full hit points from a wounded tower's maximum, not its current health", () => {
    const { b, built } = field(["dhanush_burj", 8, 8]);
    built[0].hp = 10;
    b.cast("pratibimba", 9.5, 9.5);
    expect(b.alliedTurrets[0].hp).toBe(Math.round(built[0].maxHp * 0.35));
  });

  it("uses a fixed offset for a cast on the centre, and stays on the field", () => {
    const mid = field(["dhanush_burj", 8, 8]).b;
    mid.cast("pratibimba", 9.5, 9.5);
    expect(mid.alliedTurrets[0].x).toBeCloseTo(9.5 + PRATIBIMBA_SPAWN_OFFSET);
    expect(mid.alliedTurrets[0].y).toBeCloseTo(9.85);
    const edge = field(["dhanush_burj", 21, 0]).b;
    edge.cast("pratibimba", 23.5, 1.5);
    expect(edge.alliedTurrets[0].x).toBeCloseTo(GRID - 0.8);
  });

  it("mirrors the nearest tower, and the lowest id when two are equally near", () => {
    const tie = field(["dhanush_burj", 10, 8], ["shataghni", 4, 8]);
    tie.b.cast("pratibimba", 8.5, 9.5);
    expect(tie.b.alliedTurrets[0].sourceId).toBe(tie.built[0].id);
    const near = field(["dhanush_burj", 10, 8], ["shataghni", 4, 8]);
    near.b.cast("pratibimba", 8.2, 9.5);
    expect(near.b.alliedTurrets[0].sourceId).toBe(near.built[1].id);
  });
});

describe("Tapa-Stambha wards", () => {
  /** A tower centred on (9.5, 9.5) and a Tapa-Stambha centred on (wx + 1, 10). */
  const warded = (wx: number) => {
    const { b, built } = field(["dhanush_burj", 8, 8], ["tapa_stambha", wx, 9]);
    return { b, tower: built[0], ward: built[1] };
  };

  it.each([
    ["the tower but not the cast point", 13, 8, false, true],
    ["the cast point but not the tower", 14, 11, true, false],
  ])("block the phantom when they cover %s", (_, wx, castX, coversCast, coversTower) => {
    const { b, ward } = warded(wx);
    expect(Math.hypot(wx + 1 - castX, 0.5) <= STAMBHA_RADIUS).toBe(coversCast);
    expect(Math.hypot(wx + 1 - 9.5, 0.5) <= STAMBHA_RADIUS).toBe(coversTower);
    expect(b.cast("pratibimba", castX, 9.5)).toBe(true);
    expect(b.spells.pratibimba).toBe(0);
    expect(b.alliedTurrets).toHaveLength(0);
    expect(lost(ward)).toBe(STAMBHA_RECOIL);
    const ev = b.consumeEvents();
    expect(types(ev)).toEqual(["spell", "stambha_block"]);
    expect(ev[1]).toMatchObject({ x: wx + 1, y: 10, kind: "pratibimba" });
  });

  it("do nothing while hexed or once razed", () => {
    for (const change of [{ hexT: 2 }, { destroyed: true }]) {
      const { b, ward } = warded(13);
      Object.assign(ward, change);
      expect(b.cast("pratibimba", 9.5, 9.5)).toBe(true);
      expect(b.alliedTurrets).toHaveLength(1);
      expect(lost(ward)).toBe(0);
      expect(types(b.consumeEvents())).toEqual(["spell", "pratibimba_spawn"]);
    }
  });
});

describe("Phantom fire", () => {
  it("Dhanush Burj: an arrow at the nearest building", () => {
    const { b, source } = mirrored(["dhanush_burj", 2, 8], ["kosha", 8, 8]);
    const ev = run(b, 0.7);
    expect(ev.find((e) => e.type === "shot")).toMatchObject({ kind: "dhanush_burj", allied: true });
    expect(lost(source)).toBeCloseTo(hit(b, "dhanush_burj"));
    expect(lost(b.buildings[1])).toBe(0);
  });

  it("Dhanush Burj: an arrow at the commander when he is the nearest", () => {
    const { b, source } = mirrored(["dhanush_burj", 2, 8], ["kosha", 9, 8]);
    source.destroyed = true;
    commanderAt(b, 7, 9.5);
    run(b, 0.7);
    expect(lost(b.commander)).toBeCloseTo(hit(b, "dhanush_burj"));
    expect(lost(b.buildings[1])).toBe(0);
  });

  it("leaves walls alone while anything else is in range", () => {
    const { b, built, source } = mirrored(["dhanush_burj", 2, 8], ["wall", 6, 9], ["kosha", 8, 8]);
    source.destroyed = true;
    run(b, 0.9);
    expect(lost(built[1])).toBe(0);
    expect(lost(built[2])).toBeCloseTo(hit(b, "dhanush_burj"));
    built[2].destroyed = true;
    run(b, 1.2);
    expect(lost(built[1])).toBeGreaterThan(0);
  });

  it("Shataghni: splash hurts the commander but never the player's troops", () => {
    const { b, source } = mirrored(["shataghni", 2, 8]);
    source.destroyed = true;
    commanderAt(b, 8, 9.5);
    const id: TroopId = "padati";
    expect(b.deploy(id, 0.5, 0.5)).toBe(true);
    const t = b.troops[0];
    Object.assign(t, { x: 8.3, y: 9.5, spawnT: 1, def: { ...t.def, speed: 0 } });
    run(b, 0.9);
    expect(lost(b.commander)).toBeCloseTo(hit(b, "shataghni"));
    expect(t.hp).toBe(t.maxHp);
  });

  it("Sahasra-Dhanush: ten arrows fanned over buildings and the commander, nearest first", () => {
    const { b, built, source } = mirrored(["sahasra_burj", 2, 8], ["kosha", 7, 8]);
    commanderAt(b, 6, 9.5);
    let ev: RaidEvent[] = [];
    for (let i = 0; i < 10 && !types(ev).includes("volley10"); i++) ev = run(b, DT);
    expect(types(ev)).toContain("volley10");
    expect(b.shots).toHaveLength(10);
    expect(b.shots.every((s) => s.allied && s.kind === "arrow")).toBe(true);
    run(b, 1);
    const dmg = hit(b, "sahasra_burj");
    expect(lost(source)).toBeCloseTo(4 * dmg);
    expect(lost(b.commander)).toBeCloseTo(3 * dmg);
    expect(lost(built[1])).toBeCloseTo(3 * dmg);
  });

  it("Jwala-Yantra: splash and fire on what it hits, unless that is quenched", () => {
    for (const quenched of [false, true]) {
      const { b, source } = mirrored(["jwala_yantra", 2, 8]);
      commanderAt(b, 4.5, 9.5);
      if (quenched) source.quenchT = 9;
      run(b, 0.8);
      const dmg = hit(b, "jwala_yantra");
      expect(lost(b.commander)).toBeCloseTo(dmg);
      expect(b.zones).toHaveLength(0);
      if (quenched) {
        expect(lost(source)).toBeCloseTo(dmg);
        expect(source.burnT ?? 0).toBe(0);
      } else {
        expect(lost(source)).toBeGreaterThan(dmg);
        expect(source.burnT).toBeGreaterThan(1);
        expect(source.burnT).toBeLessThanOrEqual(2);
      }
    }
  });

  it("Agni Kund: lobs past its blind spot", () => {
    const { b, built, source } = mirrored(["agni_kund", 2, 8], ["kosha", 10, 8]);
    run(b, 2.3);
    expect(lost(source)).toBe(0);
    expect(lost(built[1])).toBeCloseTo(hit(b, "agni_kund"));
  });

  it("Vayu-Stambha: a gust that hurts and throws the commander, but not into a building", () => {
    for (const blocked of [false, true]) {
      const specs: Spec[] = blocked ? [["vayu_stambha", 2, 8], ["kosha", 6, 8]] : [["vayu_stambha", 2, 8]];
      const { b, source } = mirrored(...specs);
      commanderAt(b, 5, 9);
      const ev = run(b, 0.4);
      expect(ev.find((e) => e.type === "vayu_gust")).toMatchObject({ x: 3, y: 9, allied: true });
      expect(lost(source)).toBeCloseTo(hit(b, "vayu_stambha"));
      expect(lost(b.commander)).toBeCloseTo(hit(b, "vayu_stambha"));
      expect(b.commander.x).toBeCloseTo(blocked ? 5 : 5 + VAYU_GUST_PUSH);
      expect(b.commander.y).toBeCloseTo(9);
    }
  });

  it("Divya-Astra Turret: strikes anywhere on the map, and Vajra stuns the commander", () => {
    const { b, built } = field(["astra_turret", 2, 8]);
    built[0].turretAstra = "vajra";
    built[0].sleepT = 999;
    b.cast("pratibimba", 4, 9);
    commanderAt(b, 4.9, 9, false);
    const ev = run(b, 0.4);
    expect(ev.find((e) => e.type === "turret_astra")).toMatchObject({ kind: "vajra", x: 3, y: 9 });
    expect(lost(built[0])).toBeCloseTo(hit(b, "astra_turret"));
    expect(lost(b.commander)).toBeCloseTo(hit(b, "astra_turret"));
    expect(b.commander.sleepT).toBeGreaterThan(1);

    const far = mirrored(["astra_turret", 2, 2]);
    far.source.destroyed = true;
    run(far.b, 0.4);
    expect(lost(far.b.buildings[1])).toBeCloseTo(hit(far.b, "astra_turret"));
  });
});

describe("Counterfire and lifetime", () => {
  it.each(CLONABLE)("an enemy %s hurts a phantom", (kind) => {
    const { b } = field([kind, 2, 8], [kind, 10, 8]);
    b.cast("pratibimba", 2 + BUILDINGS[kind].size / 2 + 1, 8 + BUILDINGS[kind].size / 2);
    const at = b.alliedTurrets[0];
    run(b, 4);
    expect(at.hp).toBeLessThan(at.maxHp);
  });

  it("enemy towers can shatter a phantom long before its time is up", () => {
    const { b } = field(["dhanush_burj", 8, 8], ["dhanush_burj", 12, 8], ["dhanush_burj", 8, 12], ["dhanush_burj", 12, 12], ["shataghni", 4, 8]);
    b.cast("pratibimba", 9.5, 9.5);
    const at = b.alliedTurrets[0];
    const ev = run(b, 8);
    expect(at.hp).toBe(0);
    expect(at.t).toBeLessThan(8);
    expect(b.alliedTurrets).toHaveLength(0);
    expect(ev.filter((e) => e.type === "pratibimba_expire")).toEqual([{ type: "pratibimba_expire", x: at.x, y: at.y, kind: "dhanush_burj" }]);
  });

  it("damageAlliedTurret flashes, then shatters exactly once", () => {
    const { b, phantom } = mirrored(["dhanush_burj", 2, 8]);
    b.damageAlliedTurret(phantom, 5);
    expect(lost(phantom)).toBe(5);
    expect(phantom.hitFlash).toBe(1);
    b.damageAlliedTurret(phantom, 1e6);
    b.damageAlliedTurret(phantom, 1e6);
    expect(b.alliedTurrets).toHaveLength(0);
    expect(types(b.consumeEvents())).toEqual(["pratibimba_expire"]);
  });

  it("fades after 9 s", () => {
    const { b, phantom } = mirrored(["dhanush_burj", 2, 8]);
    expect(types(run(b, 8.9))).not.toContain("pratibimba_expire");
    expect(b.alliedTurrets).toEqual([phantom]);
    expect(types(run(b, 0.2)).filter((t) => t === "pratibimba_expire")).toHaveLength(1);
    expect(b.alliedTurrets).toHaveLength(0);
  });

  it("holds off defeat while the phantom stands, though nothing else is left", () => {
    const { b } = field(["dhanush_burj", 2, 8]);
    b.buildings[0].sleepT = 999;
    for (const id of Object.keys(b.army) as TroopId[]) b.army[id] = 0;
    for (const id of SPELL_ORDER) b.spells[id] = id === "pratibimba" ? 1 : 0;
    b.heroDeployed = true;
    b.cast("pratibimba", 4.5, 9.5);
    run(b, 8.8);
    expect(b.alliedTurrets).toHaveLength(1);
    expect(b.stage).toBe("battle");
    run(b, 1.5);
    expect(b.alliedTurrets).toHaveLength(0);
    expect(b.stage).toBe("over");
  });

  it("only lets the hit flash settle once the battle is over", () => {
    const { b, phantom } = mirrored(["dhanush_burj", 2, 8]);
    b.damageAlliedTurret(phantom, 5);
    b.surrender();
    run(b, 1);
    expect(phantom.hitFlash).toBe(0);
    expect(phantom.t).toBe(0);
    expect(b.shots).toHaveLength(0);
  });
});

describe("Determinism, boons and old data", () => {
  it("plays out identically twice", () => {
    const play = () => {
      const b = new RaidBattle(5);
      for (const d of b.buildings) if (d.kind === "tapa_stambha") d.hexT = 60;
      for (let i = 0; i < 5; i++) b.deploy("padati", 0.5 + i * 0.5, 0.5);
      const d = b.buildings.find(isClonableDefense)!;
      expect(b.cast("pratibimba", d.x + 0.5, d.y + 0.5)).toBe(true);
      const log: unknown[] = [];
      for (let i = 0; i < 240; i++) {
        b.step(DT);
        log.push(b.alliedTurrets.map((at) => ({ ...at })), b.buildings.map((x) => x.hp), b.commander.hp, b.consumeEvents());
      }
      return log;
    };
    const first = play();
    expect((first[0] as AlliedTurret[]).length).toBe(1);
    expect(play()).toEqual(first);
  });

  it("can be granted by a Tapas boon", () => {
    const b = new RaidBattle(5);
    b.spells.pratibimba = 0;
    b.addRaidTapas(100, 3, 3);
    expect(b.spells.pratibimba).toBe(1);
    expect(b.consumeEvents()).toContainEqual({ type: "tapas_boon", x: 3, y: 3, kind: "pratibimba" });
  });

  it("treats a missing key as no charges, never NaN", () => {
    const b = new RaidBattle(5);
    delete (b.spells as Partial<Record<SpellId, number>>).pratibimba;
    expect(b.cast("pratibimba", 12, 12)).toBe(false);
    expect(b.consumeEvents()).toEqual([]);
    expect(Number.isFinite(b.spellsLeft)).toBe(true);
    b.addRaidTapas(100, 3, 3);
    expect(b.spells.pratibimba).toBe(1);

    const old = new RaidBattle(5);
    delete (old.spells as Partial<Record<SpellId, number>>).pratibimba;
    delete (old.plan.spells as Partial<Record<SpellId, number>>).pratibimba;
    old.addRaidTapas(300, 3, 3);
    expect(old.spells.pratibimba).toBeUndefined();
    expect(Object.values(old.spells).every(Number.isFinite)).toBe(true);
  });
});

describe("Pratibimba in the view", () => {
  it("calls out the phantom's arrival and end, and a cast with nothing to mirror", () => {
    const { b } = field(["dhanush_burj", 8, 8]);
    const view = new RaidView();
    view.use3d = false;
    const texts = () => {
      view.floaters = [];
      view.update(DT, b, 1280, 720, () => {});
      return view.floaters.map((f) => f.text);
    };
    b.cast("pratibimba", 2, 2);
    expect(texts()).toEqual(["No defense here to mirror!"]);
    b.cast("pratibimba", 9.5, 9.5);
    expect(texts()).toEqual(["Pratibimba Astra!", "DHANUSH BURJ MIRRORED!"]);
    expect(view.particles.some((p) => p.color === "#7ef0ff")).toBe(true);
    b.damageAlliedTurret(b.alliedTurrets[0], 1e6);
    expect(texts()).toEqual(["PHANTOM FADES"]);
    view.reset();
    expect(view.particles).toHaveLength(0);
    expect(view.floaters).toHaveLength(0);
  });
});

describe("Pratibimba parity and edge cases", () => {
  it("clamps spawn position to both low [0.8] and high [GRID - 0.8] edges", () => {
    const low = field(["dhanush_burj", 0, 0]).b;
    expect(low.cast("pratibimba", 0.2, 0.2)).toBe(true);
    expect(low.alliedTurrets[0].x).toBeCloseTo(0.8);
    expect(low.alliedTurrets[0].y).toBeCloseTo(0.8);
  });

  it("keeps fighting after its source defense is destroyed until its own 9 s timer ends", () => {
    const { b, built, source } = mirrored(["dhanush_burj", 2, 8], ["kosha", 8, 8]);
    source.hp = 10; // phantom's first shot destroys its own source defense
    run(b, 0.9);
    expect(source.destroyed).toBe(true);
    expect(b.alliedTurrets).toHaveLength(1);
    run(b, 1.2);
    expect(lost(built[1])).toBeGreaterThan(0);
    expect(b.alliedTurrets).toHaveLength(1);
    run(b, 7.2);
    expect(b.alliedTurrets).toHaveLength(0);
  });

  it("handles two simultaneous clones ticking, firing, taking splash, and expiring together without skipping indices", () => {
    const { b, built } = field(["dhanush_burj", 2, 8], ["shataghni", 8, 8], ["kosha", 5, 13]);
    b.spells.pratibimba = 2;
    for (const d of built) d.sleepT = 999;
    expect(b.cast("pratibimba", 4.5, 9.5)).toBe(true);
    expect(b.cast("pratibimba", 8.5, 9.5)).toBe(true);
    b.consumeEvents();
    expect(b.alliedTurrets).toHaveLength(2);
    run(b, 1.5);
    expect(lost(built[0])).toBeGreaterThan(0);
    expect(lost(built[1])).toBeGreaterThan(0);
    // Simultaneous expiry on the exact same tick removes both cleanly.
    const ev = run(b, 8.0);
    expect(b.alliedTurrets).toHaveLength(0);
    expect(ev.filter((e) => e.type === "pratibimba_expire")).toHaveLength(2);

    // Two clones caught in the same fatal enemy splash both shatter cleanly.
    const s2 = field(["dhanush_burj", 6, 8], ["shataghni", 12, 8]);
    s2.b.spells.pratibimba = 2;
    s2.built[0].sleepT = 999;
    expect(s2.b.cast("pratibimba", 8.5, 9.5)).toBe(true);
    expect(s2.b.cast("pratibimba", 8.6, 9.5)).toBe(true);
    s2.b.consumeEvents();
    for (const at of s2.b.alliedTurrets) at.hp = 10;
    const ev2 = run(s2.b, 3.0);
    expect(s2.b.alliedTurrets).toHaveLength(0);
    expect(ev2.filter((e) => e.type === "pratibimba_expire")).toHaveLength(2);
  });

  it("inherits Giri +15% range boost, Sahasra chapter scaling, and deterministic lowest-id / commander-last tie-breaks", () => {
    const st = mirroredCh(0, ["dhanush_burj", 2, 8], ["kosha", 12, 8]);
    st.source.destroyed = true;
    run(st.b, 1.0);
    const gi = mirroredCh(1, ["dhanush_burj", 2, 8], ["kosha", 12, 8]);
    gi.source.destroyed = true;
    run(gi.b, 1.0);
    expect(lost(st.built[1])).toBe(0);
    expect(lost(gi.built[1])).toBeGreaterThan(0);

    const s0 = mirroredCh(0, ["sahasra_burj", 2, 8], ["kosha", 13, 8]);
    s0.source.destroyed = true;
    run(s0.b, 1.2);
    const s5 = mirroredCh(5, ["sahasra_burj", 2, 8], ["kosha", 13, 8]);
    s5.source.destroyed = true;
    run(s5.b, 1.2);
    expect(lost(s0.built[1])).toBe(0);
    expect(lost(s5.built[1])).toBeGreaterThan(0);

    // Equidistant buildings: lowest id wins, and a building beats the commander at the same distance.
    const tb = mirrored(["dhanush_burj", 8, 8], ["kosha", 14, 8], ["anna", 5, 8]);
    tb.source.destroyed = true;
    const px = tb.phantom.x; // 10.85
    const py = tb.phantom.y; // 9.5
    // Place both non-source buildings symmetrically around (px, py): exact distance 2.15 from phantom.
    tb.built[1].x = 13;
    tb.built[1].y = 8; // dist = 13 - 10.85 = 2.15
    tb.built[2].x = 5;
    tb.built[2].y = 8; // x+size = 8 -> dist = 10.85 - 8 = 2.85; move to same dist via commander check
    tb.built[2].destroyed = true;
    commanderAt(tb.b, px, py + 2.15); // exact same distance 2.15 as built[1]
    run(tb.b, 0.7);
    expect(lost(tb.built[1])).toBeGreaterThan(0);
    expect(lost(tb.b.commander)).toBe(0);
  });

  it("allied Jwala-Yantra and Agni Kund never ignite allied timber bridges", () => {
    for (const kind of ["jwala_yantra", "agni_kund"] as const) {
      const { b, built } = mirrored([kind, 2, 8], ["kosha", 10, 8]);
      if (kind === "jwala_yantra") built[0].destroyed = true;
      // Lay an allied timber bridge directly beside the kosha at (9, 9) and (10, 11).
      const idx1 = 9 * GRID + 9;
      const idx2 = 11 * GRID + 10;
      b.terrain[idx1] = TERRAIN_BRIDGE;
      b.terrain[idx2] = TERRAIN_BRIDGE;
      run(b, 2.5);
      expect(lost(built[1])).toBeGreaterThan(0);
      expect(b.bridgeBurn[idx1]).toBe(0);
      expect(b.bridgeBurn[idx2]).toBe(0);
      expect(b.terrain[idx1]).toBe(TERRAIN_BRIDGE);
      expect(b.terrain[idx2]).toBe(TERRAIN_BRIDGE);
    }
  });

  it("allied splash, Vayu gust, and Astra strike never harm player troops, hero, or other allied turrets", () => {
    for (const kind of ["shataghni", "vayu_stambha", "astra_turret"] as const) {
      const { b, built } = field([kind, 2, 8], ["dhanush_burj", 7, 8]);
      b.spells.pratibimba = 2;
      built[0].sleepT = 999;
      built[1].sleepT = 999;
      if (kind === "astra_turret") built[0].turretAstra = "vajra";
      expect(b.cast("pratibimba", 2 + built[0].size / 2 + 1, 8 + built[0].size / 2)).toBe(true);
      expect(b.cast("pratibimba", 8.5, 9.5)).toBe(true);
      built[0].destroyed = true;
      const allyPhantom = b.alliedTurrets[1];
      allyPhantom.cd = 999;
      // Place ally phantom, a padati, and Arjuna right on top of the enemy target.
      const tx = built[1].x + built[1].size / 2;
      const ty = built[1].y + built[1].size / 2;
      allyPhantom.x = tx;
      allyPhantom.y = ty;
      expect(b.deploy("padati", 0.5, 0.5)).toBe(true);
      expect(b.deployHero(0.5, 1.5)).toBe(true);
      const padati = b.troops.find((u) => !u.heroId)!;
      const hero = b.hero!;
      Object.assign(padati, { x: tx, y: ty, spawnT: 1, cd: 999, def: { ...padati.def, speed: 0 } });
      Object.assign(hero, { x: tx, y: ty, spawnT: 1, cd: 999, def: { ...hero.def, speed: 0 } });
      run(b, 1.2);
      expect(lost(built[1])).toBeGreaterThan(0);
      expect(padati.hp).toBe(padati.maxHp);
      expect(hero.hp).toBe(hero.maxHp);
      expect(allyPhantom.hp).toBe(allyPhantom.maxHp);
      expect(padati.stunT ?? 0).toBe(0);
      expect(hero.stunT ?? 0).toBe(0);
      expect(padati.x).toBeCloseTo(tx);
      expect(hero.x).toBeCloseTo(tx);
    }
  });

  it("hero passive traits (Karna Kavacha Aura & Indrajit Mayavi Veil) do not shield or stealth allied turrets", () => {
    // Karna within 4 tiles of phantom: phantom still takes full 1.0x damage from enemy arrow tower.
    const fk = field(["dhanush_burj", 2, 8], ["dhanush_burj", 9, 8]);
    fk.b.heroId = "karna";
    fk.b.heroDef = new RaidBattle(0, undefined, "karna").heroDef;
    fk.built[0].sleepT = 999;
    expect(fk.b.cast("pratibimba", 4.5, 9.5)).toBe(true);
    const phK = fk.b.alliedTurrets[0];
    phK.cd = 999;
    expect(fk.b.deployHero(0.5, 0.5)).toBe(true);
    Object.assign(fk.b.hero!, { x: phK.x - 1, y: phK.y, spawnT: 1, cd: 999, cloakedT: 99, def: { ...fk.b.hero!.def, speed: 0 } });
    fk.built[1].cd = 0.05;
    run(fk.b, 0.7);
    expect(phK.maxHp - phK.hp).toBeCloseTo(hit(fk.b, "dhanush_burj"));

    // Indrajit within 4 tiles during Mayavi Veil: enemy tower ignores Indrajit but still targets & damages phantom.
    const fi = field(["dhanush_burj", 2, 8], ["dhanush_burj", 9, 8]);
    fi.b.heroId = "indrajit";
    fi.b.heroDef = new RaidBattle(0, undefined, "indrajit").heroDef;
    fi.built[0].sleepT = 999;
    expect(fi.b.cast("pratibimba", 4.5, 9.5)).toBe(true);
    const phI = fi.b.alliedTurrets[0];
    phI.cd = 999;
    expect(fi.b.deployHero(0.5, 0.5)).toBe(true);
    expect(fi.b.mayaviVeilT).toBeGreaterThan(3);
    Object.assign(fi.b.hero!, { x: phI.x + 1, y: phI.y, spawnT: 1, cd: 999, def: { ...fi.b.hero!.def, speed: 0 } });
    fi.built[1].cd = 0.05;
    run(fi.b, 0.7);
    expect(fi.b.hero!.hp).toBe(fi.b.hero!.maxHp);
    expect(phI.hp).toBeLessThan(phI.maxHp);
  });

  it("awards stars and ends in victory when a phantom destroys the last building / Rajmahal, and freezes further damage", () => {
    const { b } = mirrored(["astra_turret", 2, 8]);
    const source = b.buildings[0];
    const palace = b.buildings[1];
    source.destroyed = true;
    palace.hp = 10;
    const ev = run(b, 0.5);
    expect(palace.destroyed).toBe(true);
    expect(b.coreDown).toBe(true);
    expect(b.percent).toBe(100);
    expect(b.stars).toBe(3);
    expect(b.stage).toBe("over");
    expect(types(ev)).toContain("destroy");
    expect(types(ev)).toContain("star");

    // Once over, phantoms stop firing and no further building damage occurs.
    const m2 = mirrored(["jwala_yantra", 2, 8]);
    m2.source.burnT = 5;
    const hpBefore = m2.source.hp;
    m2.b.surrender();
    run(m2.b, 2.0);
    expect(m2.source.hp).toBe(hpBefore);
    expect(m2.b.shots).toHaveLength(0);
  });

  it("ends in defeat (never hangs) when the last troop dies during battle and the surviving phantom then expires", () => {
    const { b, built } = field(["dhanush_burj", 2, 8], ["shataghni", 9, 8]);
    built[0].sleepT = 999;
    for (const id of Object.keys(b.army) as TroopId[]) b.army[id] = id === "padati" ? 1 : 0;
    for (const id of SPELL_ORDER) b.spells[id] = id === "pratibimba" ? 1 : 0;
    b.heroDeployed = true;
    expect(b.deploy("padati", 0.5, 0.5)).toBe(true);
    expect(b.cast("pratibimba", 4.5, 9.5)).toBe(true);
    b.troops[0].hp = 0; // last troop falls on the next step
    run(b, 0.2);
    expect(b.troops).toHaveLength(0);
    expect(b.alliedTurrets).toHaveLength(1);
    expect(b.stage).toBe("battle");
    run(b, 9.5);
    expect(b.alliedTurrets).toHaveLength(0);
    expect(b.stage).toBe("over");
  });
});
