/**
 * ASTRA — Vyuha Warfare Rendering-Independent Simulation Engine (Spec v1.0)
 * World coordinates:
 *   x in [-1, 1]   (left flank -> center -> right flank)
 *   z in [0, 1]    (0.06 = Opponent Commander *(Opp), 0.94 = Player Commander *(You))
 *   y >= 0         (true 3D elevation for arcing arrows & Astras: P(t)=(1-t)A+tB+4h*t*(1-t)*zhat)
 */
import { LADDER } from "../ai/roster";
import { countersFor, isSupremeAstra, resolveClash } from "../astras/clash";
import type { AstraId } from "../engine/types";
import {
  COMMANDER_ASTRAS,
  COMMANDER_SHIELDS,
  REGIMENT_BY_ID,
  REGIMENTS,
  VYUHAS,
  unlockedRegiments,
  type RegimentDef,
  type ShieldTool,
  type VyuhaAstraTool,
  type VyuhaBonuses,
  type VyuhaDef,
} from "./catalog";

export type VyuhaSide = "player" | "enemy";
export type VyuhaStage = "setup" | "battle" | "victory" | "defeat";
export type CommanderMode = "DEPLOY" | "ASTRA" | "SHIELD" | "INTERCEPT";

export interface VyuhaUnit {
  id: number;
  side: VyuhaSide;
  def: RegimentDef;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  attackCd: number;
  hitFlash: number;
  slowTimer: number;
  walkPhase: number;
  facingZ: -1 | 1;
  isAnchor: boolean;
  anchorIndex: number;
}

export interface VyuhaBolt {
  id: number;
  side: VyuhaSide;
  sx: number;
  sz: number;
  tx: number;
  tz: number;
  t: number;
  dur: number;
  damage: number;
  splash: number;
  color: string;
}

export interface VyuhaAstraFlight {
  id: number;
  side: VyuhaSide;
  astra: AstraId;
  sx: number;
  sz: number;
  tx: number;
  tz: number;
  t: number;
  dur: number;
  peakY: number;
  damage: number;
  radius: number;
  color: string;
  alive: boolean;
}

export interface VyuhaShield {
  id: number;
  side: VyuhaSide;
  x: number;
  z: number;
  radius: number;
  hp: number;
  maxHp: number;
  absorbPct: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface VyuhaEvent {
  type: "vfx" | "callout";
  x: number;
  y: number;
  z: number;
  astra?: AstraId;
  supreme?: boolean;
  scale?: number;
  text?: string;
  color?: string;
}

export interface CommanderState {
  side: VyuhaSide;
  name: string;
  title: string;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  /** Command Points (0..10) strictly for deploying regiments. */
  cp: number;
  maxCp: number;
  cpRate: number;
  /** Tapas (0..100) strictly for Commander Astras & Defensive Shields. */
  tapas: number;
  maxTapas: number;
  tapasRate: number;
  /** Formation integrity (0..100) derived from designated Vyuha anchors. */
  integrity: number;
  formationBrokenAnnounced: boolean;
  hitFlash: number;
}

const STORAGE_KEY = "astra_vyuha_v1";
const MAX_ACTIVE_UNITS = 60;
const BATTLE_DURATION = 240; // 4 minutes

export function loadVyuhaProgress(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return 0;
    const parsed = JSON.parse(raw) as { unlockedChapter?: number };
    return Math.max(0, Math.min(LADDER.length - 1, Number(parsed.unlockedChapter ?? 0)));
  } catch {
    return 0;
  }
}

export function saveVyuhaProgress(unlockedChapter: number): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ unlockedChapter }));
  } catch {
    // ignore in private mode / tests
  }
}

export function integrityScale(integrity: number): number {
  if (integrity >= 80) return 1.0;
  if (integrity >= 50) return 0.5;
  if (integrity >= 1) return 0.25;
  return 0.0;
}

export function integrityStatus(integrity: number): "PERFECT" | "DAMAGED" | "CRITICAL" | "BROKEN" {
  if (integrity >= 80) return "PERFECT";
  if (integrity >= 50) return "DAMAGED";
  if (integrity >= 1) return "CRITICAL";
  return "BROKEN";
}

export class VyuhaBattle {
  stage: VyuhaStage = "setup";
  chapter = 0;
  unlockedChapter = 0;
  playerVyuhaIndex = 0;
  enemyVyuhaIndex = 1;
  time = 0;
  timeLeft = BATTLE_DURATION;

  mode: CommanderMode = "DEPLOY";
  selectedHandIndex = 0;
  selectedAstraId: AstraId = "agni";
  selectedShieldId: ShieldTool["id"] = "kavacha_dome";

  player!: CommanderState;
  enemy!: CommanderState;
  units: VyuhaUnit[] = [];
  bolts: VyuhaBolt[] = [];
  astras: VyuhaAstraFlight[] = [];
  shields: VyuhaShield[] = [];
  events: VyuhaEvent[] = [];

  /** 5-card selectable battle deck (cycles from unlocked regiments). */
  hand: string[] = [];
  deckQueue: string[] = [];

  private nextId = 1;
  private aiSpawnCd = 2.8;
  private aiAstraCd = 7.0;
  private aiShieldCd = 5.5;

  constructor(chapter = 0, unlockedChapter?: number) {
    this.unlockedChapter = unlockedChapter ?? loadVyuhaProgress();
    this.setup(Math.max(0, Math.min(LADDER.length - 1, chapter)));
  }

  get playerVyuha(): VyuhaDef {
    return VYUHAS[this.playerVyuhaIndex % VYUHAS.length];
  }

  get enemyVyuha(): VyuhaDef {
    return VYUHAS[this.enemyVyuhaIndex % VYUHAS.length];
  }

  /** Returns an active incoming enemy Astra that the player can intercept mid-air, if any. */
  get incomingEnemyAstra(): VyuhaAstraFlight | null {
    for (const a of this.astras) {
      if (a.alive && a.side === "enemy" && a.t < a.dur * 0.85) return a;
    }
    return null;
  }

  /** Effective formation bonuses scaled by current anchor integrity (0..100). */
  effectiveBonuses(side: VyuhaSide): VyuhaBonuses {
    const cmd = side === "player" ? this.player : this.enemy;
    const base = (side === "player" ? this.playerVyuha : this.enemyVyuha).bonuses;
    const s = integrityScale(cmd.integrity);
    return {
      damageMul: 1 + (base.damageMul - 1) * s,
      defenseMul: 1 + (base.defenseMul - 1) * s,
      speedMul: 1 + (base.speedMul - 1) * s,
      rangeMul: 1 + (base.rangeMul - 1) * s,
      splashResist: base.splashResist * s,
    };
  }

  setup(chapter: number, vyuhaIdx = this.playerVyuhaIndex): void {
    this.chapter = Math.max(0, Math.min(LADDER.length - 1, chapter));
    this.playerVyuhaIndex = ((vyuhaIdx % VYUHAS.length) + VYUHAS.length) % VYUHAS.length;
    this.enemyVyuhaIndex = (this.chapter + 1) % VYUHAS.length;
    this.stage = "setup";
    this.time = 0;
    this.timeLeft = BATTLE_DURATION;
    this.mode = "DEPLOY";
    this.selectedHandIndex = 0;
    this.selectedAstraId = "agni";
    this.selectedShieldId = "kavacha_dome";
    this.units = [];
    this.bolts = [];
    this.astras = [];
    this.shields = [];
    this.events = [];

    const foe = LADDER[this.chapter];
    const enemyHp = 550 + this.chapter * 110;
    const playerHp = 680 + this.unlockedChapter * 45;
    this.player = {
      side: "player",
      name: "Arjuna",
      title: "Commander · Pandava Sena",
      x: 0,
      z: 0.94,
      hp: playerHp,
      maxHp: playerHp,
      cp: 5,
      maxCp: 10,
      cpRate: 1 / 2.5, // 1 CP every 2.5s per spec
      tapas: 45,
      maxTapas: 100,
      tapasRate: 3.6,
      integrity: 100,
      formationBrokenAnnounced: false,
      hitFlash: 0,
    };
    this.enemy = {
      side: "enemy",
      name: foe.name,
      title: foe.title,
      x: 0,
      z: 0.06,
      hp: enemyHp,
      maxHp: enemyHp,
      cp: 5,
      maxCp: 10,
      cpRate: 0.34 + this.chapter * 0.025,
      tapas: 40,
      maxTapas: 100,
      tapasRate: 2.8 + this.chapter * 0.22,
      integrity: 100,
      formationBrokenAnnounced: false,
      hitFlash: 0,
    };

    // Build 5-card battle deck from unlocked regiments.
    const pool = unlockedRegiments(Math.max(this.unlockedChapter, this.chapter));
    const ids = pool.map((r) => r.id);
    this.hand = ids.slice(0, Math.min(5, ids.length));
    this.deckQueue = ids.slice(this.hand.length);

    this.spawnVyuha("player", this.playerVyuha, Math.max(this.unlockedChapter, 0));
    this.spawnVyuha("enemy", this.enemyVyuha, this.chapter);
    this.recomputeIntegrity("player");
    this.recomputeIntegrity("enemy");

    this.aiSpawnCd = 2.6;
    this.aiAstraCd = 7.2;
    this.aiShieldCd = 5.0;
  }

  startBattle(): void {
    if (this.stage !== "setup") return;
    this.stage = "battle";
    this.pushEvent({
      type: "callout",
      x: 0,
      y: 0.16,
      z: 0.5,
      text: `${this.playerVyuha.name.toUpperCase()}  vs  ${this.enemyVyuha.name.toUpperCase()}`,
      color: "#ffd878",
    });
  }

  private upgradeSlotRegiment(baseId: string, tier: number): RegimentDef {
    const base = REGIMENT_BY_ID[baseId] ?? REGIMENTS[0];
    const candidates = REGIMENTS.filter((r) => r.cls === base.cls && r.unlockChapter <= tier);
    if (candidates.length === 0) return base;
    return candidates[Math.min(candidates.length - 1, Math.floor(tier / 3))];
  }

  private spawnVyuha(side: VyuhaSide, vyuha: VyuhaDef, tier: number): void {
    let anchorIdx = 0;
    for (const slot of vyuha.slots) {
      const def = this.upgradeSlotRegiment(slot.regimentId, tier);
      const z = side === "player" ? 0.94 - slot.depth : 0.06 + slot.depth;
      const x = side === "player" ? slot.x : -slot.x;
      const isAnchor = Boolean(slot.anchor);
      this.spawnUnit(side, def, x, z, isAnchor, isAnchor ? anchorIdx++ : -1);
    }
  }

  spawnUnit(
    side: VyuhaSide,
    def: RegimentDef,
    x: number,
    z: number,
    isAnchor = false,
    anchorIndex = -1
  ): VyuhaUnit {
    const u: VyuhaUnit = {
      id: this.nextId++,
      side,
      def,
      x: Math.max(-0.88, Math.min(0.88, x)),
      z: Math.max(0.1, Math.min(0.9, z)),
      hp: def.hp,
      maxHp: def.hp,
      attackCd: Math.random() * 0.35,
      hitFlash: 0,
      slowTimer: 0,
      walkPhase: Math.random() * Math.PI * 2,
      facingZ: side === "player" ? -1 : 1,
      isAnchor,
      anchorIndex,
    };
    this.units.push(u);
    return u;
  }

  /** Unified desktop + mobile action entry point when clicking/tapping on arena (x, z). */
  useToolAt(x: number, z: number): boolean {
    if (this.stage !== "battle") return false;
    const cx = Math.max(-0.88, Math.min(0.88, x));
    const cz = Math.max(0.06, Math.min(0.92, z));

    if (this.mode === "DEPLOY") {
      if (this.units.length >= MAX_ACTIVE_UNITS) return false;
      const regId = this.hand[this.selectedHandIndex];
      const def = REGIMENT_BY_ID[regId];
      if (!def || this.player.cp < def.cost) return false;
      const deployZ = Math.max(0.52, Math.min(0.88, cz));
      this.player.cp -= def.cost;

      // Check if deploying near a vacant Vyuha anchor slot to restore integrity!
      const anchorSlot = this.findVacantAnchorSlot("player", cx, deployZ);
      this.spawnUnit("player", def, cx, deployZ, anchorSlot >= 0, anchorSlot);
      if (anchorSlot >= 0) {
        this.recomputeIntegrity("player");
        this.pushEvent({
          type: "callout",
          x: cx,
          y: 0.12,
          z: deployZ,
          text: `ANCHOR RESTORED · ${Math.round(this.player.integrity)}%`,
          color: "#9ef0c8",
        });
      }
      if (this.deckQueue.length > 0) {
        const nextCard = this.deckQueue.shift()!;
        this.deckQueue.push(regId);
        this.hand[this.selectedHandIndex] = nextCard;
      }
      return true;
    }

    if (this.mode === "ASTRA" || this.mode === "INTERCEPT") {
      const ok = this.launchAstra("player", this.selectedAstraId, cx, cz);
      if (ok && this.mode === "INTERCEPT") this.mode = "DEPLOY";
      return ok;
    }

    if (this.mode === "SHIELD") {
      return this.deployShield("player", this.selectedShieldId, cx, cz);
    }

    return false;
  }

  /** Priority mid-air interception: fires a true counter Astra aimed directly at the incoming enemy Astra. */
  quickIntercept(): boolean {
    const inc = this.incomingEnemyAstra;
    if (!inc) return false;
    const trueCounters = countersFor(inc.astra);
    const chosen =
      COMMANDER_ASTRAS.find((a) => trueCounters.includes(a.id) && this.player.tapas >= a.tapasCost) ??
      COMMANDER_ASTRAS.find((a) => a.id === inc.astra && this.player.tapas >= a.tapasCost) ??
      COMMANDER_ASTRAS.find((a) => this.player.tapas >= a.tapasCost);
    if (!chosen) return false;
    const pos = VyuhaBattle.astraPos(inc);
    return this.launchAstra("player", chosen.id, pos.x, pos.z, 0.55);
  }

  launchAstra(side: VyuhaSide, astraId: AstraId, tx: number, tz: number, customDur?: number): boolean {
    const tool: VyuhaAstraTool | undefined = COMMANDER_ASTRAS.find((a) => a.id === astraId);
    if (!tool) return false;
    const cmd = side === "player" ? this.player : this.enemy;
    if (cmd.tapas < tool.tapasCost) return false;
    cmd.tapas -= tool.tapasCost;
    this.astras.push({
      id: this.nextId++,
      side,
      astra: tool.id,
      sx: cmd.x,
      sz: cmd.z,
      tx: Math.max(-0.9, Math.min(0.9, tx)),
      tz: Math.max(0.05, Math.min(0.95, tz)),
      t: 0,
      dur: customDur ?? (tool.supreme ? 1.7 : 1.4),
      peakY: tool.supreme ? 0.58 : 0.44,
      damage: tool.damage,
      radius: tool.radius,
      color: tool.color,
      alive: true,
    });
    this.pushEvent({
      type: "callout",
      x: cmd.x,
      y: 0.14,
      z: cmd.z,
      text: `${tool.label.toUpperCase()}!`,
      color: tool.color,
    });
    return true;
  }

  deployShield(side: VyuhaSide, shieldId: ShieldTool["id"], x: number, z: number): boolean {
    const tool = COMMANDER_SHIELDS.find((s) => s.id === shieldId);
    if (!tool) return false;
    const cmd = side === "player" ? this.player : this.enemy;
    if (cmd.tapas < tool.tapasCost) return false;
    cmd.tapas -= tool.tapasCost;
    this.shields.push({
      id: this.nextId++,
      side,
      x: Math.max(-0.85, Math.min(0.85, x)),
      z: Math.max(0.06, Math.min(0.94, z)),
      radius: tool.radius,
      hp: tool.hp,
      maxHp: tool.hp,
      absorbPct: tool.absorbPct,
      life: tool.duration,
      maxLife: tool.duration,
      color: tool.color,
    });
    this.pushEvent({
      type: "callout",
      x,
      y: 0.12,
      z,
      text: tool.label.toUpperCase(),
      color: tool.color,
    });
    return true;
  }

  /** P(t) = (1-t)A + tB + 4h*t*(1-t)*zhat */
  static astraPos(a: VyuhaAstraFlight): { x: number; y: number; z: number } {
    const f = Math.max(0, Math.min(1, a.t / a.dur));
    return {
      x: a.sx + (a.tx - a.sx) * f,
      z: a.sz + (a.tz - a.sz) * f,
      y: 4 * a.peakY * f * (1 - f),
    };
  }

  consumeEvents(): VyuhaEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  private pushEvent(ev: VyuhaEvent): void {
    this.events.push(ev);
  }

  private findVacantAnchorSlot(side: VyuhaSide, x: number, z: number): number {
    const vyuha = side === "player" ? this.playerVyuha : this.enemyVyuha;
    const occupied = new Set(
      this.units.filter((u) => u.side === side && u.hp > 0 && u.isAnchor).map((u) => u.anchorIndex)
    );
    let idx = 0;
    for (const slot of vyuha.slots) {
      if (!slot.anchor) continue;
      if (!occupied.has(idx)) {
        const sx = side === "player" ? slot.x : -slot.x;
        const sz = side === "player" ? 0.94 - slot.depth : 0.06 + slot.depth;
        if (Math.hypot(sx - x, sz - z) <= 0.24) return idx;
      }
      idx++;
    }
    return -1;
  }

  private recomputeIntegrity(side: VyuhaSide): void {
    const cmd = side === "player" ? this.player : this.enemy;
    const vyuha = side === "player" ? this.playerVyuha : this.enemyVyuha;
    const totalAnchors = Math.max(1, vyuha.slots.filter((s) => s.anchor).length);
    const aliveAnchors = this.units.filter((u) => u.side === side && u.hp > 0 && u.isAnchor).length;
    const nextIntegrity = Math.round((aliveAnchors / totalAnchors) * 100);
    if (cmd.integrity > 0 && nextIntegrity === 0 && !cmd.formationBrokenAnnounced) {
      cmd.formationBrokenAnnounced = true;
      this.pushEvent({
        type: "callout",
        x: cmd.x,
        y: 0.16,
        z: side === "player" ? 0.72 : 0.28,
        text: `${vyuha.name.toUpperCase()} BROKEN!`,
        color: side === "player" ? "#ff7252" : "#ffd86b",
      });
    } else if (nextIntegrity > 0) {
      cmd.formationBrokenAnnounced = false;
    }
    cmd.integrity = nextIntegrity;
  }

  step(dt: number): void {
    this.time += dt;
    this.player.hitFlash = Math.max(0, this.player.hitFlash - dt * 3);
    this.enemy.hitFlash = Math.max(0, this.enemy.hitFlash - dt * 3);
    if (this.stage !== "battle") return;

    this.timeLeft = Math.max(0, this.timeLeft - dt);
    this.player.cp = Math.min(this.player.maxCp, this.player.cp + this.player.cpRate * dt);
    this.enemy.cp = Math.min(this.enemy.maxCp, this.enemy.cp + this.enemy.cpRate * dt);
    this.player.tapas = Math.min(this.player.maxTapas, this.player.tapas + this.player.tapasRate * dt);
    this.enemy.tapas = Math.min(this.enemy.maxTapas, this.enemy.tapas + this.enemy.tapasRate * dt);

    this.stepShields(dt);
    this.stepUnits(dt);
    this.stepBolts(dt);
    this.stepAstras(dt);
    this.stepEnemyAi(dt);

    if (this.enemy.hp <= 0 || (this.timeLeft <= 0 && this.player.hp >= this.enemy.hp)) {
      this.stage = "victory";
      if (this.chapter >= this.unlockedChapter && this.unlockedChapter < LADDER.length - 1) {
        this.unlockedChapter = this.chapter + 1;
        saveVyuhaProgress(this.unlockedChapter);
      }
      this.pushEvent({
        type: "vfx",
        x: this.enemy.x,
        y: 0.12,
        z: this.enemy.z,
        astra: "brahma",
        supreme: true,
        scale: 1.5,
      });
    } else if (this.player.hp <= 0 || (this.timeLeft <= 0 && this.player.hp < this.enemy.hp)) {
      this.stage = "defeat";
    }
  }

  private stepShields(dt: number): void {
    for (let i = this.shields.length - 1; i >= 0; i--) {
      const s = this.shields[i];
      s.life -= dt;
      if (s.life <= 0 || s.hp <= 0) this.shields.splice(i, 1);
    }
  }

  private stepUnits(dt: number): void {
    const playerBonus = this.effectiveBonuses("player");
    const enemyBonus = this.effectiveBonuses("enemy");

    // Healers
    for (const u of this.units) {
      u.hitFlash = Math.max(0, u.hitFlash - dt * 4);
      u.slowTimer = Math.max(0, u.slowTimer - dt);
      if (u.def.healPerSec) {
        const healMul = (u.side === "player" ? this.playerVyuha.id : this.enemyVyuha.id) === "padma"
          ? 1 + 0.2 * integrityScale((u.side === "player" ? this.player : this.enemy).integrity)
          : 1;
        for (const ally of this.units) {
          if (ally.side === u.side && ally.hp > 0 && ally.hp < ally.maxHp) {
            if (Math.hypot(ally.x - u.x, ally.z - u.z) <= 0.25) {
              ally.hp = Math.min(ally.maxHp, ally.hp + u.def.healPerSec * healMul * dt);
            }
          }
        }
      }
    }

    for (const u of this.units) {
      if (u.hp <= 0) continue;
      const myBonus = u.side === "player" ? playerBonus : enemyBonus;
      const foeBonus = u.side === "player" ? enemyBonus : playerBonus;
      const foeCmd = u.side === "player" ? this.enemy : this.player;

      let auraMul = 1;
      for (const ally of this.units) {
        if (ally.side === u.side && ally.def.speedAura && Math.hypot(ally.x - u.x, ally.z - u.z) <= 0.26) {
          auraMul = Math.max(auraMul, 1 + ally.def.speedAura);
        }
      }

      // Class-aware target selection (cavalry prefers archers/support, elephants prefer infantry/anchors)
      let target: VyuhaUnit | null = null;
      let bestScore = Infinity;
      let bestDist = Infinity;
      for (const other of this.units) {
        if (other.side === u.side || other.hp <= 0) continue;
        const d = Math.hypot(other.x - u.x, other.z - u.z);
        let bias = 1.0;
        if (u.def.strongVs && other.def.cls === u.def.strongVs) bias = 0.72;
        if (u.def.hardCounters?.includes(other.def.id)) bias = 0.65;
        const score = d * bias;
        if (score < bestScore) {
          bestScore = score;
          bestDist = d;
          target = other;
        }
      }

      const cmdDist = Math.hypot(foeCmd.x - u.x, foeCmd.z - u.z);
      const effRange = u.def.range * (u.def.cls === "archer" ? myBonus.rangeMul : 1);
      const attackCmd = !target || cmdDist < bestDist * 0.9 || cmdDist <= effRange;
      const tx = attackCmd ? foeCmd.x : target!.x;
      const tz = attackCmd ? foeCmd.z : target!.z;
      const dist = attackCmd ? cmdDist : bestDist;

      u.attackCd = Math.max(0, u.attackCd - dt * auraMul);
      if (dist <= effRange) {
        if (u.attackCd <= 0) {
          u.attackCd = 1 / u.def.attackRate;
          const baseDmg = u.def.damage * myBonus.damageMul;
          if (u.def.range >= 0.14) {
            this.bolts.push({
              id: this.nextId++,
              side: u.side,
              sx: u.x,
              sz: u.z,
              tx,
              tz,
              t: 0,
              dur: Math.max(0.22, dist * 1.35),
              damage: baseDmg,
              splash: u.def.splash,
              color: u.def.accent,
            });
          } else {
            if (attackCmd) {
              this.damageCommander(foeCmd, baseDmg);
            } else if (target) {
              const counterMul =
                u.def.hardCounters?.includes(target.def.id)
                  ? 1.85
                  : u.def.strongVs && target.def.cls === u.def.strongVs
                  ? 1.65
                  : 1.0;
              this.damageUnit(target, baseDmg * counterMul * foeBonus.defenseMul);
              if (u.def.slowOnHit) target.slowTimer = 2.0;
              if (u.def.splash > 0) {
                for (const other of this.units) {
                  if (other.side !== u.side && other.id !== target.id && other.hp > 0) {
                    if (Math.hypot(other.x - target.x, other.z - target.z) <= u.def.splash) {
                      this.damageUnit(other, baseDmg * 0.55 * foeBonus.defenseMul);
                    }
                  }
                }
              }
            }
          }
        }
      } else {
        const dx = tx - u.x;
        const dz = tz - u.z;
        const len = Math.hypot(dx, dz) || 1;
        let sepX = 0;
        let sepZ = 0;
        for (const ally of this.units) {
          if (ally.id === u.id || ally.side !== u.side || ally.hp <= 0) continue;
          const ox = u.x - ally.x;
          const oz = u.z - ally.z;
          const d = Math.hypot(ox, oz);
          if (d > 0.001 && d < 0.068) {
            const push = (0.068 - d) * 1.4;
            sepX += (ox / d) * push;
            sepZ += (oz / d) * push;
          }
        }
        const slowMul = u.slowTimer > 0 ? 0.55 : 1.0;
        const spd = u.def.speed * myBonus.speedMul * auraMul * slowMul;
        u.x = Math.max(-0.9, Math.min(0.9, u.x + ((dx / len) * spd + sepX) * dt));
        u.z = Math.max(0.08, Math.min(0.92, u.z + ((dz / len) * spd + sepZ) * dt));
        u.walkPhase += dt * (7 + spd * 35);
      }
    }

    let playerLostAnchor = false;
    let enemyLostAnchor = false;
    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      if (u.hp <= 0) {
        if (u.isAnchor) {
          if (u.side === "player") playerLostAnchor = true;
          else enemyLostAnchor = true;
        }
        // Defeating an enemy regiment awards Tapas to the opposing commander!
        const victor = u.side === "player" ? this.enemy : this.player;
        victor.tapas = Math.min(victor.maxTapas, victor.tapas + 6);
        this.units.splice(i, 1);
      }
    }
    if (playerLostAnchor) this.recomputeIntegrity("player");
    if (enemyLostAnchor) this.recomputeIntegrity("enemy");
  }

  private stepBolts(dt: number): void {
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.t += dt;
      if (b.t < b.dur) continue;
      this.bolts.splice(i, 1);

      const defSide: VyuhaSide = b.side === "player" ? "enemy" : "player";
      const shield = this.findShieldAt(defSide, b.tx, b.tz);
      if (shield) {
        shield.hp -= b.damage;
        continue;
      }

      const foeBonus = this.effectiveBonuses(defSide);
      const foeCmd = b.side === "player" ? this.enemy : this.player;
      const rad = Math.max(0.075, b.splash);
      let hitAny = false;
      for (const u of this.units) {
        if (u.side === b.side || u.hp <= 0) continue;
        if (Math.hypot(u.x - b.tx, u.z - b.tz) <= rad) {
          const resist = u.def.rangedResist ? 1 - u.def.rangedResist : 1;
          this.damageUnit(u, (hitAny ? b.damage * 0.6 : b.damage) * resist * foeBonus.defenseMul);
          hitAny = true;
          if (b.splash <= 0) break;
        }
      }
      if (!hitAny && Math.hypot(foeCmd.x - b.tx, foeCmd.z - b.tz) <= rad + 0.08) {
        this.damageCommander(foeCmd, b.damage);
      }
    }
  }

  private stepAstras(dt: number): void {
    for (const a of this.astras) {
      if (a.alive) a.t += dt;
    }

    // Genuine 3D mid-air Astra interception via ASTRA's authoritative resolveClash()!
    for (let i = 0; i < this.astras.length; i++) {
      const a = this.astras[i];
      if (!a.alive) continue;
      const pa = VyuhaBattle.astraPos(a);
      for (let j = i + 1; j < this.astras.length; j++) {
        const b = this.astras[j];
        if (!b.alive || a.side === b.side) continue;
        const pb = VyuhaBattle.astraPos(b);
        const dist = Math.hypot(pa.x - pb.x, (pa.z - pb.z) * 1.05, (pa.y - pb.y) * 0.85);
        if (dist <= 0.18) {
          const out = resolveClash(a.astra, b.astra, a.damage, b.damage);
          if (out.killA) a.alive = false;
          if (out.killB) b.alive = false;
          if (out.keepA !== undefined && a.alive) a.damage *= out.keepA;
          if (out.keepB !== undefined && b.alive) b.damage *= out.keepB;
          const sup = isSupremeAstra(a.astra) || isSupremeAstra(b.astra);
          this.pushEvent({
            type: "vfx",
            x: (pa.x + pb.x) * 0.5,
            y: (pa.y + pb.y) * 0.5,
            z: (pa.z + pb.z) * 0.5,
            astra: sup ? "brahma" : a.astra,
            supreme: sup,
            scale: sup ? 1.55 : 1.15,
          });
          this.pushEvent({
            type: "callout",
            x: (pa.x + pb.x) * 0.5,
            y: (pa.y + pb.y) * 0.5 + 0.07,
            z: (pa.z + pb.z) * 0.5,
            text: `MID-AIR CLASH · ${out.text}`,
            color: "#fff0b8",
          });
        }
      }
    }

    for (let i = this.astras.length - 1; i >= 0; i--) {
      const a = this.astras[i];
      if (!a.alive) {
        this.astras.splice(i, 1);
        continue;
      }
      if (a.t < a.dur) continue;
      this.astras.splice(i, 1);

      const sup = isSupremeAstra(a.astra);
      this.pushEvent({
        type: "vfx",
        x: a.tx,
        y: 0.05,
        z: a.tz,
        astra: a.astra,
        supreme: sup,
        scale: sup ? 1.55 : 1.15,
      });

      const defSide: VyuhaSide = a.side === "player" ? "enemy" : "player";
      const defBonus = this.effectiveBonuses(defSide);
      const shield = this.findShieldAt(defSide, a.tx, a.tz);
      let remaining = a.damage * (1 - defBonus.splashResist);
      if (shield) {
        const absorbed = Math.min(shield.hp, remaining * (sup ? 0.55 : shield.absorbPct));
        shield.hp -= absorbed;
        remaining = Math.max(0, remaining - absorbed);
        this.pushEvent({
          type: "callout",
          x: shield.x,
          y: 0.14,
          z: shield.z,
          text: remaining <= 1 ? "SHIELDED!" : `SHIELD ABSORBED ${Math.round(absorbed)}`,
          color: shield.color,
        });
      }
      if (remaining <= 1) continue;

      for (const u of this.units) {
        if (u.side === a.side || u.hp <= 0) continue;
        const d = Math.hypot(u.x - a.tx, u.z - a.tz);
        if (d <= a.radius) {
          this.damageUnit(u, remaining * (1 - 0.35 * (d / a.radius)));
        }
      }
      const foeCmd = a.side === "player" ? this.enemy : this.player;
      if (Math.hypot(foeCmd.x - a.tx, foeCmd.z - a.tz) <= a.radius + 0.1) {
        this.damageCommander(foeCmd, remaining * 0.65);
      }
    }
  }

  private stepEnemyAi(dt: number): void {
    this.aiSpawnCd -= dt;
    this.aiAstraCd -= dt;
    this.aiShieldCd -= dt;

    if (this.aiShieldCd <= 0 && this.enemy.tapas >= 35) {
      const incoming = this.astras.find((a) => a.alive && a.side === "player" && a.tz < 0.55 && a.t > 0.25);
      if (incoming && !this.findShieldAt("enemy", incoming.tx, incoming.tz)) {
        if (this.deployShield("enemy", "kavacha_dome", incoming.tx, incoming.tz)) {
          this.aiShieldCd = 10.5;
          return;
        }
      }
    }

    if (this.aiAstraCd <= 0 && this.enemy.tapas >= 35) {
      const playerUnits = this.units.filter((u) => u.side === "player" && u.hp > 0);
      const target = playerUnits[0];
      const tx = target ? target.x : this.player.x;
      const tz = target ? target.z : this.player.z;
      const pool: AstraId[] = this.chapter >= 4 ? ["agni", "varuna", "vayu", "indra", "vajra"] : ["agni", "varuna"];
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (this.launchAstra("enemy", pick, tx, tz)) {
        this.aiAstraCd = Math.max(6.5, 12.5 - this.chapter * 0.55);
        return;
      }
    }

    if (this.aiSpawnCd <= 0 && this.units.length < MAX_ACTIVE_UNITS) {
      const pool = unlockedRegiments(this.chapter);
      const affordable = pool.filter((r) => r.cost <= this.enemy.cp);
      if (affordable.length > 0) {
        const pick = affordable[Math.floor(Math.random() * affordable.length)];
        this.enemy.cp -= pick.cost;
        const laneX = (Math.random() - 0.5) * 1.25;
        const deployZ = 0.15 + Math.random() * 0.22;
        const anchorSlot = this.findVacantAnchorSlot("enemy", laneX, deployZ);
        this.spawnUnit("enemy", pick, laneX, deployZ, anchorSlot >= 0, anchorSlot);
        if (anchorSlot >= 0) this.recomputeIntegrity("enemy");
        this.aiSpawnCd = Math.max(2.2, 4.6 - this.chapter * 0.22);
      }
    }
  }

  private findShieldAt(side: VyuhaSide, x: number, z: number): VyuhaShield | null {
    for (const s of this.shields) {
      if (s.side === side && s.hp > 0 && Math.hypot(s.x - x, s.z - z) <= s.radius) return s;
    }
    return null;
  }

  private damageUnit(u: VyuhaUnit, amount: number): void {
    u.hp -= amount;
    u.hitFlash = 1;
  }

  private damageCommander(cmd: CommanderState, amount: number): void {
    cmd.hp -= amount;
    cmd.hitFlash = 1;
  }
}
