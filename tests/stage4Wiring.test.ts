import { describe, expect, it } from "vitest";
import {
  colorblindDeployDash,
  colorblindRangeDash,
  dodgeButtonXs,
  raidActionButtonX,
  scaledHudSize,
} from "../src/ui/a11yHud";
import {
  CHRONICLE_PAGE_SIZE,
  chroniclePageCount,
  chroniclePageSlice,
  chronicleRowDetail,
  chronicleRowTitle,
} from "../src/ui/chronicleView";
import { breakdownFor, postMatchCardHeight } from "../src/ui/postMatchCard";
import { applySpectacleCamera, idleSpectacleSample, worldFocusToScreen } from "../src/ui/spectacleOverlay";
import { damageByDefenceFromRaid } from "../src/ui/stage4Match";
import { buildDuelSummary, buildRaidSummary, formatPostMatchBreakdown } from "../src/progression/chronicle";
import { SpectacleController } from "../src/render/spectacle";
import { hudFontScale, settings } from "../src/engine/settings";
import { RaidBattle } from "../src/raid/engine";
import { VfxPool } from "../src/render/vfx";

describe("Stage 4 chronicle view helpers", () => {
  it("pages recent battles and labels duel/raid rows", () => {
    const duel = buildDuelSummary({
      chapter: 0,
      opponentName: "Susharma",
      warriorId: "arjuna",
      won: true,
      seconds: 41,
      shotsFired: 10,
      hitsLanded: 7,
      headshots: 2,
      astraShots: 3,
      clashesWon: 1,
      damageDealt: 96,
      damageTaken: 12,
      timestamp: 2000,
    });
    const raid = buildRaidSummary({
      chapter: 1,
      fortName: "Matsya Durg",
      stars: 2,
      percent: 74,
      seconds: 110,
      heroId: "arjuna",
      bonusDone: false,
      peethaCaptured: true,
      troopsDeployed: 20,
      troopsLost: 6,
      astrasCast: 3,
      timestamp: 3000,
    });
    const entries = [raid, duel, ...Array.from({ length: 6 }, (_, i) => ({ ...duel, id: `d${i}`, timestamp: 1000 - i }))];
    expect(chroniclePageCount(entries)).toBe(Math.ceil(entries.length / CHRONICLE_PAGE_SIZE));
    expect(chroniclePageSlice(entries, 0)).toHaveLength(CHRONICLE_PAGE_SIZE);
    const lastPage = chroniclePageSlice(entries, 99);
    expect(lastPage.length).toBeGreaterThan(0);
    expect(lastPage[0]?.id).toBe(entries[(chroniclePageCount(entries) - 1) * CHRONICLE_PAGE_SIZE]?.id);
    expect(chronicleRowTitle(duel)).toContain("Susharma");
    expect(chronicleRowDetail(duel)).toContain("70%");
    expect(chronicleRowTitle(raid)).toContain("Matsya Durg");
    expect(chronicleRowDetail(raid)).toContain("Lost 6/20");
  });
});

describe("Stage 4 post-match breakdown card", () => {
  it("formats accuracy, losses, and a tactical insight", () => {
    const duel = buildDuelSummary({
      chapter: 0,
      opponentName: "Virata",
      warriorId: "arjuna",
      won: false,
      seconds: 33,
      shotsFired: 10,
      hitsLanded: 3,
      headshots: 0,
      astraShots: 1,
      clashesWon: 0,
      damageDealt: 40,
      damageTaken: 100,
    });
    const breakdown = breakdownFor(duel);
    expect(breakdown?.headline).toContain("Defeat");
    expect(breakdown?.stats.some((s) => s.label === "Accuracy" && s.value.includes("30%"))).toBe(true);
    expect(breakdown?.insight.length).toBeGreaterThan(8);
    expect(postMatchCardHeight(breakdown, true)).toBeGreaterThan(60);
    expect(formatPostMatchBreakdown(duel).insight).toMatch(/accuracy|Focus|shaft/i);
  });
});

describe("Stage 4 spectacle overlay helpers", () => {
  it("pushes the camera toward the beat focus and maps world focus to screen", () => {
    const idle = idleSpectacleSample();
    expect(applySpectacleCamera(100, 200, 1, idle)).toEqual({ camX: 100, camY: 200, zoom: 1 });

    const ctrl = new SpectacleController();
    ctrl.trigger("supreme_clash", 400, 180, false);
    const sample = ctrl.step(0.16);
    expect(sample.active).toBe(true);
    const pushed = applySpectacleCamera(300, 220, 1, sample);
    expect(pushed.zoom).toBeGreaterThan(1);
    expect(pushed.camX).toBeGreaterThan(300);
    const screen = worldFocusToScreen(400, 180, pushed.camX, pushed.camY, pushed.zoom, 1280, 720);
    expect(screen.x).toBeGreaterThan(0);
    expect(screen.y).toBeGreaterThan(0);
  });
});

describe("Stage 4 accessibility helpers", () => {
  it("mirrors raid and dodge actions for left-handed HUD and scales large text", () => {
    expect(raidActionButtonX(400, 156, false)).toBe(400 / 2 - 78);
    expect(raidActionButtonX(400, 156, true)).toBe(16);
    expect(dodgeButtonXs(800, 54, false)).toEqual({ left: 20, right: 800 - 20 - 54 });
    expect(dodgeButtonXs(800, 54, true).right).toBe(800 - 20 - 54);
    expect(dodgeButtonXs(800, 54, true).left).toBeLessThan(dodgeButtonXs(800, 54, true).right);

    const cfg = settings();
    const prev = cfg.largeText;
    cfg.largeText = true;
    expect(hudFontScale()).toBe(1.15);
    expect(scaledHudSize(20)).toBeCloseTo(23);
    cfg.largeText = prev;
  });

  it("uses high-contrast dash patterns when colorblind-safe markers are on", () => {
    expect(colorblindDeployDash(1, false)).toEqual([6, 5]);
    expect(colorblindDeployDash(1, true).length).toBeGreaterThan(2);
    expect(colorblindRangeDash(1, true)).not.toEqual(colorblindRangeDash(1, false));
  });
});

describe("Stage 4 raid chronicle stats and behind-layer VFX", () => {
  it("derives defence damage from remaining building HP", () => {
    const battle = new RaidBattle(0);
    const defence = battle.buildings.find((b) => b.def.role === "defense");
    expect(defence).toBeTruthy();
    if (!defence) return;
    defence.hp = Math.max(0, defence.maxHp - 120);
    const dealt = damageByDefenceFromRaid(battle);
    expect(dealt[defence.kind]).toBeGreaterThanOrEqual(120);
  });

  it("keeps body-impact bursts on the behind layer", () => {
    const pool = new VfxPool();
    pool.spawn(10, 20, "agni", 0.78, false, true);
    pool.spawn(30, 40, "vayu", 1, false, false);
    expect(pool.bursts.filter((b) => b.behind)).toHaveLength(1);
    expect(pool.bursts.filter((b) => !b.behind)).toHaveLength(1);
  });
});
