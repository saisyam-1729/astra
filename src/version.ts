/**
 * ASTRA v1 — Release Version & Player Privacy / Analytics Disclosure.
 */

export const APP_VERSION = "1.0.0-rc1";
export const BUILD_CHANNEL = "v1-rc";

export const LEGAL_DISCLOSURE = {
  privacyTitle: "Privacy & Local-First Saves",
  privacyBody:
    "ASTRA stores your campaign, raids, and Treasury locally on this device using a pseudonymous guest ID. "
    + "No personal information, ads, or third-party trackers are collected. Optional cloud sync and anonymous "
    + "gameplay telemetry only activate when a backend endpoint is configured.",
  termsBody:
    "ASTRA is a single-player mythological strategy game. Save Codes may be exported for personal backup across devices.",
} as const;
