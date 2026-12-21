import { describe, expect, it } from "vitest";
import { RaidBattle } from "../src/raid/engine";
import { ARCHETYPES, FORTRESS_COUNT, GRID, MANDIR_HEAL_RADIUS, STAMBHA_RECOIL, TERRAIN_MOAT, fortressPlan } from "../src/raid/model";

describe("Fortress Archetypes & Interactive Structures (Track 2)", () => {
  it("assigns authentic Indian Durg archetypes across all 10 chapters and places Tapa-Stambha from Ch. V+", () => {
    expect(fortressPlan(0).archetype).toBe("sthala");
    expect(fortressPlan(1).archetype).toBe("giri");
    expect(fortressPlan(3).archetype).toBe("agni");
    expect(fortressPlan(4).archetype).toBe("chakra");
    expect(fortressPlan(6).archetype).toBe("jala");
    expect(fortressPlan(9).archetype).toBe("swarna");
    for (let c = 0; c < FORTRESS_COUNT; c++) {
      const p = fortressPlan(c);
      expect(ARCHETYPES[p.archetype]).toBeDefined();
      const stambhas = p.buildings.filter((b) => b.kind === "tapa_stambha").length;
      if (c < 4) expect(stambhas).toBe(0);
      else if (c < 9) expect(stambhas).toBeGreaterThanOrEqual(1);
      else expect(stambhas).toBeGreaterThanOrEqual(2);
    }
  });

  it("Tapa-Stambha intercepts offensive Astras in radius and suffers overload recoil", () => {
    const b = new RaidBattle(5);
    const st = b.buildings.find((x) => x.kind === "tapa_stambha")!;
    expect(st).toBeDefined();
    const hpBefore = st.hp;
    b.spells.indra = 1;
    b.cast("indra", st.x + st.size / 2, st.y + st.size / 2);
    const events = b.consumeEvents();
    expect(events.some((e) => e.type === "stambha_block")).toBe(true);
    expect(st.hp).toBeLessThanOrEqual(hpBefore - STAMBHA_RECOIL);
  });

  it("intact Mandirs heal the defending Commander only within MANDIR_HEAL_RADIUS", () => {
    const b = new RaidBattle(4);
    b.stage = "battle";
    const mandir = b.buildings.find((x) => x.kind === "mandir")!;
    expect(mandir).toBeDefined();
    // Far away: should NOT heal.
    b.commander.x = 0.5;
    b.commander.y = 0.5;
    b.commander.hp = b.commander.maxHp * 0.5;
    const farBefore = b.commander.hp;
    b.step(1.0);
    expect(b.commander.hp).toBeCloseTo(farBefore, 5);
    // Within MANDIR_HEAL_RADIUS: should heal.
    b.commander.x = mandir.x + mandir.size / 2 + Math.min(2, MANDIR_HEAL_RADIUS - 1);
    b.commander.y = mandir.y + mandir.size / 2;
    const nearBefore = b.commander.hp;
    b.step(1.0);
    expect(b.commander.hp).toBeGreaterThan(nearBefore);
  });

  it("keeps the raid alive while the Hero is undeployed or Astras remain uncast", () => {
    const b = new RaidBattle(0);
    b.stage = "battle";
    for (const k of Object.keys(b.army) as (keyof typeof b.army)[]) b.army[k] = 0;
    b.troops = [];
    // Undeployed hero keeps raid alive
    b.step(0.1);
    expect(b.stage).toBe("battle");
    // Even after hero is deployed and falls, leftover Astras keep raid alive
    b.heroDeployed = true;
    b.spells.agneya = 1;
    b.step(0.1);
    expect(b.stage).toBe("battle");
    // Once all spells are gone too, raid ends
    for (const k of Object.keys(b.spells) as (keyof typeof b.spells)[]) b.spells[k] = 0;
    b.step(0.1);
    expect(b.stage).toBe("over");
  });

  it("emits kind 'moat' when trying to deploy onto a moat tile", () => {
    const b = new RaidBattle(6);
    let mx = -1;
    let my = -1;
    for (let y = 0; y < GRID && mx < 0; y++) {
      for (let x = 0; x < GRID && mx < 0; x++) {
        if (b.terrainAt(x, y) === TERRAIN_MOAT) {
          mx = x;
          my = y;
        }
      }
    }
    expect(mx).toBeGreaterThanOrEqual(0);
    b.consumeEvents();
    expect(b.deploy("padati", mx + 0.5, my + 0.5)).toBe(false);
    const ev = b.consumeEvents().find((e) => e.type === "denied");
    expect(ev?.kind).toBe("moat");
  });

  it("destroying an Agni Kund triggers a volatile chain-reaction blast damaging nearby structures", () => {
    const b = new RaidBattle(4);
    const kund = b.buildings.find((x) => x.kind === "agni_kund")!;
    expect(kund).toBeDefined();
    b.consumeEvents();
    b.damageBuilding(kund, kund.hp + 10);
    const events = b.consumeEvents();
    expect(events.some((e) => e.type === "chain_blast")).toBe(true);
  });
});
