/**
 * ASTRA — Vyuha War: Fortress Raid. Scene, effects and HUD.
 *
 * RaidView turns engine events into juice (dust, debris, sparks, flying coins, lightning, screen
 * shake, star pops) and draws the depth-sorted isometric scene, the troop tray and the overlays.
 */
import type { Hotspot } from "../engine/types";
import {
  HUD_TOP,
  drawAstraField,
  drawBridgeBlessing,
  drawBridgeFlames,
  drawBuilding,
  drawCommander,
  drawCorpse,
  drawGround,
  drawKantaka,
  drawProp,
  drawSpellEmblem,
  drawTroop,
  drawTroopAt,
  drawWall,
  hpBar,
  iso,
  makeIsoCam,
  rimProps,
  screenToTile,
  trayH,
  type IsoCam,
} from "./art";
import { presetHousing, presetSummary, type ArmyPresetSlots } from "./armyPresets";
import type { AlliedTurret, Building, RaidBattle, RaidEvent, RaidProgress, Shot, Troop } from "./engine";
import {
  ARCHETYPES, BRIDGE_BURN_DUR, BUILDINGS, COMMANDER_GUARD, FORTRESS_COUNT, GRID, HOUSING, MANDIR_HEAL_RADIUS, MAX_TROOP_LEVEL, RAID_HEROES, SETU_CHANNEL_DUR, SPELLS, SPELL_ORDER, STAMBHA_RADIUS, SYNERGIES, SYNERGY_BREACH_SPRINT_DUR, TERRAIN_BRIDGE, TERRAIN_SLOPE, TROOPS, TROOP_ORDER, armyHousing, bonusObjective, heroFor, levelMul, troopUnlocked, upgradeCost, type BuildingKind, type SpellId, type SynergyId, type TroopId,
} from "./model";

import type { RaidSfx } from "../audio/raidSfx";
import { RaidGuide, type GuideView } from "./guide";
import { DAILY_MODIFIERS, dailyChapter, dailyModifier, durgInfo, mapLayout, utcDaySeed, type MapLayout } from "./map";
import { siegeBannerLines, siegeFromRaid, raidSiegeFacts } from "./siege";
import { drawRenownHud } from "../ui/renownHud";
import { drawTreasuryShop } from "../ui/treasury";
import { bannerTint } from "../ui/cosmeticsView";
import { drawSiegeBanner } from "../ui/siegeBanner";
import type { AccountMeta } from "../progression/saveStore";
import { freshAccountMeta } from "../progression/saveStore";
import { campaignObjectiveFor, drawNextObjectiveCard } from "../ui/campaignHub";
import { claimed, dailyMilestone } from "../ui/account";
import { profile } from "../progression/profile";
import { isNarrowRaid, mobileHeroActionLabel } from "../ui/raidMobile";
import { TIPS, tipAnchors, type TipId } from "./tips";
import type { RaidQuality } from "./quality3d";
import type { Raid3DView } from "./view3d";
import { WARRIORS } from "../progression/warriors";
import { settings, triggerHaptic } from "../engine/settings";
import { SpectacleController, type SpectacleSample } from "../render/spectacle";
import type { PostMatchBreakdown } from "../progression/chronicle";
import {
  colorblindDeployDash,
  colorblindRangeDash,
  drawColorblindDeployMarks,
  drawColorblindRangeBadge,
  drawColorblindStarBadge,
  raidActionButtonX,
  scaledHudSize,
} from "../ui/a11yHud";
import { drawPostMatchCard, postMatchCardHeight } from "../ui/postMatchCard";
import { recordRaidChronicle } from "../ui/stage4Match";
import { drawSpectacleVignette, idleSpectacleSample } from "../ui/spectacleOverlay";
import type { WarriorId } from "../engine/types";
import { RaidMotionTracker, hash01, isRaidMotionEnabled, type UnitMotionPose } from "./unitMotion";

interface Particle {
  kind: "dust" | "debris" | "spark" | "smoke" | "coin" | "ring" | "fire" | "drop" | "soul";
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  rot: number;
  vr: number;
  ground: number;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  max: number;
  size: number;
}

const DISPLAY = "Cinzel, Palatino Linotype, Palatino, serif";
const FONT = "Inter, Segoe UI, sans-serif";
const INK = "rgba(42, 24, 14, 0.95)";
/** Pratibimba phantoms: their size next to the tower they mirror, and each kind's height in tile heights. */
const PHANTOM_SCALE = 0.62;
const PHANTOM_TALL: Partial<Record<BuildingKind, number>> = {
  sahasra_burj: 7.2, dhanush_burj: 6.6, vayu_stambha: 4.4, astra_turret: 3.6, jwala_yantra: 2.6,
};

function chunkyText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, fill: string, font = FONT, weight = 800): void {
  ctx.font = `${weight} ${scaledHudSize(size)}px ${font}`;
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(3, size * 0.22);
  ctx.strokeStyle = INK;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

/** Splits text into lines no wider than `maxW`, measured in the context's current font. */
function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxW && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, filled: boolean): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  if (filled) {
    const g = ctx.createLinearGradient(0, y - r, 0, y + r);
    g.addColorStop(0, "#fff3a0");
    g.addColorStop(0.5, "#ffc928");
    g.addColorStop(1, "#e08a10");
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = "rgba(30, 20, 15, 0.55)";
  }
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.14);
  ctx.strokeStyle = INK;
  ctx.lineJoin = "round";
  ctx.stroke();
  drawColorblindStarBadge(ctx, x, y, r, filled);
}

function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

/** A chunky glossy button. */
function button(
  ctx: CanvasRenderingContext2D, spots: Hotspot[], id: string, x: number, y: number, w: number, h: number, label: string,
  color: string, hover: { x: number; y: number }, size = 17
): void {
  spots.push({ id, x, y, w, h });
  const hot = hover.x >= x && hover.x <= x + w && hover.y >= y && hover.y <= y + h;
  ctx.beginPath();
  ctx.roundRect(x, y + 4, w, h, 12);
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x, y - (hot ? 1 : 0), w, h, 12);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.08, color);
  g.addColorStop(1, color);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(x + 5, y + 4 - (hot ? 1 : 0), w - 10, h * 0.38, 8);
  ctx.fillStyle = "rgba(255,255,255,0.28)";
  ctx.fill();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  chunkyText(ctx, label, x + w / 2, y + h / 2 + 1 - (hot ? 1 : 0), size, "#fffaf0");
}

export class RaidView {
  particles: Particle[] = [];
  floaters: Floater[] = [];
  shake = 0;
  flash = 0;
  bolts: { x: number; y: number; t: number; seed: number }[] = [];
  scorches: { x: number; y: number; r: number }[] = [];
  denyT = 0;
  overT = 0;
  shownGold = 0;
  shownGrain = 0;
  /** Deploy hint fades after the first landing. */
  hintT = 0;
  private props = rimProps();
  private sfxCd: Partial<Record<RaidSfx, number>> = {};
  private apron = new Set<number>();
  private apronFor: RaidBattle | null = null;
  /** The Armoury panel (troop upgrades) is open over the scouting view. */
  armoury = false;
  /** The Treasury cosmetics shop is open over the Durg map. */
  treasury = false;
  treasuryNote = "";
  /** The pre-raid army customizer is open while scouting. */
  armyEdit = false;
  /** Result of the last preset action, shown in the army customizer until the army changes. */
  presetNote = "";
  /** Remix the layout when re-raiding a cleared durg. */
  remix = false;
  /** 1× or 2× raid simulation speed. */
  speed: 1 | 2 = 1;
  /** Unlocked warriors available on the scout hero pill. */
  heroes: WarriorId[] = ["arjuna"];
  /** Hero picker list is open. */
  heroPick = false;
  /** Slow-mo spectacle remaining after Rajmahal collapse or commander fall. */
  spectacleT = 0;
  private spectacle = new SpectacleController();
  spectacleSample: SpectacleSample = idleSpectacleSample();
  lastBreakdown: PostMatchBreakdown | null = null;
  /** Row that just levelled up, and how long its glow lasts. */
  private upFlash: { id: TroopId; t: number } | null = null;
  /** The first-raid guide (inactive unless started for this raid). */
  guide = new RaidGuide(false);
  /** A first-meeting tip showing while scouting, or null. */
  tip: TipId | null = null;
  /** The Durg map is showing (over the scouted fortress it will launch). */
  map = false;
  /** The durg picked on the map. */
  mapSel = 0;
  /** A short note on the map (a locked durg was tapped) and how long it stays. */
  private mapNote: { text: string; t: number } | null = null;
  /** Camera zoom (1.0..1.8) and screen-space pan offset for web fortress inspection. */
  zoom = 1;
  panX = 0;
  panY = 0;
  /** True when the player pauses a live raid via [P]. */
  paused = false;
  /** Commander battle-cry entrance banner timer. */
  private cryT = 0;
  private cryShown = false;
  /** The latest Named Synergy Pair, shown as a pill near the top until `t` runs out. */
  synergyBanner: { id: SynergyId; t: number; max: number } | null = null;
  /** Three.js 3D PBR renderer + live 3D/2D toggle (defaults to 3D when WebGL is available). */
  /** The 3D field, loaded (with three.js) the first time a raid is drawn in 3D; 2D until it is ready. */
  private view3d: Raid3DView | null = null;
  private view3dLoading = false;
  use3d = true;
  /** One tracker for both renderers. Updated once per RaidView.update. */
  readonly motion = new RaidMotionTracker();
  private motionFx = 0;
  private motionTick = 0;

  resetCamera(): void {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
  }

  adjustZoom(delta: number, w: number, h: number): void {
    const next = Math.max(1, Math.min(1.8, this.zoom + delta));
    this.zoom = Math.round(next * 20) / 20;
    if (this.zoom <= 1.01) {
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
    } else {
      this.clampPan(w, h);
    }
  }

  panBy(dx: number, dy: number, w: number, h: number): void {
    if (this.zoom <= 1) return;
    this.panX += dx;
    this.panY += dy;
    this.clampPan(w, h);
  }

  private clampPan(w: number, h: number): void {
    const maxX = w * 0.4 * (this.zoom - 1);
    const maxY = h * 0.4 * (this.zoom - 1);
    this.panX = Math.max(-maxX, Math.min(maxX, this.panX));
    this.panY = Math.max(-maxY, Math.min(maxY, this.panY));
  }

  /** Opens the Durg map with a durg picked. */
  openMap(sel: number): void {
    this.map = true;
    this.armoury = false;
    this.treasury = false;
    this.armyEdit = false;
    this.mapSel = sel;
    this.mapNote = null;
  }

  /** Shows a short note under the map's title. */
  noteMap(text: string): void {
    this.mapNote = { text, t: 2.2 };
  }

  /** Lets the map's note fade; the battle does not run while the map is up. */
  updateMap(dt: number): void {
    if (this.mapNote) {
      this.mapNote.t -= dt;
      if (this.mapNote.t <= 0) this.mapNote = null;
    }
    if (this.upFlash) {
      this.upFlash.t -= dt;
      if (this.upFlash.t <= 0) this.upFlash = null;
    }
  }

  /** Starts (or switches off) the first-raid guide for the raid about to be shown. */
  startGuide(active: boolean): void {
    this.guide = new RaidGuide(active);
  }

  /** Plays the level-up glow on a troop's Armoury row. */
  upgraded(id: TroopId): void {
    this.upFlash = { id, t: 0.7 };
  }

  reset(): void {
    this.armoury = false;
    this.treasury = false;
    this.treasuryNote = "";
    this.armyEdit = false;
    this.heroPick = false;
    this.map = false;
    this.paused = false;
    this.speed = 1;
    this.spectacleT = 0;
    this.clearSpectacle();
    this.cryT = 0;
    this.cryShown = false;
    this.synergyBanner = null;
    this.resetCamera();
    this.tip = null;
    this.upFlash = null;
    this.particles = [];
    this.floaters = [];
    this.shake = 0;
    this.flash = 0;
    this.bolts = [];
    this.denyT = 0;
    this.scorches = [];
    this.overT = 0;
    this.shownGold = 0;
    this.shownGrain = 0;
    this.hintT = 0;
    this.apronFor = null;
    this.motion.reset();
    this.motionFx = 0;
    this.motionTick = 0;
  }

  viewZoom(): number {
    return this.zoom * this.spectacleSample.zoomBoost;
  }

  stepSpectacle(dt: number): void {
    this.spectacleSample = this.spectacle.step(dt);
    if (this.spectacleSample.active) this.spectacleT = Math.max(this.spectacleT, 0.05);
    else if (this.spectacleT > 0 && !this.spectacleSample.active) this.spectacleT = 0;
  }

  clearSpectacle(): void {
    this.spectacle.clear();
    this.spectacleSample = idleSpectacleSample();
    this.spectacleT = 0;
    this.lastBreakdown = null;
  }

  beginCaptureSpectacle(): void {
    this.spectacle.trigger("rajmahal_collapse", 0, 0, settings().reducedMotion);
    this.spectacleT = 1.2;
  }

  recordChronicle(b: RaidBattle, daily: boolean): PostMatchBreakdown {
    const recorded = recordRaidChronicle(b, daily);
    this.lastBreakdown = recorded.breakdown;
    return recorded.breakdown;
  }

  camera(w: number, h: number): IsoCam {
    const base = makeIsoCam(w, h);
    const zoom = this.viewZoom();
    if (zoom === 1 && this.panX === 0 && this.panY === 0) return base;
    const tw = base.tw * zoom;
    const th = base.th * zoom;
    const k = base.k * zoom;
    const cx = w / 2;
    const cy = h / 2;
    const ox = cx + (base.ox - cx) * zoom + this.panX;
    const oy = cy + (base.oy - cy) * zoom + this.panY;
    return { w, h, tw, th, ox, oy, k };
  }

  /** The 3D view when it is on and ready, else null (and starts loading it the first time 3D is wanted). */
  /** Switch the 3D battle camera between following the fight and the whole-field overview. */
  toggleFollow(): void {
    const v3 = this.v3;
    if (v3) v3.followWanted = !v3.followWanted;
  }

  private get v3(): Raid3DView | null {
    if (!this.use3d) return null;
    if (this.view3d) return this.view3d.available ? this.view3d : null;
    if (!this.view3dLoading && typeof document !== "undefined") {
      this.view3dLoading = true;
      import("./view3d")
        .then((m) => {
          this.view3d = new m.Raid3DView();
        })
        .catch(() => {
          this.use3d = false;
        });
    }
    return null;
  }

  /** Whether the 3D toggle is worth offering: true until a 3D view has failed to start. */
  private get can3d(): boolean {
    return this.view3d ? this.view3d.available : true;
  }

  /** Starts the 3D view if needed. Capture waits on view3dReady(). */
  request3d(): void {
    this.use3d = true;
    void this.v3;
  }

  /** Capture framing: keep the 3D camera on the overview, not the follow cam. */
  captureOverview(): void {
    if (this.view3d) this.view3d.followWanted = false;
  }

  view3dReady(): boolean {
    return !!(this.view3d && this.view3d.available && this.view3d.modelsReady);
  }

  view3dLoadingNow(): boolean {
    return this.view3dLoading && !this.view3d;
  }

  threeDrawCalls(): number {
    return this.view3d?.sceneDraws ?? this.view3d?.units.drawCalls ?? 0;
  }

  unitDrawCalls(): number {
    return this.view3d?.units.drawCalls ?? 0;
  }

  /** Quality tier of the 3D view, or null before it has loaded. */
  quality3d(): RaidQuality | null {
    return this.view3d?.quality ?? null;
  }

  debugUnits(): Record<string, unknown> | null {
    return this.view3d ? this.view3d.units.debugDump() : null;
  }

  /** Capture helper: field tile to canvas pixels in the view currently drawing. */
  screenOf(w: number, h: number, x: number, y: number, z = 0): { sx: number; sy: number } {
    return this.project(this.camera(w, h), x, y, z);
  }

  /** Screen point of a field position (tiles; z in tile heights), in whichever view is drawing. */
  private project(cam: IsoCam, x: number, y: number, z = 0): { sx: number; sy: number } {
    const v = this.v3;
    return v ? v.tileToScreen(x, y, z * 0.6, cam.w, cam.h, this.viewZoom(), this.panX, this.panY) : iso(cam, x, y, z);
  }

  tileAt(w: number, h: number, sx: number, sy: number): { x: number; y: number } {
    const v = this.v3;
    if (v) return v.screenToTile(sx, sy, w, h, this.viewZoom(), this.panX, this.panY);
    return screenToTile(this.camera(w, h), sx, sy);
  }

  private sound(name: RaidSfx, gap: number, play: (s: RaidSfx) => void): void {
    if ((this.sfxCd[name] ?? 0) > 0) return;
    this.sfxCd[name] = gap;
    play(name);
  }

  private add(p: Partial<Particle> & { kind: Particle["kind"]; x: number; y: number }): void {
    this.particles.push({
      vx: 0, vy: 0, life: 0.6, max: 0.6, size: 6, color: "#ffffff", rot: 0, vr: 0, ground: p.y, ...p,
    } as Particle);
    if (this.particles.length > 900) this.particles.splice(0, this.particles.length - 900);
  }

  private dust(x: number, y: number, n: number, k: number, color = "rgba(225, 205, 170, 0.85)", spread = 1): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (20 + Math.random() * 55) * k * spread;
      const life = 0.5 + Math.random() * 0.5;
      this.add({ kind: "dust", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.5 - 12 * k, life, max: life, size: (5 + Math.random() * 7) * k * spread, color });
    }
  }

  private debris(x: number, y: number, n: number, k: number, colors: string[]): void {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const s = (90 + Math.random() * 150) * k;
      const life = 0.9 + Math.random() * 0.5;
      this.add({
        kind: "debris", x, y: y - 10 * k, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life,
        size: (3 + Math.random() * 5) * k, color: colors[i % colors.length], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14,
        ground: y + (Math.random() - 0.3) * 14 * k,
      });
    }
  }

  private sparks(x: number, y: number, n: number, k: number, color = "#ffe9a0"): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (60 + Math.random() * 90) * k;
      this.add({ kind: "spark", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30 * k, life: 0.25, max: 0.25, size: 2.2 * k, color });
    }
  }

  private float(x: number, y: number, text: string, color: string, size: number, life = 1.1): void {
    this.floaters.push({ x, y, text, color, life, max: life, size });
  }

  /** Consumes engine events and advances every effect. */
  update(dt: number, b: RaidBattle, w: number, h: number, play: (s: RaidSfx) => void): void {
    const cam = makeIsoCam(w, h);
    const k = cam.k;
    for (const key of Object.keys(this.sfxCd) as RaidSfx[]) this.sfxCd[key] = (this.sfxCd[key] ?? 0) - dt;
    if (this.upFlash && (this.upFlash.t -= dt) <= 0) this.upFlash = null;
    if (this.synergyBanner && (this.synergyBanner.t -= dt) <= 0) this.synergyBanner = null;
    if (this.spectacleT > 0) this.spectacleT = Math.max(0, this.spectacleT - dt);
    if (b.stage !== "scout") {
      this.armoury = false;
      this.armyEdit = false;
    }
    const events = b.consumeEvents();
    this.motion.update(dt, b, events);
    this.motionFx = 0;
    if (isRaidMotionEnabled()) this.spawnStruckFx(b, cam);
    for (const ev of events) {
      this.onEvent(ev, b, cam, play);
      this.view3d?.noteEvent(ev, b);
    }

    // Ongoing astra zones.
    for (const z of b.zones) {
      const c = iso(cam, z.x, z.y);
      const rx = z.radius * cam.tw * 0.707;
      const ry = z.radius * cam.th * 0.707;
      if (z.spell === "agneya" && Math.random() < dt * 22) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random());
        const gx = c.sx + Math.cos(a) * rx * r;
        const gy = c.sy + Math.sin(a) * ry * r;
        this.add({ kind: "fire", x: gx - 60 * k, y: gy - 260 * k, vx: 60 * k / 0.45, vy: 260 * k / 0.45, life: 0.45, max: 0.45, size: 7 * k, color: "#ff8a2e", ground: gy });
      }
      if (z.spell === "varuna" && Math.random() < dt * 30) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random());
        const gy = c.sy + Math.sin(a) * ry * r;
        this.add({ kind: "drop", x: c.sx + Math.cos(a) * rx * r, y: gy - 120 * k, vx: 0, vy: 420 * k, life: 0.29, max: 0.29, size: 2 * k, color: "#9fe6ff", ground: gy });
      }
      if (z.spell === "vayavya" && Math.random() < dt * 14) {
        const a = Math.random() * Math.PI * 2;
        this.add({ kind: "spark", x: c.sx + Math.cos(a) * rx, y: c.sy + Math.sin(a) * ry, vx: -Math.sin(a) * 80 * k, vy: Math.cos(a) * 40 * k - 20 * k, life: 0.6, max: 0.6, size: 2.6 * k, color: "#e0b0ff" });
      }
      if (z.spell === "sammohana" && Math.random() < dt * 12) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random());
        this.add({ kind: "smoke", x: c.sx + Math.cos(a) * rx * r, y: c.sy + Math.sin(a) * ry * r, vx: 0, vy: -18 * k, life: 0.9, max: 0.9, size: 5 * k, color: "rgba(186, 158, 255, 0.55)" });
      }
      if (z.spell === "kavacha" && Math.random() < dt * 14) {
        const a = Math.random() * Math.PI * 2;
        this.add({ kind: "spark", x: c.sx + Math.cos(a) * rx, y: c.sy + Math.sin(a) * ry, vx: 0, vy: -26 * k, life: 0.55, max: 0.55, size: 2.8 * k, color: "#ffe47a" });
      }
    }
    // Smoke from badly damaged buildings.
    for (const bd of b.buildings) {
      if (bd.destroyed || bd.def.role === "wall" || bd.hp > bd.maxHp * 0.5) continue;
      if (Math.random() < dt * (bd.hp < bd.maxHp * 0.25 ? 6 : 3)) {
        const p = iso(cam, bd.x + bd.size / 2 + (Math.random() - 0.5), bd.y + bd.size / 2 + (Math.random() - 0.5), 1.6);
        this.add({ kind: "smoke", x: p.sx, y: p.sy, vx: (Math.random() - 0.3) * 10 * k, vy: -28 * k, life: 1.6, max: 1.6, size: 6 * k, color: "rgba(70, 60, 55, 0.5)" });
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        if (p.kind === "fire") {
          this.dust(p.x, p.ground, 3, k, "rgba(255, 160, 70, 0.7)", 0.6);
          this.sparks(p.x, p.ground, 3, k, "#ffcf6a");
        }
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === "debris") {
        p.vy += 520 * k * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        if (p.y > p.ground && p.vy > 0) {
          p.y = p.ground;
          p.vy *= -0.35;
          p.vx *= 0.6;
          p.vr *= 0.5;
        }
      } else if (p.kind === "coin") {
        // Coins hop, then fly to the loot counter at the top left.
        const f = 1 - p.life / p.max;
        if (f < 0.35) {
          p.vy += 600 * k * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        } else {
          const tx = 70;
          const ty = 44;
          p.x += (tx - p.x) * Math.min(1, dt * 7);
          p.y += (ty - p.y) * Math.min(1, dt * 7);
        }
        p.rot += dt * 12;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === "dust" || p.kind === "smoke") {
          p.vx *= 1 - dt * 2.5;
          p.vy *= 1 - dt * 2.5;
        }
      }
    }
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      f.y -= 26 * dt;
      if (f.life <= 0) this.floaters.splice(i, 1);
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      this.bolts[i].t += dt;
      if (this.bolts[i].t > 0.35) this.bolts.splice(i, 1);
    }
    this.shake = Math.max(0, this.shake - dt * 30);
    this.flash = Math.max(0, this.flash - dt * 3);
    this.denyT = Math.max(0, this.denyT - dt);
    this.cryT = Math.max(0, this.cryT - dt);
    if (b.stage === "battle" && !this.cryShown) {
      this.cryShown = true;
      this.cryT = 2.8;
      this.sound("dundubhi", 0.5, play);
    }
    if (b.stage === "over") this.overT += dt;
    if (b.stage !== "scout") this.hintT += dt;
    this.shownGold += (b.gold - this.shownGold) * Math.min(1, dt * 6);
    this.shownGrain += (b.grain - this.shownGrain) * Math.min(1, dt * 6);
  }

  private onEvent(ev: RaidEvent, b: RaidBattle, cam: IsoCam, play: (s: RaidSfx) => void): void {
    const k = cam.k;
    const g = this.project(cam, ev.x, ev.y);
    switch (ev.type) {
      case "deploy":
        this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.4, max: 0.4, size: 16 * k, color: "rgba(255, 245, 200, 0.9)" });
        this.dust(g.sx, g.sy, 5, k, "rgba(235, 225, 190, 0.8)", 0.7);
        this.sound(ev.kind === "gaja" ? "trumpet" : "deploy", ev.kind === "gaja" ? 0.35 : 0.07, play);
        break;
      case "spikes":
        this.sparks(g.sx, g.sy - 16 * k, 6, k, "#e8eef5");
        this.float(g.sx, g.sy - 34 * k, "Spikes!", "#ff8a6a", 13, 0.9);
        this.sound("hit", 0.09, play);
        break;
      case "blow":
        if (!isRaidMotionEnabled()) this.sparks(g.sx + (Math.random() - 0.5) * 10 * k, g.sy - 14 * k, ev.kind === "gaja" ? 8 : 3, k);
        if (ev.kind === "gaja") this.shake = Math.max(this.shake, 2.5);
        this.sound("hit", 0.09, play);
        break;
      case "volley10":
        this.sound("release", 0.08, play);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          this.add({ kind: "spark", x: g.sx + Math.cos(a) * 10 * k, y: g.sy - 18 * k, vx: Math.cos(a) * 70 * k, vy: Math.sin(a) * 28 * k - 20 * k, life: 0.28, max: 0.28, size: 2.2 * k, color: ev.allied ? "#7ef0ff" : "#ffe7a8" });
        }
        break;
      case "trigger_captured":
        this.float(cam.w / 2, cam.h * 0.28, "TRIGGER CAPTURED — TURRETS SILENCED!", "#8ed4f0", 22, 2.2);
        this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.7, max: 0.7, size: 42 * k, color: "rgba(140, 210, 240, 0.9)" });
        this.sound("dundubhi", 0.16, play);
        break;
      case "turret_astra": {
        const kind = ev.kind ?? "agni";
        if (kind === "agni") {
          this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.4, max: 0.4, size: 36 * k, color: "rgba(255, 120, 40, 0.92)" });
          this.sparks(g.sx, g.sy - 8 * k, 14, k, "#ffb12e");
          this.dust(g.sx, g.sy, 10, k, "rgba(255, 140, 50, 0.8)", 1.2);
          this.shake = Math.max(this.shake, 4);
        } else if (kind === "vajra") {
          this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.32, max: 0.32, size: 28 * k, color: "rgba(255, 244, 160, 0.95)" });
          this.sparks(g.sx, g.sy - 18 * k, 12, k, "#fff4b0");
          this.shake = Math.max(this.shake, 3.5);
        } else if (kind === "naga_pasha") {
          this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.7, max: 0.7, size: 34 * k, color: "rgba(50, 200, 110, 0.92)" });
          this.sparks(g.sx, g.sy - 4 * k, 8, k, "#7dffb0");
        } else if (kind === "soma_freeze") {
          this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.65, max: 0.65, size: 38 * k, color: "rgba(170, 230, 255, 0.92)" });
          this.dust(g.sx, g.sy, 8, k, "rgba(200, 240, 255, 0.75)", 1.0);
        } else {
          this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.4, max: 0.4, size: 30 * k, color: "rgba(255, 210, 90, 0.9)" });
          this.sparks(g.sx, g.sy - 6 * k, 8, k, "#ffe08a");
        }
        this.sound("boom", 0.12, play);
        break;
      }
      case "shot":
        if (ev.kind === "shataghni") {
          const m = this.project(cam, ev.x, ev.y, 1.0);
          this.dust(m.sx, m.sy - 6 * k, 6, k, "rgba(240, 240, 235, 0.75)", 0.8);
          this.sound("boom", 0.12, play);
        } else if (ev.kind === "agni_kund") {
          const m = this.project(cam, ev.x, ev.y, 1.0);
          this.sparks(m.sx, m.sy - 10 * k, 10, k, "#ffb12e");
          this.sound("boom", 0.12, play);
        } else if (ev.kind === "jwala_yantra") {
          const m = this.project(cam, ev.x, ev.y, 1.0);
          this.sparks(m.sx, m.sy - 8 * k, 12, k, "#ff9b28");
          this.dust(m.sx, m.sy, 6, k, "rgba(255, 140, 50, 0.75)", 0.9);
          this.sound("boom", 0.12, play);
        } else {
          this.sound("release", 0.1, play);
        }
        break;
      case "hit":
        if (ev.kind === "ball" || ev.kind === "fireball" || ev.kind === "jwala_ball") {
          const big = ev.kind === "fireball" || ev.kind === "jwala_ball";
          const ringCol = ev.allied ? "rgba(126, 240, 255, 0.9)" : big ? "rgba(255, 140, 50, 0.9)" : "rgba(255, 240, 200, 0.85)";
          const dustCol = ev.allied ? "rgba(170, 240, 255, 0.7)" : big ? "rgba(255, 150, 70, 0.75)" : undefined;
          this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.35, max: 0.35, size: (big ? 34 : 20) * k, color: ringCol });
          this.dust(g.sx, g.sy, big ? 10 : 6, k, dustCol, big ? 1.2 : 0.8);
          this.sparks(g.sx, g.sy - 4 * k, big ? 10 : 5, k, ev.allied ? "#c8faff" : "#ffd27a");
          this.shake = Math.max(this.shake, big ? 4 : 2);
        }
        break;
      case "mantra_hex":
        this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.55, max: 0.55, size: 36 * k, color: "rgba(199, 125, 255, 0.95)" });
        this.sparks(g.sx, g.sy - 16 * k, 14, k, "#e5a8ff");
        this.dust(g.sx, g.sy - 6 * k, 8, k, "rgba(180, 110, 255, 0.75)", 1.0);
        this.float(g.sx, g.sy - 48 * k, "HEXED!", "#e5a8ff", 15, 1.1);
        this.sound("spell", 0.1, play);
        break;
      case "vayu_gust": {
        this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.4, max: 0.4, size: 42 * k, color: ev.allied ? "rgba(126, 240, 255, 0.92)" : "rgba(160, 240, 235, 0.92)" });
        for (let i = 0; i < 12; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = (70 + Math.random() * 90) * k;
          this.add({ kind: "spark", x: g.sx, y: g.sy - 8 * k, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.45 - 10 * k, life: 0.32, max: 0.32, size: 2.4 * k, color: i % 2 ? "#ffffff" : ev.allied ? "#7ef0ff" : "#7ee8e0" });
        }
        this.dust(g.sx, g.sy, 10, k, ev.allied ? "rgba(170, 240, 255, 0.78)" : "rgba(210, 245, 242, 0.8)", 1.15);
        this.shake = Math.max(this.shake, 2.5);
        this.sound("release", 0.08, play);
        break;
      }
      case "destroy": {
        const size = ev.value ?? 1;
        const isWall = ev.kind === "wall";
        const top = this.project(cam, ev.x, ev.y, isWall ? 0.5 : 1.2);
        this.dust(top.sx, g.sy, isWall ? 6 : 14 + size * 4, k, "rgba(225, 205, 170, 0.9)", isWall ? 0.8 : 1.4);
        this.debris(top.sx, g.sy, isWall ? 5 : 8 + size * 4, k, ["#d8bb8c", "#b89a6c", "#8c7452", "#e6c48a"]);
        if (!isWall) {
          this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.5, max: 0.5, size: size * 22 * k, color: "rgba(255, 240, 210, 0.9)" });
          this.shake = Math.max(this.shake, 3 + size * 2);
          this.sound("crumble", 0.15, play);
        } else {
          this.sound("hit", 0.08, play);
        }
        if (ev.kind === "kosha" || ev.kind === "rajmahal") {
          for (let i = 0; i < 14; i++) {
            const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.8;
            const s = (120 + Math.random() * 120) * k;
            this.add({ kind: "coin", x: top.sx, y: top.sy, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1.4, max: 1.4, size: 4.5 * k, color: "#ffd24a" });
          }
        }
        if (ev.kind === "rajmahal") {
          this.flash = 0.8;
          this.float(cam.w / 2, cam.h * 0.36, "Rajmahal falls!", "#ffd24a", 34, 1.8);
          this.sound("dundubhi", 0.2, play);
          this.spectacle.trigger("rajmahal_collapse", cam.w / 2, cam.h * 0.42, settings().reducedMotion);
          this.spectacleT = 1.2;
          triggerHaptic([24, 36, 24]);
        }
        break;
      }
      case "cmd_blow":
        if (!isRaidMotionEnabled()) this.sparks(g.sx, g.sy - 12 * k, ev.kind === "giant" ? 10 : 5, k);
        if (ev.kind === "giant") {
          this.shake = Math.max(this.shake, 3);
          if (!isRaidMotionEnabled()) this.dust(g.sx, g.sy, 5, k, undefined, 0.8);
        }
        this.sound("hit", 0.09, play);
        break;
      case "hero_deploy":
        this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.65, max: 0.65, size: 54 * k, color: "rgba(255, 224, 110, 0.95)" });
        this.sparks(g.sx, g.sy - 18 * k, 18, k, "#ffe67a");
        this.float(g.sx, g.sy - 66 * k, `★ ${b.heroDef.name.toUpperCase()} ENTERS!`, "#ffe67a", 18, 1.6);
        this.shake = Math.max(this.shake, 4);
        this.sound("shankha", 0.2, play);
        break;
      case "hero_ability":
        this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.7, max: 0.7, size: 70 * k, color: "rgba(255, 220, 96, 0.98)" });
        this.sparks(g.sx, g.sy - 20 * k, 24, k, "#fff0a0");
        this.float(g.sx, g.sy - 80 * k, `★ ${ev.kind ?? b.heroDef.abilityName}`, "#fff2a8", 20, 1.8);
        this.shake = Math.max(this.shake, 7);
        this.flash = Math.max(this.flash, 0.35);
        this.sound("dundubhi", 0.15, play);
        break;
      case "hero_clash":
        this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.8, max: 0.8, size: 80 * k, color: "rgba(255, 190, 90, 0.98)" });
        this.sparks(g.sx, g.sy - 24 * k, 22, k, "#ffd26a");
        this.float(cam.w / 2, cam.h * 0.28, `⚔ ${ev.kind ?? "HERO CLASH"}!`, "#ffe28a", 24, 1.9);
        this.shake = Math.max(this.shake, 6);
        this.sound("star", 0.1, play);
        break;
      case "stambha_block":
        this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.75, max: 0.75, size: 78 * k, color: "rgba(210, 145, 255, 0.98)" });
        this.sparks(g.sx, g.sy - 24 * k, 20, k, "#e0b0ff");
        this.float(g.sx, g.sy - 68 * k, "TAPA-STAMBHA WARDED!", "#e4b8ff", 17, 1.6);
        this.shake = Math.max(this.shake, 5);
        this.sound("hit", 0.1, play);
        break;
      case "chain_blast":
        this.scorches.push({ x: ev.x, y: ev.y, r: 2.2 });
        this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.6, max: 0.6, size: 72 * k, color: "rgba(255, 130, 50, 0.98)" });
        this.sparks(g.sx, g.sy - 14 * k, 22, k, "#ff9e42");
        this.float(g.sx, g.sy - 56 * k, "AGNI KUND ERUPTS!", "#ffae5c", 16, 1.4);
        this.shake = Math.max(this.shake, 7);
        this.sound("boom", 0.1, play);
        break;
      case "terrain_bridge":
        if (ev.kind === "setu") {
          // Laid many times a raid, so quieter than Parvatastra's stone.
          this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.45, max: 0.45, size: 34 * k, color: "rgba(214, 160, 90, 0.9)" });
          this.detDust(g.sx, g.sy, 7, k, Math.round(ev.x * 97 + ev.y * 13), "rgba(205, 170, 120, 0.85)", 0.8);
          this.float(g.sx, g.sy - 40 * k, "SETU BUILT!", "#ffe0a0", 13, 1.1);
          this.sound("hit", 0.09, play);
          break;
        }
        this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.65, max: 0.65, size: 68 * k, color: "rgba(220, 185, 125, 0.95)" });
        this.dust(g.sx, g.sy, 16, k, "rgba(215, 185, 135, 0.9)", 1.3);
        this.float(g.sx, g.sy - 52 * k, "PARVATA · CAUSEWAY FORMED!", "#ffe4a8", 16, 1.6);
        this.shake = Math.max(this.shake, 6);
        this.sound("boom", 0.1, play);
        break;
      case "quench":
        this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.6, max: 0.6, size: 58 * k, color: "rgba(120, 225, 255, 0.95)" });
        this.dust(g.sx, g.sy - 10 * k, 12, k, "rgba(210, 245, 255, 0.85)", 1.1);
        this.float(g.sx, g.sy - 56 * k, "AGNI KUND QUENCHED!", "#9fe6ff", 16, 1.5);
        this.sound("hit", 0.1, play);
        break;
      case "tapas_boon":
        this.sparks(g.sx, g.sy - 20 * k, 18, k, "#ffe680");
        this.float(cam.w / 2, cam.h * 0.22, `✦ TAPAS BOON · +1 ${SPELLS[(ev.kind as SpellId) ?? "agneya"].name.toUpperCase()}!`, "#ffe680", 20, 1.7);
        this.sound("star", 0.1, play);
        break;
      case "synergy": {
        if (!ev.synergy) break;
        const syn = SYNERGIES[ev.synergy];
        this.detSparks(g.sx, g.sy - 20 * k, 14, k, Math.round(ev.x * 97 + ev.y * 13), syn.color);
        this.float(g.sx, g.sy - 62 * k, syn.name, syn.color, 17, 1.5);
        this.synergyBanner = { id: ev.synergy, t: 2.2, max: 2.2 };
        break;
      }
      case "cmd_ability": {
        const c = b.commander;
        const at = this.project(cam, c.x, c.y);
        this.float(at.sx, at.sy - 80 * k, c.def.abilityName, "#ffb08a", 17, 1.5);
        if (ev.kind === "quake") {
          this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.5, max: 0.5, size: 60 * k, color: "rgba(255, 210, 150, 0.95)" });
          this.dust(g.sx, g.sy, 18, k, "rgba(200, 170, 120, 0.85)", 1.5);
          this.debris(g.sx, g.sy, 8, k, ["#8c7452", "#b89a6c"]);
          this.shake = Math.max(this.shake, 8);
          this.sound("boom", 0.1, play);
        } else if (ev.kind === "rage") {
          this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.6, max: 0.6, size: 46 * k, color: "rgba(255, 80, 50, 0.95)" });
          this.sparks(g.sx, g.sy - 20 * k, 16, k, "#ff7a4a");
          this.shake = Math.max(this.shake, 4);
          this.sound("spell", 0.1, play);
        } else {
          this.sound("release", 0.05, play);
        }
        break;
      }
      case "volley_land":
        this.dust(g.sx, g.sy, 10, k, "rgba(235, 220, 190, 0.8)", 1.1);
        this.sparks(g.sx, g.sy, 8, k);
        this.shake = Math.max(this.shake, 3);
        this.sound("hit", 0.05, play);
        break;
      case "cmd_fall": {
        this.flash = 0.6;
        this.shake = Math.max(this.shake, 6);
        this.spectacle.trigger("commander_defeat", g.sx, g.sy, settings().reducedMotion);
        this.spectacleT = 1.2;
        this.dust(g.sx, g.sy, 16, k, "rgba(255, 245, 220, 0.9)", 1.2);
        this.add({ kind: "soul", x: g.sx, y: g.sy - 24 * k, vx: 0, vy: -60 * k, life: 1.4, max: 1.4, size: 9 * k, color: "#ffe39a" });
        for (let i = 0; i < 16; i++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.8;
          const sp = (120 + Math.random() * 120) * k;
          this.add({ kind: "coin", x: g.sx, y: g.sy - 20 * k, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1.4, max: 1.4, size: 4.5 * k, color: "#ffd24a" });
        }
        this.float(cam.w / 2, cam.h * 0.3, `${b.commander.def.name} falls!`, "#ffd24a", 30, 1.8);
        this.float(cam.w / 2, cam.h * 0.3 + 34, `+${ev.value ?? 0} gold and grain`, "#fff2c0", 16, 1.8);
        this.sound("crumble", 0.1, play);
        this.sound("star", 0.1, play);
        break;
      }
      case "death": {
        this.dust(g.sx, g.sy - 10 * k, 6, k, "rgba(255, 255, 255, 0.85)", 0.6);
        this.add({ kind: "soul", x: g.sx, y: g.sy - 16 * k, vx: 0, vy: -50 * k, life: 0.9, max: 0.9, size: 5 * k, color: "#bfe8ff" });
        break;
      }
      case "burst":
        this.debris(g.sx, g.sy, 8, k, ["#8f8d86", "#b6b4ac", "#d8bb8c"]);
        this.dust(g.sx, g.sy, 10, k, undefined, 1.1);
        this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.35, max: 0.35, size: 28 * k, color: "rgba(255, 230, 180, 0.9)" });
        this.shake = Math.max(this.shake, 4);
        this.sound("crumble", 0.12, play);
        break;
      case "spell":
        if (ev.kind === "indra") {
          this.bolts.push({ x: g.sx, y: g.sy, t: 0, seed: Math.random() * 1000 });
          this.flash = 1;
          this.shake = Math.max(this.shake, 9);
          this.dust(g.sx, g.sy, 18, k, "rgba(255, 250, 220, 0.9)", 1.4);
          this.sparks(g.sx, g.sy, 20, k, "#fff7a0");
          this.sound("thunder", 0.2, play);
        } else {
          const def = SPELLS[ev.kind as SpellId];
          if (ev.kind === "agneya" || ev.kind === "parvata") this.scorches.push({ x: ev.x, y: ev.y, r: def.radius * 0.85 });
          this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.5, max: 0.5, size: def.radius * cam.tw * 0.707, color: def.color });
          this.sound("spell", 0.2, play);
        }
        this.float(g.sx, g.sy - 40 * k, SPELLS[ev.kind as SpellId].name + "!", SPELLS[ev.kind as SpellId].color, 20);
        break;
      case "star":
        this.float(cam.w / 2, cam.h * 0.42, "★".repeat(ev.value ?? 1), "#ffd24a", 52, 1.6);
        this.sound("star", 0.3, play);
        break;
      case "pratibimba_spawn": {
        const seed = Math.round(ev.x * 97 + ev.y * 13);
        const bname = (BUILDINGS[ev.kind as BuildingKind]?.name ?? ev.kind ?? "DEFENSE").toUpperCase();
        this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.6, max: 0.6, size: 46 * k, color: "rgba(126, 240, 255, 0.95)" });
        this.detSparks(g.sx, g.sy - 20 * k, 20, k, seed, "#7ef0ff");
        this.detSparks(g.sx, g.sy - 36 * k, 8, k, seed + 7, "#e8fdff");
        this.float(g.sx, g.sy - 64 * k, `${bname} MIRRORED!`, "#a8f6ff", 16, 1.5);
        break;
      }
      case "pratibimba_expire":
        this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.45, max: 0.45, size: 32 * k, color: "rgba(126, 240, 255, 0.8)" });
        this.detSparks(g.sx, g.sy - 18 * k, 16, k, Math.round(ev.x * 97 + ev.y * 13), "#7ef0ff");
        this.float(g.sx, g.sy - 44 * k, "PHANTOM FADES", "#a8f6ff", 13, 1.0);
        break;
      case "denied":
        if (ev.kind === "pratibimba") {
          this.float(g.sx, g.sy - 20 * k, "No defense here to mirror!", "#ff8a7a", 15, 0.9);
          this.sound("deny", 0.4, play);
          break;
        }
        this.denyT = 0.8;
        this.float(g.sx, g.sy - 20 * k, ev.kind === "moat" ? "Can't land in the moat!" : "Too close to the fortress!", "#ff8a7a", 15, 0.9);
        this.sound("deny", 0.4, play);
        break;
    }
    void b;
  }

  /** Deterministic contact dust/sparks so motion VFX never call Math.random(). */
  private detDust(x: number, y: number, n: number, k: number, seed: number, color = "rgba(225, 205, 170, 0.85)", spread = 1): void {
    for (let i = 0; i < n; i++) {
      const h1 = hash01(seed * 31 + i * 7 + 1);
      const h2 = hash01(seed * 31 + i * 7 + 2);
      const h3 = hash01(seed * 31 + i * 7 + 3);
      const h4 = hash01(seed * 31 + i * 7 + 4);
      const a = h1 * Math.PI * 2;
      const s = (20 + h2 * 55) * k * spread;
      const life = 0.5 + h3 * 0.5;
      this.add({ kind: "dust", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.5 - 12 * k, life, max: life, size: (5 + h4 * 7) * k * spread, color });
    }
  }

  private detSparks(x: number, y: number, n: number, k: number, seed: number, color = "#ffe9a0"): void {
    for (let i = 0; i < n; i++) {
      const a = hash01(seed * 29 + i * 5 + 1) * Math.PI * 2;
      const s = (60 + hash01(seed * 29 + i * 5 + 2) * 90) * k;
      this.add({ kind: "spark", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30 * k, life: 0.25, max: 0.25, size: 2.2 * k, color });
    }
  }

  /** One-shot contact accents, fired from pose.struck (true for a single update). */
  private spawnStruckFx(b: RaidBattle, cam: IsoCam): void {
    const k = cam.k;
    const calm = settings().reducedMotion ? 0.45 : 1;
    const cap = 72;
    const room = () => this.motionFx < cap && this.particles.length < 860;
    const burst = (n: number) => {
      const take = Math.min(n, Math.max(0, cap - this.motionFx));
      this.motionFx += take;
      return take;
    };
    const tickSeed = ++this.motionTick;
    for (const t of b.troops) {
      const pose = this.motion.troopPose(t);
      if (!pose.struck || !room()) continue;
      this.struckFor(t, pose, cam, k, calm, burst, t.id * 97 + tickSeed);
    }
    if (!b.commander.dead) {
      const pose = this.motion.commanderPose(b.commander);
      if (pose.struck && room()) {
        const g = this.project(cam, b.commander.x, b.commander.y);
        const cSeed = 104729 + tickSeed;
        if (b.commander.def.style === "giant") {
          this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.28, max: 0.28, size: 28 * k * calm, color: "rgba(255, 220, 170, 0.8)" });
          this.detDust(g.sx, g.sy, burst(5), k, cSeed, "rgba(210, 185, 140, 0.8)", 1.05 * calm);
        } else if (b.commander.def.style === "bow") {
          this.detSparks(g.sx, g.sy - 22 * k, burst(2), k, cSeed, "#fff4c8");
        } else {
          this.detSparks(g.sx + 8 * k, g.sy - 12 * k, burst(3), k, cSeed);
        }
      }
    }
    this.view3d?.noteStruck(b, this.motion);
  }

  private struckFor(
    t: Troop, pose: UnitMotionPose, cam: IsoCam, k: number, calm: number, burst: (n: number) => number, seed: number,
  ): void {
    const tx = t.target ? t.target.x + t.target.size / 2 : t.x + t.facing * 0.6;
    const ty = t.target ? t.target.y + t.target.size / 2 : t.y;
    const g = this.project(cam, tx, ty);
    const self = this.project(cam, t.x, t.y);
    const id = t.heroId ? (t.heroDef?.style === "bow" ? "dhanurdhara" : t.heroDef?.style === "giant" ? "gaja" : "padati") : t.def.id;
    if (id === "gaja" || id === "mahagaja" || t.heroDef?.style === "giant") {
      this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.3, max: 0.3, size: (id === "mahagaja" ? 32 : 26) * k * calm, color: "rgba(230, 205, 160, 0.82)" });
      this.detDust(g.sx, g.sy, burst(id === "mahagaja" ? 6 : 4), k, seed, "rgba(210, 185, 140, 0.8)", 1.1 * calm);
    } else if (id === "dhanurdhara") {
      this.detSparks(self.sx + t.facing * 10 * k, self.sy - 18 * k, burst(2), k, seed, "#fff6d0");
    } else if (id === "mantrika") {
      this.detSparks(self.sx + t.facing * 8 * k, self.sy - 28 * k, burst(3), k, seed, "#e5a8ff");
    } else if (id === "garuda") {
      const n = burst(4);
      for (let i = 0; i < n; i++) {
        const a = hash01(seed + i * 17) * Math.PI * 2;
        this.add({
          kind: "spark", x: g.sx, y: g.sy - 10 * k, vx: Math.cos(a) * 50 * k * calm, vy: Math.sin(a) * 18 * k * calm - 8 * k,
          life: 0.22, max: 0.22, size: 2.2 * k, color: i % 2 ? "#fff6d0" : "#d9f4ff",
        });
      }
    } else if (id !== "vanara") {
      this.detSparks(g.sx, g.sy - 12 * k, burst(3), k, seed);
      this.detDust(g.sx, g.sy, burst(2), k, seed + 13, "rgba(225, 205, 170, 0.75)", 0.55 * calm);
    }
    void pose;
  }

  // --- Drawing --------------------------------------------------------------------------------

  draw(
    ctx: CanvasRenderingContext2D, b: RaidBattle, w: number, h: number, hover: { x: number; y: number }, time: number,
    progress: RaidProgress, unlocked: number, account: AccountMeta = freshAccountMeta("guest_local"),
  ): Hotspot[] {
    const spots: Hotspot[] = [];
    if (this.map) {
      this.drawMap(ctx, w, h, spots, hover, time, progress, unlocked, account);
      if (this.armoury) this.drawArmoury(ctx, w, h, spots, hover, progress, time);
      if (this.treasury) drawTreasuryShop(ctx, spots, w, h, account, progress.gold, progress.grain, "raid", this.treasuryNote);
      return spots;
    }
    const cam = this.camera(w, h);
    const k = cam.k;
    const lanka = b.chapter >= 7;
    if (this.apronFor !== b) {
      this.apron = new Set();
      for (const bd of b.buildings) {
        for (let i = bd.x - 1; i < bd.x + bd.size + 1; i++) {
          for (let j = bd.y - 1; j < bd.y + bd.size + 1; j++) if (i >= 0 && j >= 0 && i < GRID && j < GRID) this.apron.add(j * GRID + i);
        }
      }
      this.apronFor = b;
    }

    // Backdrop beyond the field: Kurukshetra plains vs. Lanka crimson-indigo dusk.
    const v3 = this.v3;
    if (v3) {
      const hoverTile = hover.y < h - trayH(h) ? v3.screenToTile(hover.x, hover.y, w, h, this.viewZoom(), this.panX, this.panY) : null;
      v3.render(b, this.apron, w, h, time, this.viewZoom(), this.panX, this.panY, hoverTile, this.motion);
      ctx.save();
      if (this.shake > 0) ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      ctx.drawImage(v3.canvas, 0, 0, w, h);
      this.drawBreachSprints(ctx, b, cam, time);
      // Floating crisp 2D nameplates for Commander & Hero in 3D space
      if (!b.commander.dead) {
        const cp = v3.tileToScreen(b.commander.x, b.commander.y, 2.2, w, h, this.zoom, this.panX, this.panY);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        chunkyText(ctx, b.commander.def.name, cp.sx, cp.sy, 12, "#ffd24a");
      }
      if (b.hero && b.hero.hp > 0) {
        const hp = v3.tileToScreen(b.hero.x, b.hero.y, 2.0, w, h, this.zoom, this.panX, this.panY);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        chunkyText(ctx, `★ ${b.heroDef.name}`, hp.sx, hp.sy, 12, "#ffe87a");
      }
      for (const bd of b.buildings) {
        if (bd.destroyed || (bd.hexT ?? 0) <= 0) continue;
        const p = v3.tileToScreen(bd.x + bd.size / 2, bd.y + bd.size / 2, 1.15, w, h, this.zoom, this.panX, this.panY);
        this.drawHexSigil(ctx, p.sx, p.sy, bd.size, 1, time, bd.id);
      }
      ctx.restore();
      this.drawOrderMarks(ctx, b, cam, time);
      this.drawBridgeProgress(ctx, b, cam, 3);
    } else {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, lanka ? "#3e1d2a" : "#2f5a2a");
    bg.addColorStop(1, lanka ? "#191024" : "#1d3a1c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    if (this.shake > 0) ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    drawGround(ctx, cam, time, this.apron, b.terrain, lanka);
    for (let i = 0; i < b.bridgeBurn.length; i++) {
      if (b.terrain[i] === TERRAIN_BRIDGE && b.bridgeSaved[i] === 1) drawBridgeBlessing(ctx, cam, i % GRID, Math.floor(i / GRID), time);
      if (b.bridgeBurn[i] > 0) drawBridgeFlames(ctx, cam, i % GRID, Math.floor(i / GRID), time, b.bridgeBurn[i] / BRIDGE_BURN_DUR);
    }
    // Persistent ground scorch marks from Agni Kund chain blasts and Agneyastra impacts.
    for (const sc of this.scorches) {
      const p = iso(cam, sc.x, sc.y);
      ctx.beginPath();
      ctx.ellipse(p.sx, p.sy, sc.r * cam.tw * 0.44, sc.r * cam.th * 0.44, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(32, 18, 12, 0.34)";
      ctx.fill();
    }
    if (b.stage !== "over") this.drawDeployEdge(ctx, b, cam);

    // Astra zones on the ground.
    for (const z of b.zones) {
      const c = iso(cam, z.x, z.y);
      const def = SPELLS[z.spell];
      const pulse = 1 + Math.sin(time * 8) * 0.03;
      ctx.beginPath();
      ctx.ellipse(c.sx, c.sy, z.radius * cam.tw * 0.707 * pulse, z.radius * cam.th * 0.707 * pulse, 0, 0, Math.PI * 2);
      ctx.fillStyle = def.color + "33";
      ctx.fill();
      ctx.lineWidth = 3 * k;
      ctx.setLineDash([10 * k, 7 * k]);
      ctx.lineDashOffset = -time * 40;
      ctx.strokeStyle = def.color;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    this.drawBreachSprints(ctx, b, cam, time);

    // Depth-sorted entities: props, buildings (by centre), troops.
    type Ent = { key: number; draw: () => void };
    const ents: Ent[] = [];
    const wallAt = new Set<number>();
    for (const bd of b.buildings) if (bd.def.role === "wall" && !bd.destroyed) wallAt.add(bd.y * GRID + bd.x);
    for (const p of this.props) ents.push({ key: p.x + p.y, draw: () => drawProp(ctx, cam, p, time) });
    for (const bd of b.buildings) {
      if (bd.def.role === "wall" && !bd.destroyed) {
        const e = wallAt.has(bd.y * GRID + bd.x + 1);
        const s = wallAt.has((bd.y + 1) * GRID + bd.x);
        ents.push({ key: bd.x + bd.y + 1, draw: () => (bd.kind === "kantaka" ? drawKantaka(ctx, cam, bd, e, s) : drawWall(ctx, cam, bd, e, s)) });
      } else {
        ents.push({ key: bd.x + bd.y + bd.size - (bd.destroyed ? 2 : 0), draw: () => drawBuilding(ctx, cam, bd, time, b.isTriggerActive()) });
      }
    }
    // Phantoms sort a little forward, so the tower they stand beside never hides them.
    for (const at of b.alliedTurrets) ents.push({ key: at.x + at.y + 2, draw: () => this.drawAlliedTurret(ctx, cam, at, time) });
    for (const t of b.troops) {
      const zLift = b.terrainAt(t.x, t.y) === TERRAIN_SLOPE ? 0.55 : 0;
      ents.push({
        key: t.x + t.y + (t.def.flying ? 10 : 0),
        draw: () => {
          if (t.heroId) {
            const p = iso(cam, t.x, t.y, zLift);
            ctx.save();
            const active = (t.heroActiveT ?? 0) > 0;
            const pulse = 1 + Math.sin(time * (active ? 10 : 4)) * 0.08;
            ctx.beginPath();
            ctx.ellipse(p.sx, p.sy + 2 * k, 22 * k * pulse, 11 * k * pulse, 0, 0, Math.PI * 2);
            ctx.fillStyle = active ? "rgba(255, 224, 96, 0.34)" : "rgba(255, 214, 110, 0.18)";
            ctx.fill();
            ctx.strokeStyle = active ? "#fff2a0" : "#ffd66e";
            ctx.lineWidth = (active ? 3 : 2) * k;
            ctx.stroke();
            if ((t.cloakedT ?? 0) > 0) ctx.globalAlpha = 0.42;
            drawTroop(ctx, cam, t, zLift, time, isRaidMotionEnabled() ? this.motion.troopPose(t) : undefined);
            ctx.restore();
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            chunkyText(ctx, `★ ${t.heroDef?.name ?? "Hero"}`, p.sx, p.sy - 48 * k, Math.max(10, 11.5 * k), "#ffe87a");
            return;
          }
          drawTroop(ctx, cam, t, zLift, time, isRaidMotionEnabled() ? this.motion.troopPose(t) : undefined);
        },
      });
    }
    const cmd = b.commander;
    const cmdLift = b.terrainAt(cmd.x, cmd.y) === TERRAIN_SLOPE ? 0.55 : 0;
    if (!cmd.dead) ents.push({ key: cmd.x + cmd.y, draw: () => drawCommander(ctx, cam, cmd, time, cmdLift, isRaidMotionEnabled() ? this.motion.commanderPose(cmd) : undefined) });
    if (isRaidMotionEnabled()) {
      for (const ghost of this.motion.corpses()) {
        const lift = b.terrainAt(ghost.x, ghost.y) === TERRAIN_SLOPE ? 0.55 : 0;
        ents.push({
          key: ghost.x + ghost.y - 0.2,
          draw: () => drawCorpse(ctx, cam, ghost, lift),
        });
      }
    }
    ents.sort((a, c) => a.key - c.key);
    for (const e of ents) e.draw();
    if (!cmd.dead) {
      const nameAt = iso(cam, cmd.x, cmd.y, cmdLift);
      const big = cmd.def.style === "giant" ? 1.85 : 1.45;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      chunkyText(ctx, cmd.def.name, nameAt.sx, nameAt.sy - 55 * k * big, Math.max(10, 12 * k), "#ffd24a");
      if ((cmd.sleepT ?? 0) > 0) {
        const bob = Math.sin(time * 4) * 3 * k;
        chunkyText(ctx, "Zzz", nameAt.sx + 20 * k, nameAt.sy - 40 * k * big + bob, Math.max(11, 13 * k), "#d8b4ff");
      }
    }
    // Persistent status indicators: Mandir heal beams, Sammohana sleep Zzz, Varuna quench steam.
    for (const bd of b.buildings) {
      if (bd.destroyed) continue;
      const bx = bd.x + bd.size / 2;
      const by = bd.y + bd.size / 2;
      const p = iso(cam, bx, by, 1.4);
      if ((bd.sleepT ?? 0) > 0) {
        const bob = Math.sin(time * 4 + bd.id) * 3 * k;
        ctx.beginPath();
        ctx.ellipse(p.sx, p.sy + 14 * k, bd.size * cam.tw * 0.34, bd.size * cam.th * 0.34, 0, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(216, 178, 255, 0.85)";
        ctx.lineWidth = 2.2 * k;
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        chunkyText(ctx, "Zzz", p.sx, p.sy - 14 * k + bob, Math.max(11, 13 * k), "#e4c2ff");
      }
      if ((bd.burnT ?? 0) > 0) {
        const flick = 0.45 + 0.35 * Math.sin(time * 16 + bd.id);
        ctx.beginPath();
        ctx.ellipse(p.sx, p.sy + 10 * k, bd.size * cam.tw * 0.36, bd.size * cam.th * 0.36, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 118, 34, ${flick * 0.35})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 174, 62, ${flick + 0.2})`;
        ctx.lineWidth = 2.2 * k;
        ctx.stroke();
      }
      if ((bd.quenchT ?? 0) > 0) {
        ctx.beginPath();
        ctx.ellipse(p.sx, p.sy + 12 * k, bd.size * cam.tw * 0.35, bd.size * cam.th * 0.35, 0, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(120, 225, 255, 0.85)";
        ctx.lineWidth = 2.2 * k;
        ctx.stroke();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        chunkyText(ctx, "QUENCHED", p.sx, p.sy - 12 * k, Math.max(9, 10 * k), "#a8ecff");
      }
      if ((bd.hexT ?? 0) > 0) this.drawHexSigil(ctx, p.sx, p.sy + 8 * k, bd.size, k, time, bd.id);
      if (bd.kind === "mandir" && b.stage === "battle") {
        const from = iso(cam, bx, by, 2.2);
        const pulse = 0.55 + Math.sin(time * 6 + bd.id) * 0.25;
        ctx.strokeStyle = `rgba(255, 224, 118, ${pulse})`;
        ctx.lineWidth = 2.2 * k;
        ctx.setLineDash([5 * k, 4 * k]);
        ctx.lineDashOffset = -time * 28;
        for (const t of b.buildings) {
          if (t.destroyed || t.def.role !== "defense" || t.hp >= t.maxHp) continue;
          const tx = t.x + t.size / 2;
          const ty = t.y + t.size / 2;
          if (Math.hypot(tx - bx, ty - by) <= MANDIR_HEAL_RADIUS) {
            const to = iso(cam, tx, ty, 1.1);
            ctx.beginPath();
            ctx.moveTo(from.sx, from.sy);
            ctx.lineTo(to.sx, to.sy);
            ctx.stroke();
          }
        }
        if (!cmd.dead && cmd.hp < cmd.maxHp && Math.hypot(cmd.x - bx, cmd.y - by) <= MANDIR_HEAL_RADIUS) {
          const to = iso(cam, cmd.x, cmd.y, 1.0 + cmdLift);
          ctx.beginPath();
          ctx.moveTo(from.sx, from.sy);
          ctx.lineTo(to.sx, to.sy);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }
    }
    this.drawStrikes(ctx, b, cam, time);
    if (b.stage === "scout" || (b.stage === "battle" && b.selected.kind === "spell" && (b.selected.id === "agneya" || b.selected.id === "indra" || b.selected.id === "pratibimba"))) {
      // Draw Tapa-Stambha anti-Astra ward rings so players can plan around them!
      for (const st of b.buildings) {
        if (st.destroyed || st.kind !== "tapa_stambha") continue;
        const hexed = (st.hexT ?? 0) > 0;
        const p = iso(cam, st.x + st.size / 2, st.y + st.size / 2);
        ctx.beginPath();
        ctx.ellipse(p.sx, p.sy, STAMBHA_RADIUS * cam.tw * 0.707, STAMBHA_RADIUS * cam.th * 0.707, 0, 0, Math.PI * 2);
        ctx.fillStyle = hexed ? "rgba(180, 110, 255, 0.04)" : "rgba(180, 110, 255, 0.08)";
        ctx.fill();
        ctx.setLineDash([6 * k, 5 * k]);
        ctx.strokeStyle = hexed ? "rgba(215, 160, 255, 0.25)" : "rgba(215, 160, 255, 0.65)";
        ctx.lineWidth = 2 * k;
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    if (b.stage === "scout" && !b.commander.dead) {
      // The commander's guard ring: troops inside it draw him out.
      const c = b.commander;
      const g0 = iso(cam, c.homeX, c.homeY);
      ctx.beginPath();
      ctx.ellipse(g0.sx, g0.sy, COMMANDER_GUARD * cam.tw * 0.707, COMMANDER_GUARD * cam.th * 0.707, 0, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 120, 70, 0.06)";
      ctx.fill();
      ctx.setLineDash([8 * k, 6 * k]);
      ctx.lineDashOffset = -time * 20;
      ctx.lineWidth = 2 * k;
      ctx.strokeStyle = "rgba(255, 170, 110, 0.85)";
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (b.stage === "scout" && !this.armoury) {
      // Interactive scouting: hover any defense/Mandir/Stambha to inspect its range ring.
      const ht = screenToTile(cam, hover.x, hover.y);
      const hovered = b.buildingAt(ht.x, ht.y);
      if (hovered && !hovered.destroyed) {
        const range = hovered.kind === "mandir" ? MANDIR_HEAL_RADIUS : hovered.kind === "tapa_stambha" ? STAMBHA_RADIUS : hovered.def.range ?? 0;
        if (range > 0) {
          const p = iso(cam, hovered.x + hovered.size / 2, hovered.y + hovered.size / 2);
          const col = hovered.kind === "mandir" ? "#ffe078" : hovered.kind === "tapa_stambha" ? "#d6a4ff" : "#ff8c5a";
          ctx.beginPath();
          ctx.ellipse(p.sx, p.sy, range * cam.tw * 0.707, range * cam.th * 0.707, 0, 0, Math.PI * 2);
          ctx.fillStyle = hovered.kind === "mandir" ? "rgba(255, 224, 120, 0.09)" : hovered.kind === "tapa_stambha" ? "rgba(195, 130, 255, 0.1)" : "rgba(255, 120, 70, 0.1)";
          ctx.fill();
          ctx.setLineDash(colorblindRangeDash(k));
          ctx.strokeStyle = settings().colorblindSafe ? "#fff4c0" : col;
          ctx.lineWidth = (settings().colorblindSafe ? 3.2 : 2.2) * k;
          ctx.stroke();
          ctx.setLineDash([]);
          if (settings().colorblindSafe) {
            ctx.beginPath();
            ctx.ellipse(p.sx, p.sy, range * cam.tw * 0.78, range * cam.th * 0.78, 0, 0, Math.PI * 2);
            ctx.setLineDash([2 * k, 5 * k]);
            ctx.strokeStyle = "#1a1208";
            ctx.lineWidth = 1.6 * k;
            ctx.stroke();
            ctx.setLineDash([]);
          }
          drawColorblindRangeBadge(
            ctx,
            p.sx,
            p.sy,
            k,
            hovered.kind === "mandir" ? "mandir" : hovered.kind === "tapa_stambha" ? "ward" : "defense",
          );
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          chunkyText(ctx, `${hovered.def.name} · R${range.toFixed(1)}`, p.sx, p.sy - 44 * k, Math.max(10, 11.5 * k), col);
        }
      }
      // Highlight favourite target buildings for the currently selected troop card.
      if (b.selected.kind === "troop") {
        const fav = TROOPS[b.selected.id].favourite;
        if (fav !== "any") {
          const pulse = 0.45 + 0.35 * Math.sin(time * 6);
          for (const bd of b.buildings) {
            if (bd.destroyed) continue;
            const match =
              (fav === "defense" && bd.def.role === "defense") ||
              (fav === "wall" && bd.def.role === "wall") ||
              (fav === "resource" && bd.def.role === "resource");
            if (!match) continue;
            const p = iso(cam, bd.x + bd.size / 2, bd.y + bd.size / 2);
            ctx.beginPath();
            ctx.ellipse(p.sx, p.sy, bd.size * cam.tw * 0.42, bd.size * cam.th * 0.42, 0, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(255, 232, 110, ${pulse})`;
            ctx.lineWidth = 2.4 * k;
            ctx.stroke();
          }
        }
      }
    }

    this.drawOrderMarks(ctx, b, cam, time);
    this.drawBridgeProgress(ctx, b, cam, 2.3);
    drawAstraField(ctx, cam, b.buildings, time, b.isTriggerActive());
    this.drawShots(ctx, b, cam);
    this.drawParticles(ctx, k);
    this.drawBolts(ctx, cam);
    ctx.restore();
    }

    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255, 252, 230, ${this.flash * 0.5})`;
      ctx.fillRect(0, 0, w, h);
    }
    for (const f of this.floaters) {
      const a = Math.min(1, f.life / (f.max * 0.4));
      const pop = 1 + Math.max(0, (f.life - f.max * 0.8) / (f.max * 0.2)) * 0.4;
      ctx.globalAlpha = a;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      chunkyText(ctx, f.text, f.x, f.y, f.size * pop, f.color);
      ctx.globalAlpha = 1;
    }

    if (!v3) this.drawPreview(ctx, b, cam, hover);
    drawSpectacleVignette(ctx, w, h, this.spectacleSample);
    this.drawTopHud(ctx, b, w, h, spots, hover);
    if (this.cryT > 0 && b.stage === "battle") {
      const a = Math.min(1, this.cryT / 0.5, (2.8 - this.cryT) / 0.25 + 0.15);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      const bw = Math.min(540, w - 490);
      if (bw > 180) {
        const bx = (w - bw) / 2;
        panel(ctx, bx, 12, bw, 56, 12, lanka ? "rgba(58, 18, 28, 0.9)" : "rgba(38, 22, 12, 0.88)");
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        chunkyText(ctx, `${b.commander.def.name.toUpperCase()}`, w / 2, 29, 13, "#ffd24a", DISPLAY);
        chunkyText(ctx, `"${b.commander.def.battleCry}"`, w / 2, 50, 12.5, "#fff4d8", FONT, 700);
      }
      ctx.restore();
    }
    if (b.stage === "battle") this.drawSynergyBanner(ctx, w);
    if (b.modifier === "night") {
      ctx.fillStyle = "rgba(8, 12, 38, 0.42)";
      ctx.fillRect(0, 0, w, h);
    } else if (b.modifier === "agni") {
      ctx.fillStyle = "rgba(120, 28, 8, 0.12)";
      ctx.fillRect(0, 0, w, h);
    }
    this.drawTray(ctx, b, w, h, spots, hover, time);
    if (b.stage === "scout" && !this.armoury && !this.armyEdit) this.drawScout(ctx, b, w, h, spots, hover, progress.stars, unlocked);
    if (b.stage === "scout" && this.armoury) this.drawArmoury(ctx, w, h, spots, hover, progress, time);
    if (b.stage === "scout" && this.armyEdit) this.drawArmyEdit(ctx, b, w, h, spots, hover, progress.armyPresets);
    if (b.stage === "over") this.drawResults(ctx, b, w, h, spots, hover, progress);
    if (this.paused && b.stage === "battle") {
      ctx.fillStyle = "rgba(18, 10, 6, 0.52)";
      ctx.fillRect(0, 0, w, h);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      chunkyText(ctx, "RAID PAUSED", w / 2, h * 0.46, 36, "#ffe39a", DISPLAY);
      chunkyText(ctx, "Press P to resume  ·  Scroll or +/- to zoom", w / 2, h * 0.54, 15, "#f3dec0");
    }
    const gv = this.armoury || this.armyEdit ? null : this.guide.view(b);
    if (gv) this.drawGuide(ctx, b, cam, w, h, spots, hover, time, gv);
    else if (this.tip && !this.armoury && !this.armyEdit && (b.stage === "scout" || (b.stage === "over" && this.tip === "duel_offer"))) {
      // A first-meeting tip uses the guide's panel and arrow, with its own button and no skip.
      const at = this.tip === "duel_offer" ? undefined : tipAnchors(b)[this.tip];
      const t = TIPS[this.tip];
      this.drawGuide(ctx, b, cam, w, h, spots, hover, time, {
        step: "palace", title: t.title, text: t.text, anchor: at ? { kind: "tile", x: at.x, y: at.y } : { kind: "none" },
        button: "Got it", index: 0, count: 1,
      }, true);
    }
    return spots;
  }

  /** The first-raid guide: a speech panel under the HUD and a bobbing arrow at what it means. */
  private drawGuide(
    ctx: CanvasRenderingContext2D, b: RaidBattle, cam: IsoCam, w: number, h: number, spots: Hotspot[],
    hover: { x: number; y: number }, time: number, g: GuideView, tip = false
  ): void {
    const short = h < 640;
    // Arrow first, so the panel sits on top of it.
    let target: { x: number; y: number } | null = null;
    if (g.anchor.kind === "tile") {
      const p = this.project(cam, g.anchor.x, g.anchor.y);
      target = { x: p.sx, y: p.sy - 6 * cam.k };
      const pulse = (time * 1.4) % 1;
      ctx.beginPath();
      ctx.ellipse(p.sx, p.sy, (10 + pulse * 26) * cam.k, (5 + pulse * 13) * cam.k, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 228, 92, ${0.9 * (1 - pulse)})`;
      ctx.lineWidth = 3 * cam.k;
      ctx.stroke();
    } else if (g.anchor.kind === "tray") {
      const id = g.anchor.id;
      const card = spots.find((s) => s.id === id);
      if (card) {
        target = { x: card.x + card.w / 2, y: card.y - 4 };
        ctx.beginPath();
        ctx.roundRect(card.x - 4, card.y - 4, card.w + 8, card.h + 8, 13);
        ctx.lineWidth = 4;
        ctx.strokeStyle = `rgba(255, 228, 92, ${0.55 + 0.45 * Math.sin(time * 7)})`;
        ctx.stroke();
      }
    }
    if (target) {
      const bob = Math.abs(Math.sin(time * 4.5)) * 10;
      const ax = target.x;
      const ay = target.y - 8 - bob;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - 14, ay - 16);
      ctx.lineTo(ax - 6, ay - 16);
      ctx.lineTo(ax - 6, ay - 34);
      ctx.lineTo(ax + 6, ay - 34);
      ctx.lineTo(ax + 6, ay - 16);
      ctx.lineTo(ax + 14, ay - 16);
      ctx.closePath();
      ctx.fillStyle = "#ffd84a";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }

    // Panel: wraps the text to fit, under the HUD (over it on short screens, between the corners).
    const pw = Math.min(470, w - (short ? 330 : 40));
    const px = (w - pw) / 2;
    const py = short ? 6 : 66;
    const tsize = short ? 12 : 13.5;
    ctx.font = `600 ${tsize}px ${FONT}`;
    const lines = wrapText(ctx, g.text, pw - 28);
    const lh = tsize + 4;
    const btnH = short ? 26 : 30;
    const ph = 34 + lines.length * lh + btnH + 14;
    spots.push({ id: tip ? "raid-tip-panel" : "raid-guide-panel", x: px, y: py, w: pw, h: ph });
    panel(ctx, px, py, pw, ph, 14, "rgba(32, 18, 10, 0.9)");
    ctx.beginPath();
    ctx.roundRect(px + 3, py + 3, pw - 6, ph - 6, 11);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255, 216, 120, 0.55)";
    ctx.stroke();
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    chunkyText(ctx, g.title, px + 14, py + 18, short ? 15 : 17, "#ffe39a", DISPLAY);
    ctx.textAlign = "right";
    chunkyText(ctx, tip ? "New ground" : `${g.index + 1} / ${g.count}`, px + pw - 14, py + 18, 11, "#c9b08a", FONT, 700);
    ctx.textAlign = "left";
    lines.forEach((l, i) => chunkyText(ctx, l, px + 14, py + 40 + i * lh, tsize, "#f8ecd4", FONT, 600));
    const by = py + ph - btnH - 10;
    if (g.button) button(ctx, spots, tip ? "raid-tip-ok" : "raid-guide-next", px + pw - 104, by, 92, btnH, g.button, "#3e9b4f", hover, short ? 13 : 15);
    if (!tip && g.step !== "results") button(ctx, spots, "raid-guide-skip", px + 12, by, 104, btnH, "Skip guide", "#7a5a3e", hover, short ? 12 : 13);
    void b;
  }

  /** Dashed white edge between where troops may land and the fortress (red right after a refusal). */
  private drawDeployEdge(ctx: CanvasRenderingContext2D, b: RaidBattle, cam: IsoCam): void {
    const blocked = (x: number, y: number) => x >= 0 && y >= 0 && x < GRID && y < GRID && !b.canDeploy(x + 0.5, y + 0.5);
    ctx.beginPath();
    for (let x = 0; x < GRID; x++) {
      for (let y = 0; y < GRID; y++) {
        if (!blocked(x, y)) continue;
        if (!blocked(x, y - 1)) {
          const a = iso(cam, x, y);
          const c = iso(cam, x + 1, y);
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(c.sx, c.sy);
        }
        if (!blocked(x, y + 1)) {
          const a = iso(cam, x, y + 1);
          const c = iso(cam, x + 1, y + 1);
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(c.sx, c.sy);
        }
        if (!blocked(x - 1, y)) {
          const a = iso(cam, x, y);
          const c = iso(cam, x, y + 1);
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(c.sx, c.sy);
        }
        if (!blocked(x + 1, y)) {
          const a = iso(cam, x + 1, y);
          const c = iso(cam, x + 1, y + 1);
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(c.sx, c.sy);
        }
      }
    }
    const deny = this.denyT > 0;
    ctx.lineWidth = (deny ? 3 : settings().colorblindSafe ? 2.6 : 1.6) * cam.k;
    ctx.strokeStyle = deny ? `rgba(255, 70, 50, ${0.5 + this.denyT * 0.6})` : settings().colorblindSafe ? "rgba(255, 244, 168, 0.95)" : "rgba(255, 255, 255, 0.45)";
    ctx.setLineDash(colorblindDeployDash(cam.k));
    ctx.stroke();
    ctx.setLineDash([]);
    if (settings().colorblindSafe) {
      const marks: { x: number; y: number }[] = [];
      for (let x = 0; x < GRID; x++) {
        for (let y = 0; y < GRID; y++) {
          if (!blocked(x, y)) continue;
          if (!blocked(x, y - 1) || !blocked(x, y + 1) || !blocked(x - 1, y) || !blocked(x + 1, y)) {
            const p = iso(cam, x + 0.5, y + 0.5);
            marks.push({ x: p.sx, y: p.sy });
          }
        }
      }
      drawColorblindDeployMarks(ctx, marks, cam.k);
    }
  }

  /** Pulsing violet hexagram sigil drawn over a hexed building. */
  private drawHexSigil(ctx: CanvasRenderingContext2D, sx: number, sy: number, size: number, k: number, time: number, id: number): void {
    const pulse = 0.5 + Math.sin(time * 7 + id) * 0.28;
    const r = (12 + size * 7) * Math.max(0.7, k);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(time * 0.7 + id);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r * 0.55;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = `rgba(138, 61, 255, ${0.16 + pulse * 0.12})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(229, 168, 255, ${0.55 + pulse * 0.4})`;
    ctx.lineWidth = 2.2 * Math.max(0.7, k);
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 - Math.PI / 2 + Math.PI / 6;
      const x = Math.cos(a) * r * 0.55;
      const y = Math.sin(a) * r * 0.3;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    chunkyText(ctx, "HEX", sx, sy - 16 * Math.max(0.7, k), Math.max(9, 10 * k), "#e5a8ff");
  }

  /** A Pratibimba phantom: a small see-through copy of its tower in a column of cyan light, ringed by the time it has left. */
  private drawAlliedTurret(ctx: CanvasRenderingContext2D, cam: IsoCam, at: AlliedTurret, time: number): void {
    const k = cam.k;
    const g = iso(cam, at.x, at.y);
    const left = Math.max(0, 1 - at.t / at.dur);
    const pulse = 0.5 + 0.5 * Math.sin(time * 6 + at.id);
    const rx = at.size * cam.tw * 0.32;
    const ry = at.size * cam.th * 0.32;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(g.sx, g.sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(126, 240, 255, ${0.16 + pulse * 0.12})`;
    ctx.fill();
    ctx.lineWidth = 1.6 * k;
    ctx.strokeStyle = "rgba(126, 240, 255, 0.35)";
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(g.sx, g.sy, rx, ry, 0, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
    ctx.lineWidth = 3.4 * k;
    ctx.strokeStyle = "#7ef0ff";
    ctx.stroke();

    const ghost: Building = {
      id: at.id, kind: at.kind, def: at.def, x: at.x - at.size / 2, y: at.y - at.size / 2, size: at.size, hp: at.maxHp, maxHp: at.maxHp,
      destroyed: false, cd: at.cd, aim: at.aim, sinceShot: at.sinceShot, hitFlash: at.hitFlash,
      goldLeft: 0, grainLeft: 0, goldMax: 0, grainMax: 0, turretAstra: at.turretAstra,
    };
    ctx.save();
    ctx.globalAlpha = 0.5 + pulse * 0.12;
    ctx.translate(g.sx, g.sy);
    ctx.scale(PHANTOM_SCALE, PHANTOM_SCALE);
    ctx.translate(-g.sx, -g.sy);
    drawBuilding(ctx, cam, ghost, time);
    ctx.restore();

    // The column of light that tints the phantom, with a scan line climbing it.
    const height = (g.sy - iso(cam, at.x, at.y, PHANTOM_TALL[at.kind] ?? 2.8).sy) * PHANTOM_SCALE;
    const glow = ctx.createLinearGradient(0, g.sy - height, 0, g.sy);
    glow.addColorStop(0, "rgba(126, 240, 255, 0)");
    glow.addColorStop(1, `rgba(126, 240, 255, ${0.34 + pulse * 0.16})`);
    ctx.fillStyle = glow;
    ctx.fillRect(g.sx - rx * 0.7, g.sy - height, rx * 1.4, height);
    const climb = (time * 0.7 + at.id * 0.37) % 1;
    ctx.beginPath();
    ctx.ellipse(g.sx, g.sy - height * climb, rx * 0.7, ry * 0.7, 0, 0, Math.PI * 2);
    ctx.lineWidth = 1.4 * k;
    ctx.strokeStyle = `rgba(220, 252, 255, ${0.75 * (1 - climb)})`;
    ctx.stroke();
    ctx.restore();
    hpBar(ctx, k, g.sx, g.sy - height - 8 * k, at.hp / at.maxHp, 24, "#7ef0ff");
  }

  private drawShots(ctx: CanvasRenderingContext2D, b: RaidBattle, cam: IsoCam): void {
    const k = cam.k;
    for (const s of b.shots) {
      const f = Math.min(1, s.t / s.dur);
      const z0 = s.kind === "arrow" ? 3.6 : s.kind === "ball" ? 1.0 : s.kind === "fireball" ? 1.0 : s.kind === "jwala_ball" ? 0.7 : 0.9;
      const fan = volleyFan2d(s, b.shots);
      const at = (q: number) => {
        const dx = s.x1 - s.x0;
        const dy = s.y1 - s.y0;
        const len = Math.hypot(dx, dy) || 1;
        const spread = fan * 0.28 * (1 - q);
        const x = s.x0 + dx * q + (-dy / len) * spread;
        const y = s.y0 + dy * q + (dx / len) * spread;
        const z = z0 + (0.4 - z0) * q + s.arc * 4 * q * (1 - q) * 1.6;
        return { g: iso(cam, x, y), p: iso(cam, x, y, z) };
      };
      const cur = at(f);
      const nxt = at(Math.min(1, f + 0.03));
      // Shadow on the ground
      ctx.fillStyle = "rgba(20, 15, 5, 0.25)";
      ctx.beginPath();
      ctx.ellipse(cur.g.sx, cur.g.sy, 4 * k, 2 * k, 0, 0, Math.PI * 2);
      ctx.fill();
      if (s.kind === "arrow" || s.kind === "troop_arrow") {
        const ang = Math.atan2(nxt.p.sy - cur.p.sy, nxt.p.sx - cur.p.sx);
        const hexBolt = s.kind === "troop_arrow" && !!s.hex;
        const trailLen = fan !== 0 ? 0.22 : isRaidMotionEnabled() && (s.kind === "troop_arrow" || hexBolt) ? 0.2 : 0.14;
        const trail = at(Math.max(0, f - trailLen));
        if (isRaidMotionEnabled() && s.kind === "troop_arrow") {
          const fade = at(Math.max(0, f - trailLen * 1.55));
          ctx.beginPath();
          ctx.moveTo(fade.p.sx, fade.p.sy);
          ctx.lineTo(trail.p.sx, trail.p.sy);
          ctx.strokeStyle = hexBolt ? "rgba(210, 140, 255, 0.28)" : "rgba(200, 255, 190, 0.22)";
          ctx.lineWidth = (hexBolt ? 2.6 : 1.8) * k;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.moveTo(trail.p.sx, trail.p.sy);
        ctx.lineTo(cur.p.sx, cur.p.sy);
        ctx.strokeStyle = s.allied ? "rgba(126, 240, 255, 0.92)" : s.kind === "arrow" ? (fan !== 0 ? "rgba(255, 236, 170, 0.92)" : "rgba(255, 226, 150, 0.7)") : hexBolt ? "rgba(210, 140, 255, 0.9)" : "rgba(200, 255, 190, 0.65)";
        ctx.lineWidth = (fan !== 0 || hexBolt || s.allied ? 2.2 : 1.6) * k;
        ctx.stroke();
        ctx.save();
        ctx.translate(cur.p.sx, cur.p.sy);
        ctx.rotate(ang);
        if (hexBolt) {
          ctx.beginPath();
          ctx.moveTo(-12 * k, 0);
          ctx.lineTo(8 * k, 0);
          ctx.lineWidth = 3.2 * k;
          ctx.strokeStyle = "rgba(180, 90, 255, 0.95)";
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(6 * k, 0, 3.4 * k, 0, Math.PI * 2);
          ctx.fillStyle = "#e5a8ff";
          ctx.fill();
          ctx.beginPath();
          ctx.arc(6 * k, 0, 1.6 * k, 0, Math.PI * 2);
          ctx.fillStyle = "#fff4ff";
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(-10 * k, 0);
          ctx.lineTo(6 * k, 0);
          ctx.lineWidth = 2.6 * k;
          ctx.strokeStyle = INK;
          ctx.stroke();
          ctx.lineWidth = 1.4 * k;
          ctx.strokeStyle = s.allied ? "#c8faff" : s.kind === "arrow" ? "#f3e6c8" : "#d7ffd0";
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(8 * k, 0);
          ctx.lineTo(3 * k, -2.5 * k);
          ctx.lineTo(3 * k, 2.5 * k);
          ctx.closePath();
          ctx.fillStyle = "#dfe6ee";
          ctx.fill();
        }
        ctx.restore();
      } else {
        const fire = s.kind === "fireball" || s.kind === "jwala_ball";
        const r = (s.kind === "jwala_ball" ? 8 : fire ? 7 : 4.5) * k;
        const trailN = s.kind === "jwala_ball" ? 6 : 4;
        for (let i = 1; i <= trailN; i++) {
          const tr = at(Math.max(0, f - i * 0.04));
          ctx.beginPath();
          ctx.arc(tr.p.sx, tr.p.sy, r * (1 - i * 0.14), 0, Math.PI * 2);
          ctx.fillStyle = s.allied ? `rgba(126, 240, 255, ${0.55 - i * 0.07})` : fire ? `rgba(255, ${150 - i * 16}, 40, ${0.55 - i * 0.07})` : `rgba(230, 230, 230, ${0.4 - i * 0.08})`;
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(cur.p.sx, cur.p.sy, r, 0, Math.PI * 2);
        ctx.fillStyle = s.allied ? "#5cd8ee" : fire ? "#ffb12e" : "#3a3530";
        ctx.fill();
        ctx.lineWidth = 1.6 * k;
        ctx.strokeStyle = INK;
        ctx.stroke();
        if (fire) {
          ctx.beginPath();
          ctx.arc(cur.p.sx - r * 0.3, cur.p.sy - r * 0.3, r * 0.45, 0, Math.PI * 2);
          ctx.fillStyle = s.allied ? "#e8fdff" : "#fff3b0";
          ctx.fill();
        }
      }
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, k: number): void {
    for (const p of this.particles) {
      const f = p.life / p.max;
      switch (p.kind) {
        case "dust":
        case "smoke": {
          ctx.globalAlpha = Math.min(1, f * 1.4);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1.6 - f * 0.6), 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
          break;
        }
        case "debris": {
          ctx.globalAlpha = Math.min(1, f * 3);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size, -p.size * 0.7, p.size * 2, p.size * 1.4);
          ctx.lineWidth = 1.2 * k;
          ctx.strokeStyle = INK;
          ctx.strokeRect(-p.size, -p.size * 0.7, p.size * 2, p.size * 1.4);
          ctx.restore();
          break;
        }
        case "spark": {
          ctx.globalAlpha = f;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
          ctx.lineWidth = p.size;
          ctx.strokeStyle = p.color;
          ctx.lineCap = "round";
          ctx.stroke();
          break;
        }
        case "ring": {
          ctx.globalAlpha = f;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size * (1.6 - f * 0.9), p.size * 0.5 * (1.6 - f * 0.9), 0, 0, Math.PI * 2);
          ctx.lineWidth = 3 * k * f + 1;
          ctx.strokeStyle = p.color;
          ctx.stroke();
          break;
        }
        case "fire": {
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.06, p.y - p.vy * 0.06);
          ctx.lineWidth = p.size * 1.2;
          ctx.strokeStyle = "rgba(255, 120, 40, 0.5)";
          ctx.lineCap = "round";
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fillStyle = "#ffcf5a";
          ctx.fill();
          break;
        }
        case "drop": {
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x, p.y - 8 * k);
          ctx.lineWidth = p.size;
          ctx.strokeStyle = p.color;
          ctx.stroke();
          break;
        }
        case "coin": {
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size * Math.abs(Math.cos(p.rot)) + 1, p.size, 0, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.lineWidth = 1.2 * k;
          ctx.strokeStyle = INK;
          ctx.stroke();
          break;
        }
        case "soul": {
          ctx.globalAlpha = f * 0.9;
          ctx.beginPath();
          ctx.arc(p.x + Math.sin(f * 12) * 3 * k, p.y, p.size, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
          break;
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  /** Commander arrow volleys: a red target on the ground and a shower of arrows coming down on it. */
  private drawStrikes(ctx: CanvasRenderingContext2D, b: RaidBattle, cam: IsoCam, time: number): void {
    const k = cam.k;
    for (const s of b.strikes) {
      const f = Math.min(1, s.t / s.delay);
      const c = iso(cam, s.x, s.y);
      const rx = s.radius * cam.tw * 0.707;
      const ry = s.radius * cam.th * 0.707;
      ctx.beginPath();
      ctx.ellipse(c.sx, c.sy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 60, 40, ${0.1 + f * 0.18})`;
      ctx.fill();
      ctx.lineWidth = 2.4 * k;
      ctx.strokeStyle = `rgba(255, 90, 60, ${0.5 + Math.sin(time * 20) * 0.3})`;
      ctx.stroke();
      let seed = s.id * 97;
      const rnd = () => {
        seed = (seed * 9301 + 49297) % 233280;
        return seed / 233280;
      };
      ctx.lineCap = "round";
      for (let i = 0; i < 16; i++) {
        const a = rnd() * Math.PI * 2;
        const r = Math.sqrt(rnd());
        const lag = rnd() * 0.25;
        const ff = Math.max(0, Math.min(1, (f - lag) / (1 - lag)));
        if (ff <= 0) continue;
        const gx = c.sx + Math.cos(a) * rx * r;
        const gy = c.sy + Math.sin(a) * ry * r;
        const ay = gy - (1 - ff) * 260 * k;
        const ax = gx - (1 - ff) * 70 * k;
        ctx.beginPath();
        ctx.moveTo(ax - 4 * k, ay - 14 * k);
        ctx.lineTo(ax, ay);
        ctx.lineWidth = 2.6 * k;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.lineWidth = 1.4 * k;
        ctx.strokeStyle = "#f2e2c0";
        ctx.stroke();
      }
      ctx.lineCap = "butt";
    }
  }

  private drawBolts(ctx: CanvasRenderingContext2D, cam: IsoCam): void {
    for (const bolt of this.bolts) {
      const a = 1 - bolt.t / 0.35;
      let seed = bolt.seed;
      const rnd = () => {
        seed = (seed * 9301 + 49297) % 233280;
        return seed / 233280;
      };
      const pts: { x: number; y: number }[] = [];
      const steps = 12;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        pts.push({ x: bolt.x + (rnd() - 0.5) * 40 * cam.k * (1 - f * 0.6), y: -20 + (bolt.y + 20) * f });
      }
      for (const [wd, col] of [[14, `rgba(255, 240, 140, ${a * 0.35})`], [6, `rgba(255, 250, 200, ${a})`], [2.5, `rgba(255, 255, 255, ${a})`]] as const) {
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.lineWidth = wd * cam.k;
        ctx.strokeStyle = col;
        ctx.lineJoin = "round";
        ctx.stroke();
      }
    }
  }

  /** Ghost of the selected troop or the astra's reach under the pointer. */
  private drawPreview(ctx: CanvasRenderingContext2D, b: RaidBattle, cam: IsoCam, hover: { x: number; y: number }): void {
    if (b.stage === "over" || hover.y > cam.h - trayH(cam.h) || hover.y < HUD_TOP) return;
    const t = screenToTile(cam, hover.x, hover.y);
    if (t.x < 0 || t.y < 0 || t.x >= GRID || t.y >= GRID) return;
    const g = iso(cam, t.x, t.y);
    if (b.selected.kind === "spell") {
      const def = SPELLS[b.selected.id];
      if (!((b.spells[b.selected.id] ?? 0) > 0)) return;
      if (b.selected.id === "pratibimba") {
        this.drawMirrorAim(ctx, b, cam, t);
        return;
      }
      ctx.beginPath();
      ctx.ellipse(g.sx, g.sy, def.radius * cam.tw * 0.707, def.radius * cam.th * 0.707, 0, 0, Math.PI * 2);
      ctx.fillStyle = def.color + "22";
      ctx.fill();
      ctx.lineWidth = 2 * cam.k;
      ctx.strokeStyle = def.color;
      ctx.stroke();
      return;
    }
    if (b.selected.kind === "hero") {
      if (b.heroDeployed) return;
      const ok = b.canDeploy(t.x, t.y);
      const iconTroop: TroopId = b.heroDef.style === "bow" ? "dhanurdhara" : b.heroDef.style === "giant" ? "gaja" : "padati";
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.ellipse(g.sx, g.sy, 22 * cam.k, 11 * cam.k, 0, 0, Math.PI * 2);
      ctx.strokeStyle = ok ? "#ffe066" : "#ff5a45";
      ctx.lineWidth = 2.5 * cam.k;
      ctx.stroke();
      drawTroopAt(ctx, cam.k, g.sx, g.sy, iconTroop, { phase: 0, walking: false, blow: 9, interval: 1, cd: 1, face: 1, flash: ok ? 0 : 0.6, spawn: 1, boosted: true });
      ctx.globalAlpha = 1;
      return;
    }
    if (b.army[b.selected.id] <= 0) return;
    const ok = b.canDeploy(t.x, t.y);
    ctx.globalAlpha = 0.5;
    drawTroopAt(ctx, cam.k, g.sx, g.sy, b.selected.id, { phase: 0, walking: false, blow: 9, interval: 1, cd: 1, face: 1, flash: ok ? 0 : 0.6, spawn: 1, boosted: false });
    ctx.globalAlpha = 1;
    if (!ok) {
      ctx.strokeStyle = "#ff5a45";
      ctx.lineWidth = 3 * cam.k;
      ctx.beginPath();
      ctx.moveTo(g.sx - 7 * cam.k, g.sy - 7 * cam.k);
      ctx.lineTo(g.sx + 7 * cam.k, g.sy + 7 * cam.k);
      ctx.moveTo(g.sx + 7 * cam.k, g.sy - 7 * cam.k);
      ctx.lineTo(g.sx - 7 * cam.k, g.sy + 7 * cam.k);
      ctx.stroke();
    }
  }

  /** Pratibimba Astra's aim: a cyan lock on the defence it would mirror, amber and crossed if warded, red if there is none. */
  private drawMirrorAim(ctx: CanvasRenderingContext2D, b: RaidBattle, cam: IsoCam, t: { x: number; y: number }): void {
    const k = cam.k;
    const { target, ward } = b.pratibimbaTarget(t.x, t.y);
    const color = !target ? "#ff5a45" : ward ? "#ffb02e" : SPELLS.pratibimba.color;
    const cur = iso(cam, t.x, t.y);
    const reach = SPELLS.pratibimba.radius;
    ctx.beginPath();
    ctx.ellipse(cur.sx, cur.sy, reach * cam.tw * 0.707, reach * cam.th * 0.707, 0, 0, Math.PI * 2);
    ctx.fillStyle = color + "22";
    ctx.fill();
    ctx.lineWidth = 1.6 * k;
    ctx.strokeStyle = color;
    ctx.stroke();

    const mark = target ? iso(cam, target.x + target.size / 2, target.y + target.size / 2) : cur;
    ctx.lineWidth = 3 * k;
    if (target) {
      const rx = target.size * cam.tw * 0.5;
      const ry = target.size * cam.th * 0.5;
      ctx.beginPath();
      ctx.ellipse(mark.sx, mark.sy, rx, ry, 0, 0, Math.PI * 2);
      for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        ctx.moveTo(mark.sx + ux * rx * 0.8, mark.sy + uy * ry * 0.8);
        ctx.lineTo(mark.sx + ux * rx * 1.2, mark.sy + uy * ry * 1.2);
      }
      ctx.stroke();
    }
    if (ward) {
      const w = iso(cam, ward.x + ward.size / 2, ward.y + ward.size / 2);
      ctx.beginPath();
      ctx.moveTo(w.sx, w.sy);
      ctx.lineTo(mark.sx, mark.sy);
      ctx.setLineDash([6 * k, 5 * k]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (!target || ward) {
      const r = 9 * k;
      ctx.beginPath();
      ctx.moveTo(mark.sx - r, mark.sy - r);
      ctx.lineTo(mark.sx + r, mark.sy + r);
      ctx.moveTo(mark.sx + r, mark.sy - r);
      ctx.lineTo(mark.sx - r, mark.sy + r);
      ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const label = !target ? "No defense in range" : ward ? "Warded by Tapa-Stambha" : `Mirror ${target.def.name}`;
    chunkyText(ctx, label, mark.sx, mark.sy + (target ? target.size * cam.th * 0.5 : 0) + 18 * k, Math.max(10, 11.5 * k), color);
  }

  /** Small amber bar over each Setu-Vanara at work, `z` tile-heights up; drawn in both 2D and 3D. */
  private drawBridgeProgress(ctx: CanvasRenderingContext2D, b: RaidBattle, cam: IsoCam, z: number): void {
    const w = 20 * cam.k;
    const h = 4 * cam.k;
    for (const t of b.troops) {
      if (!t.bridgeBuilding) continue;
      const p = this.project(cam, t.x, t.y, z);
      ctx.fillStyle = INK;
      ctx.fillRect(p.sx - w / 2 - cam.k, p.sy - cam.k, w + 2 * cam.k, h + 2 * cam.k);
      ctx.fillStyle = "#ffb84a";
      ctx.fillRect(p.sx - w / 2, p.sy, w * Math.min(1, (t.bridgeChannelT ?? 0) / SETU_CHANNEL_DUR), h);
    }
  }

  /** Golden ground glow and speed streaks behind each rider on a Breach-Charge; drawn in both 2D and 3D. */
  private drawBreachSprints(ctx: CanvasRenderingContext2D, b: RaidBattle, cam: IsoCam, time: number): void {
    const k = cam.k;
    for (const t of b.troops) {
      const left = t.breachSprintT ?? 0;
      if (left <= 0 || t.hp <= 0) continue;
      const p = this.project(cam, t.x, t.y, b.terrainAt(t.x, t.y) === TERRAIN_SLOPE ? 0.55 : 0);
      const fade = Math.min(1, left / (SYNERGY_BREACH_SPRINT_DUR * 0.25));
      ctx.beginPath();
      ctx.ellipse(p.sx, p.sy + 1 * k, 13 * k, 6.5 * k, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 196, 84, ${0.24 * fade})`;
      ctx.fill();
      ctx.lineWidth = 1.8 * k;
      ctx.strokeStyle = `rgba(255, 209, 102, ${0.6 * fade})`;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const y = p.sy - (3 + i * 6) * k;
        const x = p.sx - t.facing * (11 + 2 * Math.sin(time * 14 + t.id + i * 2.1)) * k;
        ctx.moveTo(x, y);
        ctx.lineTo(x - t.facing * (i === 1 ? 15 : 10) * k, y);
      }
      ctx.stroke();
    }
  }

  /** Compact pill naming the latest synergy, below the battle-cry banner and the HUD buttons. */
  private drawSynergyBanner(ctx: CanvasRenderingContext2D, w: number): void {
    const s = this.synergyBanner;
    if (!s) return;
    const syn = SYNERGIES[s.id];
    const pw = 226;
    const x = (w - pw) / 2;
    const y = w < 740 ? 124 : 76; // narrow screens: clear the corner panels too
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, (s.max - s.t) / 0.15, s.t / 0.6));
    panel(ctx, x, y, pw, 40, 20, "rgba(30, 18, 12, 0.8)");
    ctx.beginPath();
    ctx.roundRect(x + 3, y + 3, pw - 6, 34, 17);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = syn.color;
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    chunkyText(ctx, syn.name, w / 2, y + 14, 13, syn.color, DISPLAY);
    chunkyText(ctx, syn.subtitle, w / 2, y + 28, 10.5, "#fff4d8", FONT, 700);
    ctx.restore();
  }

  /** Pulsing focus-fire reticle and rally flag, drawn in both 2D and 3D. */
  private drawOrderMarks(ctx: CanvasRenderingContext2D, b: RaidBattle, cam: IsoCam, time: number): void {
    if (b.focusTargetId != null) {
      const focus = b.buildings.find((x) => x.id === b.focusTargetId && !x.destroyed);
      if (focus) {
        const p = this.project(cam, focus.x + focus.size / 2, focus.y + focus.size / 2);
        const pulse = 0.55 + 0.45 * Math.sin(time * 8);
        ctx.beginPath();
        ctx.ellipse(p.sx, p.sy, (16 + pulse * 8) * cam.k, (8 + pulse * 4) * cam.k, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 92, 64, ${0.55 + pulse * 0.4})`;
        ctx.lineWidth = 3 * cam.k;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(p.sx - 10 * cam.k, p.sy);
        ctx.lineTo(p.sx + 10 * cam.k, p.sy);
        ctx.moveTo(p.sx, p.sy - 10 * cam.k);
        ctx.lineTo(p.sx, p.sy + 10 * cam.k);
        ctx.stroke();
      }
    }
    if (b.rallyPoint && b.rallyPoint.t > 0) {
      const p = this.project(cam, b.rallyPoint.x, b.rallyPoint.y);
      ctx.fillStyle = "#ffd24a";
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy - 22 * cam.k);
      ctx.lineTo(p.sx + 12 * cam.k, p.sy - 14 * cam.k);
      ctx.lineTo(p.sx, p.sy - 8 * cam.k);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(p.sx, p.sy);
      ctx.lineTo(p.sx, p.sy - 22 * cam.k);
      ctx.strokeStyle = "#fff4d0";
      ctx.stroke();
    }
  }

  private drawTopHud(ctx: CanvasRenderingContext2D, b: RaidBattle, w: number, h: number, spots: Hotspot[], hover: { x: number; y: number }): void {
    // Left: fortress, loot, and Raid Tapas gauge.
    panel(ctx, 10, 8, 232, 92, 12, "rgba(30, 18, 12, 0.72)");
    // Compact Raid Tapas bar along bottom of left panel
    const tx = 20;
    const ty = 82;
    const tw = 212;
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(tx, ty, tw, 9);
    ctx.fillStyle = "#ffcf52";
    ctx.fillRect(tx, ty, tw * Math.min(1, b.raidTapas / 100), 9);
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    chunkyText(ctx, `Tapas ${Math.floor(b.raidTapas)}/100`, tx + tw, ty - 6, 10, "#ffe39a", FONT, 700);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    chunkyText(ctx, b.plan.name, 22, 24, 15, "#ffe39a", DISPLAY);
    const total = b.lootTotal;
    const coin = (x: number, y: number, c: string) => {
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = INK;
      ctx.stroke();
    };
    coin(30, 46, "#ffd24a");
    chunkyText(ctx, `${Math.round(this.shownGold)} / ${total.gold}`, 44, 46, 14, "#fff2c0");
    coin(30, 68, "#e8dcae");
    chunkyText(ctx, `${Math.round(this.shownGrain)} / ${total.grain}`, 44, 68, 14, "#fff8e8");

    // Right: stars, damage, timer.
    const rx = w - 220;
    panel(ctx, rx, 8, 210, 78, 12, "rgba(30, 18, 12, 0.72)");
    for (let i = 0; i < 3; i++) star(ctx, rx + 30 + i * 34, 30, 13, b.stars > i);
    ctx.textAlign = "right";
    chunkyText(ctx, `${b.percent}%`, w - 22, 30, 22, "#ffffff");
    const sec = Math.ceil(b.timeLeft);
    ctx.textAlign = "left";
    chunkyText(ctx, b.stage === "scout" ? "Scouting" : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`, rx + 14, 66, 16, sec <= 30 && b.stage === "battle" ? "#ff8a7a" : "#ffe39a");
    if (b.stage === "battle") button(ctx, spots, "raid-end", w - 104, 54, 88, 26, "End Raid", "#d9452b", hover, 13);
    else if (b.stage === "scout") button(ctx, spots, "raid-map", w - 104, 54, 88, 26, "Map", "#6d5a4a", hover, 13);
    const narrow = isNarrowRaid(w);
    if (this.can3d && !narrow) {
      button(ctx, spots, "raid-toggle-3d", rx - 56, 12, 48, 28, this.use3d ? "3D" : "2D", this.use3d ? "#3f8fd6" : "#6d5a4a", hover, 13);
    }
    // Once the whole army is on the field the 3D camera follows the fight from behind; this switches it back to the overview.
    const v3 = this.v3;
    if (v3 && b.stage === "battle" && b.troopsLeft === 0 && b.heroDeployed && !narrow) {
      button(ctx, spots, "raid-follow", rx - 132, 12, 70, 28, v3.followWanted ? "Overview" : "Follow", "#6d5a4a", hover, 12);
    }
    if (b.stage === "battle") {
      button(ctx, spots, "raid-speed", rx - 56, 44, 48, 26, this.speed === 2 ? "2×" : "1×", this.speed === 2 ? "#d9532b" : "#6d5a4a", hover, 13);
      if (!narrow) button(ctx, spots, "raid-rally", rx - 132, 44, 70, 26, b.orderMode ? "Tap field" : "⚑ Rally", b.orderMode ? "#d9532b" : "#6d5a4a", hover, 12);
    }
    if (narrow && b.stage === "battle") {
      const heroAlive = b.hero !== null && b.hero.hp > 0;
      const abilityReady = b.heroDeployed && heroAlive && !b.heroAbilityUsed;
      const label = mobileHeroActionLabel(b.heroDeployed, abilityReady);
      const spellLift = SPELL_ORDER.some((id) => (b.plan.spells[id] ?? 0) > 0 || (b.spells[id] ?? 0) > 0) ? 28 : 0;
      if (label) {
        button(ctx, spots, "raid-hero", raidActionButtonX(w, 156), h - trayH(h) - 46 - spellLift, 156, 36, label, "#d9532b", hover, 14);
      }
      if (settings().leftHandedHud) {
        button(ctx, spots, "raid-rally", 16, h - trayH(h) - 46 - (label ? 42 : 0) - spellLift, 88, 32, b.orderMode ? "Tap field" : "⚑ Rally", b.orderMode ? "#d9532b" : "#6d5a4a", hover, 12);
      }
    }

    // Compact readiness pill below timer so players never overlook an undeployed Hero or leftover Astras.
    if (b.stage === "battle") {
      const bits: string[] = [];
      if (!b.heroDeployed) bits.push("★ Hero Ready [H]");
      else if (b.hero && b.hero.hp > 0 && !b.heroAbilityUsed) bits.push("★ Ability Ready [H]");
      const sl = b.spellsLeft;
      if (sl > 0) bits.push(`${sl} Astra${sl === 1 ? "" : "s"}`);
      if (bits.length > 0) {
        panel(ctx, rx, 92, 210, 26, 9, "rgba(38, 24, 12, 0.82)");
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        chunkyText(ctx, bits.join(" · "), rx + 105, 105, 11.5, "#ffe48a", FONT, 800);
      }
    }
  }

  private drawTray(ctx: CanvasRenderingContext2D, b: RaidBattle, w: number, h: number, spots: Hotspot[], hover: { x: number; y: number }, time: number): void {
    const TRAY_H = trayH(h);
    const y0 = h - TRAY_H;
    const g = ctx.createLinearGradient(0, y0, 0, h);
    g.addColorStop(0, "#5a3a22");
    g.addColorStop(1, "#3a2414");
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, w, TRAY_H);
    ctx.fillStyle = "#2a160c";
    ctx.fillRect(0, y0, w, 4);
    const narrow = isNarrowRaid(w);
    const spellIds = SPELL_ORDER.filter((id) => (b.plan.spells[id] ?? 0) > 0 || (b.spells[id] ?? 0) > 0);
    const items: ({ kind: "hero"; id: string } | { kind: "troop"; id: TroopId } | { kind: "spell"; id: SpellId })[] = narrow
      ? [
          ...(b.stage === "battle" ? [] : [{ kind: "hero" as const, id: b.heroId }]),
          ...TROOP_ORDER.map((id) => ({ kind: "troop" as const, id })),
        ]
      : [
          { kind: "hero" as const, id: b.heroId },
          ...TROOP_ORDER.map((id) => ({ kind: "troop" as const, id })),
          ...spellIds.map((id) => ({ kind: "spell" as const, id })),
        ];
    const gap = narrow ? 5 : 8;
    const sep = narrow ? 8 : 14;
    const cw = Math.min(narrow ? 64 : 82, (w - 30 - sep * 2 - gap * items.length) / items.length);
    const ch = TRAY_H - 22;
    const totalW = items.length * (cw + gap) - gap + sep * 2;
    let x = (w - totalW) / 2;
    items.forEach((it, i) => {
      if (i > 0 && ((it.kind === "spell" && items[i - 1].kind === "troop") || (it.kind === "troop" && items[i - 1].kind === "hero"))) x += sep;
      const heroAlive = b.hero !== null && b.hero.hp > 0;
      const heroCanAbility = b.heroDeployed && heroAlive && !b.heroAbilityUsed && b.stage === "battle";
      const count = it.kind === "hero" ? (b.heroDeployed ? (heroCanAbility ? 1 : 0) : 1) : it.kind === "troop" ? b.army[it.id] : b.spells[it.id] ?? 0;
      const sel =
        it.kind === "hero"
          ? b.selected.kind === "hero" || heroCanAbility
          : b.selected.kind === it.kind && b.selected.id === it.id;
      const y = y0 + 12 - (sel ? 6 : 0);
      spots.push({ id: it.kind === "hero" ? "raid-hero" : `raid-${it.kind}-${it.id}`, x, y, w: cw, h: ch });
      ctx.globalAlpha = count > 0 || (it.kind === "hero" && heroAlive) ? 1 : 0.45;
      ctx.beginPath();
      ctx.roundRect(x, y + 3, cw, ch, 10);
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(x, y, cw, ch, 10);
      const cg = ctx.createLinearGradient(0, y, 0, y + ch);
      if (it.kind === "hero") {
        cg.addColorStop(0, heroCanAbility ? "#fff6b8" : sel ? "#ffe896" : "#f0d48a");
        cg.addColorStop(1, heroCanAbility ? "#ff9f2e" : "#b87a24");
      } else if (it.kind === "troop") {
        cg.addColorStop(0, sel ? "#fff1c0" : "#f2e2c0");
        cg.addColorStop(1, sel ? "#e8b860" : "#c9ad80");
      } else {
        cg.addColorStop(0, sel ? "#f0dcff" : "#e2d4f2");
        cg.addColorStop(1, sel ? "#b07ae0" : "#9b86b8");
      }
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.lineWidth = sel ? 3.5 : 2.5;
      ctx.strokeStyle = it.kind === "hero" ? "#fff08a" : sel ? "#ffdf5a" : INK;
      ctx.stroke();
      const s = cw / 84;
      if (it.kind === "hero") {
        const iconTroop: TroopId = b.heroDef.style === "bow" ? "dhanurdhara" : b.heroDef.style === "giant" ? "gaja" : "padati";
        const kk = (iconTroop === "gaja" ? 0.78 : 1.25) * s;
        const bounce = sel ? Math.abs(Math.sin(time * 6)) * 3 : 0;
        drawTroopAt(ctx, kk, x + cw / 2, y + ch - 22 * s - bounce, iconTroop, {
          phase: time * 6, walking: sel, blow: 9, interval: 1, cd: 0.4, face: 1, flash: 0, spawn: 1, boosted: heroCanAbility,
        });
      } else if (it.kind === "troop") {
        const kk = (it.id === "mahagaja" ? 0.64 : it.id === "gaja" ? 0.75 : it.id === "ashvarohi" ? 0.95 : it.id === "garuda" ? 1.05 : 1.25) * s;
        const bounce = sel ? Math.abs(Math.sin(time * 6)) * 3 : 0;
        drawTroopAt(ctx, kk, x + cw / 2 - (it.id === "gaja" || it.id === "mahagaja" ? 6 : 0) * s, y + ch - 22 * s - bounce, it.id, {
          phase: time * 6, walking: sel, blow: 9, interval: 1, cd: 0.4, face: 1, flash: 0, spawn: 1, boosted: false,
        });
      } else {
        drawSpellEmblem(ctx, 1.15 * s, x + cw / 2, y + ch * 0.42, it.id, SPELLS[it.id].color);
      }
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const name = it.kind === "hero" ? `★ ${b.heroDef.name}` : it.kind === "troop" ? TROOPS[it.id].name : SPELLS[it.id].name;
      // A full late-game tray has narrow cards: shrink a long name until it fits its own card.
      let nameSize = Math.max(9, 11 * s);
      ctx.font = `700 ${nameSize}px ${FONT}`;
      const nameW = ctx.measureText(name).width;
      if (nameW > cw - 4) nameSize = Math.max(6, (nameSize * (cw - 4)) / nameW);
      chunkyText(ctx, name, x + cw / 2, y + ch - 10, nameSize, "#fffaf0", FONT, 700);
      // Count / Hero Status badge
      ctx.beginPath();
      ctx.roundRect(x + 4, y + 4, it.kind === "hero" ? cw - 8 : Math.min(cw - 8, 30 * s + 6), 18, 6);
      ctx.fillStyle = heroCanAbility ? "#9a2a12" : "#2a160c";
      ctx.fill();
      ctx.textAlign = it.kind === "hero" ? "center" : "left";
      const badgeText =
        it.kind === "hero"
          ? !b.heroDeployed
            ? "HERO"
            : heroCanAbility
            ? "ABILITY [H]"
            : heroAlive
            ? "ACTIVE"
            : "FALLEN"
          : `x${count}`;
      chunkyText(
        ctx,
        badgeText,
        it.kind === "hero" ? x + cw / 2 : x + 8,
        y + 13,
        it.kind === "hero" ? 10 : 12,
        heroCanAbility ? "#fff5a8" : count > 0 ? "#ffe39a" : "#a08a70"
      );
      const lvl = it.kind === "troop" ? b.levels[it.id] ?? 1 : 1;
      if (lvl > 1) {
        ctx.beginPath();
        ctx.roundRect(x + cw - 30, y + 4, 26, 18, 6);
        ctx.fillStyle = "#7a3fc0";
        ctx.fill();
        ctx.textAlign = "center";
        chunkyText(ctx, `L${lvl}`, x + cw - 17, y + 13, 11, "#fff");
      }
      ctx.globalAlpha = 1;
      x += cw + gap;
    });
    if (narrow && spellIds.length) {
      const chipW = Math.min(54, (w - 24) / spellIds.length - 4);
      const chipH = 22;
      let sx = (w - spellIds.length * (chipW + 4) + 4) / 2;
      const sy = y0 - 26;
      spellIds.forEach((id) => {
        const left = b.spells[id] ?? 0;
        spots.push({ id: `raid-spell-${id}`, x: sx, y: sy, w: chipW, h: chipH });
        ctx.globalAlpha = left > 0 ? 1 : 0.45;
        ctx.fillStyle = b.selected.kind === "spell" && b.selected.id === id ? "#7a3fc0" : "rgba(40, 22, 48, 0.88)";
        ctx.beginPath();
        ctx.roundRect(sx, sy, chipW, chipH, 6);
        ctx.fill();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        chunkyText(ctx, SPELLS[id].name.slice(0, 6), sx + chipW / 2, sy + chipH / 2, 9, "#f4e8ff", FONT, 700);
        ctx.globalAlpha = 1;
        sx += chipW + 4;
      });
    }
    void hover;
  }

  private drawScout(
    ctx: CanvasRenderingContext2D, b: RaidBattle, w: number, h: number, spots: Hotspot[], hover: { x: number; y: number }, best: number[], unlocked: number
  ): void {
    const bw = Math.min(520, w - 40);
    const x = (w - bw) / 2;
    // The Command Trait strip under the durg's details; measure the longest blurb so hover previews never overflow or jump.
    ctx.font = `600 11.5px ${FONT}`;
    let traitLines = bw >= 480 ? 1 : 2;
    for (const hDef of Object.values(RAID_HEROES)) {
      traitLines = Math.max(traitLines, wrapText(ctx, hDef.traitBlurb, bw - 28).length);
    }
    const traitH = 26 + traitLines * 15;
    const y = h - trayH(h) - 104 - traitH;
    panel(ctx, x, y, bw, 92 + traitH, 14, "rgba(30, 18, 12, 0.8)");
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const arch = ARCHETYPES[b.plan.archetype];
    chunkyText(ctx, `Durg ${b.chapter + 1} of ${FORTRESS_COUNT}  ·  ${b.plan.name}  (${arch.name})`, w / 2, y + 20, 17, "#ffe39a", DISPLAY);
    const bs = best[b.chapter] ?? 0;
    for (let i = 0; i < 3; i++) star(ctx, w / 2 - 34 + i * 34, y + 46, 10, bs > i);
    const twist = b.modifier ? DAILY_MODIFIERS.find((m) => m.id === b.modifier) : null;
    const obj = bonusObjective(b.chapter);
    chunkyText(ctx, twist ? `${twist.name}  ·  Bonus: ${obj.label}` : `Bonus: ${obj.label}  ·  +${obj.gold} gold/grain`, w / 2, y + 76, 11.5, twist ? "#ffd24a" : "#ffe39a", FONT, 700);
    if (b.chapter > 0) button(ctx, spots, "raid-prev", x + 10, y + 34, 40, 34, "<", "#8a6a4a", hover, 18);
    if (b.chapter < unlocked && b.chapter < FORTRESS_COUNT - 1) button(ctx, spots, "raid-next", x + bw - 50, y + 34, 40, 34, ">", "#8a6a4a", hover, 18);
    // The three buttons share the row evenly once the panel is too narrow for their full widths.
    const third = (bw - 16) / 3;
    const armyW = Math.min(124, third);
    button(ctx, spots, "raid-army", x + bw - armyW * 2 - 8, y - 42, armyW, 32, "Edit Army", "#3f8fd6", hover, 15);
    button(ctx, spots, "raid-armoury", x + bw - armyW, y - 42, armyW, 32, "Armoury", "#7a3fc0", hover, 15);
    const heroName = WARRIORS[b.heroId]?.name ?? b.heroDef.name;
    button(ctx, spots, "raid-hero-pick", x, y - 42, Math.min(132, third), 32, `★ ${heroName}`, "#8a6a4a", hover, 13);
    // Trait of the hero under the pointer while the picker is open, else of the chosen one.
    let traitHero = b.heroDef;
    if (this.heroPick) {
      const list = this.heroes.length ? this.heroes : (["arjuna"] as WarriorId[]);
      const cols = list.length <= 5 ? 1 : y - 48 - Math.ceil(list.length / 2) * 30 >= 80 ? 2 : 5;
      const colW = cols <= 2 ? 132 : Math.min(104, (bw - (cols - 1) * 6) / cols);
      list.forEach((id, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const rows = Math.ceil(list.length / cols);
        const bx = x + col * (colW + 6);
        const by = y - 48 - (rows - row) * 30;
        button(
          ctx, spots, `raid-hero-set-${id}`, bx, by,
          colW, 28, WARRIORS[id]?.name ?? id, id === b.heroId ? "#4caf50" : "#6d5a4a", hover, 12,
        );
        if (hover.x >= bx && hover.x <= bx + colW && hover.y >= by && hover.y <= by + 28) traitHero = heroFor(id);
      });
    }

    const ty = y + 92;
    ctx.beginPath();
    ctx.moveTo(x + 14, ty);
    ctx.lineTo(x + bw - 14, ty);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255, 216, 120, 0.35)";
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    chunkyText(ctx, `★ Command Trait  ·  ${traitHero.traitName}`, w / 2, ty + 14, 13, "#ffd24a", FONT, 800);
    ctx.font = `600 11.5px ${FONT}`;
    const blurb = wrapText(ctx, traitHero.traitBlurb, bw - 28);
    blurb.forEach((l, i) => chunkyText(ctx, l, w / 2, ty + 31 + i * 15, 11.5, "#f8ecd4", FONT, 600));
  }

  /** Pre-raid army customizer: swap unlocked troops inside the housing budget. */
  private drawArmyEdit(
    ctx: CanvasRenderingContext2D, b: RaidBattle, w: number, h: number, spots: Hotspot[], hover: { x: number; y: number },
    presets: ArmyPresetSlots
  ): void {
    ctx.fillStyle = "rgba(15, 8, 4, 0.6)";
    ctx.fillRect(0, 0, w, h);
    spots.push({ id: "raid-army-close", x: 0, y: 0, w, h });
    const pw = Math.min(600, w - 24);
    // Presets sit beside the troop rows; a narrow (portrait) panel grows taller and puts them below.
    const beside = pw >= 560;
    const sideW = beside ? 256 : 0;
    const belowH = beside ? 0 : 214;
    const ph = Math.min(460 + belowH, h - 20);
    const x = (w - pw) / 2;
    const y = (h - ph) / 2;
    panel(ctx, x, y, pw, ph, 16, "rgba(52, 32, 20, 0.97)");
    spots.push({ id: "raid-army-panel", x, y, w: pw, h: ph });
    const used = armyHousing(b.army);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    chunkyText(ctx, "Edit Army", x + 18, y + 26, 22, "#ffe39a", DISPLAY);
    chunkyText(ctx, `Housing  ${used} / ${b.housingCap}`, x + 160, y + 28, 14, used > b.housingCap ? "#ff8a7a" : "#fff2c0");
    button(ctx, spots, "raid-army-reset", x + pw - 176, y + 10, 72, 32, "Reset", "#6d5a4a", hover, 13);
    button(ctx, spots, "raid-army-close", x + pw - 52, y + 10, 36, 32, "x", "#6d5a4a", hover, 16);
    const unlocked = TROOP_ORDER.filter((id) => troopUnlocked(b.chapter, id));
    const listW = pw - sideW;
    const rowH = (ph - belowH - 58) / Math.max(1, unlocked.length);
    const bh = Math.min(32, rowH - 5);
    unlocked.forEach((id, i) => {
      const def = TROOPS[id];
      const ry = y + 50 + i * rowH;
      ctx.beginPath();
      ctx.roundRect(x + 10, ry + 2, listW - 20, rowH - 4, 10);
      ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.09)";
      ctx.fill();
      ctx.textAlign = "left";
      chunkyText(ctx, def.name, x + 22, ry + rowH * 0.38, 15, "#fffaf0");
      chunkyText(ctx, `${HOUSING[id]} housing`, x + 22, ry + rowH * 0.7, 11, "#e8d8bc", FONT, 600);
      const count = b.army[id] ?? 0;
      const cy = ry + rowH / 2;
      button(ctx, spots, `raid-army-minus-${id}`, x + listW - 176, cy - bh / 2, 36, bh, "−", "#8a6a4a", hover, 18);
      ctx.textAlign = "center";
      chunkyText(ctx, `${count}`, x + listW - 116, cy, 16, "#fffaf0");
      const canAdd = used + HOUSING[id] <= b.housingCap;
      ctx.globalAlpha = canAdd ? 1 : 0.45;
      button(ctx, spots, `raid-army-plus-${id}`, x + listW - 86, cy - bh / 2, 36, bh, "+", canAdd ? "#4caf50" : "#6d5a4a", hover, 18);
      ctx.globalAlpha = 1;
    });
    if (beside) this.drawPresets(ctx, x + listW, y + 52, sideW - 10, ph - 62, spots, hover, presets, false);
    else this.drawPresets(ctx, x + 10, y + ph - belowH, pw - 20, belowH - 8, spots, hover, presets, true);
  }

  /** The preset slots and the last action's message. `compact` drops the troop summary to save height. */
  private drawPresets(
    ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, spots: Hotspot[], hover: { x: number; y: number },
    presets: ArmyPresetSlots, compact: boolean
  ): void {
    const lineH = 15;
    const noteLines = compact ? 2 : 3;
    const noteH = noteLines * lineH + 5;
    const cardH = (h - noteH) / presets.length;
    const btnH = compact ? 34 : 44;
    presets.forEach((preset, i) => {
      const cy = y + i * cardH;
      ctx.beginPath();
      ctx.roundRect(x, cy, w, cardH - 6, 10);
      ctx.fillStyle = preset ? "rgba(255, 216, 120, 0.16)" : "rgba(255,255,255,0.06)";
      ctx.fill();
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      const titleY = compact ? cy + (cardH - 6) / 2 - 8 : cy + 15;
      chunkyText(ctx, `Preset ${i + 1}`, x + 10, titleY, 14, "#ffe39a");
      const state = preset ? `${presetHousing(preset)} housing` : "Empty";
      if (compact) chunkyText(ctx, state, x + 10, titleY + 17, 11, "#e8d8bc", FONT, 600);
      else {
        ctx.textAlign = "right";
        chunkyText(ctx, state, x + w - 10, titleY, 12, preset ? "#fff2c0" : "#b8a68c", FONT, 700);
        ctx.textAlign = "left";
        ctx.font = `600 12px ${FONT}`;
        const text = preset ? presetSummary(preset) : "Save the current army here.";
        wrapText(ctx, text, w - 20).slice(0, 2).forEach((l, n) => chunkyText(ctx, l, x + 10, cy + 33 + n * lineH, 12, "#f8ecd4", FONT, 600));
      }
      // Save keeps the same place when the slot fills, so a double tap can never land on Clear.
      const bx = compact ? x + 92 : x + 8;
      const bw = x + w - 8 - bx - 12;
      const by = compact ? cy + (cardH - 6 - btnH) / 2 - 1 : cy + cardH - 6 - btnH - 7;
      const loadW = bw * 0.28;
      const saveW = bw * 0.42;
      const size = compact ? 11.5 : 13;
      if (preset) button(ctx, spots, `raid-army-preset-load-${i}`, bx, by, loadW, btnH, "Load", "#4caf50", hover, size);
      button(ctx, spots, `raid-army-preset-save-${i}`, bx + loadW + 6, by, saveW, btnH, preset ? "Overwrite" : "Save", "#3f8fd6", hover, size);
      if (preset) button(ctx, spots, `raid-army-preset-clear-${i}`, bx + loadW + saveW + 12, by, bw - loadW - saveW, btnH, "Clear", "#a8483a", hover, size);
    });
    if (!this.presetNote) return;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `700 12px ${FONT}`;
    wrapText(ctx, this.presetNote, w - 8).slice(0, noteLines).forEach((l, n) => {
      chunkyText(ctx, l, x + w / 2, y + h - noteH + 9 + n * lineH, 12, "#ffe39a", FONT, 700);
    });
  }

  /** Spend banked loot on troop levels. Taps outside the panel close it. */
  private drawArmoury(
    ctx: CanvasRenderingContext2D, w: number, h: number, spots: Hotspot[], hover: { x: number; y: number }, p: RaidProgress, time: number
  ): void {
    ctx.fillStyle = "rgba(15, 8, 4, 0.6)";
    ctx.fillRect(0, 0, w, h);
    spots.push({ id: "raid-armoury-close", x: 0, y: 0, w, h });
    const pw = Math.min(600, w - 24);
    const ph = Math.min(430, h - 20);
    const x = (w - pw) / 2;
    const y = (h - ph) / 2;
    panel(ctx, x, y, pw, ph, 16, "rgba(52, 32, 20, 0.97)");
    // The panel itself swallows taps so only the dimmed backdrop closes it.
    spots.push({ id: "raid-armoury-panel", x, y, w: pw, h: ph });
    const head = 50;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    chunkyText(ctx, "Armoury", x + 18, y + head / 2 + 2, Math.min(24, pw / 18), "#ffe39a", DISPLAY);
    // Treasury.
    const coin = (cx: number, cy: number, c: string) => {
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = INK;
      ctx.stroke();
    };
    const tx = x + pw - 64 - Math.min(250, pw * 0.42);
    coin(tx, y + head / 2 + 2, "#ffd24a");
    chunkyText(ctx, `${p.gold}`, tx + 12, y + head / 2 + 2, 15, "#fff2c0");
    coin(tx + 92, y + head / 2 + 2, "#e8dcae");
    chunkyText(ctx, `${p.grain}`, tx + 104, y + head / 2 + 2, 15, "#fff8e8");
    button(ctx, spots, "raid-armoury-close", x + pw - 48, y + 10, 36, 32, "x", "#6d5a4a", hover, 16);

    const rowH = (ph - head - 10) / TROOP_ORDER.length;
    TROOP_ORDER.forEach((id, i) => {
      const def = TROOPS[id];
      const lvl = p.levels[id] ?? 1;
      const ry = y + head + i * rowH;
      const glow = this.upFlash && this.upFlash.id === id ? this.upFlash.t / 0.7 : 0;
      ctx.beginPath();
      ctx.roundRect(x + 10, ry + 2, pw - 20, rowH - 4, 10);
      ctx.fillStyle = glow > 0 ? `rgba(199, 125, 255, ${0.15 + glow * 0.45})` : i % 2 ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.09)";
      ctx.fill();
      const port = Math.min(1, rowH / 64);
      const kk = (id === "mahagaja" ? 0.52 : id === "gaja" ? 0.62 : id === "ashvarohi" ? 0.8 : 1.05) * port;
      drawTroopAt(ctx, kk, x + 42, ry + rowH * 0.78, id, {
        phase: time * 6, walking: glow > 0, blow: 9, interval: 1, cd: 0.4, face: 1, flash: 0, spawn: 1, boosted: false,
      });
      const nx = x + 80;
      ctx.textAlign = "left";
      chunkyText(ctx, def.name, nx, ry + rowH * 0.3, Math.min(16, rowH * 0.3), "#fffaf0");
      // Level pips.
      for (let l = 0; l < MAX_TROOP_LEVEL; l++) {
        ctx.beginPath();
        ctx.arc(nx + 6 + l * 14, ry + rowH * 0.62, 5, 0, Math.PI * 2);
        ctx.fillStyle = l < lvl ? "#c77dff" : "rgba(255,255,255,0.15)";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = INK;
        ctx.stroke();
      }
      const hp = Math.round(def.hp * levelMul(lvl));
      const dmg = Math.round(def.damage * levelMul(lvl));
      const cost = upgradeCost(id, lvl);
      let stat = `HP ${hp}  ·  Dmg ${dmg}`;
      if (cost) stat += `   ->  ${Math.round(def.hp * levelMul(lvl + 1))} / ${Math.round(def.damage * levelMul(lvl + 1))}`;
      const sx = nx + MAX_TROOP_LEVEL * 14 + 10;
      if (pw > 420) chunkyText(ctx, stat, sx, ry + rowH * 0.62, 12, "#e8d8bc", FONT, 600);
      else chunkyText(ctx, `HP ${hp} · Dmg ${dmg}`, nx, ry + rowH * 0.88, 11, "#e8d8bc", FONT, 600);
      const bw = Math.min(130, pw * 0.26);
      const bh = Math.min(38, rowH - 12);
      const bx = x + pw - 20 - bw;
      const by = ry + (rowH - bh) / 2;
      if (!cost) {
        ctx.textAlign = "center";
        chunkyText(ctx, "MAX", bx + bw / 2, ry + rowH / 2, 16, "#c77dff", DISPLAY);
        return;
      }
      const afford = p.gold >= cost.gold && p.grain >= cost.grain;
      ctx.globalAlpha = afford ? 1 : 0.55;
      button(ctx, spots, `raid-up-${id}`, bx, by, bw, bh, `${cost.gold}g  ${cost.grain}gr`, afford ? "#4caf50" : "#6d5a4a", hover, 13);
      ctx.globalAlpha = 1;
    });
  }

  private drawResults(
    ctx: CanvasRenderingContext2D, b: RaidBattle, w: number, h: number, spots: Hotspot[], hover: { x: number; y: number }, p: RaidProgress
  ): void {
    const a = Math.min(1, this.overT / 0.4);
    ctx.fillStyle = `rgba(15, 8, 4, ${0.62 * a})`;
    ctx.fillRect(0, 0, w, h);
    if (this.overT < 0.25) return;
    const pw = Math.min(560, w - 32);
    const won = b.stars > 0;
    const breakdown = this.lastBreakdown;
    const cardH = breakdown ? postMatchCardHeight(breakdown, h < 640) : 0;
    const ph = Math.min(h - 12, (won ? Math.min(500, h - 12) : 334) + (cardH ? cardH + 10 : 0));
    const x = (w - pw) / 2;
    const y = Math.max(16, (h - ph) / 2 - 14);
    panel(ctx, x, y, pw, ph, 18, "rgba(52, 32, 20, 0.95)");
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    chunkyText(ctx, won ? "Fortress Breached!" : "Defeat", w / 2, y + 40, 34, won ? "#ffd24a" : "#ff8a7a", DISPLAY);
    for (let i = 0; i < 3; i++) {
      const t = this.overT - 0.5 - i * 0.4;
      const got = b.stars > i && t > 0;
      const pop = got ? 1 + Math.max(0, 0.5 - t) * 1.4 : 1;
      star(ctx, w / 2 - 70 + i * 70, y + 104 - (i === 1 ? 10 : 0), 26 * pop, got);
    }
    chunkyText(ctx, `Damage ${b.percent}%`, w / 2, y + 154, 20, "#ffffff");
    chunkyText(ctx, `Loot  ${Math.round(b.gold)} gold  ·  ${Math.round(b.grain)} grain`, w / 2, y + 182, 15, "#ffe39a", FONT, 700);
    chunkyText(ctx, `Treasury  ${p.gold} gold  ·  ${p.grain} grain  ·  spend it in the Armoury`, w / 2, y + 204, 12, "#e8d8bc", FONT, 600);
    const deployed = Object.values(b.stats.deployed).reduce((s, n) => s + n, 0);
    const lost = Object.values(b.stats.lost).reduce((s, n) => s + n, 0);
    const obj = bonusObjective(b.chapter);
    chunkyText(
      ctx,
      `Deployed ${deployed}  ·  Lost ${lost}  ·  Astras ${b.stats.spellsCast}  ·  Peetha ${b.stats.peethaCaptured ? "taken" : "held"}`,
      w / 2, y + 224, 12, "#f3e2bd", FONT, 600,
    );
    chunkyText(ctx, b.bonusDone ? `Bonus complete: ${obj.label}  ·  +${obj.gold}` : `Bonus: ${obj.label}`, w / 2, y + 242, 12, b.bonusDone ? "#9be07a" : "#e8d8bc", FONT, 700);
    if (breakdown) {
      drawPostMatchCard(ctx, x + 24, y + 254, pw - 48, breakdown, h < 640);
    }
    if (won) {
      const facts = raidSiegeFacts(b);
      const siege = siegeFromRaid(b);
      drawSiegeBanner(ctx, w, y + 256 + (cardH ? cardH + 8 : 0), siegeBannerLines(facts, siege));
      const dw = Math.min(340, pw - 44);
      button(ctx, spots, "raid-duel", w / 2 - dw / 2, y + ph - 96, dw, 40, `⚔ Confront ${b.plan.foe} (1v1)`, "#d9532b", hover, 16);
      const by = y + ph - 48;
      const nb = b.chapter < FORTRESS_COUNT - 1 ? 3 : 2;
      const bw = Math.min(150, (pw - 40 - (nb - 1) * 10) / nb);
      let bx = w / 2 - (nb * bw + (nb - 1) * 10) / 2;
      button(ctx, spots, "raid-map", bx, by, bw, 34, "Map", "#6d5a4a", hover, 13);
      bx += bw + 10;
      button(ctx, spots, "raid-again", bx, by, bw, 34, "Raid Again", "#3f8fd6", hover, 13);
      bx += bw + 10;
      if (nb === 3) button(ctx, spots, "raid-next-durg", bx, by, bw, 34, "Next Durg", "#4caf50", hover, 13);
    } else {
      const by = y + ph - 62;
      const bw = Math.min(150, (pw - 52) / 2);
      const bx = w / 2 - (2 * bw + 12) / 2;
      button(ctx, spots, "raid-map", bx, by, bw, 44, "Map", "#6d5a4a", hover);
      button(ctx, spots, "raid-again", bx + bw + 12, by, bw, 44, "Raid Again", "#3f8fd6", hover);
    }
  }

  /** The Durg map: ten fortresses along a road across a parchment Bharatavarsha; pick one and raid it. */
  private drawMap(
    ctx: CanvasRenderingContext2D, w: number, h: number, spots: Hotspot[], hover: { x: number; y: number }, time: number,
    p: RaidProgress, unlocked: number, account: AccountMeta,
  ): void {
    const lay = mapLayout(w, h);
    const { area, nodes, r, short } = lay;
    const ax = (fx: number) => area.x + fx * area.w;
    const ay = (fy: number) => area.y + fy * area.h;
    // Taps that miss everything else land here, not on the hidden fortress.
    spots.push({ id: "raid-map-bg", x: 0, y: 0, w, h });

    // Parchment, darkened at the edges, inside a double ruled frame.
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#ecd9ab");
    bg.addColorStop(1, "#d8ba80");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
    vg.addColorStop(0, "rgba(120, 75, 30, 0)");
    vg.addColorStop(1, "rgba(110, 62, 22, 0.42)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      // Fixed speckles so the paper has grain without flicker.
      const sx = ((i * 7919) % 1000) / 1000 * w;
      const sy = ((i * 4513 + 300) % 1000) / 1000 * h;
      ctx.fillStyle = i % 3 ? "rgba(120, 80, 40, 0.08)" : "rgba(255, 250, 230, 0.18)";
      ctx.beginPath();
      ctx.arc(sx, sy, 2 + (i % 5) * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(92, 54, 24, 0.75)";
    ctx.lineWidth = 3;
    ctx.strokeRect(7, 7, w - 14, h - 14);
    ctx.lineWidth = 1.2;
    ctx.strokeRect(12, 12, w - 24, h - 24);

    // The river, from the hills in the north down through the plain.
    ctx.lineCap = "round";
    const river = () => {
      ctx.beginPath();
      ctx.moveTo(ax(0.5), 12);
      ctx.bezierCurveTo(ax(0.3), ay(0.3), ax(0.62), ay(0.55), ax(0.45), h - 12);
    };
    river();
    ctx.strokeStyle = "rgba(70, 110, 120, 0.5)";
    ctx.lineWidth = r * 0.75;
    ctx.stroke();
    river();
    ctx.strokeStyle = "#86bfcc";
    ctx.lineWidth = r * 0.55;
    ctx.stroke();
    river();
    ctx.strokeStyle = "rgba(220, 245, 250, 0.55)";
    ctx.lineWidth = r * 0.12;
    ctx.setLineDash([r * 0.5, r * 0.7]);
    ctx.lineDashOffset = -time * 14;
    ctx.stroke();
    ctx.setLineDash([]);

    // Hills and groves, set where no durg stands.
    const hills: [number, number, number][] = [[0.03, 0.45, 1], [0.9, 0.02, 1.2], [0.98, 0.18, 0.9], [0.74, 0.86, 1], [0.27, 0.92, 0.8]];
    for (const [fx, fy, s] of hills) {
      for (let j = 0; j < 3; j++) {
        const hx = ax(fx) + (j - 1) * r * 0.9 * s;
        const hy = ay(fy) + (j === 1 ? 0 : r * 0.25);
        const hh = r * (j === 1 ? 1.25 : 0.9) * s;
        ctx.beginPath();
        ctx.moveTo(hx - hh * 0.8, hy);
        ctx.lineTo(hx, hy - hh);
        ctx.lineTo(hx + hh * 0.8, hy);
        ctx.closePath();
        ctx.fillStyle = "#b99a68";
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(hx, hy - hh);
        ctx.lineTo(hx + hh * 0.8, hy);
        ctx.lineTo(hx + hh * 0.15, hy);
        ctx.closePath();
        ctx.fillStyle = "rgba(90, 60, 30, 0.25)";
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(hx - hh * 0.8, hy);
        ctx.lineTo(hx, hy - hh);
        ctx.lineTo(hx + hh * 0.8, hy);
        ctx.strokeStyle = "rgba(80, 50, 22, 0.7)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    const groves: [number, number][] = [[0.3, 0.7], [0.55, 0.3], [0.05, 0.1], [0.83, 0.6], [0.72, 0.38], [0.44, 0.07]];
    for (const [fx, fy] of groves) {
      for (let j = 0; j < 4; j++) {
        const tx = ax(fx) + ((j * 37) % 5 - 2) * r * 0.32;
        const ty = ay(fy) + ((j * 23) % 3 - 1) * r * 0.25;
        ctx.beginPath();
        ctx.arc(tx, ty, r * 0.26, 0, Math.PI * 2);
        ctx.fillStyle = j % 2 ? "#7f9a52" : "#6f8c48";
        ctx.fill();
        ctx.strokeStyle = "rgba(60, 45, 20, 0.6)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    // The road: faded where it is not yet open, red-brown up to the next durg.
    const seg = (i: number) => {
      const a = nodes[i];
      const c = nodes[i + 1];
      const mx = (a.x + c.x) / 2;
      const my = (a.y + c.y) / 2;
      const dx = c.x - a.x;
      const dy = c.y - a.y;
      const bend = (i % 2 ? 0.16 : -0.16);
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx - dy * bend, my + dx * bend, c.x, c.y);
    };
    for (let i = 0; i < nodes.length - 1; i++) {
      const open = i + 1 <= unlocked;
      ctx.beginPath();
      seg(i);
      ctx.strokeStyle = open ? "rgba(120, 70, 30, 0.35)" : "rgba(120, 80, 40, 0.18)";
      ctx.lineWidth = r * 0.42;
      ctx.stroke();
      ctx.beginPath();
      seg(i);
      ctx.strokeStyle = open ? "#a3412a" : "rgba(110, 72, 36, 0.55)";
      ctx.lineWidth = open ? 3.2 : 2.2;
      ctx.setLineDash(open ? [9, 6] : [4, 7]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.lineCap = "butt";

    // The durgs.
    nodes.forEach((n, i) => {
      const info = durgInfo(i);
      const locked = i > unlocked;
      const stars = p.stars[i] ?? 0;
      const sel = i === this.mapSel;
      spots.push({ id: `raid-map-node-${i}`, x: n.x - r * 1.4, y: n.y - r * 1.7, w: r * 2.8, h: r * 3.1 });
      if (sel) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 4);
        ctx.beginPath();
        ctx.ellipse(n.x, n.y + r * 0.3, r * 1.55, r * 0.62, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 214, 74, ${0.3 + pulse * 0.25})`;
        ctx.fill();
        ctx.strokeStyle = "#ffd24a";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      ctx.globalAlpha = locked ? 0.6 : 1;
      this.drawMapFort(ctx, n.x, n.y, r, locked ? "#a39c90" : info.color, locked ? "#cfc8bb" : info.trim, locked, stars > 0, time + i, bannerTint(account));
      ctx.globalAlpha = 1;
      // Number badge.
      const bx = n.x - r * 1.05;
      const by = n.y - r * 1.15;
      ctx.beginPath();
      ctx.arc(bx, by, r * 0.38, 0, Math.PI * 2);
      ctx.fillStyle = locked ? "#7d746a" : stars > 0 ? "#3e9b4f" : "#c9542a";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      chunkyText(ctx, `${i + 1}`, bx, by + 1, Math.max(10, r * 0.44), "#fffaf0");
      // Name and stars under the durg.
      const ny = n.y + r * 0.72;
      chunkyText(ctx, info.foe, n.x, ny, Math.max(10, Math.min(14, r * 0.5)), locked ? "#d8d0c4" : "#fff2c8", FONT, 800);
      // Stars on a dark pill so empty and earned read apart on the paper.
      const sr = Math.max(6, r * 0.27);
      ctx.beginPath();
      ctx.roundRect(n.x - sr * 3.6, ny + r * 0.6 - sr * 1.2, sr * 7.2, sr * 2.4, sr * 1.2);
      ctx.fillStyle = "rgba(40, 24, 12, 0.55)";
      ctx.fill();
      for (let s = 0; s < 3; s++) star(ctx, n.x + (s - 1) * sr * 2.3, ny + r * 0.6, sr, stars > s);
      if (p.duelsWon?.[i]) {
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        chunkyText(ctx, "⚔", n.x + r * 1.05, n.y - r * 1.15, Math.max(12, r * 0.5), "#ffd24a");
      }
      if (locked) {
        // A padlock over a durg that is not yet open.
        const lx = n.x;
        const ly = n.y - r * 0.35;
        ctx.beginPath();
        ctx.arc(lx, ly - r * 0.18, r * 0.2, Math.PI, 0);
        ctx.strokeStyle = "#4a4038";
        ctx.lineWidth = r * 0.09;
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(lx - r * 0.3, ly - r * 0.18, r * 0.6, r * 0.45, 3);
        ctx.fillStyle = "#c9a54a";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = INK;
        ctx.stroke();
      }
      if (i === unlocked && stars === 0) {
        // The next durg to take: a bobbing arrow.
        const bob = Math.abs(Math.sin(time * 4.5)) * 7;
        const tx = n.x;
        const ty = n.y - r * 1.75 - bob;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx - 10, ty - 12);
        ctx.lineTo(tx - 4, ty - 12);
        ctx.lineTo(tx - 4, ty - 24);
        ctx.lineTo(tx + 4, ty - 24);
        ctx.lineTo(tx + 4, ty - 12);
        ctx.lineTo(tx + 10, ty - 12);
        ctx.closePath();
        ctx.fillStyle = "#ffd84a";
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = INK;
        ctx.stroke();
      }
    });

    // Header: back, title with the star count, treasury and the Armoury.
    button(ctx, spots, "raid-map-back", 20, short ? 8 : 16, short ? 70 : 84, short ? 30 : 34, "Back", "#6d5a4a", hover, short ? 13 : 15);
    const daily = dailyModifier();
    const dailyChap = dailyChapter(unlocked);
    button(ctx, spots, "raid-map-daily", short ? 96 : 112, short ? 8 : 16, short ? 108 : 128, short ? 30 : 34, "Daily Durg", "#c9542a", hover, short ? 12 : 14);
    const total = p.stars.reduce((a, s) => a + s, 0);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const ty = short ? 23 : 32;
    chunkyText(ctx, "The Ten Durgs", w / 2, ty, short ? 20 : 30, "#ffe39a", DISPLAY);
    if (!short) chunkyText(ctx, `Daily: Durg ${dailyChap + 1}  ·  ${daily.name}`, w / 2, ty + 26, 12, "#f3e2bd", DISPLAY, 700);
    const ab = short ? 88 : 108;
    const tb = short ? 84 : 104;
    button(ctx, spots, "raid-map-treasury", w - 20 - ab - 8 - tb, short ? 8 : 16, tb, short ? 30 : 34, "Treasury", "#b8860b", hover, short ? 12 : 14);
    button(ctx, spots, "raid-map-armoury", w - 20 - ab, short ? 8 : 16, ab, short ? 30 : 34, "Armoury", "#7a3fc0", hover, short ? 13 : 15);
    drawRenownHud(ctx, account, w / 2, short ? 42 : 78, short ? 180 : 260, short);
    const objective = campaignObjectiveFor(account, profile().ladderCleared, p.stars, claimed(dailyMilestone(utcDaySeed()), account));
    drawNextObjectiveCard(ctx, spots, objective, Math.max(16, w / 2 - 210), short ? 70 : 116, Math.min(420, w - 32), short ? 24 : 36, true);
    // Treasury and stars, to the left of the Armoury.
    const coin = (cx: number, cy: number, c: string) => {
      ctx.beginPath();
      ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = INK;
      ctx.stroke();
    };
    const ry = short ? 23 : 33;
    let rx = w - 20 - ab - 8 - tb - 12;
    ctx.textAlign = "right";
    chunkyText(ctx, `${p.grain}`, rx, ry, 14, "#fff8e8");
    rx -= ctx.measureText(`${p.grain}`).width + 12;
    coin(rx, ry, "#e8dcae");
    rx -= 16;
    chunkyText(ctx, `${p.gold}`, rx, ry, 14, "#fff2c0");
    rx -= ctx.measureText(`${p.gold}`).width + 12;
    coin(rx, ry, "#ffd24a");
    rx -= 22;
    chunkyText(ctx, `${total}/${FORTRESS_COUNT * 3}`, rx, ry, 14, "#ffe39a");
    rx -= ctx.measureText(`${total}/${FORTRESS_COUNT * 3}`).width + 12;
    star(ctx, rx, ry, 8, true);
    if (this.mapNote) {
      ctx.globalAlpha = Math.min(1, this.mapNote.t / 0.4);
      ctx.textAlign = "center";
      chunkyText(ctx, this.mapNote.text, w / 2, lay.card.y - (short ? 12 : 16), short ? 13 : 15, "#ffb38a");
      ctx.globalAlpha = 1;
    }

    this.drawMapCard(ctx, lay, spots, hover, p);
  }

  /** A little fort for the map: walls with rounded merlons, a domed keep, and a saffron flag once taken. */
  private drawMapFort(
    ctx: CanvasRenderingContext2D, x: number, y: number, r: number, dome: string, trim: string, locked: boolean, taken: boolean, t: number, flag = "#ff9a1f",
  ): void {
    const stone = locked ? "#b8b0a2" : "#e2c28a";
    const shade = locked ? "#958d80" : "#b8925a";
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.3, r * 1.2, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(70, 40, 15, 0.3)";
    ctx.fill();
    // Keep behind the curtain wall.
    ctx.beginPath();
    ctx.rect(x - r * 0.42, y - r * 1.0, r * 0.84, r * 0.7);
    ctx.fillStyle = stone;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y - r * 1.0, r * 0.42, Math.PI, 0);
    ctx.closePath();
    ctx.fillStyle = dome;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y - r * 1.48, r * 0.09, 0, Math.PI * 2);
    ctx.fillStyle = trim;
    ctx.fill();
    ctx.stroke();
    // Curtain wall: two faces and rounded kangura merlons.
    ctx.beginPath();
    ctx.rect(x - r, y - r * 0.45, r, r * 0.75);
    ctx.fillStyle = stone;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.rect(x, y - r * 0.45, r, r * 0.75);
    ctx.fillStyle = shade;
    ctx.fill();
    ctx.stroke();
    for (let m = 0; m < 5; m++) {
      const mx = x - r * 0.8 + m * r * 0.4;
      ctx.beginPath();
      ctx.moveTo(mx - r * 0.13, y - r * 0.45);
      ctx.arc(mx, y - r * 0.52, r * 0.13, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = m < 3 ? stone : shade;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    // Gate.
    ctx.beginPath();
    ctx.moveTo(x - r * 0.2, y + r * 0.3);
    ctx.lineTo(x - r * 0.2, y - r * 0.05);
    ctx.arc(x, y - r * 0.05, r * 0.2, Math.PI, 0);
    ctx.lineTo(x + r * 0.2, y + r * 0.3);
    ctx.closePath();
    ctx.fillStyle = "#4f2a18";
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (taken) {
      const px = x + r * 0.62;
      const py = y - r * 0.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px, py - r * 1.05);
      ctx.strokeStyle = "#3a2414";
      ctx.lineWidth = 2;
      ctx.stroke();
      const wave = Math.sin(t * 5) * r * 0.06;
      ctx.beginPath();
      ctx.moveTo(px, py - r * 1.05);
      ctx.lineTo(px + r * 0.5, py - r * 0.92 + wave);
      ctx.lineTo(px, py - r * 0.72);
      ctx.closePath();
      ctx.fillStyle = flag;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = INK;
      ctx.stroke();
    }
  }

  /** The card for the picked durg: its commander, the loot inside, best stars, and the Raid button. */
  private drawMapCard(ctx: CanvasRenderingContext2D, lay: MapLayout, spots: Hotspot[], hover: { x: number; y: number }, p: RaidProgress): void {
    const { card, short } = lay;
    const i = this.mapSel;
    const info = durgInfo(i);
    const best = p.stars[i] ?? 0;
    panel(ctx, card.x, card.y, card.w, card.h, 14, "rgba(52, 32, 20, 0.95)");
    spots.push({ id: "raid-map-card", x: card.x, y: card.y, w: card.w, h: card.h });
    const bw = short ? 110 : 140;
    const bh = short ? 40 : 50;
    const remixW = best > 0 ? (short ? 72 : 86) : 0;
    button(ctx, spots, "raid-map-go", card.x + card.w - bw - 12, card.y + (card.h - bh) / 2, bw, bh, best > 0 ? "Raid Again" : "Raid!", "#4caf50", hover, short ? 15 : 18);
    if (best > 0) {
      button(ctx, spots, "raid-map-remix", card.x + card.w - bw - remixW - 20, card.y + (card.h - bh) / 2, remixW, bh, this.remix ? "Remix On" : "Remix", this.remix ? "#d9532b" : "#6d5a4a", hover, short ? 12 : 14);
    }
    const tx = card.x + 16;
    const maxW = card.w - bw - remixW - 48;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const title = `${i + 1}. ${info.name}`;
    const ts = short ? 16 : 21;
    const titleY = card.y + (short ? 16 : 24);
    chunkyText(ctx, title, tx, titleY, ts, "#ffe39a", DISPLAY);
    const sx = tx + ctx.measureText(title).width + 18;
    if (sx + 60 < card.x + card.w - bw - 20) for (let s = 0; s < 3; s++) star(ctx, sx + s * 22, titleY, short ? 8 : 10, best > s);
    // Unified Durgashastra archetype tag (matches the scout panel).
    const arch = ARCHETYPES[info.archetype];
    const tagY = card.y + (short ? 37 : 50);
    const tagS = short ? 10 : 12;
    ctx.font = `800 ${tagS}px ${FONT}`;
    const tagW = ctx.measureText(arch.name.toUpperCase()).width + 16;
    const tagH = tagS + 9;
    ctx.beginPath();
    ctx.roundRect(tx, tagY - tagH / 2, tagW, tagH, tagH / 2);
    ctx.fillStyle = arch.color;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = INK;
    ctx.stroke();
    chunkyText(ctx, arch.name.toUpperCase(), tx + 8, tagY + 1, tagS, "#2a160c", FONT, 800);
    {
      const full = `${info.epithet}  ·  ${arch.rule}`;
      const room = maxW - tagW - 10;
      let text = full;
      ctx.font = `italic 600 ${short ? 11 : 13}px ${FONT}`;
      while (text.length > 8 && ctx.measureText(text).width > room) text = text.slice(0, -2);
      if (text !== full) text = text.trimEnd() + "…";
      ctx.lineWidth = 3;
      ctx.strokeStyle = INK;
      ctx.lineJoin = "round";
      ctx.strokeText(text, tx + tagW + 10, tagY + 1);
      ctx.fillStyle = "#f3d9a8";
      ctx.fillText(text, tx + tagW + 10, tagY + 1);
    }
    const lines = short
      ? [`${info.foe}: ${info.ability}  ·  Loot up to ${info.gold} gold, ${info.grain} grain`]
      : [`Commander ${info.foe}  ·  ${info.ability}`, `Loot up to ${info.gold} gold  ·  ${info.grain} grain  ·  ${info.defenses} defences`];
    lines.forEach((line, li) => {
      let text = line;
      ctx.font = `600 ${short ? 11 : 13}px ${FONT}`;
      while (text.length > 8 && ctx.measureText(text).width > maxW) text = text.slice(0, -2);
      if (text !== line) text = text.trimEnd() + "…";
      chunkyText(ctx, text, tx, card.y + (short ? 58 : 76 + li * 22), short ? 11 : 13, li ? "#e8d8bc" : "#f8ecd4", FONT, 600);
    });
  }
}

/** Lateral rank of a Sahasra-Dhanush shaft inside a simultaneous volley, else 0. */
function volleyFan2d(s: Shot, shots: Shot[]): number {
  if (s.kind !== "arrow") return 0;
  const pack = shots.filter((o) => o.kind === "arrow" && Math.abs(o.x0 - s.x0) < 0.2 && Math.abs(o.y0 - s.y0) < 0.2 && Math.abs(o.t - s.t) < 0.12);
  if (pack.length < 4) return 0;
  pack.sort((a, b) => a.id - b.id);
  return pack.findIndex((o) => o.id === s.id) - (pack.length - 1) / 2;
}
