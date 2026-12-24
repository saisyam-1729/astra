import { LADDER } from "../ai/roster";
import type { Difficulty, Mode } from "../engine/types";
import type { Profile } from "./profile";
import { ASTRA_ORDER } from "../astras/catalog";
import { WARRIOR_ORDER } from "./warriors";

/** What happened in the match that just ended. */
export interface MatchStats {
  mode: Mode;
  won: boolean;
  /** 0-based campaign duel index (only meaningful for duels). */
  ladder: number;
  difficulty: Difficulty;
  damageTaken: number;
  /** Astras (anything but the plain arrow) the player loosed. */
  astraShots: number;
  heads: number;
  damage: number;
  /** Seconds of active play. */
  seconds: number;
  /** Stars earned in the raid that just ended. */
  raidStars?: number;
  /** Battle seconds elapsed in that raid. */
  raidSeconds?: number;
  /** True when a Sankalpa Peetha was captured or destroyed. */
  raidPeetha?: boolean;
  /** Fraction of deployed troops still alive, 0..1. */
  raidAliveFrac?: number;
}

export interface Feat {
  id: string;
  name: string;
  /** What the player must do, shown on the Feats screen. */
  hint: string;
  /** Tapasya granted when earned. */
  xp: number;
  /** Judged against the saved profile and, when a match just ended, its stats. */
  earned: (p: Profile, m: MatchStats | null) => boolean;
}

const duelWin = (m: MatchStats | null): m is MatchStats => !!m && m.mode === "duel" && m.won;

export const FEATS: Feat[] = [
  {
    id: "first-blood",
    name: "First Blood",
    hint: "Win your first duel.",
    xp: 100,
    earned: (p) => p.battlesWon >= 1,
  },
  {
    id: "veteran",
    name: "Veteran of the Field",
    hint: "Win 10 duels.",
    xp: 250,
    earned: (p) => p.battlesWon >= 10,
  },
  {
    id: "kurukshetra",
    name: "Kurukshetra",
    hint: "Defeat every warrior in the campaign.",
    xp: 600,
    earned: (p) => p.ladderCleared >= LADDER.length,
  },
  {
    id: "unbroken",
    name: "Unbroken",
    hint: "Win a duel without taking a single hit.",
    xp: 300,
    earned: (_p, m) => duelWin(m) && m.damageTaken <= 0,
  },
  {
    id: "plain-bow",
    name: "Sadharan",
    hint: "Beat the third duel or later using only plain arrows.",
    xp: 400,
    earned: (_p, m) => duelWin(m) && m.ladder >= 2 && m.astraShots === 0,
  },
  {
    id: "swift",
    name: "Swift Shaft",
    hint: "Win a duel in 40 seconds of active play or less.",
    xp: 250,
    earned: (_p, m) => duelWin(m) && m.seconds <= 40,
  },
  {
    id: "headhunter",
    name: "Headhunter",
    hint: "Land 25 headshots in total.",
    xp: 300,
    earned: (p) => p.totalHeadshots >= 25,
  },
  {
    id: "clasher",
    name: "Meeting in the Air",
    hint: "Collide shafts in mid-air 10 times.",
    xp: 300,
    earned: (p) => p.astraClashes >= 10,
  },
  {
    id: "hard-win",
    name: "Tested by Fire",
    hint: "Win a duel on Hard.",
    xp: 350,
    earned: (_p, m) => duelWin(m) && m.difficulty === "hard",
  },
  {
    id: "hard-campaign",
    name: "Dharma Yoddha",
    hint: "Defeat the final warrior on Hard.",
    xp: 1000,
    earned: (_p, m) => duelWin(m) && m.difficulty === "hard" && m.ladder >= LADDER.length - 1,
  },
  {
    id: "all-warriors",
    name: "The Gathered Host",
    hint: "Awaken every warrior.",
    xp: 500,
    earned: (p) => WARRIOR_ORDER.every((id) => p.unlockedWarriors.includes(id)),
  },
  {
    id: "all-astras",
    name: "Master of Astras",
    hint: "Receive every astra.",
    xp: 500,
    earned: (p) => ASTRA_ORDER.every((id) => p.unlockedAstras.includes(id)),
  },
  {
    id: "learner",
    name: "Student of the Bow",
    hint: "Complete the tutorial.",
    xp: 50,
    earned: (p) => p.tutorialDone,
  },
  {
    id: "raid-breach",
    name: "Fortress Breach",
    hint: "Win at least one star in a Fortress Raid.",
    xp: 150,
    earned: (_p, m) => (m?.raidStars ?? 0) >= 1,
  },
  {
    id: "raid-peetha",
    name: "Peetha Seized",
    hint: "Capture a Sankalpa Peetha during a raid.",
    xp: 250,
    earned: (_p, m) => !!m?.raidPeetha,
  },
  {
    id: "raid-swift",
    name: "Lightning Siege",
    hint: "Finish a raid under 120 seconds with at least one star.",
    xp: 300,
    earned: (_p, m) => (m?.raidStars ?? 0) >= 1 && (m?.raidSeconds ?? 999) <= 120,
  },
  {
    id: "raid-host",
    name: "Host Preserved",
    hint: "Win a raid with at least 60% of deployed troops alive.",
    xp: 300,
    earned: (_p, m) => (m?.raidStars ?? 0) >= 1 && (m?.raidAliveFrac ?? 0) >= 0.6,
  },
];

export const FEAT_BY_ID: Record<string, Feat> = Object.fromEntries(FEATS.map((f) => [f.id, f]));

/** Feats the player has not yet earned but now qualifies for. Pure: grants nothing. */
export function newlyEarned(p: Profile, m: MatchStats | null): Feat[] {
  return FEATS.filter((f) => !p.feats.includes(f.id) && f.earned(p, m));
}
