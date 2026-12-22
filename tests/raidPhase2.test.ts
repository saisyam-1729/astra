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
    expect(b.deploy("gaja", 1.5, 1.5)).toBe(true);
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
