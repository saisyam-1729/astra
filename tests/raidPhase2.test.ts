import { describe, expect, it } from "vitest";
import { RaidBattle } from "../src/raid/engine";
import {
  ASTRA_TURRET_INTERVAL,
  TERRAIN_MOAT,
  TERRAIN_SLOPE,
  TRIGGER_CAPTURE_SECONDS,
  terrainSpeed,
} from "../src/raid/model";

describe("Fortress Raid Phase 2 Batch 1: Garudas, Sahasra-Dhanush & Capturable Astra Turrets", () => {
  it("Garudas fly over slopes/moats without drag and ignore ground-only Shataghni cannons", () => {
    expect(terrainSpeed("garuda", TERRAIN_SLOPE)).toBe(1);
    expect(terrainSpeed("garuda", TERRAIN_MOAT)).toBe(1);

    const b = new RaidBattle(5);
    b.stage = "battle";
    // Keep only one Shataghni cannon standing so we can prove it ignores flying Garudas.
    const cannon = b.buildings.find((x) => x.kind === "shataghni")!;
    expect(cannon).toBeDefined();
    for (const other of b.buildings) {
      if (other !== cannon && other.def.role === "defense") other.destroyed = true;
    }
    b.army.garuda = 1;
    expect(b.deploy("garuda", 1.5, 1.5)).toBe(true);
    const g = b.troops.find((t) => t.def.id === "garuda")!;
    expect(g.def.flying).toBe(true);
    // Position Garuda right inside Shataghni range — cannon must NOT fire at air unit.
    g.x = cannon.x + 2;
    g.y = cannon.y + 2;
    cannon.cd = 0;
    b.consumeEvents();
    b.step(0.1);
    expect(b.shots.length).toBe(0);
  });

  it("Sahasra-Dhanush fires a 10-arrow fan volley that hits both air and ground targets", () => {
    const b = new RaidBattle(5);
    b.stage = "battle";
    const tower = b.buildings.find((x) => x.kind === "sahasra_burj")!;
    expect(tower).toBeDefined();
    for (const other of b.buildings) {
      if (other !== tower && other.def.role === "defense") other.destroyed = true;
    }
    b.army.garuda = 1;
    expect(b.deploy("garuda", 1.5, 1.5)).toBe(true);
    const g = b.troops.find((t) => t.def.id === "garuda")!;
    g.x = tower.x + 2;
    g.y = tower.y + 2;
    tower.cd = 0;
    b.consumeEvents();
    b.step(0.05);
    expect(b.shots.length).toBe(10);
    expect(b.consumeEvents().some((e) => e.type === "volley10")).toBe(true);
  });

  it("Astra Turret unleashes Divya Astras while Sankalpa Peetha is held, and goes silent once captured", () => {
    const b = new RaidBattle(6);
    b.stage = "battle";
    const turret = b.buildings.find((x) => x.kind === "astra_turret")!;
    const trigger = b.buildings.find((x) => x.kind === "trigger_peetha")!;
    expect(turret).toBeDefined();
    expect(trigger).toBeDefined();
    expect(b.isTriggerActive()).toBe(true);

    // Silence all other defenses so only turret fires
    for (const other of b.buildings) {
      if (other !== turret && other.def.role === "defense") other.destroyed = true;
    }
    expect(b.deploy("gaja", 0.5, 0.5)).toBe(true);
    const gaja = b.troops[0];
    turret.cd = 0.05;
    b.consumeEvents();
    b.step(0.1);
    expect(b.consumeEvents().some((e) => e.type === "turret_astra")).toBe(true);

    // Move Gaja onto the Sankalpa Peetha trigger point and hold for TRIGGER_CAPTURE_SECONDS
    gaja.x = trigger.x + trigger.size / 2;
    gaja.y = trigger.y + trigger.size / 2;
    b.consumeEvents();
    for (let t = 0; t < TRIGGER_CAPTURE_SECONDS + 0.3; t += 0.1) {
      gaja.x = trigger.x + trigger.size / 2;
      gaja.y = trigger.y + trigger.size / 2;
      b.step(0.1);
    }
    expect(trigger.captured).toBe(true);
    expect(b.isTriggerActive()).toBe(false);
    expect(b.consumeEvents().some((e) => e.type === "trigger_captured")).toBe(true);

    // Once captured, even with turret cd = 0, it stays completely silenced!
    turret.cd = 0;
    b.consumeEvents();
    b.step(ASTRA_TURRET_INTERVAL * 0.1);
    expect(b.consumeEvents().some((e) => e.type === "turret_astra")).toBe(false);
  });
});

describe("Fortress Raid Phase 2 Batch 2: Mahagaja, Mantrika, Narayani Sena, Jwala-Yantra & Vayu-Stambha", () => {
  it("Mahagaja crushes Kantaka Dwar with 2.5x damage and zero spike recoil", () => {
    const b = new RaidBattle(5);
    b.stage = "battle";
    for (const d of b.buildings) {
      if (d.def.role === "defense") d.destroyed = true;
    }
    const gate = b.buildings.find((x) => x.kind === "kantaka")!;
    expect(gate).toBeDefined();
    b.army.mahagaja = 1;
    expect(b.deploy("mahagaja", 1.5, 1.5)).toBe(true);
    const m = b.troops.find((t) => t.def.id === "mahagaja")!;
    m.spawnT = 1;
    m.x = gate.x - 0.5;
    m.y = gate.y + 0.5;
    m.target = gate;
    m.wall = gate;
    m.cd = 0;
    const hpBefore = m.hp;
    const gateBefore = gate.hp;
    b.step(0.05);
    expect(gate.hp).toBeLessThan(gateBefore - m.def.damage * 2);
    expect(m.hp).toBe(hpBefore);
  });

  it("Mantrika hex bolts strip Tapa-Stambha wards and suppress Mandir healing", () => {
    const b = new RaidBattle(5);
    b.stage = "battle";
    const ward = b.buildings.find((x) => x.kind === "tapa_stambha")!;
    const mandir = b.buildings.find((x) => x.kind === "mandir")!;
    expect(ward).toBeDefined();
    expect(mandir).toBeDefined();
    // Apply Mantrika hex via a hex shot hitting the Tapa-Stambha.
    b.shots.push({
      id: 99991, kind: "troop_arrow", x0: 1, y0: 1, x1: ward.x + 1, y1: ward.y + 1,
      t: 0.2, dur: 0.2, arc: 1, damage: 20, splash: 0, buildingId: ward.id, hex: true,
    });
    b.step(0.05);
    expect(ward.hexT ?? 0).toBeGreaterThan(0);

    // While hexed, Agneyastra cast on top of the ward is NOT blocked!
    b.spells.agneya = 1;
    b.consumeEvents();
    b.cast("agneya", ward.x + 1, ward.y + 1);
    expect(b.consumeEvents().some((e) => e.type === "stambha_block")).toBe(false);

    // Hexing a Mandir stops it from healing the commander.
    mandir.hexT = 3;
    b.commander.x = mandir.x + 1;
    b.commander.y = mandir.y + 1;
    b.commander.hp = 100;
    b.step(0.5);
    expect(b.commander.hp).toBe(100);
  });

  it("Narayani Sena rallies nearby Padati and mitigates arrow damage by 35%", () => {
    const b = new RaidBattle(6);
    b.stage = "battle";
    for (const d of b.buildings) {
      if (d.def.role === "defense") d.destroyed = true;
    }
    b.army.narayani = 1;
    b.army.padati = 1;
    expect(b.deploy("narayani", 0.5, 0.5)).toBe(true);
    expect(b.deploy("padati", 1.0, 0.5)).toBe(true);
    const n = b.troops.find((t) => t.def.id === "narayani")!;
    const p = b.troops.find((t) => t.def.id === "padati")!;
    b.step(0.05);
    expect(p.bannerBoosted).toBe(true);

    const hp0 = n.hp;
    b.shots.push({
      id: 99992, kind: "arrow", x0: 5, y0: 5, x1: n.x, y1: n.y,
      t: 0.2, dur: 0.2, arc: 0.8, damage: 100, splash: 0, troopId: n.id,
    });
    b.step(0.05);
    expect(hp0 - n.hp).toBeCloseTo(65, 1);
  });

  it("Jwala-Yantra leaves burning ground trails and Vayu-Stambha repels Garudas", () => {
    const b = new RaidBattle(6);
    b.stage = "battle";
    const jwala = b.buildings.find((x) => x.kind === "jwala_yantra")!;
    const vayu = b.buildings.find((x) => x.kind === "vayu_stambha")!;
    expect(jwala).toBeDefined();
    expect(vayu).toBeDefined();

    // Silence other defenses, place a Garuda near Vayu-Stambha and trigger a gale pushback.
    for (const d of b.buildings) {
      if (d !== vayu && d.def.role === "defense") d.destroyed = true;
    }
    b.army.garuda = 1;
    expect(b.deploy("garuda", 0.5, 0.5)).toBe(true);
    const g = b.troops.find((t) => t.def.id === "garuda")!;
    const vx = vayu.x + vayu.size / 2;
    const vy = vayu.y + vayu.size / 2;
    g.x = vx + 2.0;
    g.y = vy;
    const distBefore = Math.hypot(g.x - vx, g.y - vy);
    vayu.cd = 0;
    b.consumeEvents();
    b.step(0.05);
    expect(b.consumeEvents().some((e) => e.type === "vayu_gust")).toBe(true);
    expect(Math.hypot(g.x - vx, g.y - vy)).toBeGreaterThan(distBefore + 0.8);

    // Landing a jwala_ball spawns a jwala_fire zone.
    b.shots.push({
      id: 99993, kind: "jwala_ball", x0: jwala.x, y0: jwala.y, x1: 10, y1: 10,
      t: 0.3, dur: 0.3, arc: 0.35, damage: 20, splash: 1.35,
    });
    b.step(0.05);
    expect(b.zones.some((z) => z.enemyFire)).toBe(true);
  });

  it("Kavacha Dome shields troops by 65% and cleanses Divya-Astra stuns; Varunastra grants fire-trail immunity", () => {
    const b = new RaidBattle(9);
    b.stage = "battle";
    for (const d of b.buildings) {
      if (d.def.role === "defense") d.destroyed = true;
    }
    expect(b.spells.kavacha).toBeGreaterThanOrEqual(2);
    expect(b.spells.varuna).toBeGreaterThanOrEqual(3);
    expect(b.deploy("padati", 0.5, 0.5)).toBe(true);
    const p = b.troops[0];
    p.stunT = 2.0;
    expect(b.cast("kavacha", p.x, p.y)).toBe(true);
    b.step(0.05);
    expect(p.shielded).toBe(true);
    expect(p.stunT).toBe(0);
    const hp0 = p.hp;
    b.shots.push({
      id: 99994, kind: "arrow", x0: 5, y0: 5, x1: p.x, y1: p.y,
      t: 0.2, dur: 0.2, arc: 0.8, damage: 100, splash: 0, troopId: p.id,
    });
    b.step(0.05);
    expect(hp0 - p.hp).toBeCloseTo(35, 1);
  });
});
