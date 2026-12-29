import { pickCounter, pickOffense, solveAim } from "../ai/brain";
import { DIFFICULTIES, LADDER, nextDifficulty, tuneOpponent } from "../ai/roster";
import { ASTRAS } from "../astras/catalog";
import { MANTRA_AUDIO } from "../astras/mantras.generated";
import { clashMass, countersFor, isSupremeAstra, resolveClash } from "../astras/clash";
import { CHARIOT_HP, HORSE_HP, chariotCentre, horseShape, structureAt } from "../engine/structures";
import { AudioBus } from "../engine/audio";
import { KeyInput, PointerInput } from "../engine/input";
import { FOCUS_ORDER, FOCUS_SCALE, saveSettings, settings, triggerHaptic } from "../engine/settings";
import { GRAVITY, GROUND_Y, SIM_STEP, WORLD_W, clamp, elevationDeg, launchSpeed, lerp, other, rand, restAngle, wrapAngle } from "../engine/math";
import { GARUDA_CLIMB_MUL, GARUDA_DIVE_SPEED, GARUDA_MIN_POWER, garudaDiveX, garudaLaunchAngle, predict } from "../engine/physics";
import { DT as PATH_DT, projectPath, solveIntercept } from "../engine/intercept";
import type { Archer, AstraId, Callout, Decal, FireZone, Floater, Mode, Phase, Projectile, Ring, Side, Vec, WarriorId } from "../engine/types";
import { computePose, idleAim, makeRagdoll } from "../entities/pose";
import { ParticleField } from "../entities/particles";
import { astraRule, astraUnlocked, blessedAstras, completeTutorial, flushProfile, hotbarAstras, profile, recordLadderClear, recordMatch, rivalChoices, setBow, setDifficulty, setRival, sealedHint, setLoadoutSlot, setWarrior, spendUnlock, takeBoons, tickPlaytime, toggleSandbox, unlockedBows, warriorRule, warriorUnlocked } from "../progression/profile";
import { BOWS } from "../progression/bows";
import { FEAT_BY_ID, newlyEarned, type MatchStats } from "../progression/feats";
import { banterFor, type BanterLine } from "./storyBanter";
import { immuneToIllusion, immuneToSleep, tapasCost, WARRIORS } from "../progression/warriors";
import { setClothWind } from "../render/softsprite";
import { setRigWind } from "../render/rigs";
import { impulseRigShockwave, resetRigPhysics } from "../render/partsrig";
import { VfxPool } from "../render/vfx";
import { SpectacleController, type SpectacleSample } from "../render/spectacle";
import { drawSceneFront } from "../render/scene";
import {
  bossAlpha,
  bossDodgeLocked,
  createBossState,
  drawBossHudStrip,
  drawBossSkyOverlay,
  drawBossWorldOverlay,
  onBossAstraCast,
  onBossHit,
  onBossPlayerMiss,
  onBossPrecisionReward,
  resolveBossChoice,
  stepBoss,
  type BossCallbacks,
  type BossState,
} from "./bosses";
import { clearPreset, loadMessage, savePreset } from "../raid/armyPresets";
import { RAID_SECONDS, RaidBattle, bankCommanderDuel, bankRaid, buyUpgrade, freshProgress, loadRaidProgress, saveRaidProgress, unlockedFortress, type RaidModifier } from "../raid/engine";
import { FORTRESS_COUNT, GRID, SPELL_ORDER, TROOP_ORDER, type SpellId, type TroopId } from "../raid/model";
import { RaidView } from "../raid/render";
import { pendingDuelTip, pendingTip } from "../raid/tips";
import { dailyChapter, dailyModifier, dailySeed, remixSeed, utcDaySeed } from "../raid/map";
import { RaidMusic } from "../raid/raidMusic";
import { trayH } from "../raid/art";
import { effectRow, FX2 } from "../render/effects";
import { drawHorses } from "../render/horses";
import { drawAimReadout, drawArcher, drawChariot, drawCosmicBackdrop, drawDecal, drawFloater, drawRays, drawGround, drawMandala, drawMound, drawProjectile, drawRing, drawSky, drawTrajectory, drawZone } from "../render/world";
import { assetProgress, assetsReady } from "../render/assets";
import { drawAshram, drawLoadout } from "../ui/ashram";
import { drawBanner, drawEnd, drawHelp, drawLoading, drawMantraCutIn, drawMenu, drawPause, drawPlayHud, drawTutorial, hitHotspot, type EndSummary } from "../ui/hud";
import {
  accountMeta,
  awardCampaignDuelRenown,
  awardCommanderRenown,
  awardRaidRenown,
  bootAccountMeta,
  claimed,
  dailyMilestone,
  farmXpScale,
  persistAccountMeta,
  reloadAccountMeta,
} from "../ui/account";
import { applySiegeToDuel, siegeBannerLines, siegeFromRaid, raidSiegeFacts } from "../raid/siege";
import { buyTreasuryCosmetic, drawTreasuryShop, equipTreasuryCosmetic } from "../ui/treasury";
import { applySaveCode, copyText, drawSavePanel, exportSaveCode, previewSaveCode, readClipboard, type SavePreview } from "../ui/savePanel";
import { trackLifecycle } from "../ui/lifecycle";
import { chariotTint, trailTint } from "../ui/cosmeticsView";
import { drawSiegeBanner } from "../ui/siegeBanner";
import { campaignObjectiveFor, ftueOf, hubCtaFor } from "../ui/campaignHub";
import { drawFtuePill } from "../ui/ftueHud";
import { detectDuelHint, detectRaidHint, drawHintBanner, drawUnlockNotice, unlockNoticeLines, visibleHint } from "../ui/hints";
import { drawAchievements } from "../ui/achievementsView";
import {
  completeFtueStep,
  dismissHint,
  ftueAssists,
  isFtueComplete,
  nextFtueStep,
  resetFtue,
  skipFtue,
  type ContextualHintId,
  type FtueStepId,
} from "../progression/ftue";
import type { AchievementFilter } from "../progression/achievements";
import type { PostMatchBreakdown } from "../progression/chronicle";
import { drawChronicle } from "../ui/chronicleView";
import { recordDuelChronicle } from "../ui/stage4Match";
import { applySpectacleCamera, drawSpectacleVignette, idleSpectacleSample, worldFocusToScreen } from "../ui/spectacleOverlay";
import { getCloudSyncState, performCloudSync } from "../progression/supabaseCloud";

/** Seconds after the player's last aim or shot that still count as active play. */
const ACTIVE_WINDOW = 15;
/** Longest the loading screen waits for sprite sheets before starting anyway. */
const BOOT_TIMEOUT = 8;

interface AiPlan {
  angle: number;
  power: number;
  astra: AstraId;
  timer: number;
  stage: "think" | "draw";
}

interface Channel {
  side: Side;
  astra: AstraId;
  angle: number;
  power: number;
  time: number;
  spent: number;
}

interface MantraCutIn {
  side: Side;
  astra: AstraId;
  angle: number;
  power: number;
  cost: number;
  time: number;
  dur: number;
}

interface Storm {
  x: number;
  y: number;
  life: number;
  owner: Side;
  acc: number;
}

interface Volley {
  side: Side;
  angle: number;
  power: number;
  left: number;
  acc: number;
  spent: number;
}

/** Tapas earned in a duel is kept and stacks well past the first full bar. */
export const KAVACHA = 40;
const HEAD_MULT = 2;
const DODGE_REACH = 76;
const DODGE_COOLDOWN = 2.4;
const TAPAS_MAX = 999;
const TAPAS_CARRY_CAP = 40;

/** Keys for the raid tray's astras, in tray order. */
const RAID_SPELL_KEYS = ["Q", "W", "E", "R", "T", "Y", "U", "I"];

export class Game {
  private ctx: CanvasRenderingContext2D;
  private audio = new AudioBus();
  private pointer: PointerInput;
  private keys = new KeyInput();
  private w = 1280;
  private h = 720;
  private dpr = 1;
  private time = 0;
  private phase: Phase = "menu";
  private mode: Mode = "duel";
  private paused = false;
  private ladder = 0;
  private wind = 0;
  private windTarget = 20;
  private windShots = 0;
  private simAcc = 0;
  private flares: { x: number; y: number; life: number; max: number; r: number; color: string }[] = [];
  /** Wind the shooter set up with the last shots, and a short extra gust on top of it. */
  private windBase = 0;
  private gust = 0;
  private gustT = 5;
  private gustWarn = 0;
  private gustNext = 0;
  private next: Side = "left";
  private left: Archer;
  private right: Archer;
  private projectiles: Projectile[] = [];
  private zones: FireZone[] = [];
  private storms: Storm[] = [];
  private volley: Volley | null = null;
  private floaters: Floater[] = [];
  private callouts: Callout[] = [];
  private rings: Ring[] = [];
  private bolts: { pts: { x: number; y: number }[]; life: number; max: number }[] = [];
  private decals: Decal[] = [];
  private particles = new ParticleField();
  private camX = WORLD_W / 2;
  private camY = 460;
  private zoom = 1;
  private shake = 0;
  private hitStop = 0;
  /** True while a tap-intercept shot is being loosed, so its shaft is marked as assisted. */
  private assistFire = false;
  private darken = 0;
  private flash = 0;
  /** Red edge pulse when the player is wounded. */
  private hurtPulse = 0;
  private rays: { x: number; y: number; life: number; max: number; n: number; inner: number; outer: number; seed: number; color: string; width: number }[] = [];
  private smolder = 0;
  private beat = 0;
  private bannerT = 0;
  private bannerTitle = "";
  private bannerSub = "";
  private bannerArc = "";
  private bannerStory = "";
  /** Two-line pre-duel exchange shown before campaign and commander duels. */
  private banter: BanterLine[] = [];
  private banterT = 0;
  private finishTimer = -1;
  private respawn = -1;
  private hadLive = false;
  private dragging: Side | null = null;
  private dragOrigin: Vec | null = null;
  private channel: Channel | null = null;
  private mantraCutIn: MantraCutIn | null = null;
  private astraDrawerOpen = false;
  private ai: AiPlan | null = null;
  private aiDodgeAcc = 0;
  private aiCounterChecked = new Set<number>();
  private campaignUsed = new Map<string, Set<AstraId>>();
  private cosmicLevel = 0;
  private cosmicAccent = "#fff4c8";
  private cosmicClashT = 0;
  private cosmicClashPt: Vec | null = null;
  private vfx = new VfxPool();
  private boss: BossState | null = null;
  private raid: RaidBattle | null = null;
  private raidView = new RaidView();
  private raidProgress = freshProgress();
  private raidSaved = false;
  /** Seconds until the next landing while the pointer is held on the field. */
  private raidHold = 0;
  /** Fixed-timestep accumulator (60 Hz) for deterministic Fortress Raid physics. */
  private raidAcc = 0;
  private killCam = 0;
  private killCamTarget: Vec | null = null;
  private pathCache = new Map<number, Vec[]>();
  private vignetteGrad: CanvasGradient | null = null;
  /** Simulation speed multiplier; drops below 1 while Focus slows time for an incoming shaft. */
  private timeScale = 1;
  /** A tap-to-intercept shot being drawn: it loosed once `t` sim-seconds have passed. */
  private quick: { side: Side; angle: number; power: number; astra: AstraId; t: number } | null = null;
  private interceptHinted = false;
  private hotspots: { id: string; x: number; y: number; w: number; h: number }[] = [];
  private endTitle = "";
  private endSub = "";
  private endPrimary = "";
  private endKind: "retry" | "next" | "restart" | "next_durg" = "retry";
  /** Set when a 1v1 duel was launched from a breached Fortress Raid (for Siege Momentum & Next Durg loop). */
  private fromRaidChapter: number | null = null;
  /** The duel run's spent campaign astras, set aside while a raid's commander duel is fought apart from it. */
  private raidSavedCampaign: Map<string, Set<AstraId>> | null = null;
  /** Layout seed and Daily/Remix twist for the raid currently open. */
  private raidSeed: number | undefined;
  private raidModifier: RaidModifier | null = null;
  private music = new RaidMusic();
  private summary: EndSummary | null = null;
  private pid = 1;
  private keepTapas = 30;
  private ashramTab: "warriors" | "astras" = "warriors";
  private ashramTreasury = false;
  private treasuryNote = "";
  private savePanel = false;
  private saveToast = "";
  private saveToastT = 0;
  private savePreview: SavePreview | null = null;
  private pendingSaveCode = "";
  private raidBattleTracked = false;
  private siegeLines: string[] = [];
  private featsFilter: AchievementFilter = "all";
  private activeHint: ContextualHintId | null = null;
  private unlockNotice: string[] = [];
  private unlockChapter: number | null = null;
  private ftueAnnounced = false;
  private ashramPage = 0;
  private loadoutSlot = 0;
  private pendingMode: Mode = "duel";
  private playClock = 0;
  private matchT = 0;
  /** Seconds of this match during which the player was actually playing (see ACTIVE_WINDOW). */
  private activeT = 0;
  /** Game time of the last aim or shot by a human player. */
  private lastActive = -Infinity;
  private booting = true;
  /** Damage the left (player) archer has lost this match, for the Unbroken feat. */
  private taken = 0;
  private prevLeftHp = 100;
  /** Astras (not plain arrows) the player has loosed this match. */
  private astraShots = 0;
  /** Tutorial progress while the guided practice is running, else null. */
  private tutorial: { step: number; shots: number; t: number } | null = null;
  private dealt = 0;
  private heads = 0;
  private clashes = 0;
  private shotsFired = 0;
  private hitsLanded = 0;
  private settled = false;
  private spectacle = new SpectacleController();
  private spectacleSample: SpectacleSample = idleSpectacleSample();
  private lastBreakdown: PostMatchBreakdown | null = null;
  private chroniclePage = 0;
  private chronicleReturn: "menu" | "ashram" = "menu";
  private sealNote = "";
  private sealNoteT = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Canvas unsupported");
    this.ctx = ctx;
    this.pointer = new PointerInput(canvas);
    this.left = this.make("left", "Partha", "Wielder of the Bow", "#f0d78c", 1);
    this.right = this.make("right", "Uttara", "Prince of Matsya", "#d7b48a", -1);
    this.layout(1);
    window.addEventListener("resize", () => this.resize());
    canvas.addEventListener(
      "wheel",
      (ev) => {
        if (this.phase !== "vyuha" || !this.raid || this.raidView.map || this.raidView.armoury || this.raidView.armyEdit || this.raidView.treasury) return;
        ev.preventDefault();
        const us = this.uiScale();
        this.raidView.adjustZoom(ev.deltaY < 0 ? 0.15 : -0.15, this.w / us, this.h / us);
      },
      { passive: false },
    );
    window.addEventListener("blur", () => this.onFocusLost());
    window.addEventListener("focus", () => this.audio.setSuspended(false));
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.onFocusLost();
      else this.audio.setSuspended(false);
    });
    this.resize();
    bootAccountMeta();
    this.raidProgress = loadRaidProgress();
    trackLifecycle("session_started", { platform: "web" });
    window.addEventListener("beforeunload", () => trackLifecycle("session_ended", { platform: "web" }));
    this.beginCloudSync();
  }

  /** Non-blocking cloud pull/push after local AccountMeta is ready. */
  private beginCloudSync(): void {
    if (!getCloudSyncState().configured) return;
    void performCloudSync().then((state) => {
      if (state.lastOutcome === "pulled") {
        reloadAccountMeta();
        this.raidProgress = loadRaidProgress();
      }
    });
  }

  /** Pauses a running match and silences audio when the tab or window loses focus. */
  private onFocusLost(): void {
    if (this.phase === "play") this.paused = true;
    this.dragging = null;
    this.audio.setSuspended(true);
  }

  frame(dt: number): void {
    this.time += dt;
    if (this.booting) {
      // Hold on the loading screen until sprites settle (or give up after BOOT_TIMEOUT
      // and let the vector fallbacks draw until the sheets arrive).
      if (assetsReady() || this.time > BOOT_TIMEOUT) this.booting = false;
      else {
        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        drawLoading(this.ctx, this.w, this.h, assetProgress(), this.time);
        this.pointer.endFrame();
        this.keys.endFrame();
        return;
      }
    }
    this.sealNoteT = Math.max(0, this.sealNoteT - dt);
    this.saveToastT = Math.max(0, this.saveToastT - dt);
    if (this.saveToastT <= 0) this.saveToast = "";
    this.hitStop = Math.max(0, this.hitStop - dt);
    this.handleKeys();
    this.handlePointer();
    if (this.phase === "banner" || (this.phase === "play" && !this.paused)) {
      this.playClock += dt;
      this.matchT += dt;
      if (this.time - this.lastActive < ACTIVE_WINDOW) {
        this.activeT += dt;
        tickPlaytime(dt);
      }
      if (this.playClock >= 5) {
        this.playClock = 0;
        flushProfile();
      }
    }
    this.syncMusic();
    this.refreshStage3Hints();
    if (this.phase === "play" || this.phase === "banner" || this.phase === "end") {
      this.spectacleSample = this.spectacle.step(Math.min(dt, 0.05));
    }
    if (this.phase === "vyuha" && this.raid) {
      this.updateRaid(dt);
    } else if (this.phase === "banner") {
      if (this.banter.length) {
        this.banterT -= dt;
        if (this.banterT <= 0) this.skipBanter();
      } else {
        this.bannerT -= dt;
        if (this.bannerT <= 0) this.phase = "play";
      }
    } else if (this.phase === "play" && !this.paused) {
      if (this.mantraCutIn) {
        this.mantraCutIn.time += dt;
        if (this.mantraCutIn.time >= this.mantraCutIn.dur) this.finishMantraCutIn();
      } else {
        this.updateFocus(dt);
        if (this.killCam > 0) this.killCam = Math.max(0, this.killCam - dt);
        const killMul = this.killCam > 0 && !settings().reducedMotion ? 0.24 : 1;
        const sim = this.hitStop > 0 ? 0 : Math.min(dt, 0.033) * this.timeScale * killMul * this.spectacleSample.timeScale;
        this.vfx.step(sim > 0 ? sim : Math.min(dt, 0.033) * 0.25);
        if (sim > 0) {
          // Fixed steps: the same inputs always give the same flight, whatever the frame rate.
          this.simAcc += sim;
          while (this.simAcc >= SIM_STEP) {
            this.simAcc -= SIM_STEP;
            this.updatePlay(SIM_STEP);
            this.updateQuick(SIM_STEP);
          }
          if (this.tutorial) this.tutorial.t += sim;
          const lost = this.prevLeftHp - this.left.hp;
          if (lost > 0) this.taken += lost;
          this.prevLeftHp = this.left.hp;
        }
      }
    }
    const browsing = this.phase === "menu" || this.phase === "help" || this.phase === "ashram" || this.phase === "feats" || this.phase === "loadout" || this.phase === "chronicle" || this.savePanel;
    if (!browsing) this.updateCamera(dt);
    else {
      this.camX = lerp(this.camX, WORLD_W / 2, 0.04);
      this.camY = lerp(this.camY, this.restCamY(this.fitZoom()), 0.04);
      this.zoom = lerp(this.zoom, this.fitZoom(), 0.04);
    }
    this.draw();
    this.pointer.endFrame();
    this.keys.endFrame();
    this.canvas.classList.toggle("aiming", this.dragging !== null);
  }

  /** Scale for menus and the HUD: 1 on normal screens, smaller below 560 px of height. */
  private uiScale(): number {
    return this.h < 560 ? Math.max(0.5, this.h / 560) : 1;
  }

  private resize(): void {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.floor(this.w * this.dpr);
    this.canvas.height = Math.floor(this.h * this.dpr);
    // Match the visible area exactly: 100vh on a phone includes the browser's toolbar.
    this.canvas.style.width = `${this.w}px`;
    this.canvas.style.height = `${this.h}px`;
    const vg = this.ctx.createRadialGradient(this.w / 2, this.h / 2, this.w * 0.25, this.w / 2, this.h / 2, this.w * 0.72);
    vg.addColorStop(0, "rgba(0,0,0,0)");
    vg.addColorStop(1, "rgba(0,0,0,0.42)");
    this.vignetteGrad = vg;
  }

  private make(side: Side, name: string, title: string, tint: string, facing: 1 | -1): Archer {
    return {
      side,
      name,
      title,
      tint,
      hp: 100,
      maxHp: 100,
      tapas: 0,
      x: side === "left" ? 380 : 1280,
      y: 600,
      anchor: side === "left" ? 380 : 1280,
      facing,
      alive: true,
      selected: "basic",
      aimAngle: restAngle(facing),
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
      skill: 0,
      diff: 1,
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
      horseHp: HORSE_HP,
      chariotHp: CHARIOT_HP,
      horsesDown: false,
      wrecked: false,
      dodgeCd: 0,
      dodgeTo: null,
      armor: 0,
      horseHit: 0,
      chariotHit: 0,
      fireRecoil: 0,
      hitFlash: 0,
      grace: 0,
      extraShots: 0,
      aggression: 0.5,
      bowId: "default",
    };
  }

  private archer(side: Side): Archer {
    return side === "left" ? this.left : this.right;
  }

  private layout(diff: number): void {
    const gap = 900 + diff * 28 + rand(-20, 50);
    const mid = WORLD_W / 2;
    this.left.x = mid - gap / 2;
    this.right.x = mid + gap / 2;
    this.left.anchor = this.left.x;
    this.right.anchor = this.right.x;
    this.left.y = GROUND_Y - rand(84, 150);
    this.right.y = GROUND_Y - rand(96, 190);
    this.left.facing = 1;
    this.right.facing = -1;
    this.left.aimAngle = restAngle(1);
    this.right.aimAngle = restAngle(-1);
    this.left.recoil = 0;
    this.right.recoil = 0;
  }

  private freshArcher(a: Archer, tapas: number): void {
    a.hp = a.maxHp;
    a.tapas = tapas;
    a.alive = true;
    a.selected = "basic";
    a.drawing = false;
    a.aimPower = 0;
    a.burn = 0;
    a.poison = 0;
    a.burnDps = 0;
    a.poisonDps = 0;
    a.ragdoll = null;
    a.damaged = false;
    a.aura = 0;
    a.stringVib = 0;
    a.recoil = 0;
    a.stun = 0;
    a.veil = 0;
    a.blind = 0;
    a.icchaUsed = false;
    a.basicCount = 0;
    a.regenAcc = 0;
    a.narayana = 0;
    a.bowed = false;
    a.enraged = false;
    a.shotLock = 0;
    a.horseHp = HORSE_HP;
    a.chariotHp = CHARIOT_HP;
    a.horsesDown = false;
    a.wrecked = false;
    a.dodgeCd = 0;
    a.dodgeTo = null;
    a.x = a.anchor;
    a.armor = a.warriorId === "karna" ? KAVACHA : 0;
    a.horseHit = 0;
    a.chariotHit = 0;
    a.fireRecoil = 0;
    a.hitFlash = 0;
    a.grace = 0;
    a.extraShots = 0;
  }

  private start(mode: Mode, ladder: number, tapas: number, tutorial = false): void {
    this.mode = mode;
    this.tutorial = tutorial ? { step: 0, shots: 0, t: 0 } : null;
    this.ladder = ladder;
    this.audio.unlock();
    this.audio.playShankha();
    this.projectiles = [];
    this.zones = [];
    this.storms = [];
    this.volley = null;
    this.floaters = [];
    this.callouts = [];
    this.rings = [];
    this.flares = [];
    this.rays = [];
    this.hurtPulse = 0;
    this.decals = [];
    this.particles.items = [];
    this.channel = null;
    this.mantraCutIn = null;
    this.astraDrawerOpen = false;
    this.ai = null;
    this.aiDodgeAcc = 0;
    this.aiCounterChecked.clear();
    this.dragging = null;
    this.dragOrigin = null;
    this.cosmicLevel = 0;
    this.cosmicClashT = 0;
    this.cosmicClashPt = null;
    this.vfx.clear();
    resetRigPhysics();
    this.boss = null;
    this.killCam = 0;
    this.killCamTarget = null;
    this.bannerArc = "";
    this.bannerStory = "";
    this.banter = [];
    this.banterT = 0;
    // Any new match ends a raid's commander duel: give the duel run back its own spent astras.
    if (this.raidSavedCampaign) {
      this.campaignUsed = this.raidSavedCampaign;
      this.raidSavedCampaign = null;
    }
    this.fromRaidChapter = null;
    if (mode === "duel" && ladder === 0) this.campaignUsed.clear();
    this.paused = false;
    this.finishTimer = -1;
    this.respawn = -1;
    this.hadLive = false;
    this.hitStop = 0;
    this.darken = 0;
    this.flash = 0;
    this.shake = 0;
    this.next = "left";
    this.windShots = 0;
    this.windTarget = rand(-50, 50);
    this.windBase = this.windTarget * 0.4;
    this.wind = this.windBase;
    this.gust = 0;
    this.gustWarn = 0;
    this.gustT = rand(4, 7);
    this.simAcc = 0;
    this.matchT = 0;
    this.activeT = 0;
    this.lastActive = this.time;
    this.dealt = 0;
    this.heads = 0;
    this.clashes = 0;
    this.taken = 0;
    this.astraShots = 0;
    this.shotsFired = 0;
    this.hitsLanded = 0;
    this.settled = false;
    this.summary = null;
    this.lastBreakdown = null;
    this.spectacle.clear();
    this.spectacleSample = idleSpectacleSample();

    const warrior = WARRIORS[profile().selectedWarrior];
    this.left.warriorId = warrior.id;
    this.left.bowId = profile().selectedBow;
    this.left.name = warrior.name;
    this.left.title = warrior.title;
    this.left.tint = warrior.tint;
    this.left.maxHp = warrior.hp;
    this.left.skill = 0;
    this.left.diff = 1;
    this.right.warriorId = "none";
    this.right.bowId = "default";
    this.right.maxHp = 100;

    if (mode === "duel") {
      const foe = LADDER[ladder];
      const tuned = tuneOpponent(foe, profile().difficulty);
      this.right.warriorId = foe.warriorId;
      if (foe.warriorId !== "none") this.right.maxHp = WARRIORS[foe.warriorId].hp;
      this.right.name = foe.name;
      this.right.title = foe.title;
      this.right.tint = foe.tint;
      this.right.skill = tuned.skill;
      this.right.diff = foe.diff;
      const assists = ftueAssists(ftueOf(accountMeta()));
      this.right.aggression = foe.aggression * assists.enemyAggressionScale;
      this.layout(foe.diff);
      this.freshArcher(this.left, tapas + assists.extraStartTapas);
      this.freshArcher(this.right, tuned.tapas);
      this.boss = createBossState(ladder, this.right);
      this.bannerTitle = foe.name;
      this.bannerSub = `${foe.title}  ·  Duel ${ladder + 1} of ${LADDER.length}`;
      this.bannerArc = foe.arc ?? "";
      this.bannerStory = foe.story ?? "";
      this.banter = banterFor(foe.name);
      this.banterT = this.banter.length ? 8 : 0;
    } else if (mode === "local") {
      const rival = profile().rivalWarrior;
      const rivalDef = rival !== "none" && warriorUnlocked(rival) ? WARRIORS[rival] : null;
      this.right.warriorId = rivalDef ? rivalDef.id : "none";
      this.right.maxHp = rivalDef ? rivalDef.hp : 100;
      this.right.name = rivalDef ? rivalDef.name : "Susharma";
      this.right.title = rivalDef ? rivalDef.title : "King of Trigarta";
      this.right.tint = rivalDef ? rivalDef.tint : "#e07a5f";
      this.right.skill = 0;
      this.right.diff = 1;
      this.layout(2);
      this.freshArcher(this.left, 40);
      this.freshArcher(this.right, 40);
      this.bannerTitle = "Pass & Play";
      this.bannerSub = `${this.left.name} looses first. The same bow changes hands.`;
    } else {
      this.right.name = "Kavacha";
      this.right.title = "Still target";
      this.right.tint = "#c9c1b2";
      this.right.skill = 0;
      this.right.diff = 1;
      this.layout(1);
      this.freshArcher(this.left, 100);
      this.freshArcher(this.right, 100);
      this.bannerTitle = this.tutorial ? "Learn to Loose" : "Practice Arena";
      this.bannerSub = this.tutorial ? "A still target will teach the bow." : "Tapas unbound. The target rises again.";
    }
    this.prevLeftHp = this.left.hp;
    this.phase = "banner";
    this.bannerT = 1.55;
    this.keepTapas = this.left.tapas;
    this.siegeLines = [];
    if (mode === "duel" || mode === "local") {
      trackLifecycle("duel_started", { mode, ladder, tutorial: false });
    }
  }

  private handleKeys(): void {
    if (this.keys.pressed.has("KeyM")) {
      this.audio.toggleMute();
      this.music.setMuted(this.audio.muted);
    }
    if (this.phase === "vyuha" && this.raid) {
      const onMap = this.raidView.map;
      if (this.keys.pressed.has("Escape")) {
        // Esc steps back: from the map to the menu, from a live battle to End Raid (banking loot/stars), from scout to the map.
        if (this.raidView.treasury) this.raidView.treasury = false;
        else if (onMap) this.phase = "menu";
        else if (this.raid.stage === "battle") this.raid.surrender();
        else this.onRaidHotspot("raid-map");
        return;
      }
      if (onMap) {
        if (this.keys.pressed.has("Enter")) this.onRaidHotspot("raid-map-go");
        return;
      }
      const r = this.raid;
      if (this.keys.pressed.has("KeyP") && r.stage === "battle") {
        this.raidView.paused = !this.raidView.paused;
        return;
      }
      if (this.keys.pressed.has("Equal") || this.keys.pressed.has("NumpadAdd")) {
        const us = this.uiScale();
        this.raidView.adjustZoom(0.15, this.w / us, this.h / us);
        return;
      }
      if (this.keys.pressed.has("Minus") || this.keys.pressed.has("NumpadSubtract")) {
        const us = this.uiScale();
        this.raidView.adjustZoom(-0.15, this.w / us, this.h / us);
        return;
      }
      if (this.keys.pressed.has("Digit0") || this.keys.pressed.has("Numpad0")) {
        this.raidView.resetCamera();
        return;
      }
      if (this.keys.pressed.has("KeyH")) {
        this.onRaidHotspot("raid-hero");
        return;
      }
      // Troops on 1–5 and astras on Q W E R T Y U I, each in tray order (the hero is on H).
      TROOP_ORDER.forEach((id, i) => {
        if (this.keys.pressed.has(`Digit${i + 1}`)) r.selected = { kind: "troop", id };
      });
      SPELL_ORDER.filter((id) => (r.plan.spells[id] ?? 0) > 0 || (r.spells[id] ?? 0) > 0).forEach((id, i) => {
        const key = RAID_SPELL_KEYS[i];
        if (key && this.keys.pressed.has(`Key${key}`)) r.selected = { kind: "spell", id };
      });
      return;
    }
    if (this.keys.pressed.has("Escape")) {
      if (this.savePanel) {
        this.savePanel = false;
        this.savePreview = null;
        this.pendingSaveCode = "";
      } else if (this.ashramTreasury) this.ashramTreasury = false;
      else if (this.phase === "chronicle") this.phase = this.chronicleReturn;
      else if (this.phase === "help" || this.phase === "ashram" || this.phase === "feats" || this.phase === "loadout") this.phase = "menu";
      else if (this.phase === "play") this.paused = !this.paused;
      else if (this.phase === "end") this.phase = "menu";
    }
    if (this.keys.pressed.has("Enter") && this.phase === "menu") this.openLoadout("duel");
    if (this.keys.pressed.has("Enter") && this.phase === "loadout") this.beginPending();
    if (this.phase === "banner" && this.banter.length && (this.keys.pressed.has("Space") || this.keys.pressed.has("Enter"))) {
      this.skipBanter();
      return;
    }
    if (this.phase !== "play" || this.paused) return;
    if (this.mantraCutIn) {
      if (this.keys.pressed.has("Space") || this.keys.pressed.has("Enter")) this.finishMantraCutIn();
      return;
    }
    if (this.keys.pressed.has("KeyB")) this.selectAstra(0);
    if (this.boss?.dharmaPrompt) {
      if (this.keys.pressed.has("Digit1")) {
        resolveBossChoice(this.boss, 1, this.left, this.right, this.bossCallbacks());
        return;
      }
      if (this.keys.pressed.has("Digit2")) {
        resolveBossChoice(this.boss, 2, this.left, this.right, this.bossCallbacks());
        return;
      }
    }
    for (let i = 1; i <= 5; i++) {
      if (this.keys.pressed.has(`Digit${i}`)) this.selectAstra(i);
    }
    if (this.keys.pressed.has("Tab")) {
      const side: Side = this.mode === "local" ? (this.controllable() ?? this.next) : "left";
      const a = this.archer(side);
      const wid = a.warriorId !== "none" ? a.warriorId : undefined;
      const bar = hotbarAstras();
      if (blessedAstras(wid).some((id) => !bar.includes(id))) {
        this.astraDrawerOpen = !this.astraDrawerOpen;
        this.audio.playUi();
      }
    }
    if (this.keys.pressed.has("KeyQ")) {
      const side: Side = this.mode === "local" ? (this.controllable() ?? this.next) : "left";
      const qc = this.offQuiverCounterFor(side);
      if (qc) this.selectAstraById(qc.id, side, true);
    }
    if (this.keys.pressed.has("KeyE") && !this.quick) {
      const who = this.controllable();
      if (who) {
        const foes = this.incoming(who);
        const me = this.archer(who);
        foes.sort((u, v) => Math.abs(u.x - me.x) - Math.abs(v.x - me.x));
        if (foes[0]) this.tapIntercept(who, foes[0]);
      }
    }
    if (this.keys.pressed.has("KeyA")) this.dodge(this.controllable() ?? "left", -1);
    if (this.keys.pressed.has("KeyD")) this.dodge(this.controllable() ?? "left", 1);
    if (this.keys.pressed.has("KeyS") || this.keys.pressed.has("ArrowDown")) this.bowToNarayana();
    if (this.keys.pressed.has("Space")) {
      const indra = this.projectiles.find((p) => p.alive && p.astra === "indra" && !p.child && (this.mode === "local" || p.owner === "left"));
      if (indra) this.splitIndra(indra);
    }
  }

  private handlePointer(): void {
    if (this.pointer.justDown) {
      this.audio.unlock();
      this.music.start();
      this.music.setMuted(this.audio.muted);
      if (this.mantraCutIn && this.phase === "play" && !this.paused) {
        this.finishMantraCutIn();
        return;
      }
      if (this.phase === "banner" && this.banter.length) {
        this.skipBanter();
        return;
      }
      const us = this.uiScale();
      const id = hitHotspot(this.hotspots, this.pointer.x / us, this.pointer.y / us);
      if (id) {
        this.onHotspot(id);
        return;
      }
      if (this.phase === "vyuha" && this.raid) {
        this.raidHold = 0;
        this.raidTap();
        return;
      }
    }
    if (this.phase === "vyuha") return;
    if (this.phase !== "play" || this.paused || this.channel || this.mantraCutIn) {
      if (this.dragging) {
        this.archer(this.dragging).drawing = false;
        this.dragging = null;
        this.dragOrigin = null;
      }
      return;
    }
    if (this.quick) return;
    const who = this.controllable();
    if (this.pointer.justDown) {
      if (who && this.tapIntercept(who)) return;
      const ownIndra = this.projectiles.find((p) => p.alive && p.astra === "indra" && !p.child && (this.mode === "local" || p.owner === "left"));
      if (ownIndra && !who) {
        this.splitIndra(ownIndra);
        return;
      }
      if (who) {
        this.dragging = who;
        this.dragOrigin = this.screenToWorld(this.pointer.x, this.pointer.y);
        this.lastActive = this.time;
        const a = this.archer(who);
        a.drawing = true;
        this.audio.playDraw();
        this.aimAt(a);
      }
    } else if (this.dragging) {
      const a = this.archer(this.dragging);
      if (!this.canShoot(this.dragging)) {
        a.drawing = false;
        this.dragging = null;
        this.dragOrigin = null;
      } else if (this.pointer.down) {
        this.aimAt(a);
      }
    }
    if (this.pointer.justUp && this.dragging) {
      const side = this.dragging;
      const a = this.archer(side);
      const power = a.aimPower;
      const angle = a.aimAngle;
      this.dragging = null;
      this.dragOrigin = null;
      if (power < 0.12) a.drawing = false;
      else this.tryFire(side, angle, power);
    }
  }

  private onHotspot(id: string): void {
    this.audio.playUi();
    if (id === "ftue-skip") {
      this.skipGuidedTutorial();
      return;
    }
    if (id === "hint-dismiss") {
      this.dismissActiveHint();
      return;
    }
    if (id === "unlock-dismiss") {
      this.dismissUnlockNotice();
      return;
    }
    if (this.savePanel) {
      this.onSaveHotspot(id);
      return;
    }
    if (this.ashramTreasury) {
      this.onTreasuryHotspot(id, "ashram");
      return;
    }
    if (id === "hub-cta") {
      this.applyHubCta();
      return;
    }
    if (id.startsWith("feats-filter-")) {
      this.featsFilter = id.slice("feats-filter-".length) as AchievementFilter;
      return;
    }
    if (id === "menu-duel") this.openLoadout("duel");
    else if (id === "menu-vyuha") {
      this.raidProgress = loadRaidProgress();
      const next = Math.min(unlockedFortress(this.raidProgress.stars), FORTRESS_COUNT - 1);
      this.openRaid(next);
      // Raids start at the Durg map, with the next fortress to take picked.
      this.raidView.openMap(next);
      this.phase = "vyuha";
      this.audio.playShankha();
    } else if (id.startsWith("raid-") && this.raid) {
      this.onRaidHotspot(id);
    } else if (id === "menu-local") this.openLoadout("local");
    else if (id === "menu-practice") this.openLoadout("practice");
    else if (id === "menu-ashram") {
      this.phase = "ashram";
      this.ashramPage = 0;
      this.raidProgress = loadRaidProgress();
      this.ashramTreasury = false;
    } else if (id === "dodge-l") this.dodge(this.controllable() ?? "left", -1);
    else if (id === "dodge-r") this.dodge(this.controllable() ?? "left", 1);
    else if (id === "bow-narayana") this.bowToNarayana();
    else if (id === "mantra-skip") this.finishMantraCutIn();
    else if (id === "menu-help") this.phase = "help";
    else if (id === "menu-settings" || id === "pause-saves" || id === "ashram-saves") {
      this.savePanel = true;
      this.savePreview = null;
      this.pendingSaveCode = "";
    }
    else if (id === "menu-feats") this.phase = "feats";
    else if (id === "menu-chronicle" || id === "ashram-chronicle") {
      this.chronicleReturn = id === "ashram-chronicle" ? "ashram" : "menu";
      this.chroniclePage = 0;
      this.phase = "chronicle";
    }
    else if (id === "chronicle-back") this.phase = this.chronicleReturn;
    else if (id === "chronicle-prev") this.chroniclePage = Math.max(0, this.chroniclePage - 1);
    else if (id === "chronicle-next") this.chroniclePage += 1;
    else if (id === "help-tutorial") {
      trackLifecycle("tutorial_started", { platform: "web" });
      this.start("practice", 0, 100, true);
    }
    else if (id === "tutorial-skip") this.endTutorial(false);
    else if (id === "tutorial-done") this.endTutorial(true);
    else if (id === "loadout-difficulty") setDifficulty(nextDifficulty(profile().difficulty));
    else if (id === "loadout-bow") {
      const choices = unlockedBows();
      const at = Math.max(0, choices.indexOf(profile().selectedBow));
      const next = choices[(at + 1) % choices.length];
      setBow(next);
      this.sealNote = `${BOWS[next].name}: ${BOWS[next].blurb}`;
      this.sealNoteT = 2.6;
    }
    else if (id === "loadout-rival") {
      const choices = rivalChoices();
      const at = Math.max(0, choices.indexOf(profile().rivalWarrior));
      setRival(choices[(at + 1) % choices.length]);
    } else if (id === "help-back" || id === "ashram-back" || id === "feats-back" || id === "loadout-back") this.phase = "menu";
    else if (id === "ashram-treasury") {
      this.raidProgress = loadRaidProgress();
      this.ashramTreasury = true;
      this.treasuryNote = "";
    } else if (id === "ashram-warriors") {
      this.ashramTab = "warriors";
      this.ashramPage = 0;
    } else if (id === "ashram-astras") {
      this.ashramTab = "astras";
      this.ashramPage = 0;
    } else if (id === "ashram-prev") this.ashramPage = Math.max(0, this.ashramPage - 1);
    else if (id === "ashram-next") this.ashramPage += 1;
    else if (id === "ashram-sandbox") toggleSandbox();
    else if (id.startsWith("ashram-buy-w-")) this.buy(id.slice("ashram-buy-w-".length), "warrior");
    else if (id.startsWith("ashram-buy-a-")) this.buy(id.slice("ashram-buy-a-".length), "astra");
    else if (id.startsWith("ashram-w-")) setWarrior(id.slice("ashram-w-".length) as WarriorId);
    else if (id.startsWith("ashram-sealed-w-") || id.startsWith("loadout-locked-")) {
      const wid = (id.startsWith("ashram-sealed-w-") ? id.slice("ashram-sealed-w-".length) : id.slice("loadout-locked-".length)) as WarriorId;
      this.sealNote = sealedHint(warriorRule(wid));
      this.sealNoteT = 2.4;
    } else if (id.startsWith("ashram-sealed-a-") || id.startsWith("loadout-sealed-a-")) {
      const aid = (id.startsWith("ashram-sealed-a-") ? id.slice("ashram-sealed-a-".length) : id.slice("loadout-sealed-a-".length)) as AstraId;
      this.sealNote = sealedHint(astraRule(aid));
      this.sealNoteT = 2.4;
    } else if (id.startsWith("loadout-w-")) setWarrior(id.slice("loadout-w-".length) as WarriorId);
    else if (id.startsWith("loadout-slot-")) this.loadoutSlot = Number(id.slice("loadout-slot-".length));
    else if (id.startsWith("loadout-a-")) setLoadoutSlot(this.loadoutSlot, id.slice("loadout-a-".length) as AstraId);
    else if (id === "loadout-begin") this.beginPending();
    else if (id === "pause-resume") {
      this.paused = false;
      if (this.phase === "vyuha") this.raidView.paused = false;
    }
    else if (id === "pause-sound") {
      this.audio.toggleMute();
      this.music.setMuted(this.audio.muted);
    }
    else if (id === "pause-vol-down") this.audio.setVolume(this.audio.volume - 0.1);
    else if (id === "pause-vol-up") this.audio.setVolume(this.audio.volume + 0.1);
    else if (id === "pause-motion") {
      settings().reducedMotion = !settings().reducedMotion;
      saveSettings();
    }
    else if (id === "pause-auto") {
      settings().autoAnswer = !settings().autoAnswer;
      saveSettings();
    }
    else if (id === "pause-mantra") {
      settings().skipMantras = !settings().skipMantras;
      saveSettings();
    }
    else if (id === "pause-focus") {
      const cfg = settings();
      cfg.focus = FOCUS_ORDER[(FOCUS_ORDER.indexOf(cfg.focus) + 1) % FOCUS_ORDER.length];
      saveSettings();
    }
    else if (id === "pause-colorblind") {
      settings().colorblindSafe = !settings().colorblindSafe;
      saveSettings();
    }
    else if (id === "pause-largetext") {
      settings().largeText = !settings().largeText;
      saveSettings();
    }
    else if (id === "pause-lefthand") {
      settings().leftHandedHud = !settings().leftHandedHud;
      saveSettings();
    }
    else if (id === "pause-haptics") {
      settings().haptics = !settings().haptics;
      saveSettings();
    }
    else if (id === "pause-menu") {
      if (this.phase === "vyuha" && this.raid) {
        if (this.raid.stage === "battle") this.raid.surrender();
        this.raidView.paused = false;
        this.phase = "menu";
        return;
      }
      if (!this.settled) this.finishMatch();
      else flushProfile();
      this.phase = "menu";
    }
    else if (id === "end-menu") {
      this.fromRaidChapter = null;
      this.phase = "menu";
    }
    else if (id === "end-next") {
      if (this.endKind === "next_durg" && this.fromRaidChapter !== null) {
        const nextChap = Math.min(FORTRESS_COUNT - 1, this.fromRaidChapter + 1);
        this.fromRaidChapter = null;
        this.raidProgress = loadRaidProgress();
        this.openRaid(nextChap);
        this.phase = "vyuha";
        this.audio.playShankha();
      } else if (this.endKind === "next") this.start("duel", this.ladder + 1, clamp(Math.min(this.keepTapas, TAPAS_CARRY_CAP) + 10, 30, TAPAS_MAX));
      else if (this.endKind === "restart") this.start("duel", 0, 30);
      else if (this.mode === "local") this.start("local", 0, 40);
      else if (this.mode === "duel") this.start("duel", this.ladder, 30);
      else this.start("practice", 0, 100);
    } else if (id.startsWith("astra-")) {
      if (id === "astra-drawer-toggle") {
        this.astraDrawerOpen = !this.astraDrawerOpen;
      } else {
        this.astraDrawerOpen = false;
        this.selectAstra(Number(id.slice(6)));
      }
    } else if (id.startsWith("invoke-astra-")) {
      const aid = id.slice("invoke-astra-".length) as AstraId;
      const side: Side = this.mode === "local" ? (this.controllable() ?? this.next) : "left";
      this.astraDrawerOpen = false;
      this.selectAstraById(aid, side, false);
    } else if (id.startsWith("invoke-counter-")) {
      const aid = id.slice("invoke-counter-".length) as AstraId;
      const side: Side = this.mode === "local" ? (this.controllable() ?? this.next) : "left";
      this.astraDrawerOpen = false;
      this.selectAstraById(aid, side, true);
    }
  }

  private campaignKey(a: Archer): string {
    return `${a.side}:${a.warriorId !== "none" ? a.warriorId : a.name}`;
  }

  private isCampaignSpent(a: Archer, id: AstraId): boolean {
    if (this.mode !== "duel") return false;
    if (!ASTRAS[id].campaignLimit) return false;
    return this.campaignUsed.get(this.campaignKey(a))?.has(id) ?? false;
  }

  private markCampaignUsed(a: Archer, id: AstraId): void {
    if (this.mode !== "duel" || !ASTRAS[id].campaignLimit) return;
    const key = this.campaignKey(a);
    let set = this.campaignUsed.get(key);
    if (!set) {
      set = new Set();
      this.campaignUsed.set(key, set);
    }
    set.add(id);
  }

  private spentSetFor(a: Archer): ReadonlySet<AstraId> | undefined {
    if (this.mode !== "duel") return undefined;
    return this.campaignUsed.get(this.campaignKey(a));
  }

  private warriorHasAstra(a: Archer, id: AstraId): boolean {
    if (id === "basic") return true;
    if (a.warriorId === "none") return false;
    return astraUnlocked(id, a.warriorId);
  }

  /** Finds an affordable, unspent true-counter blessed upon `side` that is NOT in the visible 5-slot quiver. */
  private offQuiverCounterFor(side: Side): { id: AstraId; cost: number } | null {
    const a = this.archer(side);
    if (!a.alive || a.warriorId === "none") return null;
    const bar = hotbarAstras();
    const owned = blessedAstras(a.warriorId);
    for (const p of this.incoming(side)) {
      if (p.vx * a.facing >= 0) continue;
      for (const cid of countersFor(p.astra)) {
        if (bar.includes(cid)) continue;
        if (!owned.includes(cid)) continue;
        if (this.isCampaignSpent(a, cid)) continue;
        const cost = tapasCost(a.warriorId, cid, a.bowId);
        if (this.mode !== "practice" && a.tapas < cost) continue;
        return { id: cid, cost };
      }
    }
    return null;
  }

  private selectAstra(index: number): void {
    const id = hotbarAstras()[index];
    if (!id || this.phase !== "play") return;
    const side: Side = this.mode === "local" ? (this.controllable() ?? this.next) : "left";
    this.selectAstraById(id, side, false);
  }

  private selectAstraById(id: AstraId, side: Side, forceAutoAnswer: boolean): void {
    if (this.phase !== "play") return;
    const a = this.archer(side);
    if (side === "left" && !this.warriorHasAstra(a, id)) {
      this.say("UNATTAINED", `${a.name} has not attained ${ASTRAS[id].name}`, "#f6e2a8");
      return;
    }
    if (this.isCampaignSpent(a, id)) {
      this.say("SEALED FOR CAMPAIGN", `${ASTRAS[id].name} may only be invoked once per warrior`, "#d7c4ff");
      return;
    }
    const cost = tapasCost(a.warriorId, id, a.bowId);
    if (this.mode !== "practice" && a.tapas < cost) {
      this.say("NOT ENOUGH TAPAS", `${ASTRAS[id].name} asks ${cost}`, "#f6e2a8");
      return;
    }
    a.selected = id;
    a.aura = 0.55;
    // Auto-answer: choosing a counter-astra while a shaft is flying at you meets it at once.
    if ((forceAutoAnswer || settings().autoAnswer) && !this.quick && this.canShoot(side) && this.mode !== "local") {
      const foes = this.incoming(side).filter((p) => p.vx * a.facing < 0);
      foes.sort((u, v) => Math.abs(u.x - a.x) - Math.abs(v.x - a.x));
      if (foes[0]) this.tapIntercept(side, foes[0]);
    }
  }

  private controllable(): Side | null {
    if (this.mode === "practice" || this.mode === "duel") return this.canShoot("left") ? "left" : null;
    if (this.canShoot("left")) return "left";
    if (this.canShoot("right")) return "right";
    return null;
  }

  private canShoot(side: Side): boolean {
    if (this.phase !== "play" || this.paused || this.channel || this.mantraCutIn) return false;
    const a = this.archer(side);
    if (!a.alive) return false;
    if (this.mode === "practice" && side === "right") return false;
    if (a.stun > 0 || a.shotLock > 0) return false;
    if (this.next !== side) return false;
    const own = this.projectiles.filter((p) => p.alive && p.owner === side && !p.phantom && !p.disc);
    if (a.warriorId === "ekalavya") return own.length < 2;
    return own.length === 0;
  }

  private aimAt(a: Archer): void {
    const pose = computePose(a, this.time);
    const world = this.screenToWorld(this.pointer.x, this.pointer.y);
    const origin = this.dragOrigin ?? pose.bow;
    let dx = origin.x - world.x;
    let dy = origin.y - world.y;
    const rawD = Math.hypot(dx, dy);
    if (rawD < 4) {
      a.aimPower = 0;
      return;
    }
    if (dx * a.facing < 0) dx = a.facing * Math.max(12, Math.abs(dy) * 0.15);
    const d = Math.hypot(dx, dy);
    let reach = 170 * BOWS[a.bowId].reachMul;
    if (a.warriorId === "arjuna") reach /= 1.2;
    if (a.warriorId === "ekalavya") reach /= 1.45;
    a.aimAngle = Math.atan2(dy, dx);
    a.aimPower = clamp(d / reach, 0, 1);
  }

  /** Enemy shafts that are still flying (candidates for interception). */
  private incoming(side: Side): Projectile[] {
    return this.projectiles.filter((p) => p.alive && p.owner !== side && !p.phantom && !p.child);
  }

  /** Predicted flight of an enemy shaft from where it is now, cached per frame. */
  private pathOf(p: Projectile): Vec[] {
    const cached = this.pathCache.get(p.id);
    if (cached) return cached;
    const pts = projectPath(p, this.wind, 1.8, (x) => this.surfaceAt(x));
    this.pathCache.set(p.id, pts);
    return pts;
  }

  /**
   * The enemy shaft under the pointer, or whose predicted trajectory the pointer is on
   * (then `near` is that spot, so the shot aims to meet it there).
   */
  private pickIncoming(side: Side): { p: Projectile; near?: Vec } | null {
    const at = this.screenToWorld(this.pointer.x, this.pointer.y);
    const reach = 54 / this.zoom;
    let best: { p: Projectile; near?: Vec } | null = null;
    let bestD = reach;
    for (const p of this.incoming(side)) {
      const d = Math.hypot(p.x - at.x, p.y - at.y);
      if (d < bestD) {
        bestD = d;
        best = { p };
      }
    }
    if (best) return best;
    const lane = 40 / this.zoom;
    bestD = lane;
    for (const p of this.incoming(side)) {
      for (const pt of this.pathOf(p)) {
        const d = Math.hypot(pt.x - at.x, pt.y - at.y);
        if (d < bestD) {
          bestD = d;
          best = { p, near: pt };
        }
      }
    }
    return best;
  }

  /**
   * Tap an incoming shaft to meet it: works out the angle and power that put our shaft on its
   * path, draws the bow for a beat and looses. Returns false (so a normal drag starts) when
   * nothing is tapped or the shaft cannot be reached.
   */
  private tapIntercept(side: Side, forced?: Projectile): boolean {
    const pick = forced ? { p: forced } : this.pickIncoming(side);
    if (!pick) return false;
    const target = pick.p;
    const a = this.archer(side);
    // Ballistic astras keep the chosen one (pick the counter-astra first, then tap the shaft);
    // homing, diving and channelled ones cannot be aimed this way, so a plain shaft is used.
    const plain: AstraId[] = ["basic", "agni", "varuna", "vayu", "parjanya", "vajra", "surya", "parvata", "sammohana", "twashtra", "somastra", "shabdavedhi", "nagapasha", "vasavi"];
    let astra: AstraId = a.selected;
    if (!this.warriorHasAstra(a, astra) || (this.mode !== "practice" && a.tapas < tapasCost(a.warriorId, astra, a.bowId))) {
      astra = "basic";
    } else if (!plain.includes(astra)) {
      this.say("CANNOT BE LOOSED SO", `${ASTRAS[astra].name} flies its own way; a plain shaft answers`, "#f6e2a8");
      astra = "basic";
    }
    const pose = computePose(a, this.time);
    const drona = a.warriorId === "drona" || this.archer(target.owner).warriorId === "drona";
    const lead = 0.07;
    const sol = solveIntercept({
      origin: pose.bow,
      facing: a.facing,
      astra,
      wind: this.wind,
      surface: (x) => this.surfaceAt(x),
      target,
      lead,
      extraReach: drona ? 18 : 0,
      near: pick.near,
    });
    if (!sol) {
      this.say("OUT OF REACH", "That shaft cannot be met", "#f6e2a8");
      return false;
    }
    this.lastActive = this.time;
    a.drawing = true;
    a.aimAngle = sol.angle;
    a.aimPower = sol.power;
    this.audio.playDraw();
    this.quick = { side, angle: sol.angle, power: sol.power, astra, t: lead };
    return true;
  }

  private updateQuick(sim: number): void {
    const q = this.quick;
    if (!q) return;
    q.t -= sim;
    if (q.t > 0) return;
    this.quick = null;
    if (this.canShoot(q.side)) {
      this.assistFire = true;
      this.tryFire(q.side, q.angle, q.power, q.astra);
      this.assistFire = false;
    }
    else this.archer(q.side).drawing = false;
  }

  private tryFire(side: Side, angle: number, power: number, override?: AstraId): void {
    if (!this.canShoot(side)) return;
    if (side === "left" || this.mode === "local") this.lastActive = this.time;
    const a = this.archer(side);
    let id = override ?? a.selected;
    if (side === "left" && !this.warriorHasAstra(a, id)) id = "basic";
    if (this.isCampaignSpent(a, id)) {
      this.say("SEALED FOR CAMPAIGN", `${ASTRAS[id].name} has already been invoked`, "#d7c4ff");
      id = "basic";
    }
    let cost = tapasCost(a.warriorId, id, a.bowId);
    if (this.mode !== "practice" && a.tapas < cost) {
      this.say("NOT ENOUGH TAPAS", `${ASTRAS[id].name} asks ${cost}`, "#f6e2a8");
      id = "basic";
      cost = 0;
    }
    if (this.mode !== "practice") a.tapas = clamp(a.tapas - cost, 0, TAPAS_MAX);
    if (this.mode === "practice") a.tapas = 100;
    this.markCampaignUsed(a, id);
    if (this.isCampaignSpent(a, a.selected)) a.selected = "basic";

    // Trigger skippable Side-View -> Front-View Mantra cut-in before loosing divine astras.
    const showMantra =
      id !== "basic" &&
      Boolean(ASTRAS[id].mantra) &&
      !settings().skipMantras &&
      (!this.assistFire || isSupremeAstra(id));
    if (showMantra) {
      a.drawing = false;
      a.aimAngle = angle;
      a.aimPower = power;
      a.aura = 1;
      const timing = MANTRA_AUDIO[id];
      this.mantraCutIn = {
        side,
        astra: id,
        angle,
        power,
        cost,
        time: 0,
        dur: timing ? timing.durationMs / 1000 : isSupremeAstra(id) ? 3.2 : 2.4,
      };
      this.audio.playMantra(id);
      this.music.duck(true);
      return;
    }
    this.executeFire(side, id, angle, power, cost);
  }

  private finishMantraCutIn(): void {
    const m = this.mantraCutIn;
    if (!m) return;
    this.mantraCutIn = null;
    this.audio.stopMantra();
    this.music.duck(false);
    this.executeFire(m.side, m.astra, m.angle, m.power, m.cost);
  }

  private executeFire(side: Side, id: AstraId, angle: number, power: number, cost: number): void {
    const a = this.archer(side);
    if (!a.alive) return;
    if (a.narayana > 0 && !a.bowed && id !== "narayana") {
      a.enraged = true;
      this.say("THE SKY ANSWERS", "Narayanastra doubles upon the defiant", "#d7c4ff");
    }
    if (a.wrecked) angle += rand(-0.05, 0.05);
    a.drawing = false;
    a.stringVib = 1;
    a.fireRecoil = isSupremeAstra(id) ? 1.0 : id === "basic" ? 0.35 : 0.65;
    a.aimPower = power;
    a.aimAngle = angle;
    if (side === "left") {
      this.shotsFired += 1;
      if (id !== "basic") this.astraShots += 1;
      this.tutorialShot();
      this.noteFtue("first_duel_aim");
      if (id !== "basic") this.noteFtue("first_duel_counter");
    }
    if (a.warriorId === "ekalavya") a.shotLock = 0.28;
    if (a.warriorId === "indrajit" && id !== "basic") a.veil = 2.5;
    if (id !== "basic") {
      a.aura = 1;
      this.say(ASTRAS[id].callout, "", ASTRAS[id].color);
    }
    this.audio.playRelease(id);
    this.particles.burstDirected(computePose(a, this.time).hand.x, computePose(a, this.time).hand.y, angle, 0.8, 8, ASTRAS[id].glow, 80, 0.25, 2);
    if (id === "brahma" || id === "pashupata" || id === "vaishnava" || id === "brahmashira") {
      this.channel = { side, astra: id, angle, power, time: 0.78, spent: cost };
      this.darken = 0.28;
      return;
    }
    if (id === "bhargava") {
      this.spawn(side, id, angle, power, true, cost);
      this.volley = { side, angle, power, left: 4, acc: 0, spent: 0 };
      return;
    }
    // Ekalavya's Relentless passive: holds turn for a rapid 2nd shot before handing off!
    let handoff = true;
    if (a.warriorId === "ekalavya" && this.mode !== "practice") {
      if (a.extraShots === 0) {
        a.extraShots = 1;
        handoff = false;
      } else {
        a.extraShots = 0;
      }
    }
    this.spawn(side, id, angle, power, handoff, cost);
    if (id === "basic" && a.warriorId === "arjuna") {
      a.basicCount += 1;
      if (a.basicCount % 3 === 0) this.spawn(side, "basic", angle + a.facing * 0.09, power * 0.96, false, 0);
    }
    if (id === "twashtra") this.loosePhantoms(side, angle, power);
  }

  private loosePhantoms(side: Side, angle: number, power: number): void {
    const foe = this.archer(other(side));
    if (immuneToIllusion(foe.warriorId)) return;
    for (const offset of [-0.2, -0.08, 0.16]) {
      this.spawn(side, "twashtra", angle + offset, power * (0.92 + Math.random() * 0.08), false, 0, true);
    }
  }

  private spawn(side: Side, id: AstraId, angle: number, power: number, handoff = true, spent = 0, phantom = false): void {
    const a = this.archer(side);
    const pose = computePose(a, this.time);
    const bow = BOWS[a.bowId];
    let launch = angle;
    let mul = ASTRAS[id].speedMul * bow.speedMul;
    let diveX = 0;
    if (id === "garuda" && !phantom) {
      diveX = garudaDiveX(pose.bow.x, angle, power, a.facing);
      launch = garudaLaunchAngle(a.facing);
      mul = GARUDA_CLIMB_MUL;
      power = Math.max(power, GARUDA_MIN_POWER);
    }
    const speed = launchSpeed(power, mul);
    const def = ASTRAS[id];
    this.projectiles.push({
      id: this.pid++,
      owner: side,
      astra: id,
      x: pose.bow.x + Math.cos(launch) * 24,
      y: pose.bow.y + Math.sin(launch) * 24,
      vx: Math.cos(launch) * speed,
      vy: Math.sin(launch) * speed,
      alive: true,
      age: 0,
      radius: def.radius,
      damage: phantom ? 0 : def.damage * bow.damageMul,
      gravityScale: def.gravityScale,
      windScale: def.windScale,
      child: false,
      split: false,
      diving: false,
      diveX,
      trail: [],
      credited: false,
      phantom,
      pierce: id === "vajra" || id === "vasavi" || id === "vaishnava",
      disc: false,
      spent: phantom ? 0 : spent,
      assist: this.assistFire && side === "left",
      capability: 1,
    });
    if (!handoff) return;
    this.next = this.mode === "practice" ? "left" : other(side);
    this.windShots++;
    if (this.windShots % 2 === 0) {
      const span = 80 + (this.mode === "duel" ? this.right.diff * 14 : 36);
      this.windTarget = rand(-span, span);
    }
    if (id === "brahma" || id === "pashupata" || id === "vaishnava" || id === "brahmashira" || id === "vasavi") this.shake = Math.max(this.shake, 0.85);
    if (side === "right" && this.boss) {
      onBossAstraCast(this.boss, id, this.right, this.bossCallbacks());
    }
  }

  private bossCallbacks(): BossCallbacks {
    return {
      callout: (text, _x, _y, color) => this.say(text, "", color),
      vfx: (x, y, astra, scale = 1, supreme = false) => this.vfx.spawn(x, y, astra, scale, supreme),
      onVolley: (count) => {
        if (!this.right.alive || !this.left.alive) return;
        const origin = computePose(this.right, this.time).bow;
        const target = computePose(this.left, this.time).chest;
        const shot = solveAim({
          fromX: origin.x,
          fromY: origin.y,
          facing: this.right.facing,
          targetX: target.x,
          targetY: target.y,
          wind: this.wind,
          astra: "basic",
          skill: this.right.skill,
          surface: (x: number) => this.surfaceAt(x),
        });
        this.volley = { side: "right", angle: shot.angle, power: shot.power, left: count, acc: 0.15, spent: 0 };
      },
      onSunsetLoss: () => {
        if (this.left.alive) this.kill(this.left);
      },
    };
  }

  private skipBanter(): void {
    this.banter = [];
    this.banterT = 0;
    this.bannerT = 1.55;
  }

  /** Grants raid feats from the finished fortress without counting it as a duel. */
  private awardRaidFeats(r: RaidBattle): void {
    const data = profile();
    if (data.sandbox) return;
    const deployed = Object.values(r.stats.deployed).reduce((s, n) => s + n, 0);
    const lost = Object.values(r.stats.lost).reduce((s, n) => s + n, 0);
    const stats: MatchStats = {
      mode: "practice",
      won: false,
      ladder: 0,
      difficulty: data.difficulty,
      damageTaken: 0,
      astraShots: 0,
      heads: 0,
      damage: 0,
      seconds: 0,
      raidStars: r.stars,
      raidSeconds: RAID_SECONDS - r.timeLeft,
      raidPeetha: r.stats.peethaCaptured,
      raidAliveFrac: deployed > 0 ? (deployed - lost) / deployed : 0,
    };
    for (const feat of newlyEarned(data, stats)) {
      data.feats.push(feat.id);
      data.tapasyaXP += feat.xp;
    }
    flushProfile();
  }

  private drawBanter(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.fillStyle = "rgba(6, 3, 10, 0.62)";
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const pw = Math.min(720, w - 48);
    const ph = 168;
    const x = (w - pw) / 2;
    const y = h * 0.38;
    ctx.fillStyle = "rgba(30, 18, 12, 0.92)";
    ctx.beginPath();
    ctx.roundRect(x, y, pw, ph, 16);
    ctx.fill();
    this.banter.forEach((line, i) => {
      ctx.fillStyle = "#f6e2a8";
      ctx.font = "700 16px Cinzel, Palatino Linotype, Palatino, serif";
      ctx.fillText(line.speaker, w / 2, y + 32 + i * 52);
      ctx.fillStyle = "#f0d2b4";
      ctx.font = "15px Inter, Segoe UI, sans-serif";
      ctx.fillText(line.text, w / 2, y + 54 + i * 52, pw - 36);
    });
    ctx.fillStyle = "rgba(255, 240, 214, 0.7)";
    ctx.font = "12px Inter, Segoe UI, sans-serif";
    ctx.fillText("Tap or Space to skip", w / 2, y + ph - 18);
  }

  private openRaid(chapter: number, seed?: number, modifier?: RaidModifier | null): void {
    this.raidSeed = seed;
    this.raidModifier = modifier ?? null;
    this.raid = new RaidBattle(chapter, this.raidProgress.levels, profile().selectedWarrior, seed, modifier);
    this.raidView.reset();
    this.raidView.heroes = [...profile().unlockedWarriors];
    // The first durg walks a new player through the raid, once.
    this.raidView.startGuide(chapter === 0 && !this.raidProgress.guided && !modifier);
    // Ground the player has not met before gets a one-off tip while scouting (never during the guide).
    this.raidView.tip = this.raidView.guide.active ? null : pendingTip(this.raid, this.raidProgress.tips);
    this.raidSaved = false;
    this.raidBattleTracked = false;
    this.lastBreakdown = null;
    this.raidView.clearSpectacle();
    this.raidHold = 0;
    this.siegeLines = [];
  }

  private launchSelectedDurg(): void {
    const chapter = this.raidView.mapSel;
    const cleared = (this.raidProgress.stars[chapter] ?? 0) > 0;
    const seed = this.raidView.remix && cleared ? remixSeed(chapter) : undefined;
    this.openRaid(chapter, seed, null);
  }

  private syncMusic(): void {
    this.music.setMuted(this.audio.muted);
    this.music.duck(!!this.mantraCutIn);
    if (this.phase === "play" && this.boss) this.music.setMood("boss");
    else if (this.phase === "play" || (this.phase === "vyuha" && this.raid?.stage === "battle")) this.music.setMood("raid");
    else this.music.setMood("calm");
  }

  /** Lands the selected troop or casts the selected astra under the pointer. */
  private raidTap(holding = false): void {
    const r = this.raid;
    if (!r || r.stage === "over" || this.raidView.armoury || this.raidView.armyEdit || this.raidView.map) return;
    if (this.raidView.paused && r.stage === "battle") return;
    const us = this.uiScale();
    const px = this.pointer.x / us;
    const py = this.pointer.y / us;
    if (py > this.h / us - trayH(this.h / us)) return;
    const t = this.raidView.tileAt(this.w / us, this.h / us, px, py);
    if (t.x < 0 || t.y < 0 || t.x >= GRID || t.y >= GRID) return;
    // While held, quietly skip the forbidden ground instead of flashing a refusal each tick.
    if (holding && (r.orderMode || (r.selected.kind === "troop" && !r.canDeploy(t.x, t.y)))) return;
    const wasScout = r.stage === "scout";
    const troopsBefore = r.troops.length;
    if (r.act(t.x, t.y) && wasScout) this.audio.playShankha();
    if (r.troops.length > troopsBefore) this.noteFtue("first_raid_deploy");
    if (r.heroDeployed && r.heroAbilityUsed) this.noteFtue("first_raid_hero");
  }

  private updateRaid(dt: number): void {
    const r = this.raid;
    if (!r) return;
    const stepDt = Math.min(dt, 0.05);
    this.raidView.stepSpectacle(stepDt);
    const spectacle = this.raidView.spectacleSample.timeScale;
    const speed = r.stage === "battle" ? this.raidView.speed : 1;
    if (this.raidView.map) {
      // Nothing moves behind the map.
      this.raidView.updateMap(stepDt);
      return;
    }
    if (this.raidView.paused && r.stage === "battle") return;
    // Holding on the field keeps landing troops of the selected kind.
    const us = this.uiScale();
    if (this.pointer.down && !this.pointer.justDown && r.selected.kind === "troop" && r.stage !== "over") {
      const onTray = hitHotspot(this.hotspots, this.pointer.x / us, this.pointer.y / us) !== null;
      this.raidHold += stepDt;
      if (!onTray && this.raidHold >= 0.11) {
        this.raidHold = 0;
        this.raidTap(true);
      }
    }
    this.raidAcc += stepDt * speed * spectacle;
    const FIXED = 1 / 60;
    while (this.raidAcc >= FIXED) {
      r.step(FIXED);
      this.raidAcc -= FIXED;
    }
    this.raidView.update(stepDt * speed * spectacle, r, this.w / us, this.h / us, (s) => this.audio.playRaid(s));
    this.raidView.guide.update(r, stepDt);
    this.saveGuideIfDone();
    // A tip still up when the raid begins counts as seen.
    if (this.raidView.tip && r.stage === "battle") this.seeTip(false);
    if (r.stage === "battle" && !this.raidBattleTracked) {
      this.raidBattleTracked = true;
      trackLifecycle("raid_started", { chapter: r.chapter, daily: !!this.raidModifier });
    }
    if (r.stage === "over" && !this.raidSaved) {
      this.raidSaved = true;
      this.raidView.speed = 1;
      const prevStars = this.raidProgress.stars[r.chapter] ?? 0;
      bankRaid(this.raidProgress, r.chapter, r.stars, r.gold, r.grain);
      saveRaidProgress(this.raidProgress);
      this.awardRaidFeats(r);
      const grant = awardRaidRenown(accountMeta(), {
        chapter: r.chapter,
        stars: r.stars,
        prevStars,
        bonusDone: r.bonusDone,
        daily: !!this.raidModifier,
        day: utcDaySeed(),
      });
      persistAccountMeta(grant.meta);
      if (r.stars > 0) {
        this.audio.playShankha();
        const facts = raidSiegeFacts(r);
        this.siegeLines = siegeBannerLines(facts, siegeFromRaid(r));
        trackLifecycle("raid_completed", { chapter: r.chapter, stars: r.stars, destruction: r.percent, renown: grant.gained });
        trackLifecycle("commander_duel_unlocked", { chapter: r.chapter, stars: r.stars });
        if (r.heroDeployed && (r.heroAbilityUsed || r.stage === "over")) this.noteFtue("first_raid_hero");
        if (prevStars <= 0 && r.chapter + 1 < FORTRESS_COUNT) {
          const nextCh = r.chapter + 1;
          if (!claimed(`unlock:${nextCh}`)) {
            const lines = unlockNoticeLines(nextCh);
            if (lines.length) {
              this.unlockNotice = lines;
              this.unlockChapter = nextCh;
            }
          }
        }
      } else {
        trackLifecycle("raid_failed", { chapter: r.chapter, destruction: r.percent });
      }
      if (!this.raidView.tip) this.raidView.tip = pendingDuelTip(r.stars, this.raidProgress.tips);
      this.lastBreakdown = this.raidView.recordChronicle(r, !!this.raidModifier);
    }
  }

  /** Marks the showing tip as seen and saves; with `next`, shows this durg's next new tip, if any. */
  private seeTip(next: boolean): void {
    const tip = this.raidView.tip;
    if (!tip || !this.raid) return;
    if (!this.raidProgress.tips.includes(tip)) this.raidProgress.tips.push(tip);
    saveRaidProgress(this.raidProgress);
    this.raidView.tip = next
      ? (tip === "duel_offer" ? null : pendingTip(this.raid, this.raidProgress.tips))
      : null;
  }

  /** Remembers that the first-raid guide was finished or skipped, so it shows only once. */
  private saveGuideIfDone(): void {
    const g = this.raidView.guide;
    if (g.started && g.finished && !this.raidProgress.guided) {
      this.raidProgress.guided = true;
      saveRaidProgress(this.raidProgress);
    }
  }

  /** Saves, loads or clears an army preset slot and notes the result in the army customizer. */
  private raidPreset(r: RaidBattle, action: string, slot: number): void {
    if (r.stage !== "scout") return;
    const slots = this.raidProgress.armyPresets;
    const name = `Preset ${slot + 1}`;
    if (action === "load") {
      const preset = slots[slot];
      const fit = preset ? r.loadPreset(preset) : null;
      if (fit) this.raidView.presetNote = loadMessage(slot, fit);
      return;
    }
    const had = !!slots[slot];
    const changed = action === "save" ? savePreset(slots, slot, r.army) : clearPreset(slots, slot);
    if (!changed) {
      if (action === "save") this.raidView.presetNote = "Add some troops before saving a preset";
      return;
    }
    const done = action === "clear" ? "cleared" : had ? "overwritten" : "saved";
    const stored = saveRaidProgress(this.raidProgress);
    this.raidView.presetNote = stored ? `${name} ${done}` : `${name} ${done} for now, but this browser could not store it`;
  }

  private onRaidHotspot(id: string): void {
    const r = this.raid;
    if (!r) return;
    if (id === "raid-guide-next") {
      this.raidView.guide.next();
      this.saveGuideIfDone();
    } else if (id === "raid-guide-skip") {
      this.raidView.guide.skip();
      this.saveGuideIfDone();
    } else if (id === "raid-tip-ok") {
      this.seeTip(true);
    } else if (id === "raid-tip-panel") {
      // A tap on the tip's panel is not a tap on the field.
    } else if (id === "raid-guide-panel") {
      // A tap on the guide's panel is not a tap on the field.
    } else if (id === "raid-menu" || id === "raid-map-back") {
      this.phase = "menu";
    } else if (id === "raid-map") {
      if (r.stage === "battle") return;
      // After a win the map points at the durg it opened; otherwise at this one.
      const open = Math.min(unlockedFortress(this.raidProgress.stars), FORTRESS_COUNT - 1);
      const sel = r.stage === "over" && r.stars > 0 ? Math.max(r.chapter, open) : r.chapter;
      this.openRaid(sel);
      this.raidView.openMap(sel);
    } else if (id.startsWith("raid-map-node-")) {
      const i = Number(id.slice("raid-map-node-".length));
      const open = unlockedFortress(this.raidProgress.stars);
      if (i <= open) this.raidView.mapSel = i;
      else this.raidView.noteMap(`Win a star at Durg ${open + 1} to open the road to Durg ${i + 1}`);
    } else if (id === "raid-map-go") {
      this.launchSelectedDurg();
    } else if (id === "raid-map-daily") {
      const open = unlockedFortress(this.raidProgress.stars);
      const day = utcDaySeed();
      const chapter = dailyChapter(open, day);
      const twist = dailyModifier(day);
      this.raidView.mapSel = chapter;
      this.openRaid(chapter, dailySeed(chapter, day), twist.id);
      this.raidView.noteMap(`Daily Durg: ${twist.name}`);
    } else if (id === "raid-map-remix") {
      if ((this.raidProgress.stars[this.raidView.mapSel] ?? 0) > 0) this.raidView.remix = !this.raidView.remix;
    } else if (id === "raid-map-armoury") {
      this.raidView.armoury = true;
    } else if (id === "raid-map-treasury") {
      this.raidView.treasury = true;
      this.raidView.treasuryNote = "";
    } else if (id === "raid-treasury-close") {
      this.raidView.treasury = false;
    } else if (id === "raid-treasury-panel") {
      // Taps on the Treasury panel do not close it.
    } else if (id.startsWith("raid-cosmetic-buy-") || id.startsWith("raid-cosmetic-equip-")) {
      this.onTreasuryHotspot(id, "raid");
    } else if (id === "raid-map-bg" || id === "raid-map-card") {
      // Taps on the map's paper or card do nothing.
    } else if (id === "raid-prev") {
      this.openRaid(Math.max(0, r.chapter - 1));
    } else if (id === "raid-next") {
      this.openRaid(Math.min(unlockedFortress(this.raidProgress.stars), FORTRESS_COUNT - 1, r.chapter + 1));
    } else if (id === "raid-end") {
      r.surrender();
    } else if (id === "raid-again") {
      this.openRaid(r.chapter, this.raidSeed, this.raidModifier);
    } else if (id === "raid-next-durg") {
      this.openRaid(Math.min(FORTRESS_COUNT - 1, r.chapter + 1));
    } else if (id === "raid-duel") {
      if (r.stars <= 0) return;
      const siege = siegeFromRaid(r);
      this.start("duel", r.chapter, 30);
      // A commander duel stands apart from the duel run: fresh campaign astras, and winning it clears no ladder rung.
      this.fromRaidChapter = r.chapter;
      this.raidSavedCampaign = this.campaignUsed;
      this.campaignUsed = new Map();
      const mods = applySiegeToDuel(siege, this.left.tapas, this.right.tapas, this.right.chariotHp, TAPAS_MAX);
      this.left.tapas = mods.playerTapas;
      this.right.tapas = mods.enemyTapas;
      this.right.chariotHp = mods.enemyChariotHp;
      this.siegeLines = siegeBannerLines(raidSiegeFacts(r), siege);
      this.bannerSub += "  ·  Siege Consequences";
      this.noteFtue("first_breach_duel");
      this.audio.playShankha();
    } else if (id === "raid-toggle-3d") {
      this.raidView.use3d = !this.raidView.use3d;
    } else if (id === "raid-follow") {
      this.raidView.toggleFollow();
    } else if (id === "raid-hero") {
      if (this.raidView.paused && r.stage === "battle") return;
      if (!r.heroDeployed) {
        r.selected = { kind: "hero", id: r.heroId };
      } else if (r.triggerHeroAbility()) {
        this.noteFtue("first_raid_hero");
      }
    } else if (id === "raid-hero-pick") {
      if (r.stage === "scout") this.raidView.heroPick = !this.raidView.heroPick;
    } else if (id.startsWith("raid-hero-set-")) {
      const hid = id.slice("raid-hero-set-".length) as WarriorId;
      if (r.stage === "scout" && profile().unlockedWarriors.includes(hid) && r.setHero(hid)) {
        setWarrior(hid);
        this.raidView.heroPick = false;
      }
    } else if (id === "raid-speed") {
      if (r.stage === "battle") this.raidView.speed = this.raidView.speed === 2 ? 1 : 2;
    } else if (id === "raid-rally") {
      if (r.stage === "battle" && !(this.raidView.paused)) r.orderMode = !r.orderMode;
    } else if (id === "raid-armoury") {
      if (r.stage === "scout") this.raidView.armoury = true;
    } else if (id === "raid-armoury-close") {
      this.raidView.armoury = false;
    } else if (id === "raid-army") {
      if (r.stage === "scout" && !this.raidView.guide.active) {
        this.raidView.armyEdit = true;
        this.raidView.presetNote = "";
      }
    } else if (id === "raid-army-close" || id === "raid-army-panel") {
      if (id === "raid-army-close") this.raidView.armyEdit = false;
    } else if (id === "raid-army-reset") {
      r.resetArmy();
      this.raidView.presetNote = "";
    } else if (id.startsWith("raid-army-plus-")) {
      if (r.adjustArmy(id.slice("raid-army-plus-".length) as TroopId, 1)) this.raidView.presetNote = "";
    } else if (id.startsWith("raid-army-minus-")) {
      if (r.adjustArmy(id.slice("raid-army-minus-".length) as TroopId, -1)) this.raidView.presetNote = "";
    } else if (id.startsWith("raid-army-preset-")) {
      const [action, slot] = id.slice("raid-army-preset-".length).split("-");
      this.raidPreset(r, action, Number(slot));
    } else if (id.startsWith("raid-up-")) {
      const tid = id.slice("raid-up-".length) as TroopId;
      if (buyUpgrade(this.raidProgress, tid)) {
        saveRaidProgress(this.raidProgress);
        trackLifecycle("armoury_upgrade_purchased", { troop: tid, level: this.raidProgress.levels[tid] });
        // Nothing has landed yet while scouting, so the new level applies to this raid too.
        if (r.stage === "scout") r.levels[tid] = this.raidProgress.levels[tid];
        this.raidView.upgraded(tid);
        this.audio.playRaid("star");
      }
    } else if (id.startsWith("raid-troop-")) {
      r.selected = { kind: "troop", id: id.slice("raid-troop-".length) as TroopId };
    } else if (id.startsWith("raid-spell-")) {
      r.selected = { kind: "spell", id: id.slice("raid-spell-".length) as SpellId };
    }
  }

  private splitIndra(p: Projectile): void {
    if (!p.alive || p.child || p.astra !== "indra") return;
    p.alive = false;
    for (let i = 0; i < 10; i++) {
      const t = (i - 4.5) / 4.5;
      this.projectiles.push({
        id: this.pid++,
        owner: p.owner,
        astra: "indra",
        x: p.x + t * 18,
        y: p.y + Math.abs(t) * 6,
        vx: t * 250 + rand(-24, 24),
        vy: 150 + Math.abs(t) * 90,
        alive: true,
        age: 0.08,
        radius: 6,
        damage: 10,
        gravityScale: 1,
        windScale: 0.75,
        child: true,
        split: true,
        diving: false,
        diveX: 0,
        trail: [],
        credited: false,
        phantom: false,
        pierce: false,
        disc: false,
        spent: 0,
        capability: p.capability,
      });
    }
    this.say("RAIN OF ARROWS", "Indra loosens the volley", "#ffe56a");
    this.audio.playThunder();
    this.shake = Math.max(this.shake, 0.4);
    this.rings.push({ x: p.x, y: p.y, r: 30, life: 0.4, max: 0.4, color: "#ffe56a", width: 2 });
  }

  private updatePlay(dt: number): void {
    this.windBase = lerp(this.windBase, this.windTarget, Math.min(1, dt * 1.6));
    this.updateGust(dt);
    this.wind = this.windBase + this.gust;
    if (this.boss && this.mode === "duel") {
      stepBoss(this.boss, dt, this.left, this.right, this.bossCallbacks());
    }
    this.darken = this.channel ? Math.min(0.72, this.darken + dt * 1.4) : Math.max(0, this.darken - dt);
    this.flash = Math.max(0, this.flash - dt * 1.4);

    for (const a of [this.left, this.right]) {
      a.wheel += dt * 1.4;
      a.stringVib *= Math.exp(-dt * 7);
      a.aura = Math.max(0, a.aura - dt * 0.8);
      a.recoil *= Math.exp(-dt * 2.4);
      a.fireRecoil *= Math.exp(-dt * 7.5);
      a.hitFlash = Math.max(0, a.hitFlash - dt);
      a.grace = Math.max(0, a.grace - dt);
      a.stun = Math.max(0, a.stun - dt);
      a.veil = Math.max(0, a.veil - dt);
      a.blind = Math.max(0, a.blind - dt);
      a.shotLock = Math.max(0, a.shotLock - dt);
      a.dodgeCd = Math.max(0, a.dodgeCd - dt);
      a.horseHit = Math.max(0, a.horseHit - dt * 3);
      a.chariotHit = Math.max(0, a.chariotHit - dt * 3);
      if (a.dodgeTo !== null) {
        const gap = a.dodgeTo - a.x;
        // Fast-start ease-out burst so dodging feels snappy and responsive.
        const step = Math.max(380, Math.abs(gap) * 9.5) * dt;
        if (Math.abs(gap) <= step) {
          a.x = a.dodgeTo;
          a.dodgeTo = null;
        } else a.x += Math.sign(gap) * step;
      }
      if (a.alive && a.wrecked && Math.random() < dt * 6) this.particles.spawn(a.x + rand(-60, 60), a.y + 40, 1, "#4a4038", 24, 0.9, 3, -50);
      else if (a.alive && a.chariotHp < CHARIOT_HP * 0.35 && !a.wrecked && Math.random() < dt * 3) this.particles.spawn(a.x + rand(-50, 50), a.y + 30, 1, "#5a4a3e", 20, 0.8, 2.6, -40);
      a.narayana = Math.max(0, a.narayana - dt);
      if (a.narayana === 0) {
        a.bowed = false;
        a.enraged = false;
      }
      if (a.stun > 0) a.drawing = false;
      if (a.alive && !a.drawing) idleAim(a);
      if (a.ragdoll) {
        for (const part of a.ragdoll) {
          part.vy += GRAVITY * 0.55 * dt;
          part.x += part.vx * dt;
          part.y += part.vy * dt;
          const s = this.surfaceAt(part.x);
          if (part.y > s) {
            part.y = s;
            part.vy *= -0.28;
            part.vx *= 0.72;
          }
        }
      }
      if (!a.alive) continue;
      if (a.warriorId === "ashwatthama") {
        a.burn = 0;
        a.poison = 0;
        a.regenAcc += dt;
        if (a.regenAcc >= 5) {
          a.regenAcc = 0;
          a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.03);
        }
      }
      if (a.burn > 0) {
        a.burn -= dt;
        a.hp -= a.burnDps * dt;
        a.damaged = true;
        if (Math.random() < dt * 10) this.particles.spawn(a.x, a.y - 70, 1, "#ff8a3a", 30, 0.4, 2, -20);
        if (a.hp <= 0) this.kill(a);
      }
      if (a.alive && a.poison > 0) {
        a.poison -= dt;
        a.hp -= a.poisonDps * dt;
        a.damaged = true;
        if (Math.random() < dt * 8) this.particles.spawn(a.x, a.y - 60, 1, "#7dff6a", 20, 0.45, 2, 20);
        if (a.hp <= 0) this.kill(a);
      }
    }

    if (this.channel) {
      this.channel.time -= dt;
      const a = this.archer(this.channel.side);
      a.aura = 1;
      a.drawing = false;
      if (this.channel.time <= 0) {
        const ch = this.channel;
        this.channel = null;
        this.spawn(ch.side, ch.astra, ch.angle, ch.power, true, ch.spent);
        this.flash = 0.85;
      }
    }

    const flying = this.projectiles.slice();
    for (const p of flying) {
      if (!p.alive) continue;
      const steps = Math.max(1, Math.ceil((Math.hypot(p.vx, p.vy) * dt) / 16));
      const sdt = dt / steps;
      for (let s = 0; s < steps && p.alive; s++) this.stepProjectile(p, sdt);
    }
    this.projectiles = this.projectiles.filter((p) => p.alive);

    for (const z of this.zones) {
      z.life -= dt;
      const foe = this.archer(other(z.owner));
      if (!foe.alive) continue;
      const pose = computePose(foe, this.time);
      const near = Math.hypot(pose.hip.x - z.x, pose.footL.y - z.y) < z.r || Math.hypot(pose.chest.x - z.x, pose.chest.y - z.y) < z.r * 0.75;
      if (near) {
        foe.hp -= z.dps * dt;
        foe.damaged = true;
        if (foe.burn < 0.4) {
          foe.burn = 0.45;
          foe.burnDps = z.dps;
        }
        if (foe.hp <= 0) this.kill(foe);
      }
    }
    this.zones = this.zones.filter((z) => z.life > 0);
    this.updateStorms(dt);
    this.updateVolley(dt);

    const live = this.projectiles.length > 0;
    if (this.hadLive && !live) {
      if (this.mode !== "practice") {
        for (const a of [this.left, this.right]) {
          if (a.alive && !a.damaged) a.tapas = clamp(a.tapas + 7, 0, TAPAS_MAX);
          a.damaged = false;
        }
      } else this.left.tapas = 100;
    }
    this.hadLive = live;

    this.particles.update(dt);
    for (const f of this.floaters) {
      f.life -= dt;
      f.y -= 28 * dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
    for (const c of this.callouts) c.life -= dt;
    this.callouts = this.callouts.filter((c) => c.life > 0);
    for (const f of this.flares) f.life -= dt;
    this.flares = this.flares.filter((f) => f.life > 0);
    for (const r of this.rays) r.life -= dt;
    this.rays = this.rays.filter((r) => r.life > 0);
    this.hurtPulse = Math.max(0, this.hurtPulse - dt * 2.2);
    this.updateSmolder(dt);
    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const b of this.bolts) b.life -= dt;
    this.bolts = this.bolts.filter((b) => b.life > 0);
    for (const d of this.decals) d.life -= dt;
    this.decals = this.decals.filter((d) => d.life > 0);

    this.updateAi(dt);
    if (this.mode === "duel" && this.right.alive) {
      this.aiDodgeAcc += dt;
      if (this.aiDodgeAcc >= 1 / 12) {
        this.aiDodgeAcc = 0;
        this.aiDodge();
      }
    }

    if (this.mode === "practice" && !this.right.alive) {
      if (this.respawn < 0) this.respawn = 1.15;
      this.respawn -= dt;
      if (this.respawn <= 0) {
        this.freshArcher(this.right, 100);
        this.right.y = GROUND_Y - rand(96, 170);
        this.respawn = -1;
        this.say("KAVACHA RISES", "The target is restored", "#f6e2a8");
      }
    }

    if (this.mode !== "practice" && (!this.left.alive || !this.right.alive)) {
      if (this.finishTimer < 0) this.finishTimer = 1.55;
      this.finishTimer -= dt;
      if (this.finishTimer <= 0) this.openEnd();
    }
  }

  /** A quick sidestep along the chariot track. Costs nothing but a cooldown; a downed team cannot pull the chariot. */
  private dodge(side: Side, dir: -1 | 1): boolean {
    const a = this.archer(side);
    if (!a.alive || a.dodgeCd > 0 || a.horsesDown || a.stun > 0 || this.phase !== "play" || this.paused || this.channel || this.mantraCutIn) return false;
    const to = clamp(a.x + dir * DODGE_REACH, a.anchor - 84, a.anchor + 84);
    if (Math.abs(to - a.x) < 12) return false;
    a.dodgeTo = to;
    a.dodgeCd = DODGE_COOLDOWN;
    a.grace = Math.max(a.grace, 0.08);
    this.particles.spawn(a.x - dir * 30, a.y + 92, 12, "#d8c29a", 150, 0.45, 2.4, -10);
    this.audio.playDraw();
    return true;
  }

  /** The AI steps out of the way of a shaft that will reach its chariot's line (throttled to 12 Hz). */
  private aiDodge(): void {
    const ai = this.right;
    if (ai.dodgeCd > 0 || ai.horsesDown || ai.stun > 0 || ai.diff < 2 || bossDodgeLocked(this.boss)) return;
    for (const p of this.projectiles) {
      if (!p.alive || p.owner !== "left" || p.phantom || p.child || p.disc) continue;
      const pts = projectPath(p, this.wind, 1.2, (x) => this.surfaceAt(x));
      const chest = computePose(ai, this.time).chest;
      let nearest = Infinity;
      let at = 0;
      for (let i = 0; i < pts.length; i += 4) {
        const d = Math.hypot(pts[i].x - chest.x, pts[i].y - chest.y);
        if (d < nearest) {
          nearest = d;
          at = i;
        }
      }
      if (nearest < 78 && at * SIM_STEP < 0.95 && Math.random() < 0.1 * (ai.diff + ai.skill * 4)) {
        const dir = pts[at].x > ai.x ? -1 : 1;
        this.dodge("right", dir as -1 | 1);
        return;
      }
    }
  }

  /** Wear on the horse team or chariot. A team brought down stalls the chariot; a wreck unsteadies the bow. */
  private hurtPart(foe: Archer, part: "horse" | "chariot", amount: number, attacker: Archer, x: number, y: number): void {
    if (!foe.alive || amount <= 0) return;
    this.floaters.push({ x: x + rand(-8, 8), y: y - 20, text: `${Math.round(amount)}`, life: 0.8, max: 0.8, crit: false, color: part === "horse" ? "#ffb98a" : "#d9b27c" });
    const dir = Math.sign(foe.x - attacker.x) || -foe.facing;
    if (part === "horse") {
      if (foe.horsesDown) return;
      foe.horseHp -= amount;
      foe.horseHit = 1;
      foe.recoil = dir * Math.min(24, Math.abs(foe.recoil) + amount * 0.5);
      this.particles.spawn(x, y, 8, "#c88a5a", 140, 0.45, 2.4, 40);
      if (foe.horseHp <= 0) {
        foe.horsesDown = true;
        foe.horseHp = 0;
        foe.stun = Math.max(foe.stun, 1.2);
        foe.drawing = false;
        foe.dodgeTo = null;
        attacker.tapas = clamp(attacker.tapas + (this.mode === "practice" ? 0 : 10), 0, TAPAS_MAX);
        this.say("THE HORSES FALL", `${foe.name} can no longer dodge`, "#ffb98a");
        this.shake = Math.max(this.shake, 0.6);
        this.hitStop = Math.max(this.hitStop, 0.08);
        const h = horseShape(foe);
        this.particles.spawn(h.x, h.y + 40, 26, "#caa97a", 220, 0.8, 3.4, 30);
        this.rings.push({ x: h.x, y: h.y + 60, r: 30, life: 0.6, max: 0.6, color: "#d8c29a", width: 3 });
      }
    } else {
      if (foe.wrecked) return;
      foe.chariotHp -= amount;
      foe.chariotHit = 1;
      foe.recoil = dir * Math.min(26, Math.abs(foe.recoil) + amount * 0.45);
      this.particles.spawn(x, y, 9, "#8a5a2b", 170, 0.5, 2.6, 60);
      if (foe.chariotHp <= 0) {
        foe.wrecked = true;
        foe.chariotHp = 0;
        foe.hp -= 8;
        foe.damaged = true;
        foe.stun = Math.max(foe.stun, 0.5);
        foe.drawing = false;
        this.say("THE CHARIOT SHATTERS", `${foe.name} aims unsteadily from the wreck`, "#e6c28a");
        this.shake = Math.max(this.shake, 0.9);
        this.hitStop = Math.max(this.hitStop, 0.1);
        const c = chariotCentre(foe);
        this.particles.spawn(c.x, c.y, 44, "#8a5a2b", 320, 0.9, 3.6, 120);
        this.particles.spawn(c.x, c.y, 18, "#f0d2a2", 200, 0.7, 2.4, 40);
        this.rings.push({ x: c.x, y: c.y, r: 50, life: 0.7, max: 0.7, color: "#f0d2a2", width: 5 });
        this.audio.playThunder();
        if (foe.hp <= 0) this.kill(foe);
      }
    }
  }

  /** A shaft meets the horses or the chariot. */
  private onStructure(p: Projectile, foe: Archer, part: "horse" | "chariot"): void {
    const attacker = this.archer(p.owner);
    if (p.phantom) {
      p.alive = false;
      this.particles.spawn(p.x, p.y, 8, "#ead8ff", 80, 0.35, 2, 0);
      return;
    }
    const flag = part === "horse" ? 1 : 2;
    const amount = p.damage * (part === "horse" ? 0.95 : 0.85) * (p.astra === "parvata" && part === "chariot" ? 1.6 : 1) * (p.child || p.disc ? 0.3 : 1);
    this.hurtPart(foe, part, amount, attacker, p.x, p.y);
    p.struck = (p.struck ?? 0) | flag;
    if (!p.credited && this.mode !== "practice") {
      p.credited = true;
      attacker.tapas = clamp(attacker.tapas + 6, 0, TAPAS_MAX);
    }
    if (p.astra === "agni") this.addZone(p);
    if (p.astra === "varuna" || p.astra === "parjanya") this.extinguish(p.x, p.y, 210);
    this.audio.playHit(false);
    this.boom(p);
    if (!p.pierce) p.alive = false;
  }

  /** An occasional squall: dust streams in from one side first, then the wind leans on every shaft in flight. */
  private updateGust(dt: number): void {
    if (this.mode === "practice" || this.tutorial) {
      this.gust = 0;
      this.gustWarn = 0;
      return;
    }
    if (this.gustWarn > 0) {
      this.gustWarn -= dt;
      const dir = Math.sign(this.gustNext);
      if (Math.random() < dt * 40) {
        const x = this.camX + (dir > 0 ? -1 : 1) * rand(380, 520);
        this.particles.spawn(x, rand(GROUND_Y - 260, GROUND_Y - 40), 1, "#e9d7b4", 220 * dir, 0.9, 2, 0);
      }
      if (this.gustWarn <= 0) this.gust = this.gustNext;
      return;
    }
    if (Math.abs(this.gust) > 0.5) {
      this.gust *= Math.exp(-dt * 0.9);
      const dir = Math.sign(this.gust);
      if (Math.random() < dt * 60) {
        const x = this.camX + (dir > 0 ? -1 : 1) * rand(300, 520);
        this.particles.spawn(x, rand(GROUND_Y - 300, GROUND_Y - 40), 1, "#e9d7b4", 420 * dir, 0.7, 2, 0);
      }
      return;
    }
    this.gust = 0;
    this.gustT -= dt;
    if (this.gustT <= 0) {
      this.gustT = rand(7, 12);
      this.gustNext = (Math.random() < 0.5 ? -1 : 1) * rand(32, 62);
      this.gustWarn = 0.9;
      this.floaters.push({ x: this.camX, y: GROUND_Y - 330, text: this.gustNext > 0 ? "GUST  >>>" : "<<<  GUST", life: 1.1, max: 1.1, crit: false, color: "#e9d7b4" });
    }
  }

  private updateAi(dt: number): void {
    if (this.mode !== "duel") return;
    const ai = this.right;
    if (!ai.alive) return;
    if (ai.narayana > 0 && !ai.bowed && !ai.enraged && Math.random() < dt * 0.35) {
      ai.bowed = true;
      this.say("PRANAM", `${ai.name} bows to Narayanastra`, "#d7c4ff");
    }
    if (!this.canShoot("right")) {
      this.ai = null;
      if (!this.channel || this.channel.side !== "right") ai.drawing = false;
      return;
    }
    if (!this.ai) {
      const incoming = this.projectiles.filter((p) => p.alive && p.owner === "left" && !p.child && !p.disc);
      if (incoming.length > 0) {
        // Roll pickCounter ONCE per incoming projectile ID instead of re-rolling at 120 Hz.
        const fresh = incoming.filter((p) => !this.aiCounterChecked.has(p.id));
        if (fresh.length === 0) return;
        for (const p of fresh) this.aiCounterChecked.add(p.id);
        const counter = pickCounter(ai, fresh, (id) => !this.isCampaignSpent(ai, id));
        if (!counter) return;
        this.planAi(counter.astra, true, counter.target);
      } else {
        this.aiCounterChecked.clear();
        this.planAi(pickOffense(ai, this.left.hp, (id) => !this.isCampaignSpent(ai, id)), false);
      }
      return;
    }
    this.ai.timer -= dt;
    if (this.ai.stage === "think") {
      // Smoothly slew aimAngle toward the planned shot during think so there is no snap.
      ai.aimAngle += wrapAngle(this.ai.angle - ai.aimAngle) * Math.min(1, dt * 6);
      if (this.ai.timer <= 0) {
        this.ai.stage = "draw";
        this.ai.timer = 0.36;
        ai.drawing = true;
        ai.selected = this.ai.astra;
        this.audio.playDraw();
      }
    } else if (this.ai.stage === "draw") {
      const t = 1 - Math.max(0, this.ai.timer) / 0.36;
      ai.drawing = true;
      ai.aimAngle += wrapAngle(this.ai.angle - ai.aimAngle) * Math.min(1, dt * 14);
      ai.aimPower = this.ai.power * Math.min(1, t);
      ai.selected = this.ai.astra;
      if (this.ai.timer <= 0) {
        const plan = this.ai;
        this.ai = null;
        this.tryFire("right", plan.angle, plan.power);
      }
    }
  }

  private planAi(astra: AstraId, intercept: boolean, targetProj?: Projectile): void {
    const ai = this.right;
    const foePose = computePose(this.left, this.time);
    ai.selected = astra;
    const prevAngle = ai.aimAngle;
    let solved = { angle: restAngle(ai.facing), power: 0.75 };
    const hurry = intercept ? Math.max(0.12, 0.48 - ai.diff * 0.06) : 0.55 + (1 - ai.skill) * 0.55;
    let intercepted = false;
    if (intercept && targetProj && targetProj.alive && astra !== "garuda" && astra !== "narayana") {
      const origin = computePose(ai, this.time).bow;
      const drona = ai.warriorId === "drona" || this.left.warriorId === "drona";
      const sol = solveIntercept({
        origin,
        facing: ai.facing,
        astra,
        wind: this.wind,
        surface: (x) => this.surfaceAt(x),
        target: targetProj,
        lead: hurry + 0.36,
        extraReach: drona ? 18 : 0,
      });
      if (sol) {
        const err = (1 - ai.skill) * 0.08;
        solved = { angle: sol.angle + rand(-err, err), power: clamp(sol.power + rand(-err, err) * 0.3, 0.25, 1) };
        intercepted = true;
      }
    }
    if (!intercepted) {
      ai.aimAngle = restAngle(ai.facing);
      for (let i = 0; i < 2; i++) {
        const origin = computePose(ai, this.time).bow;
        solved = solveAim({
          fromX: origin.x,
          fromY: origin.y,
          facing: ai.facing,
          targetX: foePose.chest.x,
          targetY: foePose.chest.y,
          wind: this.wind,
          astra,
          skill: ai.skill,
          surface: (x) => this.surfaceAt(x),
        });
        ai.aimAngle = solved.angle;
      }
    }
    ai.aimAngle = prevAngle;
    if (ai.blind > 0) solved.angle += rand(-0.4, 0.4);
    if (this.left.veil > 0) solved.angle += rand(-0.25, 0.25);
    if (this.projectiles.some((p) => p.alive && p.phantom && p.owner === "left")) solved.angle += rand(-0.2, 0.2);
    if (ai.stun > 0) return;
    this.ai = { angle: solved.angle, power: solved.power, astra, timer: hurry + ai.stun, stage: "think" };
  }

  private stepProjectile(p: Projectile, dt: number): void {
    p.age += dt;
    const foe = this.archer(other(p.owner));
    if (p.astra === "naga" && p.age > 0.3 && foe.alive) {
      const chest = computePose(foe, this.time).chest;
      this.steer(p, chest.x, chest.y, 2.15, dt, Math.hypot(p.vx, p.vy));
    }
    if (p.astra === "nagapasha" && p.age > 0.28 && foe.alive) {
      const chest = computePose(foe, this.time).chest;
      this.steer(p, chest.x, chest.y, 1.6, dt, Math.hypot(p.vx, p.vy));
    }
    if (p.astra === "shabdavedhi" && p.age > 0.22 && foe.alive) {
      // Sound-guided lock: tracks target cleanly regardless of veil, illusions, or blind.
      const chest = computePose(foe, this.time).chest;
      this.steer(p, chest.x, chest.y, 2.6, dt, Math.hypot(p.vx, p.vy));
    }
    if (p.astra === "garuda" && !p.diving && (p.age > 0.5 || p.vy > 20)) {
      p.diving = true;
      const naga = this.projectiles.find((o) => o.alive && o.id !== p.id && o.owner !== p.owner && (o.astra === "naga" || o.astra === "nagapasha"));
      let tx = p.diveX;
      let ty = this.surfaceAt(tx) - 8;
      if (naga) {
        tx = naga.x;
        ty = naga.y;
      } else if (foe.alive && Math.abs(p.diveX - foe.x) < 155) {
        ty = computePose(foe, this.time).chest.y;
      }
      const ang = Math.atan2(ty - p.y, tx - p.x);
      const sp = GARUDA_DIVE_SPEED;
      p.vx = Math.cos(ang) * sp;
      p.vy = Math.sin(ang) * sp;
    } else if (p.astra === "garuda" && p.diving) {
      const naga = this.projectiles.find((o) => o.alive && o.owner !== p.owner && (o.astra === "naga" || o.astra === "nagapasha"));
      if (naga) this.steer(p, naga.x, naga.y, 5.5, dt, Math.max(1000, Math.hypot(p.vx, p.vy)));
    }
    if (p.astra === "vayu") {
      for (const o of this.projectiles) {
        if (!o.alive || o.owner === p.owner || isSupremeAstra(o.astra)) continue;
        const d = Math.hypot(o.x - p.x, o.y - p.y);
        if (d < 108 && d > 1) {
          o.vx += ((o.x - p.x) / d) * 1500 * dt;
          o.vy += ((o.y - p.y) / d) * 700 * dt;
        }
      }
    }
    if (p.astra === "varuna" || p.astra === "somastra") this.extinguish(p.x, p.y, 40);

    const prevVy = p.vy;
    p.vx += this.wind * p.windScale * dt;
    p.vy += GRAVITY * p.gravityScale * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.trail.push({ x: p.x, y: p.y });
    if (p.trail.length > (isSupremeAstra(p.astra) ? 20 : 12)) p.trail.shift();

    if (p.astra === "agni" && Math.random() < 0.7) this.particles.spawn(p.x, p.y, 1, Math.random() < 0.5 ? "#ff6a2a" : "#ffd27a", 40, 0.35, 2.4, -10);
    if (p.astra === "varuna" && Math.random() < 0.5) this.particles.spawn(p.x, p.y, 1, "#8ad8ff", 30, 0.3, 2, 40);
    if (p.astra === "brahma" && Math.random() < 0.8) this.particles.spawn(p.x, p.y, 2, "#fff6d2", 80, 0.35, 3, 0);
    if (p.astra === "pashupata" && Math.random() < 0.85) this.particles.spawn(p.x, p.y, 2, Math.random() < 0.5 ? "#c58cff" : "#f5e6ff", 90, 0.38, 3.2, 0);
    if ((p.astra === "parjanya" || p.astra === "sammohana") && Math.random() < 0.6) this.particles.spawn(p.x, p.y, 1, ASTRAS[p.astra].glow, 24, 0.35, 2, 10);
    if (p.astra === "vajra" && Math.random() < 0.8) this.particles.spawn(p.x, p.y, 1, "#ffffff", 40, 0.12, 2, 0);
    if (p.astra === "narayana" && !p.disc && !p.split && p.age > 0.4) {
      this.burstNarayana(p);
      return;
    }

    if (p.astra === "indra" && !p.child && prevVy < 0 && p.vy >= 0) {
      this.splitIndra(p);
      return;
    }

    if (p.x < -360 || p.x > WORLD_W + 360 || p.y > GROUND_Y + 180) {
      p.alive = false;
      return;
    }

    for (const o of this.projectiles) {
      if (!p.alive || !o.alive || o.id === p.id || o.owner === p.owner) continue;
      const reach = o.radius + p.radius + (this.archer(p.owner).warriorId === "drona" || this.archer(o.owner).warriorId === "drona" ? 18 : 0);
      // Closest approach over the last step, so fast shafts cannot slip through each other.
      const rx = o.x - p.x;
      const ry = o.y - p.y;
      const rvx = o.vx - p.vx;
      const rvy = o.vy - p.vy;
      const v2 = rvx * rvx + rvy * rvy;
      const tc = v2 > 0 ? clamp(-(rx * rvx + ry * rvy) / v2, -dt, 0) : 0;
      if (Math.hypot(rx + rvx * tc, ry + rvy * tc) <= reach) {
        this.onClash(p, o);
        if (!p.alive) return;
      }
    }

    if (p.age > 0.05 && foe.alive) {
      const pose = computePose(foe, this.time);
      for (const hit of pose.hits) {
        if (Math.hypot(p.x - hit.x, p.y - hit.y) <= hit.r + p.radius) {
          if (p.pierce && p.credited) break;
          if (p.phantom) {
            p.alive = false;
            this.particles.spawn(p.x, p.y, 8, "#ead8ff", 80, 0.35, 2, 0);
            return;
          }
          this.onBody(p, foe, hit.kind);
          if (!p.pierce) p.alive = false;
          return;
        }
      }
    }

    if (p.age > 0.05 && foe.alive) {
      const part = structureAt(foe, p.x, p.y, p.radius);
      if (part && !((p.struck ?? 0) & (part === "horse" ? 1 : 2))) {
        this.onStructure(p, foe, part);
        if (!p.alive) return;
      }
    }

    if (p.age > 0.07 && p.vy > 0 && p.y >= this.surfaceAt(p.x)) {
      p.y = this.surfaceAt(p.x);
      this.onGround(p);
      p.alive = false;
    }
  }

  private steer(p: Projectile, tx: number, ty: number, rate: number, dt: number, speed: number): void {
    const desired = Math.atan2(ty - p.y, tx - p.x);
    const current = Math.atan2(p.vy, p.vx);
    const delta = clamp(wrapAngle(desired - current), -rate * dt, rate * dt);
    const na = current + delta;
    p.vx = Math.cos(na) * speed;
    p.vy = Math.sin(na) * speed;
  }

  private onClash(a: Projectile, b: Projectile): void {
    const mass = (q: Projectile): number => clashMass(q.damage, q.radius, ASTRAS[q.astra].speedMul);
    const outcome = resolveClash(a.astra, b.astra, mass(a), mass(b));
    if (outcome.killA) a.alive = false;
    if (outcome.killB) b.alive = false;
    for (const [q, keep] of [[a, outcome.keepA], [b, outcome.keepB]] as const) {
      if (keep === undefined || !q.alive) continue;
      q.capability *= keep;
      q.damage *= keep;
      if (keep < 0.99) {
        q.vx *= 0.85;
        q.vy *= 0.85;
      }
    }
    const supremeClash = isSupremeAstra(a.astra) || isSupremeAstra(b.astra);
    const perfect = !a.phantom && !b.phantom && this.mode !== "local" && [a, b].some((q) => q.owner === "left" && q.assist);
    if (!perfect) this.say(outcome.text, outcome.sub, outcome.kind === "steam" ? "#d5f4ff" : outcome.kind === "cosmic" ? "#fff6d0" : "#f6e2a8");
    this.audio.playClash();
    this.hitStop = Math.max(this.hitStop, supremeClash ? 0.2 : outcome.kind === "cosmic" ? 0.14 : 0.05);
    this.shake = Math.max(this.shake, outcome.kind === "cosmic" ? 1 : 0.45);
    const x = (a.x + b.x) / 2;
    const y = (a.y + b.y) / 2;
    if (supremeClash) {
      this.cosmicClashT = 0.7;
      this.cosmicClashPt = { x, y };
      this.cosmicAccent = ASTRAS[isSupremeAstra(a.astra) ? a.astra : b.astra].color;
      this.flash = Math.max(this.flash, 0.7);
      this.addRays(x, y, 24, 18, 220, this.cosmicAccent, 0.65, 2.8);
      this.spectacle.trigger("supreme_clash", x, y, settings().reducedMotion);
      triggerHaptic([18, 28, 18]);
    }
    const color = outcome.kind === "steam" ? "#e8fbff" : outcome.kind === "feather" ? "#ffd98a" : "#fff1c2";
    this.clashBurst(x, y, outcome.kind, color, a, b);
    this.vfx.spawn(x, y, a.astra !== "basic" ? a.astra : b.astra, supremeClash ? 1.25 : 1.0, supremeClash);
    for (const side of ["left", "right"] as const) {
      const w = this.archer(side);
      const dist = Math.hypot(w.x - x, w.y - y);
      const falloff = clamp(1 - dist / 1100, 0.25, 1);
      impulseRigShockwave(side, (w.x - x) * w.facing, (supremeClash ? 340 : 175) * falloff);
    }
    if (outcome.kind === "steam") this.extinguish(x, y, 180);
    if (outcome.purify) this.purify(x, y);
    if (!a.phantom && !b.phantom) {
      this.clashes += 1;
      if (a.owner === "left" || b.owner === "left") this.noteFtue("first_duel_counter");
      // Answering a shaft with a tap-intercept pays off: a perfect block returns Tapas and a beat of stillness.
      const mine = [a, b].find((s) => s.owner === "left" && s.assist);
      if (mine && this.mode !== "local") {
        const left = this.archer("left");
        left.tapas = clamp(left.tapas + (this.mode === "practice" ? 0 : 25), 0, TAPAS_MAX);
        this.hitStop = Math.max(this.hitStop, 0.14);
        this.say("PERFECT BLOCK", this.mode === "practice" ? "Met in mid-air" : "+25 Tapas", "#9fffe6");
        this.rings.push({ x, y, r: 60, life: 0.7, max: 0.7, color: "#9fffe6", width: 4 });
        this.rings.push({ x, y, r: 110, life: 0.9, max: 0.9, color: "#d8fff4", width: 2 });
        this.rings.push({ x, y, r: 8, life: 0.7, max: 0.7, color: "#9fffe6", width: 1, fx: { row: FX2.block, size: 250, sheet: "effects2" } });
        this.flares.push({ x, y, life: 0.4, max: 0.4, r: 110, color: "#9fffe6" });
        this.particles.spawn(x, y, 24, "#9fffe6", 200, 0.6, 3, 10);
        this.audio.playBlock();
        onBossPrecisionReward(this.boss, this.right, this.bossCallbacks());
      }
    }
  }

  /** The meeting of two shafts: a flash, a shock ring, and debris thrown along the line they were flying. */
  private clashBurst(x: number, y: number, kind: string, color: string, a: Projectile, b: Projectile): void {
    const big = kind === "cosmic";
    this.particles.spawn(x, y, big ? 48 : 22, color, big ? 320 : 190, 0.6, 3, 20);
    this.particles.spawn(x, y, big ? 20 : 9, "#ffffff", big ? 420 : 260, 0.25, 2, 0);
    this.rings.push({ x, y, r: big ? 90 : 30, life: 0.6, max: 0.6, color, width: big ? 7 : 3 });
    this.rings.push({ x, y, r: big ? 40 : 12, life: 0.3, max: 0.3, color: "#ffffff", width: big ? 4 : 2 });
    this.flares.push({ x, y, life: 0.32, max: 0.32, r: big ? 150 : 70, color });
    this.rings.push({ x, y, r: 8, life: big ? 0.85 : 0.55, max: big ? 0.85 : 0.55, color, width: 1, fx: { row: big ? FX2.cosmic : FX2.clash, size: big ? 400 : 230, sheet: "effects2" } });
    this.rings.push({ x, y, r: big ? 150 : 60, life: 0.8, max: 0.8, color, width: 1.5 });
    // Slivers of each shaft fly on in the direction it was travelling.
    for (const q of [a, b]) {
      const ang = Math.atan2(q.vy, q.vx);
      this.particles.burstDirected(x, y, ang, 0.9, big ? 10 : 6, ASTRAS[q.astra].glow, 240, 0.5, 2.2);
      this.particles.burstDirected(x, y, ang + Math.PI, 1.3, 4, ASTRAS[q.astra].color, 150, 0.4, 2);
    }
    // Sparks that fall back under gravity.
    for (let i = 0; i < (big ? 14 : 8); i++) {
      this.particles.spawn(x, y, 1, i % 2 ? "#ffe9a8" : color, rand(120, 300), rand(0.5, 0.9), 2, 260);
    }
    // A crack-line across the sky at the point of impact.
    const crack = [{ x, y }];
    let cx = x;
    let cy = y;
    for (let i = 0; i < 5; i++) {
      cx += rand(-26, 26);
      cy += rand(-22, 22);
      crack.push({ x: cx, y: cy });
    }
    this.bolts.push({ pts: crack, life: 0.22, max: 0.22 });
  }

  private addRays(x: number, y: number, n: number, inner: number, outer: number, color: string, life: number, width: number): void {
    this.rays.push({ x, y, n, inner, outer, color, width, life, max: life, seed: Math.random() * 6.28 });
  }

  /** Wounded warriors trail embers and smoke so a low bar reads on the body itself. */
  private updateSmolder(dt: number): void {
    if (this.phase !== "play" || this.paused) return;
    this.smolder += dt;
    if (this.smolder < 0.16) return;
    this.smolder = 0;
    const me = this.archer(this.controllable() ?? "left");
    this.beat -= 0.16;
    if (me.alive && me.hp / me.maxHp < 0.22 && this.beat <= 0 && this.mode !== "local") {
      this.beat = 1.1;
      this.audio.playHeartbeat();
    }
    for (const a of [this.left, this.right]) {
      if (!a.alive) continue;
      const frac = a.hp / a.maxHp;
      if (frac > 0.34) continue;
      const need = 1 - frac / 0.34;
      if (Math.random() > 0.35 + need * 0.5) continue;
      const pose = computePose(a, this.time);
      this.particles.spawn(pose.chest.x + rand(-8, 8), pose.chest.y + rand(-6, 10), 1, "#ff8a3a", 40, 0.7, 2, -50);
      if (need > 0.5) this.particles.spawn(pose.chest.x + rand(-10, 10), pose.chest.y - 8, 1, "rgba(70,60,60,0.8)", 22, 1.0, 3.4, -30);
    }
  }

  private purify(x: number, y: number): void {
    for (const p of this.projectiles) p.alive = false;
    this.zones = [];
    this.left.burn = 0;
    this.right.burn = 0;
    this.left.poison = 0;
    this.right.poison = 0;
    this.flash = 1;
    this.darken = 0.4;
    this.rings.push({ x, y, r: 40, life: 0.9, max: 0.9, color: "#fffaf0", width: 8 });
  }

  private onBody(p: Projectile, foe: Archer, kind: "head" | "torso" | "limb"): void {
    const def = ASTRAS[p.astra];
    const cap = p.capability ?? 1;
    const attacker = this.archer(p.owner);
    const knock = def.knockback * cap * BOWS[attacker.bowId].knockMul;
    this.damage(foe, p.damage, kind, p.x, attacker, knock, p);
    if (def.burnTime && foe.warriorId !== "ashwatthama") {
      foe.burn = Math.max(foe.burn, def.burnTime * cap);
      foe.burnDps = def.burn * cap;
    }
    if (def.poisonTime && foe.warriorId !== "ashwatthama") {
      foe.poison = Math.max(foe.poison, def.poisonTime * cap);
      foe.poisonDps = def.poison * cap;
    }
    if (p.astra === "sammohana" && !immuneToSleep(foe.warriorId)) {
      const bonus = attacker.bowId === "pushpa" ? 0.8 : 0;
      foe.stun = Math.max(foe.stun, (3 + bonus) * cap);
      this.say("SLEEP", "The bow will not rise", "#c9a6ff");
    }
    if (p.astra === "nagapasha") {
      foe.dodgeCd = Math.max(foe.dodgeCd, 5.5 * cap);
      foe.dodgeTo = null;
      this.say("NAGA-PASHA", `${foe.name}'s chariot is bound in serpents`, "#6be89b");
    }
    if (p.astra === "somastra") {
      foe.burn = 0;
      foe.shotLock = Math.max(foe.shotLock, 1.3 * cap);
      this.extinguish(p.x, p.y, 210);
      this.say("LUNAR FROST", "Fire quenched; draw chilled", "#b8e6ff");
    }
    if (p.astra === "surya") foe.blind = Math.max(foe.blind, 2.4 * cap);
    if (p.astra === "parjanya") this.addStorm(p.x, this.surfaceAt(p.x) - 70, p.owner);
    if (p.astra === "varuna" || p.astra === "parjanya" || p.astra === "somastra") {
      foe.burn = 0;
      this.extinguish(p.x, p.y, 210);
      this.audio.playSplash();
    } else if (p.astra === "agni" || p.astra === "brahma" || p.astra === "pashupata" || p.astra === "vasavi" || p.astra === "vaishnava" || p.astra === "brahmashira") this.audio.playThunder();
    else this.audio.playHit(kind === "head");
    this.boom(p);
    this.impactBurst(p, kind, def.glow);
    if (p.astra === "agni") this.addZone(p);
    if (p.astra === "brahmashira") this.addZone(p, 12, 115, 11);
  }

  /** A strike on a body: a flash, a streak of sparks along the shaft's flight, and a ring sized by the wound. */
  private impactBurst(p: Projectile, kind: "head" | "torso" | "limb", glow: string): void {
    const weight = Math.min(1.6, 0.5 + p.damage / 40) * (kind === "head" ? 1.25 : 1);
    const ang = Math.atan2(p.vy, p.vx);
    this.flares.push({ x: p.x, y: p.y, life: 0.22, max: 0.22, r: 46 * weight, color: glow });
    this.particles.burstDirected(p.x, p.y, ang, 0.55, Math.round(8 * weight), glow, 320, 0.4, 2.2);
    this.particles.burstDirected(p.x, p.y, ang + Math.PI, 1.1, Math.round(5 * weight), "#ffe9c8", 170, 0.3, 2);
    this.rings.push({ x: p.x, y: p.y, r: 10, life: 0.3, max: 0.3, color: glow, width: 2 + weight * 2, behind: true });
    this.rings.push({
      x: p.x,
      y: p.y,
      r: 8,
      life: 0.45,
      max: 0.45,
      color: glow,
      width: 1,
      fx: { row: FX2.wound, size: 80 + 70 * weight, sheet: "effects2", angle: ang, ax: 0.22 },
      behind: true,
    });
    if (kind === "head") {
      for (let i = 0; i < 8; i++) this.particles.spawn(p.x, p.y, 1, "#ffe08a", rand(140, 300), rand(0.4, 0.8), 2, 200);
      this.rings.push({ x: p.x, y: p.y, r: 16, life: 0.4, max: 0.4, color: "#ffe08a", width: 3 });
      this.addRays(p.x, p.y, 14, 6, 64, "#ffe08a", 0.3, 1.6);
    }
  }

  private onGround(p: Projectile): void {
    const def = ASTRAS[p.astra];
    const cap = p.capability ?? 1;
    const aoe = def.aoe * Math.sqrt(cap);
    const aoeDmg = def.aoeDamage * cap;
    const foe = this.archer(other(p.owner));
    if (aoe > 0 && aoeDmg > 0 && foe.alive) {
      const chest = computePose(foe, this.time).chest;
      const d = Math.hypot(chest.x - p.x, chest.y - p.y);
      if (d < aoe) {
        const fall = 1 - (d / aoe) * 0.45;
        this.damage(foe, aoeDmg * fall, "torso", p.x, this.archer(p.owner), def.knockback * 0.45 * cap, p);
        if (def.burnTime && foe.warriorId !== "ashwatthama") {
          foe.burn = Math.max(foe.burn, def.burnTime * 0.7 * cap);
          foe.burnDps = def.burn * cap;
        }
      }
    }
    if (aoe > 0 && aoeDmg > 0 && foe.alive) {
      const attacker = this.archer(p.owner);
      const h = horseShape(foe);
      const dh = Math.hypot(h.x - p.x, h.y - p.y);
      if (!foe.horsesDown && dh < aoe) this.hurtPart(foe, "horse", aoeDmg * 0.5 * (1 - Math.min(0.5, dh / aoe)), attacker, h.x, h.y - 10);
      const c = chariotCentre(foe);
      const dc = Math.hypot(c.x - p.x, c.y - p.y);
      if (!foe.wrecked && dc < aoe + 60) this.hurtPart(foe, "chariot", aoeDmg * (1 - Math.min(0.5, dc / (aoe + 60))), attacker, c.x, c.y - 10);
    }
    if (p.astra === "parjanya") this.addStorm(p.x, p.y - 80, p.owner);
    if (p.astra === "parvata") {
      this.shake = Math.max(this.shake, 0.7);
      this.rings.push({ x: p.x, y: p.y, r: 30, life: 0.45, max: 0.45, color: "#efe4d6", width: 4 });
    }
    if (p.astra === "vayu" && foe.alive) {
      const chest = computePose(foe, this.time).chest;
      if (Math.hypot(chest.x - p.x, chest.y - p.y) < 150) {
        const dir = Math.sign(foe.x - p.x) || 1;
        foe.recoil = dir * 22;
        foe.x = clamp(foe.x + dir * 16, foe.anchor - 64, foe.anchor + 64);
      }
      for (const o of this.projectiles) {
        if (o.alive && o.owner !== p.owner && o.astra !== "brahma") {
          o.vx += Math.sign(o.x - p.x) * 280;
          o.vy -= 80;
        }
      }
    }
    if (p.astra === "varuna" || p.astra === "somastra") {
      this.extinguish(p.x, p.y, 230);
      if (foe.alive && Math.hypot(foe.x - p.x, (foe.y - 40) - p.y) < 120) foe.burn = 0;
      this.audio.playSplash();
    } else if (p.astra === "agni" || p.astra === "brahma" || p.astra === "pashupata" || p.astra === "brahmashira" || p.astra === "vaishnava" || p.astra === "vasavi" || p.astra === "indra") this.audio.playThunder();
    else this.audio.playHit(false);
    if (p.astra === "agni") this.addZone(p);
    if (p.astra === "brahmashira") this.addZone(p, 12, 115, 11);
    this.boom(p);
    if (p.astra !== "basic") this.vfx.spawn(p.x, p.y, p.astra, 0.85);
    if (p.owner === "left" && !p.child && !p.phantom && !p.credited) {
      onBossPlayerMiss(this.boss);
    }
    if (p.astra === "basic" || p.child) {
      this.decals.push({
        x: p.x,
        y: p.y,
        angle: Math.atan2(p.vy, p.vx),
        life: 6,
        color: ASTRAS[p.astra].color,
        astra: p.astra,
      });
    }
  }

  private boom(p: Projectile): void {
    const def = ASTRAS[p.astra];
    if (p.astra === "agni" || p.astra === "bhargava" || p.astra === "surya") {
      this.particles.spawn(p.x, p.y, 16, "#ff4a1a", 200, 0.55, 3, 50);
      this.particles.spawn(p.x, p.y, 10, "#ffd56a", 140, 0.7, 2.2, -30);
    } else if (p.astra === "varuna" || p.astra === "parjanya") {
      this.particles.spawn(p.x, p.y, 18, "#6fd4ff", 170, 0.5, 2.6, 90);
      this.particles.spawn(p.x, p.y, 8, "#e7fbff", 80, 0.4, 2, 40);
    } else if (p.astra === "vajra") {
      this.particles.spawn(p.x, p.y, 12, "#ffffff", 240, 0.22, 2, 0);
      this.particles.spawn(p.x, p.y, 8, "#c9a6ff", 180, 0.35, 2, 0);
      for (let n = 0; n < 3; n++) {
        const pts = [{ x: p.x, y: p.y }];
        let x = p.x;
        let y = p.y;
        for (let i = 0; i < 6; i++) {
          x += rand(-18, 22);
          y += rand(-28, 8);
          pts.push({ x, y });
        }
        this.bolts.push({ pts, life: 0.28, max: 0.28 });
      }
    } else if (p.astra === "brahma" || p.astra === "pashupata") {
      const col = p.astra === "pashupata" ? "#c58cff" : "#fff3c4";
      const ringCol = p.astra === "pashupata" ? "#e3b8ff" : "#ffe7a2";
      this.particles.spawn(p.x, p.y, 40, col, 360, 0.7, 4, 10);
      this.rings.push({ x: p.x, y: p.y, r: 28, life: 0.8, max: 0.8, color: ringCol, width: 7 });
      this.rings.push({ x: p.x, y: p.y, r: 14, life: 0.58, max: 0.58, color: "#fffaf0", width: 3 });
    } else {
      this.particles.spawn(p.x, p.y, 10, def.glow, 150, 0.45, 2.4, 20);
    }
    if (def.aoe > 0) this.rings.push({ x: p.x, y: p.y, r: def.aoe * 0.3, life: 0.35, max: 0.35, color: def.color, width: 2 });
    const row = effectRow(p.astra);
    if (row >= 0) {
      const size = p.astra === "brahma" ? 300 : Math.max(96, Math.min(240, def.aoe * 1.3 + 70));
      this.rings.push({ x: p.x, y: p.y, r: 8, life: 0.6, max: 0.6, color: def.glow, width: 2, fx: { row, size } });
    }
    this.shake = Math.max(this.shake, p.astra === "brahma" ? 0.95 : p.astra === "vajra" ? 0.35 : def.aoe > 0 ? 0.28 : 0.1);
  }

  private damage(
    foe: Archer,
    amount: number,
    kind: "head" | "torso" | "limb",
    fromX: number,
    attacker: Archer,
    knock: number,
    src: Projectile,
  ): void {
    if (!foe.alive || (foe.grace > 0 && src.astra !== "vasavi")) return;
    if (src.astra === "narayana" && (foe.bowed || foe.warriorId === "bhagadatta")) return;
    const mul = kind === "head" ? (foe.warriorId === "ravana" ? 1.3 : HEAD_MULT) : kind === "limb" ? 0.6 : 1;
    let dmg = amount * mul;
    if (kind === "head" && attacker.warriorId === "ekalavya") dmg *= 1.3;
    if (kind === "torso" && foe.armor > 0) {
      if (src.astra === "parvata" || src.astra === "vajra" || src.astra === "vasavi" || src.astra === "vaishnava") {
        foe.armor = Math.max(0, foe.armor - dmg * 1.1);
      } else {
        dmg *= 0.7;
        foe.armor = Math.max(0, foe.armor - dmg * 0.6);
        this.particles.spawn(fromX, foe.y - 70, 8, "#ffe9a8", 220, 0.4, 2, 260);
        this.rings.push({ x: foe.x, y: foe.y - 70, r: 18, life: 0.3, max: 0.3, color: "#ffd76a", width: 2, behind: true });
        this.audio.playArmor();
      }
      if (foe.armor <= 0) {
        this.say("KAVACHA SHATTERS", `${foe.name} stands unarmoured`, "#ffd76a");
        this.particles.spawn(foe.x, foe.y - 70, 22, "#ffd76a", 240, 0.7, 3, 120);
        this.rings.push({ x: foe.x, y: foe.y - 70, r: 30, life: 0.6, max: 0.6, color: "#ffd76a", width: 4, behind: true });
        this.hitStop = Math.max(this.hitStop, 0.09);
      }
    }
    if (src.astra === "narayana" && foe.enraged) dmg *= 2;
    let forceSurvive = false;
    if (foe.side === "right" && this.boss && this.mode === "duel") {
      const bres = onBossHit(this.boss, src.astra, kind === "head", dmg, foe, this.bossCallbacks());
      if (bres.absorbedByBarrier) {
        if (src.astra !== "basic") this.vfx.spawn(foe.x - 45, foe.y - 55, src.astra, 0.7, false, true);
        this.audio.playArmor();
        return;
      }
      dmg = bres.damage;
      forceSurvive = bres.forceSurvive;
    }
    dmg = Math.max(1, dmg);
    foe.hp -= dmg;
    if (forceSurvive && foe.hp <= 1) foe.hp = 1;
    if (src.astra !== "basic") this.vfx.spawn(foe.x, foe.y - 55, src.astra, 0.78, false, true);
    foe.damaged = true;
    foe.hitFlash = 0.14;
    const dir = Math.sign(foe.x - fromX) || -foe.facing;
    if (foe.warriorId === "kumbhakarna") knock *= 0.35;
    foe.recoil = dir * Math.min(30, Math.abs(foe.recoil) + knock / 42);
    foe.x = clamp(foe.x + dir * Math.min(14, knock * 0.018), foe.anchor - 64, foe.anchor + 64);
    this.floaters.push({
      x: foe.x + rand(-10, 10),
      y: foe.y - 120,
      text: kind === "head" ? `${Math.round(dmg)} CRIT` : `${Math.round(dmg)}`,
      life: 0.9,
      max: 0.9,
      crit: kind === "head",
      color: kind === "head" ? "#ffe08a" : dmg >= 18 ? "#ffb48a" : "#fff8ee",
      size: Math.min(34, 14 + dmg * 0.5 + (kind === "head" ? 4 : 0)),
    });
    if (foe.side === "left" && this.mode !== "local") {
      this.hurtPulse = Math.min(1, Math.max(this.hurtPulse, dmg / 28));
      this.audio.playWound(dmg / 28);
    }
    if (attacker.side === "left") {
      this.dealt += dmg;
      this.hitsLanded += 1;
      if (kind === "head") this.heads += 1;
      if (foe.side === "right") this.tutorialHit(kind);
    }
    if (kind === "head") triggerHaptic(16);
    if (!src.credited && this.mode !== "practice") {
      src.credited = true;
      const gain = src.child || src.disc ? 4 : src.astra === "basic" ? 15 : 12;
      attacker.tapas = clamp(attacker.tapas + gain, 0, TAPAS_MAX);
    }
    if (kind === "head") this.hitStop = Math.max(this.hitStop, 0.05);
    if (foe.hp <= 0) this.kill(foe);
  }

  private addZone(p: Projectile, duration = 3.3, radius = 78, dps = 8): void {
    this.zones.push({
      x: p.x,
      y: this.surfaceAt(p.x),
      r: radius,
      life: duration,
      max: duration,
      dps,
      owner: p.owner,
    });
  }

  private extinguish(x: number, y: number, radius: number): void {
    this.zones = this.zones.filter((z) => Math.hypot(z.x - x, z.y - y) > radius);
  }

  private kill(a: Archer): void {
    if (!a.alive) return;
    if (a.warriorId === "bhishma" && !a.icchaUsed) {
      a.icchaUsed = true;
      a.hp = 1;
      a.burn = 0;
      a.poison = 0;
      a.grace = 0.9;
      a.tapas = clamp(a.tapas + 50, 0, TAPAS_MAX);
      this.say("ICCHA MRITYU", "Bhishma refuses the killing blow", "#f4efe4");
      return;
    }
    a.alive = false;
    a.hp = 0;
    a.drawing = false;
    a.ragdoll = makeRagdoll(a, this.time);
    this.shake = Math.max(this.shake, 0.55);
    this.hitStop = Math.max(this.hitStop, 0.06);
    if (this.mode !== "practice") {
      this.killCam = 0.72;
      this.killCamTarget = { x: a.x, y: a.y - 55 };
    }
    this.audio.playHit(true);
    if (this.dragging === a.side) this.dragging = null;
    if (this.mode === "practice" && a.side === "right") {
      this.respawn = 1.2;
      this.say("KAVACHA FALLS", "", "#f6e2a8");
      return;
    }
    this.say(a.side === "left" ? "PARTHA FALLS" : `${a.name.toUpperCase()} FALLS`, "", "#f6e2a8");
    if (a.side === "right") this.spectacle.trigger("commander_defeat", a.x, a.y - 55, settings().reducedMotion);
    if (this.finishTimer < 0) this.finishTimer = 1.55;
  }

  private openEnd(): void {
    this.phase = "end";
    this.keepTapas = this.left.tapas;
    this.dragging = null;
    this.finishMatch();
    if (!this.left.alive) {
      this.endTitle = "Defeat";
      this.endSub = this.mode === "duel" ? `${this.right.name} holds the field.` : "The rival holds the bow.";
      this.endPrimary = "Loose Again";
      this.endKind = "retry";
      return;
    }
    if (this.mode === "duel" && this.ladder >= LADDER.length - 1) {
      this.endTitle = "Kurukshetra";
      this.endSub = `${LADDER.length} warriors met. The celestial bow falls quiet.`;
      this.endPrimary = "Walk It Again";
      this.endKind = "restart";
      return;
    }
    if (this.mode === "duel") {
      this.endTitle = "Victory";
      this.endSub = `${this.right.name} yields the ground.`;
      if (this.fromRaidChapter !== null && this.fromRaidChapter < FORTRESS_COUNT - 1) {
        this.endPrimary = "Next Durg →";
        this.endKind = "next_durg";
      } else {
        this.endPrimary = "Next Warrior";
        this.endKind = "next";
      }
      return;
    }
    this.endTitle = "Victory";
    this.endSub = "The exchange is yours.";
    this.endPrimary = "Rematch";
    this.endKind = "retry";
  }

  private say(text: string, sub: string, color: string): void {
    this.callouts.unshift({ text, sub, life: 1.45, max: 1.45, color });
    if (this.callouts.length > 3) this.callouts.length = 3;
  }

  private surfaceAt(x: number): number {
    let y = GROUND_Y;
    for (const a of [this.left, this.right]) {
      const dx = Math.abs(x - a.anchor);
      let sy = GROUND_Y;
      if (dx < 100) sy = a.y;
      else if (dx < 186) sy = a.y + ((GROUND_Y - a.y) * (dx - 100)) / 86;
      if (sy < y) y = sy;
    }
    return y;
  }

  private updateCamera(dt: number): void {
    this.cosmicClashT = Math.max(0, this.cosmicClashT - dt);
    const supremes = this.projectiles.filter((p) => p.alive && !p.child && isSupremeAstra(p.astra));
    const follow = supremes[0] ?? this.projectiles.find((p) => p.alive && !p.child && p.astra === "garuda");
    const spanMin = Math.min(this.left.x, this.right.x);
    const spanMax = Math.max(this.left.x, this.right.x);
    let tx = (spanMin + spanMax) / 2;
    let tz = this.fitZoom();
    let targetCosmic = 0;

    if (this.killCam > 0 && this.killCamTarget) {
      // Dramatic final-blow slow-motion kill cam framing.
      tx = lerp(tx, this.killCamTarget.x, 0.62);
      tz *= settings().reducedMotion ? 1.12 : 1.38;
    } else if (this.cosmicClashT > 0 && this.cosmicClashPt) {
      // Zoomed-in cosmic interception impact framing.
      tx = this.cosmicClashPt.x;
      tz *= settings().reducedMotion ? 1.25 : 1.75;
      targetCosmic = 1;
    } else if (supremes.length >= 2) {
      // Dual-convergence cosmic interception framing!
      const [a, b] = supremes;
      tx = (a.x + b.x) / 2;
      tz *= settings().reducedMotion ? 1.22 : 1.62;
      targetCosmic = 1;
      this.cosmicAccent = ASTRAS[a.astra].color;
    } else if (supremes.length === 1) {
      // Zoomed-in cosmic flight tracking the supreme astra.
      const s = supremes[0];
      tx = lerp(tx, s.x + s.vx * 0.08, 0.72);
      tz *= settings().reducedMotion ? 1.18 : 1.48;
      targetCosmic = 0.92;
      this.cosmicAccent = ASTRAS[s.astra].color;
    } else if (follow) {
      tx = lerp(tx, follow.x, 0.28);
      tz *= 1.04;
    }

    this.cosmicLevel = lerp(this.cosmicLevel, targetCosmic, Math.min(1, dt * (targetCosmic > this.cosmicLevel ? 6 : 3.2)));
    tx = clamp(tx, spanMin - 40, spanMax + 40);
    let ty = this.restCamY(tz);
    if (this.killCam > 0 && this.killCamTarget) {
      ty = lerp(ty, this.killCamTarget.y, 0.55);
    } else if (this.cosmicClashT > 0 && this.cosmicClashPt) {
      ty = this.cosmicClashPt.y;
    } else if (supremes.length >= 2) {
      ty = (supremes[0].y + supremes[1].y) / 2;
    } else if (supremes.length === 1) {
      ty = lerp(ty, supremes[0].y, 0.55);
    } else if (follow && follow.y < Math.min(this.left.y, this.right.y) - 40) {
      ty = Math.min(ty, follow.y + 0.22 * (this.h / tz));
    }
    ty = Math.max(ty, GROUND_Y - 0.52 * (this.h / tz));
    const k = 1 - Math.exp(-dt * (supremes.length > 0 || this.cosmicClashT > 0 ? 5.2 : follow ? 3.4 : 6));
    this.camX = lerp(this.camX, tx, k);
    this.camY = lerp(this.camY, ty, k);
    this.zoom = lerp(this.zoom, tz, k);
    const pushed = applySpectacleCamera(this.camX, this.camY, this.zoom, this.spectacleSample);
    this.camX = pushed.camX;
    this.camY = pushed.camY;
    this.zoom = pushed.zoom;
    this.shake = Math.max(0, this.shake - dt * 0.85);
  }

  private restCamY(zoom: number): number {
    return GROUND_Y - 0.36 * (this.h / Math.max(0.4, zoom));
  }

  private fitZoom(): number {
    const span = Math.abs(this.right.x - this.left.x) + 520;
    return clamp(Math.min(this.w / span, this.h / 900), 0.52, 1.4);
  }

  private screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return {
      x: (sx - this.w / 2) / this.zoom + this.camX,
      y: (sy - this.h / 2) / this.zoom + this.camY,
    };
  }

  private previewFrac(): number {
    if (this.mode === "practice") return 0.42;
    if (this.mode === "local") return 0.32;
    return Math.max(0.12, 0.3 - (this.right.diff - 1) * 0.045);
  }

  private draw(): void {
    const ctx = this.ctx;
    this.pathCache.clear();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const reduced = settings().reducedMotion;
    setClothWind(this.wind);
    setRigWind(this.wind);
    const mag = this.shake * (reduced ? 2 : 14);
    const sx = Math.sin(this.time * 73) * mag;
    const sy = Math.cos(this.time * 61) * mag;
    drawSky(ctx, this.w, this.h, this.camX, this.time);
    if (this.cosmicLevel > 0.01) {
      drawCosmicBackdrop(ctx, this.w, this.h, this.cosmicLevel, this.cosmicAccent, this.time);
    }
    drawBossSkyOverlay(ctx, this.boss, this.w, this.h, this.time);
    ctx.save();
    ctx.translate(this.w / 2 + sx, this.h / 2 + sy);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.camX, -this.camY);
    drawGround(ctx);
    drawMound(ctx, this.left);
    drawMound(ctx, this.right);
    for (const z of this.zones) drawZone(ctx, z, this.time);
    for (const d of this.decals) drawDecal(ctx, d);
    drawHorses(ctx, this.left, this.time);
    drawHorses(ctx, this.right, this.time);
    drawChariot(ctx, this.left, this.time);
    drawChariot(ctx, this.right, this.time);
    for (const r of this.rings) if (r.behind) drawRing(ctx, r);
    this.vfx.drawBursts(ctx, true);
    const leftPose = computePose(this.left, this.time);
    const rightPose = computePose(this.right, this.time);
    drawArcher(ctx, this.left, leftPose, this.time);
    const foeAlpha = bossAlpha(this.boss);
    if (foeAlpha < 0.99) {
      ctx.save();
      ctx.globalAlpha = foeAlpha;
      drawArcher(ctx, this.right, rightPose, this.time);
      ctx.restore();
    } else {
      drawArcher(ctx, this.right, rightPose, this.time);
    }
    drawBossWorldOverlay(ctx, this.boss, this.right, this.time);

    const aimer = this.dragging ? this.archer(this.dragging) : this.ai?.stage === "draw" ? this.right : null;
    if (aimer && aimer.drawing && aimer.aimPower > 0.04 && aimer.alive) {
      const pose = aimer.side === "left" ? leftPose : rightPose;
      const enemy = aimer.side === "left" ? this.right : this.left;
      const enemyPose = aimer.side === "left" ? rightPose : leftPose;
      const diveX = garudaDiveX(pose.bow.x, aimer.aimAngle, aimer.aimPower, aimer.facing);
      const pts = predict({
        origin: pose.bow,
        angle: aimer.aimAngle,
        power: aimer.aimPower,
        astra: aimer.selected,
        wind: this.wind,
        surface: (x) => this.surfaceAt(x),
        homing:
          aimer.selected === "naga"
            ? { x: enemyPose.chest.x, y: enemyPose.chest.y, rate: 2.15, delay: 0.3 }
            : undefined,
        garuda:
          aimer.selected === "garuda"
            ? { diveX, diveY: Math.abs(diveX - enemy.x) < 155 ? enemyPose.chest.y : this.surfaceAt(diveX) - 8, after: 0.5 }
            : undefined,
      });
      let frac = this.previewFrac() + BOWS[aimer.bowId].previewBonus;
      if (aimer.warriorId === "arjuna") frac = Math.min(0.66, frac + 0.16);
      if (aimer.blind > 0 && aimer.selected !== "shabdavedhi") frac = 0.05;
      const n = Math.max(2, Math.floor(pts.length * frac));
      drawTrajectory(ctx, pts.slice(0, n), ASTRAS[aimer.selected].glow);
      drawAimReadout(ctx, pose.head.x, pose.head.y - 72, elevationDeg(aimer.aimAngle), aimer.aimPower);
    }

    for (const storm of this.storms) {
      ctx.fillStyle = "rgba(170, 196, 255, 0.28)";
      ctx.beginPath();
      ctx.ellipse(storm.x, storm.y, 78, 26, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const p of this.projectiles) drawProjectile(ctx, p, this.time);
    const trail = trailTint(accountMeta());
    if (trail) {
      for (const p of this.projectiles) {
        if (p.owner !== "left" || p.astra !== "basic" || p.trail.length < 2) continue;
        ctx.beginPath();
        ctx.moveTo(p.trail[0].x, p.trail[0].y);
        for (const t of p.trail) ctx.lineTo(t.x, t.y);
        ctx.strokeStyle = trail;
        ctx.globalAlpha = 0.7;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    const chariot = chariotTint(accountMeta());
    if (chariot) {
      ctx.save();
      ctx.strokeStyle = chariot;
      ctx.lineWidth = 3;
      ctx.strokeRect(this.left.x - 48, this.left.y - 8, 96, 28);
      ctx.restore();
    }
    this.drawInterceptCues(ctx);
    for (const bolt of this.bolts) {
      ctx.globalAlpha = Math.max(0, bolt.life / bolt.max);
      ctx.strokeStyle = "#f4e9ff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      bolt.pts.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    this.particles.draw(ctx);
    this.vfx.drawDynamicLights(ctx, this.projectiles, this.time);
    this.vfx.drawBursts(ctx, false);
    for (const f of this.flares) {
      const t = Math.max(0, f.life / f.max);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * (1.3 - t * 0.5));
      g.addColorStop(0, `rgba(255,255,255,${0.85 * t})`);
      g.addColorStop(0.35, f.color);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalAlpha = t * 0.7;
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * (1.3 - t * 0.5), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (const r of this.rays) {
      const t = r.life / r.max;
      drawRays(ctx, r.x, r.y, r.n, r.inner + (1 - t) * r.outer * 0.35, r.outer * (0.55 + (1 - t) * 0.45), r.seed, r.color, t * 0.9, r.width * (0.4 + t));
    }
    for (const r of this.rings) if (!r.behind) drawRing(ctx, r);
    for (const f of this.floaters) drawFloater(ctx, f);

    if (this.channel) {
      const a = this.archer(this.channel.side);
      const pose = a.side === "left" ? leftPose : rightPose;
      drawMandala(ctx, pose.chest.x, pose.chest.y, 70, this.time * 1.4, 1);
    }
    ctx.restore();
    drawSceneFront(ctx, this.w, this.h, this.camX);
    if (this.timeScale < 0.97 && !this.paused) {
      const f = (1 - this.timeScale) / (1 - FOCUS_SCALE.strong);
      ctx.fillStyle = `rgba(70, 110, 190, ${Math.min(0.22, f * 0.2)})`;
      ctx.fillRect(0, 0, this.w, this.h);
      ctx.globalAlpha = Math.min(1, f * 1.6);
      ctx.fillStyle = "#cfe3ff";
      ctx.font = "700 14px Cinzel, serif";
      ctx.textAlign = "center";
      ctx.fillText("F O C U S", this.w / 2, this.h * 0.2);
      ctx.globalAlpha = 1;
    }

    if (this.vignetteGrad) {
      ctx.fillStyle = this.vignetteGrad;
      ctx.fillRect(0, 0, this.w, this.h);
    }
    if (this.phase === "play" || this.phase === "banner" || this.phase === "end") {
      const focus = worldFocusToScreen(
        this.spectacleSample.focusX,
        this.spectacleSample.focusY,
        this.camX,
        this.camY,
        this.zoom,
        this.w,
        this.h,
      );
      drawSpectacleVignette(ctx, this.w, this.h, this.spectacleSample, this.spectacleSample.active ? focus : undefined);
    }

    if (this.darken > 0) {
      ctx.fillStyle = `rgba(6, 4, 12, ${this.darken * 0.78})`;
      ctx.fillRect(0, 0, this.w, this.h);
    }
    if (this.hurtPulse > 0.01) {
      const hv = ctx.createRadialGradient(this.w / 2, this.h / 2, this.w * 0.3, this.w / 2, this.h / 2, this.w * 0.75);
      hv.addColorStop(0, "rgba(160,10,0,0)");
      hv.addColorStop(1, `rgba(170, 20, 8, ${this.hurtPulse * (reduced ? 0.25 : 0.55)})`);
      ctx.fillStyle = hv;
      ctx.fillRect(0, 0, this.w, this.h);
    }
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255, 244, 214, ${this.flash * (reduced ? 0.12 : 0.55)})`;
      ctx.fillRect(0, 0, this.w, this.h);
    }

    // Short screens (a phone held sideways) draw every menu and the HUD as if the screen were
    // 560 high, scaled down to fit, so nothing runs off the edge.
    const us = this.uiScale();
    const uw = this.w / us;
    const uh = this.h / us;
    ctx.save();
    ctx.scale(us, us);
    if (this.phase === "vyuha" && this.raid) {
      const hover = { x: this.pointer.x / us, y: this.pointer.y / us };
      this.hotspots = this.raidView.draw(ctx, this.raid, uw, uh, hover, this.time, this.raidProgress, unlockedFortress(this.raidProgress.stars), accountMeta());
      if (this.raidView.paused && this.raid.stage === "battle") {
        this.hotspots = drawPause(ctx, uw, uh);
      }
      this.drawStage3Chrome(ctx, uw, uh);
      ctx.restore();
      return;
    }
    if (this.savePanel) {
      this.hotspots = drawSavePanel(ctx, uw, uh, this.saveToast, this.savePreview);
    } else if (this.ashramTreasury) {
      this.hotspots = [];
      drawTreasuryShop(ctx, this.hotspots, uw, uh, accountMeta(), this.raidProgress.gold, this.raidProgress.grain, "ashram", this.treasuryNote);
    } else if (this.phase === "menu") this.hotspots = drawMenu(ctx, uw, uh, this.time, this.currentObjective());
    else if (this.phase === "help") this.hotspots = drawHelp(ctx, uw, uh);
    else if (this.phase === "feats") this.hotspots = drawAchievements(ctx, uw, uh, profile(), accountMeta(), this.featsFilter);
    else if (this.phase === "chronicle") this.hotspots = drawChronicle(ctx, uw, uh, this.chroniclePage);
    else if (this.phase === "ashram") {
      this.hotspots = drawAshram(ctx, uw, uh, this.ashramTab, this.ashramPage);
      this.drawSealNote(ctx, uw, uh);
    }
    else if (this.phase === "loadout") {
      const label =
        this.pendingMode === "duel"
          ? `Duel ${this.resumeLadder() + 1} of ${LADDER.length}`
          : this.pendingMode === "local"
            ? "Pass & Play"
            : "Practice";
      this.hotspots = drawLoadout(ctx, uw, uh, this.loadoutSlot, label, this.pendingMode);
      this.drawSealNote(ctx, uw, uh);
    } else if (this.phase === "banner") {
      this.hotspots = [];
      if (this.banter.length) this.drawBanter(ctx, uw, uh);
      else {
        drawBanner(ctx, uw, uh, this.bannerTitle, this.bannerSub, this.bannerArc, this.bannerStory);
        if (this.siegeLines.length) drawSiegeBanner(ctx, uw, uh * 0.72, this.siegeLines);
      }
    } else if (this.mantraCutIn && this.phase === "play" && !this.paused) {
      const a = this.archer(this.mantraCutIn.side);
      this.hotspots = drawMantraCutIn(ctx, uw, uh, {
        warriorId: a.warriorId,
        warriorName: a.name,
        facing: a.facing,
        astra: this.mantraCutIn.astra,
        progress: clamp(this.mantraCutIn.time / this.mantraCutIn.dur, 0, 1),
        time: this.time,
      });
    } else {
      const active = this.phase === "play" ? this.next : null;
      const intercept = active ? this.projectiles.some((p) => p.alive && p.owner !== active) : false;
      const ladderLabel = this.mode === "duel" ? `Duel ${this.ladder + 1} / ${LADDER.length}` : this.mode === "local" ? "Pass & Play" : "Practice";
      const hudSide: Side = this.mode === "local" && this.next === "right" ? "right" : "left";
      const hudActor = this.archer(hudSide);
      const counters = new Set<AstraId>();
      for (const p of this.incoming(hudSide)) {
        for (const c of countersFor(p.astra)) counters.add(c);
      }
      const hudBlessed = hudActor.warriorId !== "none" ? blessedAstras(hudActor.warriorId) : hotbarAstras();
      this.hotspots = drawPlayHud({
        ctx,
        w: uw,
        h: uh,
        left: this.left,
        right: this.right,
        wind: this.wind,
        mode: this.mode,
        ladderLabel,
        callouts: this.callouts,
        time: this.time,
        active,
        intercept,
        hotbar: hotbarAstras(),
        costs: hotbarAstras().map((id) => tapasCost(hudActor.warriorId, id, hudActor.bowId)),
        dodge:
          this.phase === "play" && !this.paused && this.mode !== "local" && this.left.alive && !this.left.horsesDown
            ? { cd: this.left.dodgeCd, max: DODGE_COOLDOWN, ready: this.left.dodgeCd <= 0 && this.left.stun <= 0 }
            : null,
        counters: counters.size > 0 ? counters : undefined,
        spent: this.spentSetFor(hudActor),
        canBow: this.phase === "play" && !this.paused && hudActor.alive && hudActor.narayana > 0 && !hudActor.bowed,
        blessed: hudBlessed,
        blessedCosts: hudBlessed.map((id) => tapasCost(hudActor.warriorId, id, hudActor.bowId)),
        drawerOpen: this.astraDrawerOpen,
        quickCounter: this.phase === "play" && !this.paused ? this.offQuiverCounterFor(hudSide) : null,
      });
      if (this.phase === "play" && !this.paused && this.mode === "duel") {
        drawBossHudStrip(ctx, this.boss, uw);
      }
      if (this.tutorial && this.phase === "play" && !this.paused) {
        this.hotspots = [...this.hotspots, ...drawTutorial(ctx, uw, uh, this.tutorial.step)];
      }
      if (this.paused) {
        const pauseSpots = drawPause(ctx, uw, uh);
        this.hotspots = pauseSpots;
      }
      if (this.phase === "end") this.hotspots = drawEnd(ctx, uw, uh, this.endTitle, this.endSub, this.endPrimary, this.summary, this.lastBreakdown);
    }
    this.drawStage3Chrome(ctx, uw, uh);
    ctx.restore();
  }

  private openLoadout(mode: Mode): void {
    this.pendingMode = mode;
    this.phase = "loadout";
    this.loadoutSlot = 0;
  }

  /**
   * Focus: against the AI, time slows while one of its shafts is flying toward you, so a
   * keyboard or touch player has room to pick an astra, draw and intercept. It only changes
   * how fast the simulation runs; aim and the physics themselves are untouched.
   */
  private updateFocus(dt: number): void {
    const level = settings().focus;
    let target = 1;
    if (this.astraDrawerOpen) {
      target = FOCUS_SCALE.strong;
    } else if (level !== "off" && (this.mode === "duel" || this.mode === "practice") && this.left.alive && !this.settled) {
      const reach = 30 + ftueAssists(ftueOf(accountMeta())).focusWindowBonus * 180;
      const threat = this.projectiles.some((p) => p.alive && p.owner === "right" && p.vx < 0 && p.x > this.left.x - reach);
      if (threat) target = FOCUS_SCALE[level];
    }
    const k = target < this.timeScale ? 14 : 4;
    this.timeScale += (target - this.timeScale) * Math.min(1, dt * k);
    if (Math.abs(this.timeScale - target) < 0.004) this.timeScale = target;
  }

  /**
   * Cues on enemy shafts you can answer: the predicted flight fades toward its end, is red where it will
   * wound you and amber where it falls short, and the reticle's arc drains as the strike nears.
   */
  private drawInterceptCues(ctx: CanvasRenderingContext2D): void {
    const who = this.phase === "play" && !this.paused ? this.controllable() : null;
    if (!who || this.quick) return;
    const hover = this.pickIncoming(who);
    const mine = computePose(this.archer(who), this.time).hits;
    let any = false;
    for (const p of this.incoming(who)) {
      any = true;
      const on = hover?.p === p;
      const path = this.pathOf(p);
      let hitAt = -1;
      for (let i = 0; i < path.length && hitAt < 0; i += 2) {
        for (const h of mine) {
          if (Math.hypot(path[i].x - h.x, path[i].y - h.y) < h.r + 6) {
            hitAt = i;
            break;
          }
        }
      }
      const danger = hitAt >= 0;
      const end = path.length ? path[Math.min(path.length - 1, danger ? hitAt : path.length - 1)] : { x: p.x, y: p.y };
      const eta = (danger ? hitAt : path.length) * PATH_DT;
      const rgb = danger ? "255, 112, 90" : "255, 210, 130";
      const glow = ASTRAS[p.astra].glow;
      const last = danger ? hitAt : path.length - 1;
      ctx.save();
      ctx.lineCap = "round";
      ctx.setLineDash([7, 9]);
      ctx.lineDashOffset = -this.time * 40;
      let prev = { x: p.x, y: p.y };
      const stepN = Math.max(1, Math.floor(last / 22));
      for (let i = 0, k = 0; i <= last; i += stepN, k++) {
        const pt = path[i];
        const f = 1 - i / Math.max(1, last);
        ctx.strokeStyle = `rgba(${on ? "255, 243, 196" : rgb}, ${(on ? 0.85 : 0.5) * (0.25 + f * 0.75)})`;
        ctx.lineWidth = (on ? 2.4 : 1.5) * (0.6 + f * 0.6);
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
        prev = pt;
      }
      ctx.restore();
      if (path.length) {
        // Landing mark: a pulsing wedge where it will strike.
        const pulse = 1 + Math.sin(this.time * 10) * 0.12;
        ctx.save();
        ctx.translate(end.x, end.y);
        ctx.strokeStyle = `rgba(${rgb}, ${danger ? 0.95 : 0.6})`;
        ctx.lineWidth = danger ? 2.4 : 1.6;
        const m = (danger ? 9 : 6) * pulse;
        ctx.beginPath();
        ctx.moveTo(-m, -m);
        ctx.lineTo(m, m);
        ctx.moveTo(m, -m);
        ctx.lineTo(-m, m);
        ctx.stroke();
        if (danger) {
          ctx.beginPath();
          ctx.arc(0, 0, 15 * pulse, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (on && hover?.near) {
        ctx.save();
        ctx.strokeStyle = "#fff3c4";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(hover.near.x, hover.near.y, 12, 0, Math.PI * 2);
        ctx.moveTo(hover.near.x - 18, hover.near.y);
        ctx.lineTo(hover.near.x + 18, hover.near.y);
        ctx.moveTo(hover.near.x, hover.near.y - 18);
        ctx.lineTo(hover.near.x, hover.near.y + 18);
        ctx.stroke();
        ctx.restore();
      }
      const r = (on ? 30 : 24) + Math.sin(this.time * 9) * 2;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.strokeStyle = on ? "#fff3c4" : "rgba(207, 227, 255, 0.5)";
      ctx.lineWidth = on ? 2.4 : 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      // Time-to-strike arc: full at 1.5s out, empty on arrival.
      const left = Math.max(0, Math.min(1, eta / 1.5));
      ctx.strokeStyle = `rgba(${rgb}, 0.95)`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r + 6, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
      ctx.stroke();
      ctx.save();
      ctx.rotate(this.time * 1.6);
      ctx.strokeStyle = on ? "#fff3c4" : "rgba(207, 227, 255, 0.55)";
      ctx.lineWidth = on ? 2.4 : 1.4;
      for (let i = 0; i < 4; i++) {
        ctx.rotate(Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(r + 10, 0);
        ctx.lineTo(r + 16, 0);
        ctx.stroke();
      }
      ctx.restore();
      if (on) {
        ctx.fillStyle = glow;
        ctx.font = "700 11px Cinzel, serif";
        ctx.textAlign = "center";
        ctx.fillText(ASTRAS[p.astra].name.toUpperCase(), 0, -r - 14);
      }
      ctx.restore();
    }
    if (any && !this.interceptHinted && this.mode !== "local") {
      this.interceptHinted = true;
      this.say("TAP THE ARROW", "Pick an astra, then tap the shaft or its path (E on keys)", "#cfe3ff");
    }
  }

  private beginPending(): void {
    if (!warriorUnlocked(profile().selectedWarrior)) return;
    const tapas = this.pendingMode === "practice" ? 100 : this.pendingMode === "local" ? 40 : 30;
    this.start(this.pendingMode, this.pendingMode === "duel" ? this.resumeLadder() : 0, tapas);
  }

  /** Advances the guided practice when the player looses an arrow. */
  private tutorialShot(): void {
    const t = this.tutorial;
    if (!t) return;
    if (t.step === 0) t.step = 1;
    else if (t.step === 2 && ++t.shots >= 5) t.step = 3;
  }

  /** Advances the guided practice when the player hits the target. */
  private tutorialHit(kind: "head" | "torso" | "limb"): void {
    const t = this.tutorial;
    if (!t) return;
    if (t.step === 1) {
      t.step = kind === "head" ? 3 : 2;
      t.shots = 0;
    } else if (t.step === 2 && kind === "head") t.step = 3;
  }

  private endTutorial(completed: boolean): void {
    if (completed) {
      completeTutorial();
      trackLifecycle("tutorial_completed", { platform: "web" });
      this.say("FEAT EARNED", `${FEAT_BY_ID.learner.name}  ·  +${FEAT_BY_ID.learner.xp} Tapasya`, "#e6c15a");
    }
    this.tutorial = null;
    flushProfile();
    this.phase = "menu";
  }

  /** The campaign duel to resume at: the first uncleared opponent, or the start once all are cleared. */
  private resumeLadder(): number {
    const cleared = profile().ladderCleared;
    return cleared >= LADDER.length ? 0 : cleared;
  }

  private buy(id: string, kind: "warrior" | "astra"): void {
    const rule = kind === "warrior" ? warriorRule(id as WarriorId) : astraRule(id as AstraId);
    if (spendUnlock(rule)) {
      this.say("TAPASYA", `${rule.name} is yours`, "#e6c15a");
      if (kind === "warrior") trackLifecycle("warrior_unlocked", { warrior: id });
    }
  }

  private bowToNarayana(): void {
    const side: Side = this.mode === "local" ? (this.controllable() ?? this.next) : "left";
    const a = this.archer(side);
    if (a.narayana <= 0 || !a.alive) return;
    a.bowed = true;
    a.enraged = false;
    a.drawing = false;
    if (this.dragging === a.side) this.dragging = null;
    this.say("PRANAM", "Narayanastra passes over the bowed", "#d7c4ff");
  }

  private toastSave(text: string): void {
    this.saveToast = text;
    this.saveToastT = 2.4;
  }

  private onSaveHotspot(id: string): void {
    if (id === "save-back") {
      this.savePanel = false;
      this.savePreview = null;
      this.pendingSaveCode = "";
    } else if (id === "save-export") {
      const code = exportSaveCode();
      void copyText(code).then((ok) => this.toastSave(ok ? "Save Code copied" : "Could not copy Save Code"));
    } else if (id === "save-import") {
      void readClipboard().then((raw) => {
        if (!raw) {
          this.savePreview = { ok: false, error: "No Save Code found." };
          return;
        }
        this.pendingSaveCode = raw.trim();
        this.savePreview = previewSaveCode(this.pendingSaveCode);
      });
    } else if (id === "save-import-cancel") {
      this.savePreview = null;
      this.pendingSaveCode = "";
    } else if (id === "save-import-confirm") {
      if (!this.pendingSaveCode || !applySaveCode(this.pendingSaveCode)) {
        this.savePreview = { ok: false, error: "Import failed." };
        return;
      }
      reloadAccountMeta();
      this.toastSave("Save restored");
      location.reload();
    } else if (id === "save-replay-ftue") {
      persistAccountMeta({ ...accountMeta(), ftue: resetFtue() });
      this.ftueAnnounced = false;
      this.toastSave("Guided tutorial restored");
      trackLifecycle("tutorial_started", { platform: "web", sequence: "ftue", replay: true });
    } else if (id === "save-sync") {
      this.toastSave("Syncing…");
      void performCloudSync().then((state) => {
        if (state.lastOutcome === "pulled") {
          reloadAccountMeta();
          this.raidProgress = loadRaidProgress();
          this.toastSave("Cloud save pulled");
        } else if (state.status === "synced") this.toastSave("Cloud save synced");
        else if (state.status === "error") this.toastSave("Cloud sync failed");
        else this.toastSave("Cloud offline — local save kept");
      });
    }
  }

  private currentObjective() {
    this.raidProgress = loadRaidProgress();
    return campaignObjectiveFor(
      accountMeta(),
      profile().ladderCleared,
      this.raidProgress.stars,
      claimed(dailyMilestone(utcDaySeed())),
    );
  }

  private applyHubCta(): void {
    const objective = this.currentObjective();
    const cta = hubCtaFor(objective);
    if (cta.kind === "treasury") {
      this.phase = "ashram";
      this.ashramPage = 0;
      this.ashramTreasury = true;
      this.treasuryNote = "";
      return;
    }
    if (cta.kind === "daily") {
      this.raidProgress = loadRaidProgress();
      const open = unlockedFortress(this.raidProgress.stars);
      const day = utcDaySeed();
      const chapter = dailyChapter(open, day);
      const twist = dailyModifier(day);
      this.openRaid(chapter, dailySeed(chapter, day), twist.id);
      this.phase = "vyuha";
      this.audio.playShankha();
      return;
    }
    if (cta.kind === "duel") {
      if (objective.ftueStepId === "first_breach_duel" && (this.raidProgress.stars[cta.chapter] ?? 0) > 0) {
        this.start("duel", cta.chapter, 30);
        this.fromRaidChapter = cta.chapter;
      } else {
        this.start("duel", Math.min(cta.chapter, Math.max(0, profile().ladderCleared)), 30);
      }
      return;
    }
    this.raidProgress = loadRaidProgress();
    const chapter = Math.min(cta.chapter, unlockedFortress(this.raidProgress.stars), FORTRESS_COUNT - 1);
    this.openRaid(chapter);
    this.phase = "vyuha";
    this.audio.playShankha();
  }

  private noteFtue(id: FtueStepId): void {
    const meta = accountMeta();
    const ftue = ftueOf(meta);
    if (nextFtueStep(ftue)?.id !== id) return;
    const next = completeFtueStep(ftue, id);
    persistAccountMeta({ ...meta, ftue: next });
    trackLifecycle("tutorial_completed", { platform: "web", step: id });
    if (isFtueComplete(next)) trackLifecycle("tutorial_completed", { platform: "web", sequence: "ftue" });
  }

  private skipGuidedTutorial(): void {
    const meta = accountMeta();
    persistAccountMeta({ ...meta, ftue: skipFtue(ftueOf(meta)) });
    trackLifecycle("tutorial_completed", { platform: "web", sequence: "ftue", skipped: true });
  }

  private dismissActiveHint(): void {
    if (!this.activeHint) return;
    const meta = accountMeta();
    persistAccountMeta({ ...meta, ftue: dismissHint(ftueOf(meta), this.activeHint) });
    this.activeHint = null;
  }

  private dismissUnlockNotice(): void {
    if (this.unlockChapter != null) {
      persistAccountMeta({
        ...accountMeta(),
        claimedMilestones: accountMeta().claimedMilestones.includes(`unlock:${this.unlockChapter}`)
          ? accountMeta().claimedMilestones
          : [...accountMeta().claimedMilestones, `unlock:${this.unlockChapter}`],
      });
    }
    this.unlockNotice = [];
    this.unlockChapter = null;
  }

  private refreshStage3Hints(): void {
    if (this.activeHint) return;
    const ftue = ftueOf(accountMeta());
    if (this.phase === "vyuha" && this.raid && !this.raidView.map && !this.raidView.treasury) {
      this.activeHint = visibleHint(ftue, detectRaidHint(this.raid));
      return;
    }
    if (this.phase === "play" && !this.paused && this.mode !== "local") {
      const incoming = this.projectiles.some((p) => p.alive && p.owner === "right" && p.astra !== "basic");
      this.activeHint = visibleHint(ftue, detectDuelHint(incoming));
      return;
    }
    this.activeHint = null;
  }

  private drawStage3Chrome(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (this.savePanel || this.phase === "feats" || this.phase === "help" || this.phase === "chronicle") return;
    this.maybeAnnounceFtue();
    const ftue = ftueOf(accountMeta());
    const extra: { id: string; x: number; y: number; w: number; h: number }[] = [];
    let y = this.phase === "vyuha" ? 118 : 10;
    const onMap = this.phase === "vyuha" && this.raidView.map;
    if (nextFtueStep(ftue) && !onMap) {
      drawFtuePill(ctx, extra, ftue, w, y);
      y += 54;
    }
    if (this.unlockNotice.length) {
      drawUnlockNotice(ctx, extra, this.unlockNotice, w, y);
      y += 56 + this.unlockNotice.length * 16;
    }
    if (this.activeHint) drawHintBanner(ctx, extra, this.activeHint, w, Math.min(y, h - 80));
    if (extra.length) this.hotspots = [...this.hotspots, ...extra];
  }

  private maybeAnnounceFtue(): void {
    if (this.ftueAnnounced) return;
    if (!nextFtueStep(ftueOf(accountMeta()))) return;
    this.ftueAnnounced = true;
    trackLifecycle("tutorial_started", { platform: "web", sequence: "ftue" });
  }

  private onTreasuryHotspot(id: string, prefix: "raid" | "ashram"): void {
    if (id === `${prefix}-treasury-close`) {
      if (prefix === "raid") this.raidView.treasury = false;
      else this.ashramTreasury = false;
      return;
    }
    if (id === `${prefix}-treasury-panel`) return;
    if (id.startsWith(`${prefix}-cosmetic-buy-`)) {
      const cosmeticId = id.slice(`${prefix}-cosmetic-buy-`.length);
      const bought = buyTreasuryCosmetic(accountMeta(), this.raidProgress, cosmeticId);
      if (!bought.ok) {
        const note = bought.reason === "renown" ? "Raise your Renown rank to unlock this" : bought.reason === "funds" ? "Not enough Treasury" : "Already owned";
        if (prefix === "raid") this.raidView.treasuryNote = note;
        else this.treasuryNote = note;
        return;
      }
      persistAccountMeta(bought.meta);
      this.raidProgress.gold = bought.gold;
      this.raidProgress.grain = bought.grain;
      saveRaidProgress(this.raidProgress);
      if (prefix === "raid") this.raidView.treasuryNote = "Cosmetic purchased";
      else this.treasuryNote = "Cosmetic purchased";
      return;
    }
    if (id.startsWith(`${prefix}-cosmetic-equip-`)) {
      const cosmeticId = id.slice(`${prefix}-cosmetic-equip-`.length);
      persistAccountMeta(equipTreasuryCosmetic(accountMeta(), cosmeticId));
      if (prefix === "raid") this.raidView.treasuryNote = "Cosmetic equipped";
      else this.treasuryNote = "Cosmetic equipped";
    }
  }

  private drawSealNote(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (this.sealNoteT <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, this.sealNoteT);
    ctx.textAlign = "center";
    ctx.font = "600 18px Cinzel, Palatino Linotype, serif";
    ctx.fillStyle = "#fff1c4";
    ctx.fillText(this.sealNote, w / 2, h - 112);
    ctx.restore();
  }

  private finishMatch(): void {
    if (this.settled) return;
    this.settled = true;
    // Only a campaign duel against the AI counts as a win; Pass & Play and Practice
    // earn reduced XP so a player cannot farm unlocks against themselves.
    const won = this.mode === "duel" && this.left.alive && !this.right.alive;
    const scale = this.mode === "duel" ? 1 : 0.35;
    const difficulty = profile().difficulty;
    const bonus = this.mode === "duel" ? DIFFICULTIES[difficulty].xp : 1;
    const raw = (this.activeT * 2 + this.dealt * 0.35 + this.heads * 28 + this.clashes * 45) * (won ? 2 : 1) * scale * bonus;
    // Repeat commander duels pay a quarter of the XP so a beaten durg cannot be farmed.
    const raidChap = this.fromRaidChapter;
    const campaignFirst = this.mode === "duel" && raidChap === null && this.ladder >= profile().ladderCleared;
    const commanderFirst = raidChap !== null && this.raidProgress.duelsWon[raidChap] !== true;
    const farmed = (raidChap !== null && !commanderFirst) || (this.mode === "duel" && raidChap === null && !campaignFirst);
    const xpGain = this.mode === "duel" && farmed ? raw * farmXpScale(false) : raw;
    if (won && raidChap !== null) {
      bankCommanderDuel(this.raidProgress, raidChap);
      saveRaidProgress(this.raidProgress);
      const grant = awardCommanderRenown(accountMeta(), raidChap, commanderFirst);
      persistAccountMeta(grant.meta);
      trackLifecycle("commander_duel_completed", { chapter: raidChap, firstTime: commanderFirst, renown: grant.gained });
      if (commanderFirst) trackLifecycle("chapter_completed", { chapter: raidChap, pillar: "raid" });
    } else if (won && this.mode === "duel" && raidChap === null) {
      const grant = awardCampaignDuelRenown(accountMeta(), this.ladder, campaignFirst);
      persistAccountMeta(grant.meta);
      trackLifecycle("duel_completed", { ladder: this.ladder, firstTime: campaignFirst, renown: grant.gained });
      if (campaignFirst) trackLifecycle("chapter_completed", { chapter: this.ladder, pillar: "duel" });
    } else if (!won && this.mode === "duel") {
      trackLifecycle("duel_failed", { ladder: this.ladder, commander: raidChap !== null });
    }
    const xp = recordMatch({
      won,
      xp: xpGain,
      clashes: this.clashes,
      stats: {
        mode: this.mode,
        won,
        ladder: this.ladder,
        difficulty,
        damageTaken: this.taken,
        astraShots: this.astraShots,
        heads: this.heads,
        damage: this.dealt,
        seconds: this.activeT,
      },
    });
    if (won && this.fromRaidChapter === null) recordLadderClear(this.ladder);
    const unlocks = takeBoons();
    const data = profile();
    this.summary = {
      xp,
      won,
      playSeconds: this.activeT,
      tapasya: data.tapasyaXP,
      battlesWon: data.battlesWon,
      playtime: data.totalPlaytimeSeconds,
      unlocks,
    };
    const recorded = recordDuelChronicle({
      chapter: raidChap ?? this.ladder,
      opponentName: this.right.name,
      warriorId: this.left.warriorId,
      won: this.left.alive && !this.right.alive,
      seconds: this.activeT,
      shotsFired: this.shotsFired,
      hitsLanded: this.hitsLanded,
      headshots: this.heads,
      astraShots: this.astraShots,
      clashesWon: this.clashes,
      damageDealt: this.dealt,
      damageTaken: this.taken,
      siegeApplied: raidChap !== null,
    });
    this.lastBreakdown = recorded.breakdown;
    flushProfile();
  }

  /** Deterministic raid capture: open, deploy, step and report. Used only from ?capture=1. */
  captureOpenRaid(chapter: number, seed: number, heroId?: WarriorId): void {
    this.booting = false;
    this.phase = "vyuha";
    this.raidSeed = seed;
    this.raidModifier = null;
    this.raid = new RaidBattle(chapter, this.raidProgress.levels, heroId ?? "arjuna", seed, null);
    this.raidView.reset();
    this.raidView.map = false;
    this.raidView.use3d = false;
    this.raidView.heroes = [...profile().unlockedWarriors];
    this.raidView.startGuide(false);
    this.raidView.tip = null;
    this.raidSaved = true;
    this.raidHold = 0;
    this.raidAcc = 0;
    this.time = 0;
  }

  captureSetArmy(id: TroopId, n: number): void {
    if (this.raid) this.raid.army[id] = Math.max(0, n | 0);
  }

  captureDeploy(id: TroopId, x: number, y: number): boolean {
    return this.raid ? this.raid.deploy(id, x, y) : false;
  }

  captureDeployHero(x: number, y: number): boolean {
    return this.raid ? this.raid.deployHero(x, y) : false;
  }

  captureHeroAbility(): boolean {
    return this.raid ? this.raid.triggerHeroAbility() : false;
  }

  captureFindSpot(near: "wall" | "defense" | "resource" | "commander" | "edge" = "edge"): { x: number; y: number } | null {
    return this.captureFindSpots(near, 1)[0] ?? null;
  }

  captureFindSpots(near: "wall" | "defense" | "resource" | "commander" | "edge" = "edge", count = 1): { x: number; y: number }[] {
    const b = this.raid;
    if (!b) return [];
    let tx = 2.5;
    let ty = 2.5;
    if (near === "commander") {
      tx = b.commander.x;
      ty = b.commander.y;
    } else if (near !== "edge") {
      const role = near === "wall" ? "wall" : near;
      const hits = b.buildings.filter((bd) => !bd.destroyed && bd.def.role === role);
      hits.sort((a, c) => (c.x + c.y) - (a.x + a.y));
      const hit = hits[0];
      if (hit) {
        tx = hit.x + hit.size / 2;
        ty = hit.y + hit.size / 2;
      }
    }
    const tiles: { x: number; y: number; d: number }[] = [];
    for (let j = 0; j < 24; j++) {
      for (let i = 0; i < 24; i++) {
        const x = i + 0.5;
        const y = j + 0.5;
        if (!b.canDeploy(x, y)) continue;
        const d = near === "edge" ? -(x + y) : Math.hypot(x - tx, y - ty);
        tiles.push({ x, y, d });
      }
    }
    tiles.sort((a, c) => a.d - c.d);
    const picked: { x: number; y: number }[] = [];
    const gap = near === "edge" ? 0.85 : 0.7;
    for (const t of tiles) {
      if (picked.some((p) => Math.hypot(p.x - t.x, p.y - t.y) < gap)) continue;
      picked.push({ x: t.x, y: t.y });
      if (picked.length >= Math.max(1, count | 0)) break;
    }
    return picked;
  }

  captureArmy(): Record<string, number> {
    return this.raid ? { ...this.raid.army } : {};
  }

  captureProject(x: number, y: number): { sx: number; sy: number } {
    return this.raidView.screenOf(this.w, this.h, x, y);
  }

  /** Zoom and pan so a field point sits near the middle of the capture frame. */
  captureLookAt(x: number, y: number, zoom = 2): void {
    this.raidView.zoom = Math.max(1, zoom);
    this.raidView.panX = 0;
    this.raidView.panY = 0;
    this.raidView.captureOverview();
    for (let i = 0; i < 8; i++) {
      const p = this.raidView.screenOf(this.w, this.h, x, y);
      this.raidView.panX += this.w / 2 - p.sx;
      this.raidView.panY += this.h / 2 - p.sy;
    }
  }

  captureSet3d(on: boolean): void {
    this.raidView.use3d = on;
    if (on) {
      this.raidView.request3d();
      this.raidView.captureOverview();
    }
  }

  captureViewReady(): boolean {
    if (!this.raidView.use3d) return true;
    this.raidView.request3d();
    return this.raidView.view3dReady();
  }

  captureSetMotion(on: boolean): void {
    (globalThis as { __ASTRA_RAID_MOTION__?: boolean }).__ASTRA_RAID_MOTION__ = on;
  }

  captureSetSpeed(speed: 1 | 2): void {
    this.raidView.speed = speed;
  }

  capturePause(on: boolean): void {
    this.raidView.paused = on;
  }

  captureSpectacle(): void {
    this.raidView.beginCaptureSpectacle();
  }

  captureStep(frames: number): { frameMs: number; drawCalls: number; unitDrawCalls: number } {
    const r = this.raid;
    if (!r) return { frameMs: 0, drawCalls: 0, unitDrawCalls: 0 };
    this.booting = false;
    const n = Math.max(0, frames | 0);
    const t0 = performance.now();
    const FIXED = 1 / 60;
    for (let i = 0; i < n; i++) {
      this.time += FIXED;
      if (!(this.raidView.paused && r.stage === "battle")) {
        this.raidView.stepSpectacle(FIXED);
        const spectacle = this.raidView.spectacleSample.timeScale;
        const speed = r.stage === "battle" ? this.raidView.speed : 1;
        this.raidAcc += FIXED * speed * spectacle;
        while (this.raidAcc >= FIXED) {
          r.step(FIXED);
          this.raidAcc -= FIXED;
        }
        this.raidView.update(FIXED * speed * spectacle, r, this.w, this.h, () => undefined);
      }
      this.raidView.captureOverview();
      this.draw();
    }
    const frameMs = n > 0 ? (performance.now() - t0) / n : 0;
    return { frameMs, drawCalls: this.raidView.threeDrawCalls(), unitDrawCalls: this.raidView.unitDrawCalls() };
  }

  captureInfo(): Record<string, unknown> {
    const r = this.raid;
    if (!r) return { open: false };
    return {
      open: true,
      chapter: r.chapter,
      seed: r.seed,
      stage: r.stage,
      troops: r.troops.map((t) => ({ id: t.id, kind: t.def.id, hero: !!t.heroId, x: t.x, y: t.y, hp: t.hp, attacking: t.attacking })),
      commander: { x: r.commander.x, y: r.commander.y, hp: r.commander.hp, dead: r.commander.dead, style: r.commander.def.style },
      buildings: r.buildings.filter((bd) => !bd.destroyed).map((bd) => ({ kind: bd.kind, role: bd.def.role, x: bd.x, y: bd.y, size: bd.size })),
      corpses: this.raidView.motion.corpses().length,
      use3d: this.raidView.use3d,
      quality: this.raidView.quality3d(),
      units3d: this.raidView.debugUnits(),
      paused: this.raidView.paused,
      speed: this.raidView.speed,
      army: { ...r.army },
      stageOver: r.stage === "over",
    };
  }

  private addStorm(x: number, y: number, owner: Side): void {
    this.storms.push({ x, y, life: 4, owner, acc: 0 });
    this.extinguish(x, y + 80, 120);
  }

  private updateStorms(dt: number): void {
    for (const storm of this.storms) {
      storm.life -= dt;
      storm.acc += dt;
      if (Math.random() < dt * 8) this.particles.spawn(storm.x + rand(-40, 40), storm.y, 1, "#d5e2ff", 20, 0.4, 2, 180);
      if (storm.acc >= 0.45) {
        storm.acc = 0;
        const foe = this.archer(other(storm.owner));
        this.audio.playThunder();
        this.particles.spawn(storm.x, storm.y + 40, 6, "#fff6d2", 60, 0.2, 2, 200);
        if (foe.alive && foe.grace <= 0 && Math.hypot(foe.x - storm.x, foe.y - 60 - storm.y) < 110) {
          foe.hp -= 6;
          if (storm.owner === "left") this.dealt += 6;
          foe.damaged = true;
          this.floaters.push({ x: foe.x, y: foe.y - 110, text: "6", life: 0.6, max: 0.6, crit: false, color: "#d5e2ff" });
          if (foe.hp <= 0) this.kill(foe);
        }
      }
    }
    this.storms = this.storms.filter((s) => s.life > 0);
  }

  private updateVolley(dt: number): void {
    if (!this.volley) return;
    this.volley.acc += dt;
    while (this.volley && this.volley.acc >= 0.12 && this.volley.left > 0) {
      this.volley.acc -= 0.12;
      this.volley.left -= 1;
      const jitter = rand(-0.06, 0.06);
      this.spawn(this.volley.side, "bhargava", this.volley.angle + jitter, this.volley.power, false, 0);
    }
    if (this.volley && this.volley.left <= 0) this.volley = null;
  }

  private burstNarayana(p: Projectile): void {
    p.alive = false;
    p.split = true;
    const foe = this.archer(other(p.owner));
    foe.narayana = 5;
    foe.bowed = false;
    foe.enraged = false;
    this.say("NARAYANASTRA", "Bow with S, or be broken", "#d7c4ff");
    const left = Math.min(this.left.x, this.right.x) - 40;
    const right = Math.max(this.left.x, this.right.x) + 40;
    for (let i = 0; i < 14; i++) {
      const x = left + ((right - left) * i) / 13;
      this.projectiles.push({
        id: this.pid++,
        owner: p.owner,
        astra: "narayana",
        x,
        y: Math.min(this.left.y, this.right.y) - 230,
        vx: rand(-30, 30),
        vy: rand(160, 260),
        alive: true,
        age: 0.08,
        radius: 9,
        damage: 11,
        gravityScale: 0.35,
        windScale: 0.1,
        child: true,
        split: true,
        diving: false,
        diveX: 0,
        trail: [],
        credited: false,
        phantom: false,
        pierce: false,
        disc: true,
        spent: 0,
        capability: p.capability,
      });
    }
  }

}
