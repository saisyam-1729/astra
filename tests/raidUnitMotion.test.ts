import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { settings } from "../src/engine/settings";
import { RaidBattle, type Troop } from "../src/raid/engine";
import { RAID_HEROES, TROOPS, TROOP_ORDER, type CommanderStyle, type TroopId } from "../src/raid/model";
import {
  ABILITY_SECONDS, CHOREO, MAX_CORPSES, NEUTRAL_POSE, REDUCED_MOTION_SCALE, RaidMotionTracker, abilityCurve, attackCurve, choreoFor, corpsePose,
  drawCurve, fitTiming, hash01, isRaidMotionEnabled, makeMemory, setRaidMotionEnabled, stepSpring, stepUnitMotion,
  type UnitMotionInput, type UnitMotionPose,
} from "../src/raid/unitMotion";

const STEP = 1 / 60;
const G = globalThis as { __ASTRA_RAID_MOTION__?: boolean };

let nextId = 1000;
function troop(id: TroopId = "padati", over: Partial<Troop> = {}): Troop {
  const def = TROOPS[id];
  return {
    id: nextId++, def, x: 4, y: 5, hp: def.hp, maxHp: def.hp, cd: def.interval, target: null, wall: null, path: [], repathIn: 0,
    attacking: false, sinceBlow: 9, facing: 1, walkPhase: 1, hitFlash: 0, boosted: false, spawnT: 2, stall: 0, stallD: Infinity,
    level: 1, power: 1, ...over,
  };
}

/** A real battle with its troops swapped for ours; the sim is not stepped unless a test does it. */
function battle(troops: Troop[] = []): RaidBattle {
  const b = new RaidBattle(0, undefined, "arjuna", 7);
  b.troops = troops;
  b.stage = "battle";
  return b;
}

/** Runs a troop's timers the way the engine does. */
function tick(t: Troop, dt: number, mode: "idle" | "walk" | "attack"): void {
  t.spawnT += dt;
  t.hitFlash = Math.max(0, t.hitFlash - dt * 5);
  t.sinceBlow += dt;
  t.attacking = mode === "attack";
  if (mode === "walk") t.walkPhase += dt * (6 + t.def.speed * 2.5);
  if (mode === "attack") {
    t.cd -= dt;
    if (t.cd <= 0) {
      t.cd = t.def.interval;
      t.sinceBlow = 0;
    }
  }
}

const NUMBERS = ["bob", "lean", "roll", "squashX", "squashY", "offsetX", "swing", "strike", "draw", "shieldBrace", "stride", "wing", "secondary", "impact", "alpha"] as const;
function expectClose(a: UnitMotionPose, b: UnitMotionPose, tol: number): void {
  for (const k of NUMBERS) expect(Math.abs(a[k] - b[k]), k).toBeLessThanOrEqual(tol);
}

beforeEach(() => {
  delete G.__ASTRA_RAID_MOTION__;
  setRaidMotionEnabled(true);
  settings().reducedMotion = false;
});
afterEach(() => {
  delete G.__ASTRA_RAID_MOTION__;
  setRaidMotionEnabled(true);
  settings().reducedMotion = false;
});

describe("determinism", () => {
  it("gives the same pose for the same inputs", () => {
    const run = () => {
      const t = troop("gaja", { id: 42 });
      const b = battle([t]);
      const m = new RaidMotionTracker();
      for (let i = 0; i < 200; i++) {
        tick(t, STEP, i < 60 ? "walk" : "attack");
        if (i === 90) t.hitFlash = 1;
        m.update(STEP, b);
      }
      return { ...m.troopPose(t) };
    };
    expect(run()).toEqual(run());
  });

  it("keeps a squad out of lockstep", () => {
    const squad = Array.from({ length: 8 }, (_, i) => troop("padati", { id: i + 1 }));
    const b = battle(squad);
    const m = new RaidMotionTracker();
    for (let i = 0; i < 90; i++) m.update(STEP, b);
    expect(new Set(squad.map((t) => m.troopPose(t).squashY.toFixed(5))).size).toBeGreaterThan(5);
    const delays = squad.map((t) => makeMemory(t.id, "padati").delay);
    expect(new Set(delays).size).toBe(8);
    for (const d of delays) expect(d).toBeLessThanOrEqual(0.04);
    expect(hash01(5)).toBe(hash01(5));
  });

  it("uses no Math.random", () => {
    const real = Math.random;
    Math.random = () => { throw new Error("Math.random called"); };
    try {
      const t = troop("garuda");
      const m = new RaidMotionTracker();
      const b = battleQuiet([t], real);
      for (let i = 0; i < 30; i++) m.update(STEP, b);
      b.troops = [];
      m.update(STEP, b);
      corpsePose(m.corpses()[0]);
    } finally {
      Math.random = real;
    }
  });
});

/** Building a battle may use Math.random; only the motion layer is under test. */
function battleQuiet(troops: Troop[], real: () => number): RaidBattle {
  const patched = Math.random;
  Math.random = real;
  const b = battle(troops);
  Math.random = patched;
  return b;
}

describe("never touches the battle", () => {
  it("reads frozen troops and a frozen commander, and leaves the battle's events alone", () => {
    const t = Object.freeze(troop("narayani", { attacking: true, sinceBlow: 0.01, hitFlash: 1 })) as Troop;
    const b = battle([t]);
    Object.freeze(b.commander);
    Object.freeze(b.troops);
    b.events.push({ type: "blow", x: 1, y: 1 });
    const before = JSON.stringify({ c: { ...b.commander, target: null }, e: b.events, stage: b.stage, gold: b.gold });
    const m = new RaidMotionTracker();
    for (let i = 0; i < 20; i++) m.update(STEP, b, b.events);
    expect(JSON.stringify({ c: { ...b.commander, target: null }, e: b.events, stage: b.stage, gold: b.gold })).toBe(before);
  });

  it("a real raid ends the same with and without the tracker watching", () => {
    const real = Math.random;
    const raid = (watch: boolean) => {
      let s = 1;
      Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
      try {
        const b = new RaidBattle(0, undefined, "arjuna", 11);
        const m = new RaidMotionTracker();
        for (let y = 1; y < 28; y += 3) for (const id of TROOP_ORDER) if (b.army[id] > 0) b.deploy(id, 0.5, y);
        b.deployHero(0.5, 14);
        for (let i = 0; i < 60 * 25; i++) {
          b.step(STEP);
          const ev = b.consumeEvents();
          if (watch) m.update(STEP, b, ev);
        }
        return { hp: b.buildings.map((x) => x.hp), troops: b.troops.map((t) => [t.id, t.x, t.y, t.hp]), cmd: b.commander.hp };
      } finally {
        Math.random = real;
      }
    };
    const plain = raid(false);
    expect(plain.troops.length).toBeGreaterThan(0);
    expect(raid(true)).toEqual(plain);
  }, 15_000);
});

describe("frame-rate independence", () => {
  // The sim always runs at 60 Hz; only the rendered frames differ.
  const scene = (fps: number, id: TroopId) => {
    const t = troop(id, { id: 77, cd: 0.3 });
    const b = battle([t]);
    const m = new RaidMotionTracker();
    let strikes = 0;
    let acc = 0;
    let n = 0;
    for (let f = 0; f < fps * 2; f++) {
      acc += 1 / fps;
      while (acc >= STEP - 1e-9) {
        acc -= STEP;
        tick(t, STEP, n < 40 ? "walk" : "attack");
        if (n === 66) t.hitFlash = 1;
        n++;
      }
      m.update(1 / fps, b);
      if (m.troopPose(t).struck) strikes++;
    }
    return { pose: { ...m.troopPose(t) }, strikes };
  };
  for (const id of TROOP_ORDER) {
    it(`${id}: 30, 60 and 120 fps agree`, () => {
      const at60 = scene(60, id);
      expect(at60.strikes).toBeGreaterThan(0);
      for (const fps of [30, 120]) {
        const other = scene(fps, id);
        expectClose(other.pose, at60.pose, 0.03);
        expect(other.strikes).toBe(at60.strikes);
      }
    });
  }

  it("splits the flinch spring exactly", () => {
    const a = { x: 0.2, v: 30 };
    const c = { x: 0.2, v: 30 };
    stepSpring(a, 0.1);
    for (let i = 0; i < 10; i++) stepSpring(c, 0.01);
    expect(a.x).toBeCloseTo(c.x, 9);
    expect(a.v).toBeCloseTo(c.v, 7);
  });

  it("does not see walking or hits flicker on frames that hold no sim step", () => {
    const t = troop("padati", { hitFlash: 1 });
    const b = battle([t]);
    const m = new RaidMotionTracker();
    m.update(STEP, b);
    for (let i = 0; i < 240; i++) {
      if (i % 4 === 0) tick(t, STEP, "walk"); // slow motion: one sim step per four frames
      m.update(STEP / 4, b);
      expect(m.troopPose(t).state).not.toBe("hit");
      if (i > 8) expect(m.troopPose(t).state).toBe("walk");
    }
  });
});

describe("states", () => {
  const run = (t: Troop, mode: "idle" | "walk" | "attack", secs: number, m: RaidMotionTracker, b: RaidBattle) => {
    for (let i = 0; i < Math.round(secs * 60); i++) {
      tick(t, STEP, mode);
      m.update(STEP, b);
    }
    return m.troopPose(t);
  };

  it("goes spawn, walk, attack, walk, idle", () => {
    const t = troop("padati", { spawnT: 0, cd: 0.3 });
    const b = battle([t]);
    const m = new RaidMotionTracker();
    expect(run(t, "idle", 0.2, m, b).state).toBe("spawn");
    expect(run(t, "idle", 0.22, m, b).squashY).toBeLessThan(0.9);
    expect(run(t, "walk", 0.4, m, b).state).toBe("walk");
    expect(run(t, "attack", 0.1, m, b).state).toBe("attack");
    expect(run(t, "walk", 0.2, m, b).state).toBe("walk");
    const idle = run(t, "idle", 0.5, m, b);
    expect(idle.state).toBe("idle");
    expect(idle.stateTime).toBeGreaterThan(0.2);
  });

  it("flinches back when hit, less for heavy units, and settles", () => {
    const peak = (id: TroopId) => {
      const t = troop(id);
      const b = battle([t]);
      const m = new RaidMotionTracker();
      run(t, "idle", 0.5, m, b);
      t.hitFlash = 1;
      m.update(STEP, b);
      expect(m.troopPose(t).state).toBe("hit");
      let back = 0;
      for (let i = 0; i < 12; i++) {
        tick(t, STEP, "idle");
        m.update(STEP, b);
        back = Math.min(back, m.troopPose(t).lean);
      }
      expect(Math.abs(run(t, "idle", 0.6, m, b).lean)).toBeLessThan(0.01);
      return back;
    };
    const foot = peak("padati");
    const heavy = peak("mahagaja");
    expect(foot).toBeLessThan(-0.15);
    expect(heavy).toBeLessThan(-0.02);
    expect(heavy).toBeGreaterThan(foot * 0.5);
  });

  it("stays bounded under constant fire", () => {
    const t = troop("vanara");
    const b = battle([t]);
    const m = new RaidMotionTracker();
    m.update(STEP, b);
    for (let i = 0; i < 300; i++) {
      t.hitFlash = 1;
      t.hp -= 0.01;
      m.update(STEP, b);
      expect(Math.abs(m.troopPose(t).lean)).toBeLessThan(0.7);
    }
  });

  it("names stun, root and slow, but an attacking unit still reads as attacking", () => {
    for (const [field, state] of [["stunT", "stunned"], ["rootT", "rooted"], ["slowT", "slowed"]] as const) {
      const t = troop("padati", { [field]: 2 });
      const b = battle([t]);
      const m = new RaidMotionTracker();
      expect(run(t, "walk", 0.3, m, b).state).toBe(state);
      expect(run(t, "attack", 0.3, m, b).state).toBe("attack");
    }
  });

  it("blends walk into attack and back without popping", () => {
    for (const id of TROOP_ORDER) {
      const t = troop(id, { cd: 0.3 });
      const b = battle([t]);
      const m = new RaidMotionTracker();
      run(t, "walk", 0.5, m, b);
      let last = { ...m.troopPose(t) };
      const watch = (mode: "walk" | "attack", frames: number) => {
        for (let i = 0; i < frames; i++) {
          tick(t, STEP, mode);
          m.update(STEP, b);
          const p = m.troopPose(t);
          // The strike itself is fast on purpose; the switch of state must not be.
          expect(Math.abs(p.lean - last.lean), `${id} lean`).toBeLessThan(0.3);
          // Contact squashes the body at once, as an accent; nothing else may.
          if (!p.struck) expect(Math.abs(p.squashY - last.squashY), `${id} squash`).toBeLessThan(0.08);
          last = { ...p };
        }
      };
      watch("attack", 150);
      watch("walk", 30);
    }
  });

  it("stands down once the raid is over", () => {
    const t = troop("gaja", { cd: 0.2, attacking: true });
    const b = battle([t]);
    const m = new RaidMotionTracker();
    for (let i = 0; i < 20; i++) m.update(STEP, b);
    expect(m.troopPose(t).strike).toBeLessThan(-0.5);
    b.stage = "over";
    for (let i = 0; i < 40; i++) m.update(STEP, b);
    expect(Math.abs(m.troopPose(t).strike)).toBeLessThan(0.01);
    expect(m.troopPose(t).state).toBe("idle");
  });

  it("rallied troops stand taller and cloaked heroes fade", () => {
    const plain = troop("padati", { id: 5 });
    const rallied = troop("padati", { id: 5, bannerBoosted: true });
    const pose = (t: Troop) => {
      const b = battle([t]);
      const m = new RaidMotionTracker();
      return run(t, "idle", 1, m, b);
    };
    expect(pose(rallied).bob).toBeGreaterThan(pose(plain).bob + 0.02);
    expect(pose(troop("padati", { cloakedT: 3 })).alpha).toBeCloseTo(0.5, 2);
  });
});

describe("attacks", () => {
  const styles: [string, UnitMotionInput["kind"], CommanderStyle | undefined, number][] = [
    ...TROOP_ORDER.map((id) => [id, id, undefined, TROOPS[id].interval] as [string, TroopId, undefined, number]),
    ...Object.values(RAID_HEROES).map((h) => [h.id, "hero", h.style, h.interval] as [string, "hero", CommanderStyle, number]),
    ["commander blade", "commander", "blade", 1.0], ["commander bow", "commander", "bow", 1.15], ["commander giant", "commander", "giant", 1.7],
  ];
  for (const [name, kind, style, interval] of styles) {
    it(`${name}: winds up, lands on the blow, and recovers in ${interval}s`, () => {
      const ch = choreoFor(kind, style);
      const s = fitTiming(ch.time, interval);
      const dt = 1 / 240;
      const curve: number[] = [];
      const n = Math.round(interval / dt);
      for (let i = 0; i <= n; i++) {
        const since = i * dt;
        const toBlow = interval - since;
        curve.push(ch.family === "bow" ? drawCurve(ch.time, s, toBlow, since) : attackCurve(ch.time, s, toBlow, since));
      }
      if (ch.family === "bow") {
        // Full draw through the release, slack straight after, then a ramp back up.
        expect(curve[n]).toBeCloseTo(1, 5);
        expect(curve[Math.round(0.06 / dt)]).toBeLessThan(0.05);
      } else {
        const low = curve.indexOf(Math.min(...curve));
        expect(curve[low]).toBeCloseTo(-1, 2);
        expect(low).toBeLessThan(n);
        expect(curve[n]).toBeCloseTo(1, 5);
        expect(curve[0]).toBeCloseTo(1, 5);
      }
      // At rest at some point between one blow and the next wind-up.
      expect(Math.min(...curve.map(Math.abs))).toBeLessThan(0.05);
      // Nothing moves faster than the strike itself (its top speed is 4 / strike) or, for archers, the 0.05 s release.
      const fastest = dt * (ch.family === "bow" ? 1 / 0.05 : 4 / (ch.time.strike * s));
      for (let i = 1; i < curve.length; i++) expect(Math.abs(curve[i] - curve[i - 1])).toBeLessThanOrEqual(fastest + 1e-9);
    });
  }

  it("impact peaks as the strike lands, once per blow", () => {
    for (const id of TROOP_ORDER) {
      const t = troop(id, { cd: 0.5 });
      const b = battle([t]);
      const m = new RaidMotionTracker();
      let blows = 0;
      let strikes = 0;
      for (let i = 0; i < 60 * 5; i++) {
        tick(t, STEP, "attack");
        if (t.sinceBlow === 0) blows++;
        m.update(STEP, b);
        const p = m.troopPose(t);
        if (!p.struck) continue;
        strikes++;
        expect(p.impact, id).toBeGreaterThan(0.75);
        expect(t.sinceBlow, id).toBeLessThan(0.06);
        if (CHOREO[id].family !== "bow") expect(p.strike, id).toBeGreaterThan(0.85);
      }
      expect(blows).toBeGreaterThan(1);
      expect(Math.abs(strikes - blows)).toBeLessThanOrEqual(1);
    }
  });

  it("a hasted unit still completes its swing", () => {
    // Vayavya, a hero ability and a banner together: the cooldown runs almost three times as fast.
    const t = troop("mahagaja", { boosted: true, cd: 0.3 });
    const b = battle([t]);
    const m = new RaidMotionTracker();
    let low = 0;
    let high = 0;
    for (let i = 0; i < 180; i++) {
      tick(t, STEP, "attack");
      t.cd -= STEP * 1.9;
      m.update(STEP, b);
      const p = m.troopPose(t);
      low = Math.min(low, p.strike);
      high = Math.max(high, p.strike);
      expect(Math.abs(p.strike)).toBeLessThan(1.3);
    }
    expect(low).toBeLessThan(-0.85);
    expect(high).toBeGreaterThan(0.85);
  });

  it("each troop moves in its own way", () => {
    const peak = (id: TroopId, key: "bob" | "draw" | "shieldBrace" | "wing" | "offsetX") => {
      const t = troop(id, { cd: 0.5 });
      const b = battle([t]);
      const m = new RaidMotionTracker();
      let max = 0;
      for (let i = 0; i < 120; i++) {
        tick(t, STEP, "attack");
        m.update(STEP, b);
        max = Math.max(max, Math.abs(m.troopPose(t)[key]));
      }
      return max;
    };
    expect(peak("vanara", "bob")).toBeGreaterThan(0.4);
    expect(peak("padati", "bob")).toBeLessThan(0.1);
    expect(peak("dhanurdhara", "draw")).toBeGreaterThan(0.95);
    expect(peak("mantrika", "draw")).toBeGreaterThan(0.95);
    expect(peak("padati", "draw")).toBe(0);
    expect(peak("narayani", "shieldBrace")).toBeGreaterThan(0.9);
    expect(peak("gaja", "shieldBrace")).toBe(0);
    expect(peak("garuda", "wing")).toBeGreaterThan(0.5);
    expect(peak("ashvarohi", "offsetX")).toBeGreaterThan(peak("gaja", "offsetX"));
  });
});

describe("abilities", () => {
  it("plays the hero's move when his ability timer jumps, then lets go", () => {
    const b = new RaidBattle(0, undefined, "kumbhakarna", 3);
    b.stage = "battle";
    const def = RAID_HEROES.kumbhakarna;
    const h = troop("gaja", { heroId: "kumbhakarna", heroDef: def, heroActiveT: 0 });
    b.troops = [h];
    const m = new RaidMotionTracker();
    for (let i = 0; i < 30; i++) m.update(STEP, b);
    h.heroActiveT = 4;
    let low = 0;
    let high = 0;
    for (let i = 0; i < 30; i++) {
      m.update(STEP, b);
      h.heroActiveT -= STEP;
      expect(m.troopPose(h).state).toBe("ability");
      low = Math.min(low, m.troopPose(h).strike);
      high = Math.max(high, m.troopPose(h).strike);
    }
    expect(low).toBeLessThan(-0.7);
    expect(high).toBeGreaterThan(0.8);
    for (let i = 0; i < 60; i++) m.update(STEP, b);
    expect(m.troopPose(h).state).toBe("idle");
  });

  it("also takes the cue from the event when the timer does not rise", () => {
    const h = troop("dhanurdhara", { heroId: "bhishma", heroDef: RAID_HEROES.bhishma, heroActiveT: 5 });
    const b = battle([h]);
    const m = new RaidMotionTracker();
    m.update(STEP, b);
    expect(m.troopPose(h).state).not.toBe("ability");
    m.update(STEP, b, [{ type: "hero_ability", x: h.x, y: h.y }]);
    expect(m.troopPose(h).state).toBe("ability");
  });

  it("plays the commander's move from his own timer", () => {
    const b = battle();
    const m = new RaidMotionTracker();
    m.update(STEP, b);
    expect(m.commanderPose(b.commander).state).toBe("idle");
    b.commander.sinceAbility = 0.05;
    m.update(STEP, b);
    expect(m.commanderPose(b.commander).state).toBe("ability");
  });

  it("every move starts and ends at rest", () => {
    for (const move of Object.keys(ABILITY_SECONDS) as (keyof typeof ABILITY_SECONDS)[]) {
      for (const age of [0, ABILITY_SECONDS[move] - 1e-4]) {
        const a = abilityCurve(move, age);
        expect(Math.abs(a.strike) + a.draw + Math.abs(a.lift), `${move} ${age}`).toBeLessThan(0.05);
      }
    }
  });
});

describe("corpses", () => {
  it("leaves one ghost where the troop fell, which topples, fades and goes", () => {
    const t = troop("gaja", { x: 9, y: 3, facing: -1 });
    const b = battle([t]);
    const m = new RaidMotionTracker();
    m.update(STEP, b);
    t.x = 9.5; // moved in the very step it died
    t.hp = 0;
    b.troops = [];
    m.update(STEP, b);
    expect(m.corpses()).toHaveLength(1);
    const g = m.corpses()[0];
    expect(g).toMatchObject({ key: `t:${t.id}`, kind: "gaja", troopId: "gaja", hero: false, x: 9.5, y: 3, facing: -1, age: 0, flying: false });
    expect(corpsePose(g)).toMatchObject({ topple: 0, slide: 0, drop: 1, sink: 0, alpha: 1 });
    for (let i = 0; i < 40; i++) m.update(STEP, b);
    expect(m.corpses()).toHaveLength(1);
    expect(corpsePose(g).topple).toBeGreaterThan(1);
    for (let i = 0; i < 30; i++) m.update(STEP, b);
    expect(corpsePose(g).alpha).toBeLessThan(0.7);
    for (let i = 0; i < 30; i++) m.update(STEP, b);
    expect(m.corpses()).toHaveLength(0);
  });

  it("drops flyers out of the sky before they fade", () => {
    const t = troop("garuda");
    const b = battle([t]);
    const m = new RaidMotionTracker();
    m.update(STEP, b);
    b.troops = [];
    m.update(STEP, b);
    const g = m.corpses()[0];
    expect(g.flying).toBe(true);
    expect(corpsePose(g).drop).toBe(0);
    for (let i = 0; i < 26; i++) m.update(STEP, b);
    expect(corpsePose(g)).toMatchObject({ drop: 1, alpha: 1 });
  });

  it("keeps at most the newest 48", () => {
    const many = Array.from({ length: 60 }, () => troop("padati"));
    const b = battle(many);
    const m = new RaidMotionTracker();
    m.update(STEP, b);
    b.troops = [];
    m.update(STEP, b);
    expect(m.corpses()).toHaveLength(MAX_CORPSES);
    expect(m.corpses()[MAX_CORPSES - 1].key).toBe(`t:${many[59].id}`);
    expect(m.corpses().some((g) => g.key === `t:${many[0].id}`)).toBe(false);
  });

  it("lays the hero and the commander down once, with their style", () => {
    const h = troop("dhanurdhara", { heroId: "arjuna", heroDef: RAID_HEROES.arjuna });
    const b = battle([h]);
    const m = new RaidMotionTracker();
    m.update(STEP, b);
    b.troops = [];
    b.commander.dead = true;
    for (let i = 0; i < 5; i++) m.update(STEP, b);
    expect(m.corpses()).toHaveLength(2);
    expect(m.corpses()[0]).toMatchObject({ kind: "hero", hero: true, heroId: "arjuna", style: "bow", troopId: null });
    expect(m.corpses()[1]).toMatchObject({ key: "cmd", kind: "commander", style: b.commander.def.style });
    expect(m.commanderPose(b.commander).state).toBe("dead");
  });

  it("starts clean on a new battle", () => {
    const b = battle([troop()]);
    const m = new RaidMotionTracker();
    m.update(STEP, b);
    b.troops = [];
    m.update(STEP, b);
    expect(m.corpses()).toHaveLength(1);
    const next = battle([]);
    next.commander.dead = true;
    m.update(STEP, next);
    expect(m.corpses()).toHaveLength(0);
  });
});

describe("switches", () => {
  it("off: neutral poses, no corpses, and nothing replayed when it comes back on", () => {
    const t = troop("padati", { attacking: true, sinceBlow: 0.02, hitFlash: 1 });
    const b = battle([t]);
    const m = new RaidMotionTracker();
    m.update(STEP, b);
    setRaidMotionEnabled(false);
    m.update(STEP, b);
    expect(m.troopPose(t)).toEqual(NEUTRAL_POSE);
    expect(m.commanderPose(b.commander)).toEqual(NEUTRAL_POSE);
    b.troops = [];
    b.commander.dead = true;
    m.update(STEP, b);
    setRaidMotionEnabled(true);
    m.update(STEP, b);
    expect(m.corpses()).toHaveLength(0);
  });

  it("the global override beats the setting", () => {
    G.__ASTRA_RAID_MOTION__ = false;
    expect(isRaidMotionEnabled()).toBe(false);
    setRaidMotionEnabled(false);
    G.__ASTRA_RAID_MOTION__ = true;
    expect(isRaidMotionEnabled()).toBe(true);
  });

  it("reduced motion shrinks body movement but keeps the weapon readable", () => {
    const pose = (reduced: boolean) => {
      settings().reducedMotion = reduced;
      const t = troop("padati", { id: 9, cd: 0.5 });
      const b = battle([t]);
      const m = new RaidMotionTracker();
      let p = { ...NEUTRAL_POSE };
      for (let i = 0; i < 60 && !p.struck; i++) {
        tick(t, STEP, "attack");
        m.update(STEP, b);
        p = { ...m.troopPose(t) };
      }
      return p;
    };
    const full = pose(false);
    const calm = pose(true);
    expect(full.offsetX).toBeGreaterThan(0.1);
    expect(calm.offsetX).toBeCloseTo(full.offsetX * REDUCED_MOTION_SCALE, 6);
    expect(calm.lean).toBeCloseTo(full.lean * REDUCED_MOTION_SCALE, 6);
    expect(calm.swing).toBeCloseTo(full.swing, 6);
  });
});

describe("cost", () => {
  it("handles 120 units well inside half a millisecond a frame", () => {
    const army = Array.from({ length: 120 }, (_, i) => troop(TROOP_ORDER[i % TROOP_ORDER.length]));
    const b = battle(army);
    const m = new RaidMotionTracker();
    const spent: number[] = [];
    for (let i = 0; i < 600; i++) {
      for (const t of army) tick(t, STEP, i % 200 < 80 ? "walk" : "attack");
      const s = performance.now();
      m.update(STEP, b);
      spent.push(performance.now() - s);
    }
    spent.sort((a, c) => a - c);
    console.log(`motion layer, 120 units: median ${spent[300].toFixed(3)} ms, p95 ${spent[570].toFixed(3)} ms`);
    expect(spent[300]).toBeLessThan(0.5);
  });

  it("reuses pose objects", () => {
    const t = troop();
    const b = battle([t]);
    const m = new RaidMotionTracker();
    m.update(STEP, b);
    const p = m.troopPose(t);
    m.update(STEP, b);
    expect(m.troopPose(t)).toBe(p);
    expect(stepUnitMotion).toBeTypeOf("function");
  });
});
