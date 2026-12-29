/**
 * ASTRA v1 — Batched, Offline-Safe Supabase Analytics Transport.
 *
 * Queues non-PII AnalyticsEvent records and flushes them in batches to Supabase PostgREST.
 * Never throws or blocks gameplay when offline or unconfigured.
 */
import { setAnalyticsTransport, type AnalyticsEvent } from "./analytics";

export interface AnalyticsBackendConfig {
  url: string;
  anonKey: string;
  table?: string;
  batchSize?: number;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

const MAX_PENDING = 100;

export interface BatchedAnalyticsController {
  enqueue(event: AnalyticsEvent): void;
  flush(): Promise<boolean>;
  pendingCount(): number;
}

export function createSupabaseAnalyticsTransport(
  cfg: AnalyticsBackendConfig,
  fetchImpl: FetchLike = fetch,
): BatchedAnalyticsController {
  const base = cfg.url.replace(/\/+$/, "");
  const table = cfg.table ?? "analytics_events";
  const batchSize = Math.max(1, cfg.batchSize ?? 10);
  const endpoint = `${base}/rest/v1/${table}`;
  const headers = {
    apikey: cfg.anonKey,
    Authorization: `Bearer ${cfg.anonKey}`,
    "Content-Type": "application/json",
    Prefer: "return=minimal",
  };

  let pending: AnalyticsEvent[] = [];
  let inFlight = false;

  async function flush(): Promise<boolean> {
    if (inFlight || pending.length === 0) return true;
    inFlight = true;
    const batch = pending.splice(0, batchSize);
    try {
      const rows = batch.map((ev) => ({
        player_id: ev.playerId,
        event_name: ev.name,
        event_ts: new Date(ev.ts).toISOString(),
        props: ev.props,
      }));
      const res = await fetchImpl(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(rows),
      });
      if (!res.ok) {
        pending = [...batch, ...pending].slice(0, MAX_PENDING);
        return false;
      }
      return true;
    } catch {
      pending = [...batch, ...pending].slice(0, MAX_PENDING);
      return false;
    } finally {
      inFlight = false;
    }
  }

  function enqueue(event: AnalyticsEvent): void {
    pending.push(event);
    if (pending.length > MAX_PENDING) {
      pending.splice(0, pending.length - MAX_PENDING);
    }
    if (pending.length >= batchSize) {
      void flush();
    }
  }

  return {
    enqueue,
    flush,
    pendingCount: () => pending.length,
  };
}

let activeController: BatchedAnalyticsController | null = null;

/** Attaches the Supabase analytics transport if Vite env vars are configured. */
export function bootstrapAnalyticsFromEnv(
  env: Record<string, string | undefined> = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {},
  fetchImpl?: FetchLike,
): boolean {
  const url = env.VITE_SUPABASE_URL?.trim();
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    activeController = null;
    setAnalyticsTransport(null);
    return false;
  }
  activeController = createSupabaseAnalyticsTransport({ url, anonKey }, fetchImpl);
  setAnalyticsTransport((ev) => activeController?.enqueue(ev));
  return true;
}

export async function flushAnalytics(): Promise<boolean> {
  if (!activeController) return true;
  return activeController.flush();
}
