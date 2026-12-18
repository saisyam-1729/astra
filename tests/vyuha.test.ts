import { describe, expect, it } from "vitest";
import { COMMANDER_ASTRAS, COMMANDER_SHIELDS, REGIMENTS, VYUHAS, unlockedRegiments } from "../src/vyuha/catalog";
import { VyuhaBattle, integrityScale, integrityStatus } from "../src/vyuha/engine";
import { makeVyuhaCamera, project3D, screenToArena } from "../src/vyuha/render";

describe("Vyuha Warfare (Spec v1.0)", () => {
  it("provides 23 unlockable regiments across 6 classes and 8 iconic Vyuhas", () => {
    expect(REGIMENTS.length).toBe(23);
    expect(VYUHAS.length).toBe(8);
    expect(COMMANDER_ASTRAS.length).toBeGreaterThanOrEqual(5);
    expect(COMMANDER_SHIELDS.length).toBe(4);
    expect(unlockedRegiments(0).length).toBeGreaterThanOrEqual(3);
    expect(unlockedRegiments(9).length).toBe(23);
  });

  it("maintains separate CP (regiments) and Tapas (Astras & Shields) economies", () => {
    const b = new VyuhaBattle(0, 2);
    b.startBattle();
    const cpBefore = b.player.cp;
    const tapasBefore = b.player.tapas;
    b.mode = "DEPLOY";
    b.selectedHandIndex = 0;
    expect(b.useToolAt(0, 0.72)).toBe(true);
    expect(b.player.cp).toBeLessThan(cpBefore);
    expect(b.player.tapas).toBe(tapasBefore);

    const cpAfterDeploy = b.player.cp;
    expect(b.deployShield("player", "kavacha_dome", 0, 0.75)).toBe(true);
    expect(b.player.cp).toBe(cpAfterDeploy);
    expect(b.player.tapas).toBeLessThan(tapasBefore);
  });

  it("recalculates anchor-based Vyuha Integrity and removes bonuses when anchors break", () => {
    const b = new VyuhaBattle(0, 0);
    b.startBattle();
    expect(b.player.integrity).toBe(100);
    expect(integrityStatus(100)).toBe("PERFECT");
    expect(integrityScale(100)).toBe(1.0);
    // Destroy all player anchor units
    for (const u of b.units) {
      if (u.side === "player" && u.isAnchor) u.hp = 0;
    }
    b.step(0.05);
    expect(b.player.integrity).toBe(0);
    expect(integrityStatus(0)).toBe("BROKEN");
    expect(b.effectiveBonuses("player").defenseMul).toBe(1.0);
  });

  it("resolves mid-air Astra-vs-Astra interception via resolveClash()", () => {
    const b = new VyuhaBattle(0, 0);
    b.startBattle();
    b.player.tapas = 100;
    b.enemy.tapas = 100;
    expect(b.launchAstra("enemy", "agni", 0, 0.7, 1.2)).toBe(true);
    expect(b.incomingEnemyAstra).not.toBeNull();
    expect(b.quickIntercept()).toBe(true);
    // Step until both Astras meet in mid-air
    let clashed = false;
    for (let i = 0; i < 60; i++) {
      b.step(0.03);
      for (const ev of b.consumeEvents()) {
        if (ev.text?.includes("MID-AIR CLASH")) clashed = true;
      }
    }
    expect(clashed).toBe(true);
  });

  it("absorbs incoming Astra damage inside a Defensive Shield dome", () => {
    const b = new VyuhaBattle(0, 0);
    b.startBattle();
    b.player.tapas = 100;
    b.enemy.tapas = 100;
    b.deployShield("player", "kavacha_dome", 0, 0.94);
    const shieldHpBefore = b.shields[0].hp;
    const playerHpBefore = b.player.hp;
    b.launchAstra("enemy", "agni", 0, 0.94, 0.4);
    for (let i = 0; i < 20; i++) b.step(0.03);
    expect(b.shields[0]?.hp ?? 0).toBeLessThan(shieldHpBefore);
    expect(b.player.hp).toBeGreaterThan(playerHpBefore - 40);
  });

  it("projects 3D ground coordinates and round-trips screenToArena accurately", () => {
    const cam = makeVyuhaCamera(1280, 720);
    const pt = project3D(0.35, 0, 0.72, cam);
    const back = screenToArena(pt.sx, pt.sy, cam);
    expect(back).not.toBeNull();
    expect(Math.abs(back!.x - 0.35)).toBeLessThan(0.02);
    expect(Math.abs(back!.z - 0.72)).toBeLessThan(0.02);
  });
});
