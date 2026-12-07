import type { Difficulty, OpponentDef } from "../engine/types";

/**
 * The story campaign, in order: Kurukshetra Arc followed by the Lanka Arc.
 * Every opponent is a lore-accurate antagonist (allies like Uttara and Ekalavya belong
 * to Ashram / Practice / Free Duel rather than the story campaign).
 */
export const LADDER: OpponentDef[] = [
  {
    warriorId: "none",
    name: "Susharma",
    title: "King of Trigarta",
    tint: "#d7a078",
    skill: 0.22,
    diff: 1,
    tapas: 10,
    aggression: 0.25,
    arc: "Kurukshetra  ·  Chapter I",
    story: "The Samsaptakas draw Arjuna away from the formation. Break Susharma's vanguard.",
  },
  {
    warriorId: "none",
    name: "Jayadratha",
    title: "King of Sindhu",
    tint: "#e07048",
    skill: 0.28,
    diff: 2,
    tapas: 30,
    aggression: 0.42,
    arc: "Kurukshetra  ·  Chapter II",
    story: "Before sunset falls, the Sindhu king must answer for the Chakravyuha.",
  },
  {
    warriorId: "bhagadatta",
    name: "Bhagadatta",
    title: "King of Pragjyotisha",
    tint: "#8fa4c8",
    skill: 0.36,
    diff: 3,
    tapas: 40,
    aggression: 0.55,
    arc: "Kurukshetra  ·  Chapter III",
    story: "Atop Supratika, the veteran king wields the Vaishnava bow against the Pandava line.",
  },
  {
    warriorId: "ashwatthama",
    name: "Ashvatthama",
    title: "Son of Drona",
    tint: "#ff8a62",
    skill: 0.46,
    diff: 3,
    tapas: 50,
    aggression: 0.64,
    arc: "Kurukshetra  ·  Chapter IV",
    story: "Burning with wrath and the undying gem, Drona's son invokes the celestial fire.",
  },
  {
    warriorId: "drona",
    name: "Dronacharya",
    title: "Acharya of the Bow",
    tint: "#e6d3b0",
    skill: 0.58,
    diff: 4,
    tapas: 65,
    aggression: 0.72,
    arc: "Kurukshetra  ·  Chapter V",
    story: "The preceptor himself bars the field. Every shaft you know, he taught.",
  },
  {
    warriorId: "bhishma",
    name: "Bhishma",
    title: "Grandfather of the Kurus",
    tint: "#f4efe4",
    skill: 0.66,
    diff: 4,
    tapas: 75,
    aggression: 0.76,
    arc: "Kurukshetra  ·  Chapter VI",
    story: "Bound by his terrible vow, Devavrata refuses death itself until he wills it.",
  },
  {
    warriorId: "karna",
    name: "Karna",
    title: "Son of Surya",
    tint: "#ffc14d",
    skill: 0.72,
    diff: 5,
    tapas: 80,
    aggression: 0.8,
    arc: "Kurukshetra  ·  Chapter VII",
    story: "Vijaya meets Gandiva at last. The golden Kavacha shines against the dusk.",
  },
  {
    warriorId: "kumbhakarna",
    name: "Kumbhakarna",
    title: "Giant of Lanka",
    tint: "#b5524a",
    skill: 0.74,
    diff: 5,
    tapas: 82,
    aggression: 0.82,
    arc: "Lanka  ·  Chapter VIII",
    story: "Roused from six months of slumber, the colossus shakes the battlefield.",
  },
  {
    warriorId: "indrajit",
    name: "Indrajit",
    title: "Meghanada, Conqueror of Indra",
    tint: "#b9c7e6",
    skill: 0.78,
    diff: 5,
    tapas: 88,
    aggression: 0.84,
    arc: "Lanka  ·  Chapter IX",
    story: "Veiled in thunderclouds, the master of Maya looses Nagastra from the unseen sky.",
  },
  {
    warriorId: "ravana",
    name: "Ravana",
    title: "Ten-Headed King of Lanka",
    tint: "#d6a24a",
    skill: 0.85,
    diff: 5,
    tapas: 95,
    aggression: 0.88,
    arc: "Lanka  ·  Finale",
    story: "Lord of the three worlds. Only supreme astras can settle the final reckoning.",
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
