import { ASTRA_ORDER, ASTRAS } from "../astras/catalog";
import type { AstraId, BowId, Difficulty, WarriorId } from "../engine/types";
import { DIFFICULTY_ORDER } from "../ai/roster";
import { BOW_ORDER, bowUnlocked } from "./bows";
import { FEAT_BY_ID, newlyEarned, type MatchStats } from "./feats";
import { WARRIOR_ORDER, WARRIORS } from "./warriors";

const KEY = "astra-profile-v2";

/** The unlock-all sandbox is a development aid only; production builds never enable it. */
export const SANDBOX_ALLOWED = import.meta.env.DEV;

export interface Boon {
  kind: "warrior" | "astra" | "feat";
  id: string;
  name: string;
  lore: string;
}

const pendingBoons: Boon[] = [];

export interface Profile {
  battlesWon: number;
  totalMatches: number;
  totalPlaytimeSeconds: number;
  tapasyaXP: number;
  astraClashes: number;
  totalHeadshots: number;
  totalDamage: number;
  /** Ids of earned feats (see feats.ts). */
  feats: string[];
  difficulty: Difficulty;
  /** Warrior the second player uses in Pass & Play; "none" is the default archer. */
  rivalWarrior: WarriorId | "none";
  tutorialDone: boolean;
  /** Number of campaign duels cleared in order (0..LADDER length). */
  ladderCleared: number;
  unlockedWarriors: WarriorId[];
  /** Astras attained by the currently selected warrior (kept in sync with `warriorAstras[selectedWarrior]`). */
  unlockedAstras: AstraId[];
  /** Per-warrior attained astras: an astra blessed on one warrior cannot be used by another until they attain it. */
  warriorAstras: Partial<Record<WarriorId, AstraId[]>>;
  /** Per-warrior duel wins, used so each warrior attains astras through their own battles. */
  warriorWins: Partial<Record<WarriorId, number>>;
  /** Per-warrior active playtime seconds, so each warrior attains astras through their own tapas. */
  warriorPlaytime: Partial<Record<WarriorId, number>>;
  selectedWarrior: WarriorId;
  selectedBow: BowId;
  equippedLoadout: (AstraId | null)[];
  sandbox: boolean;
}

export interface UnlockRule {
  id: string;
  name: string;
  wins: number;
  minutes: number;
  xp: number;
  kind: "warrior" | "astra";
}

let cache: Profile | null = null;

function starter(): Profile {
  return {
    battlesWon: 0,
    totalMatches: 0,
    totalPlaytimeSeconds: 0,
    tapasyaXP: 0,
    astraClashes: 0,
    totalHeadshots: 0,
    totalDamage: 0,
    feats: [],
    difficulty: "normal",
    rivalWarrior: "none",
    tutorialDone: false,
    ladderCleared: 0,
    unlockedWarriors: ["arjuna"],
    unlockedAstras: ["basic"],
    warriorAstras: { arjuna: ["basic"] },
    warriorWins: { arjuna: 0 },
    warriorPlaytime: { arjuna: 0 },
    selectedWarrior: "arjuna",
    selectedBow: "default",
    equippedLoadout: [null, null, null, null, null],
    sandbox: false,
  };
}

export function profile(): Profile {
  if (cache) return cache;
  cache = starter();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return cache;
    const parsed = JSON.parse(raw) as Partial<Profile>;
    cache = sanitize(parsed);
  } catch {
    cache = starter();
  }
  return cache;
}

export function saveProfile(): void {
  const data = profile();
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    /* private mode */
  }
}

/** Warriors replaced when the roster changed: anyone who had unlocked or picked one keeps the slot. */
const RENAMED: Record<string, WarriorId> = { rama: "ravana", abhimanyu: "bhagadatta", lakshmana: "kumbhakarna" };

function migrate(id: unknown): unknown {
  return typeof id === "string" && id in RENAMED ? RENAMED[id] : id;
}

function sanitize(parsed: Partial<Profile>): Profile {
  parsed = {
    ...parsed,
    unlockedWarriors: Array.isArray(parsed.unlockedWarriors) ? (parsed.unlockedWarriors.map(migrate) as WarriorId[]) : parsed.unlockedWarriors,
    selectedWarrior: migrate(parsed.selectedWarrior) as WarriorId,
    rivalWarrior: migrate(parsed.rivalWarrior) as WarriorId,
  };
  const base = starter();
  const warriors = (parsed.unlockedWarriors ?? []).filter((id): id is WarriorId => WARRIOR_ORDER.includes(id as WarriorId));
  const astras = (parsed.unlockedAstras ?? []).filter((id): id is AstraId => ASTRA_ORDER.includes(id as AstraId));
  const loadoutRaw = Array.isArray(parsed.equippedLoadout) ? parsed.equippedLoadout : base.equippedLoadout;
  const loadout: (AstraId | null)[] = [null, null, null, null, null];
  for (let i = 0; i < 5; i++) {
    const id = loadoutRaw[i];
    loadout[i] = id && ASTRA_ORDER.includes(id) && id !== "basic" ? id : null;
  }
  const selected = WARRIOR_ORDER.includes(parsed.selectedWarrior as WarriorId) ? (parsed.selectedWarrior as WarriorId) : "arjuna";
  const winsTotal = Math.max(0, Number(parsed.battlesWon) || 0);
  const warriorAstras: Partial<Record<WarriorId, AstraId[]>> = {};
  if (parsed.warriorAstras && typeof parsed.warriorAstras === "object") {
    for (const wid of WARRIOR_ORDER) {
      const list = parsed.warriorAstras[wid];
      if (Array.isArray(list)) {
        const clean = list.filter((id): id is AstraId => ASTRA_ORDER.includes(id as AstraId));
        warriorAstras[wid] = Array.from(new Set(["basic", ...clean]));
      }
    }
  }
  // Migrate legacy saves: any top-level unlockedAstras belong to the selected warrior.
  if (!warriorAstras[selected]) {
    warriorAstras[selected] = Array.from(new Set(["basic", ...astras]));
  }
  const warriorWins: Partial<Record<WarriorId, number>> = {};
  if (parsed.warriorWins && typeof parsed.warriorWins === "object") {
    for (const wid of WARRIOR_ORDER) {
      const wv = parsed.warriorWins[wid];
      if (typeof wv === "number" && Number.isFinite(wv)) warriorWins[wid] = Math.max(0, Math.floor(wv));
    }
  }
  if (warriorWins[selected] === undefined) warriorWins[selected] = winsTotal;
  const playTotal = Math.max(0, Number(parsed.totalPlaytimeSeconds) || 0);
  const warriorPlaytime: Partial<Record<WarriorId, number>> = {};
  if (parsed.warriorPlaytime && typeof parsed.warriorPlaytime === "object") {
    for (const wid of WARRIOR_ORDER) {
      const pt = parsed.warriorPlaytime[wid];
      if (typeof pt === "number" && Number.isFinite(pt)) warriorPlaytime[wid] = Math.max(0, pt);
    }
  }
  if (warriorPlaytime[selected] === undefined) warriorPlaytime[selected] = playTotal;

  const next: Profile = {
    battlesWon: winsTotal,
    totalMatches: Math.max(0, Number(parsed.totalMatches) || 0),
    totalPlaytimeSeconds: playTotal,
    tapasyaXP: Math.max(0, Number(parsed.tapasyaXP) || 0),
    astraClashes: Math.max(0, Number(parsed.astraClashes) || 0),
    totalHeadshots: Math.max(0, Math.floor(Number(parsed.totalHeadshots) || 0)),
    totalDamage: Math.max(0, Math.round(Number(parsed.totalDamage) || 0)),
    feats: Array.from(new Set((Array.isArray(parsed.feats) ? parsed.feats : []).filter((id): id is string => typeof id === "string" && id in FEAT_BY_ID))),
    difficulty: DIFFICULTY_ORDER.includes(parsed.difficulty as Difficulty) ? (parsed.difficulty as Difficulty) : "normal",
    rivalWarrior: WARRIOR_ORDER.includes(parsed.rivalWarrior as WarriorId) ? (parsed.rivalWarrior as WarriorId) : "none",
    tutorialDone: Boolean(parsed.tutorialDone),
    ladderCleared: Math.max(0, Math.floor(Number(parsed.ladderCleared) || 0)),
    unlockedWarriors: Array.from(new Set(["arjuna", ...warriors])),
    unlockedAstras: warriorAstras[selected]!,
    warriorAstras,
    warriorWins,
    warriorPlaytime,
    selectedWarrior: selected,
    selectedBow: BOW_ORDER.includes(parsed.selectedBow as BowId) && bowUnlocked(parsed.selectedBow as BowId, winsTotal, SANDBOX_ALLOWED && Boolean(parsed.sandbox)) ? (parsed.selectedBow as BowId) : "default",
    equippedLoadout: loadout,
    sandbox: SANDBOX_ALLOWED && Boolean(parsed.sandbox),
  };
  applyMilestones(next, false);
  if (!next.unlockedWarriors.includes(next.selectedWarrior)) next.selectedWarrior = "arjuna";
  syncSelectedAstras(next);
  return next;
}

function warriorAstraList(data: Profile, wid: WarriorId): AstraId[] {
  let list = data.warriorAstras[wid];
  if (!list) {
    list = ["basic"];
    data.warriorAstras[wid] = list;
  }
  return list;
}

function syncSelectedAstras(data: Profile): void {
  data.unlockedAstras = warriorAstraList(data, data.selectedWarrior);
  data.equippedLoadout = data.equippedLoadout.map((id) => (id && astraAvailable(data, id, data.selectedWarrior) ? id : null));
}

export function astraRule(id: AstraId): UnlockRule {
  const table: Record<AstraId, [number, number, number]> = {
    basic: [0, 0, 0],
    agni: [1, 4, 250],
    varuna: [3, 10, 450],
    vayu: [5, 16, 700],
    parjanya: [7, 0, 950],
    naga: [9, 22, 1200],
    garuda: [11, 0, 1450],
    parvata: [13, 30, 1750],
    sammohana: [12, 0, 1600],
    twashtra: [15, 35, 1950],
    indra: [17, 0, 2300],
    vajra: [20, 45, 2800],
    surya: [23, 0, 3300],
    bhargava: [26, 60, 3900],
    brahma: [30, 75, 4800],
    narayana: [35, 95, 5800],
    pashupata: [40, 120, 6800],
    somastra: [6, 18, 850],
    shabdavedhi: [10, 24, 1300],
    nagapasha: [14, 32, 1850],
    vasavi: [28, 70, 4400],
    vaishnava: [38, 110, 6200],
    brahmashira: [45, 135, 7600],
  };
  const [wins, minutes, xp] = table[id];
  return { id, name: ASTRAS[id].name, wins, minutes, xp, kind: "astra" };
}

export function warriorRule(id: WarriorId): UnlockRule {
  const w = WARRIORS[id];
  return { id, name: w.name, wins: w.wins, minutes: w.minutes, xp: w.xp, kind: "warrior" };
}

export function ruleMet(rule: UnlockRule, data = profile(), wid?: WarriorId): boolean {
  if (rule.wins <= 0 && rule.minutes <= 0) return true;
  const active = wid ?? data.selectedWarrior;
  const wins = rule.kind === "astra" ? (data.warriorWins[active] ?? 0) : data.battlesWon;
  const secs = rule.kind === "astra" ? (data.warriorPlaytime[active] ?? 0) : data.totalPlaytimeSeconds;
  if (rule.wins > 0 && wins >= rule.wins) return true;
  if (rule.minutes > 0 && secs >= rule.minutes * 60) return true;
  return false;
}

function seatAstra(data: Profile, id: AstraId): void {
  if (id === "basic" || data.equippedLoadout.includes(id)) return;
  const slot = data.equippedLoadout.indexOf(null);
  if (slot >= 0) data.equippedLoadout[slot] = id;
}

function applyMilestones(data: Profile, announce: boolean): void {
  for (const id of WARRIOR_ORDER) {
    if (!data.unlockedWarriors.includes(id) && ruleMet(warriorRule(id), data)) {
      data.unlockedWarriors.push(id);
      if (announce) {
        const warrior = WARRIORS[id];
        pendingBoons.push({ kind: "warrior", id, name: warrior.name, lore: `${warrior.passive}. ${warrior.blurb}` });
      }
    }
  }
  const active = data.selectedWarrior;
  const owned = warriorAstraList(data, active);
  for (const id of ASTRA_ORDER) {
    if (!owned.includes(id) && ruleMet(astraRule(id), data, active)) {
      owned.push(id);
      seatAstra(data, id);
      if (announce) pendingBoons.push({ kind: "astra", id, name: ASTRAS[id].name, lore: `${WARRIORS[active].name} attains ${ASTRAS[id].name}. ${ASTRAS[id].blurb}` });
    }
  }
  data.unlockedAstras = owned;
}

export function takeBoons(): Boon[] {
  return pendingBoons.splice(0, pendingBoons.length);
}

export function sealedHint(rule: UnlockRule): string {
  const duels = rule.wins === 1 ? "1 duel" : `${rule.wins} duels`;
  if (rule.wins > 0 && rule.minutes > 0) return `Win ${duels}, or endure ${rule.minutes} active minutes`;
  if (rule.wins > 0) return `Win ${duels} to awaken`;
  if (rule.minutes > 0) return `Endure ${rule.minutes} active minutes in the field`;
  return "Bestowed at the first bow";
}

export function warriorUnlocked(id: WarriorId, data = profile()): boolean {
  return data.sandbox || data.unlockedWarriors.includes(id);
}

export function astraAvailable(data: Profile, id: AstraId, wid: WarriorId = data.selectedWarrior): boolean {
  return data.sandbox || warriorAstraList(data, wid).includes(id);
}

export function astraUnlocked(id: AstraId, wid?: WarriorId): boolean {
  const data = profile();
  return astraAvailable(data, id, wid ?? data.selectedWarrior);
}

/** All astras blessed upon `wid` (including those not currently slotted in the 5-slot quiver). */
export function blessedAstras(wid?: WarriorId): AstraId[] {
  const data = profile();
  if (data.sandbox) return [...ASTRA_ORDER];
  return [...warriorAstraList(data, wid ?? data.selectedWarrior)];
}

export function requirementText(rule: UnlockRule, data = profile()): string {
  if (ruleMet(rule, data)) return "Bestowed";
  return sealedHint(rule);
}

export function progressFraction(rule: UnlockRule, data = profile()): number {
  if (ruleMet(rule, data)) return 1;
  const active = data.selectedWarrior;
  const wins = rule.kind === "astra" ? (data.warriorWins[active] ?? 0) : data.battlesWon;
  const secs = rule.kind === "astra" ? (data.warriorPlaytime[active] ?? 0) : data.totalPlaytimeSeconds;
  const ratios: number[] = [];
  if (rule.wins > 0) ratios.push(wins / rule.wins);
  if (rule.minutes > 0) ratios.push(secs / (rule.minutes * 60));
  return Math.max(0, Math.min(0.99, ratios.length ? Math.max(...ratios) : 0));
}

/** Adds active (non-idle) play time. Callers must only pass time the player was actually playing. */
export function tickPlaytime(dt: number): void {
  const data = profile();
  if (data.sandbox) return;
  data.totalPlaytimeSeconds += dt;
  data.warriorPlaytime[data.selectedWarrior] = (data.warriorPlaytime[data.selectedWarrior] ?? 0) + dt;
  applyMilestones(data, true);
}

export function flushProfile(): void {
  saveProfile();
}

export function spendUnlock(rule: UnlockRule): boolean {
  const data = profile();
  if (data.sandbox) return false;
  const active = data.selectedWarrior;
  const owned = warriorAstraList(data, active);
  if (rule.kind === "astra" && owned.includes(rule.id as AstraId)) return false;
  if (rule.kind === "warrior" && data.unlockedWarriors.includes(rule.id as WarriorId)) return false;
  if (rule.xp <= 0 || data.tapasyaXP < rule.xp) return false;
  data.tapasyaXP -= rule.xp;
  if (rule.kind === "astra") {
    const id = rule.id as AstraId;
    owned.push(id);
    data.unlockedAstras = owned;
    seatAstra(data, id);
    pendingBoons.push({ kind: "astra", id, name: ASTRAS[id].name, lore: `${WARRIORS[active].name} attains ${ASTRAS[id].name}. ${ASTRAS[id].blurb}` });
  } else {
    const id = rule.id as WarriorId;
    data.unlockedWarriors.push(id);
    const warrior = WARRIORS[id];
    pendingBoons.push({ kind: "warrior", id, name: warrior.name, lore: `${warrior.passive}. ${warrior.blurb}` });
  }
  awardFeats(data, null);
  saveProfile();
  return true;
}

export function toggleSandbox(): boolean {
  const data = profile();
  if (!SANDBOX_ALLOWED) return false;
  data.sandbox = !data.sandbox;
  if (!data.sandbox) {
    if (!data.unlockedWarriors.includes(data.selectedWarrior)) data.selectedWarrior = "arjuna";
    syncSelectedAstras(data);
  }
  saveProfile();
  return data.sandbox;
}

export function setWarrior(id: WarriorId): void {
  if (!warriorUnlocked(id)) return;
  const data = profile();
  data.selectedWarrior = id;
  syncSelectedAstras(data);
  saveProfile();
}

export function unlockedBows(): BowId[] {
  const data = profile();
  return BOW_ORDER.filter((id) => bowUnlocked(id, data.battlesWon, data.sandbox));
}

export function setBow(id: BowId): void {
  const data = profile();
  if (!BOW_ORDER.includes(id) || !bowUnlocked(id, data.battlesWon, data.sandbox)) return;
  data.selectedBow = id;
  saveProfile();
}

export function setLoadoutSlot(index: number, id: AstraId | null): void {
  const data = profile();
  if (index < 0 || index > 4) return;
  if (id && (id === "basic" || !astraUnlocked(id))) return;
  if (id && data.equippedLoadout.includes(id)) {
    const existing = data.equippedLoadout.indexOf(id);
    if (existing !== index) data.equippedLoadout[existing] = null;
  }
  data.equippedLoadout[index] = id;
  saveProfile();
}

export interface MatchGrant {
  won: boolean;
  xp: number;
  clashes: number;
  /** Detailed stats, used for lifetime totals and feats. */
  stats?: MatchStats;
}

/** Grants every feat the player now qualifies for: Tapasya, a boon card and a saved record. */
function awardFeats(data: Profile, stats: MatchStats | null): void {
  if (data.sandbox) return;
  for (const feat of newlyEarned(data, stats)) {
    data.feats.push(feat.id);
    data.tapasyaXP += feat.xp;
    pendingBoons.push({ kind: "feat", id: feat.id, name: feat.name, lore: `${feat.hint} +${feat.xp} Tapasya` });
  }
}

/** Records a finished match. Sandbox matches earn nothing; returns the XP actually granted. */
export function recordMatch(grant: MatchGrant): number {
  const data = profile();
  if (data.sandbox) return 0;
  data.totalMatches += 1;
  if (grant.won) {
    data.battlesWon += 1;
    data.warriorWins[data.selectedWarrior] = (data.warriorWins[data.selectedWarrior] ?? 0) + 1;
  }
  data.tapasyaXP += Math.max(0, Math.round(grant.xp));
  // Lifetime totals that feed feats only count real duels, so Practice's still target
  // and two-player Pass & Play cannot be used to farm them.
  const counts = !grant.stats || grant.stats.mode === "duel";
  if (counts) data.astraClashes += Math.max(0, grant.clashes);
  if (grant.stats && counts) {
    data.totalHeadshots += Math.max(0, Math.floor(grant.stats.heads));
    data.totalDamage += Math.max(0, Math.round(grant.stats.damage));
  }
  applyMilestones(data, true);
  awardFeats(data, grant.stats ?? null);
  saveProfile();
  return Math.max(0, Math.round(grant.xp));
}

export function setDifficulty(d: Difficulty): void {
  if (!DIFFICULTY_ORDER.includes(d)) return;
  profile().difficulty = d;
  saveProfile();
}

/** Chooses the Pass & Play rival's warrior; locked warriors are refused. */
export function setRival(id: WarriorId | "none"): void {
  if (id !== "none" && !warriorUnlocked(id)) return;
  profile().rivalWarrior = id;
  saveProfile();
}

/** Warriors the rival can currently use, with "none" (the default archer) first. */
export function rivalChoices(): (WarriorId | "none")[] {
  return ["none", ...WARRIOR_ORDER.filter((id) => warriorUnlocked(id))];
}

export function completeTutorial(): void {
  const data = profile();
  if (data.tutorialDone) return;
  data.tutorialDone = true;
  awardFeats(data, null);
  saveProfile();
}

/** Marks campaign duel `index` (0-based) as cleared, so the next Duel starts at the following opponent. */
export function recordLadderClear(index: number): void {
  const data = profile();
  if (data.sandbox) return;
  data.ladderCleared = Math.max(data.ladderCleared, index + 1);
  saveProfile();
}

export function hotbarAstras(): AstraId[] {
  const data = profile();
  const slots = data.equippedLoadout.filter((id): id is AstraId => !!id && astraAvailable(data, id));
  return ["basic", ...slots];
}
