import { describe, expect, it } from "vitest";
import {
  RaidBattle, bankCommanderDuel, duelClearBonus, freshProgress, parseProgress,
} from "../src/raid/engine";
import {
  HOUSING, armyHousing, defaultFortressSeed, fortressPlan, housingBudget, troopUnlocked,
} from "../src/raid/model";
import { dailyChapter, dailyModifier, dailySeed, remixSeed, utcDaySeed } from "../src/raid/map";

describe("Pre-raid army housing", () => {
  it("uses the stated housing costs and a chapter budget from the default army", () => {
    expect(HOUSING).toEqual({
      padati: 1, dhanurdhara: 1, vanara: 1, ashvarohi: 2, mantrika: 2, narayani: 3, garuda: 3, gaja: 5, mahagaja: 7, setu_vanara: 2,
    });
    const b = new RaidBattle(0);
    expect(b.housingCap).toBe(housingBudget(0));
    expect(armyHousing(b.army)).toBe(b.housingCap);
    expect(troopUnlocked(0, "padati")).toBe(true);
    expect(troopUnlocked(0, "garuda")).toBe(false);
    expect(troopUnlocked(4, "garuda")).toBe(true);
  });

  it("lets scouting swap unlocked troops inside the budget and keeps the default army otherwise", () => {
    const b = new RaidBattle(0);
    const start = { ...b.army };
    expect(b.adjustArmy("padati", -1)).toBe(true);
    expect(b.adjustArmy("gaja", 1)).toBe(false);
    expect(b.adjustArmy("dhanurdhara", 1)).toBe(true);
    expect(armyHousing(b.army)).toBeLessThanOrEqual(b.housingCap);
    b.resetArmy();
    expect(b.army).toEqual(start);
    b.stage = "battle";
    expect(b.adjustArmy("padati", -1)).toBe(false);
  });
});

describe("Commander duel payoff", () => {
  it("defaults duelsWon and pays a first-clear treasury once", () => {
    expect(freshProgress().duelsWon).toEqual(Array.from({ length: 10 }, () => false));
    expect(parseProgress(JSON.stringify({ stars: [1] })).duelsWon).toEqual(Array.from({ length: 10 }, () => false));
    const p = parseProgress(JSON.stringify({ stars: [1], duelsWon: [true, false] }));
    expect(p.duelsWon[0]).toBe(true);
    expect(p.duelsWon[1]).toBe(false);
    const q = freshProgress();
    expect(duelClearBonus(2)).toBe(550);
    expect(bankCommanderDuel(q, 2)).toBe(true);
    expect(q.gold).toBe(550);
    expect(q.grain).toBe(550);
    expect(q.duelsWon[2]).toBe(true);
    expect(bankCommanderDuel(q, 2)).toBe(false);
    expect(q.gold).toBe(550);
  });
});

describe("Daily Durg seed and remix", () => {
  it("keeps the default fortress seed deterministic and lets an optional seed remix the layout", () => {
    expect(fortressPlan(3).buildings).toEqual(fortressPlan(3, defaultFortressSeed(3)).buildings);
    const a = fortressPlan(4);
    const b = fortressPlan(4, remixSeed(4));
    expect(a.buildings).not.toEqual(b.buildings);
    expect(new RaidBattle(4).plan.buildings).toEqual(a.buildings);
  });

  it("picks a daily chapter, seed and rotating modifier from a UTC day", () => {
    const day = utcDaySeed(new Date(Date.UTC(2026, 11, 24)));
    expect(dailyChapter(0, day)).toBe(0);
    expect(dailyChapter(9, day)).toBeGreaterThanOrEqual(0);
    expect(dailyChapter(9, day)).toBeLessThanOrEqual(9);
    expect(["night", "garuda", "agni", "open"]).toContain(dailyModifier(day).id);
    expect(dailySeed(2, day)).toBe(dailySeed(2, day));
    expect(dailySeed(2, day)).not.toBe(defaultFortressSeed(2));
  });

  it("applies Daily modifiers without changing a default raid", () => {
    const plain = new RaidBattle(6);
    expect(plain.modifier).toBeNull();
    expect(plain.buildings.some((b) => b.kind === "wall" && !b.destroyed)).toBe(true);
    const open = new RaidBattle(6, undefined, "arjuna", dailySeed(6, 10), "open");
    expect(open.buildings.filter((b) => b.def.role === "wall").every((b) => b.destroyed)).toBe(true);
    expect(open.terrain.every((t) => t === 0)).toBe(true);
    const swarm = new RaidBattle(4, undefined, "arjuna", dailySeed(4, 11), "garuda");
    expect(swarm.army.garuda).toBe(fortressPlan(4).army.garuda + 3);
  });
});
