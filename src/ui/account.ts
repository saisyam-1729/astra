/**
 * Web session wrapper around AccountMeta: load/save, first-clear tracking, and Renown awards.
 * Shared progression modules stay untouched; this file only calls their public APIs.
 */
import {
  calculateRenownAward,
  renownRankFor,
  type RenownAwardInput,
  type RenownRankInfo,
} from "../progression/renown";
import {
  loadAccountMeta,
  saveAccountMeta,
  type AccountMeta,
} from "../progression/saveStore";
import { setAnalyticsPlayer } from "../telemetry/analytics";

export type MetaStorage = Pick<Storage, "getItem" | "setItem">;

let cache: AccountMeta | null = null;
let storageRef: MetaStorage | null = null;

function memoryFallback(): MetaStorage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
  };
}

function storage(): MetaStorage {
  if (storageRef) return storageRef;
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    /* private mode or tests without DOM */
  }
  storageRef = memoryFallback();
  return storageRef;
}

/** Boots the in-memory AccountMeta, persisting a fresh guest id on first run. */
export function bootAccountMeta(store: MetaStorage = storage()): AccountMeta {
  storageRef = store;
  cache = loadAccountMeta(store);
  const had = store.getItem("astra_v1_meta");
  if (!had) saveAccountMeta(cache, store);
  setAnalyticsPlayer(cache.playerId);
  return cache;
}

export function accountMeta(): AccountMeta {
  if (!cache) return bootAccountMeta();
  return cache;
}

export function persistAccountMeta(next: AccountMeta = accountMeta()): AccountMeta {
  cache = next;
  saveAccountMeta(next, storage());
  setAnalyticsPlayer(next.playerId);
  return next;
}

/** Reloads AccountMeta from storage after an import. */
export function reloadAccountMeta(): AccountMeta {
  cache = loadAccountMeta(storage());
  setAnalyticsPlayer(cache.playerId);
  return cache;
}

export function claimed(id: string, meta: AccountMeta = accountMeta()): boolean {
  return meta.claimedMilestones.includes(id);
}

export function markClaimed(meta: AccountMeta, id: string): AccountMeta {
  if (meta.claimedMilestones.includes(id)) return meta;
  return { ...meta, claimedMilestones: [...meta.claimedMilestones, id] };
}

export interface RenownGrant {
  meta: AccountMeta;
  gained: number;
  rank: RenownRankInfo;
}

function grant(meta: AccountMeta, input: RenownAwardInput, milestone?: string): RenownGrant {
  const gained = calculateRenownAward(input);
  let next = { ...meta, renownPoints: meta.renownPoints + gained };
  if (milestone && (input.firstTime !== false || input.source === "raid_stars")) {
    next = markClaimed(next, milestone);
  }
  return { meta: next, gained, rank: renownRankFor(next.renownPoints) };
}

export function raidStarMilestone(chapter: number): string {
  return `raid:${chapter}`;
}

export function commanderMilestone(chapter: number): string {
  return `cmd:${chapter}`;
}

export function duelMilestone(ladder: number): string {
  return `duel:${ladder}`;
}

export function chapterMilestone(chapter: number): string {
  return `chapter:${chapter}`;
}

export function bonusMilestone(chapter: number): string {
  return `bonus:${chapter}`;
}

export function dailyMilestone(day: number): string {
  return `daily:${day}`;
}

/** Awards raid-star Renown from newly earned stars, plus first-time bonus/daily extras. */
export function awardRaidRenown(
  meta: AccountMeta,
  opts: { chapter: number; stars: number; prevStars: number; bonusDone: boolean; daily: boolean; day: number },
): RenownGrant {
  const newStars = Math.max(0, opts.stars - Math.max(0, opts.prevStars));
  let next = meta;
  let gained = 0;
  if (opts.stars > 0) {
    const raid = grant(next, { source: "raid_stars", newStars, firstTime: newStars > 0 }, newStars > 0 ? raidStarMilestone(opts.chapter) : undefined);
    next = raid.meta;
    gained += raid.gained;
  }
  if (opts.bonusDone) {
    const first = !claimed(bonusMilestone(opts.chapter), next);
    const bonus = grant(next, { source: "bonus_objective", firstTime: first }, first ? bonusMilestone(opts.chapter) : undefined);
    next = bonus.meta;
    gained += bonus.gained;
  }
  if (opts.daily && opts.stars > 0) {
    const first = !claimed(dailyMilestone(opts.day), next);
    const daily = grant(next, { source: "daily_durg", firstTime: first }, first ? dailyMilestone(opts.day) : undefined);
    next = daily.meta;
    gained += daily.gained;
  }
  return { meta: next, gained, rank: renownRankFor(next.renownPoints) };
}

export function awardCommanderRenown(meta: AccountMeta, chapter: number, firstTime: boolean): RenownGrant {
  return grant(meta, { source: "commander_duel", firstTime }, firstTime ? commanderMilestone(chapter) : undefined);
}

export function awardCampaignDuelRenown(meta: AccountMeta, ladder: number, firstTime: boolean): RenownGrant {
  let result = grant(meta, { source: "duel_win", firstTime }, firstTime ? duelMilestone(ladder) : undefined);
  if (firstTime) {
    result = {
      ...result,
      meta: markClaimed(result.meta, chapterMilestone(ladder)),
    };
  }
  return result;
}

/** Repeat campaign or commander clears pay a quarter of the match XP. */
export function farmXpScale(firstTime: boolean): number {
  return firstTime ? 1 : 0.25;
}
