import { afterEach, describe, expect, it, vi } from "vitest";
import type { WarriorId } from "../src/engine/types";
import { RaidBattle, distToBuilding, type Building, type Shot, type Troop } from "../src/raid/engine";
import {
  FOCUS_FIRE_RADIUS, GRID, JWALA_FIRE_DPS, RAID_HEROES, TERRAIN_FLAT, TERRAIN_MOAT, TERRAIN_SLOPE,
  TRAIT_ARJUNA_RANGE_MUL, TRAIT_ASHWATTHAMA_HEAL_PS, TRAIT_BHAGADATTA_WALL_MUL, TRAIT_BHISHMA_ASPD_MUL, TRAIT_BHISHMA_VOW_DUR,
  TRAIT_INDRAJIT_VEIL_DUR, TRAIT_KARNA_TOWER_DMG_MUL, TRAIT_KUMBHAKARNA_KB_MUL, TRAIT_RAVANA_DEFENSE_TAPAS, TROOPS, VAYU_GUST_PUSH,
  defenseDamageMul, type BuildingKind, type TroopId,
} from "../src/raid/model";

const HEROES = Object.keys(RAID_HEROES) as WarriorId[];
const DT = 0.05;

/** A running battle with no commander and no defences but `keep`, so only what a test sets up happens. */
function arena(heroId: WarriorId, chapter = 0, keep?: BuildingKind): RaidBattle {
  const b = new RaidBattle(chapter, undefined, heroId);
  b.stage = "battle";
  b.commander.dead = true;
  let kept = false;
  for (const d of b.buildings) {
    if (d.def.role !== "defense") continue;
    if (d.kind === keep && !kept) kept = true;
    else d.destroyed = true;
  }
  return b;
}

function building(b: RaidBattle, kind: BuildingKind): Building {
  const found = b.buildings.find((x) => x.kind === kind && !x.destroyed);
  expect(found, `a standing ${kind}`).toBeDefined();
  return found!;
}

/** Fixes a unit at (x, y), landed and unable to walk. The row y = 1 is open ground in every durg. */
function pin(t: Troop, x: number, y: number): Troop {
  t.x = x;
  t.y = y;
  t.spawnT = 1;
  t.def = { ...t.def, speed: 0 };
  return t;
}

function troop(b: RaidBattle, id: TroopId, x: number, y: number): Troop {
  b.army[id] = Math.max(1, b.army[id]);
  expect(b.deploy(id, 0.5, 0.5)).toBe(true);
  return pin(b.troops[b.troops.length - 1], x, y);
}

function hero(b: RaidBattle, x: number, y: number): Troop {
  expect(b.deployHero(0.5, 0.5)).toBe(true);
  return pin(b.hero!, x, y);
}

function steps(b: RaidBattle, n: number): void {
  for (let i = 0; i < n; i++) b.step(DT);
}

/** Hit points a troop loses to one shot that lands this step. */
function hit(b: RaidBattle, t: Troop, damage: number, extra: Partial<Shot> = {}): number {
  t.hp = t.maxHp = 10_000;
  b.shots.push({
    id: 90_000, kind: "arrow", x0: t.x, y0: t.y, x1: t.x, y1: t.y, t: 0.2, dur: 0.2, arc: 1, damage, splash: 0, troopId: t.id, ...extra,
  });
  b.step(DT);
  return 10_000 - t.hp;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Command Trait data", () => {
  it("names and describes a distinct trait for all 10 heroes", () => {
    expect(HEROES).toHaveLength(10);
    for (const id of HEROES) {
      expect(RAID_HEROES[id].traitName.trim().length, id).toBeGreaterThan(0);
      expect(RAID_HEROES[id].traitBlurb.trim().length, id).toBeGreaterThan(0);
    }
    expect(new Set(HEROES.map((id) => RAID_HEROES[id].traitName)).size).toBe(10);
  });

  it("starts every battle with the trait timers at zero", () => {
    for (const id of HEROES) {
      const b = new RaidBattle(0, undefined, id);
      expect(b.heroVowT).toBe(0);
      expect(b.mayaviVeilT).toBe(0);
    }
  });
});

describe("Arjuna: Gandiva Sight", () => {
  it("lengthens only Dhanurdhara and Mantrika range, before the hero even lands", () => {
    const b = arena("arjuna");
    for (const id of ["dhanurdhara", "mantrika"] as TroopId[]) {
      expect(b.troopRange(troop(b, id, 2, 1))).toBeCloseTo(TROOPS[id].range * TRAIT_ARJUNA_RANGE_MUL, 6);
    }
    for (const id of ["padati", "gaja", "garuda"] as TroopId[]) {
      expect(b.troopRange(troop(b, id, 2, 1))).toBe(TROOPS[id].range);
    }
    // Arjuna is drawn as an archer but is not one of the troops he inspires.
    expect(b.troopRange(hero(b, 10, 1))).toBe(RAID_HEROES.arjuna.range);
  });

  it("lets archers and Mantrikas shoot buildings and commanders from beyond their usual reach", () => {
    const shoots = (id: WarriorId, unit: TroopId, dist: number) => {
      const b = arena(id);
      const hall = building(b, "rajmahal");
      const t = troop(b, unit, hall.x - dist, hall.y + 2);
      t.target = hall;
      b.step(DT);
      return t.attacking;
    };
    expect(shoots("arjuna", "dhanurdhara", 4)).toBe(true);
    expect(shoots("karna", "dhanurdhara", 4)).toBe(false);
    // Mantrika base reach 4.1 + 0.3 = 4.4; with Gandiva Sight 4.92 + 0.3 = 5.22.
    expect(shoots("arjuna", "mantrika", 4.7)).toBe(true);
    expect(shoots("karna", "mantrika", 4.7)).toBe(false);

    // Commander targeting also uses the extended range.
    const hitsCommander = (id: WarriorId) => {
      const b = arena(id);
      b.commander.dead = false;
      const dist = TROOPS.dhanurdhara.range + TROOPS.dhanurdhara.radius + b.commander.def.radius + 0.35;
      const arch = troop(b, "dhanurdhara", b.commander.x - dist, b.commander.y);
      arch.cd = 0;
      b.commander.target = arch;
      b.step(DT);
      return b.shots.some((s) => s.atCommander);
    };
    expect(hitsCommander("arjuna")).toBe(true);
    expect(hitsCommander("karna")).toBe(false);
  });

  it("follows the hero picked while scouting", () => {
    const b = new RaidBattle(0, undefined, "karna");
    expect(b.setHero("arjuna")).toBe(true);
    expect(b.troopRange(troop(b, "dhanurdhara", 2, 1))).toBeCloseTo(TROOPS.dhanurdhara.range * TRAIT_ARJUNA_RANGE_MUL, 6);
  });
});

describe("Karna: Kavacha Aura", () => {
  it("cuts arrow damage for melee allies up to 4 tiles away and no farther", () => {
    const b = arena("karna");
    hero(b, 10, 1);
    expect(hit(b, troop(b, "padati", 14, 1), 100)).toBeCloseTo(100 * TRAIT_KARNA_TOWER_DMG_MUL, 4);
    expect(hit(b, troop(b, "padati", 5.9, 1), 100)).toBeCloseTo(100, 4);
  });

  it("covers cannonballs, fire, Jwala blasts, ground flames, wind, Astra Turrets, and Sahasra volleys, and stacks with Narayani resistance", () => {
    const b = arena("karna");
    hero(b, 10, 1);
    const p = troop(b, "padati", 12, 1);
    const splash = { troopId: undefined, splash: 0.5 };
    expect(hit(b, p, 100, { ...splash, kind: "ball" })).toBeCloseTo(85, 4);
    expect(hit(b, p, 100, { ...splash, kind: "fireball" })).toBeCloseTo(85, 4);
    expect(hit(b, p, 100, { ...splash, kind: "jwala_ball" })).toBeCloseTo(85, 4);
    b.zones = []; // clear the enemyFire patch spawned by jwala_ball above
    expect(hit(b, troop(b, "narayani", 8, 1), 100)).toBeCloseTo(100 * 0.65 * 0.85, 4);

    p.hp = p.maxHp = 10_000;
    b.zones.push({ id: 90_001, spell: "agneya", enemyFire: true, x: p.x, y: p.y, t: 0, dur: 5, radius: 0.5 });
    b.step(DT);
    expect(10_000 - p.hp).toBeCloseTo(JWALA_FIRE_DPS * DT * 0.85, 4);

    const w = arena("karna", 6, "vayu_stambha");
    const vayu = building(w, "vayu_stambha");
    const q = troop(w, "padati", vayu.x + 3, vayu.y + 1);
    hero(w, vayu.x + 4.5, vayu.y + 1);
    q.hp = q.maxHp = 10_000;
    vayu.cd = 0;
    w.step(DT);
    expect(10_000 - q.hp).toBeCloseTo(vayu.def.damage! * defenseDamageMul(w.plan.level) * 0.85, 4);

    const at = arena("karna", 6, "astra_turret");
    const turret = building(at, "astra_turret");
    const qa = troop(at, "padati", 10, 1);
    hero(at, 12, 1);
    qa.hp = qa.maxHp = 10_000;
    turret.cd = 0;
    at.step(DT);
    expect(10_000 - qa.hp).toBeCloseTo(turret.def.damage! * defenseDamageMul(at.plan.level) * 0.85, 4);

    const sb = arena("karna", 4, "sahasra_burj");
    const sahasra = building(sb, "sahasra_burj");
    const qs = troop(sb, "padati", sahasra.x + 3, sahasra.y + 1);
    hero(sb, sahasra.x + 4.5, sahasra.y + 1);
    qs.hp = qs.maxHp = 10_000;
    sahasra.cd = 0;
    steps(sb, 15);
    // Sahasra-Dhanush splits its 10-arrow fan across both Karna and the Padati in range (5 arrows each).
    const volleyWant = sahasra.def.damage! * defenseDamageMul(sb.plan.level) * ((sahasra.def.volleyCount ?? 10) / 2) * 0.85;
    expect(10_000 - qs.hp).toBeCloseTo(volleyWant, 2);
  });

  it("does not cover ranged troops (Dhanurdhara or Mantrika), Karna himself, or anyone once he falls", () => {
    const b = arena("karna");
    const k = hero(b, 10, 1);
    const p = troop(b, "padati", 12, 1);
    expect(hit(b, troop(b, "dhanurdhara", 8, 1), 100)).toBeCloseTo(100, 4);
    expect(hit(b, troop(b, "mantrika", 8.5, 1), 100)).toBeCloseTo(100, 4);
    expect(b.towerDamageMul(k)).toBe(1);
    expect(b.towerDamageMul(p)).toBe(0.85);
    k.hp = 0;
    expect(hit(b, p, 100)).toBeCloseTo(100, 4);
  });

  it("needs Karna on the field", () => {
    const b = arena("karna");
    expect(hit(b, troop(b, "padati", 12, 1), 100)).toBeCloseTo(100, 4);
  });

  it("does not soften the commander's own arrows", () => {
    const b = arena("karna");
    hero(b, 10, 1);
    expect(hit(b, troop(b, "padati", 12, 1), 100, { fromCommander: true })).toBeCloseTo(100, 4);

    // And the engine does mark those arrows.
    const c = arena("karna", 3);
    c.commander.dead = false;
    const t = troop(c, "padati", c.commander.x + 2, c.commander.y);
    t.hp = t.maxHp = 10_000;
    const seen: Shot[] = [];
    for (let i = 0; i < 40; i++) {
      c.step(DT);
      seen.push(...c.shots.filter((s) => s.kind === "arrow"));
    }
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((s) => s.fromCommander)).toBe(true);

    // Commander melee blows are not softened either.
    const cm = arena("karna", 0);
    cm.commander.dead = false;
    const victim = troop(cm, "padati", cm.commander.x + 0.5, cm.commander.y);
    hero(cm, cm.commander.x + 2, cm.commander.y);
    victim.hp = victim.maxHp = 10_000;
    cm.commander.cd = 0;
    cm.step(DT);
    expect(10_000 - victim.hp).toBeCloseTo(cm.commander.def.damage * cm.plan.level, 4);

    // Kantaka gate recoil is not softened either.
    const gk = arena("karna", 5);
    const gate = building(gk, "kantaka");
    gate.hp = gate.maxHp = 1_000_000;
    const el = troop(gk, "gaja", gate.x - 0.5, gate.y + 0.5);
    hero(gk, gate.x - 2, gate.y + 0.5);
    el.hp = el.maxHp = 10_000;
    el.target = gate;
    el.cd = 0;
    gk.step(DT);
    const dealt = 1_000_000 - gate.hp;
    expect(dealt).toBeGreaterThan(0);
    expect(10_000 - el.hp).toBeCloseTo(dealt * 0.35, 4);
  });
});

describe("Bhishma: Grandfather's Vow", () => {
  /** Cooldown and damage of one Padati blow on the palace. */
  function blow(b: RaidBattle): { cd: number; dealt: number } {
    const hall = building(b, "rajmahal");
    const t = troop(b, "padati", hall.x - 0.5, hall.y + 2);
    t.target = hall;
    t.cd = 0;
    const hp = hall.hp;
    b.step(DT);
    return { cd: t.cd, dealt: hp - hall.hp };
  }

  it("Iccha Mrityu quickens the army's blows without making them harder", () => {
    const b = arena("bhishma");
    const h = hero(b, 10, 1);
    const plain = blow(b);
    expect(plain.cd).toBeCloseTo(TROOPS.padati.interval, 6);

    h.hp = 10;
    b.shots.push({ id: 90_002, kind: "arrow", x0: 1, y0: 1, x1: h.x, y1: h.y, t: 0.2, dur: 0.2, arc: 1, damage: 500, splash: 0, troopId: h.id });
    b.step(DT);
    expect(h.icchaUsed).toBe(true);
    expect(b.heroVowT).toBeCloseTo(TRAIT_BHISHMA_VOW_DUR, 6);

    b.troops = [h]; // clear the first footman so only the second strikes
    const sworn = blow(b);
    expect(sworn.cd).toBeCloseTo(TROOPS.padati.interval / TRAIT_BHISHMA_ASPD_MUL, 6);
    expect(sworn.dealt).toBeCloseTo(plain.dealt, 6);
  });

  it("begins when he falls and ends after 6 seconds", () => {
    const b = arena("bhishma");
    hero(b, 10, 1).hp = 0;
    b.step(DT);
    expect(b.heroVowT).toBeCloseTo(TRAIT_BHISHMA_VOW_DUR, 6);
    steps(b, 118); // 5.9 s
    expect(b.attackSpeedMul()).toBe(TRAIT_BHISHMA_ASPD_MUL);
    steps(b, 4); // 6.1 s
    expect(b.heroVowT).toBe(0);
    expect(b.attackSpeedMul()).toBe(1);
    expect(blow(b).cd).toBeCloseTo(TROOPS.padati.interval, 6);
  });

  it("renews to a full 6 seconds if he falls after Iccha Mrityu", () => {
    const b = arena("bhishma");
    const h = hero(b, 10, 1);
    hit(b, h, 20_000);
    expect(h.icchaUsed).toBe(true);
    steps(b, 60);
    expect(b.heroVowT).toBeCloseTo(3, 4);
    h.hp = 0;
    b.step(DT);
    expect(b.heroVowT).toBeCloseTo(TRAIT_BHISHMA_VOW_DUR, 6);
  });

  it("does not follow another hero's fall", () => {
    const b = arena("karna");
    hero(b, 10, 1).hp = 0;
    b.step(DT);
    expect(b.heroVowT).toBe(0);
  });

  it("triggers across Jwala fire, splash shots, commander melee, and commander volley, and speeds attacks vs commander", () => {
    // 1. Jwala ground fire
    const jf = arena("bhishma");
    const h1 = hero(jf, 10, 1);
    h1.icchaUsed = true;
    h1.hp = 0.05;
    jf.zones.push({ id: 90_010, spell: "agneya", enemyFire: true, x: h1.x, y: h1.y, t: 0, dur: 5, radius: 1 });
    jf.step(DT);
    expect(jf.heroVowT).toBeCloseTo(TRAIT_BHISHMA_VOW_DUR, 6);

    // 2. Cannon splash shot
    const sp = arena("bhishma");
    const h2 = hero(sp, 10, 1);
    h2.icchaUsed = true;
    h2.hp = 5;
    sp.shots.push({ id: 90_011, kind: "ball", x0: 10, y0: 1, x1: 10, y1: 1, t: 0.2, dur: 0.2, arc: 0.2, damage: 100, splash: 0.9 });
    sp.step(DT);
    sp.step(DT);
    expect(sp.heroVowT).toBeCloseTo(TRAIT_BHISHMA_VOW_DUR, 6);

    // 3. Commander melee
    const cm = arena("bhishma", 0);
    cm.commander.dead = false;
    const h3 = hero(cm, cm.commander.x + 0.5, cm.commander.y);
    h3.icchaUsed = true;
    h3.hp = 5;
    cm.commander.cd = 0;
    cm.step(DT);
    expect(cm.heroVowT).toBeCloseTo(TRAIT_BHISHMA_VOW_DUR, 6);

    // 4. Commander volley
    const cv = arena("bhishma", 5);
    const h4 = hero(cv, 10, 1);
    h4.icchaUsed = true;
    h4.hp = 5;
    cv.strikes.push({ id: 90_012, x: h4.x, y: h4.y, t: 0.9, delay: 0.9, radius: 2, damage: 100 });
    cv.step(DT);
    cv.step(DT);
    expect(cv.heroVowT).toBeCloseTo(TRAIT_BHISHMA_VOW_DUR, 6);

    // 5. Allies fighting the defending commander also swing at interval / 1.35.
    const vsCmd = arena("bhishma", 0);
    vsCmd.commander.dead = false;
    vsCmd.heroVowT = TRAIT_BHISHMA_VOW_DUR;
    const f = troop(vsCmd, "padati", vsCmd.commander.x + 0.5, vsCmd.commander.y);
    vsCmd.commander.target = f;
    f.cd = 0;
    vsCmd.step(DT);
    expect(f.cd).toBeCloseTo(TROOPS.padati.interval / TRAIT_BHISHMA_ASPD_MUL, 6);
  });
});

describe("Dronacharya: Acharya's Command", () => {
  function obeys(id: WarriorId, x: number, y: number): boolean {
    const b = arena(id);
    const hall = building(b, "rajmahal");
    const t = troop(b, "padati", x, y);
    expect(distToBuilding(x, y, hall) > FOCUS_FIRE_RADIUS).toBe(x < 3);
    b.setFocusTarget(hall.id);
    b.step(DT);
    return t.target === hall;
  }

  it("carries Focus-Fire orders across the map", () => {
    expect(obeys("drona", 1, 1)).toBe(true);
    expect(obeys("karna", 1, 1)).toBe(false);
  });

  it("leaves other heroes the usual 7 tiles and retargets existing and newly deployed troops map-wide for Drona", () => {
    expect(new RaidBattle(0, undefined, "karna").focusRadius()).toBe(7);
    expect(new RaidBattle(0, undefined, "drona").focusRadius()).toBe(Infinity);
    expect(obeys("karna", 4, 12)).toBe(true); // 6 tiles from the palace

    // Retargeting a troop across the map that already has another target and a wall queued.
    const b = arena("drona", 4);
    const hall = building(b, "rajmahal");
    const kosha = building(b, "kosha");
    const wall = building(b, "wall");
    const existing = troop(b, "padati", 1, 1);
    expect(distToBuilding(1, 1, hall)).toBeGreaterThan(FOCUS_FIRE_RADIUS);
    existing.target = kosha;
    existing.wall = wall;
    b.setFocusTarget(hall.id);
    expect(existing.target).toBeNull();
    expect(existing.wall).toBeNull();
    b.step(DT);
    expect(existing.target).toBe(hall);

    // A newly deployed troop across the map also obeys the active Focus-Fire target.
    const fresh = troop(b, "padati", 1, 2);
    b.step(DT);
    expect(fresh.target).toBe(hall);

    // Tapping a standing building via act() sets focus, and destroying it clears focusTargetId.
    b.setFocusTarget(null);
    expect(b.act(hall.x + 1, hall.y + 1)).toBe(true);
    expect(b.focusTargetId).toBe(hall.id);
    b.damageBuilding(hall, 1e9);
    b.step(DT);
    expect(b.focusTargetId).toBeNull();
  });
});

describe("Ekalavya: Forest Stride", () => {
  /** Ground a footman covers in 0.1 s from the first tile of a kind, on a path or closing straight in. */
  function walk(id: WarriorId, ground: number, onPath: boolean): number {
    const b = arena(id, 4);
    const i = b.terrain.indexOf(ground);
    b.deploy("padati", 0.5, 0.5);
    const t = b.troops[0];
    t.x = (i % GRID) + 0.5;
    t.y = Math.floor(i / GRID) + 0.5;
    t.spawnT = 1;
    t.path = onPath ? [{ x: t.x + 3, y: t.y }] : [];
    t.repathIn = 99;
    t.target = building(b, "rajmahal");
    const { x, y } = t;
    b.step(0.1);
    return Math.hypot(t.x - x, t.y - y);
  }

  it("lets troops climb slopes at full speed", () => {
    for (const onPath of [true, false]) {
      const flat = walk("karna", TERRAIN_FLAT, onPath);
      expect(flat).toBeGreaterThan(0.1);
      expect(walk("ekalavya", TERRAIN_SLOPE, onPath)).toBeCloseTo(flat, 4);
      expect(walk("karna", TERRAIN_SLOPE, onPath)).toBeCloseTo(flat * 0.5, 4);
    }
  });

  it("covers every troop, leaves moats unchanged, and still obeys breach rubble", () => {
    const b = arena("ekalavya");
    const other = arena("karna");
    for (const id of ["padati", "gaja", "mahagaja"] as TroopId[]) {
      const t = troop(b, id, 2, 1);
      expect(b.troopTerrainSpeed(t, TERRAIN_SLOPE)).toBe(1);
      expect(other.troopTerrainSpeed(t, TERRAIN_SLOPE)).toBeLessThan(1);
      expect(b.troopTerrainSpeed(t, TERRAIN_MOAT)).toBe(other.troopTerrainSpeed(t, TERRAIN_MOAT));
    }

    // Rubble drag (0.72x) still applies to Padati under Ekalavya.
    const walkRubble = (withRubble: boolean) => {
      const r = arena("ekalavya", 4);
      r.deploy("padati", 0.5, 0.5);
      const t = r.troops[0];
      t.spawnT = 1;
      t.path = [{ x: 3.5, y: 0.5 }];
      t.repathIn = 99;
      t.target = building(r, "rajmahal");
      if (withRubble) r.rubble.add(0);
      r.step(0.1);
      return t.x - 0.5;
    };
    const clear = walkRubble(false);
    expect(walkRubble(true)).toBeCloseTo(clear * 0.72, 4);
  });
});

describe("Ashvatthama: Chintamani Pulse", () => {
  it("heals allies up to 4 tiles away by 6 HP/s, never past full", () => {
    const b = arena("ashwatthama");
    hero(b, 10, 1);
    const near = troop(b, "padati", 14, 1);
    const far = troop(b, "padati", 5.9, 1);
    const scratched = troop(b, "padati", 8, 1);
    near.hp = far.hp = 50;
    scratched.hp = scratched.maxHp - 0.1;
    steps(b, 20);
    expect(near.hp).toBeCloseTo(50 + TRAIT_ASHWATTHAMA_HEAL_PS, 4);
    expect(far.hp).toBe(50);
    expect(scratched.hp).toBe(scratched.maxHp);
  });

  it("adds nothing to his own regeneration, needs him deployed, does not revive dead allies, and stops when he falls", () => {
    const pre = arena("ashwatthama");
    const waiting = troop(pre, "padati", 10, 1);
    waiting.hp = 50;
    steps(pre, 20);
    expect(waiting.hp).toBe(50);

    const b = arena("ashwatthama");
    const h = hero(b, 10, 1);
    const p = troop(b, "padati", 12, 1);
    const dead = troop(b, "padati", 11, 1);
    dead.hp = 0;
    expect(b.auraHealPerSec(dead)).toBe(0);
    h.hp = 100;
    b.step(DT);
    expect(h.hp).toBeCloseTo(100 + 24 * DT, 6);
    h.hp = 0;
    p.hp = 50;
    steps(b, 20);
    expect(p.hp).toBe(50);
  });
});

describe("Bhagadatta: Supratika Might", () => {
  /** Damage of one blow by `id` on a building of `kind`. */
  function strike(heroId: WarriorId, id: TroopId, kind: BuildingKind): number {
    const b = arena(heroId, 5);
    const goal = building(b, kind);
    goal.hp = goal.maxHp = 1_000_000;
    const t = troop(b, id, goal.x - 0.5, goal.y + 0.5);
    t.target = goal;
    t.cd = 0;
    b.step(DT);
    return 1_000_000 - goal.hp;
  }

  it("strengthens Gaja and Mahagaja against walls and Kantaka gates", () => {
    for (const id of ["gaja", "mahagaja"] as TroopId[]) {
      for (const kind of ["wall", "kantaka"] as BuildingKind[]) {
        const base = strike("karna", id, kind);
        expect(base).toBeGreaterThan(0);
        expect(strike("bhagadatta", id, kind)).toBeCloseTo(base * TRAIT_BHAGADATTA_WALL_MUL, 4);
      }
    }
  });

  it("changes nothing for other buildings, other troops or the hero himself", () => {
    expect(strike("bhagadatta", "gaja", "rajmahal")).toBeCloseTo(strike("karna", "gaja", "rajmahal"), 6);
    expect(strike("bhagadatta", "padati", "wall")).toBeCloseTo(strike("karna", "padati", "wall"), 6);
    const b = arena("bhagadatta", 5);
    expect(b.wallDamageMul(hero(b, 10, 1), building(b, "wall"))).toBe(1);
  });
});

describe("Kumbhakarna: Colossus Anchor", () => {
  it("halves the push of a Vayu-Stambha gust and stacks with Mahagaja resistance", () => {
    const push = (id: WarriorId, unit: TroopId = "garuda") => {
      const b = arena(id, 6, "vayu_stambha");
      const vayu = building(b, "vayu_stambha");
      // Clear other buildings from the grid so ground units like Mahagaja are pushed onto open ground.
      for (const other of b.buildings) {
        if (other !== vayu && !other.destroyed) b.damageBuilding(other, 1e9);
      }
      const x = vayu.x + vayu.size / 2 + 2;
      const g = troop(b, unit, x, vayu.y + vayu.size / 2);
      vayu.cd = 0;
      b.step(DT);
      return g.x - x;
    };
    expect(push("karna")).toBeCloseTo(VAYU_GUST_PUSH, 4);
    expect(push("kumbhakarna")).toBeCloseTo(VAYU_GUST_PUSH * TRAIT_KUMBHAKARNA_KB_MUL, 4);
    expect(push("kumbhakarna", "mahagaja")).toBeCloseTo(VAYU_GUST_PUSH * 0.35 * TRAIT_KUMBHAKARNA_KB_MUL, 4);
  });

  it("halves cannon and fireball knockback but not their damage", () => {
    const blast = (id: WarriorId, kind: Shot["kind"]) => {
      const b = arena(id);
      const p = troop(b, "padati", 10, 1);
      const lost = hit(b, p, 100, { kind, troopId: undefined, splash: 0.9, x1: 9.5, y1: 1 });
      return { lost, moved: p.x - 10 };
    };
    for (const kind of ["ball", "fireball", "jwala_ball"] as Shot["kind"][]) {
      const base = blast("arjuna", kind);
      const anchored = blast("kumbhakarna", kind);
      expect(base.moved).toBeGreaterThan(0.1);
      expect(anchored.moved).toBeCloseTo(base.moved * TRAIT_KUMBHAKARNA_KB_MUL, 6);
      expect(anchored.lost).toBeCloseTo(base.lost, 6);
    }
  });
});

describe("Indrajit: Mayavi Veil", () => {
  it("hides Indrajit and allies up to 4 tiles away, only while he lives", () => {
    const b = arena("indrajit");
    const near = troop(b, "padati", 14, 1);
    const far = troop(b, "padati", 5.9, 1);
    expect(b.isStealthedFromTowers(near)).toBe(false);
    const h = hero(b, 10, 1);
    expect(b.mayaviVeilT).toBe(TRAIT_INDRAJIT_VEIL_DUR);
    expect(b.isStealthedFromTowers(h)).toBe(true);
    expect(b.isStealthedFromTowers(near)).toBe(true);
    expect(b.isStealthedFromTowers(far)).toBe(false);
    h.hp = 0;
    expect(b.isStealthedFromTowers(near)).toBe(false);
  });

  it("holds an arrow tower's fire for 4 seconds, then lapses", () => {
    const b = arena("indrajit", 0, "dhanush_burj");
    const tower = building(b, "dhanush_burj");
    tower.hp = tower.maxHp = 1_000_000;
    const cx = tower.x + tower.size / 2;
    const cy = tower.y + tower.size / 2;
    troop(b, "padati", cx + 3.5, cy);
    hero(b, cx + 2, cy);
    const fired = () => b.consumeEvents().some((e) => e.type === "shot");
    b.consumeEvents();
    steps(b, 79); // 3.95 s
    expect(b.mayaviVeilT).toBeGreaterThan(0);
    expect(fired()).toBe(false);
    steps(b, 40);
    expect(b.mayaviVeilT).toBe(0);
    expect(fired()).toBe(true);
  });

  it("leaves troops outside the veil exposed", () => {
    const b = arena("indrajit", 0, "dhanush_burj");
    const tower = building(b, "dhanush_burj");
    const cx = tower.x + tower.size / 2;
    const cy = tower.y + tower.size / 2;
    hero(b, cx + 2, cy);
    const out = troop(b, "padati", cx - 2.5, cy);
    tower.cd = 0;
    b.step(DT);
    expect(b.shots.filter((s) => s.kind === "arrow").map((s) => s.troopId)).toEqual([out.id]);
  });

  it("also blinds Sahasra-Dhanush, Shataghni, Agni Kund, Jwala-Yantra, Vayu-Stambhas, and Astra Turrets", () => {
    for (const [kind, ch, dist, event] of [
      ["sahasra_burj", 4, 3, "volley10"],
      ["shataghni", 0, 3, "shot"],
      ["agni_kund", 3, 5, "shot"],
      ["jwala_yantra", 4, 3, "shot"],
      ["vayu_stambha", 6, 3, "vayu_gust"],
      ["astra_turret", 6, 3, "turret_astra"],
    ] as const) {
      const b = arena("indrajit", ch, kind);
      const d = building(b, kind);
      hero(b, d.x + d.size / 2 + dist, d.y + d.size / 2);
      d.cd = 0;
      b.consumeEvents();
      b.step(DT);
      expect(b.consumeEvents().some((e) => e.type === event), kind).toBe(false);
      b.mayaviVeilT = 0;
      b.step(DT);
      expect(b.consumeEvents().some((e) => e.type === event), kind).toBe(true);
    }
  });

  it("drops immediately when Indrajit dies mid-veil and does not hide allies from the commander", () => {
    const b = arena("indrajit", 0, "dhanush_burj");
    const tower = building(b, "dhanush_burj");
    const cx = tower.x + tower.size / 2;
    const cy = tower.y + tower.size / 2;
    const h = hero(b, cx + 2, cy);
    troop(b, "padati", cx + 3.5, cy);
    tower.cd = 0;
    b.consumeEvents();
    b.step(DT);
    expect(b.consumeEvents().some((e) => e.type === "shot")).toBe(false);
    expect(b.mayaviVeilT).toBeGreaterThan(0);
    h.hp = 0;
    b.step(DT);
    expect(b.consumeEvents().some((e) => e.type === "shot")).toBe(true);

    // Commander still spots and targets allies under Mayavi Veil (veil hides from towers only).
    const c = arena("indrajit", 0);
    c.commander.dead = false;
    hero(c, c.commander.homeX + 1.5, c.commander.homeY);
    const ally = troop(c, "padati", c.commander.homeX + 2.0, c.commander.homeY);
    expect(c.isStealthedFromTowers(ally)).toBe(true);
    c.step(DT);
    expect(c.commander.target).not.toBeNull();
  });

  it("belongs to Indrajit alone", () => {
    const b = arena("arjuna");
    const h = hero(b, 10, 1);
    expect(b.mayaviVeilT).toBe(0);
    expect(b.isStealthedFromTowers(h)).toBe(false);
  });
});

describe("Ravana: Lanka Plunder", () => {
  function tapasFor(id: WarriorId, kind: BuildingKind, chapter = 5): number {
    const b = new RaidBattle(chapter, undefined, id);
    const target = building(b, kind);
    b.damageBuilding(target, target.hp);
    expect(target.destroyed).toBe(true);
    return b.raidTapas;
  }

  it("adds 10 Raid Tapas for every defense kind and triggers a Tapas boon at 100", () => {
    for (const [kind, ch] of [
      ["dhanush_burj", 5], ["tapa_stambha", 5], ["shataghni", 5],
      ["sahasra_burj", 5], ["jwala_yantra", 5], ["agni_kund", 5],
      ["vayu_stambha", 6], ["astra_turret", 6],
    ] as [BuildingKind, number][]) {
      expect(tapasFor("ravana", kind, ch), kind).toBe(tapasFor("karna", kind, ch) + TRAIT_RAVANA_DEFENSE_TAPAS);
    }
    const boon = new RaidBattle(5, undefined, "ravana");
    boon.raidTapas = 85;
    const beforeSpells = boon.spellsLeft;
    const def = building(boon, "dhanush_burj");
    boon.damageBuilding(def, def.hp);
    expect(boon.spellsLeft).toBe(beforeSpells + 1);
    expect(boon.raidTapas).toBe(7); // 85 + 12 + 10 - 100
  });

  it("adds nothing for other buildings, walls, or Kantaka gates", () => {
    for (const [kind, ch] of [["kosha", 0], ["rajmahal", 5], ["anna", 0], ["mandir", 5], ["wall", 5], ["kantaka", 5]] as [BuildingKind, number][]) {
      expect(tapasFor("ravana", kind, ch)).toBe(tapasFor("karna", kind, ch));
    }
    expect(tapasFor("ravana", "wall")).toBe(0);
    expect(tapasFor("ravana", "kantaka")).toBe(0);
  });
});

describe("Multiple battles reset cleanliness", () => {
  it("starts a fresh battle with clean trait timers and focus state", () => {
    const first = arena("indrajit");
    hero(first, 10, 1);
    first.heroVowT = 4.5;
    first.setFocusTarget(building(first, "rajmahal").id);
    expect(first.mayaviVeilT).toBe(TRAIT_INDRAJIT_VEIL_DUR);
    expect(first.focusTargetId).not.toBeNull();

    const second = new RaidBattle(0, undefined, "bhishma");
    expect(second.heroVowT).toBe(0);
    expect(second.mayaviVeilT).toBe(0);
    expect(second.focusTargetId).toBeNull();
    expect(second.hero).toBeNull();
    expect(second.heroDeployed).toBe(false);
    expect(second.raidTapas).toBe(0);
  });
});

describe("Command Trait determinism", () => {
  /** A 20-second raid's outcome with Math.random stuck at `roll`. */
  function raid(id: WarriorId, roll: number): unknown {
    const random = vi.spyOn(Math, "random").mockReturnValue(roll);
    const b = new RaidBattle(5, undefined, id);
    for (const t of ["padati", "dhanurdhara", "gaja", "mantrika"] as TroopId[]) {
      for (let i = 0; i < 3; i++) b.deploy(t, 2.5 + i * 0.7, 0.5);
    }
    b.deployHero(4.5, 0.5);
    b.setFocusTarget(building(b, "rajmahal").id);
    for (let i = 0; i < 200; i++) {
      if (i === 60) b.triggerHeroAbility();
      b.step(0.1);
    }
    random.mockRestore();
    return {
      gold: b.gold, grain: b.grain, percent: b.percent, tapas: b.raidTapas, vow: b.heroVowT, veil: b.mayaviVeilT,
      troops: b.troops.map((t) => [t.id, t.x, t.y, t.hp, t.cd]),
      buildings: b.buildings.map((x) => x.hp),
    };
  }

  it("plays the same raid the same way whatever Math.random returns", () => {
    for (const id of HEROES) expect(raid(id, 0.1), id).toEqual(raid(id, 0.9));
  }, 30_000);
});
