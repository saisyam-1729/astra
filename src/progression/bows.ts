import type { AstraId, BowId } from "../engine/types";

export interface BowDef {
  id: BowId;
  name: string;
  origin: string;
  blurb: string;
  wins: number;
  /** Multiplier on slingshot draw reach (<1 = faster draw). */
  reachMul: number;
  /** Multiplier on launch velocity. */
  speedMul: number;
  /** Multiplier on projectile damage. */
  damageMul: number;
  /** Multiplier on knockback. */
  knockMul: number;
  /** Extra trajectory preview fraction. */
  previewBonus: number;
  /** Astras discounted by this bow. */
  discountAstras?: AstraId[];
  discountMul?: number;
  /** Column on bows.webp (0..3) when overriding warrior's default bow sprite. */
  spriteCol?: number;
}

export const BOW_ORDER: BowId[] = ["default", "raudra", "pushpa", "mahendra", "pinaka", "sharnga"];

export const BOWS: Record<BowId, BowDef> = {
  default: {
    id: "default",
    name: "Signature Bow",
    origin: "Warrior's own Dhanush",
    blurb: "Wield the warrior's native bow without modification.",
    wins: 0,
    reachMul: 1,
    speedMul: 1,
    damageMul: 1,
    knockMul: 1,
    previewBonus: 0,
  },
  raudra: {
    id: "raudra",
    name: "Raudra Dhanush",
    origin: "Gifted by Balarama",
    blurb: "+18% knockback and heavy chariot/armor impact.",
    wins: 4,
    reachMul: 1,
    speedMul: 1.04,
    damageMul: 1.06,
    knockMul: 1.18,
    previewBonus: 0,
    spriteCol: 1,
  },
  pushpa: {
    id: "pushpa",
    name: "Pushpadhanush",
    origin: "Kamadeva's Floral Bow",
    blurb: "-25% Tapas on Sammohana, Twashtra & Somastra; deeper sleep.",
    wins: 5,
    reachMul: 0.94,
    speedMul: 1,
    damageMul: 0.98,
    knockMul: 1,
    previewBonus: 0.04,
    discountAstras: ["sammohana", "twashtra", "somastra"],
    discountMul: 0.75,
    spriteCol: 2,
  },
  mahendra: {
    id: "mahendra",
    name: "Mahendra Dhanush",
    origin: "Indra, King of Devas",
    blurb: "+10% shaft velocity; -20% Tapas on Indra, Vajra & Vasavi Shakti.",
    wins: 6,
    reachMul: 0.96,
    speedMul: 1.1,
    damageMul: 1,
    knockMul: 1.05,
    previewBonus: 0,
    discountAstras: ["indra", "vajra", "vasavi"],
    discountMul: 0.8,
    spriteCol: 0,
  },
  pinaka: {
    id: "pinaka",
    name: "Pinaka",
    origin: "Lord Shiva's Primordial Bow",
    blurb: "+12% damage; -15% Tapas on Pashupata, Agni & Brahmashirsha.",
    wins: 8,
    reachMul: 1.04,
    speedMul: 1.03,
    damageMul: 1.12,
    knockMul: 1.12,
    previewBonus: 0,
    discountAstras: ["pashupata", "agni", "brahmashira"],
    discountMul: 0.85,
    spriteCol: 3,
  },
  sharnga: {
    id: "sharnga",
    name: "Sharnga (Kodanda)",
    origin: "Lord Vishnu / Rama's Horn-Bow",
    blurb: "+18% faster draw, +10% preview; -15% Tapas on Vaishnava & Narayana.",
    wins: 12,
    reachMul: 0.85,
    speedMul: 1.05,
    damageMul: 1.05,
    knockMul: 1,
    previewBonus: 0.1,
    discountAstras: ["vaishnava", "narayana", "shabdavedhi"],
    discountMul: 0.85,
    spriteCol: 0,
  },
};

export function bowUnlocked(id: BowId, battlesWon: number, sandbox: boolean): boolean {
  if (id === "default" || sandbox) return true;
  return battlesWon >= BOWS[id].wins;
}

export function bowTapasMultiplier(bowId: BowId, astra: AstraId): number {
  const b = BOWS[bowId];
  if (b.discountAstras?.includes(astra) && b.discountMul) return b.discountMul;
  return 1;
}
