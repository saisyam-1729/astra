import { describe, expect, it } from "vitest";
import { LADDER } from "../src/ai/roster";
import { RaidBattle, type Troop } from "../src/raid/engine";
import { COMMANDERS, COMMANDER_GUARD, commanderBounty } from "../src/raid/model";

/** Lands a troop and puts it straight at (x, y), past its landing drop. */
function place(b: RaidBattle, id: "padati" | "gaja", x: number, y: number): Troop {
  b.army[id] = Math.max(1, b.army[id]);
  b.deploy(id, 0.5, 0.5);
  const t = b.troops[b.troops.length - 1];
  t.x = x;
  t.y = y;
  t.spawnT = 1;
  return t;
}

function run(b: RaidBattle, seconds: number): void {
  for (let t = 0; t < seconds && b.stage !== "over"; t += 0.05) b.step(0.05);
}

describe("raid commanders", () => {
  it("has one commander per fortress, named after its foe", () => {
    expect(COMMANDERS.map((c) => c.name)).toEqual(LADDER.map((o) => o.name));
  });

  it("posts each commander on open ground inside the fortress", () => {
    for (let c = 0; c < COMMANDERS.length; c++) {
      const b = new RaidBattle(c);
      const cmd = b.commander;
      expect(cmd.def.name).toBe(COMMANDERS[c].name);
      expect(b.buildingAt(cmd.x, cmd.y)).toBeNull();
      expect(b.canDeploy(cmd.x, cmd.y)).toBe(false);
    }
  });

  it("stays home with no one near, and goes for a troop inside his guard ring", () => {
    const b = new RaidBattle(0);
    const c = b.commander;
    const far = place(b, "padati", 0.5, 0.5);
    run(b, 3);
    expect(Math.hypot(c.x - c.homeX, c.y - c.homeY)).toBeLessThan(0.2);
    expect(far.hp).toBe(far.maxHp);
    const near = place(b, "padati", c.homeX + COMMANDER_GUARD - 1, c.homeY);
    near.def = { ...near.def, speed: 0, damage: 0 }; // a dummy that neither walks nor fights back
    near.hp = near.maxHp = 1e6;
    run(b, 6);
    expect(c.target).toBe(near);
    expect(near.hp).toBeLessThan(1e6);
  });

  it("is fought back, falls, and pays his bounty", () => {
    const b = new RaidBattle(1);
    const c = b.commander;
    for (let i = 0; i < 8; i++) place(b, "gaja", c.x + 0.6 * Math.cos(i), c.y + 0.6 * Math.sin(i));
    const before = b.gold;
    let fell = false;
    for (let t = 0; t < 40 && !c.dead; t += 0.05) {
      b.step(0.05);
      if (b.consumeEvents().some((e) => e.type === "cmd_fall")) fell = true;
    }
    expect(c.dead).toBe(true);
    expect(fell).toBe(true);
    expect(b.gold - before).toBeGreaterThanOrEqual(commanderBounty(1));
  });

  it("rage heals him once when he drops below half", () => {
    const b = new RaidBattle(0); // Susharma: rage
    const c = b.commander;
    expect(c.def.ability).toBe("rage");
    const t = place(b, "padati", c.x + 0.6, c.y);
    t.def = { ...t.def, damage: 0 };
    t.hp = t.maxHp = 1e6;
    b.damageCommander(c.maxHp * 0.6);
    run(b, 0.2);
    expect(c.raged).toBe(true);
    expect(c.rageT).toBeGreaterThan(0);
    expect(c.hp).toBeGreaterThan(c.maxHp * 0.6);
  });

  it("volleys rain on the troop he shoots at, and quakes hurt everyone near", () => {
    const v = new RaidBattle(5); // Bhishma: volley
    expect(v.commander.def.ability).toBe("volley");
    const a = place(v, "gaja", v.commander.x + 2.5, v.commander.y);
    a.def = { ...a.def, speed: 0, damage: 0 };
    v.commander.abilityCd = 0;
    run(v, 0.1);
    expect(v.strikes.length).toBe(1);
    const hp = a.hp;
    run(v, 1.2);
    expect(v.strikes.length).toBe(0);
    expect(a.hp).toBeLessThan(hp);

    const q = new RaidBattle(2); // Bhagadatta: quake
    expect(q.commander.def.ability).toBe("quake");
    const ts = [0, 1, 2].map((i) => place(q, "gaja", q.commander.x + 0.9 + i * 0.4, q.commander.y));
    for (const t of ts) t.def = { ...t.def, speed: 0, damage: 0 };
    q.commander.abilityCd = 0;
    const before = ts.map((t) => t.hp);
    run(q, 0.06);
    ts.forEach((t, i) => expect(t.hp).toBeLessThan(before[i]));
  });
});
