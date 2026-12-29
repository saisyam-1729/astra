/**
 * ASTRA v1 — Privacy-Friendly, Offline-Safe Lifecycle Analytics Emitter.
 *
 * Implements the 15 canonical v1 events from the Graduation Brief using pseudonymous guest IDs.
 * Stores a bounded in-memory ring buffer by default; attach a Supabase/HTTP transport in Stage 5.
 */

export type AnalyticsEventName =
  | "session_started"
  | "tutorial_started"
  | "tutorial_completed"
  | "duel_started"
  | "duel_completed"
  | "duel_failed"
  | "raid_started"
  | "raid_completed"
  | "raid_failed"
  | "commander_duel_unlocked"
  | "commander_duel_completed"
  | "chapter_completed"
  | "armoury_upgrade_purchased"
  | "warrior_unlocked"
  | "session_ended"
  | "error_captured";

export interface AnalyticsEvent {
  name: AnalyticsEventName;
  ts: number;
  playerId: string;
  props: Record<string, string | number | boolean>;
}

export type AnalyticsTransport = (event: AnalyticsEvent) => void;

const MAX_BUFFER = 200;
const buffer: AnalyticsEvent[] = [];
let transport: AnalyticsTransport | null = null;
let currentPlayerId = "guest_local";

export function setAnalyticsPlayer(playerId: string): void {
  if (playerId) currentPlayerId = playerId;
}

export function setAnalyticsTransport(fn: AnalyticsTransport | null): void {
  transport = fn;
}

export function trackEvent(
  name: AnalyticsEventName,
  props: Record<string, string | number | boolean> = {},
): AnalyticsEvent {
  const ev: AnalyticsEvent = { name, ts: Date.now(), playerId: currentPlayerId, props };
  buffer.push(ev);
  if (buffer.length > MAX_BUFFER) buffer.shift();
  if (transport) {
    try {
      transport(ev);
    } catch {
      /* never break gameplay on telemetry failure */
    }
  }
  return ev;
}

export function recentAnalyticsEvents(): readonly AnalyticsEvent[] {
  return buffer;
}

export function clearAnalyticsBuffer(): void {
  buffer.length = 0;
}
