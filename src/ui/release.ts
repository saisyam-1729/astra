/** Stage 5 release helpers: cloud badge copy, error sanitizing, version and legal text. */
import type { CloudSyncStatus } from "../progression/supabaseCloud";
import { APP_VERSION, LEGAL_DISCLOSURE } from "../version";

export const ERROR_MESSAGE_MAX = 160;

export function cloudBadgeLabel(status: CloudSyncStatus): string {
  if (status === "synced") return "Synced";
  if (status === "offline") return "Offline";
  if (status === "error") return "Sync Error";
  return "Local Only";
}

export function versionLabel(): string {
  return `ASTRA v${APP_VERSION}`;
}

export function loadingVersionLabel(): string {
  return `v${APP_VERSION}`;
}

export function legalNoticeLines(): { title: string; privacy: string; terms: string } {
  return {
    title: LEGAL_DISCLOSURE.privacyTitle,
    privacy: LEGAL_DISCLOSURE.privacyBody,
    terms: LEGAL_DISCLOSURE.termsBody,
  };
}

/** Truncate and strip emails / raw URLs so captured errors stay non-PII. */
export function sanitizeErrorMessage(input: unknown, max = ERROR_MESSAGE_MAX): string {
  let text = "";
  if (typeof input === "string") text = input;
  else if (input instanceof Error) text = input.message || input.name;
  else if (input && typeof input === "object" && "message" in input && typeof (input as { message: unknown }).message === "string") {
    text = (input as { message: string }).message;
  } else if (input != null) text = String(input);
  text = text.replace(/\s+/g, " ").trim();
  text = text.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted]");
  text = text.replace(/https?:\/\/\S+/gi, "[url]");
  if (!text) text = "Unknown error";
  return text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text;
}

export function webglAvailable(): boolean {
  try {
    if (typeof document === "undefined") return false;
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl") || canvas.getContext("experimental-webgl"));
  } catch {
    return false;
  }
}
