import { describe, expect, it } from "vitest";
import { RaidBattle } from "../src/raid/engine";
import { AGNEYA_TOTAL, STAMBHA_RADIUS } from "../src/raid/model";

const centre = (b: { x: number; y: number; size: number }) => ({ x: b.x + b.size / 2, y: b.y + b.size / 2 });

/** Agneyastra damage on one stone building that a ward covers, cast on that building, with the wards up or down. */
function agneyaOnWarded(c: number, wardsUp: boolean): number {
  const b = new RaidBattle(c);
  const wards = b.buildings.filter((x) => x.kind === "tapa_stambha");
  const target = b.buildings.find(
    (x) =>
      x.kind !== "tapa_stambha" && x.kind !== "shivir" && x.kind !== "anna" && x.def.role !== "wall" &&
      wards.some((w) => Math.hypot(centre(w).x - centre(x).x, centre(w).y - centre(x).y) <= STAMBHA_RADIUS - 0.5),
  )!;
  expect(target).toBeDefined();
  if (!wardsUp) for (const w of wards) w.destroyed = true;
  target.hp = target.maxHp = 1e9;
  b.spells.agneya = 1;
  b.cast("agneya", centre(target).x, centre(target).y);
  for (let i = 0; i < 400; i++) b.step(1 / 60);
  return 1e9 - target.hp;
}

describe("raid rule fixes", () => {
  it("fire stops once the raid is over: nothing more falls and no more loot is taken", () => {
    const b = new RaidBattle(2);
    b.stage = "battle";
    const camp = b.buildings.find((x) => x.kind === "shivir" || x.kind === "anna")!;
    camp.burnT = 10;
    b.step(0.5);
    expect(camp.hp).toBeLessThan(camp.maxHp);
    b.surrender();
    const after = { hp: camp.hp, gold: b.gold, grain: b.grain, percent: b.percent, stars: b.stars };
    for (let i = 0; i < 600; i++) b.step(1 / 60);
    expect({ hp: camp.hp, gold: b.gold, grain: b.grain, percent: b.percent, stars: b.stars }).toEqual(after);
  });

  it("a Tapa-Stambha ward cuts Agneyastra to a quarter of its fire", () => {
    const open = agneyaOnWarded(5, false);
    const warded = agneyaOnWarded(5, true);
    expect(open).toBeCloseTo(AGNEYA_TOTAL, -1);
    expect(warded).toBeCloseTo(open * 0.25, -1);
  });

});
