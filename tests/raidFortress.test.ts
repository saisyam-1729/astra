import { describe, expect, it } from "vitest";
import { RaidBattle } from "../src/raid/engine";
import { ARCHETYPES, FORTRESS_COUNT, STAMBHA_RECOIL, fortressPlan } from "../src/raid/model";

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

  it("intact Mandirs actively heal the defending Commander and nearby damaged defenses", () => {
    const b = new RaidBattle(4);
    b.stage = "battle";
    b.commander.hp = b.commander.maxHp * 0.5;
    const before = b.commander.hp;
    b.step(1.0);
    expect(b.commander.hp).toBeGreaterThan(before);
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
