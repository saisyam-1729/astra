import { describe, expect, it } from "vitest";
import type { Archer } from "../src/engine/types";
import {
  bossAlpha,
  bossDodgeLocked,
  createBossState,
  onBossAstraCast,
  onBossHit,
  onBossPlayerMiss,
  onBossPrecisionReward,
  resolveBossChoice,
  stepBoss,
  type BossCallbacks,
} from "../src/game/bosses";
import { VfxPool } from "../src/render/vfx";

function mockArcher(overrides: Partial<Archer> = {}): Archer {
  return {
    side: "right",
    name: "Foe",
    title: "",
    tint: "#fff",
    hp: 100,
    maxHp: 100,
    tapas: 40,
    x: 1200,
    y: 560,
    anchor: 1200,
    facing: -1,
    alive: true,
    selected: "basic",
    aimAngle: 0,
    aimPower: 0,
    drawing: false,
    stringVib: 0,
    recoil: 0,
    burn: 0,
    burnDps: 0,
    poison: 0,
    poisonDps: 0,
    wheel: 0,
    damaged: false,
    ragdoll: null,
    skill: 0.5,
    diff: 3,
    aura: 0,
    warriorId: "none",
    stun: 0,
    veil: 0,
    blind: 0,
    icchaUsed: false,
    basicCount: 0,
    regenAcc: 0,
    narayana: 0,
    bowed: false,
    enraged: false,
    shotLock: 0,
    horseHp: 40,
    chariotHp: 90,
    horsesDown: false,
    wrecked: false,
    dodgeCd: 0,
    dodgeTo: null,
    armor: 0,
    bowId: "default",
    hitFlash: 0,
    grace: 0,
    fireRecoil: 0,
    horseHit: 0,
    chariotHit: 0,
    aggression: 0.5,
    ...overrides,
  };
}

function noopCb(notes: string[] = []): BossCallbacks {
  return {
    callout: (text) => notes.push(text),
  };
}

describe("Story Mode boss mechanics", () => {
  it("Jayadratha sunset triggers Sudarshana eclipse (1.5x dmg) and rewards headshots with +5s", () => {
    const player = mockArcher({ side: "left", facing: 1, x: 300 });
    const foe = mockArcher({ name: "Jayadratha" });
    const state = createBossState(1, foe)!;
    const notes: string[] = [];
    // Advance into eclipse window (<= 18s left)
    stepBoss(state, 80, player, foe, noopCb(notes));
    expect(state.eclipseActive).toBe(true);
    const hit = onBossHit(state, "basic", false, 20, foe, noopCb(notes));
    expect(hit.damage).toBe(30);
    const before = state.sunsetLeft;
    onBossPrecisionReward(state, foe, noopCb(notes));
    expect(state.sunsetLeft).toBeGreaterThan(before);
  });

  it("Ashwatthama regenerates until 2 headshots shatter the Chintamani gem", () => {
    const player = mockArcher({ side: "left" });
    const foe = mockArcher({ warriorId: "ashwatthama", hp: 70 });
    const state = createBossState(3, foe)!;
    stepBoss(state, 2, player, foe, noopCb());
    expect(foe.hp).toBeGreaterThan(70);
    onBossHit(state, "basic", true, 20, foe, noopCb());
    expect(state.gemBroken).toBe(false);
    onBossHit(state, "basic", true, 20, foe, noopCb());
    expect(state.gemBroken).toBe(true);
    const hpAfter = foe.hp;
    stepBoss(state, 3, player, foe, noopCb());
    expect(foe.hp).toBe(hpAfter);
  });

  it("Bhishma Sharasayya requires 3 consecutive hits below 30% HP and resets on miss", () => {
    const foe = mockArcher({ warriorId: "bhishma", hp: 20, maxHp: 100 });
    const state = createBossState(5, foe)!;
    const h1 = onBossHit(state, "basic", false, 25, foe, noopCb());
    expect(h1.forceSurvive).toBe(true);
    expect(state.pinStreak).toBe(1);
    onBossPlayerMiss(state);
    expect(state.pinStreak).toBe(0);
    onBossHit(state, "basic", false, 25, foe, noopCb());
    onBossHit(state, "basic", false, 25, foe, noopCb());
    const h3 = onBossHit(state, "basic", false, 25, foe, noopCb());
    expect(h3.forceSurvive).toBe(false);
  });

  it("Karna sinks chariot wheel at <=50% HP, locks dodge, and resolves Dharma-Sankata choices", () => {
    const player = mockArcher({ side: "left", tapas: 20 });
    const foe = mockArcher({ warriorId: "karna", hp: 48, maxHp: 100 });
    const state = createBossState(6, foe)!;
    stepBoss(state, 0.1, player, foe, noopCb());
    expect(state.wheelSunk).toBe(true);
    expect(state.dharmaPrompt).toBe(true);
    expect(bossDodgeLocked(state)).toBe(true);
    expect(resolveBossChoice(state, 2, player, foe, noopCb())).toBe(true);
    expect(player.tapas).toBe(55);
    expect(state.dharmaPrompt).toBe(false);
  });

  it("Indrajit enters cloud stealth after casting and raises Nikumbhila Altar at <=35% HP", () => {
    const player = mockArcher({ side: "left" });
    const foe = mockArcher({ warriorId: "indrajit", hp: 80, maxHp: 100 });
    const state = createBossState(8, foe)!;
    onBossAstraCast(state, "naga", foe, noopCb());
    expect(bossAlpha(state)).toBeLessThan(0.5);
    // Shabdavedhi strips stealth
    const reveal = onBossHit(state, "shabdavedhi", false, 20, foe, noopCb());
    expect(state.stealthLeft).toBe(0);
    expect(reveal.damage).toBe(25);
    // Drop below 35% HP -> Nikumbhila Yajna Altar
    foe.hp = 30;
    stepBoss(state, 0.1, player, foe, noopCb());
    expect(state.yajnaStarted).toBe(true);
    expect(state.barrierHp).toBe(75);
    const blocked = onBossHit(state, "basic", false, 20, foe, noopCb());
    expect(blocked.absorbedByBarrier).toBe(true);
    expect(state.barrierHp).toBe(55);
  });

  it("Ravana severs heads on headshots and cauterizes them with Agneyastra", () => {
    const foe = mockArcher({ warriorId: "ravana", hp: 100, maxHp: 100 });
    const state = createBossState(9, foe)!;
    onBossHit(state, "basic", true, 20, foe, noopCb());
    expect(state.headsIntact).toBe(9);
    expect(state.regrowTimers.length).toBe(1);
    onBossHit(state, "agni", false, 20, foe, noopCb());
    expect(state.regrowTimers.length).toBe(0);
    expect(state.headsCauterized).toBe(1);
  });

  it("VfxPool spawns and expires elemental & cosmic flipbook bursts", () => {
    const pool = new VfxPool();
    pool.spawn(400, 300, "brahma", 1, true);
    expect(pool.bursts.length).toBe(1);
    expect(pool.bursts[0].kind).toBe("cosmic");
    pool.step(1.0);
    expect(pool.bursts.length).toBe(0);
  });
});
