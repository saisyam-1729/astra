import type { Difficulty, OpponentDef } from "../engine/types";

/**
 * The campaign, in order. Opponents from Ashvatthama onward fight with a warrior's passive
 * (see progression/warriors.ts), so each duel plays differently, not just harder.
 */
export const LADDER: OpponentDef[] = [
  {
    warriorId: "none",
    name: "Uttara",
    title: "Prince of Matsya",
    tint: "#d7b48a",
    skill: 0.28,
    diff: 1,
    tapas: 0,
    aggression: 0.05,
  },
  {
    warriorId: "none",
    name: "Jayadratha",
    title: "King of Sindhu",
    tint: "#e07048",
    skill: 0.5,
    diff: 2,
    tapas: 40,
    aggression: 0.45,
  },
  {
    warriorId: "ashwatthama",
    name: "Ashvatthama",
    title: "Son of Drona",
    tint: "#ff8a62",
    skill: 0.68,
    diff: 3,
    tapas: 55,
    aggression: 0.62,
  },
  {
    warriorId: "karna",
    name: "Karna",
    title: "Son of Surya",
    tint: "#ffc14d",
    skill: 0.82,
    diff: 4,
    tapas: 70,
    aggression: 0.72,
  },
  {
    warriorId: "indrajit",
    name: "Indrajit",
    title: "Meghanada, Conqueror of Indra",
    tint: "#b9c7e6",
    skill: 0.86,
    diff: 4,
    tapas: 75,
    aggression: 0.75,
  },
  {
    warriorId: "drona",
    name: "Dronacharya",
    title: "Acharya of the Bow",
    tint: "#e6d3b0",
    skill: 0.9,
    diff: 5,
    tapas: 80,
    aggression: 0.78,
  },
  {
    warriorId: "bhishma",
    name: "Bhishma",
    title: "Grandfather of the Kurus",
    tint: "#f4efe4",
    skill: 0.94,
    diff: 5,
    tapas: 85,
    aggression: 0.8,
  },
  {
    warriorId: "rama",
    name: "Rama",
    title: "Maryada Purushottam",
    tint: "#7ec8ff",
    skill: 0.97,
    diff: 5,
    tapas: 95,
    aggression: 0.85,
  },
];

export const DIFFICULTY_ORDER: Difficulty[] = ["easy", "normal", "hard"];

interface DifficultyDef {
  label: string;
  /** Added to the opponent's aim skill. */
  skill: number;
  /** Added to the opponent's starting Tapas. */
  tapas: number;
  /** Multiplier on Tapasya earned from duels. */
  xp: number;
}

export const DIFFICULTIES: Record<Difficulty, DifficultyDef> = {
  easy: { label: "Easy", skill: -0.14, tapas: -15, xp: 0.75 },
  normal: { label: "Normal", skill: 0, tapas: 0, xp: 1 },
  hard: { label: "Hard", skill: 0.05, tapas: 15, xp: 1.3 },
};

/** The opponent's effective aim skill and starting Tapas at a difficulty. */
export function tuneOpponent(foe: OpponentDef, difficulty: Difficulty): { skill: number; tapas: number } {
  const d = DIFFICULTIES[difficulty];
  return {
    skill: Math.max(0.1, Math.min(0.99, foe.skill + d.skill)),
    tapas: Math.max(0, Math.min(100, foe.tapas + d.tapas)),
  };
}

export function nextDifficulty(current: Difficulty): Difficulty {
  return DIFFICULTY_ORDER[(DIFFICULTY_ORDER.indexOf(current) + 1) % DIFFICULTY_ORDER.length];
}
