/**
 * ASTRA — Vyuha Warfare Data Catalog (Spec v1.0)
 * 23 unlockable Mahabharata regiments, 8 iconic Vyuhas with anchor-based formation bonuses,
 * Commander Battlefield Astras, and 4 Defensive Shields.
 */
import type { AstraId } from "../engine/types";

export type RegimentClass = "infantry" | "archer" | "cavalry" | "elephant" | "chariot" | "support";

export interface RegimentDef {
  id: string;
  code: "I" | "A" | "H" | "E" | "R" | "S";
  name: string;
  cls: RegimentClass;
  /** Unlock chapter index (0 = Ch. I Susharma .. 9 = Ch. X Ravana). */
  unlockChapter: number;
  /** Command Points (CP) cost (2..7). */
  cost: number;
  hp: number;
  damage: number;
  attackRate: number;
  range: number;
  speed: number;
  splash: number;
  squadSize: number;
  /** Hard-counter class (1.65x effectiveness). */
  strongVs?: RegimentClass;
  /** Specific regiment IDs this unit counters strongly. */
  hardCounters?: string[];
  healPerSec?: number;
  speedAura?: number;
  rangedResist?: number;
  slowOnHit?: number;
  fearAura?: boolean;
  color: string;
  accent: string;
  blurb: string;
}

export const REGIMENTS: RegimentDef[] = [
  // A. INFANTRY (4)
  {
    id: "panchala_footmen",
    code: "I",
    name: "Panchala Footmen",
    cls: "infantry",
    unlockChapter: 0,
    cost: 2,
    hp: 120,
    damage: 14,
    attackRate: 1.0,
    range: 0.068,
    speed: 0.088,
    splash: 0,
    squadSize: 5,
    color: "#d9925a",
    accent: "#f7d49c",
    blurb: "Balanced frontline footmen.",
  },
  {
    id: "kuru_shield_guard",
    code: "I",
    name: "Kuru Shield Guard",
    cls: "infantry",
    unlockChapter: 1,
    cost: 3,
    hp: 255,
    damage: 13,
    attackRate: 0.85,
    range: 0.068,
    speed: 0.068,
    splash: 0,
    squadSize: 4,
    strongVs: "archer",
    rangedResist: 0.45,
    color: "#9fb0c8",
    accent: "#e8f2ff",
    blurb: "Shield wall; 45% ranged damage reduction.",
  },
  {
    id: "gada_shock",
    code: "I",
    name: "Gada Shock Infantry",
    cls: "infantry",
    unlockChapter: 3,
    cost: 4,
    hp: 240,
    damage: 34,
    attackRate: 0.74,
    range: 0.072,
    speed: 0.078,
    splash: 0.065,
    squadSize: 3,
    strongVs: "infantry",
    hardCounters: ["kuru_shield_guard"],
    color: "#e8a848",
    accent: "#fff2b2",
    blurb: "Heavy macebreakers; crushes shield walls.",
  },
  {
    id: "naga_swordsmen",
    code: "I",
    name: "Naga-Bound Swordsmen",
    cls: "infantry",
    unlockChapter: 5,
    cost: 4,
    hp: 195,
    damage: 26,
    attackRate: 1.15,
    range: 0.072,
    speed: 0.10,
    splash: 0,
    squadSize: 4,
    slowOnHit: 0.45,
    color: "#72c97c",
    accent: "#d4ffda",
    blurb: "Serpent-bound blades slow enemies on hit.",
  },

  // B. ARCHERS (4)
  {
    id: "panchala_archers",
    code: "A",
    name: "Panchala Archers",
    cls: "archer",
    unlockChapter: 0,
    cost: 3,
    hp: 82,
    damage: 15,
    attackRate: 1.05,
    range: 0.28,
    speed: 0.08,
    splash: 0,
    squadSize: 4,
    strongVs: "infantry",
    color: "#6ec49c",
    accent: "#d0ffe8",
    blurb: "Steady ranged bowmen.",
  },
  {
    id: "gandhara_longbow",
    code: "A",
    name: "Gandhara Longbowmen",
    cls: "archer",
    unlockChapter: 2,
    cost: 4,
    hp: 76,
    damage: 19,
    attackRate: 0.92,
    range: 0.37,
    speed: 0.072,
    splash: 0,
    squadSize: 4,
    strongVs: "support",
    color: "#52b8b0",
    accent: "#c4fff8",
    blurb: "Extended-range longbows; snipes backlines.",
  },
  {
    id: "nishada_precision",
    code: "A",
    name: "Nishada Precision Archers",
    cls: "archer",
    unlockChapter: 4,
    cost: 4,
    hp: 94,
    damage: 29,
    attackRate: 0.95,
    range: 0.31,
    speed: 0.082,
    splash: 0,
    squadSize: 3,
    strongVs: "elephant",
    color: "#80d4ff",
    accent: "#e6f8ff",
    blurb: "High single-target piercing shots vs Elephants.",
  },
  {
    id: "garuda_archers",
    code: "A",
    name: "Garuda Archers",
    cls: "archer",
    unlockChapter: 6,
    cost: 5,
    hp: 110,
    damage: 27,
    attackRate: 1.18,
    range: 0.33,
    speed: 0.085,
    splash: 0.055,
    squadSize: 4,
    hardCounters: ["naga_swordsmen"],
    strongVs: "infantry",
    color: "#ffbe52",
    accent: "#fff5cc",
    blurb: "Anti-serpent celestial bowmen.",
  },

  // C. CAVALRY (4)
  {
    id: "trigarta_cavalry",
    code: "H",
    name: "Trigarta Cavalry",
    cls: "cavalry",
    unlockChapter: 0,
    cost: 3,
    hp: 155,
    damage: 21,
    attackRate: 1.05,
    range: 0.076,
    speed: 0.165,
    splash: 0,
    squadSize: 3,
    strongVs: "archer",
    color: "#d4b468",
    accent: "#fff4cc",
    blurb: "Fast flanking charges; 1.65× vs Archers.",
  },
  {
    id: "sindhu_horsemen",
    code: "H",
    name: "Sindhu Horsemen",
    cls: "cavalry",
    unlockChapter: 1,
    cost: 3,
    hp: 145,
    damage: 22,
    attackRate: 1.2,
    range: 0.076,
    speed: 0.19,
    splash: 0,
    squadSize: 3,
    strongVs: "archer",
    color: "#e08458",
    accent: "#ffdcc4",
    blurb: "Rapid deployment & swift lane switching.",
  },
  {
    id: "kamboja_riders",
    code: "H",
    name: "Kamboja Riders",
    cls: "cavalry",
    unlockChapter: 3,
    cost: 4,
    hp: 195,
    damage: 28,
    attackRate: 1.1,
    range: 0.08,
    speed: 0.16,
    splash: 0,
    squadSize: 3,
    strongVs: "chariot",
    color: "#72b8d4",
    accent: "#d8f5ff",
    blurb: "Armor-piercing cavalry; shreds chariots.",
  },
  {
    id: "ashvaka_lancers",
    code: "H",
    name: "Ashvaka Lancers",
    cls: "cavalry",
    unlockChapter: 7,
    cost: 5,
    hp: 270,
    damage: 36,
    attackRate: 1.05,
    range: 0.084,
    speed: 0.155,
    splash: 0.055,
    squadSize: 3,
    strongVs: "chariot",
    color: "#f0c860",
    accent: "#fff8d6",
    blurb: "Heavy royal lancers; bonus vs Chariots.",
  },

  // D. WAR-ELEPHANTS (3)
  {
    id: "anga_elephants",
    code: "E",
    name: "Anga War-Elephants",
    cls: "elephant",
    unlockChapter: 2,
    cost: 5,
    hp: 380,
    damage: 32,
    attackRate: 0.68,
    range: 0.088,
    speed: 0.062,
    splash: 0.10,
    squadSize: 2,
    strongVs: "infantry",
    color: "#9a82b8",
    accent: "#e2d4ff",
    blurb: "Heavy frontline; trample splash vs Infantry.",
  },
  {
    id: "pragjyotisha_elephants",
    code: "E",
    name: "Pragjyotisha Elephants",
    cls: "elephant",
    unlockChapter: 4,
    cost: 6,
    hp: 490,
    damage: 42,
    attackRate: 0.72,
    range: 0.14,
    speed: 0.06,
    splash: 0.11,
    squadSize: 2,
    strongVs: "infantry",
    color: "#7a8ec8",
    accent: "#d6e4ff",
    blurb: "Formation-breaking armored war-tuskers.",
  },
  {
    id: "lanka_iron_tusks",
    code: "E",
    name: "Lanka Iron Tusks",
    cls: "elephant",
    unlockChapter: 7,
    cost: 6,
    hp: 610,
    damage: 50,
    attackRate: 0.7,
    range: 0.10,
    speed: 0.058,
    splash: 0.125,
    squadSize: 2,
    strongVs: "infantry",
    fearAura: true,
    color: "#c8788a",
    accent: "#ffd6df",
    blurb: "Iron-plated giants with a fear aura.",
  },

  // E. CHARIOTS (4)
  {
    id: "kuru_chariots",
    code: "R",
    name: "Kuru Chariot Archers",
    cls: "chariot",
    unlockChapter: 1,
    cost: 4,
    hp: 215,
    damage: 24,
    attackRate: 1.05,
    range: 0.25,
    speed: 0.132,
    splash: 0.045,
    squadSize: 2,
    strongVs: "infantry",
    color: "#e6b85c",
    accent: "#fff2c6",
    blurb: "Mobile ranged war-chariots.",
  },
  {
    id: "panchala_chariots",
    code: "R",
    name: "Panchala Elite Chariots",
    cls: "chariot",
    unlockChapter: 3,
    cost: 5,
    hp: 290,
    damage: 31,
    attackRate: 1.1,
    range: 0.26,
    speed: 0.128,
    splash: 0.06,
    squadSize: 2,
    strongVs: "archer",
    color: "#f2a654",
    accent: "#ffe8c2",
    blurb: "Balanced armored ranged/melee chariots.",
  },
  {
    id: "surya_chariots",
    code: "R",
    name: "Surya Chariot Guard",
    cls: "chariot",
    unlockChapter: 5,
    cost: 6,
    hp: 365,
    damage: 39,
    attackRate: 1.05,
    range: 0.29,
    speed: 0.122,
    splash: 0.075,
    squadSize: 2,
    strongVs: "infantry",
    color: "#ffc84a",
    accent: "#ffffff",
    blurb: "Radiant armored chariots with piercing shafts.",
  },
  {
    id: "lanka_royal_chariots",
    code: "R",
    name: "Lanka Royal Chariots",
    cls: "chariot",
    unlockChapter: 8,
    cost: 7,
    hp: 460,
    damage: 48,
    attackRate: 1.15,
    range: 0.31,
    speed: 0.125,
    splash: 0.09,
    squadSize: 2,
    strongVs: "archer",
    color: "#ff9a42",
    accent: "#fff0b8",
    blurb: "Elite multi-arrow gilded Lanka chariots.",
  },

  // F. SUPPORT / SPECIAL (4)
  {
    id: "vedic_drummers",
    code: "S",
    name: "Vedic War Drummers",
    cls: "support",
    unlockChapter: 1,
    cost: 3,
    hp: 115,
    damage: 9,
    attackRate: 0.9,
    range: 0.20,
    speed: 0.085,
    splash: 0,
    squadSize: 2,
    speedAura: 0.28,
    color: "#f6d88a",
    accent: "#ffffff",
    blurb: "War-drum aura: +28% allied speed & cadence.",
  },
  {
    id: "vaidya_healers",
    code: "S",
    name: "Vaidya Healers",
    cls: "support",
    unlockChapter: 3,
    cost: 4,
    hp: 115,
    damage: 8,
    attackRate: 0.8,
    range: 0.22,
    speed: 0.082,
    splash: 0,
    squadSize: 2,
    healPerSec: 16,
    color: "#7ae69a",
    accent: "#e2ffea",
    blurb: "Restores HP to nearby allied regiments.",
  },
  {
    id: "mayavi_illusionists",
    code: "S",
    name: "Mayavi Illusionists",
    cls: "support",
    unlockChapter: 6,
    cost: 5,
    hp: 155,
    damage: 22,
    attackRate: 1.0,
    range: 0.27,
    speed: 0.095,
    splash: 0.06,
    squadSize: 3,
    rangedResist: 0.35,
    color: "#b9a0ff",
    accent: "#efe6ff",
    blurb: "Illusion decoys disrupt enemy targeting.",
  },
  {
    id: "vanara_vanguard",
    code: "S",
    name: "Vanara Vanguard",
    cls: "support",
    unlockChapter: 7,
    cost: 4,
    hp: 205,
    damage: 32,
    attackRate: 1.35,
    range: 0.075,
    speed: 0.165,
    splash: 0.055,
    squadSize: 4,
    strongVs: "chariot",
    color: "#ff9e58",
    accent: "#ffe6c4",
    blurb: "Leaping assault vanguard; shreds shields & chariots.",
  },
];

export const REGIMENT_BY_ID: Record<string, RegimentDef> = Object.fromEntries(
  REGIMENTS.map((r) => [r.id, r])
);

export interface VyuhaSlot {
  x: number;
  depth: number;
  regimentId: string;
  /** Designated formation anchor: losing anchors reduces Vyuha Integrity (0..100). */
  anchor?: boolean;
}

export interface VyuhaBonuses {
  damageMul: number;
  defenseMul: number; // < 1 means less damage taken (e.g. 0.75 = +25% resistance)
  speedMul: number;
  rangeMul: number;
  splashResist: number;
}

export interface VyuhaDef {
  id: string;
  name: string;
  sanskrit: string;
  unlockChapter: number;
  bonusLabel: string;
  breakRule: string;
  bonuses: VyuhaBonuses;
  slots: VyuhaSlot[];
}

/** 8 iconic Mahabharata Vyuhas with anchor-based formation integrity bonuses. */
export const VYUHAS: VyuhaDef[] = [
  {
    id: "chakra",
    name: "Chakra Vyuha",
    sanskrit: "चक्र व्यूह",
    unlockChapter: 0,
    bonusLabel: "+25% Defensive Resistance",
    breakRule: "Break outer-ring anchors",
    bonuses: { damageMul: 1.0, defenseMul: 0.75, speedMul: 1.0, rangeMul: 1.0, splashResist: 0.1 },
    slots: [
      { x: 0.0, depth: 0.11, regimentId: "panchala_archers" },
      { x: -0.34, depth: 0.15, regimentId: "panchala_archers" },
      { x: 0.34, depth: 0.15, regimentId: "panchala_archers" },
      { x: -0.52, depth: 0.24, regimentId: "panchala_footmen", anchor: true },
      { x: 0.52, depth: 0.24, regimentId: "panchala_footmen", anchor: true },
      { x: -0.22, depth: 0.31, regimentId: "trigarta_cavalry", anchor: true },
      { x: 0.22, depth: 0.31, regimentId: "trigarta_cavalry", anchor: true },
      { x: 0.0, depth: 0.35, regimentId: "panchala_footmen", anchor: true },
    ],
  },
  {
    id: "krauncha",
    name: "Krauncha Vyuha",
    sanskrit: "क्रौञ्च व्यूह",
    unlockChapter: 1,
    bonusLabel: "+30% Frontline Attack",
    breakRule: "Eliminate the central beak",
    bonuses: { damageMul: 1.3, defenseMul: 1.0, speedMul: 1.05, rangeMul: 1.0, splashResist: 0 },
    slots: [
      { x: -0.22, depth: 0.11, regimentId: "panchala_archers" },
      { x: 0.22, depth: 0.11, regimentId: "panchala_archers" },
      { x: -0.44, depth: 0.21, regimentId: "panchala_footmen" },
      { x: 0.44, depth: 0.21, regimentId: "panchala_footmen" },
      { x: -0.58, depth: 0.28, regimentId: "trigarta_cavalry", anchor: true },
      { x: 0.58, depth: 0.28, regimentId: "trigarta_cavalry", anchor: true },
      { x: -0.14, depth: 0.32, regimentId: "kuru_shield_guard", anchor: true },
      { x: 0.14, depth: 0.32, regimentId: "kuru_shield_guard", anchor: true },
      { x: 0.0, depth: 0.37, regimentId: "panchala_footmen", anchor: true },
    ],
  },
  {
    id: "garuda",
    name: "Garuda Vyuha",
    sanskrit: "गरुड व्यूह",
    unlockChapter: 2,
    bonusLabel: "+25% Attack · +15% Speed",
    breakRule: "Destroy either wing anchor",
    bonuses: { damageMul: 1.25, defenseMul: 1.0, speedMul: 1.15, rangeMul: 1.0, splashResist: 0 },
    slots: [
      { x: -0.18, depth: 0.12, regimentId: "panchala_archers" },
      { x: 0.18, depth: 0.12, regimentId: "panchala_archers" },
      { x: -0.66, depth: 0.22, regimentId: "trigarta_cavalry", anchor: true },
      { x: 0.66, depth: 0.22, regimentId: "trigarta_cavalry", anchor: true },
      { x: -0.34, depth: 0.28, regimentId: "kuru_chariots", anchor: true },
      { x: 0.34, depth: 0.28, regimentId: "kuru_chariots", anchor: true },
      { x: 0.0, depth: 0.35, regimentId: "anga_elephants", anchor: true },
    ],
  },
  {
    id: "padma",
    name: "Padma Vyuha",
    sanskrit: "पद्म व्यूह",
    unlockChapter: 3,
    bonusLabel: "+20% Regen & Protected Core",
    breakRule: "Destroy outer lotus petals",
    bonuses: { damageMul: 1.05, defenseMul: 0.84, speedMul: 1.0, rangeMul: 1.08, splashResist: 0.15 },
    slots: [
      { x: -0.24, depth: 0.11, regimentId: "panchala_archers" },
      { x: 0.0, depth: 0.15, regimentId: "vaidya_healers" },
      { x: 0.24, depth: 0.11, regimentId: "panchala_archers" },
      { x: -0.46, depth: 0.24, regimentId: "kuru_shield_guard", anchor: true },
      { x: 0.0, depth: 0.26, regimentId: "anga_elephants", anchor: true },
      { x: 0.46, depth: 0.24, regimentId: "kuru_shield_guard", anchor: true },
      { x: -0.22, depth: 0.34, regimentId: "panchala_footmen", anchor: true },
      { x: 0.22, depth: 0.34, regimentId: "panchala_footmen", anchor: true },
    ],
  },
  {
    id: "makara",
    name: "Makara Vyuha",
    sanskrit: "मकर व्यूह",
    unlockChapter: 4,
    bonusLabel: "+30% Charge Damage",
    breakRule: "Destroy the elephant jaws",
    bonuses: { damageMul: 1.3, defenseMul: 0.95, speedMul: 1.1, rangeMul: 1.0, splashResist: 0 },
    slots: [
      { x: 0.0, depth: 0.12, regimentId: "nishada_precision" },
      { x: -0.44, depth: 0.19, regimentId: "kamboja_riders" },
      { x: 0.44, depth: 0.19, regimentId: "kamboja_riders" },
      { x: -0.34, depth: 0.32, regimentId: "anga_elephants", anchor: true },
      { x: 0.34, depth: 0.32, regimentId: "anga_elephants", anchor: true },
      { x: -0.14, depth: 0.28, regimentId: "gada_shock", anchor: true },
      { x: 0.14, depth: 0.28, regimentId: "gada_shock", anchor: true },
    ],
  },
  {
    id: "shakata",
    name: "Shakata Vyuha",
    sanskrit: "शकट व्यूह",
    unlockChapter: 5,
    bonusLabel: "+20% Archer Range · +25% Def",
    breakRule: "Break both front anchors",
    bonuses: { damageMul: 1.1, defenseMul: 0.78, speedMul: 0.96, rangeMul: 1.2, splashResist: 0.1 },
    slots: [
      { x: -0.36, depth: 0.11, regimentId: "gandhara_longbow" },
      { x: 0.0, depth: 0.11, regimentId: "nishada_precision" },
      { x: 0.36, depth: 0.11, regimentId: "gandhara_longbow" },
      { x: -0.46, depth: 0.28, regimentId: "kuru_shield_guard", anchor: true },
      { x: -0.16, depth: 0.32, regimentId: "pragjyotisha_elephants", anchor: true },
      { x: 0.16, depth: 0.32, regimentId: "pragjyotisha_elephants", anchor: true },
      { x: 0.46, depth: 0.28, regimentId: "kuru_shield_guard", anchor: true },
    ],
  },
  {
    id: "vajra",
    name: "Vajra Vyuha",
    sanskrit: "वज्र व्यूह",
    unlockChapter: 6,
    bonusLabel: "+25% Astra Splash Resist",
    breakRule: "Break central diamond anchors",
    bonuses: { damageMul: 1.18, defenseMul: 0.85, speedMul: 1.06, rangeMul: 1.05, splashResist: 0.25 },
    slots: [
      { x: 0.0, depth: 0.11, regimentId: "garuda_archers" },
      { x: -0.36, depth: 0.19, regimentId: "surya_chariots" },
      { x: 0.36, depth: 0.19, regimentId: "surya_chariots" },
      { x: -0.22, depth: 0.29, regimentId: "gada_shock", anchor: true },
      { x: 0.22, depth: 0.29, regimentId: "gada_shock", anchor: true },
      { x: 0.0, depth: 0.36, regimentId: "pragjyotisha_elephants", anchor: true },
    ],
  },
  {
    id: "sarvatobhadra",
    name: "Sarvatobhadra",
    sanskrit: "सर्वतोभद्र व्यूह",
    unlockChapter: 7,
    bonusLabel: "+15% All-Round Def & Counter",
    breakRule: "Break 3 perimeter anchors",
    bonuses: { damageMul: 1.15, defenseMul: 0.85, speedMul: 1.08, rangeMul: 1.1, splashResist: 0.2 },
    slots: [
      { x: -0.38, depth: 0.12, regimentId: "garuda_archers" },
      { x: 0.38, depth: 0.12, regimentId: "garuda_archers" },
      { x: 0.0, depth: 0.16, regimentId: "vaidya_healers" },
      { x: -0.60, depth: 0.24, regimentId: "ashvaka_lancers", anchor: true },
      { x: 0.60, depth: 0.24, regimentId: "ashvaka_lancers", anchor: true },
      { x: -0.26, depth: 0.30, regimentId: "surya_chariots", anchor: true },
      { x: 0.26, depth: 0.30, regimentId: "surya_chariots", anchor: true },
      { x: 0.0, depth: 0.36, regimentId: "lanka_iron_tusks", anchor: true },
    ],
  },
];

export interface VyuhaAstraTool {
  id: AstraId;
  label: string;
  tapasCost: number;
  damage: number;
  radius: number;
  color: string;
  supreme?: boolean;
}

export const COMMANDER_ASTRAS: VyuhaAstraTool[] = [
  { id: "agni", label: "Agneyastra", tapasCost: 35, damage: 120, radius: 0.19, color: "#ff7e38" },
  { id: "varuna", label: "Varunastra", tapasCost: 35, damage: 100, radius: 0.20, color: "#52ccff" },
  { id: "vayu", label: "Vayavyastra", tapasCost: 35, damage: 90, radius: 0.22, color: "#9ee6ff" },
  { id: "indra", label: "Indrastra", tapasCost: 45, damage: 115, radius: 0.25, color: "#ffe066" },
  { id: "vajra", label: "Vajrastra", tapasCost: 55, damage: 175, radius: 0.16, color: "#c2e8ff" },
  { id: "brahma", label: "Brahmastra", tapasCost: 90, damage: 310, radius: 0.29, color: "#ffd86b", supreme: true },
];

export interface ShieldTool {
  id: "kavacha_dome" | "vayu_barrier" | "varuna_ward" | "brahma_kavacha";
  label: string;
  tapasCost: number;
  hp: number;
  radius: number;
  duration: number;
  absorbPct: number;
  color: string;
}

export const COMMANDER_SHIELDS: ShieldTool[] = [
  {
    id: "kavacha_dome",
    label: "Kavacha Dome",
    tapasCost: 40,
    hp: 280,
    radius: 0.21,
    duration: 8.0,
    absorbPct: 0.85,
    color: "#ffd66e",
  },
  {
    id: "vayu_barrier",
    label: "Vayu Barrier",
    tapasCost: 35,
    hp: 240,
    radius: 0.23,
    duration: 7.0,
    absorbPct: 0.9,
    color: "#9ef0ff",
  },
  {
    id: "varuna_ward",
    label: "Varuna Ward",
    tapasCost: 35,
    hp: 260,
    radius: 0.22,
    duration: 8.0,
    absorbPct: 0.92,
    color: "#58c8ff",
  },
  {
    id: "brahma_kavacha",
    label: "Brahma Kavacha",
    tapasCost: 70,
    hp: 520,
    radius: 0.26,
    duration: 5.5,
    absorbPct: 0.95,
    color: "#fff0b2",
  },
];

export function unlockedRegiments(unlockedChapter: number): RegimentDef[] {
  return REGIMENTS.filter((r) => r.unlockChapter <= unlockedChapter);
}

export function unlockedVyuhas(unlockedChapter: number): VyuhaDef[] {
  return VYUHAS.filter((v) => v.unlockChapter <= unlockedChapter);
}
