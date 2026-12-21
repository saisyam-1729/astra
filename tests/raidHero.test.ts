import { describe, expect, it } from "vitest";
import { RaidBattle } from "../src/raid/engine";
import { GRID, RAID_HEROES } from "../src/raid/model";

function findDeploySpot(b: RaidBattle): { x: number; y: number } {
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (b.canDeploy(x + 0.5, y + 0.5)) return { x: x + 0.5, y: y + 0.5 };
    }
  }
  return { x: 0.5, y: 0.5 };
}

describe("Raid Hero Warrior Deployment", () => {
  it("defines distinct Hero profiles for all 10 playable warriors", () => {
    expect(Object.keys(RAID_HEROES).length).toBe(10);
    expect(RAID_HEROES.arjuna.ability).toBe("volley");
    expect(RAID_HEROES.karna.ability).toBe("kavacha");
    expect(RAID_HEROES.bhishma.ability).toBe("vow");
    expect(RAID_HEROES.indrajit.ability).toBe("cloak");
  });

  it("deploys the Hero once per raid and triggers Arjuna's Gandiva Volley ability", () => {
    const b = new RaidBattle(0, undefined, "arjuna");
    const spot = findDeploySpot(b);
    b.selected = { kind: "hero", id: "arjuna" };
    expect(b.act(spot.x, spot.y)).toBe(true);
    expect(b.heroDeployed).toBe(true);
    expect(b.hero).not.toBeNull();
    expect(b.stage).toBe("battle");
    // Cannot deploy a second time
    expect(b.deployHero(spot.x, spot.y)).toBe(false);
    // Trigger Gandiva Volley
    expect(b.triggerHeroAbility()).toBe(true);
    expect(b.heroAbilityUsed).toBe(true);
    expect(b.shots.length).toBeGreaterThanOrEqual(3);
    expect((b.hero?.heroActiveT ?? 0)).toBeGreaterThan(5);
    // Cannot trigger twice
    expect(b.triggerHeroAbility()).toBe(false);
  });

  it("Karna gains Kavacha armor shield and Bhishma survives a lethal blow via Iccha Mrityu", () => {
    const k = new RaidBattle(0, undefined, "karna");
    const ks = findDeploySpot(k);
    k.deployHero(ks.x, ks.y);
    const armorBefore = k.hero!.heroArmor ?? 0;
    k.triggerHeroAbility();
    expect((k.hero!.heroArmor ?? 0)).toBeGreaterThan(armorBefore + 300);

    const bh = new RaidBattle(0, undefined, "bhishma");
    const bs = findDeploySpot(bh);
    bh.deployHero(bs.x, bs.y);
    bh.hero!.hp = 10;
    // Trigger lethal damage through internal step via enemy shot or direct damage simulation
    bh.shots.push({
      id: 999, kind: "arrow", x0: bs.x, y0: bs.y, x1: bs.x, y1: bs.y,
      t: 0.99, dur: 1.0, arc: 0.2, damage: 500, splash: 0, troopId: bh.hero!.id,
    });
    bh.step(0.05);
    expect(bh.hero!.icchaUsed).toBe(true);
    expect(bh.hero!.hp).toBe(1);
  });

  it("Indrajit's Mayavi Cloak hides him from towers and Hero-vs-Commander clash fires in range", () => {
    const b = new RaidBattle(0, undefined, "indrajit");
    const spot = findDeploySpot(b);
    b.deployHero(spot.x, spot.y);
    b.triggerHeroAbility();
    expect((b.hero!.cloakedT ?? 0)).toBeGreaterThan(4);

    // Move hero near defending commander to trigger courtyard clash event
    b.consumeEvents();
    b.hero!.x = b.commander.x - 2;
    b.hero!.y = b.commander.y;
    b.step(0.05);
    const events = b.consumeEvents();
    expect(events.some((e) => e.type === "hero_clash")).toBe(true);
  });
});
