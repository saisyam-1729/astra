/**
 * ASTRA — Vyuha War: Fortress Raid. Rendering-independent simulation.
 *
 * The player scouts a foe's fortress, then deploys troops anywhere outside it. Troops pick targets
 * by their favourite (nearest building, defences, treasuries or walls), walk a tile path that goes
 * round walls when the detour is short and through them when it is not, and fight what they reach.
 * Towers, cannons and fire mortars shoot back. Astras are spells. Stars: 50% destroyed, palace
 * destroyed, 100% destroyed.
 */
import type { WarriorId } from "../engine/types";
import { emptyPresets, fitPreset, sanitizePresets, type ArmyPreset, type ArmyPresetSlots, type PresetFit } from "./armyPresets";
import {
  AGNEYA_TOTAL,
  AGNI_CHAIN_DAMAGE,
  AGNI_CHAIN_RADIUS,
  BRIDGE_BURN_DUR,
  BUILDINGS,
  GRID,
  INDRA_DAMAGE,
  JWALA_FIRE_DPS,
  JWALA_FIRE_SECONDS,
  KAVACHA_DAMAGE_MUL,
  MANDIR_HEAL_RADIUS,
  MANDIR_HEAL_RATE,
  MANTRIKA_HEX_SECONDS,
  NARAYANI_AURA_BOOST,
  NARAYANI_AURA_RADIUS,
  PARVATA_DAMAGE,
  PRATIBIMBA_DURATION,
  PRATIBIMBA_HP_FRAC,
  PRATIBIMBA_SPAWN_OFFSET,
  SPELLS,
  SPELL_ORDER,
  STAMBHA_RADIUS,
  STAMBHA_RECOIL,
  TROOPS,
  VARUNA_HEAL_PER_SEC,
  VARUNA_QUENCH_SECONDS,
  VAYAVYA_BOOST,
  VAYU_GUST_PUSH,
  defenseDamageMul,
  COMMANDER_ABILITY_CD,
  COMMANDER_GUARD,
  COMMANDER_LEASH,
  QUAKE_DAMAGE,
  QUAKE_RADIUS,
  RAGE_HEAL,
  RAGE_SECONDS,
  RAGE_SPEED,
  VOLLEY_DAMAGE,
  KANTAKA_RECOIL,
  SETU_BRIDGE_SIZE,
  SETU_CHANNEL_DUR,
  SETU_CHANNEL_SLACK,
  SETU_MOAT_REACH,
  SETU_RETRY_DUR,
  SYNERGY_BREACH_SPRINT_DUR,
  SYNERGY_BREACH_SPRINT_MUL,
  SYNERGY_BREACH_WINDOW,
  SYNERGY_CALLOUT_COOLDOWN,
  SYNERGY_MANTRA_AGNI_MUL,
  SYNERGY_ORDER,
  SYNERGY_SETU_VARUNA_HEAL,
  SYNERGY_SETU_VARUNA_HEAL_RADIUS,
  SYNERGY_SHUNYA_PEETHA_TAPAS,
  TERRAIN_BRIDGE,
  TERRAIN_FLAT,
  TERRAIN_MOAT,
  TRIGGER_CAPTURE_RADIUS,
  TRIGGER_CAPTURE_SECONDS,
  terrainSpeed,
  turretAstraFor,
  VOLLEY_RADIUS,
  baseLevels,
  commanderBounty,
  commanderFor,
  clampLevel,
  fortressPlan,
  heroFor,
  armyHousing,
  HOUSING,
  levelMul,
  upgradeCost,
  troopUnlocked,
  bonusObjective,
  FOCUS_FIRE_RADIUS,
  TERRAIN_SLOPE,
  TRAIT_ARJUNA_RANGE_MUL,
  TRAIT_ASHWATTHAMA_HEAL_PS,
  TRAIT_ASHWATTHAMA_PULSE_RADIUS,
  TRAIT_BHAGADATTA_WALL_MUL,
  TRAIT_BHISHMA_ASPD_MUL,
  TRAIT_BHISHMA_VOW_DUR,
  TRAIT_INDRAJIT_VEIL_DUR,
  TRAIT_INDRAJIT_VEIL_RADIUS,
  TRAIT_KARNA_AURA_RADIUS,
  TRAIT_KARNA_MELEE_RANGE,
  TRAIT_KARNA_TOWER_DMG_MUL,
  TRAIT_KUMBHAKARNA_KB_MUL,
  TRAIT_RAVANA_DEFENSE_TAPAS,
  type BuildingDef,
  type BuildingKind,
  type CommanderDef,
  type FortressPlan,
  type RaidHeroDef,
  type SpellId,
  type SynergyId,
  type TroopDef,
  type TroopId,
  type TroopLevels,
  type TurretAstra,
} from "./model";

export type RaidStage = "scout" | "battle" | "over";

/** Daily Durg / Remix battlefield twists. */
export type RaidModifier = "night" | "garuda" | "agni" | "open";

export const RAID_SECONDS = 180;
/** Extra path cost of walking through a wall tile instead of round it, in tiles. */
export const WALL_DETOUR = 9;

export interface Building {
  id: number;
  kind: BuildingKind;
  def: BuildingDef;
  x: number;
  y: number;
  size: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  cd: number;
  /** Screen-independent aim, radians in tile space; defences turn toward their target. */
  aim: number;
  /** Seconds since the last shot (drives recoil and muzzle flash). */
  sinceShot: number;
  hitFlash: number;
  goldLeft: number;
  grainLeft: number;
  /** What the building held at the start (its kind's store scaled for this durg). */
  goldMax: number;
  grainMax: number;
  /** Seconds remaining while extinguished by Varunastra (Agni Kund) or put to sleep by Sammohanastra. */
  quenchT?: number;
  sleepT?: number;
  /** Seconds remaining in collapse squash-down animation right after destruction. */
  collapseT?: number;
  /** Seconds remaining while wooden structure (Shivir / Anna Bhandar) is ablaze and spreading fire. */
  burnT?: number;
  /** Sankalpa Peetha capture state (0..1) and whether captured by attacking troops. */
  captureProgress?: number;
  captured?: boolean;
  /** Divya Astra loaded into an `astra_turret`. */
  turretAstra?: TurretAstra;
  /** Seconds remaining while hexed by a Mantrika (strips wards, silences Mandirs, slows defenses). */
  hexT?: number;
}

export interface Troop {
  id: number;
  def: TroopDef;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  cd: number;
  target: Building | null;
  wall: Building | null;
  path: { x: number; y: number }[];
  repathIn: number;
  attacking: boolean;
  /** Seconds since the last blow (drives the swing animation). */
  sinceBlow: number;
  facing: 1 | -1;
  walkPhase: number;
  hitFlash: number;
  boosted: boolean;
  spawnT: number;
  stall: number;
  stallD: number;
  /** Armoury level and the hit point / damage multiplier it gives. */
  level: number;
  power: number;
  /** True when this troop was deployed while a rally flag was active. */
  rally?: boolean;
  /** Present when this unit is the player's deployed Hero Warrior. */
  heroId?: WarriorId;
  heroDef?: RaidHeroDef;
  heroActiveT?: number;
  heroArmor?: number;
  icchaUsed?: boolean;
  cloakedT?: number;
  /** Divya-Astra Turret status timers: stun (Vajra), root (Naga-Pasha), slow (Somastra). */
  stunT?: number;
  rootT?: number;
  slowT?: number;
  /** True while rallied by a nearby Narayani Sena banner aura. */
  bannerBoosted?: boolean;
  /** True while inside a friendly Kavacha Dome (-65% incoming damage). */
  shielded?: boolean;
  /** True while inside a friendly Varunastra healing rain (immune to ground fire trails, -50% fireball dmg). */
  fireWard?: boolean;
  /** Setu-Vanara: the moat tile (column, row) it is walking to or bridging; unset while it fights. */
  bridgeTargetX?: number;
  bridgeTargetY?: number;
  /** True while it stands at the edge building, and the seconds it has been at it. */
  bridgeBuilding?: boolean;
  bridgeChannelT?: number;
  /** Seconds before a builder that found no way to the moat looks again. */
  bridgeRetryT?: number;
  /** Ashvarohi: seconds of Breach-Charge sprint left after crossing a fresh Vanara breach. */
  breachSprintT?: number;
}

/** The fortress's namesake, who guards the palace in person. */
export interface Commander {
  def: CommanderDef;
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  hp: number;
  maxHp: number;
  cd: number;
  /** Seconds until the signature move is ready again. */
  abilityCd: number;
  target: Troop | null;
  attacking: boolean;
  sinceBlow: number;
  facing: 1 | -1;
  walkPhase: number;
  hitFlash: number;
  /** Seconds of rage left (rage commanders only). */
  rageT: number;
  raged: boolean;
  /** Seconds since the signature move was used (drives its effect). */
  sinceAbility: number;
  dead: boolean;
  sleepT?: number;
}

/** Pratibimba Astra: a short-lived phantom of an enemy defence that fights for the attacker. (x, y) is its centre. */
export interface AlliedTurret {
  id: number;
  /** The building it mirrors. */
  sourceId: number;
  kind: BuildingKind;
  def: BuildingDef;
  x: number;
  y: number;
  size: number;
  hp: number;
  maxHp: number;
  /** Seconds lived, and the lifetime it fades at. */
  t: number;
  dur: number;
  cd: number;
  aim: number;
  hitFlash: number;
  sinceShot: number;
  turretAstra?: TurretAstra;
}

/** Radius in tiles of a phantom turret as a target for the fortress's fire. */
const ALLIED_TURRET_RADIUS = 0.5;
/** Radius in tiles of a Vayu-Stambha's gust. */
const VAYU_GUST_RADIUS = 2.4;

/** Something a phantom turret can shoot at: a building, or the commander when `building` is unset. */
interface AlliedTarget {
  x: number;
  y: number;
  d: number;
  building?: Building;
}

/** An arrow volley on its way down: lands after `delay` seconds. */
export interface Strike {
  id: number;
  x: number;
  y: number;
  t: number;
  delay: number;
  radius: number;
  damage: number;
}

export interface Shot {
  id: number;
  kind: "arrow" | "ball" | "fireball" | "jwala_ball" | "troop_arrow";
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
  dur: number;
  /** Peak height of the arc, in tiles. */
  arc: number;
  damage: number;
  splash: number;
  troopId?: number;
  buildingId?: number;
  /** A troop's arrow aimed at the commander. */
  atCommander?: boolean;
  /** The commander's own arrow, not a tower's (Kavacha Aura does not soften it). */
  fromCommander?: boolean;
  /** Mantrika hex bolt: strips wards, silences Mandirs, and slows defenses on impact. */
  hex?: boolean;
  /** Fired by a phantom turret: hurts buildings and the commander, never the player's troops. */
  allied?: boolean;
  /** A tower's shot aimed at this phantom turret. */
  alliedTurretId?: number;
}

export interface SpellZone {
  id: number;
  spell: SpellId;
  x: number;
  y: number;
  t: number;
  dur: number;
  radius: number;
  /** True for Jwala-Yantra enemy ground fire trails (burns ground troops, not buildings). */
  enemyFire?: boolean;
}

export type RaidEventType =
  | "deploy" | "blow" | "shot" | "hit" | "destroy" | "death" | "spell" | "burst" | "star" | "denied"
  | "cmd_blow" | "cmd_ability" | "cmd_fall" | "volley_land" | "spikes"
  | "hero_deploy" | "hero_ability" | "hero_clash"
  | "stambha_block" | "chain_blast"
  | "terrain_bridge" | "quench" | "tapas_boon"
  | "trigger_captured" | "turret_astra" | "volley10"
  | "vayu_gust" | "mantra_hex"
  | "synergy"
  | "pratibimba_spawn" | "pratibimba_expire";

export interface RaidEvent {
  type: RaidEventType;
  x: number;
  y: number;
  kind?: string;
  value?: number;
  /** Set on `synergy` events: which Named Synergy Pair fired. */
  synergy?: SynergyId;
  /** True when a phantom turret's fire caused this. */
  allied?: boolean;
}

const STORAGE_KEY = "astra_raid_v1";

/** Everything the raid keeps between visits: best stars, the banked loot and troop levels. */
export interface RaidProgress {
  stars: number[];
  gold: number;
  grain: number;
  levels: TroopLevels;
  /** The first-raid guide has been finished or skipped. */
  guided: boolean;
  /** First-meeting tips already shown (slope, kantaka, moat). */
  tips: string[];
  /** Commander 1v1 duels already won, one flag per durg. */
  duelsWon: boolean[];
  /** Saved army presets, one entry per slot (null when empty). */
  armyPresets: ArmyPresetSlots;
}

export function freshProgress(): RaidProgress {
  return {
    stars: Array.from({ length: 10 }, () => 0), gold: 0, grain: 0, levels: baseLevels(), guided: false, tips: [],
    duelsWon: Array.from({ length: 10 }, () => false),
    armyPresets: emptyPresets(),
  };
}

/** First-clear treasury for winning a post-breach commander duel. */
export function duelClearBonus(chapter: number): number {
  return 350 + Math.max(0, chapter) * 100;
}

/** Banks a commander-duel win: first clear pays gold and grain and marks the durg. */
export function bankCommanderDuel(p: RaidProgress, chapter: number): boolean {
  const c = Math.max(0, Math.min(9, Math.floor(chapter)));
  if (p.duelsWon[c]) return false;
  const bonus = duelClearBonus(c);
  p.gold += bonus;
  p.grain += bonus;
  p.duelsWon[c] = true;
  return true;
}

/** Reads a saved progress blob, tolerating older saves that hold only stars. */
export function parseProgress(raw: string | null): RaidProgress {
  const p = freshProgress();
  if (!raw) return p;
  try {
    const parsed = JSON.parse(raw) as Partial<RaidProgress>;
    const s = Array.isArray(parsed.stars) ? parsed.stars : [];
    p.stars = p.stars.map((_, i) => Math.max(0, Math.min(3, Math.floor(Number(s[i] ?? 0)) || 0)));
    p.gold = Math.max(0, Math.floor(Number(parsed.gold) || 0));
    p.grain = Math.max(0, Math.floor(Number(parsed.grain) || 0));
    const lv = (parsed.levels ?? {}) as Partial<TroopLevels>;
    for (const id of Object.keys(p.levels) as TroopId[]) p.levels[id] = clampLevel(lv[id] ?? 1);
    // Players who already won a star before the guide existed have no need of it.
    p.guided = parsed.guided === true || p.stars.some((n) => n > 0);
    const tips = Array.isArray(parsed.tips) ? parsed.tips : [];
    p.tips = [...new Set(tips.filter((t): t is string => typeof t === "string" && t.length > 0 && t.length < 24))].slice(0, 16);
    const dw = Array.isArray(parsed.duelsWon) ? parsed.duelsWon : [];
    p.duelsWon = p.duelsWon.map((_, i) => dw[i] === true);
    p.armyPresets = sanitizePresets(parsed.armyPresets);
  } catch {
    // corrupt save: start over
  }
  return p;
}

export function loadRaidProgress(): RaidProgress {
  try {
    return parseProgress(localStorage.getItem(STORAGE_KEY));
  } catch {
    return freshProgress();
  }
}

/** Writes the progress; false when storage is unavailable or full. */
export function saveRaidProgress(p: RaidProgress): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
    return true;
  } catch {
    // private mode or tests
    return false;
  }
}

/** Best stars per fortress, from local storage. */
export function loadRaidStars(): number[] {
  return loadRaidProgress().stars;
}

/**
 * Banks a finished raid: adds its loot and keeps the better star count. Returns true if the
 * stars improved.
 */
export function bankRaid(p: RaidProgress, chapter: number, stars: number, gold: number, grain: number): boolean {
  p.gold += Math.floor(gold);
  p.grain += Math.floor(grain);
  if (stars > (p.stars[chapter] ?? 0)) {
    p.stars[chapter] = stars;
    return true;
  }
  return false;
}

/** Spends banked loot to raise a troop one level. Returns false if it is maxed or too dear. */
export function buyUpgrade(p: RaidProgress, id: TroopId): boolean {
  const cur = clampLevel(p.levels[id] ?? 1);
  const cost = upgradeCost(id, cur);
  if (!cost || p.gold < cost.gold || p.grain < cost.grain) return false;
  p.gold -= cost.gold;
  p.grain -= cost.grain;
  p.levels[id] = clampLevel(cur + 1);
  return true;
}

/** Highest fortress index the player may attack: one past the last with at least a star. */
export function unlockedFortress(stars: number[]): number {
  let i = 0;
  while (i < stars.length - 1 && stars[i] > 0) i++;
  return i;
}

/** Distance from a point to a building's footprint (0 inside it). */
export function distToBuilding(px: number, py: number, b: { x: number; y: number; size: number }): number {
  const dx = Math.max(b.x - px, 0, px - (b.x + b.size));
  const dy = Math.max(b.y - py, 0, py - (b.y + b.size));
  return Math.hypot(dx, dy);
}

/** Can Pratibimba Astra mirror this building? Only standing defences that shoot (not the passive Tapa-Stambha). */
export function isClonableDefense(b: Building): boolean {
  return !b.destroyed && b.def.role === "defense" && (b.def.damage ?? 0) > 0;
}

/** Flight of a single-shot tower's projectile over `d` tiles; `lift` raises the muzzle. */
function towerShot(kind: BuildingKind, d: number): Pick<Shot, "kind" | "dur" | "arc"> & { lift: number } {
  switch (kind) {
    case "dhanush_burj":
      return { kind: "arrow", dur: Math.max(0.18, d / 13), arc: 0.85, lift: 0.27 };
    case "shataghni":
      return { kind: "ball", dur: Math.max(0.18, d / 12), arc: 0.28, lift: 0.27 };
    case "jwala_yantra":
      return { kind: "jwala_ball", dur: Math.max(0.28, d / 8), arc: 0.35, lift: 0.27 };
    default:
      return { kind: "fireball", dur: 1.65, arc: 4.5, lift: 0.42 };
  }
}

/** Turns an angle toward another, by at most `max` radians. */
function turnToward(from: number, to: number, max: number): number {
  let diff = to - from;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return from + Math.max(-max, Math.min(max, diff));
}

export class RaidBattle {
  plan: FortressPlan;
  stage: RaidStage = "scout";
  time = 0;
  timeLeft = RAID_SECONDS;
  buildings: Building[] = [];
  troops: Troop[] = [];
  shots: Shot[] = [];
  zones: SpellZone[] = [];
  strikes: Strike[] = [];
  /** Phantom defences raised by Pratibimba Astra. */
  alliedTurrets: AlliedTurret[] = [];
  commander: Commander;
  events: RaidEvent[] = [];
  army: Record<TroopId, number>;
  spells: Record<SpellId, number>;
  selected: { kind: "troop"; id: TroopId } | { kind: "spell"; id: SpellId } | { kind: "hero"; id: WarriorId } = { kind: "troop", id: "padati" };
  heroId: WarriorId;
  heroDef: RaidHeroDef;
  heroDeployed = false;
  heroAbilityUsed = false;
  hero: Troop | null = null;
  /** Seconds left of Bhishma's Grandfather's Vow (army attack speed). */
  heroVowT = 0;
  /** Seconds left of Indrajit's Mayavi Veil (allies near him hidden from towers). */
  mayaviVeilT = 0;
  private heroClashDone = false;
  gold = 0;
  grain = 0;
  /** Raid Tapas (0..100): earned by destroying fortress structures; at 100 grants +1 bonus Astra charge. */
  raidTapas = 0;
  stars = 0;
  percent = 0;
  coreDown = false;
  surrendered = false;
  private nextId = 1;
  /** Living building on each tile (walls included), or null. */
  private cells: (Building | null)[] = [];

  /** Armoury levels the army fights at. */
  levels: TroopLevels;
  /** Ground kind of each tile (TERRAIN_*). */
  terrain: number[];
  /** Per tile: seconds until a burning timber causeway falls back into the moat (0 = not burning). */
  bridgeBurn = new Float32Array(GRID * GRID);
  /** Per tile: 1 when Setu-Varuna has made the timber causeway fireproof for the rest of the battle. */
  bridgeSaved = new Uint8Array(GRID * GRID);
  /** Per tile: seconds left in which rubble of a wall a Vanara broke gives riders a Breach-Charge. */
  freshBreach = new Float32Array(GRID * GRID);
  /** Seconds until each synergy may be called out again. */
  synergyCooldown: Record<SynergyId, number> = RaidBattle.zeroSynergies();
  /** Destroyed wall/gate tiles: passable rubble that slows non-Vanara troops crossing breaches. */
  rubble = new Set<number>();
  /** Housing budget taken from this durg's default army. */
  housingCap = 0;
  /** Layout seed used for this raid (default chapter seed unless Daily/Remix). */
  seed = 0;
  /** Optional Daily/Remix modifier applied after the plan is built. */
  modifier: RaidModifier | null = null;
  private agniStormT = 0;
  /** Building id troops within `focusRadius()` tiles should prioritize, or null. */
  focusTargetId: number | null = null;
  /** Rally flag that steers newly deployed troops for 8 seconds. */
  rallyPoint: { x: number; y: number; t: number } | null = null;
  /** When true, the next field tap places a rally flag or sets focus. */
  orderMode = false;
  stats: {
    deployed: Record<TroopId, number>;
    lost: Record<TroopId, number>;
    spellsCast: number;
    peethaCaptured: boolean;
    /** Callouts of each Named Synergy Pair. */
    synergies: Record<SynergyId, number>;
  } = RaidBattle.emptyStats();
  bonusDone = false;
  private bonusSettled = false;

  constructor(chapter = 0, levels: TroopLevels = baseLevels(), heroId: WarriorId = "arjuna", seed?: number, modifier?: RaidModifier | null) {
    this.heroId = heroId;
    this.heroDef = heroFor(heroId);
    this.seed = seed ?? (7919 * (Math.max(0, Math.min(9, chapter)) + 1));
    this.plan = fortressPlan(chapter, this.seed);
    this.levels = { ...levels };
    this.army = { ...this.plan.army };
    this.housingCap = armyHousing(this.plan.army);
    this.spells = { ...this.plan.spells };
    this.modifier = modifier ?? null;
    this.cells = new Array(GRID * GRID).fill(null);
    this.terrain = this.plan.terrain.slice();
    for (const p of this.plan.buildings) {
      const def = BUILDINGS[p.kind];
      const hp = Math.round(def.hp * this.plan.level);
      const b: Building = {
        id: this.nextId++, kind: p.kind, def, x: p.x, y: p.y, size: def.size, hp, maxHp: hp, destroyed: false,
        cd: 0.6 + (this.nextId % 5) * 0.15, aim: Math.PI * 0.75, sinceShot: 9, hitFlash: 0,
        goldLeft: 0, grainLeft: 0,
        goldMax: Math.round((def.gold ?? 0) * this.plan.goldMul),
        grainMax: Math.round((def.grain ?? 0) * this.plan.grainMul),
        captureProgress: p.kind === "trigger_peetha" ? 0 : undefined,
        captured: p.kind === "trigger_peetha" ? false : undefined,
        turretAstra: p.kind === "astra_turret" ? turretAstraFor(chapter) : undefined,
      };
      b.goldLeft = b.goldMax;
      b.grainLeft = b.grainMax;
      this.buildings.push(b);
      for (let i = b.x; i < b.x + b.size; i++) for (let j = b.y; j < b.y + b.size; j++) this.cells[j * GRID + i] = b;
    }
    this.commander = this.makeCommander(commanderFor(this.plan.chapter));
    this.applyModifier();
    this.stats = RaidBattle.emptyStats();
  }

  static emptyStats(): RaidBattle["stats"] {
    const zero = (): Record<TroopId, number> => ({
      padati: 0, dhanurdhara: 0, ashvarohi: 0, gaja: 0, vanara: 0, garuda: 0, mahagaja: 0, mantrika: 0, narayani: 0, setu_vanara: 0,
    });
    return { deployed: zero(), lost: zero(), spellsCast: 0, peethaCaptured: false, synergies: RaidBattle.zeroSynergies() };
  }

  private static zeroSynergies(): Record<SynergyId, number> {
    return { mantra_agni: 0, setu_varuna: 0, breach_charge: 0, shunya_peetha: 0 };
  }

  /** Swaps the raid hero while scouting. */
  setHero(id: WarriorId): boolean {
    if (this.stage !== "scout" || this.heroDeployed) return false;
    this.heroId = id;
    this.heroDef = heroFor(id);
    if (this.selected.kind === "hero") this.selected = { kind: "hero", id };
    return true;
  }

  // --- Passive Command Traits -------------------------------------------------------------------
  // Army-wide traits follow `heroId` from the first deploy; auras need the hero on the field, alive.
  // A hero borrows a troop's def id for drawing, so traits naming a troop kind must skip `heroId` units.

  /** True while `id` leads the raid, is alive on the field, and stands within `radius` tiles of `t`. */
  private inHeroAura(id: WarriorId, t: Troop, radius: number): boolean {
    const h = this.hero;
    return this.heroId === id && h !== null && h.hp > 0 && Math.hypot(t.x - h.x, t.y - h.y) <= radius;
  }

  /** Attack range in tiles (Arjuna's Gandiva Sight). */
  troopRange(t: Troop): number {
    const sighted = this.heroId === "arjuna" && !t.heroId && (t.def.id === "dhanurdhara" || t.def.id === "mantrika");
    return t.def.range * (sighted ? TRAIT_ARJUNA_RANGE_MUL : 1);
  }

  /** Multiplier on damage dealt to this troop by towers and their ground fire (Karna's Kavacha Aura). */
  towerDamageMul(t: Troop): number {
    const melee = !t.heroId && t.def.range < TRAIT_KARNA_MELEE_RANGE;
    return melee && this.inHeroAura("karna", t, TRAIT_KARNA_AURA_RADIUS) ? TRAIT_KARNA_TOWER_DMG_MUL : 1;
  }

  /** Army attack-speed multiplier (Bhishma's Grandfather's Vow). */
  attackSpeedMul(): number {
    return this.heroVowT > 0 ? TRAIT_BHISHMA_ASPD_MUL : 1;
  }

  private startGrandfathersVow(): void {
    this.heroVowT = TRAIT_BHISHMA_VOW_DUR;
  }

  /** Tiles around a Focus-Fire target within which troops obey (Drona's Acharya's Command: map-wide). */
  focusRadius(): number {
    return this.heroId === "drona" ? Infinity : FOCUS_FIRE_RADIUS;
  }

  /** Share of its speed this troop keeps on a kind of ground (Ekalavya's Forest Stride). */
  troopTerrainSpeed(t: Troop, terrain: number): number {
    if (this.heroId === "ekalavya" && terrain === TERRAIN_SLOPE) return 1;
    return terrainSpeed(t.def.id, terrain);
  }

  /** Hit points this troop regains per second (Ashvatthama's Chintamani Pulse). */
  auraHealPerSec(t: Troop): number {
    if (t.heroId || t.hp <= 0) return 0;
    return this.inHeroAura("ashwatthama", t, TRAIT_ASHWATTHAMA_PULSE_RADIUS) ? TRAIT_ASHWATTHAMA_HEAL_PS : 0;
  }

  /** Damage multiplier against walls and gates (Bhagadatta's Supratika Might). */
  wallDamageMul(t: Troop, goal: Building): number {
    const elephant = !t.heroId && (t.def.id === "gaja" || t.def.id === "mahagaja");
    return this.heroId === "bhagadatta" && elephant && goal.def.role === "wall" ? TRAIT_BHAGADATTA_WALL_MUL : 1;
  }

  /** Share of gust and blast knockback the army takes (Kumbhakarna's Colossus Anchor). */
  knockbackMul(): number {
    return this.heroId === "kumbhakarna" ? TRAIT_KUMBHAKARNA_KB_MUL : 1;
  }

  /** Towers cannot aim at this troop: it is cloaked, or under Indrajit's Mayavi Veil. */
  isStealthedFromTowers(t: Troop): boolean {
    if ((t.cloakedT ?? 0) > 0) return true;
    return this.mayaviVeilT > 0 && this.inHeroAura("indrajit", t, TRAIT_INDRAJIT_VEIL_RADIUS);
  }

  /** Extra Raid Tapas for a destroyed building (Ravana's Lanka Plunder). */
  bonusTapas(b: Building): number {
    return this.heroId === "ravana" && b.def.role === "defense" ? TRAIT_RAVANA_DEFENSE_TAPAS : 0;
  }

  // ----------------------------------------------------------------------------------------------

  setFocusTarget(id: number | null): void {
    this.focusTargetId = id;
    if (id == null) return;
    const focus = this.buildings.find((b) => b.id === id && !b.destroyed);
    if (!focus) {
      this.focusTargetId = null;
      return;
    }
    for (const t of this.troops) {
      if (t.hp > 0 && distToBuilding(t.x, t.y, focus) <= this.focusRadius()) {
        t.target = null;
        t.wall = null;
      }
    }
  }

  placeRally(x: number, y: number): void {
    this.rallyPoint = { x, y, t: 8 };
  }

  bonusComplete(): boolean {
    const obj = bonusObjective(this.chapter);
    if (obj.kind === "peetha") return this.stats.peethaCaptured;
    if (obj.kind === "time") return RAID_SECONDS - this.timeLeft <= 120 && this.stars > 0;
    const deployed = Object.values(this.stats.deployed).reduce((s, n) => s + n, 0);
    const lost = Object.values(this.stats.lost).reduce((s, n) => s + n, 0);
    return deployed > 0 && (deployed - lost) / deployed >= 0.6;
  }

  private settleBonus(): void {
    if (this.bonusSettled) return;
    this.bonusSettled = true;
    if (this.stars > 0 && this.bonusComplete()) {
      this.bonusDone = true;
      const obj = bonusObjective(this.chapter);
      this.gold += obj.gold;
      this.grain += obj.grain;
    }
  }

  /** Housing currently used by the remaining army. */
  armyHousingUsed(): number {
    return armyHousing(this.army);
  }

  /** Adds or removes one unlocked troop while scouting, staying inside the housing budget. */
  adjustArmy(id: TroopId, delta: number): boolean {
    if (this.stage !== "scout" || delta === 0) return false;
    if (!troopUnlocked(this.chapter, id)) return false;
    const next = (this.army[id] ?? 0) + Math.sign(delta);
    if (next < 0) return false;
    const used = this.armyHousingUsed() - (this.army[id] ?? 0) * HOUSING[id] + next * HOUSING[id];
    if (used > this.housingCap) return false;
    this.army[id] = next;
    if (this.selected.kind === "troop" && this.army[this.selected.id] <= 0) this.selectNextAvailable();
    return true;
  }

  /** Restores the durg's default army. */
  resetArmy(): void {
    if (this.stage !== "scout") return;
    this.army = { ...this.plan.army };
    if (this.modifier === "garuda") this.army.garuda = (this.army.garuda ?? 0) + 3;
  }

  /**
   * Swaps in a saved preset while scouting, fitted to this durg's troops and housing. Returns what
   * was left out, or null when not scouting. The army is untouched if nothing in the preset fits.
   */
  loadPreset(preset: ArmyPreset): PresetFit | null {
    if (this.stage !== "scout") return null;
    const fit = fitPreset(preset, this.army, this.housingCap, (id) => troopUnlocked(this.chapter, id));
    if (fit.empty) return fit;
    this.army = fit.army;
    if (this.selected.kind === "troop" && this.army[this.selected.id] <= 0) this.selectNextAvailable();
    return fit;
  }

  private applyModifier(): void {
    if (this.modifier === "garuda") {
      this.army.garuda = (this.army.garuda ?? 0) + 3;
      this.housingCap += 9;
    }
    if (this.modifier === "open") {
      this.terrain = this.terrain.map(() => TERRAIN_FLAT);
      this.plan.terrain = this.terrain.slice();
      for (const b of this.buildings) {
        if (b.destroyed || b.def.role !== "wall") continue;
        b.hp = 0;
        b.destroyed = true;
        b.goldLeft = 0;
        b.grainLeft = 0;
        for (let i = b.x; i < b.x + b.size; i++) {
          for (let j = b.y; j < b.y + b.size; j++) this.cells[j * GRID + i] = null;
        }
      }
    }
  }

  /** Posts the commander on the open tile nearest the palace's front corner. */
  private makeCommander(def: CommanderDef): Commander {
    const core = this.buildings.find((b) => b.def.role === "core");
    const fx = core ? core.x + core.size + 1.5 : GRID / 2;
    const fy = core ? core.y + core.size + 1.5 : GRID / 2;
    let hx = fx;
    let hy = fy;
    let best = Infinity;
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        // Open ground, but inside the no-landing apron so troops cannot be dropped on top of him.
        if (this.cells[j * GRID + i] || this.canDeploy(i + 0.5, j + 0.5)) continue;
        const d = Math.hypot(i + 0.5 - fx, j + 0.5 - fy);
        if (d < best) {
          best = d;
          hx = i + 0.5;
          hy = j + 0.5;
        }
      }
    }
    const hp = Math.round(def.hp * this.plan.level);
    return {
      def, x: hx, y: hy, homeX: hx, homeY: hy, hp, maxHp: hp, cd: 0.5, abilityCd: 3, target: null, attacking: false,
      sinceBlow: 9, facing: 1, walkPhase: 0, hitFlash: 0, rageT: 0, raged: false, sinceAbility: 99, dead: false,
    };
  }

  get chapter(): number {
    return this.plan.chapter;
  }

  /** Total loot the fortress holds. */
  get lootTotal(): { gold: number; grain: number } {
    let gold = 0;
    let grain = 0;
    for (const b of this.buildings) {
      gold += b.goldMax;
      grain += b.grainMax;
    }
    return { gold, grain };
  }

  get troopsLeft(): number {
    return Object.values(this.army).reduce((s, n) => s + n, 0);
  }

  get spellsLeft(): number {
    return SPELL_ORDER.reduce((s, id) => s + (this.spells[id] ?? 0), 0);
  }

  consumeEvents(): RaidEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  buildingAt(x: number, y: number): Building | null {
    const i = Math.floor(x);
    const j = Math.floor(y);
    if (i < 0 || j < 0 || i >= GRID || j >= GRID) return null;
    return this.cells[j * GRID + i];
  }

  /** Ground kind under a point (TERRAIN_*). */
  terrainAt(x: number, y: number): number {
    const i = Math.floor(x);
    const j = Math.floor(y);
    if (i < 0 || j < 0 || i >= GRID || j >= GRID) return TERRAIN_FLAT;
    return this.terrain[j * GRID + i];
  }

  /** Troops may land anywhere on the field that is not water, nor on or right next to a standing building. */
  canDeploy(x: number, y: number): boolean {
    if (x < 0 || y < 0 || x >= GRID || y >= GRID) return false;
    const i = Math.floor(x);
    const j = Math.floor(y);
    if (this.terrain[j * GRID + i] === TERRAIN_MOAT) return false;
    for (let a = i - 1; a <= i + 1; a++) {
      for (let b = j - 1; b <= j + 1; b++) {
        if (a < 0 || b < 0 || a >= GRID || b >= GRID) continue;
        if (this.cells[b * GRID + a]) return false;
      }
    }
    return true;
  }

  /** Uses the selected troop, hero, or astra at tile (x, y). Returns true if something happened. */
  act(x: number, y: number): boolean {
    if (this.stage === "battle" && (this.orderMode || this.selected.kind !== "spell")) {
      const hit = this.buildingAt(x, y);
      if (hit && !hit.destroyed && (this.orderMode || !this.canDeploy(x, y))) {
        this.setFocusTarget(hit.id);
        this.orderMode = false;
        return true;
      }
      if (this.orderMode) {
        this.placeRally(x, y);
        this.orderMode = false;
        return true;
      }
    }
    if (this.selected.kind === "hero") return this.deployHero(x, y);
    if (this.selected.kind === "troop") return this.deploy(this.selected.id, x, y);
    return this.cast(this.selected.id, x, y);
  }

  /** Deploys the player's selected Hero Warrior once per raid. */
  deployHero(x: number, y: number): boolean {
    if (this.stage === "over" || this.heroDeployed) return false;
    if (!this.canDeploy(x, y)) {
      this.events.push({ type: "denied", x, y, kind: this.terrainAt(x, y) === TERRAIN_MOAT ? "moat" : "close" });
      return false;
    }
    this.begin();
    this.heroDeployed = true;
    const h = this.heroDef;
    const troopDef: TroopDef = {
      id: h.style === "bow" ? "dhanurdhara" : h.style === "giant" ? "gaja" : "padati",
      name: h.name,
      blurb: h.abilityBlurb,
      hp: h.hp,
      damage: h.damage,
      interval: h.interval,
      speed: h.speed,
      range: h.range,
      favourite: h.favourite,
      favouriteMul: 1.25,
      radius: h.radius,
      color: h.color,
      trim: h.trim,
    };
    const scale = 1 + this.plan.chapter * 0.08;
    const hp = Math.round(h.hp * scale);
    const heroTroop: Troop = {
      id: this.nextId++, def: troopDef, x, y, hp, maxHp: hp, cd: 0.25, target: null, wall: null, path: [],
      repathIn: 0, attacking: false, sinceBlow: 9, facing: 1, walkPhase: 0, hitFlash: 0,
      boosted: false, spawnT: 0, stall: 0, stallD: Infinity, level: 1, power: scale,
      heroId: h.id, heroDef: h, heroActiveT: 0, heroArmor: h.id === "karna" ? 200 : 0, icchaUsed: false, cloakedT: 0,
      rally: !!(this.rallyPoint && this.rallyPoint.t > 0),
    };
    this.hero = heroTroop;
    this.troops.push(heroTroop);
    if (this.heroId === "indrajit") this.mayaviVeilT = TRAIT_INDRAJIT_VEIL_DUR;
    this.events.push({ type: "hero_deploy", x, y, kind: h.id });
    this.selectNextAvailable();
    return true;
  }

  /** Triggers the deployed Hero's once-per-raid signature ability. */
  triggerHeroAbility(): boolean {
    if (this.stage !== "battle" || !this.hero || this.hero.hp <= 0 || this.heroAbilityUsed) return false;
    this.heroAbilityUsed = true;
    const h = this.hero;
    const def = this.heroDef;
    this.events.push({ type: "hero_ability", x: h.x, y: h.y, kind: def.abilityName });

    const firePiercingVolley = (count: number, dmgPerShot: number) => {
      const targets = this.buildings
        .filter((b) => !b.destroyed && b.def.role !== "wall")
        .sort((a, b) => distToBuilding(h.x, h.y, a) - distToBuilding(h.x, h.y, b));
      for (let i = 0; i < count; i++) {
        if (!this.commander.dead && (i === 0 || targets.length === 0)) {
          this.shots.push({
            id: this.nextId++, kind: "troop_arrow", x0: h.x, y0: h.y, x1: this.commander.x, y1: this.commander.y,
            t: 0, dur: 0.32 + i * 0.08, arc: 1.4, damage: dmgPerShot, splash: 0, atCommander: true,
          });
        } else if (targets.length > 0) {
          const b = targets[i % targets.length];
          this.shots.push({
            id: this.nextId++, kind: "troop_arrow", x0: h.x, y0: h.y, x1: b.x + b.size / 2, y1: b.y + b.size / 2,
            t: 0, dur: 0.3 + i * 0.08, arc: 1.5, damage: dmgPerShot, splash: 0, buildingId: b.id,
          });
        }
      }
    };

    switch (def.ability) {
      case "volley":
        h.heroActiveT = 6.0;
        firePiercingVolley(3, 175 * h.power);
        break;
      case "kavacha":
        h.heroActiveT = 6.0;
        h.heroArmor = (h.heroArmor ?? 0) + 420;
        firePiercingVolley(1, 440 * h.power);
        break;
      case "vow":
      case "rally":
        h.heroActiveT = 6.5;
        h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.4);
        this.zones.push({ id: this.nextId++, spell: "vayavya", x: h.x, y: h.y, t: 0, dur: 6.5, radius: 5.5 });
        for (const t of this.troops) {
          if (Math.hypot(t.x - h.x, t.y - h.y) <= 6.0) {
            t.hp = Math.min(t.maxHp, t.hp + t.maxHp * 0.35);
          }
        }
        break;
      case "quake":
        h.heroActiveT = 4.0;
        for (const b of this.buildings) {
          if (!b.destroyed && distToBuilding(h.x, h.y, b) <= 3.4) {
            this.damageBuilding(b, (b.def.role === "wall" ? 680 : 340) * h.power);
          }
        }
        if (!this.commander.dead && Math.hypot(this.commander.x - h.x, this.commander.y - h.y) <= 3.6) {
          this.damageCommander(280 * h.power);
        }
        break;
      case "cloak":
        h.cloakedT = 4.5;
        h.heroActiveT = 5.0;
        firePiercingVolley(3, 165 * h.power);
        break;
      case "wrath":
        h.heroActiveT = 6.5;
        h.hp = Math.min(h.maxHp, h.hp + h.maxHp * 0.32);
        this.zones.push({ id: this.nextId++, spell: "agneya", x: h.x, y: h.y, t: 0, dur: 2.5, radius: 2.6 });
        break;
    }
    return true;
  }

  deploy(id: TroopId, x: number, y: number): boolean {
    if (this.stage === "over" || this.army[id] <= 0) return false;
    if (!this.canDeploy(x, y)) {
      this.events.push({ type: "denied", x, y, kind: this.terrainAt(x, y) === TERRAIN_MOAT ? "moat" : "close" });
      return false;
    }
    this.begin();
    this.army[id]--;
    const def = TROOPS[id];
    const level = clampLevel(this.levels[id] ?? 1);
    const power = levelMul(level);
    const hp = Math.round(def.hp * power);
    this.troops.push({
      id: this.nextId++, def, x, y, hp, maxHp: hp, cd: 0.3, target: null, wall: null, path: [],
      repathIn: 0, attacking: false, sinceBlow: 9, facing: 1, walkPhase: Math.random() * 6, hitFlash: 0,
      boosted: false, spawnT: 0, stall: 0, stallD: Infinity, level, power,
      rally: !!(this.rallyPoint && this.rallyPoint.t > 0),
    });
    this.stats.deployed[id] = (this.stats.deployed[id] ?? 0) + 1;
    this.events.push({ type: "deploy", x, y, kind: id });
    if (this.army[id] <= 0) this.selectNextAvailable();
    return true;
  }

  /** What Pratibimba Astra cast at (x, y) would mirror, and the Tapa-Stambha (if any) that would block it. */
  pratibimbaTarget(x: number, y: number): { target: Building | null; ward: Building | null } {
    let target: Building | null = null;
    let bestD: number = SPELLS.pratibimba.radius;
    for (const b of this.buildings) {
      if (!isClonableDefense(b)) continue;
      const d = distToBuilding(x, y, b);
      if (d > bestD || (target && d === bestD && b.id > target.id)) continue;
      bestD = d;
      target = b;
    }
    if (!target) return { target: null, ward: null };
    const cx = target.x + target.size / 2;
    const cy = target.y + target.size / 2;
    const ward = this.buildings.find((w) => {
      if (w.destroyed || w.kind !== "tapa_stambha" || (w.hexT ?? 0) > 0) return false;
      const wx = w.x + w.size / 2;
      const wy = w.y + w.size / 2;
      return Math.hypot(wx - x, wy - y) <= STAMBHA_RADIUS || Math.hypot(wx - cx, wy - cy) <= STAMBHA_RADIUS;
    });
    return { target, ward: ward ?? null };
  }

  /** Raises a phantom of `b` beside it, on the side of the cast point (x, y). */
  private spawnAlliedTurret(b: Building, x: number, y: number): void {
    const cx = b.x + b.size / 2;
    const cy = b.y + b.size / 2;
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy);
    const ox = d > 0.25 ? (dx / d) * PRATIBIMBA_SPAWN_OFFSET : PRATIBIMBA_SPAWN_OFFSET;
    const oy = d > 0.25 ? (dy / d) * PRATIBIMBA_SPAWN_OFFSET : 0.35;
    const sx = Math.max(0.8, Math.min(GRID - 0.8, cx + ox));
    const sy = Math.max(0.8, Math.min(GRID - 0.8, cy + oy));
    const hp = Math.max(1, Math.round(b.maxHp * PRATIBIMBA_HP_FRAC));
    this.alliedTurrets.push({
      id: this.nextId++, sourceId: b.id, kind: b.kind, def: b.def, x: sx, y: sy, size: b.size, hp, maxHp: hp,
      t: 0, dur: PRATIBIMBA_DURATION, cd: 0.25, aim: 0, hitFlash: 0, sinceShot: 9, turretAstra: b.turretAstra,
    });
    this.events.push({ type: "pratibimba_spawn", x: sx, y: sy, kind: b.kind });
  }

  cast(id: SpellId, x: number, y: number): boolean {
    if (this.stage === "over" || !((this.spells[id] ?? 0) > 0)) return false;
    if (x < 0 || y < 0 || x >= GRID || y >= GRID) return false;
    const mirror = id === "pratibimba" ? this.pratibimbaTarget(x, y) : null;
    if (mirror && !mirror.target) {
      this.events.push({ type: "denied", x, y, kind: id });
      return false;
    }
    this.begin();
    this.spells[id]--;
    this.stats.spellsCast++;
    const def = SPELLS[id];
    this.events.push({ type: "spell", x, y, kind: id });

    // Tapa-Stambha anti-Astra obelisk: intercepts offensive Astras (agneya/indra) within its ward radius (unless hexed by Mantrikas).
    let spellScale = 1;
    if (id === "agneya" || id === "indra") {
      const ward = this.buildings.find(
        (b) => !b.destroyed && b.kind === "tapa_stambha" && (b.hexT ?? 0) <= 0 && Math.hypot(b.x + b.size / 2 - x, b.y + b.size / 2 - y) <= STAMBHA_RADIUS
      );
      if (ward) {
        spellScale = 0.25;
        this.events.push({ type: "stambha_block", x: ward.x + ward.size / 2, y: ward.y + ward.size / 2, kind: id });
        this.damageBuilding(ward, STAMBHA_RECOIL);
      }
    }

    if (mirror?.target) {
      const w = mirror.ward;
      if (w) {
        this.events.push({ type: "stambha_block", x: w.x + w.size / 2, y: w.y + w.size / 2, kind: id });
        this.damageBuilding(w, STAMBHA_RECOIL);
      } else {
        this.spawnAlliedTurret(mirror.target, x, y);
      }
    } else if (id === "indra") {
      for (const b of this.buildings) {
        if (!b.destroyed && distToBuilding(x, y, b) <= def.radius) {
          this.damageBuilding(b, INDRA_DAMAGE * spellScale * (b.def.role === "wall" ? 0.5 : 1));
        }
      }
    } else if (id === "parvata") {
      // Parvatastra: crushes walls/buildings AND fills moats/slopes into flat stone causeways!
      // Timber causeways turn to stone too, which puts out any fire on them and cannot burn again.
      for (const b of this.buildings) {
        if (!b.destroyed && distToBuilding(x, y, b) <= def.radius) {
          this.damageBuilding(b, PARVATA_DAMAGE * spellScale * (b.def.role === "wall" ? 2.0 : 1));
        }
      }
      let bridged = 0;
      const rCeil = Math.ceil(def.radius);
      for (let j = Math.max(0, Math.floor(y) - rCeil); j <= Math.min(GRID - 1, Math.floor(y) + rCeil); j++) {
        for (let i = Math.max(0, Math.floor(x) - rCeil); i <= Math.min(GRID - 1, Math.floor(x) + rCeil); i++) {
          if (Math.hypot(i + 0.5 - x, j + 0.5 - y) <= def.radius && this.terrain[j * GRID + i] !== TERRAIN_FLAT) {
            this.terrain[j * GRID + i] = TERRAIN_FLAT;
            this.bridgeBurn[j * GRID + i] = 0;
            this.bridgeSaved[j * GRID + i] = 0;
            bridged++;
          }
        }
      }
      if (bridged > 0) this.events.push({ type: "terrain_bridge", x, y, value: bridged });
    } else {
      if (id === "varuna") {
        // Varunastra extinguishes Agni Kund fire mortars, Jwala-Yantras, and burning ground patches!
        for (const b of this.buildings) {
          if (!b.destroyed && (b.kind === "agni_kund" || b.kind === "jwala_yantra") && distToBuilding(x, y, b) <= def.radius) {
            b.quenchT = VARUNA_QUENCH_SECONDS;
            this.events.push({ type: "quench", x: b.x + b.size / 2, y: b.y + b.size / 2 });
          }
        }
        for (let zi = this.zones.length - 1; zi >= 0; zi--) {
          const z = this.zones[zi];
          if (z.enemyFire && Math.hypot(z.x - x, z.y - y) <= def.radius + z.radius) {
            this.zones.splice(zi, 1);
          }
        }
        this.quenchBridgesInRadius(x, y, def.radius);
      }
      this.zones.push({ id: this.nextId++, spell: id, x, y, t: 0, dur: def.duration * spellScale, radius: def.radius });
    }
    if (this.spells[id] <= 0) this.selectNextAvailable();
    return true;
  }

  surrender(): void {
    if (this.stage === "over") return;
    this.surrendered = true;
    this.stage = "over";
    this.settleBonus();
  }

  private begin(): void {
    if (this.stage === "scout") this.stage = "battle";
  }

  private selectNextAvailable(): void {
    const t = (Object.keys(this.army) as TroopId[]).find((k) => this.army[k] > 0);
    if (t) {
      if (this.selected.kind === "troop" && this.army[this.selected.id] > 0) return;
      this.selected = { kind: "troop", id: t };
      return;
    }
    const s = SPELL_ORDER.find((k) => (this.spells[k] ?? 0) > 0);
    if (s) this.selected = { kind: "spell", id: s };
  }

  // --- Simulation -----------------------------------------------------------------------------

  step(dt: number): void {
    this.time += dt;
    for (const b of this.buildings) {
      b.hitFlash = Math.max(0, b.hitFlash - dt * 5);
      b.sinceShot += dt;
      if ((b.quenchT ?? 0) > 0) b.quenchT = Math.max(0, (b.quenchT ?? 0) - dt);
      if ((b.sleepT ?? 0) > 0) b.sleepT = Math.max(0, (b.sleepT ?? 0) - dt);
      if ((b.hexT ?? 0) > 0) b.hexT = Math.max(0, (b.hexT ?? 0) - dt);
      if ((b.collapseT ?? 0) > 0) b.collapseT = Math.max(0, (b.collapseT ?? 0) - dt);
      // Fire burns only while the battle runs: once the raid is over, nothing more may fall.
      if (this.stage === "battle" && !b.destroyed && (b.burnT ?? 0) > 0) {
        b.burnT = Math.max(0, (b.burnT ?? 0) - dt);
        this.damageBuilding(b, 35 * dt);
        // Fire spreads to adjacent wooden camps & granaries unless quenched or separated by water.
        if (!b.destroyed && (b.burnT ?? 0) > 1.0) {
          const bx = b.x + b.size / 2;
          const by = b.y + b.size / 2;
          for (const adj of this.buildings) {
            if (adj.destroyed || adj === b || (adj.burnT ?? 0) > 0 || (adj.quenchT ?? 0) > 0) continue;
            if (adj.kind !== "shivir" && adj.kind !== "anna") continue;
            if (Math.hypot(adj.x + adj.size / 2 - bx, adj.y + adj.size / 2 - by) <= 4.2) {
              adj.burnT = 3.2;
            }
          }
        }
      }
    }
    if (this.stage !== "battle") {
      for (const at of this.alliedTurrets) this.tickAlliedFlash(at, dt);
      return;
    }
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.rallyPoint) {
      this.rallyPoint.t -= dt;
      if (this.rallyPoint.t <= 0) this.rallyPoint = null;
    }
    if (this.focusTargetId != null) {
      const focus = this.buildings.find((b) => b.id === this.focusTargetId);
      if (!focus || focus.destroyed) this.focusTargetId = null;
    }
    if (this.modifier === "agni") this.stepAgniStorm(dt);
    this.stepSynergyTimers(dt);
    this.stepBridges(dt);
    this.stepZones(dt);
    this.stepStructures(dt);
    this.stepDefenses(dt);
    this.stepAlliedTurrets(dt);
    // Counted down only after the towers have aimed, so the veil lasts its full time.
    this.mayaviVeilT = Math.max(0, this.mayaviVeilT - dt);
    this.stepCommander(dt);
    this.stepTroops(dt);
    this.stepShots(dt);
    this.stepStrikes(dt);
    this.checkEnd();
  }

  /** Agni Storm: periodic fire bursts scorch troops on the field. */
  private stepAgniStorm(dt: number): void {
    this.agniStormT += dt;
    if (this.agniStormT < 4.2) return;
    this.agniStormT = 0;
    const x = 4 + ((this.time * 7.3) % 16);
    const y = 4 + ((this.time * 5.1) % 16);
    this.events.push({ type: "spell", x, y, kind: "agneya" });
    for (const t of this.troops) {
      if (t.hp <= 0) continue;
      if (Math.hypot(t.x - x, t.y - y) <= 2.6) this.damageTroop(t, 28);
    }
  }

  // --- Named Synergy Pairs ----------------------------------------------------------------------

  /** Counts and calls out a synergy, unless it was called out moments ago. The payoff never depends on this. */
  emitSynergy(id: SynergyId, x: number, y: number, value?: number): boolean {
    if (this.synergyCooldown[id] > 0) return false;
    this.synergyCooldown[id] = SYNERGY_CALLOUT_COOLDOWN;
    this.stats.synergies[id]++;
    this.events.push({ type: "synergy", synergy: id, x, y, value });
    return true;
  }

  private stepSynergyTimers(dt: number): void {
    for (const id of SYNERGY_ORDER) this.synergyCooldown[id] = Math.max(0, this.synergyCooldown[id] - dt);
    for (let idx = 0; idx < this.freshBreach.length; idx++) {
      if (this.freshBreach[idx] > 0) this.freshBreach[idx] = Math.max(0, this.freshBreach[idx] - dt);
    }
  }

  /** Mantra-Agni: true when a standing, hexed Tapa-Stambha has this building's centre inside its ward (its own included). */
  private inHexedWard(b: Building): boolean {
    const cx = b.x + b.size / 2;
    const cy = b.y + b.size / 2;
    return this.buildings.some(
      (s) => !s.destroyed && s.kind === "tapa_stambha" && (s.hexT ?? 0) > 0 && Math.hypot(s.x + s.size / 2 - cx, s.y + s.size / 2 - cy) <= STAMBHA_RADIUS
    );
  }

  /** Breach-Charge: runs down a troop's sprint, and starts it afresh while a rider is on a fresh Vanara breach. */
  private stepBreachCharge(t: Troop, dt: number): void {
    if ((t.breachSprintT ?? 0) > 0) t.breachSprintT = Math.max(0, (t.breachSprintT ?? 0) - dt);
    if (t.def.id !== "ashvarohi" || t.hp <= 0) return;
    const i = Math.max(0, Math.min(GRID - 1, Math.floor(t.x)));
    const j = Math.max(0, Math.min(GRID - 1, Math.floor(t.y)));
    if (this.freshBreach[j * GRID + i] <= 0) return;
    if ((t.breachSprintT ?? 0) <= 0) this.emitSynergy("breach_charge", t.x, t.y);
    t.breachSprintT = SYNERGY_BREACH_SPRINT_DUR;
  }

  /** Speed multiplier from Breach-Charge. */
  private sprintMul(t: Troop): number {
    return (t.breachSprintT ?? 0) > 0 ? SYNERGY_BREACH_SPRINT_MUL : 1;
  }

  // --- Timber causeways (Setu-Bandha) -----------------------------------------------------------

  /** Calls `fn` with the index of every tile whose centre lies within `radius` of (cx, cy). */
  private tilesInRadius(cx: number, cy: number, radius: number, fn: (idx: number, x: number, y: number) => void): void {
    for (let j = Math.max(0, Math.floor(cy - radius)); j <= Math.min(GRID - 1, Math.floor(cy + radius)); j++) {
      for (let i = Math.max(0, Math.floor(cx - radius)); i <= Math.min(GRID - 1, Math.floor(cx + radius)); i++) {
        if (Math.hypot(i + 0.5 - cx, j + 0.5 - cy) <= radius) fn(j * GRID + i, i + 0.5, j + 0.5);
      }
    }
  }

  /** Sets timber causeways near a point alight, except those already burning, saved by Setu-Varuna, or under Varunastra's rain. */
  igniteBridgesInRadius(cx: number, cy: number, radius: number): void {
    this.tilesInRadius(cx, cy, radius, (idx, x, y) => {
      if (this.terrain[idx] !== TERRAIN_BRIDGE || this.bridgeBurn[idx] > 0 || this.bridgeSaved[idx] === 1) return;
      if (this.zones.some((z) => z.spell === "varuna" && Math.hypot(x - z.x, y - z.y) <= z.radius)) return;
      this.bridgeBurn[idx] = BRIDGE_BURN_DUR;
    });
  }

  /**
   * Setu-Varuna: puts out burning causeways near a point, makes them fireproof for the rest of the battle, and
   * heals each troop on or beside them once.
   */
  quenchBridgesInRadius(cx: number, cy: number, radius: number): void {
    const saved: { x: number; y: number }[] = [];
    this.tilesInRadius(cx, cy, radius, (idx, x, y) => {
      if (this.terrain[idx] !== TERRAIN_BRIDGE || this.bridgeBurn[idx] <= 0) return;
      this.bridgeBurn[idx] = 0;
      this.bridgeSaved[idx] = 1;
      saved.push({ x, y });
    });
    if (saved.length === 0) return;
    for (const t of this.troops) {
      if (t.hp <= 0 || !saved.some((s) => Math.hypot(t.x - s.x, t.y - s.y) <= SYNERGY_SETU_VARUNA_HEAL_RADIUS)) continue;
      t.hp = Math.min(t.maxHp, t.hp + SYNERGY_SETU_VARUNA_HEAL);
    }
    const sx = saved.reduce((s, p) => s + p.x, 0) / saved.length;
    const sy = saved.reduce((s, p) => s + p.y, 0) / saved.length;
    this.emitSynergy("setu_varuna", sx, sy, saved.length);
  }

  /** Burning causeways fall back into the moat when their time runs out. */
  private stepBridges(dt: number): void {
    for (let idx = 0; idx < this.bridgeBurn.length; idx++) {
      if (this.bridgeBurn[idx] <= 0) continue;
      this.bridgeBurn[idx] -= dt;
      if (this.bridgeBurn[idx] > 0) continue;
      this.bridgeBurn[idx] = 0;
      if (this.terrain[idx] === TERRAIN_BRIDGE) {
        this.terrain[idx] = TERRAIN_MOAT;
        this.bridgeSaved[idx] = 0;
      }
    }
  }

  /** The moat tile nearest a point (ties: smallest row, then smallest column), or null when none is left. */
  private nearestMoat(x: number, y: number): { i: number; j: number; d: number } | null {
    let best: { i: number; j: number; d: number } | null = null;
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        if (this.terrain[j * GRID + i] !== TERRAIN_MOAT) continue;
        const d = Math.hypot(i + 0.5 - x, j + 0.5 - y);
        if (!best || d < best.d) best = { i, j, d };
      }
    }
    return best;
  }

  /**
   * Lays one causeway over moat tile (i, j): of the square patches that cover it, the one with the most water
   * (ties: the patch starting at the tile itself). Only moat tiles turn to timber.
   */
  private placeBridge(i: number, j: number): void {
    const moatIn = (ox: number, oy: number): number[] => {
      const out: number[] = [];
      for (let y = oy; y < oy + SETU_BRIDGE_SIZE; y++) {
        for (let x = ox; x < ox + SETU_BRIDGE_SIZE; x++) if (this.terrain[y * GRID + x] === TERRAIN_MOAT) out.push(y * GRID + x);
      }
      return out;
    };
    let bx = 0;
    let by = 0;
    let tiles: number[] = [];
    for (let dy = 0; dy < SETU_BRIDGE_SIZE; dy++) {
      for (let dx = 0; dx < SETU_BRIDGE_SIZE; dx++) {
        const ox = Math.max(0, Math.min(GRID - SETU_BRIDGE_SIZE, i - dx));
        const oy = Math.max(0, Math.min(GRID - SETU_BRIDGE_SIZE, j - dy));
        const found = moatIn(ox, oy);
        if (found.length <= tiles.length) continue;
        tiles = found;
        bx = ox;
        by = oy;
      }
    }
    if (tiles.length === 0) return;
    for (const idx of tiles) {
      this.terrain[idx] = TERRAIN_BRIDGE;
      this.bridgeBurn[idx] = 0;
      this.bridgeSaved[idx] = 0;
    }
    this.events.push({ type: "terrain_bridge", x: bx + SETU_BRIDGE_SIZE / 2, y: by + SETU_BRIDGE_SIZE / 2, kind: "setu", value: tiles.length });
  }

  /** Drops a builder's moat target and any half-built causeway. */
  private clearBridgeTarget(t: Troop): void {
    t.bridgeTargetX = undefined;
    t.bridgeTargetY = undefined;
    t.bridgeBuilding = false;
    t.bridgeChannelT = 0;
    t.wall = null;
    t.path = [];
    t.stall = 0;
    t.stallD = Infinity;
  }

  /**
   * One step of a Setu-Vanara's bridge work: walk to the nearest moat tile, then build at its edge. Returns false
   * when no moat is left (or none can be reached for now), and the Setu-Vanara fights like any other troop.
   */
  private stepBridgeBuilder(t: Troop, dt: number, boost: number, attackSpeed: number): boolean {
    t.bridgeRetryT = Math.max(0, (t.bridgeRetryT ?? 0) - dt);
    const near = t.bridgeRetryT > 0 ? null : this.nearestMoat(t.x, t.y);
    if (!near) {
      if (t.bridgeTargetX !== undefined) this.clearBridgeTarget(t);
      return false;
    }
    t.target = null; // the enemy waits: a new one is chosen when the bridge work is done
    t.attacking = false;
    if (t.hp <= 0) return true;
    const stunned = (t.stunT ?? 0) > 0;
    const statusSpeedMul = this.tickStatus(t, dt);
    if (stunned) return true;

    // Drop a target someone else has bridged, or one it was thrown clear of while building.
    if (t.bridgeTargetX !== undefined && t.bridgeTargetY !== undefined) {
      const away = Math.hypot(t.bridgeTargetX + 0.5 - t.x, t.bridgeTargetY + 0.5 - t.y);
      const water = this.terrain[t.bridgeTargetY * GRID + t.bridgeTargetX] === TERRAIN_MOAT;
      if (!water || (t.bridgeBuilding && away > SETU_MOAT_REACH + SETU_CHANNEL_SLACK)) this.clearBridgeTarget(t);
    }
    if (!t.bridgeBuilding && near.d <= SETU_MOAT_REACH) {
      this.clearBridgeTarget(t);
      t.bridgeTargetX = near.i;
      t.bridgeTargetY = near.j;
      t.bridgeBuilding = true;
    } else if (t.bridgeTargetX === undefined) {
      t.bridgeTargetX = near.i;
      t.bridgeTargetY = near.j;
      t.repathIn = 0;
    }
    const i = t.bridgeTargetX!;
    const j = t.bridgeTargetY!;

    if (t.bridgeBuilding) {
      t.facing = i + 0.5 - t.x - (j + 0.5 - t.y) >= 0 ? 1 : -1;
      t.bridgeChannelT = (t.bridgeChannelT ?? 0) + dt;
      if (t.bridgeChannelT >= SETU_CHANNEL_DUR) {
        this.placeBridge(i, j);
        this.clearBridgeTarget(t);
      }
      return true;
    }

    if (t.repathIn <= 0) {
      const route = this.route(t, (x, y) => Math.hypot(i + 0.5 - x, j + 0.5 - y), SETU_MOAT_REACH, null);
      if (!route) {
        this.clearBridgeTarget(t);
        t.bridgeRetryT = SETU_RETRY_DUR;
        return false;
      }
      t.path = route;
      t.wall = null;
      t.repathIn = 1.5;
      t.stall = 0;
      t.stallD = Infinity;
    }
    if (t.wall?.destroyed) t.wall = null;
    const next = t.path[0] ?? { x: i + 0.5, y: j + 0.5 };
    const wall = t.wall ?? this.buildingAt(next.x, next.y);
    if (!wall) this.walkTo(t, next, dt, boost, statusSpeedMul);
    else if (distToBuilding(t.x, t.y, wall) <= this.troopRange(t) + t.def.radius) this.strike(t, wall, dt, boost, attackSpeed);
    else this.closeIn(t, wall, dt, boost * statusSpeedMul);
    return true;
  }

  // ----------------------------------------------------------------------------------------------

  private checkEnd(): void {
    const outOfArmy = this.troopsLeft === 0 && this.troops.length === 0 && this.heroDeployed && this.spellsLeft === 0;
    const spellsPending = this.alliedTurrets.length > 0 || this.zones.length > 0 || this.shots.length > 0 || this.strikes.length > 0;
    if (this.percent >= 100 || this.timeLeft <= 0 || (outOfArmy && !spellsPending)) {
      this.stage = "over";
      this.settleBonus();
    }
  }

  private stepZones(dt: number): void {
    for (const t of this.troops) {
      t.boosted = false;
      t.shielded = false;
      t.fireWard = false;
    }
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t += dt;
      if (z.enemyFire) {
        this.igniteBridgesInRadius(z.x, z.y, z.radius);
        for (const t of this.troops) {
          if (t.def.flying || t.fireWard) continue;
          if (Math.hypot(t.x - z.x, t.y - z.y) <= z.radius + t.def.radius) {
            const fireMul = t.def.id === "mahagaja" ? 0.6 : t.def.id === "narayani" ? 0.65 : 1;
            this.damageTroop(t, JWALA_FIRE_DPS * dt * fireMul * this.towerDamageMul(t));
          }
        }
      } else if (z.spell === "agneya") {
        for (const b of this.buildings) {
          if (!b.destroyed && distToBuilding(z.x, z.y, b) <= z.radius) {
            const wooden = b.kind === "shivir" || b.kind === "anna";
            const mult = b.def.role === "wall" ? 0.4 : wooden ? 1.35 : 1;
            const hexedWard = this.inHexedWard(b);
            // The rate is fixed by the astra's full span, so a warded (shortened) fire deals only its share.
            this.damageBuilding(b, (AGNEYA_TOTAL / SPELLS.agneya.duration) * dt * mult * (hexedWard ? SYNERGY_MANTRA_AGNI_MUL : 1));
            if (hexedWard) this.emitSynergy("mantra_agni", z.x, z.y);
            if (wooden && !b.destroyed && (b.quenchT ?? 0) <= 0) b.burnT = Math.max(b.burnT ?? 0, 4.0);
          }
        }
      } else if (z.spell === "sammohana") {
        for (const b of this.buildings) {
          if (!b.destroyed && b.def.role === "defense" && distToBuilding(z.x, z.y, b) <= z.radius) {
            b.sleepT = Math.max(b.sleepT ?? 0, 0.35);
          }
        }
        if (!this.commander.dead && Math.hypot(this.commander.x - z.x, this.commander.y - z.y) <= z.radius) {
          this.commander.sleepT = Math.max(this.commander.sleepT ?? 0, 0.35);
        }
      } else if (z.spell === "kavacha") {
        for (const t of this.troops) {
          if (Math.hypot(t.x - z.x, t.y - z.y) > z.radius) continue;
          t.shielded = true;
          t.stunT = 0;
          t.rootT = 0;
          t.slowT = 0;
        }
      } else {
        if (z.spell === "varuna") {
          this.quenchBridgesInRadius(z.x, z.y, z.radius);
          for (const b of this.buildings) {
            if (!b.destroyed && (b.burnT ?? 0) > 0 && distToBuilding(z.x, z.y, b) <= z.radius) b.burnT = 0;
          }
        }
        for (const t of this.troops) {
          if (Math.hypot(t.x - z.x, t.y - z.y) > z.radius) continue;
          if (z.spell === "vayavya") t.boosted = true;
          else {
            t.fireWard = true;
            t.hp = Math.min(t.maxHp, t.hp + VARUNA_HEAL_PER_SEC * dt);
          }
        }
      }
      if (z.t >= z.dur) this.zones.splice(i, 1);
    }
  }

  /** True while at least one standing, uncaptured Sankalpa Peetha powers the fortress's Astra Turrets. */
  isTriggerActive(): boolean {
    const triggers = this.buildings.filter((b) => b.kind === "trigger_peetha");
    if (triggers.length === 0) return true;
    return triggers.some((b) => !b.destroyed && !b.captured);
  }

  /** Active Mandir shrine aura & Sankalpa Peetha capture progress. */
  private stepStructures(dt: number): void {
    for (const b of this.buildings) {
      if (b.destroyed) continue;
      const mx = b.x + b.size / 2;
      const my = b.y + b.size / 2;
      if (b.kind === "trigger_peetha" && !b.captured) {
        const capturing = this.troops.some((t) => t.hp > 0 && Math.hypot(t.x - mx, t.y - my) <= TRIGGER_CAPTURE_RADIUS);
        if (capturing) {
          b.captureProgress = Math.min(1, (b.captureProgress ?? 0) + dt / TRIGGER_CAPTURE_SECONDS);
          if (b.captureProgress >= 1) {
            b.captured = true;
            this.stats.peethaCaptured = true;
            this.events.push({ type: "trigger_captured", x: mx, y: my });
            this.addRaidTapas(SYNERGY_SHUNYA_PEETHA_TAPAS, mx, my);
            this.emitSynergy("shunya_peetha", mx, my, SYNERGY_SHUNYA_PEETHA_TAPAS);
          }
        }
        continue;
      }
      if (b.kind !== "mandir" || (b.hexT ?? 0) > 0) continue;
      if (!this.commander.dead && this.commander.hp < this.commander.maxHp && Math.hypot(this.commander.x - mx, this.commander.y - my) <= MANDIR_HEAL_RADIUS) {
        this.commander.hp = Math.min(this.commander.maxHp, this.commander.hp + MANDIR_HEAL_RATE * dt);
      }
      for (const d of this.buildings) {
        if (d.destroyed || d === b || d.def.role !== "defense" || d.hp >= d.maxHp) continue;
        if (Math.hypot(d.x + d.size / 2 - mx, d.y + d.size / 2 - my) <= MANDIR_HEAL_RADIUS) {
          d.hp = Math.min(d.maxHp, d.hp + MANDIR_HEAL_RATE * 0.7 * dt);
        }
      }
    }
  }

  private stepDefenses(dt: number): void {
    const rangeMul = this.plan.archetype === "giri" ? 1.15 : 1.0;
    const dmgScale = defenseDamageMul(this.plan.level);
    const triggerActive = this.isTriggerActive();
    for (const b of this.buildings) {
      if (b.destroyed || b.def.role !== "defense" || !b.def.damage) continue;
      if ((b.quenchT ?? 0) > 0 || (b.sleepT ?? 0) > 0) continue;
      const cx = b.x + b.size / 2;
      const cy = b.y + b.size / 2;

      const cdRate = (b.hexT ?? 0) > 0 ? 0.65 : 1;
      // Divya-Astra Turret: fires map-wide Divya Astra while Trigger Point is held; silenced once captured!
      if (b.kind === "astra_turret") {
        if (!triggerActive || this.troops.length + this.alliedTurrets.length === 0) continue;
        b.cd -= dt * cdRate;
        if (b.cd > 0) continue;
        const splash = b.def.splash ?? 2.2;
        let bestT: { x: number; y: number } | null = null;
        let bestCount = -1;
        const crowd = [...this.troops, ...this.alliedTurrets];
        const inSight = [...this.troops.filter((t) => !this.isStealthedFromTowers(t)), ...this.alliedTurrets];
        for (const cand of inSight) {
          let cnt = 0;
          for (const other of crowd) {
            if (Math.hypot(other.x - cand.x, other.y - cand.y) <= splash) cnt++;
          }
          if (cnt > bestCount) {
            bestCount = cnt;
            bestT = cand;
          }
        }
        if (!bestT) {
          b.cd = 0; // everyone is hidden: hold the astra until someone shows
          continue;
        }
        b.cd = b.def.interval ?? 16;
        b.sinceShot = 0;
        const astra = b.turretAstra ?? turretAstraFor(this.chapter);
        const dmg = (b.def.damage ?? 38) * dmgScale;
        for (const tr of this.troops) {
          if (Math.hypot(tr.x - bestT.x, tr.y - bestT.y) <= splash + tr.def.radius) {
            this.damageTroop(tr, dmg * this.towerDamageMul(tr));
            if (astra === "vajra") tr.stunT = Math.max(tr.stunT ?? 0, 1.4);
            else if (astra === "naga_pasha") tr.rootT = Math.max(tr.rootT ?? 0, 2.8);
            else if (astra === "soma_freeze") tr.slowT = Math.max(tr.slowT ?? 0, 3.5);
          }
        }
        this.damageAlliedTurretsAround(bestT.x, bestT.y, splash, dmg);
        this.events.push({ type: "turret_astra", x: bestT.x, y: bestT.y, kind: astra });
        continue;
      }

      // Vayu-Stambha wind repulsor: blasts a directional gale pushing Garudas & Ashvarohi off the ramparts!
      if (b.kind === "vayu_stambha") {
        const vRange = (b.def.range ?? 5.2) * rangeMul;
        let pick: { x: number; y: number } | null = null;
        let pickScore = Infinity;
        for (const t of this.troops) {
          if (this.isStealthedFromTowers(t)) continue;
          const d = Math.hypot(t.x - cx, t.y - cy);
          if (d > vRange) continue;
          const pri = t.def.flying ? 0.45 : t.def.id === "ashvarohi" ? 0.7 : 1;
          if (d * pri < pickScore) {
            pickScore = d * pri;
            pick = t;
          }
        }
        for (const at of this.alliedTurrets) {
          const d = Math.hypot(at.x - cx, at.y - cy);
          if (d <= vRange && d < pickScore) {
            pickScore = d;
            pick = at;
          }
        }
        if (!pick) {
          b.cd = Math.max(0, b.cd - dt * cdRate);
          continue;
        }
        b.aim = Math.atan2(pick.y - cy, pick.x - cx);
        b.cd -= dt * cdRate;
        if (b.cd > 0) continue;
        b.cd = b.def.interval ?? 3.6;
        b.sinceShot = 0;
        const dmg = (b.def.damage ?? 8) * dmgScale;
        this.damageAlliedTurretsAround(pick.x, pick.y, VAYU_GUST_RADIUS, dmg); // before the gust moves `pick`
        for (const tr of this.troops) {
          if (Math.hypot(tr.x - pick.x, tr.y - pick.y) <= VAYU_GUST_RADIUS + tr.def.radius) {
            this.damageTroop(tr, dmg * this.towerDamageMul(tr));
            const gx = tr.x - cx;
            const gy = tr.y - cy;
            const gd = Math.hypot(gx, gy) || 1;
            const push = VAYU_GUST_PUSH * (tr.def.id === "mahagaja" ? 0.35 : 1) * this.knockbackMul();
            const nx = Math.max(0.4, Math.min(GRID - 0.4, tr.x + (gx / gd) * push));
            const ny = Math.max(0.4, Math.min(GRID - 0.4, tr.y + (gy / gd) * push));
            if (tr.def.flying || !this.buildingAt(nx, ny)) {
              tr.x = nx;
              tr.y = ny;
            }
          }
        }
        this.events.push({ type: "vayu_gust", x: pick.x, y: pick.y, kind: b.kind });
        continue;
      }

      const durgRangeBoost = b.kind === "sahasra_burj" ? 1 + this.chapter * 0.04 : 1;
      const maxRange = (b.def.range ?? 0) * rangeMul * durgRangeBoost;
      const minRange = b.def.minRange ?? 0;
      type Mark = { x: number; y: number; troopId?: number; alliedTurretId?: number };
      let best: Mark | null = null;
      let bestD = maxRange;
      const inRange: Mark[] = [];
      for (const t of this.troops) {
        if (this.isStealthedFromTowers(t)) continue;
        if (t.def.flying && !b.def.airTarget) continue;
        const d = Math.hypot(t.x - cx, t.y - cy);
        if (d <= maxRange && d >= minRange) {
          const mark: Mark = { x: t.x, y: t.y, troopId: t.id };
          inRange.push(mark);
          if (d <= bestD) {
            bestD = d;
            best = mark;
          }
        }
      }
      for (const at of this.alliedTurrets) {
        const d = Math.hypot(at.x - cx, at.y - cy);
        if (d > maxRange || d < minRange) continue;
        const mark: Mark = { x: at.x, y: at.y, alliedTurretId: at.id };
        inRange.push(mark);
        if (!best || d < bestD) {
          bestD = d;
          best = mark;
        }
      }
      if (!best) {
        b.cd = Math.max(0, b.cd - dt);
        continue;
      }
      // Turn toward the target, then fire when loaded.
      b.aim = turnToward(b.aim, Math.atan2(best.y - cy, best.x - cx), dt * 6);
      b.cd -= dt * cdRate;
      if (b.cd > 0) continue;
      b.cd = b.def.interval ?? 1;
      b.sinceShot = 0;
      const dmg = (b.def.damage ?? 0) * dmgScale;

      // Sahasra-Dhanush: 10-arrow fan volley across all targets in range!
      const volley = b.def.volleyCount ?? 1;
      if (volley > 1) {
        for (let vi = 0; vi < volley; vi++) {
          const tgt = inRange[vi % inRange.length];
          const td = Math.hypot(tgt.x - cx, tgt.y - cy);
          this.shots.push({
            id: this.nextId++,
            kind: "arrow",
            x0: cx, y0: cy - 0.9, x1: tgt.x, y1: tgt.y, t: 0,
            dur: Math.max(0.18, td / 13) + (vi % 3) * 0.03,
            arc: 0.75 + (vi % 4) * 0.12,
            damage: dmg, splash: 0, troopId: tgt.troopId, alliedTurretId: tgt.alliedTurretId,
          });
        }
        this.events.push({ type: "volley10", x: cx, y: cy, kind: b.kind });
        continue;
      }

      const fly = towerShot(b.kind, bestD);
      const shot: Shot = {
        id: this.nextId++,
        kind: fly.kind,
        x0: cx, y0: cy - fly.lift, x1: best.x, y1: best.y, t: 0,
        dur: fly.dur,
        arc: fly.arc,
        damage: dmg, splash: b.def.splash ?? 0,
        troopId: b.kind === "dhanush_burj" ? best.troopId : undefined,
        alliedTurretId: best.alliedTurretId,
      };
      this.shots.push(shot);
      this.events.push({ type: "shot", x: cx, y: cy, kind: b.kind });
    }
  }

  // --- Phantom turrets (Pratibimba Astra) -------------------------------------------------------

  private tickAlliedFlash(at: AlliedTurret, dt: number): void {
    at.hitFlash = Math.max(0, at.hitFlash - dt * 5);
    at.sinceShot += dt;
  }

  private removeAlliedTurret(at: AlliedTurret): void {
    const i = this.alliedTurrets.indexOf(at);
    if (i < 0) return;
    this.alliedTurrets.splice(i, 1);
    this.events.push({ type: "pratibimba_expire", x: at.x, y: at.y, kind: at.kind });
  }

  /** Hurts a phantom turret; it shatters at once when its hit points run out. */
  damageAlliedTurret(at: AlliedTurret, amount: number): void {
    if (at.hp <= 0 || amount <= 0) return;
    at.hp = Math.max(0, at.hp - amount);
    at.hitFlash = 1;
    if (at.hp <= 0) this.removeAlliedTurret(at);
  }

  private damageAlliedTurretsAround(x: number, y: number, radius: number, amount: number): void {
    for (const at of [...this.alliedTurrets]) {
      if (Math.hypot(at.x - x, at.y - y) <= radius + ALLIED_TURRET_RADIUS) this.damageAlliedTurret(at, amount);
    }
  }

  /**
   * Everything a phantom turret may fire at, nearest first (ties: lowest building id, the commander last).
   * Walls count only when nothing else is in range.
   */
  private alliedTargets(at: AlliedTurret, minRange: number, maxRange: number): AlliedTarget[] {
    const found: AlliedTarget[] = [];
    const walls: AlliedTarget[] = [];
    for (const b of this.buildings) {
      if (b.destroyed) continue;
      const d = distToBuilding(at.x, at.y, b);
      if (d < minRange || d > maxRange) continue;
      (b.def.role === "wall" ? walls : found).push({ x: b.x + b.size / 2, y: b.y + b.size / 2, d, building: b });
    }
    const c = this.commander;
    if (!c.dead) {
      const d = Math.hypot(c.x - at.x, c.y - at.y);
      if (d >= minRange && d <= maxRange) found.push({ x: c.x, y: c.y, d });
    }
    const pool = found.length > 0 ? found : walls;
    return pool.sort((a, b) => a.d - b.d || (a.building?.id ?? Infinity) - (b.building?.id ?? Infinity));
  }

  /** Damages every building, and the commander, around a point. Returns true if the commander was in it. */
  private alliedBlast(x: number, y: number, radius: number, commanderPad: number, damage: number, ignite = false): boolean {
    for (const b of this.buildings) {
      if (b.destroyed || distToBuilding(x, y, b) > radius) continue;
      this.damageBuilding(b, damage);
      if (ignite && !b.destroyed && (b.quenchT ?? 0) <= 0) b.burnT = Math.max(b.burnT ?? 0, JWALA_FIRE_SECONDS);
    }
    const c = this.commander;
    if (c.dead || Math.hypot(c.x - x, c.y - y) > radius + commanderPad) return false;
    this.damageCommander(damage);
    return true;
  }

  private stepAlliedTurrets(dt: number): void {
    const rangeMul = this.plan.archetype === "giri" ? 1.15 : 1.0;
    for (const at of [...this.alliedTurrets]) {
      at.t += dt;
      this.tickAlliedFlash(at, dt);
      if (at.hp <= 0 || at.t >= at.dur) {
        this.removeAlliedTurret(at);
        continue;
      }
      const durgRangeBoost = at.kind === "sahasra_burj" ? 1 + this.chapter * 0.04 : 1;
      const maxRange = at.kind === "astra_turret" ? Infinity : (at.def.range ?? 7) * rangeMul * durgRangeBoost;
      const targets = this.alliedTargets(at, at.def.minRange ?? 0, maxRange);
      if (targets.length === 0) {
        at.cd = Math.max(0, at.cd - dt);
        continue;
      }
      at.aim = turnToward(at.aim, Math.atan2(targets[0].y - at.y, targets[0].x - at.x), dt * 6);
      at.cd -= dt;
      if (at.cd > 0) continue;
      at.cd = at.def.interval ?? 1;
      at.sinceShot = 0;
      this.fireAlliedTurret(at, targets);
    }
  }

  /** Looses one phantom turret's attack at `targets[0]` (a Sahasra volley fans over them all). */
  private fireAlliedTurret(at: AlliedTurret, targets: AlliedTarget[]): void {
    const tgt = targets[0];
    const dmg = (at.def.damage ?? 0) * defenseDamageMul(this.plan.level);
    const c = this.commander;

    if (at.kind === "astra_turret") {
      const astra = at.turretAstra ?? turretAstraFor(this.chapter);
      const hitCommander = this.alliedBlast(tgt.x, tgt.y, at.def.splash ?? 2.2, 0, dmg);
      if (hitCommander && !c.dead && astra === "vajra") c.sleepT = Math.max(c.sleepT ?? 0, 1.4);
      this.events.push({ type: "turret_astra", x: tgt.x, y: tgt.y, kind: astra, allied: true });
      return;
    }

    if (at.kind === "vayu_stambha") {
      const hitCommander = this.alliedBlast(tgt.x, tgt.y, VAYU_GUST_RADIUS, 0, dmg);
      if (hitCommander && !c.dead) {
        const gx = c.x - at.x;
        const gy = c.y - at.y;
        const gd = Math.hypot(gx, gy) || 1;
        const nx = Math.max(0.4, Math.min(GRID - 0.4, c.x + (gx / gd) * VAYU_GUST_PUSH));
        const ny = Math.max(0.4, Math.min(GRID - 0.4, c.y + (gy / gd) * VAYU_GUST_PUSH));
        if (!this.buildingAt(nx, ny)) {
          c.x = nx;
          c.y = ny;
        }
      }
      this.events.push({ type: "vayu_gust", x: tgt.x, y: tgt.y, kind: at.kind, allied: true });
      return;
    }

    const volley = at.def.volleyCount ?? 1;
    if (volley > 1) {
      for (let vi = 0; vi < volley; vi++) {
        const v = targets[vi % targets.length];
        this.shots.push({
          id: this.nextId++, kind: "arrow", x0: at.x, y0: at.y - 0.9, x1: v.x, y1: v.y, t: 0,
          dur: Math.max(0.18, Math.hypot(v.x - at.x, v.y - at.y) / 13) + (vi % 3) * 0.03, arc: 0.75 + (vi % 4) * 0.12,
          damage: dmg, splash: 0, buildingId: v.building?.id, atCommander: !v.building, allied: true,
        });
      }
      this.events.push({ type: "volley10", x: at.x, y: at.y, kind: at.kind, allied: true });
      return;
    }

    const fly = towerShot(at.kind, Math.hypot(tgt.x - at.x, tgt.y - at.y));
    this.shots.push({
      id: this.nextId++, kind: fly.kind, x0: at.x, y0: at.y - fly.lift, x1: tgt.x, y1: tgt.y, t: 0, dur: fly.dur, arc: fly.arc,
      damage: dmg, splash: at.def.splash ?? 0, buildingId: tgt.building?.id, atCommander: !tgt.building, allied: true,
    });
    this.events.push({ type: "shot", x: at.x, y: at.y, kind: at.kind, allied: true });
  }

  private landAlliedShot(s: Shot): void {
    if (s.splash > 0) {
      this.alliedBlast(s.x1, s.y1, s.splash, 0.5, s.damage, s.kind === "jwala_ball");
    } else if (s.atCommander) {
      this.damageCommander(s.damage);
    } else {
      const b = this.buildings.find((x) => x.id === s.buildingId);
      if (b) this.damageBuilding(b, s.damage);
    }
    this.events.push({ type: "hit", x: s.x1, y: s.y1, kind: s.kind, allied: true });
  }

  private stepCommander(dt: number): void {
    const c = this.commander;
    c.hitFlash = Math.max(0, c.hitFlash - dt * 5);
    c.sinceBlow += dt;
    c.sinceAbility += dt;
    if (c.dead) return;
    if ((c.sleepT ?? 0) > 0) {
      c.sleepT = Math.max(0, (c.sleepT ?? 0) - dt);
      c.attacking = false;
      return;
    }
    c.rageT = Math.max(0, c.rageT - dt);
    const fury = c.rageT > 0 ? RAGE_SPEED : 1;
    if (c.target && (c.target.hp <= 0 || !this.troops.includes(c.target))) c.target = null;
    // Pick the nearest troop that is inside his guard ring, or close by him.
    if (!c.target || Math.hypot(c.target.x - c.homeX, c.target.y - c.homeY) > COMMANDER_LEASH) {
      c.target = null;
      let bestD = Infinity;
      for (const t of this.troops) {
        if (t.spawnT < 0.35 || (t.cloakedT ?? 0) > 0) continue;
        if (t.def.flying && c.def.style !== "bow") continue;
        const fromHome = Math.hypot(t.x - c.homeX, t.y - c.homeY);
        const fromHim = Math.hypot(t.x - c.x, t.y - c.y);
        if (fromHome > COMMANDER_GUARD && fromHim > 2) continue;
        if (fromHim < bestD) {
          bestD = fromHim;
          c.target = t;
        }
      }
    }
    const t = c.target;
    if (!t) {
      c.attacking = false;
      c.abilityCd = Math.max(c.abilityCd, 2);
      this.walkCommander(c, c.homeX, c.homeY, 0.1, dt, fury);
      return;
    }
    c.abilityCd -= dt;
    const d = Math.hypot(t.x - c.x, t.y - c.y);
    if (c.def.ability === "rage" && !c.raged && c.hp < c.maxHp * 0.5) {
      c.raged = true;
      c.rageT = RAGE_SECONDS;
      c.hp = Math.min(c.maxHp, c.hp + c.maxHp * RAGE_HEAL);
      c.sinceAbility = 0;
      this.events.push({ type: "cmd_ability", x: c.x, y: c.y, kind: "rage" });
    }
    if (c.abilityCd <= 0 && c.def.ability !== "rage") {
      c.abilityCd = COMMANDER_ABILITY_CD;
      c.sinceAbility = 0;
      if (c.def.ability === "volley") {
        this.strikes.push({ id: this.nextId++, x: t.x, y: t.y, t: 0, delay: 0.9, radius: VOLLEY_RADIUS, damage: VOLLEY_DAMAGE * this.plan.level });
        this.events.push({ type: "cmd_ability", x: t.x, y: t.y, kind: "volley" });
      } else {
        for (const tr of this.troops) {
          if (Math.hypot(tr.x - c.x, tr.y - c.y) <= QUAKE_RADIUS + tr.def.radius) this.damageTroop(tr, QUAKE_DAMAGE * this.plan.level);
        }
        this.events.push({ type: "cmd_ability", x: c.x, y: c.y, kind: "quake" });
      }
    }
    if (d <= c.def.range + c.def.radius + t.def.radius) {
      c.attacking = true;
      c.facing = t.x - c.x - (t.y - c.y) >= 0 ? 1 : -1;
      c.cd -= dt * fury;
      if (c.cd <= 0) {
        c.cd = c.def.interval;
        c.sinceBlow = 0;
        const dmg = c.def.damage * this.plan.level;
        if (c.def.style === "bow") {
          this.shots.push({
            id: this.nextId++, kind: "arrow", x0: c.x, y0: c.y - 0.3, x1: t.x, y1: t.y, t: 0, dur: Math.max(0.18, d / 12), arc: 0.8,
            damage: dmg, splash: 0, troopId: t.id, fromCommander: true,
          });
          this.events.push({ type: "shot", x: c.x, y: c.y, kind: "dhanush_burj" });
        } else {
          this.damageTroop(t, dmg);
          this.events.push({ type: "cmd_blow", x: t.x, y: t.y, kind: c.def.style });
        }
      }
      return;
    }
    c.attacking = false;
    this.walkCommander(c, t.x, t.y, 0, dt, fury);
  }

  /** Moves the commander straight toward a point; he knows the fort's passages, so walls do not stop him. */
  private walkCommander(c: Commander, x: number, y: number, stopAt: number, dt: number, fury: number): void {
    const dx = x - c.x;
    const dy = y - c.y;
    const d = Math.hypot(dx, dy);
    if (d <= stopAt) return;
    const sp = Math.min(d, c.def.speed * fury * dt);
    c.x += (dx / d) * sp;
    c.y += (dy / d) * sp;
    if (Math.abs(dx - dy) > 0.01) c.facing = dx - dy > 0 ? 1 : -1;
    c.walkPhase += dt * (6 + c.def.speed * 2.5) * fury;
  }

  private stepStrikes(dt: number): void {
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      s.t += dt;
      if (s.t < s.delay) continue;
      this.strikes.splice(i, 1);
      for (const tr of this.troops) {
        if (Math.hypot(tr.x - s.x, tr.y - s.y) <= s.radius + tr.def.radius) this.damageTroop(tr, s.damage);
      }
      this.events.push({ type: "volley_land", x: s.x, y: s.y });
    }
  }

  /** Can this troop strike the commander from where it stands? Rock-breakers ignore him. */
  private reachesCommander(t: Troop): boolean {
    const c = this.commander;
    if (c.dead || t.def.burst) return false;
    return Math.hypot(c.x - t.x, c.y - t.y) <= this.troopRange(t) + t.def.radius + c.def.radius;
  }

  damageCommander(amount: number): void {
    const c = this.commander;
    if (c.dead || amount <= 0) return;
    c.hp = Math.max(0, c.hp - amount);
    c.hitFlash = 1;
    if (c.hp > 0) return;
    c.dead = true;
    c.target = null;
    c.attacking = false;
    const bounty = commanderBounty(this.plan.chapter);
    this.gold += bounty;
    this.grain += bounty;
    this.events.push({ type: "cmd_fall", x: c.x, y: c.y, value: bounty });
  }

  /** Buildings a troop would choose among: its favourites if any stand, else anything but walls. */
  private candidates(def: TroopDef): Building[] {
    const alive = this.buildings.filter((b) => !b.destroyed);
    let pool: Building[] = [];
    if (def.flying) {
      pool = alive.filter((b) => b.kind === "dhanush_burj" || b.kind === "sahasra_burj" || b.kind === "astra_turret" || b.kind === "vayu_stambha");
      if (pool.length > 0) return pool;
    }
    if (def.id === "mantrika") {
      pool = alive.filter((b) => b.kind === "tapa_stambha" || b.kind === "mandir");
      if (pool.length > 0) return pool;
    }
    if (def.favourite === "defense") pool = alive.filter((b) => b.def.role === "defense");
    else if (def.favourite === "resource") pool = alive.filter((b) => b.def.role === "resource");
    else if (def.favourite === "wall") pool = alive.filter((b) => b.def.role === "wall");
    if (pool.length === 0) pool = alive.filter((b) => b.def.role !== "wall");
    return pool;
  }

  private chooseTarget(t: Troop): void {
    let best: Building | null = null;
    let bestD = Infinity;
    if (this.focusTargetId != null) {
      const focus = this.buildings.find((b) => b.id === this.focusTargetId && !b.destroyed);
      if (focus && distToBuilding(t.x, t.y, focus) <= this.focusRadius()) {
        t.target = focus;
        t.wall = null;
        t.path = this.findPath(t, focus);
        t.repathIn = 1.5;
        return;
      }
    }
    const rally = t.rally && this.rallyPoint && this.rallyPoint.t > 0 ? this.rallyPoint : null;
    for (const b of this.candidates(t.def)) {
      const d = rally
        ? Math.hypot(b.x + b.size / 2 - rally.x, b.y + b.size / 2 - rally.y)
        : distToBuilding(t.x, t.y, b);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    t.target = best;
    t.wall = null;
    t.path = best ? this.findPath(t, best) : [];
    t.repathIn = 1.5;
  }

  /** A* over tiles from the troop to any tile within reach of `goal`. Walls cost a detour. */
  findPath(t: Troop, goal: Building): { x: number; y: number }[] {
    const reach = this.troopRange(t) + t.def.radius - 0.05;
    return this.route(t, (x, y) => distToBuilding(x, y, goal), reach, goal) ?? [];
  }

  /**
   * The search behind findPath: tiles from the troop to the first one whose centre is within `reach` by `dist`,
   * walking into no building but walls and `goal`. Empty when the troop's own tile will do, null when there is no way.
   */
  private route(t: Troop, dist: (x: number, y: number) => number, reach: number, goal: Building | null): { x: number; y: number }[] | null {
    const sx = Math.max(0, Math.min(GRID - 1, Math.floor(t.x)));
    const sy = Math.max(0, Math.min(GRID - 1, Math.floor(t.y)));
    const N = GRID * GRID;
    const g = new Float32Array(N).fill(Infinity);
    const came = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const open: number[] = [];
    const h = (i: number) => {
      const x = (i % GRID) + 0.5;
      const y = Math.floor(i / GRID) + 0.5;
      return Math.max(0, dist(x, y) - reach);
    };
    const start = sy * GRID + sx;
    g[start] = 0;
    open.push(start);
    const wallsAreTarget = t.def.favourite === "wall";
    let found = -1;
    while (open.length > 0) {
      let bi = 0;
      let bf = Infinity;
      for (let k = 0; k < open.length; k++) {
        const f = g[open[k]] + h(open[k]);
        if (f < bf) {
          bf = f;
          bi = k;
        }
      }
      const cur = open[bi];
      open[bi] = open[open.length - 1];
      open.pop();
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cx = cur % GRID;
      const cy = Math.floor(cur / GRID);
      if (dist(cx + 0.5, cy + 0.5) <= reach) {
        found = cur;
        break;
      }
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          if (!dx && !dy) continue;
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= GRID || ny >= GRID) continue;
          const ni = ny * GRID + nx;
          if (closed[ni]) continue;
          const occ = this.cells[ni];
          let step = (dx && dy ? 1.414 : 1) / this.troopTerrainSpeed(t, this.terrain[ni]);
          if (occ && occ !== goal) {
            if (occ.def.role !== "wall") continue;
            if (dx && dy) continue; // no squeezing diagonally past wall corners
            step += wallsAreTarget ? 0 : WALL_DETOUR;
          }
          if (dx && dy) {
            // Do not cut a corner between two blocked tiles.
            if (this.cells[cy * GRID + nx] || this.cells[ny * GRID + cx]) continue;
          }
          const ng = g[cur] + step;
          if (ng < g[ni]) {
            g[ni] = ng;
            came[ni] = cur;
            open.push(ni);
          }
        }
      }
    }
    if (found < 0) return null;
    const out: { x: number; y: number }[] = [];
    for (let c = found; c !== -1 && c !== start; c = came[c]) out.push({ x: (c % GRID) + 0.5, y: Math.floor(c / GRID) + 0.5 });
    out.reverse();
    return out;
  }

  private stepTroops(dt: number): void {
    // The vow speeds this step's blows, then ticks; a vow begun later in the step starts whole.
    const attackSpeed = this.attackSpeedMul();
    this.heroVowT = Math.max(0, this.heroVowT - dt);
    const narayanis = this.troops.filter((u) => u.def.id === "narayani" && u.hp > 0);
    for (const t of this.troops) {
      t.bannerBoosted =
        (t.def.id === "padati" || t.def.id === "ashvarohi") &&
        narayanis.some((n) => Math.hypot(n.x - t.x, n.y - t.y) <= NARAYANI_AURA_RADIUS);
      t.spawnT += dt;
      t.hitFlash = Math.max(0, t.hitFlash - dt * 5);
      t.sinceBlow += dt;
      t.repathIn -= dt;
      if ((t.heroActiveT ?? 0) > 0) t.heroActiveT = Math.max(0, (t.heroActiveT ?? 0) - dt);
      if ((t.cloakedT ?? 0) > 0) t.cloakedT = Math.max(0, (t.cloakedT ?? 0) - dt);
      this.stepBreachCharge(t, dt);
      if (t.heroId === "ashwatthama" && t.hp > 0 && t.hp < t.maxHp) {
        t.hp = Math.min(t.maxHp, t.hp + 24 * dt);
      }
      const pulse = this.auraHealPerSec(t);
      if (pulse > 0) t.hp = Math.min(t.maxHp, t.hp + pulse * dt);
      // Hero-vs-Commander courtyard clash callout!
      if (t.heroId && !this.heroClashDone && !this.commander.dead && Math.hypot(t.x - this.commander.x, t.y - this.commander.y) <= 5.5) {
        this.heroClashDone = true;
        this.events.push({ type: "hero_clash", x: (t.x + this.commander.x) / 2, y: (t.y + this.commander.y) / 2, kind: `${t.heroDef?.name ?? "Hero"} vs ${this.commander.def.name}` });
      }
      const boost = (t.boosted ? VAYAVYA_BOOST : 1) * ((t.heroActiveT ?? 0) > 0 ? 1.55 : 1) * (t.bannerBoosted ? NARAYANI_AURA_BOOST : 1);
      if (t.spawnT < 0.35) continue; // landing
      // Bridges come first: a Setu-Vanara only fights once the moat is spanned.
      if (t.def.id === "setu_vanara" && this.stepBridgeBuilder(t, dt, boost, attackSpeed)) continue;
      // A commander in reach who is in the fight gets fought back.
      const cmd = this.commander;
      if ((cmd.target || cmd.attacking) && this.reachesCommander(t)) {
        t.attacking = true;
        t.facing = cmd.x - t.x - (cmd.y - t.y) >= 0 ? 1 : -1;
        t.cd -= dt * boost;
        if (t.cd <= 0) {
          t.cd = t.def.interval / attackSpeed;
          t.sinceBlow = 0;
          const dmg = t.def.damage * t.power * boost;
          if (t.def.range > 1.5) {
            this.shots.push({
              id: this.nextId++, kind: "troop_arrow", x0: t.x, y0: t.y, x1: cmd.x, y1: cmd.y, t: 0,
              dur: Math.max(0.2, Math.hypot(cmd.x - t.x, cmd.y - t.y) / 11), arc: 1.1, damage: dmg, splash: 0, atCommander: true,
            });
          } else {
            this.damageCommander(dmg);
            this.events.push({ type: "blow", x: t.x, y: t.y, kind: t.def.id });
          }
        }
        continue;
      }
      if (this.focusTargetId != null) {
        const focus = this.buildings.find((b) => b.id === this.focusTargetId && !b.destroyed);
        if (focus && distToBuilding(t.x, t.y, focus) <= this.focusRadius() && t.target !== focus) this.chooseTarget(t);
      }
      if (!t.target || t.target.destroyed) this.chooseTarget(t);
      if (!t.target) {
        t.attacking = false;
        continue;
      }
      if (t.wall && t.wall.destroyed) {
        t.wall = null;
        t.path = this.findPath(t, t.target);
      }
      const goal = t.wall ?? t.target;
      const inReach = distToBuilding(t.x, t.y, goal) <= this.troopRange(t) + t.def.radius;
      if (inReach) {
        this.strike(t, goal, dt, boost, attackSpeed);
        continue;
      }
      const statusSpeedMul = this.tickStatus(t, dt);
      t.attacking = false;
      if (t.def.flying) {
        this.closeIn(t, goal, dt, boost * statusSpeedMul);
        continue;
      }
      if (t.path.length === 0 && t.repathIn <= 0) {
        t.path = this.findPath(t, t.target);
        t.repathIn = 1.5;
      }
      const next = t.path[0];
      // Out of route but not yet in reach (a crowd shoved it back, or the goal is a wall it was
      // told to break): close the last stretch straight on rather than standing about.
      if (!next || t.wall) {
        this.closeIn(t, goal, dt, boost * statusSpeedMul);
        continue;
      }
      const occ = this.buildingAt(next.x, next.y);
      if (occ && occ !== t.target && occ.def.role === "wall") {
        t.wall = occ; // a wall in the way: break it
        this.closeIn(t, occ, dt, boost * statusSpeedMul);
        continue;
      }
      this.walkTo(t, next, dt, boost, statusSpeedMul);
    }

    // Frame-rate-independent crowd separation that never shoves troops inside standing buildings.
    const sepFactor = Math.min(0.4, dt * 15);
    for (let i = 0; i < this.troops.length; i++) {
      const a = this.troops[i];
      for (let j = i + 1; j < this.troops.length; j++) {
        const b = this.troops[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = (a.def.radius + b.def.radius) * 0.8;
        if (d > 0.0001 && d < min) {
          const push = ((min - d) / d) * sepFactor;
          const ax = a.x - dx * push;
          const ay = a.y - dy * push;
          const bx = b.x + dx * push;
          const by = b.y + dy * push;
          if (!this.buildingAt(ax, ay)) {
            a.x = ax;
            a.y = ay;
          }
          if (!this.buildingAt(bx, by)) {
            b.x = bx;
            b.y = by;
          }
        }
      }
    }

    for (let i = this.troops.length - 1; i >= 0; i--) {
      const t = this.troops[i];
      if (t.hp <= 0) {
        this.events.push({ type: "death", x: t.x, y: t.y, kind: t.def.id });
        if (!t.heroId) this.stats.lost[t.def.id] = (this.stats.lost[t.def.id] ?? 0) + 1;
        if (t.heroId === "bhishma") this.startGrandfathersVow();
        this.troops.splice(i, 1);
      }
    }
  }

  /** Runs down a troop's stun, root and slow timers; returns the share of its speed they leave it. */
  private tickStatus(t: Troop, dt: number): number {
    if ((t.stunT ?? 0) > 0) t.stunT = Math.max(0, (t.stunT ?? 0) - dt);
    if ((t.rootT ?? 0) > 0) t.rootT = Math.max(0, (t.rootT ?? 0) - dt);
    if ((t.slowT ?? 0) > 0) t.slowT = Math.max(0, (t.slowT ?? 0) - dt);
    return (t.stunT ?? 0) > 0 ? 0.3 : (t.rootT ?? 0) > 0 ? 0.35 : (t.slowT ?? 0) > 0 ? 0.55 : 1;
  }

  /** Attacks a building in reach, landing a blow each time the cooldown runs out. */
  private strike(t: Troop, goal: Building, dt: number, boost: number, attackSpeed: number): void {
    t.attacking = true;
    const gx = goal.x + goal.size / 2;
    t.facing = gx - t.x + (goal.y + goal.size / 2 - t.y) >= 0 ? 1 : -1;
    t.cd -= dt * boost;
    if (t.cd > 0) return;
    t.cd = t.def.interval / attackSpeed;
    t.sinceBlow = 0;
    this.blow(t, goal, boost);
  }

  /** Walks one step along the troop's path toward `next`, its first waypoint. */
  private walkTo(t: Troop, next: { x: number; y: number }, dt: number, boost: number, statusSpeedMul: number): void {
    const dx = next.x - t.x;
    const dy = next.y - t.y;
    const d = Math.hypot(dx, dy);
    const sprint = this.sprintMul(t);
    boost *= sprint;
    const rx = Math.floor(t.x);
    const ry = Math.floor(t.y);
    const onRubble = rx >= 0 && ry >= 0 && rx < GRID && ry < GRID && this.rubble.has(ry * GRID + rx);
    const rubbleMul = sprint === 1 && t.def.id !== "vanara" && t.def.id !== "mahagaja" && onRubble ? 0.72 : 1;
    const sp = t.def.speed * boost * dt * this.troopTerrainSpeed(t, this.terrainAt(t.x, t.y)) * rubbleMul * statusSpeedMul;
    // A crowd can't all stand on one tile centre: near enough counts, and a waypoint that
    // cannot be reached for a while is skipped.
    t.stall = d < t.stallD - 0.02 ? 0 : t.stall + dt;
    t.stallD = Math.min(t.stallD, d);
    if (d <= Math.max(sp, 0.3) || t.stall > 1.2) {
      t.path.shift();
      t.stall = 0;
      t.stallD = Infinity;
      if (d <= sp) {
        t.x = next.x;
        t.y = next.y;
      }
    } else {
      t.x += (dx / d) * sp;
      t.y += (dy / d) * sp;
    }
    // Screen-right in an isometric view is +x -y; face the way the troop walks.
    if (Math.abs(dx - dy) > 0.01) t.facing = dx - dy > 0 ? 1 : -1;
    t.walkPhase += dt * (6 + t.def.speed * 2.5) * boost;
  }

  /** Walks straight at the nearest point of `goal`, stopping at any other building in the way. */
  private closeIn(t: Troop, goal: Building, dt: number, boost: number): void {
    const px = Math.max(goal.x, Math.min(goal.x + goal.size, t.x));
    const py = Math.max(goal.y, Math.min(goal.y + goal.size, t.y));
    const dx = px - t.x;
    const dy = py - t.y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-4) return;
    boost *= this.sprintMul(t);
    const sp = Math.min(t.def.speed * boost * dt * this.troopTerrainSpeed(t, this.terrainAt(t.x, t.y)), d);
    const nx = t.x + (dx / d) * sp;
    const ny = t.y + (dy / d) * sp;
    const occ = this.buildingAt(nx, ny);
    if (occ && occ !== goal) {
      if (occ.def.role === "wall" && !t.wall) t.wall = occ;
      else t.repathIn = Math.min(t.repathIn, 0.2);
      return;
    }
    t.x = nx;
    t.y = ny;
    if (Math.abs(dx - dy) > 0.01) t.facing = dx - dy > 0 ? 1 : -1;
    t.walkPhase += dt * (6 + t.def.speed * 2.5) * boost;
  }

  private blow(t: Troop, goal: Building, boost: number): void {
    const fav =
      (t.def.favourite === "resource" && goal.def.role === "resource") ||
      (t.def.favourite === "defense" && goal.def.role === "defense") ||
      (t.def.favourite === "wall" && goal.def.role === "wall");
    const dmg = t.def.damage * t.power * boost * (fav ? t.def.favouriteMul : 1) * this.wallDamageMul(t, goal);
    const fromVanara = t.def.id === "vanara";
    if (t.def.burst) {
      // Rock-breaker: one huge blow to every wall nearby, and the Vanara is spent.
      for (const b of this.buildings) {
        if (!b.destroyed && distToBuilding(t.x, t.y, b) <= t.def.burst) {
          this.damageBuilding(b, (b.def.role === "wall" ? t.def.damage * t.def.favouriteMul : t.def.damage) * t.power, fromVanara);
        }
      }
      this.events.push({ type: "burst", x: t.x, y: t.y });
      t.hp = 0;
      return;
    }
    if (t.def.range > 1.5) {
      this.shots.push({
        id: this.nextId++, kind: "troop_arrow", x0: t.x, y0: t.y, x1: goal.x + goal.size / 2, y1: goal.y + goal.size / 2,
        t: 0, dur: Math.max(0.2, Math.hypot(goal.x + goal.size / 2 - t.x, goal.y + goal.size / 2 - t.y) / 11), arc: 1.1,
        damage: dmg, splash: 0, buildingId: goal.id, hex: t.def.id === "mantrika",
      });
      return;
    }
    const gateMul = goal.kind === "kantaka" ? (t.def.id === "mahagaja" ? 2.5 : t.def.id === "gaja" ? 1.45 : 1) : 1;
    const hitDmg = dmg * gateMul;
    this.damageBuilding(goal, hitDmg, fromVanara);
    this.events.push({ type: "blow", x: t.x, y: t.y, kind: t.def.id });
    if (goal.kind === "kantaka" && t.def.id === "gaja") {
      // The iron spikes of the gate bite back at the elephant ramming it.
      this.damageTroop(t, hitDmg * KANTAKA_RECOIL);
      this.events.push({ type: "spikes", x: t.x, y: t.y });
    }
  }

  private stepShots(dt: number): void {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      // Arrows from towers home in on their troop while it lives.
      if (s.troopId !== undefined) {
        const tr = this.troops.find((t) => t.id === s.troopId);
        if (tr) {
          s.x1 = tr.x;
          s.y1 = tr.y;
        }
      }
      s.t += dt;
      if (s.t < s.dur) continue;
      this.shots.splice(i, 1);
      if (s.allied) {
        this.landAlliedShot(s);
        continue;
      }
      if (s.atCommander) {
        this.damageCommander(s.damage);
        continue;
      }
      if (s.kind === "troop_arrow") {
        const b = this.buildings.find((x) => x.id === s.buildingId);
        if (b && !b.destroyed) {
          this.damageBuilding(b, s.damage);
          if (s.hex && !b.destroyed) {
            b.hexT = Math.max(b.hexT ?? 0, MANTRIKA_HEX_SECONDS);
            this.events.push({ type: "mantra_hex", x: b.x + b.size / 2, y: b.y + b.size / 2, kind: b.kind });
          }
        }
        continue;
      }
      if (s.troopId !== undefined) {
        const tr = this.troops.find((t) => t.id === s.troopId);
        if (tr) {
          const projMul = tr.def.id === "narayani" ? 0.65 : 1;
          this.damageTroop(tr, s.damage * projMul * (s.fromCommander ? 1 : this.towerDamageMul(tr)));
        }
      } else if (s.alliedTurretId !== undefined && s.splash <= 0) {
        const at = this.alliedTurrets.find((a) => a.id === s.alliedTurretId);
        if (at) this.damageAlliedTurret(at, s.damage);
      } else {
        this.damageAlliedTurretsAround(s.x1, s.y1, s.splash, s.damage);
        for (const tr of this.troops) {
          if (tr.def.flying) continue;
          const dx = tr.x - s.x1;
          const dy = tr.y - s.y1;
          const dist = Math.hypot(dx, dy);
          if (dist <= s.splash + tr.def.radius) {
            const isFire = s.kind === "fireball" || s.kind === "jwala_ball";
            const resistMul = (tr.def.id === "mahagaja" && isFire ? 0.6 : tr.def.id === "narayani" ? 0.65 : 1) * (isFire && tr.fireWard ? 0.5 : 1);
            this.damageTroop(tr, s.damage * resistMul * this.towerDamageMul(tr));
            // Physical splash knockback (rejected if it would push into a standing building).
            if (dist > 0.01 && (s.kind === "ball" || isFire)) {
              const kb = (s.kind === "fireball" ? 0.26 : 0.16) * this.knockbackMul();
              const nx = tr.x + (dx / dist) * kb;
              const ny = tr.y + (dy / dist) * kb;
              if (!this.buildingAt(nx, ny)) {
                tr.x = nx;
                tr.y = ny;
              }
            }
            // War elephants briefly recoil from Agni Kund fireballs (Mahagaja resists).
            if (s.kind === "fireball" && tr.def.id === "gaja") tr.cd += 0.35;
          }
        }
        if (s.kind === "fireball" || s.kind === "jwala_ball") this.igniteBridgesInRadius(s.x1, s.y1, s.splash);
        if (s.kind === "jwala_ball") {
          this.zones.push({ id: this.nextId++, spell: "agneya", enemyFire: true, x: s.x1, y: s.y1, t: 0, dur: JWALA_FIRE_SECONDS, radius: s.splash });
        }
      }
      this.events.push({ type: "hit", x: s.x1, y: s.y1, kind: s.kind });
    }
  }

  private damageTroop(t: Troop, amount: number): void {
    let rem = t.shielded ? amount * KAVACHA_DAMAGE_MUL : amount;
    if ((t.heroArmor ?? 0) > 0) {
      const absorb = Math.min(t.heroArmor!, rem);
      t.heroArmor! -= absorb;
      rem -= absorb;
    }
    if (rem <= 0) {
      t.hitFlash = 0.5;
      return;
    }
    if (t.heroId === "bhishma" && !t.icchaUsed && t.hp - rem <= 0) {
      t.icchaUsed = true;
      this.startGrandfathersVow();
      t.hp = 1;
      t.heroActiveT = Math.max(t.heroActiveT ?? 0, 3.5);
      t.hitFlash = 1;
      this.events.push({ type: "hero_ability", x: t.x, y: t.y, kind: "Iccha Mrityu!" });
      return;
    }
    t.hp -= rem;
    t.hitFlash = 1;
  }

  /** `fromVanara` marks a Vanara's own blow: a wall it brings down leaves a fresh breach for Breach-Charge. */
  damageBuilding(b: Building, amount: number, fromVanara = false): void {
    if (b.destroyed || amount <= 0) return;
    const before = b.hp;
    b.hp = Math.max(0, b.hp - amount);
    b.hitFlash = 1;
    const frac = (before - b.hp) / b.maxHp;
    const g = Math.min(b.goldLeft, b.goldMax * frac);
    const r = Math.min(b.grainLeft, b.grainMax * frac);
    b.goldLeft -= g;
    b.grainLeft -= r;
    this.gold += g;
    this.grain += r;
    if (b.hp > 0) return;
    b.destroyed = true;
    b.collapseT = 0.45;
    b.burnT = 0;
    if (b.kind === "trigger_peetha" && !b.captured) {
      b.captured = true;
      b.captureProgress = 1;
      this.stats.peethaCaptured = true;
      this.events.push({ type: "trigger_captured", x: b.x + b.size / 2, y: b.y + b.size / 2 });
    }
    this.gold += b.goldLeft;
    this.grain += b.grainLeft;
    b.goldLeft = 0;
    b.grainLeft = 0;
    for (let i = b.x; i < b.x + b.size; i++) {
      for (let j = b.y; j < b.y + b.size; j++) {
        this.cells[j * GRID + i] = null;
        if (b.def.role !== "wall") continue;
        this.rubble.add(j * GRID + i);
        if (fromVanara) this.freshBreach[j * GRID + i] = SYNERGY_BREACH_WINDOW;
      }
    }
    this.events.push({ type: "destroy", x: b.x + b.size / 2, y: b.y + b.size / 2, kind: b.kind, value: b.size });
    // Volatile Agni Kund chain-reaction: destroying a fire mortar blasts adjacent walls & buildings!
    if (b.kind === "agni_kund") {
      const cx = b.x + b.size / 2;
      const cy = b.y + b.size / 2;
      this.events.push({ type: "chain_blast", x: cx, y: cy });
      this.igniteBridgesInRadius(cx, cy, AGNI_CHAIN_RADIUS);
      for (const adj of this.buildings) {
        if (!adj.destroyed && adj !== b && distToBuilding(cx, cy, adj) <= AGNI_CHAIN_RADIUS) {
          this.damageBuilding(adj, adj.def.role === "wall" ? AGNI_CHAIN_DAMAGE * 1.4 : AGNI_CHAIN_DAMAGE);
        }
      }
    }
    if (b.def.role === "wall") return;
    const tapasGain = b.kind === "mandir" || b.kind === "tapa_stambha" ? 18 : b.def.role === "defense" ? 12 : 8;
    this.addRaidTapas(tapasGain + this.bonusTapas(b), b.x + b.size / 2, b.y + b.size / 2);
    const counted = this.buildings.filter((x) => x.def.role !== "wall");
    this.percent = Math.round((counted.filter((x) => x.destroyed).length / counted.length) * 100);
    if (b.def.role === "core") this.coreDown = true;
    const stars = (this.percent >= 50 ? 1 : 0) + (this.coreDown ? 1 : 0) + (this.percent >= 100 ? 1 : 0);
    if (stars > this.stars) {
      this.stars = stars;
      this.events.push({ type: "star", x: b.x + b.size / 2, y: b.y + b.size / 2, value: stars });
    }
  }

  /** Builds Raid Tapas from destroyed structures; every 100 Tapas grants +1 bonus Astra charge! */
  addRaidTapas(amount: number, x: number, y: number): void {
    if (amount <= 0) return;
    this.raidTapas += amount;
    while (this.raidTapas >= 100) {
      this.raidTapas -= 100;
      const unlocked = SPELL_ORDER.filter((id) => (this.plan.spells[id] ?? 0) > 0);
      const pool = unlocked.length > 0 ? unlocked : (["agneya"] as SpellId[]);
      pool.sort((a, b) => (this.spells[a] ?? 0) - (this.spells[b] ?? 0));
      const pick = pool[0];
      this.spells[pick] = (this.spells[pick] ?? 0) + 1;
      this.events.push({ type: "tapas_boon", x, y, kind: pick });
    }
  }
}
