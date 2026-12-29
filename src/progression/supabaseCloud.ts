/**
 * ASTRA v1 — Pluggable Supabase PostgREST Cloud Save Adapter.
 *
 * Uses standard fetch() with zero extra npm dependencies. Remains 100% offline-safe when
 * VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are unset, or if the network is unavailable.
 */
import {
  registerCloudSyncAdapter,
  syncWithCloud,
  type CloudSyncAdapter,
  type SaveEnvelope,
} from "./saveStore";

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  table?: string;
}

export type CloudSyncStatus = "local" | "synced" | "offline" | "error";

export interface CloudSyncState {
  status: CloudSyncStatus;
  configured: boolean;
  lastSyncAt: number | null;
  lastOutcome: "offline" | "pushed" | "pulled" | null;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

let state: CloudSyncState = {
  status: "local",
  configured: false,
  lastSyncAt: null,
  lastOutcome: null,
};

function sanitizeBaseUrl(url: string): string {
  return url.replace(/\/+$/, "");
}

export function createSupabaseCloudAdapter(
  cfg: SupabaseConfig,
  fetchImpl: FetchLike = fetch,
): CloudSyncAdapter {
  const base = sanitizeBaseUrl(cfg.url);
  const table = cfg.table ?? "player_saves";
  const headers = {
    apikey: cfg.anonKey,
    Authorization: `Bearer ${cfg.anonKey}`,
    "Content-Type": "application/json",
  };

  return {
    name: "supabase",

    async pull(playerId: string): Promise<SaveEnvelope | null> {
      const endpoint = `${base}/rest/v1/${table}?player_id=eq.${encodeURIComponent(playerId)}&select=envelope&limit=1`;
      const res = await fetchImpl(endpoint, { method: "GET", headers });
      if (!res.ok) throw new Error(`Supabase pull failed (${res.status})`);
      const rows = (await res.json()) as Array<{ envelope?: SaveEnvelope }>;
      const env = rows[0]?.envelope;
      if (!env || typeof env !== "object" || typeof env.schemaVersion !== "number" || !env.meta) {
        return null;
      }
      return env;
    },

    async push(envelope: SaveEnvelope): Promise<boolean> {
      const endpoint = `${base}/rest/v1/${table}?on_conflict=player_id`;
      const body = JSON.stringify({
        player_id: envelope.playerId,
        schema_version: envelope.schemaVersion,
        renown_points: envelope.meta.renownPoints,
        updated_at: new Date(envelope.updatedAt).toISOString(),
        envelope,
      });
      const res = await fetchImpl(endpoint, {
        method: "POST",
        headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
        body,
      });
      if (!res.ok) throw new Error(`Supabase push failed (${res.status})`);
      return true;
    },
  };
}

/** Reads Vite env vars (if configured) and registers the Supabase CloudSyncAdapter. */
export function bootstrapCloudSyncFromEnv(
  env: Record<string, string | undefined> = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {},
  fetchImpl?: FetchLike,
): boolean {
  const url = env.VITE_SUPABASE_URL?.trim();
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    registerCloudSyncAdapter(null);
    state = { status: "local", configured: false, lastSyncAt: null, lastOutcome: null };
    return false;
  }
  registerCloudSyncAdapter(createSupabaseCloudAdapter({ url, anonKey }, fetchImpl));
  state = { status: "offline", configured: true, lastSyncAt: null, lastOutcome: null };
  return true;
}

export function getCloudSyncState(): CloudSyncState {
  return { ...state };
}

/** Triggers a safe local <-> cloud sync and updates CloudSyncState for UI badges. */
export async function performCloudSync(
  storage: Pick<Storage, "getItem" | "setItem"> = localStorage,
): Promise<CloudSyncState> {
  if (!state.configured) {
    state = { ...state, status: "local", lastOutcome: "offline" };
    return getCloudSyncState();
  }
  try {
    const outcome = await syncWithCloud(storage);
    if (outcome === "pushed" || outcome === "pulled") {
      state = {
        status: "synced",
        configured: true,
        lastSyncAt: Date.now(),
        lastOutcome: outcome,
      };
    } else {
      state = { ...state, status: "offline", lastOutcome: "offline" };
    }
  } catch {
    state = { ...state, status: "error", lastOutcome: "offline" };
  }
  return getCloudSyncState();
}
