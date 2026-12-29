/**
 * ASTRA v1 — Local-First Versioned Save Envelope, Atomic Backup & Pluggable Cloud Sync Adapter.
 *
 * Designed for Option A -> Supabase (Stage 5): works 100% offline with guest IDs, last-known-good
 * backup, and exportable Save Codes right now; plug in SupabaseCloudAdapter in Stage 5 with zero
 * gameplay-code changes.
 */
import type { CosmeticState } from "./cosmetics";
import { freshCosmeticState } from "./cosmetics";
import { freshFtueState, sanitizeFtueState, type FtueState } from "./ftue";

export const SAVE_SCHEMA_VERSION = 2;
const META_KEY = "astra_v1_meta";
const BACKUP_KEY = "astra_v1_backup";

export interface AccountMeta {
  schemaVersion: number;
  playerId: string;
  updatedAt: number;
  renownPoints: number;
  cosmetics: CosmeticState;
  claimedMilestones: string[];
  ftue?: FtueState;
}

export interface SaveEnvelope {
  schemaVersion: number;
  playerId: string;
  updatedAt: number;
  meta: AccountMeta;
  profileRaw: string | null;
  raidRaw: string | null;
  presetsRaw: string | null;
}

export interface CloudSyncAdapter {
  readonly name: string;
  pull(playerId: string): Promise<SaveEnvelope | null>;
  push(envelope: SaveEnvelope): Promise<boolean>;
}

let activeCloudAdapter: CloudSyncAdapter | null = null;

export function registerCloudSyncAdapter(adapter: CloudSyncAdapter | null): void {
  activeCloudAdapter = adapter;
}

function makeGuestId(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `guest_${Date.now().toString(36)}_${rand}`;
}

export function freshAccountMeta(playerId = makeGuestId()): AccountMeta {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    playerId,
    updatedAt: Date.now(),
    renownPoints: 0,
    cosmetics: freshCosmeticState(),
    claimedMilestones: [],
    ftue: freshFtueState(),
  };
}

export function loadAccountMeta(storage: Pick<Storage, "getItem"> = localStorage): AccountMeta {
  for (const key of [META_KEY, BACKUP_KEY]) {
    try {
      const raw = storage.getItem(key);
      if (!raw) continue;
      const p = JSON.parse(raw) as Partial<AccountMeta>;
      if (!p || typeof p !== "object") continue;
      return {
        schemaVersion: SAVE_SCHEMA_VERSION,
        playerId: typeof p.playerId === "string" && p.playerId.length > 0 ? p.playerId : makeGuestId(),
        updatedAt: typeof p.updatedAt === "number" ? p.updatedAt : Date.now(),
        renownPoints: typeof p.renownPoints === "number" && p.renownPoints >= 0 ? Math.floor(p.renownPoints) : 0,
        cosmetics: p.cosmetics && Array.isArray(p.cosmetics.owned)
          ? { owned: p.cosmetics.owned.filter((x): x is string => typeof x === "string"), equipped: { ...(p.cosmetics.equipped ?? {}) } }
          : freshCosmeticState(),
        claimedMilestones: Array.isArray(p.claimedMilestones)
          ? p.claimedMilestones.filter((x): x is string => typeof x === "string")
          : [],
        ftue: sanitizeFtueState(p.ftue),
      };
    } catch {
      /* fall through to backup */
    }
  }
  return freshAccountMeta();
}

export function saveAccountMeta(meta: AccountMeta, storage: Pick<Storage, "getItem" | "setItem"> = localStorage): void {
  const next: AccountMeta = { ...meta, schemaVersion: SAVE_SCHEMA_VERSION, updatedAt: Date.now() };
  const json = JSON.stringify(next);
  try {
    const prev = storage.getItem(META_KEY);
    if (prev) storage.setItem(BACKUP_KEY, prev);
    storage.setItem(META_KEY, json);
  } catch {
    /* private browsing / quota */
  }
}

/** Resolves local vs. cloud conflict safely by keeping the higher progress/timestamp envelope. */
export function resolveEnvelopeConflict(local: SaveEnvelope, remote: SaveEnvelope): SaveEnvelope {
  if (remote.meta.renownPoints > local.meta.renownPoints) return remote;
  if (local.meta.renownPoints > remote.meta.renownPoints) return local;
  return remote.updatedAt > local.updatedAt ? remote : local;
}

/** Exports a compact JSON Save Code for manual Web<->Device backup before cloud sync is enabled. */
export function exportSaveEnvelope(storage: Pick<Storage, "getItem"> = localStorage): SaveEnvelope {
  const meta = loadAccountMeta(storage);
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    playerId: meta.playerId,
    updatedAt: Date.now(),
    meta,
    profileRaw: storage.getItem("astra-profile-v2"),
    raidRaw: storage.getItem("astra_raid_v1"),
    presetsRaw: storage.getItem("astra_army_presets_v1"),
  };
}

/** Validates and imports a SaveEnvelope into storage (returns false on corrupt payload). */
export function importSaveEnvelope(
  raw: string,
  storage: Pick<Storage, "getItem" | "setItem"> = localStorage,
): boolean {
  try {
    const env = JSON.parse(raw) as Partial<SaveEnvelope>;
    if (!env || typeof env !== "object" || typeof env.schemaVersion !== "number" || !env.meta) return false;
    saveAccountMeta(env.meta, storage);
    if (typeof env.profileRaw === "string") storage.setItem("astra-profile-v2", env.profileRaw);
    if (typeof env.raidRaw === "string") storage.setItem("astra_raid_v1", env.raidRaw);
    if (typeof env.presetsRaw === "string") storage.setItem("astra_army_presets_v1", env.presetsRaw);
    return true;
  } catch {
    return false;
  }
}

export async function syncWithCloud(storage: Pick<Storage, "getItem" | "setItem"> = localStorage): Promise<"offline" | "pushed" | "pulled"> {
  if (!activeCloudAdapter) return "offline";
  const local = exportSaveEnvelope(storage);
  try {
    const remote = await activeCloudAdapter.pull(local.playerId);
    if (remote) {
      const winner = resolveEnvelopeConflict(local, remote);
      if (winner === remote) {
        importSaveEnvelope(JSON.stringify(remote), storage);
        return "pulled";
      }
    }
    await activeCloudAdapter.push(local);
    return "pushed";
  } catch {
    return "offline";
  }
}
