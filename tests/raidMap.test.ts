import { describe, expect, it } from "vitest";
import { DURG_EPITHETS, MAP_NODES, durgInfo, mapLayout, nodeAt } from "../src/raid/map";
import { ARCHETYPES, archetypeFor } from "../src/raid/model";
import { RaidBattle } from "../src/raid/engine";
import { FORTRESS_COUNT, commanderBounty, lootTarget } from "../src/raid/model";

describe("Durg map", () => {
  it("has a node for every fortress", () => {
    expect(MAP_NODES.length).toBe(FORTRESS_COUNT);
  });

  for (const [w, h] of [[1280, 720], [780, 360], [1920, 1080], [640, 360]] as const) {
    it(`keeps durgs apart, on screen and clear of the header and card at ${w}x${h}`, () => {
      const lay = mapLayout(w, h);
      for (const n of lay.nodes) {
        expect(n.x - lay.r * 1.4).toBeGreaterThanOrEqual(0);
        expect(n.x + lay.r * 1.4).toBeLessThanOrEqual(w);
        // The icon reaches about 1.5 r above the centre; the name and stars about 1.2 r below.
        expect(n.y - lay.r * 1.5).toBeGreaterThan(lay.short ? 38 : 50);
        expect(n.y + lay.r * 1.25).toBeLessThan(lay.card.y);
      }
      for (let i = 0; i < lay.nodes.length; i++) {
        for (let j = i + 1; j < lay.nodes.length; j++) {
          const d = Math.hypot(lay.nodes[i].x - lay.nodes[j].x, lay.nodes[i].y - lay.nodes[j].y);
          expect(d).toBeGreaterThan(lay.r * 2.4);
        }
      }
    });
  }

  it("finds the durg under a tap and nothing on empty paper", () => {
    const lay = mapLayout(1280, 720);
    lay.nodes.forEach((n, i) => expect(nodeAt(lay, n.x, n.y)).toBe(i));
    expect(nodeAt(lay, 2, 2)).toBe(-1);
  });

  it("describes each durg by its commander, with the loot a full raid would carry off", () => {
    const first = durgInfo(0);
    expect(first.foe).toBe("Susharma");
    expect(first.name).toBe("Susharma's Durg");
    expect(first.ability.length).toBeGreaterThan(0);
    expect(first.defenses).toBeGreaterThan(0);
    for (let c = 0; c < FORTRESS_COUNT; c++) {
      const loot = new RaidBattle(c).lootTotal;
      expect(durgInfo(c).gold).toBe(loot.gold + commanderBounty(c));
      expect(durgInfo(c).grain).toBe(loot.grain + commanderBounty(c));
    }
    expect(durgInfo(99).foe).toBe(durgInfo(FORTRESS_COUNT - 1).foe);
  });

  it("holds more loot at every durg down the road, close to its target", () => {
    let prevGold = 0;
    let prevGrain = 0;
    for (let c = 0; c < FORTRESS_COUNT; c++) {
      const loot = new RaidBattle(c).lootTotal;
      const want = lootTarget(c);
      expect(Math.abs(loot.gold - want.gold)).toBeLessThanOrEqual(5);
      expect(Math.abs(loot.grain - want.grain)).toBeLessThanOrEqual(5);
      expect(loot.gold).toBeGreaterThan(prevGold);
      expect(loot.grain).toBeGreaterThan(prevGrain);
      prevGold = loot.gold;
      prevGrain = loot.grain;
    }
  });

  it("tags each durg with its archetype, and every archetype is on the road", () => {
    expect(DURG_EPITHETS.length).toBe(FORTRESS_COUNT);
    for (let c = 0; c < FORTRESS_COUNT; c++) {
      const info = durgInfo(c);
      expect(info.archetype).toBe(archetypeFor(c));
      expect(ARCHETYPES[info.archetype]).toBeDefined();
      expect(info.epithet.length).toBeGreaterThan(3);
    }
    expect(new Set(Array.from({ length: FORTRESS_COUNT }, (_, c) => archetypeFor(c))).size).toBe(Object.keys(ARCHETYPES).length);
  });

});
