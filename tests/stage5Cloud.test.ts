import { describe, expect, it, vi } from "vitest";
import {
  bootstrapCloudSyncFromEnv,
  createSupabaseCloudAdapter,
  getCloudSyncState,
  performCloudSync,
} from "../src/progression/supabaseCloud";
import {
  bootstrapAnalyticsFromEnv,
  createSupabaseAnalyticsTransport,
  flushAnalytics,
} from "../src/telemetry/supabaseAnalytics";
import {
  exportSaveEnvelope,
  freshAccountMeta,
  loadAccountMeta,
  registerCloudSyncAdapter,
  saveAccountMeta,
  type SaveEnvelope,
} from "../src/progression/saveStore";
import { clearAnalyticsBuffer, setAnalyticsTransport, trackEvent } from "../src/telemetry/analytics";
import { APP_VERSION, LEGAL_DISCLOSURE } from "../src/version";

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() { return map.size; },
    clear: () => map.clear(),
    getItem: (k: string) => map.get(k) ?? null,
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    removeItem: (k: string) => { map.delete(k); },
    setItem: (k: string, v: string) => { map.set(k, v); },
  };
}

describe("Stage 5 Supabase cloud save adapter", () => {
  it("stays local and offline-safe when env vars are missing", async () => {
    const ok = bootstrapCloudSyncFromEnv({});
    expect(ok).toBe(false);
    expect(getCloudSyncState().status).toBe("local");
    const res = await performCloudSync(memoryStorage());
    expect(res.status).toBe("local");
  });

  it("pushes local save when remote is empty and pulls higher-renown remote save", async () => {
    const store = memoryStorage();
    const localMeta = freshAccountMeta("guest_sync_1");
    localMeta.renownPoints = 120;
    saveAccountMeta(localMeta, store);

    let remoteRow: SaveEnvelope | null = null;
    const mockFetch = vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === "GET") {
        return new Response(JSON.stringify(remoteRow ? [{ envelope: remoteRow }] : []), { status: 200 });
      }
      const parsed = JSON.parse(String(init?.body)) as { envelope: SaveEnvelope };
      remoteRow = parsed.envelope;
      return new Response("", { status: 201 });
    });

    const configured = bootstrapCloudSyncFromEnv(
      { VITE_SUPABASE_URL: "https://example.supabase.co", VITE_SUPABASE_ANON_KEY: "anon-key" },
      mockFetch as unknown as typeof fetch,
    );
    expect(configured).toBe(true);

    const pushed = await performCloudSync(store);
    expect(pushed.status).toBe("synced");
    expect(pushed.lastOutcome).toBe("pushed");
    expect(remoteRow?.meta.renownPoints).toBe(120);

    // Simulate remote progress advancing on another device
    const remoteHigher: SaveEnvelope = {
      ...exportSaveEnvelope(store),
      meta: { ...localMeta, renownPoints: 450 },
    };
    remoteRow = remoteHigher;

    const pulled = await performCloudSync(store);
    expect(pulled.status).toBe("synced");
    expect(pulled.lastOutcome).toBe("pulled");
    expect(loadAccountMeta(store).renownPoints).toBe(450);

    registerCloudSyncAdapter(null);
  });

  it("degrades gracefully to offline when fetch rejects", async () => {
    const adapter = createSupabaseCloudAdapter(
      { url: "https://example.supabase.co", anonKey: "anon-key" },
      (async () => { throw new Error("network down"); }) as unknown as typeof fetch,
    );
    registerCloudSyncAdapter(adapter);
    bootstrapCloudSyncFromEnv(
      { VITE_SUPABASE_URL: "https://example.supabase.co", VITE_SUPABASE_ANON_KEY: "anon-key" },
      (async () => { throw new Error("network down"); }) as unknown as typeof fetch,
    );
    const res = await performCloudSync(memoryStorage());
    expect(res.status).toBe("offline");
    registerCloudSyncAdapter(null);
  });
});

describe("Stage 5 batched analytics transport & version metadata", () => {
  it("batches events, flushes via fetch, and retains queue on failure", async () => {
    let shouldFail = true;
    const sent: unknown[] = [];
    const mockFetch = vi.fn(async (_url: string, init?: RequestInit) => {
      if (shouldFail) return new Response("err", { status: 503 });
      sent.push(JSON.parse(String(init?.body)));
      return new Response("", { status: 201 });
    });

    const transport = createSupabaseAnalyticsTransport(
      { url: "https://example.supabase.co", anonKey: "anon-key", batchSize: 5 },
      mockFetch as unknown as typeof fetch,
    );
    clearAnalyticsBuffer();
    setAnalyticsTransport((ev) => transport.enqueue(ev));

    trackEvent("session_started", { platform: "web" });
    trackEvent("error_captured", { message: "test" });
    expect(transport.pendingCount()).toBe(2);

    expect(await transport.flush()).toBe(false);
    expect(transport.pendingCount()).toBe(2);

    shouldFail = false;
    expect(await transport.flush()).toBe(true);
    expect(transport.pendingCount()).toBe(0);
    expect(sent).toHaveLength(1);

    expect(bootstrapAnalyticsFromEnv({})).toBe(false);
    expect(await flushAnalytics()).toBe(true);
  });

  it("exposes release version and privacy disclosure", () => {
    expect(APP_VERSION).toMatch(/^1\.0\.0/);
    expect(LEGAL_DISCLOSURE.privacyBody).toContain("guest ID");
  });
});
