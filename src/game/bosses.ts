/**
 * Story Mode signature chapter mechanics & boss phases (Chapters I–X).
 * Kept modular and pure-simulation-friendly so Game.ts stays clean and every chapter
 * mechanic can be unit-tested independently in Vitest.
 */
import type { Archer, AstraId } from "../engine/types";
import { WORLD_W } from "../engine/math";

export type BossMechanicId =
  | "susharma_vanguard"
  | "jayadratha_sunset"
  | "bhagadatta_elephant"
  | "ashwatthama_gem"
  | "drona_chakravyuha"
  | "bhishma_sharasayya"
  | "karna_wheel"
  | "kumbhakarna_slumber"
  | "indrajit_yajna"
  | "ravana_dashamukha";

export interface BossCallbacks {
  callout: (text: string, x: number, y: number, color: string) => void;
  vfx?: (x: number, y: number, astra: AstraId, scale?: number, supreme?: boolean) => void;
  onVolley?: (count: number) => void;
  onSunsetLoss?: () => void;
}

export interface BossState {
  chapter: number;
  id: BossMechanicId;
  label: string;
  phase: 1 | 2;
  timer: number;
  // Shared barrier (Susharma ward / Drona Chakravyuha / Indrajit Nikumbhila Altar)
  barrierHp: number;
  barrierMax: number;
  barrierCd: number;
  // Jayadratha sunset
  sunsetLeft: number;
  sunsetMax: number;
  eclipseActive: boolean;
  eclipseShown: boolean;
  // Ashwatthama Chintamani gem
  gemHp: number;
  gemBroken: boolean;
  // Bhishma Sharasayya arrow-bed
  pinStreak: number;
  pinTarget: number;
  // Karna sunken wheel & Dharma-Sankata
  wheelSunk: boolean;
  dharmaPrompt: boolean;
  dharmaChoice: 0 | 1 | 2;
  // Kumbhakarna slumber
  drowsyLeft: number;
  rampaged: boolean;
  // Indrajit stealth & Yajna ritual
  stealthLeft: number;
  yajnaStarted: boolean;
  yajnaTimer: number;
  yajnaMax: number;
  // Ravana 10 heads
  headsIntact: number;
  headsCauterized: number;
  regrowTimers: number[];
  // Visual elevation offset applied to foe.y
  baseY: number;
}

const MECHANIC_BY_CHAPTER: BossMechanicId[] = [
  "susharma_vanguard",
  "jayadratha_sunset",
  "bhagadatta_elephant",
  "ashwatthama_gem",
  "drona_chakravyuha",
  "bhishma_sharasayya",
  "karna_wheel",
  "kumbhakarna_slumber",
  "indrajit_yajna",
  "ravana_dashamukha",
];

const LABEL_BY_ID: Record<BossMechanicId, string> = {
  susharma_vanguard: "SAMSAPTAKA VANGUARD",
  jayadratha_sunset: "VOW BEFORE SUNSET",
  bhagadatta_elephant: "SUPRATIKA WAR-ELEPHANT",
  ashwatthama_gem: "CHINTAMANI GEM",
  drona_chakravyuha: "CHAKRAVYUHA FORMATION",
  bhishma_sharasayya: "ICCHA MRITYU · SHARASAYYA",
  karna_wheel: "THE WHEEL OF FATE",
  kumbhakarna_slumber: "TAMASIC SLUMBER",
  indrajit_yajna: "MAYAVI · NIKUMBHILA YAJNA",
  ravana_dashamukha: "DASHAMUKHA · TEN HEADS",
};

export function createBossState(chapter: number, foe: Archer): BossState | null {
  if (chapter < 0 || chapter >= MECHANIC_BY_CHAPTER.length) return null;
  const id = MECHANIC_BY_CHAPTER[chapter];
  const baseY = foe.y;
  // Bhagadatta rides high atop Supratika war-elephant.
  if (id === "bhagadatta_elephant") {
    foe.y = baseY - 46;
  }
  return {
    chapter,
    id,
    label: LABEL_BY_ID[id],
    phase: 1,
    timer: 0,
    barrierHp: id === "drona_chakravyuha" ? 35 : 0,
    barrierMax: id === "drona_chakravyuha" ? 35 : id === "indrajit_yajna" ? 75 : 22,
    barrierCd: id === "susharma_vanguard" ? 11 : 18,
    sunsetLeft: 95,
    sunsetMax: 95,
    eclipseActive: false,
    eclipseShown: false,
    gemHp: 2,
    gemBroken: false,
    pinStreak: 0,
    pinTarget: 3,
    wheelSunk: false,
    dharmaPrompt: false,
    dharmaChoice: 0,
    drowsyLeft: id === "kumbhakarna_slumber" ? 14 : 0,
    rampaged: false,
    stealthLeft: 0,
    yajnaStarted: false,
    yajnaTimer: 0,
    yajnaMax: 14,
    headsIntact: 10,
    headsCauterized: 0,
    regrowTimers: [],
    baseY,
  };
}

/** Returns foe opacity (used for Indrajit's Mayavi cloud stealth). */
export function bossAlpha(state: BossState | null): number {
  if (!state) return 1;
  if (state.id === "indrajit_yajna" && state.stealthLeft > 0) return 0.22;
  return 1;
}

/** Whether the foe's horizontal dodge is currently locked by a chapter mechanic (e.g. Karna's sunken wheel). */
export function bossDodgeLocked(state: BossState | null): boolean {
  if (!state) return false;
  if (state.id === "karna_wheel" && state.wheelSunk) return true;
  if (state.id === "indrajit_yajna" && state.yajnaStarted && state.barrierHp > 0) return true;
  return false;
}

/** Delays Jayadratha's sunset timer on headshots or Perfect Blocks. */
export function onBossPrecisionReward(state: BossState | null, foe: Archer, cb: BossCallbacks): void {
  if (!state || state.id !== "jayadratha_sunset" || state.sunsetLeft <= 0) return;
  state.sunsetLeft = Math.min(state.sunsetMax, state.sunsetLeft + 5);
  cb.callout("+5s SUNLIGHT", foe.x, foe.y - 110, "#ffd86b");
}

/** Resets Bhishma's Sharasayya consecutive-hit streak when the player misses. */
export function onBossPlayerMiss(state: BossState | null): void {
  if (!state || state.id !== "bhishma_sharasayya") return;
  state.pinStreak = 0;
}

/** Called when the boss looses a divine Astra. */
export function onBossAstraCast(state: BossState | null, astra: AstraId, foe: Archer, cb: BossCallbacks): void {
  if (!state || astra === "basic") return;
  if (state.id === "indrajit_yajna" && state.barrierHp <= 0) {
    state.stealthLeft = 5.0;
    cb.callout("MAYAVI CLOUD STEALTH!", foe.x, foe.y - 105, "#b9c7e6");
  }
}

/** Resolves Karna's Dharma-Sankata moral choice ([1] Strike vs [2] Honor). */
export function resolveBossChoice(
  state: BossState | null,
  choice: 1 | 2,
  player: Archer,
  foe: Archer,
  cb: BossCallbacks
): boolean {
  if (!state || !state.dharmaPrompt || state.id !== "karna_wheel") return false;
  state.dharmaPrompt = false;
  state.dharmaChoice = choice;
  if (choice === 1) {
    foe.hp = Math.max(1, foe.hp - 18);
    foe.tapas = Math.min(999, foe.tapas + 30);
    foe.enraged = true;
    cb.callout("ADHARMA STRIKE · -18 HP!", foe.x, foe.y - 105, "#ff7b54");
    cb.vfx?.(foe.x, foe.y - 50, "agni", 1.0);
  } else {
    player.tapas = Math.min(999, player.tapas + 35);
    cb.callout("KSHATRIYA DHARMA · +35 TAPAS", player.x, player.y - 105, "#ffe08a");
    cb.vfx?.(player.x, player.y - 50, "surya", 0.9);
  }
  return true;
}

export function stepBoss(
  state: BossState | null,
  dt: number,
  player: Archer,
  foe: Archer,
  cb: BossCallbacks
): void {
  if (!state || !foe.alive || !player.alive) return;
  state.timer += dt;
  const hpRatio = foe.hp / Math.max(1, foe.maxHp);

  switch (state.id) {
    case "susharma_vanguard": {
      if (state.barrierHp <= 0) {
        state.barrierCd -= dt;
        if (state.barrierCd <= 0) {
          state.barrierHp = state.barrierMax;
          state.barrierCd = 14;
          cb.callout("SAMSAPTAKA FLANKERS!", foe.x, foe.y - 110, "#e5b887");
          cb.onVolley?.(2);
        }
      }
      break;
    }

    case "jayadratha_sunset": {
      state.sunsetLeft = Math.max(0, state.sunsetLeft - dt);
      if (state.sunsetLeft <= 18 && state.sunsetLeft > 6) {
        if (!state.eclipseShown) {
          state.eclipseShown = true;
          cb.callout("SUDARSHANA ECLIPSE · GUARD DROPPED (1.5× DMG)!", WORLD_W * 0.5, 165, "#ffd86b");
          cb.vfx?.(WORLD_W * 0.5, 180, "surya", 1.3, true);
        }
        state.eclipseActive = true;
      } else {
        state.eclipseActive = false;
      }
      if (state.sunsetLeft <= 0) {
        cb.callout("SUNSET FALLS · VOW UNFULFILLED", WORLD_W * 0.5, 220, "#ff6848");
        cb.onSunsetLoss?.();
      }
      break;
    }

    case "bhagadatta_elephant": {
      if (state.phase === 1 && hpRatio <= 0.45) {
        state.phase = 2;
        foe.tapas = Math.min(999, foe.tapas + 35);
        foe.enraged = true;
        cb.callout("PHASE II · VAISHNAVA SURGE!", foe.x, foe.y - 115, "#8fa4c8");
        cb.vfx?.(foe.x, foe.y - 60, "vaishnava", 1.15, true);
      }
      break;
    }

    case "ashwatthama_gem": {
      if (!state.gemBroken && foe.hp < foe.maxHp) {
        foe.hp = Math.min(foe.maxHp, foe.hp + 2.8 * dt);
      }
      break;
    }

    case "drona_chakravyuha": {
      if (state.barrierHp <= 0) {
        state.barrierCd -= dt;
        if (state.barrierCd <= 0) {
          state.barrierHp = state.barrierMax;
          state.barrierCd = 20;
          cb.callout("CHAKRAVYUHA LOTUS SHIELD!", foe.x, foe.y - 115, "#f0ddb6");
        }
      }
      break;
    }

    case "bhishma_sharasayya": {
      if (state.phase === 1 && hpRatio <= 0.3) {
        state.phase = 2;
        cb.callout("ICCHA MRITYU · PIN WITH 3 HITS FOR SHARASAYYA!", foe.x, foe.y - 115, "#f4efe4");
      }
      break;
    }

    case "karna_wheel": {
      if (!state.wheelSunk && hpRatio <= 0.5) {
        state.wheelSunk = true;
        state.phase = 2;
        state.dharmaPrompt = true;
        foe.y = state.baseY + 22;
        foe.dodgeTo = null;
        cb.callout("CHARIOT WHEEL SUNK · [1] STRIKE  [2] HONOR DHARMA", WORLD_W * 0.5, 165, "#ffc14d");
      }
      break;
    }

    case "kumbhakarna_slumber": {
      if (state.drowsyLeft > 0) {
        state.drowsyLeft = Math.max(0, state.drowsyLeft - dt);
        if (state.drowsyLeft === 0 && !state.rampaged) {
          cb.callout("KUMBHAKARNA AWAKENS!", foe.x, foe.y - 125, "#e07068");
        }
      }
      break;
    }

    case "indrajit_yajna": {
      if (state.stealthLeft > 0) {
        state.stealthLeft = Math.max(0, state.stealthLeft - dt);
      }
      if (!state.yajnaStarted && hpRatio <= 0.35) {
        state.yajnaStarted = true;
        state.phase = 2;
        state.stealthLeft = 0;
        state.barrierHp = state.barrierMax;
        state.yajnaTimer = state.yajnaMax;
        cb.callout("NIKUMBHILA YAJNA · SHATTER THE ALTAR!", foe.x, foe.y - 115, "#b9c7e6");
      }
      if (state.yajnaStarted && state.barrierHp > 0) {
        state.yajnaTimer -= dt;
        if (state.yajnaTimer <= 0) {
          state.barrierHp = 0;
          foe.tapas = Math.min(999, foe.tapas + 45);
          state.stealthLeft = 6.0;
          foe.enraged = true;
          cb.callout("YAJNA COMPLETE · INDRAJIT EMPOWERED!", foe.x, foe.y - 115, "#d8a8ff");
          cb.vfx?.(foe.x, foe.y - 60, "brahma", 1.2, true);
        }
      }
      break;
    }

    case "ravana_dashamukha": {
      if (state.phase === 1 && hpRatio <= 0.4) {
        state.phase = 2;
        foe.enraged = true;
        foe.tapas = Math.min(999, foe.tapas + 30);
        cb.callout("PHASE II · LANKESHWARA WRATH!", foe.x, foe.y - 120, "#ffd26a");
        cb.vfx?.(foe.x, foe.y - 65, "brahma", 1.25, true);
      }
      for (let i = state.regrowTimers.length - 1; i >= 0; i--) {
        state.regrowTimers[i] -= dt;
        if (state.regrowTimers[i] <= 0) {
          state.regrowTimers.splice(i, 1);
          if (state.headsIntact + state.headsCauterized < 10) {
            state.headsIntact += 1;
            foe.hp = Math.min(foe.maxHp, foe.hp + 6);
            cb.callout("HEAD REGROWN · +6 HP", foe.x, foe.y - 110, "#e6a850");
          }
        }
      }
      break;
    }
  }
}

export interface BossHitResult {
  damage: number;
  absorbedByBarrier: boolean;
  forceSurvive: boolean;
}

/**
 * Applies chapter-specific damage modifiers, barriers, gem-shatters, stealth reveals,
 * and Bhishma's Sharasayya survival rules when the player hits the boss.
 */
export function onBossHit(
  state: BossState | null,
  astra: AstraId,
  isHead: boolean,
  rawDamage: number,
  foe: Archer,
  cb: BossCallbacks
): BossHitResult {
  if (!state) return { damage: rawDamage, absorbedByBarrier: false, forceSurvive: false };
  let damage = rawDamage;
  let forceSurvive = false;

  // 1. Active barriers (Susharma Vanguard, Drona Chakravyuha, Indrajit Nikumbhila Altar)
  if (state.barrierHp > 0) {
    const piercing = astra === "vajra" || astra === "vayu" || astra === "parvata" || astra === "brahma" || astra === "pashupata";
    const aoeClear = astra === "indra" || astra === "bhargava" || astra === "agni" || astra === "vayu";
    const mult =
      state.id === "susharma_vanguard" && aoeClear
        ? 2.2
        : state.id === "drona_chakravyuha" && piercing
        ? 2.0
        : state.id === "drona_chakravyuha" && astra === "basic"
        ? 0.35
        : 1.0;
    const dealt = damage * mult;
    state.barrierHp = Math.max(0, state.barrierHp - dealt);
    if (state.barrierHp <= 0) {
      if (state.id === "indrajit_yajna") {
        foe.stun = Math.max(foe.stun, 2.2);
        cb.callout("YAJNA INTERRUPTED · -20 BACKLASH!", foe.x, foe.y - 115, "#9cf0ff");
        cb.vfx?.(foe.x, foe.y - 55, "vajra", 1.25);
        return { damage: 20, absorbedByBarrier: false, forceSurvive: false };
      }
      cb.callout(
        state.id === "drona_chakravyuha" ? "CHAKRAVYUHA BREACHED!" : "VANGUARD BROKEN!",
        foe.x,
        foe.y - 110,
        "#ffe08a"
      );
      cb.vfx?.(foe.x - 45, foe.y - 55, astra === "basic" ? "vayu" : astra, 0.9);
      return { damage: Math.max(0, dealt - state.barrierMax * 0.25), absorbedByBarrier: false, forceSurvive: false };
    }
    cb.callout(
      state.id === "indrajit_yajna"
        ? `ALTAR ${Math.ceil(state.barrierHp)} HP`
        : state.id === "drona_chakravyuha"
        ? `LOTUS SHIELD ${Math.ceil(state.barrierHp)}`
        : `WARD ${Math.ceil(state.barrierHp)}`,
      foe.x - 36,
      foe.y - 80,
      "#c9d8f0"
    );
    return { damage: 0, absorbedByBarrier: true, forceSurvive: false };
  }

  // 2. Chapter-specific hit hooks
  switch (state.id) {
    case "jayadratha_sunset": {
      if (state.eclipseActive) {
        damage *= 1.5;
      }
      if (isHead) onBossPrecisionReward(state, foe, cb);
      break;
    }

    case "ashwatthama_gem": {
      if (!state.gemBroken) {
        const gemStrike = isHead || astra === "vajra" || astra === "parvata";
        if (gemStrike) {
          state.gemHp -= astra === "vajra" || astra === "parvata" ? 2 : 1;
          if (state.gemHp <= 0) {
            state.gemBroken = true;
            foe.stun = Math.max(foe.stun, 1.5);
            cb.callout("CHINTAMANI GEM SHATTERED · REGEN BROKEN!", foe.x, foe.y - 115, "#ff9e75");
            cb.vfx?.(foe.x, foe.y - 85, "vajra", 1.0);
          } else {
            cb.callout("GEM CRACKED (1 MORE HEADSHOT)", foe.x, foe.y - 108, "#ffba8a");
          }
        }
      }
      break;
    }

    case "bhishma_sharasayya": {
      if (foe.hp - damage <= 1 && foe.hp / Math.max(1, foe.maxHp) <= 0.35) {
        const instantPin = foe.wrecked && (astra === "indra" || astra === "bhargava");
        state.pinStreak = instantPin ? state.pinTarget : state.pinStreak + 1;
        if (state.pinStreak >= state.pinTarget) {
          cb.callout("SHARASAYYA · BED OF ARROWS!", foe.x, foe.y - 120, "#fff2d0");
        } else {
          forceSurvive = true;
          cb.callout(`SHARASAYYA ${state.pinStreak}/${state.pinTarget}`, foe.x, foe.y - 112, "#f4efe4");
        }
      }
      break;
    }

    case "kumbhakarna_slumber": {
      if (state.drowsyLeft > 0) {
        damage *= 0.55;
        if (astra === "agni" || astra === "vajra" || astra === "surya") {
          state.drowsyLeft = 0;
          state.rampaged = true;
          foe.enraged = true;
          foe.tapas = Math.min(999, foe.tapas + 30);
          cb.callout("RAKSHASA RAMPAGE!", foe.x, foe.y - 125, "#ff6b5a");
        }
      }
      break;
    }

    case "indrajit_yajna": {
      if (state.stealthLeft > 0 && (astra === "shabdavedhi" || astra === "surya" || astra === "vayu")) {
        state.stealthLeft = 0;
        foe.stun = Math.max(foe.stun, 1.2);
        damage *= 1.25;
        cb.callout("STEALTH PIERCED!", foe.x, foe.y - 110, "#9ee6ff");
      }
      break;
    }

    case "ravana_dashamukha": {
      const fireCauterize = astra === "agni" || astra === "surya";
      if (fireCauterize && state.regrowTimers.length > 0) {
        const count = state.regrowTimers.length;
        state.regrowTimers.length = 0;
        state.headsCauterized += count;
        damage *= 1.25;
        cb.callout(`CAUTERIZED ${count} NECK${count > 1 ? "S" : ""}!`, foe.x, foe.y - 118, "#ff9d42");
      } else if (isHead && state.headsIntact > 1) {
        state.headsIntact -= 1;
        state.regrowTimers.push(10.0);
        foe.tapas = Math.min(999, foe.tapas + 12);
        cb.callout("HEAD SEVERED · CAUTERIZE WITH AGNI/SURYA!", foe.x, foe.y - 118, "#ffd26a");
      }
      break;
    }
  }

  return { damage, absorbedByBarrier: false, forceSurvive };
}

/** Draws full-screen atmospheric tints for Jayadratha's sunset & Krishna's Sudarshana eclipse. */
export function drawBossSkyOverlay(
  ctx: CanvasRenderingContext2D,
  state: BossState | null,
  w: number,
  h: number,
  time: number
): void {
  if (!state || state.id !== "jayadratha_sunset") return;
  const elapsed = 1 - state.sunsetLeft / state.sunsetMax;
  ctx.save();
  if (state.eclipseActive) {
    // Dramatic Sudarshana solar eclipse darkening + golden corona in the sky.
    ctx.fillStyle = "rgba(8, 6, 22, 0.46)";
    ctx.fillRect(0, 0, w, h);
    const sx = w * 0.5;
    const sy = Math.min(148, h * 0.22);
    const pulse = 1 + Math.sin(time * 8) * 0.05;
    const grad = ctx.createRadialGradient(sx, sy, 26, sx, sy, 115 * pulse);
    grad.addColorStop(0, "rgba(255, 220, 110, 0.95)");
    grad.addColorStop(0.32, "rgba(255, 145, 42, 0.48)");
    grad.addColorStop(1, "rgba(255, 110, 20, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, 115 * pulse, 0, Math.PI * 2);
    ctx.fill();
    // Dark eclipsed disc
    ctx.fillStyle = "#0b0816";
    ctx.beginPath();
    ctx.arc(sx, sy, 27, 0, Math.PI * 2);
    ctx.fill();
  } else if (elapsed > 0.2) {
    // Gradual warm twilight progression
    const dusk = Math.min(0.34, (elapsed - 0.2) * 0.44);
    ctx.fillStyle = `rgba(185, 62, 24, ${dusk})`;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

/** Draws diegetic world-space chapter visuals (barriers, Chintamani gem, Ravana crown orbs, Yajna altar). */
export function drawBossWorldOverlay(
  ctx: CanvasRenderingContext2D,
  state: BossState | null,
  foe: Archer,
  time: number
): void {
  if (!state || !foe.alive) return;
  ctx.save();

  // Active front barrier (Susharma Vanguard / Drona Chakravyuha / Indrajit Nikumbhila Altar)
  if (state.barrierHp > 0) {
    const bx = foe.x - 58;
    const by = foe.y - 54;
    const pct = Math.max(0, state.barrierHp / Math.max(1, state.barrierMax));
    const col =
      state.id === "indrajit_yajna"
        ? "#c29dff"
        : state.id === "drona_chakravyuha"
        ? "#f5d792"
        : "#e09c66";
    ctx.strokeStyle = col;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.85;
    // Rotating lotus / yajna arc
    ctx.beginPath();
    ctx.arc(bx, by, 56, Math.PI * 0.65, Math.PI * 1.35);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.45 + Math.sin(time * 6) * 0.2;
    for (let i = 0; i < 6; i++) {
      const a = time * 1.8 + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.arc(bx - 12 + Math.cos(a) * 14, by + Math.sin(a) * 32, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Mini barrier HP bar
    ctx.globalAlpha = 0.92;
    ctx.fillStyle = "rgba(10,12,20,0.75)";
    ctx.fillRect(bx - 30, by - 72, 60, 7);
    ctx.fillStyle = col;
    ctx.fillRect(bx - 29, by - 71, 58 * pct, 5);
  }

  // Ashwatthama forehead Chintamani gem
  if (state.id === "ashwatthama_gem" && !state.gemBroken) {
    const gx = foe.x - 6;
    const gy = foe.y - 98;
    const pulse = 5 + Math.sin(time * 9) * 1.5;
    const grad = ctx.createRadialGradient(gx, gy, 1, gx, gy, pulse * 3);
    grad.addColorStop(0, "rgba(255, 225, 190, 1)");
    grad.addColorStop(0.4, "rgba(255, 72, 48, 0.85)");
    grad.addColorStop(1, "rgba(255, 48, 30, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(gx, gy, pulse * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ravana's 10 elemental crown head-orbs
  if (state.id === "ravana_dashamukha") {
    const total = 10;
    for (let i = 0; i < total; i++) {
      const ang = -Math.PI + (i / (total - 1)) * Math.PI;
      const ox = foe.x + Math.cos(ang) * 44;
      const oy = foe.y - 102 + Math.sin(ang) * 20;
      const aliveOrb = i < state.headsIntact;
      const cauterized = i >= total - state.headsCauterized;
      ctx.beginPath();
      ctx.arc(ox, oy, aliveOrb ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = aliveOrb ? "#ffd56b" : cauterized ? "#4a2420" : "#ff6b3d";
      ctx.globalAlpha = aliveOrb ? 0.95 : 0.65;
      ctx.fill();
    }
  }

  ctx.restore();
}

/** Compact top-center HUD pill showing the active chapter mechanic (and Karna's Dharma-Sankata prompt). */
export function drawBossHudStrip(
  ctx: CanvasRenderingContext2D,
  state: BossState | null,
  canvasW: number
): void {
  if (!state) return;
  let text = state.label;
  let accent = "#f0c975";

  if (state.id === "jayadratha_sunset") {
    const s = Math.ceil(state.sunsetLeft);
    const mm = Math.floor(s / 60);
    const ss = String(s % 60).padStart(2, "0");
    text = state.eclipseActive
      ? `SUDARSHANA ECLIPSE · 1.5× DMG · ${mm}:${ss}`
      : `SUNSET VOW · ${mm}:${ss}`;
    accent = state.eclipseActive ? "#ffd86b" : s <= 25 ? "#ff7252" : "#f0b468";
  } else if (state.id === "ashwatthama_gem") {
    text = state.gemBroken
      ? "CHINTAMANI SHATTERED · REGEN DISABLED"
      : `CHINTAMANI GEM · ${state.gemHp} HEADSHOT${state.gemHp > 1 ? "S" : ""} TO SHATTER`;
    accent = state.gemBroken ? "#8ee6a8" : "#ff8a62";
  } else if (state.id === "bhishma_sharasayya" && state.phase === 2) {
    text = `SHARASAYYA ARROW-BED · ${state.pinStreak}/${state.pinTarget} CONSECUTIVE HITS`;
    accent = "#fff0cc";
  } else if (state.id === "karna_wheel" && state.dharmaPrompt) {
    text = "WHEEL SUNK · [1] STRIKE NOW (-18 HP, WRATH)   [2] HONOR DHARMA (+35 TAPAS)";
    accent = "#ffd26a";
  } else if (state.id === "indrajit_yajna" && state.yajnaStarted && state.barrierHp > 0) {
    text = `NIKUMBHILA YAJNA · ALTAR ${Math.ceil(state.barrierHp)} HP · ${Math.ceil(state.yajnaTimer)}s`;
    accent = "#c8a6ff";
  } else if (state.id === "kumbhakarna_slumber" && state.drowsyLeft > 0) {
    text = `TAMASIC SLUMBER · 45% ARMOR (${Math.ceil(state.drowsyLeft)}s)`;
    accent = "#d4867e";
  } else if (state.id === "ravana_dashamukha") {
    text = `DASHAMUKHA · ${state.headsIntact}/10 HEADS${state.regrowTimers.length > 0 ? " · CAUTERIZE WITH AGNI/SURYA" : ""}`;
    accent = "#ffd26a";
  }

  ctx.save();
  ctx.font = "600 12px Georgia, serif";
  const w = Math.max(220, ctx.measureText(text).width + 32);
  const x = (canvasW - w) * 0.5;
  const y = 74;
  ctx.fillStyle = "rgba(12, 10, 18, 0.78)";
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.roundRect(x, y, w, 24, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, canvasW * 0.5, y + 12.5);
  ctx.restore();
}
