import { describe, expect, it } from "vitest";
import { RaidBattle, bankRaid, buyUpgrade, freshProgress, parseProgress } from "../src/raid/engine";
import { MAX_TROOP_LEVEL, TROOPS, levelMul, upgradeCost } from "../src/raid/model";

describe("raid armoury", () => {
  it("reads old star-only saves and junk safely", () => {
    const p = parseProgress(JSON.stringify({ stars: [3, 1, 9, -2] }));
    expect(p.stars.slice(0, 4)).toEqual([3, 1, 3, 0]);
    expect(p.gold).toBe(0);
    expect(p.levels.gaja).toBe(1);
    expect(parseProgress("not json").levels.padati).toBe(1);
    const q = parseProgress(JSON.stringify({ gold: 50.7, grain: "x", levels: { padati: 99, vanara: 0 } }));
    expect(q.gold).toBe(50);
    expect(q.grain).toBe(0);
    expect(q.levels.padati).toBe(MAX_TROOP_LEVEL);
    expect(q.levels.vanara).toBe(1);
  });

  it("banks loot every raid and keeps the best stars", () => {
    const p = freshProgress();
    expect(bankRaid(p, 2, 2, 400.9, 300)).toBe(true);
    expect(bankRaid(p, 2, 1, 100, 100)).toBe(false);
    expect(p.stars[2]).toBe(2);
    expect(p.gold).toBe(500);
    expect(p.grain).toBe(400);
  });

  it("spends loot on levels and stops at the cap", () => {
    const p = freshProgress();
    expect(buyUpgrade(p, "padati")).toBe(false);
    p.gold = 1e6;
    p.grain = 1e6;
    let spent = 0;
    for (let l = 1; l < MAX_TROOP_LEVEL; l++) spent += upgradeCost("padati", l)!.gold;
    for (let i = 0; i < 10; i++) buyUpgrade(p, "padati");
    expect(p.levels.padati).toBe(MAX_TROOP_LEVEL);
    expect(1e6 - p.gold).toBe(spent);
    expect(upgradeCost("padati", MAX_TROOP_LEVEL)).toBeNull();
  });

  it("levelled troops land with more hit points and hit harder", () => {
    const weak = new RaidBattle(0);
    const strong = new RaidBattle(0, { padati: 4, dhanurdhara: 1, ashvarohi: 1, gaja: 1, vanara: 1 });
    weak.deploy("padati", 0.5, 0.5);
    strong.deploy("padati", 0.5, 0.5);
    expect(weak.troops[0].maxHp).toBe(TROOPS.padati.hp);
    expect(strong.troops[0].maxHp).toBe(Math.round(TROOPS.padati.hp * levelMul(4)));
    // Same fight, stronger army: the levelled one does at least as much damage by the bell.
    const fight = (b: RaidBattle) => {
      for (let i = 0; i < 20; i++) b.deploy("padati", 0.5 + (i % 4), 0.5);
      for (let t = 0; t < 60 && b.stage !== "over"; t += 0.05) b.step(0.05);
      return b.percent;
    };
    expect(fight(new RaidBattle(0, { padati: 5, dhanurdhara: 1, ashvarohi: 1, gaja: 1, vanara: 1 }))).toBeGreaterThanOrEqual(fight(new RaidBattle(0)));
  });
});
