/**
 * ASTRA — Vyuha War: Fortress Raid. Data model.
 *
 * Troops, fortress buildings, battlefield astras (spells) and the ten fortress layouts, one per
 * campaign foe. Coordinates are tiles on a GRID x GRID square; a building at (x, y) with size s
 * covers tiles x..x+s-1, y..y+s-1.
 */
import { LADDER } from "../ai/roster";
import type { WarriorId } from "../engine/types";

export const GRID = 24;

// --- Troops -----------------------------------------------------------------------------------

export type TroopId = "padati" | "dhanurdhara" | "ashvarohi" | "gaja" | "vanara" | "garuda" | "mahagaja" | "mantrika" | "narayani" | "setu_vanara";
/** What a troop walks to first. Falls back to "any" when none of its favourites stand. */
export type TroopFavourite = "any" | "defense" | "resource" | "wall";

export interface TroopDef {
  id: TroopId;
  name: string;
  blurb: string;
  hp: number;
  damage: number;
  /** Seconds between blows. */
  interval: number;
  /** Tiles per second. */
  speed: number;
  /** Reach in tiles, measured to the target building's edge. */
  range: number;
  favourite: TroopFavourite;
  /** Damage multiplier against its favourite target. */
  favouriteMul: number;
  /** Footprint radius in tiles (also scales the drawing). */
  radius: number;
  /** Explodes on its first blow, damaging walls in this radius (Vanara rock-breakers). */
  burst?: number;
  /** Flies over walls, moats, rubble, and ground-only defenses (Garuda). */
  flying?: boolean;
  color: string;
  trim: string;
}

export const TROOPS: Record<TroopId, TroopDef> = {
  padati: {
    id: "padati", name: "Padati", blurb: "Sword infantry. Strikes the nearest building.",
    hp: 120, damage: 14, interval: 0.9, speed: 1.55, range: 0.55, favourite: "any", favouriteMul: 1,
    radius: 0.32, color: "#e0873e", trim: "#ffd98a",
  },
  dhanurdhara: {
    id: "dhanurdhara", name: "Dhanurdhara", blurb: "Archers. Shoot over walls from range.",
    hp: 50, damage: 11, interval: 1.0, speed: 1.75, range: 3.4, favourite: "any", favouriteMul: 1,
    radius: 0.28, color: "#4fb07a", trim: "#d8ffcf",
  },
  ashvarohi: {
    id: "ashvarohi", name: "Ashvarohi", blurb: "Riders. Race for treasuries and granaries, 2x damage there.",
    hp: 95, damage: 16, interval: 0.8, speed: 2.9, range: 0.6, favourite: "resource", favouriteMul: 2,
    radius: 0.36, color: "#3f7fd6", trim: "#cfe3ff",
  },
  gaja: {
    id: "gaja", name: "Gaja", blurb: "War elephants. Huge and slow; go only for towers and cannons.",
    hp: 1100, damage: 42, interval: 1.6, speed: 0.95, range: 0.75, favourite: "defense", favouriteMul: 1,
    radius: 0.62, color: "#8d8a99", trim: "#ff9d2e",
  },
  vanara: {
    id: "vanara", name: "Vanara", blurb: "Rock-breakers. Leap at walls and shatter them.",
    hp: 45, damage: 70, interval: 1.0, speed: 2.6, range: 0.5, favourite: "wall", favouriteMul: 14,
    radius: 0.28, burst: 1.4, color: "#9a5b2e", trim: "#ffcf7a",
  },
  garuda: {
    id: "garuda", name: "Garuda", blurb: "Celestial eagles. Fly over walls and moats to hunt arrow towers & Astra turrets.",
    hp: 185, damage: 28, interval: 1.0, speed: 2.35, range: 0.9, favourite: "defense", favouriteMul: 1.35,
    radius: 0.4, flying: true, color: "#d99b26", trim: "#fff0a8",
  },
  mahagaja: {
    id: "mahagaja", name: "Mahagaja", blurb: "Four-tusked siege elephant. Ignores rubble & gate spikes, resists fire, crushes Kantaka gates.",
    hp: 2100, damage: 78, interval: 1.75, speed: 0.9, range: 0.85, favourite: "defense", favouriteMul: 1,
    radius: 0.72, color: "#d4dce8", trim: "#ffd452",
  },
  mantrika: {
    id: "mantrika", name: "Mantrika", blurb: "Battle mystics. Hex bolts strip Tapa-Stambha wards, silence Mandirs & slow defenses.",
    hp: 95, damage: 22, interval: 1.4, speed: 1.55, range: 4.1, favourite: "defense", favouriteMul: 1,
    radius: 0.3, color: "#7a3db8", trim: "#e5a8ff",
  },
  narayani: {
    id: "narayani", name: "Narayani Sena", blurb: "Krishna's elite phalanx. -35% arrow/splash damage & rallies nearby Padati and Ashvarohi.",
    hp: 460, damage: 34, interval: 0.85, speed: 1.75, range: 0.65, favourite: "any", favouriteMul: 1,
    radius: 0.38, color: "#1f5aa6", trim: "#ffd84d",
  },
  setu_vanara: {
    id: "setu_vanara", name: "Setu-Vanara", blurb: "Nala's bridge-builders. Span moats with timber causeways, then fight with mallets.",
    hp: 110, damage: 18, interval: 0.9, speed: 2.1, range: 0.55, favourite: "any", favouriteMul: 1,
    radius: 0.3, color: "#b5733a", trim: "#ffe0a0",
  },
};

export const TROOP_ORDER: TroopId[] = ["padati", "dhanurdhara", "ashvarohi", "gaja", "vanara", "garuda", "mahagaja", "mantrika", "narayani", "setu_vanara"];

/** Housing slots each troop occupies in a raid army. */
export const HOUSING: Record<TroopId, number> = {
  padati: 1, dhanurdhara: 1, vanara: 1, ashvarohi: 2, mantrika: 2, setu_vanara: 2, narayani: 3, garuda: 3, gaja: 5, mahagaja: 7,
};

/** Total housing an army occupies. */
export function armyHousing(army: Record<TroopId, number>): number {
  let n = 0;
  for (const id of TROOP_ORDER) n += (army[id] ?? 0) * HOUSING[id];
  return n;
}

/** A troop is unlocked for a chapter when that durg's default army includes it. */
export function troopUnlocked(chapter: number, id: TroopId): boolean {
  return (fortressPlan(chapter).army[id] ?? 0) > 0;
}

/** Housing budget for a chapter, taken from its default army. */
export function housingBudget(chapter: number): number {
  return armyHousing(fortressPlan(chapter).army);
}

// --- Troop levels (the Armoury) -----------------------------------------------------------------

export const MAX_TROOP_LEVEL = 5;
/** Each level past the first adds this share of base hit points and damage. */
export const LEVEL_STEP = 0.12;
export type TroopLevels = Record<TroopId, number>;

export function baseLevels(): TroopLevels {
  return { padati: 1, dhanurdhara: 1, ashvarohi: 1, gaja: 1, vanara: 1, garuda: 1, mahagaja: 1, mantrika: 1, narayani: 1, setu_vanara: 1 };
}

export function clampLevel(lvl: number): number {
  return Math.max(1, Math.min(MAX_TROOP_LEVEL, Math.floor(Number(lvl) || 1)));
}

/** Hit point and damage multiplier for a troop level. */
export function levelMul(lvl: number): number {
  return 1 + LEVEL_STEP * (clampLevel(lvl) - 1);
}

const UPGRADE_BASE: Record<TroopId, number> = {
  padati: 250, dhanurdhara: 300, ashvarohi: 350, gaja: 500, vanara: 300, garuda: 450,
  mahagaja: 650, mantrika: 420, narayani: 520, setu_vanara: 380,
};

/** Gold and grain to raise a troop from `lvl` to `lvl + 1`; null at the top level. */
export function upgradeCost(id: TroopId, lvl: number): { gold: number; grain: number } | null {
  const l = clampLevel(lvl);
  if (l >= MAX_TROOP_LEVEL) return null;
  const gold = UPGRADE_BASE[id] * l;
  return { gold, grain: Math.round(gold * 0.75) };
}

// --- Fortress commanders ----------------------------------------------------------------------

/** How a commander fights: sword and shield, bow, or a giant with a mace. */
export type CommanderStyle = "blade" | "bow" | "giant";
/**
 * Once a fight starts each commander uses a signature move:
 * - rage: below half health, heals and fights faster for a while (once);
 * - volley: every few seconds, a rain of arrows on the troop being shot at;
 * - quake: every few seconds, a ground slam that hurts every troop nearby.
 */
export type CommanderAbility = "rage" | "volley" | "quake";

export interface CommanderDef {
  name: string;
  style: CommanderStyle;
  ability: CommanderAbility;
  abilityName: string;
  hp: number;
  damage: number;
  interval: number;
  range: number;
  speed: number;
  radius: number;
  color: string;
  trim: string;
  battleCry: string;
}

const STYLE_STATS: Record<CommanderStyle, Pick<CommanderDef, "hp" | "damage" | "interval" | "range" | "speed" | "radius">> = {
  blade: { hp: 1000, damage: 32, interval: 1.0, range: 0.7, speed: 1.7, radius: 0.42 },
  bow: { hp: 850, damage: 20, interval: 1.15, range: 3.8, speed: 1.5, radius: 0.4 },
  giant: { hp: 1800, damage: 48, interval: 1.7, range: 0.95, speed: 1.05, radius: 0.6 },
};

const commander = (
  name: string, style: CommanderStyle, ability: CommanderAbility, abilityName: string, color: string, trim: string, battleCry: string
): CommanderDef => ({ name, style, ability, abilityName, color, trim, battleCry, ...STYLE_STATS[style] });

/** One commander per fortress, in campaign order (the durg's namesake). */
export const COMMANDERS: CommanderDef[] = [
  commander("Susharma", "blade", "rage", "Oath of the Samsaptakas", "#8e2a3a", "#ffd34d", "The Samsaptakas have sworn: victory or death!"),
  commander("Jayadratha", "blade", "rage", "Boon of Shiva", "#5a3a8a", "#e8d8ff", "Hold the Sindhu walls until the sun sets!"),
  commander("Bhagadatta", "giant", "quake", "Supratika's Charge", "#6a5a3a", "#ffcf7a", "Tremble before Supratika of Pragjyotisha!"),
  commander("Ashvatthama", "bow", "volley", "Narayanastra", "#3a5a8a", "#cfe3ff", "Feel the wrath of Drona's undying son!"),
  commander("Dronacharya", "bow", "volley", "Acharya's Rain", "#d8d0c0", "#b5651d", "Break my Chakravyuha if you have learned well."),
  commander("Bhishma", "bow", "volley", "Arrow Bed", "#f2eee0", "#4fb0d0", "None pass the Grandfather's bow unscathed!"),
  commander("Karna", "bow", "volley", "Vijaya's Fury", "#c9822a", "#ffe45c", "Come! Let Vijaya and Gandiva settle fate!"),
  commander("Kumbhakarna", "giant", "quake", "Waking Roar", "#5a4a40", "#ff9d2e", "Who dares wake the colossus of Lanka?!"),
  commander("Indrajit", "bow", "volley", "Serpent Shower", "#2a3a5a", "#9ad0ff", "Strike shadows in the clouds of Nikumbhila!"),
  commander("Ravana", "giant", "rage", "Ten-Headed Fury", "#4a1a1a", "#ffd34d", "Golden Lanka shall swallow your army whole!"),
];

/** Tiles from his post within which a commander notices troops, and how far he will chase. */
export const COMMANDER_GUARD = 5.5;
export const COMMANDER_LEASH = 7.5;
export const COMMANDER_ABILITY_CD = 11;
export const RAGE_HEAL = 0.3;
export const RAGE_SECONDS = 7;
export const RAGE_SPEED = 1.6;
export const VOLLEY_RADIUS = 2.0;
export const VOLLEY_DAMAGE = 38;
export const QUAKE_RADIUS = 2.4;
export const QUAKE_DAMAGE = 45;

export function commanderFor(chapter: number): CommanderDef {
  return COMMANDERS[Math.max(0, Math.min(COMMANDERS.length - 1, chapter))];
}

/** Extra gold and grain the commander carries, dropped when he falls. */
export function commanderBounty(chapter: number): number {
  return 150 + 60 * Math.max(0, chapter);
}

// --- Deployable Player Hero Warriors -----------------------------------------------------------

export type HeroAbilityKind = "volley" | "kavacha" | "vow" | "rally" | "quake" | "cloak" | "wrath";

// Passive Command Traits (mirrored 1:1 in the Godot port). Radii are in tiles, durations in seconds.

/** Tiles around a Focus-Fire target within which troops obey the order (Drona's reaches the whole map). */
export const FOCUS_FIRE_RADIUS = 7;
/** Arjuna, Gandiva Sight: Dhanurdhara and Mantrika attack range. */
export const TRAIT_ARJUNA_RANGE_MUL = 1.2;
/** Karna, Kavacha Aura: tower damage taken by melee allies near him. */
export const TRAIT_KARNA_AURA_RADIUS = 4;
export const TRAIT_KARNA_TOWER_DMG_MUL = 0.85;
/** Troops with a shorter attack range than this count as melee for Kavacha Aura. */
export const TRAIT_KARNA_MELEE_RANGE = 2;
/** Bhishma, Grandfather's Vow: army attack speed after Iccha Mrityu or his fall. */
export const TRAIT_BHISHMA_VOW_DUR = 6.0;
export const TRAIT_BHISHMA_ASPD_MUL = 1.35;
/** Ashvatthama, Chintamani Pulse: healing per second for allies near him. */
export const TRAIT_ASHWATTHAMA_PULSE_RADIUS = 4;
export const TRAIT_ASHWATTHAMA_HEAL_PS = 6;
/** Bhagadatta, Supratika Might: Gaja and Mahagaja damage to walls and gates. */
export const TRAIT_BHAGADATTA_WALL_MUL = 1.25;
/** Kumbhakarna, Colossus Anchor: share of gust and blast knockback troops still take. */
export const TRAIT_KUMBHAKARNA_KB_MUL = 0.5;
/** Indrajit, Mayavi Veil: allies near him are hidden from towers just after he deploys. */
export const TRAIT_INDRAJIT_VEIL_DUR = 4.0;
export const TRAIT_INDRAJIT_VEIL_RADIUS = 4;
/** Ravana, Lanka Plunder: extra Raid Tapas per destroyed defense. */
export const TRAIT_RAVANA_DEFENSE_TAPAS = 10;

export interface RaidHeroDef {
  id: WarriorId;
  name: string;
  title: string;
  style: CommanderStyle;
  ability: HeroAbilityKind;
  abilityName: string;
  abilityBlurb: string;
  /** Passive Command Trait: what this hero gives the whole army just by leading it. */
  traitName: string;
  traitBlurb: string;
  hp: number;
  damage: number;
  interval: number;
  speed: number;
  range: number;
  favourite: TroopFavourite;
  radius: number;
  color: string;
  trim: string;
}

export const RAID_HEROES: Record<WarriorId, RaidHeroDef> = {
  arjuna: {
    id: "arjuna", name: "Arjuna", title: "Wielder of Gandiva", style: "bow",
    ability: "volley", abilityName: "Gandiva Volley", abilityBlurb: "6s rapid-fire + 3 piercing shafts at nearest defense.",
    traitName: "Gandiva Sight", traitBlurb: "Allied Dhanurdhara & Mantrika gain +20% attack range.",
    hp: 960, damage: 46, interval: 0.9, speed: 1.85, range: 4.3, favourite: "defense", radius: 0.44,
    color: "#2b6eb8", trim: "#ffe078",
  },
  ekalavya: {
    id: "ekalavya", name: "Ekalavya", title: "Nishada Marksman", style: "bow",
    ability: "volley", abilityName: "Silent Barrage", abilityBlurb: "Ignores slope drag + 3 precision shafts.",
    traitName: "Forest Stride", traitBlurb: "Allied troops climb slopes at full speed.",
    hp: 860, damage: 50, interval: 0.85, speed: 2.15, range: 4.1, favourite: "defense", radius: 0.42,
    color: "#2d8a5a", trim: "#d6ffd0",
  },
  karna: {
    id: "karna", name: "Karna", title: "Son of Surya", style: "bow",
    ability: "kavacha", abilityName: "Kavacha & Vasavi", abilityBlurb: "+420 golden Kavacha armor + piercing Vasavi lance.",
    traitName: "Kavacha Aura", traitBlurb: "Melee allies within 4 tiles of Karna take -15% tower damage.",
    hp: 1120, damage: 48, interval: 0.95, speed: 1.75, range: 3.9, favourite: "defense", radius: 0.45,
    color: "#c97a22", trim: "#ffe866",
  },
  bhishma: {
    id: "bhishma", name: "Bhishma", title: "Grandfather of Kurus", style: "bow",
    ability: "vow", abilityName: "Vow of the Grandfather", abilityBlurb: "Survives lethal blow once + heals & rallies nearby troops.",
    traitName: "Grandfather's Vow", traitBlurb: "Iccha Mrityu or his fall grants all troops +35% attack speed for 6s.",
    hp: 1380, damage: 42, interval: 1.0, speed: 1.55, range: 3.8, favourite: "defense", radius: 0.46,
    color: "#e8e2d2", trim: "#62c8e8",
  },
  drona: {
    id: "drona", name: "Dronacharya", title: "Acharya of the Bow", style: "bow",
    ability: "rally", abilityName: "Vyuha Command", abilityBlurb: "Heals & hastes allied troops within 6 tiles.",
    traitName: "Acharya's Command", traitBlurb: "Focus-Fire orders reach every troop on the map.",
    hp: 1020, damage: 44, interval: 0.95, speed: 1.7, range: 4.0, favourite: "any", radius: 0.44,
    color: "#d8c8a8", trim: "#c87222",
  },
  ashwatthama: {
    id: "ashwatthama", name: "Ashvatthama", title: "The Undying", style: "blade",
    ability: "wrath", abilityName: "Chintamani Wrath", abilityBlurb: "Passive regen + fiery Agneyastra burst & rage.",
    traitName: "Chintamani Pulse", traitBlurb: "Allied troops within 4 tiles of Ashvatthama regenerate +6 HP/s.",
    hp: 1220, damage: 54, interval: 0.9, speed: 1.85, range: 1.1, favourite: "defense", radius: 0.45,
    color: "#b84434", trim: "#ffb26b",
  },
  bhagadatta: {
    id: "bhagadatta", name: "Bhagadatta", title: "Rider of Supratika", style: "giant",
    ability: "quake", abilityName: "Supratika Slam", abilityBlurb: "Earth-shattering quake that crushes walls & towers.",
    traitName: "Supratika Might", traitBlurb: "Allied Gaja & Mahagaja deal +25% damage to walls & gates.",
    hp: 1750, damage: 62, interval: 1.4, speed: 1.25, range: 1.15, favourite: "defense", radius: 0.62,
    color: "#6b7ea8", trim: "#ffd278",
  },
  kumbhakarna: {
    id: "kumbhakarna", name: "Kumbhakarna", title: "Colossus of Lanka", style: "giant",
    ability: "quake", abilityName: "Waking Quake", abilityBlurb: "Colossal tank + devastating ground slam.",
    traitName: "Colossus Anchor", traitBlurb: "Allied troops take -50% knockback from gusts & cannon blasts.",
    hp: 2150, damage: 72, interval: 1.55, speed: 1.1, range: 1.2, favourite: "defense", radius: 0.66,
    color: "#7a4440", trim: "#ff9d42",
  },
  indrajit: {
    id: "indrajit", name: "Indrajit", title: "Meghanada", style: "bow",
    ability: "cloak", abilityName: "Mayavi Cloak", abilityBlurb: "4.5s untargetable stealth + 3 serpent shafts.",
    traitName: "Mayavi Veil", traitBlurb: "For 4s after he deploys, allies within 4 tiles are hidden from towers.",
    hp: 940, damage: 48, interval: 0.9, speed: 1.95, range: 4.2, favourite: "defense", radius: 0.44,
    color: "#44548a", trim: "#a8d8ff",
  },
  ravana: {
    id: "ravana", name: "Ravana", title: "King of Lanka", style: "giant",
    ability: "wrath", abilityName: "Dashamukha Fury", abilityBlurb: "Massive heal, 6s rage & cosmic flame blast.",
    traitName: "Lanka Plunder", traitBlurb: "Every destroyed defense grants +10 extra Raid Tapas.",
    hp: 1850, damage: 68, interval: 1.2, speed: 1.45, range: 1.3, favourite: "any", radius: 0.58,
    color: "#6e1f24", trim: "#ffd65c",
  },
};

export function heroFor(id: WarriorId): RaidHeroDef {
  return RAID_HEROES[id] ?? RAID_HEROES.arjuna;
}

// --- Astras (spells) --------------------------------------------------------------------------

export type SpellId = "agneya" | "indra" | "vayavya" | "varuna" | "parvata" | "sammohana" | "kavacha" | "pratibimba";

export interface SpellDef {
  id: SpellId;
  name: string;
  blurb: string;
  radius: number;
  /** Seconds the effect lasts (0 = instant). */
  duration: number;
  color: string;
}

export const SPELLS: Record<SpellId, SpellDef> = {
  agneya: { id: "agneya", name: "Agneyastra", blurb: "Rain of fire; bonus burn on wooden camps & granaries.", radius: 2.4, duration: 3, color: "#ff7a2e" },
  indra: { id: "indra", name: "Indrastra", blurb: "A thunderbolt for one stronghold.", radius: 1.4, duration: 0, color: "#ffe45c" },
  vayavya: { id: "vayavya", name: "Vayavyastra", blurb: "Wind of fury: troops inside move and strike faster.", radius: 3.0, duration: 8, color: "#c77dff" },
  varuna: { id: "varuna", name: "Varunastra", blurb: "Healing rain; quenches fire mortars & shields troops from fire.", radius: 3.2, duration: 6.5, color: "#4fd0ff" },
  parvata: { id: "parvata", name: "Parvatastra", blurb: "Crushes walls & fills moats/slopes into flat stone causeways.", radius: 2.2, duration: 0, color: "#d8a868" },
  sammohana: { id: "sammohana", name: "Sammohanastra", blurb: "Slumber mist: puts defending towers & Commander to sleep.", radius: 3.2, duration: 6.5, color: "#b69eff" },
  kavacha: { id: "kavacha", name: "Kavacha Dome", blurb: "Divine shield dome: -65% incoming tower, fire & Astra damage + cleanses stuns.", radius: 3.4, duration: 7.0, color: "#ffd84d" },
  pratibimba: { id: "pratibimba", name: "Pratibimba Astra", blurb: "Mirror phantom: clones an enemy defense for 9s to turn its fire on the fort.", radius: 2.2, duration: 9.0, color: "#7ef0ff" },
};

export const SPELL_ORDER: SpellId[] = ["agneya", "indra", "vayavya", "varuna", "parvata", "sammohana", "kavacha", "pratibimba"];
/** Pratibimba Astra: the phantom's share of its source's hit points, its lifetime (s) and its distance from the source's centre (tiles). */
export const PRATIBIMBA_HP_FRAC = 0.35;
export const PRATIBIMBA_DURATION = 9.0;
export const PRATIBIMBA_SPAWN_OFFSET = 1.35;
/** Damage the fire rain deals to each building over its whole duration. */
export const AGNEYA_TOTAL = 520;
export const INDRA_DAMAGE = 700;
export const PARVATA_DAMAGE = 340;
export const VAYAVYA_BOOST = 1.6;
export const VARUNA_HEAL_PER_SEC = 95;
export const VARUNA_QUENCH_SECONDS = 8;
export const KAVACHA_DAMAGE_MUL = 0.35;

/** Gentler defense-damage scaling on late Durgs so fire/AoE towers stay dangerous without one-shotting squads. */
export function defenseDamageMul(level: number): number {
  return 1 + Math.max(0, level - 1) * 0.78;
}

// --- Buildings --------------------------------------------------------------------------------

export type BuildingKind =
  | "rajmahal" // the palace: the fortress core
  | "dhanush_burj" // archer tower (hits air & ground)
  | "sahasra_burj" // 10-arrow volley tower (scales range with durg rating, hits air & ground)
  | "shataghni" // bronze cannon (ground only)
  | "jwala_yantra" // fireball launcher: rolling low-arc fireballs with no blind spot + ground fire trail
  | "agni_kund" // fire mortar (ground only, explodes on destruction)
  | "tapa_stambha" // mantric obelisk: intercepts offensive Astras in radius
  | "vayu_stambha" // wind repulsor tower: blasts directional gale pushing Garudas & Ashvarohi back
  | "astra_turret" // Divya-Astra turret: fires map-wide astras while linked trigger_peetha is held
  | "trigger_peetha" // Sankalpa Peetha: capturable courtyard shrine that powers linked Astra Turrets
  | "kosha" // treasury
  | "anna" // granary
  | "shivir" // army camp
  | "mandir" // shrine (heals commander & nearby defenses)
  | "kantaka" // Kantaka Dwar: iron-spiked gate that wounds the elephants ramming it
  | "wall";

export type TurretAstra = "agni" | "vajra" | "parvata" | "naga_pasha" | "soma_freeze" | "shakti";

export const TRIGGER_CAPTURE_RADIUS = 2.6;
export const TRIGGER_CAPTURE_SECONDS = 3.0;
export const ASTRA_TURRET_INTERVAL = 18.0;
export const MANTRIKA_HEX_SECONDS = 4.5;
export const NARAYANI_AURA_RADIUS = 2.6;
export const NARAYANI_AURA_BOOST = 1.2;
export const VAYU_GUST_PUSH = 1.6;
export const JWALA_FIRE_SECONDS = 2.0;
export const JWALA_FIRE_DPS = 10;

/** Chapter-themed Divya Astra loaded into a Durg's Astra Turret. */
export function turretAstraFor(chapter: number): TurretAstra {
  const order: TurretAstra[] = ["agni", "vajra", "parvata", "naga_pasha", "soma_freeze", "shakti"];
  return order[Math.max(0, chapter) % order.length];
}

export type FortressArchetype = "sthala" | "giri" | "agni" | "chakra" | "jala" | "swarna";

export interface ArchetypeDef {
  id: FortressArchetype;
  name: string;
  rule: string;
  color: string;
}

export const ARCHETYPES: Record<FortressArchetype, ArchetypeDef> = {
  sthala: { id: "sthala", name: "Sthala Durg", rule: "Open Kurukshetra vanguard bastion", color: "#e8c488" },
  giri: { id: "giri", name: "Giri Durg", rule: "Hill citadel · +15% defence range from high ground", color: "#d4b48a" },
  agni: { id: "agni", name: "Agni Durg", rule: "Fire bastion · heavy Agni Kund mortars (all Agni Kunds detonate when destroyed)", color: "#ff9a52" },
  chakra: { id: "chakra", name: "Chakra Durg", rule: "Walled labyrinth · Tapa-Stambha wards & healing Mandirs", color: "#d8a8ff" },
  jala: { id: "jala", name: "Jala Durg", rule: "Water fortress · Parikha moat & anti-Astra obelisk", color: "#78d4ff" },
  swarna: { id: "swarna", name: "Swarna Durg", rule: "Golden Citadel of Lanka · twin Tapa-Stambha wards", color: "#ffe066" },
};

export function archetypeFor(chapter: number): FortressArchetype {
  if (chapter <= 0) return "sthala";
  if (chapter <= 2) return "giri";
  if (chapter === 3) return "agni";
  if (chapter <= 5) return "chakra";
  if (chapter <= 8) return "jala";
  return "swarna";
}

/** Interactive fortress structure constants. */
export const STAMBHA_RADIUS = 5.5;
export const STAMBHA_RECOIL = 200;
export const MANDIR_HEAL_RADIUS = 5.5;
export const MANDIR_HEAL_RATE = 14;
export const AGNI_CHAIN_RADIUS = 2.8;
export const AGNI_CHAIN_DAMAGE = 240;

export type BuildingRole = "core" | "defense" | "resource" | "other" | "wall";

export interface BuildingDef {
  kind: BuildingKind;
  name: string;
  role: BuildingRole;
  size: number;
  hp: number;
  /** Defences only. */
  range?: number;
  minRange?: number;
  damage?: number;
  interval?: number;
  splash?: number;
  /** True if this defence can hit flying units (Garudas). */
  airTarget?: boolean;
  /** Simultaneous arrows fired per volley (Sahasra-Dhanush = 10). */
  volleyCount?: number;
  /** Loot stored, released in proportion to damage. */
  gold?: number;
  grain?: number;
}

export const BUILDINGS: Record<BuildingKind, BuildingDef> = {
  rajmahal: { kind: "rajmahal", name: "Rajmahal", role: "core", size: 4, hp: 2600, gold: 500, grain: 500 },
  dhanush_burj: { kind: "dhanush_burj", name: "Dhanush Burj", role: "defense", size: 3, hp: 900, range: 7, damage: 15, interval: 0.85, airTarget: true },
  sahasra_burj: { kind: "sahasra_burj", name: "Sahasra-Dhanush", role: "defense", size: 3, hp: 1000, range: 7.2, damage: 4.5, interval: 2.6, airTarget: true, volleyCount: 10 },
  shataghni: { kind: "shataghni", name: "Shataghni", role: "defense", size: 3, hp: 1050, range: 6.5, damage: 44, interval: 1.8, splash: 0.9 },
  jwala_yantra: { kind: "jwala_yantra", name: "Jwala-Yantra", role: "defense", size: 3, hp: 960, range: 7.5, damage: 26, interval: 3.4, splash: 1.35 },
  agni_kund: { kind: "agni_kund", name: "Agni Kund", role: "defense", size: 3, hp: 900, range: 9.5, minRange: 3.5, damage: 36, interval: 4.6, splash: 1.6 },
  tapa_stambha: { kind: "tapa_stambha", name: "Tapa-Stambha", role: "defense", size: 2, hp: 780, range: STAMBHA_RADIUS },
  vayu_stambha: { kind: "vayu_stambha", name: "Vayu-Stambha", role: "defense", size: 2, hp: 760, range: 5.2, damage: 8, interval: 3.6, airTarget: true },
  astra_turret: { kind: "astra_turret", name: "Divya-Astra Turret", role: "defense", size: 2, hp: 820, range: 24, damage: 22, interval: ASTRA_TURRET_INTERVAL, splash: 2.0, airTarget: true },
  trigger_peetha: { kind: "trigger_peetha", name: "Sankalpa Peetha", role: "other", size: 2, hp: 520 },
  kosha: { kind: "kosha", name: "Kosha", role: "resource", size: 3, hp: 800, gold: 700 },
  anna: { kind: "anna", name: "Anna Bhandar", role: "resource", size: 3, hp: 800, grain: 700 },
  shivir: { kind: "shivir", name: "Sena Shivir", role: "other", size: 3, hp: 600 },
  mandir: { kind: "mandir", name: "Mandir", role: "other", size: 2, hp: 450 },
  wall: { kind: "wall", name: "Wall", role: "wall", size: 1, hp: 300 },
  kantaka: { kind: "kantaka", name: "Kantaka Dwar", role: "wall", size: 1, hp: 900 },
};

// --- Terrain: banked slopes and moats -----------------------------------------------------------

/** Open ground. */
export const TERRAIN_FLAT = 0;
/** Dhalan: a banked earthen slope thrown up around the defended core. */
export const TERRAIN_SLOPE = 1;
/** Parikha: the moat. No landing in it. */
export const TERRAIN_MOAT = 2;
/** Setu: a timber causeway laid over the moat. Dry footing for everyone, but it burns. */
export const TERRAIN_BRIDGE = 3;

// Setu-Bandha bridge-building (mirrored 1:1 in the Godot port). Distances are in tiles, durations in seconds.

/** How long a Setu-Vanara works at the moat's edge to lay one causeway. */
export const SETU_CHANNEL_DUR = 1.2;
/** Side of the square patch one causeway covers (only its moat tiles turn to timber). */
export const SETU_BRIDGE_SIZE = 2;
/** Distance to a moat tile's centre from which a Setu-Vanara can start building. */
export const SETU_MOAT_REACH = 1.65;
/** How much further than that jostling may push a builder before it has to start over. */
export const SETU_CHANNEL_SLACK = 0.6;
/** Wait before a builder that found no way to the moat looks again (it fights meanwhile). */
export const SETU_RETRY_DUR = 1.5;
/** An ignited causeway falls back into the moat after this long, unless Varunastra quenches it. */
export const BRIDGE_BURN_DUR = 3.0;

// --- Named Synergy Pairs ------------------------------------------------------------------------
// Mirrored 1:1 in the Godot port. Distances are in tiles, durations in seconds.

export type SynergyId = "mantra_agni" | "setu_varuna" | "breach_charge" | "shunya_peetha";

export const SYNERGY_ORDER: SynergyId[] = ["mantra_agni", "setu_varuna", "breach_charge", "shunya_peetha"];

export const SYNERGIES: Record<SynergyId, { name: string; subtitle: string; color: string }> = {
  mantra_agni: { name: "MANTRA-AGNI", subtitle: "+25% Burn in Hexed Ward", color: "#ff8c42" },
  setu_varuna: { name: "SETU-VARUNA", subtitle: "Bridge Fireproofed + Healed", color: "#5cd6ff" },
  breach_charge: { name: "BREACH-CHARGE", subtitle: "Riders +30% Sprint (4s)", color: "#ffd166" },
  shunya_peetha: { name: "SHUNYA-PEETHA", subtitle: "+30 Instant Raid Tapas", color: "#c084fc" },
};

/** Mantra-Agni: Agneyastra burn on buildings inside the ward of a hexed Tapa-Stambha. */
export const SYNERGY_MANTRA_AGNI_MUL = 1.25;
/** Setu-Varuna: hit points given to each troop near a causeway saved from fire. */
export const SYNERGY_SETU_VARUNA_HEAL = 45;
export const SYNERGY_SETU_VARUNA_HEAL_RADIUS = 1.5;
/** Breach-Charge: how long a Vanara's breach stays fresh, and the sprint it gives riders crossing it. */
export const SYNERGY_BREACH_WINDOW = 5.0;
export const SYNERGY_BREACH_SPRINT_MUL = 1.3;
export const SYNERGY_BREACH_SPRINT_DUR = 4.0;
/** Shunya-Peetha: Raid Tapas for capturing (not razing) the Sankalpa Peetha. */
export const SYNERGY_SHUNYA_PEETHA_TAPAS = 30;
/** Least time between two callouts of the same synergy; its payoff is never held back. */
export const SYNERGY_CALLOUT_COOLDOWN = 2.5;

/** Share of a troop's speed it keeps on each kind of ground. */
export function terrainSpeed(id: TroopId, terrain: number): number {
  if (id === "garuda" || terrain === TERRAIN_BRIDGE) return 1;
  if (terrain === TERRAIN_SLOPE) return id === "vanara" ? 1 : id === "mahagaja" ? 0.7 : 0.5;
  if (terrain === TERRAIN_MOAT) return id === "gaja" || id === "mahagaja" ? 1 : id === "ashvarohi" ? 0.3 : 0.4;
  return 1;
}

/** Share of an elephant's blow the spiked gate gives back to it. */
export const KANTAKA_RECOIL = 0.35;

export interface BuildingPlan {
  kind: BuildingKind;
  x: number;
  y: number;
}

export interface FortressPlan {
  chapter: number;
  archetype: FortressArchetype;
  name: string;
  foe: string;
  /** Hit points and damage multiplier for the whole fortress. */
  level: number;
  buildings: BuildingPlan[];
  /** GRID * GRID ground kinds (TERRAIN_*), row by row. */
  terrain: number[];
  /** Each store's gold and grain is scaled by these so the durg holds its lootTarget. */
  goldMul: number;
  grainMul: number;
  army: Record<TroopId, number>;
  spells: Record<SpellId, number>;
}

export const FORTRESS_COUNT = LADDER.length;

export type BonusKind = "peetha" | "time" | "survive";

export interface BonusObjective {
  kind: BonusKind;
  label: string;
  gold: number;
  grain: number;
}

/** One bonus objective per durg: Peetha capture, a sub-120s finish, or keeping 60% of troops alive. */
export function bonusObjective(chapter: number): BonusObjective {
  const c = Math.max(0, Math.min(FORTRESS_COUNT - 1, chapter));
  const pay = { gold: 250, grain: 250 };
  if (c >= 5 && c % 3 === 2) return { kind: "peetha", label: "Capture the Sankalpa Peetha", ...pay };
  if (c % 3 === 1) return { kind: "survive", label: "Keep at least 60% of troops alive", ...pay };
  if (c >= 5 && c % 3 === 0) return { kind: "peetha", label: "Capture the Sankalpa Peetha", ...pay };
  return { kind: "time", label: "Finish the raid under 120 seconds", ...pay };
}

/** Small deterministic PRNG, so each fortress is laid out the same way every time. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The fortress for chapter `c` (0..9): defences and walls grow with the chapter. */
/**
 * Gold and grain a whole durg holds (before the commander's bounty). It rises down the road;
 * the stores are scaled to it, since later forts crowd out Koshas and Anna Bhandars.
 */
export function lootTarget(chapter: number): { gold: number; grain: number } {
  const c = Math.max(0, Math.min(FORTRESS_COUNT - 1, chapter));
  return { gold: 1500 + 300 * c, grain: 1300 + 260 * c };
}

/**
 * How hard each durg's defenders are: the multiplier on its buildings' hit points, its defences' and its
 * commander's damage. Tuned per durg (tests/raidBalance.test.ts) so an army with its hero and astras, at the
 * troop level the road's loot affords by then (EXPECTED_LEVEL), clears less of each durg than the last:
 * about 100% at Durg 1 down to about 70% at Durg 10. It is not a smooth line because each archetype's own
 * defences (wards, Mandirs, moats, fire pits) already make some durgs harder than their number suggests.
 * Durgs 2 and 3 are held lower, so a player who has not yet learned the hero and astras can still win a
 * star with troops alone (tests/raid.test.ts).
 */
export const DURG_STRENGTH: readonly number[] = [1, 1.25, 1.28, 1.95, 2.28, 2.65, 3.15, 3.15, 4.45, 4.4];

/** Troop level a player can afford by each durg from its loot (all five troops upgraded). */
export const EXPECTED_LEVEL: readonly number[] = [1, 1, 2, 2, 3, 3, 4, 4, 5, 5];

/** Default layout seed for a chapter, so existing tests stay deterministic. */
export function defaultFortressSeed(chapter: number): number {
  const c = Math.max(0, Math.min(FORTRESS_COUNT - 1, chapter));
  return 7919 * (c + 1);
}

export function fortressPlan(chapter: number, seed?: number): FortressPlan {
  const c = Math.max(0, Math.min(FORTRESS_COUNT - 1, chapter));
  const rand = mulberry32(seed ?? defaultFortressSeed(c));
  const occupied = new Set<number>();
  const buildings: BuildingPlan[] = [];
  const key = (x: number, y: number) => y * GRID + x;
  const free = (x: number, y: number, s: number, pad: number) => {
    for (let i = x - pad; i < x + s + pad; i++) {
      for (let j = y - pad; j < y + s + pad; j++) {
        if (i < 3 || j < 3 || i > GRID - 4 || j > GRID - 4) return false;
        if (occupied.has(key(i, j))) return false;
      }
    }
    return true;
  };
  const put = (kind: BuildingKind, x: number, y: number) => {
    const s = BUILDINGS[kind].size;
    for (let i = x; i < x + s; i++) for (let j = y; j < y + s; j++) occupied.add(key(i, j));
    buildings.push({ kind, x, y });
  };
  const mid = GRID / 2;
  const core = BUILDINGS.rajmahal.size;
  put("rajmahal", mid - core / 2, mid - core / 2);

  // Inner wall hugging the palace from chapter 2 on.
  const innerWall = c >= 2;
  if (innerWall) {
    const a = mid - core / 2 - 1;
    const b = mid + core / 2;
    for (let i = a; i <= b; i++) {
      for (let j = a; j <= b; j++) {
        if (i === a || i === b || j === a || j === b) put("wall", i, j);
      }
    }
  }

  // Ring placement: try angles around the palace at a radius until the footprint fits.
  const ring = (kind: BuildingKind, radius: number, angle0: number, allowTight = false) => {
    const s = BUILDINGS[kind].size;
    for (const pad of allowTight ? [1, 0] : [1]) {
      for (let attempt = 0; attempt < 48; attempt++) {
        const ang = angle0 + attempt * 0.39;
        const r = radius + (attempt % 3) * 0.8;
        const x = Math.round(mid + Math.cos(ang) * r - s / 2);
        const y = Math.round(mid + Math.sin(ang) * r - s / 2);
        if (free(x, y, s, pad)) {
          put(kind, x, y);
          return;
        }
      }
    }
  };

  const towers = Math.min(6, 2 + Math.floor((c + 1) / 2));
  const cannons = Math.min(4, 1 + Math.floor(c / 3));
  const mortars = c >= 3 ? 1 + Math.floor((c - 3) / 4) : 0;
  const defenses: BuildingKind[] = [];
  for (let i = 0; i < Math.max(towers, cannons); i++) {
    if (i < towers) defenses.push(c >= 4 && i === 0 ? "sahasra_burj" : c >= 6 && i === 1 ? "vayu_stambha" : "dhanush_burj");
    if (i < cannons) defenses.push(c >= 4 && i === 0 ? "jwala_yantra" : "shataghni");
  }
  for (let i = 0; i < mortars; i++) defenses.push("agni_kund");
  const spin = rand() * Math.PI * 2;
  defenses.forEach((k, i) => ring(k, innerWall ? 5.6 : 4.8, spin + (i / defenses.length) * Math.PI * 2));
  // Place Tapa-Stambha anti-Astra obelisks on the mid-ring (radius 6.8) so they ward core towers
  // without crowding out 3x3 defenses.
  if (c >= 4) ring("tapa_stambha", 6.8, spin + 0.7);
  if (c >= 9) ring("tapa_stambha", 7.8, spin + 0.7 + Math.PI, true);
  // From Chapter VI+, place a Divya-Astra Turret on the outer defense ring linked to a capturable Sankalpa Peetha!
  if (c >= 5) ring("astra_turret", 7.8, spin + 2.2);

  const extra = c >= 5 ? 1 : 0;
  const outer: BuildingKind[] = [];
  if (c >= 5) outer.push("trigger_peetha");
  for (let i = 0; i < 2 + extra; i++) outer.push("kosha", "anna");
  outer.push("shivir", "mandir");
  if (c >= 4) outer.push("mandir");
  const spin2 = rand() * Math.PI * 2;
  outer.forEach((k, i) => ring(k, 8.2, spin2 + (i / outer.length) * Math.PI * 2));

  // Outer wall around the defences (not the outlying treasuries) from chapter 4 on.
  let gate: { x: number; y: number; dx: number; dy: number } | null = null;
  let box: { x0: number; y0: number; x1: number; y1: number } | null = null;
  if (c >= 4) {
    let x0 = GRID, y0 = GRID, x1 = 0, y1 = 0;
    for (const b of buildings) {
      const d = BUILDINGS[b.kind];
      if (d.role !== "defense" && d.role !== "core") continue;
      x0 = Math.min(x0, b.x);
      y0 = Math.min(y0, b.y);
      x1 = Math.max(x1, b.x + d.size - 1);
      y1 = Math.max(y1, b.y + d.size - 1);
    }
    x0 = Math.max(2, x0 - 1);
    y0 = Math.max(2, y0 - 1);
    x1 = Math.min(GRID - 3, x1 + 1);
    y1 = Math.min(GRID - 3, y1 + 1);
    const gateShift = rand();
    const gateSides = rand() < 0.5 ? 0 : 1;
    const gateFirst = rand() < 0.5;
    for (let i = x0; i <= x1; i++) {
      for (let j = y0; j <= y1; j++) {
        if (!(i === x0 || i === x1 || j === y0 || j === y1) || occupied.has(key(i, j))) continue;
        // Two open gates (Dwara), on opposite sides, chosen per fortress.
        const gateX = Math.round((x0 + x1) / 2 + (gateShift - 0.5) * 4);
        const gateY = Math.round((y0 + y1) / 2 - (gateShift - 0.5) * 4);
        const onGate = gateSides === 0
          ? (j === y0 || j === y1) && Math.abs(i - gateX) <= 1 && !(i === x0 || i === x1)
          : (i === x0 || i === x1) && Math.abs(j - gateY) <= 1 && !(j === y0 || j === y1);
        if (onGate) {
          // One gate stands open; the other is barred with a spiked Kantaka Dwar.
          if (gateSides === 0 ? j === (gateFirst ? y0 : y1) : i === (gateFirst ? x0 : x1)) continue;
          put("kantaka", i, j);
          continue;
        }
        put("wall", i, j);
      }
    }
    const gx = Math.round((x0 + x1) / 2 + (gateShift - 0.5) * 4);
    const gy = Math.round((y0 + y1) / 2 - (gateShift - 0.5) * 4);
    gate = gateSides === 0
      ? { x: gx, y: gateFirst ? y0 : y1, dx: 0, dy: gateFirst ? -1 : 1 }
      : { x: gateFirst ? x0 : x1, y: gy, dx: gateFirst ? -1 : 1, dy: 0 };
    box = { x0, y0, x1, y1 };
  }

  // Banked slopes (from chapter 1) and a moat (from chapter 6) ring the defended core. A flat ramp
  // road and a causeway lead straight to the open gate.
  const terrain = new Array<number>(GRID * GRID).fill(TERRAIN_FLAT);
  if (c >= 1) {
    if (!box) {
      let x0 = GRID, y0 = GRID, x1 = 0, y1 = 0;
      for (const b of buildings) {
        const d = BUILDINGS[b.kind];
        if (d.role !== "defense" && d.role !== "core") continue;
        x0 = Math.min(x0, b.x);
        y0 = Math.min(y0, b.y);
        x1 = Math.max(x1, b.x + d.size - 1);
        y1 = Math.max(y1, b.y + d.size - 1);
      }
      box = { x0: x0 - 1, y0: y0 - 1, x1: x1 + 1, y1: y1 + 1 };
    }
    const bx = box;
    const ring = (i: number, j: number) =>
      Math.max(bx.x0 - i, i - bx.x1, bx.y0 - j, j - bx.y1, 0);
    const onRoad = (i: number, j: number) => {
      if (!gate) return false;
      return gate.dx === 0 ? Math.abs(i - gate.x) <= 1 && (j - gate.y) * gate.dy > 0 : Math.abs(j - gate.y) <= 1 && (i - gate.x) * gate.dx > 0;
    };
    // Walled forts get a one-tile bank against the wall; open forts a wider earthwork.
    const walled = gate !== null;
    const slopeW = !walled && c >= 3 ? 2 : 1;
    for (let j = 0; j < GRID; j++) {
      for (let i = 0; i < GRID; i++) {
        if (occupied.has(key(i, j)) || onRoad(i, j)) continue;
        const r = ring(i, j);
        if (r >= 1 && r <= slopeW) terrain[key(i, j)] = TERRAIN_SLOPE;
        else if (walled && c >= 6 && r === slopeW + 1 && i > 0 && j > 0 && i < GRID - 1 && j < GRID - 1) terrain[key(i, j)] = TERRAIN_MOAT;
      }
    }
  }

  const army: Record<TroopId, number> = {
    padati: 15 + Math.round(c * 1.5),
    dhanurdhara: 13 + Math.round(c * 1.5),
    ashvarohi: 5 + Math.floor(c * 0.75),
    gaja: 2 + Math.floor(c / 3),
    vanara: c >= 2 ? 4 + Math.floor(c / 3) * 2 : 2,
    garuda: c >= 4 ? 1 + Math.floor((c - 4) / 3) : 0,
    mahagaja: c >= 5 ? (c >= 9 ? 2 : 1) : 0,
    mantrika: c >= 4 ? 1 + Math.floor((c - 4) / 3) : 0,
    narayani: c >= 6 ? 1 + Math.floor((c - 6) / 2) : 0,
    setu_vanara: c >= 6 ? 2 + Math.floor((c - 6) / 2) : 0,
  };
  const spells: Record<SpellId, number> = {
    agneya: 1 + Math.floor(c / 4),
    indra: 1 + Math.floor(c / 5),
    vayavya: c >= 1 ? 1 : 0,
    varuna: c >= 3 ? 1 + Math.floor((c - 3) / 3) : 0,
    parvata: c >= 2 ? 1 : 0,
    sammohana: c >= 5 ? 1 + Math.floor((c - 5) / 4) : 0,
    kavacha: c >= 4 ? 1 + Math.floor((c - 4) / 3) : 0,
    pratibimba: c >= 5 ? 1 + Math.floor((c - 5) / 4) : 0,
  };
  const foe = LADDER[c]?.name ?? "Foe";
  let rawGold = 0;
  let rawGrain = 0;
  for (const b of buildings) {
    rawGold += BUILDINGS[b.kind].gold ?? 0;
    rawGrain += BUILDINGS[b.kind].grain ?? 0;
  }
  const want = lootTarget(c);
  const goldMul = rawGold > 0 ? want.gold / rawGold : 1;
  const grainMul = rawGrain > 0 ? want.grain / rawGrain : 1;
  return { chapter: c, archetype: archetypeFor(c), name: `${foe}'s Durg`, foe, level: DURG_STRENGTH[c] ?? 1 + c * 0.14, buildings, terrain, goldMul, grainMul, army, spells };
}
