import { describe, expect, it } from "vitest";
import { cloudBadgeLabel, legalNoticeLines, loadingVersionLabel, sanitizeErrorMessage, versionLabel } from "../src/ui/release";
import { APP_VERSION, LEGAL_DISCLOSURE } from "../src/version";

describe("Stage 5 cloud badge formatting", () => {
  it("maps every CloudSyncStatus to the player-facing badge", () => {
    expect(cloudBadgeLabel("local")).toBe("Local Only");
    expect(cloudBadgeLabel("synced")).toBe("Synced");
    expect(cloudBadgeLabel("offline")).toBe("Offline");
    expect(cloudBadgeLabel("error")).toBe("Sync Error");
  });
});

describe("Stage 5 error capture helper", () => {
  it("truncates long messages and strips emails and URLs", () => {
    const dirty = `Save failed for hero@example.com at https://example.supabase.co/rest/v1/player_saves ${"x".repeat(200)}`;
    const clean = sanitizeErrorMessage(dirty, 80);
    expect(clean.length).toBeLessThanOrEqual(80);
    expect(clean).not.toContain("hero@example.com");
    expect(clean).not.toContain("https://");
    expect(clean.endsWith("…")).toBe(true);
  });

  it("reads Error objects and falls back for empty input", () => {
    expect(sanitizeErrorMessage(new Error("WebGL context lost"))).toBe("WebGL context lost");
    expect(sanitizeErrorMessage("")).toBe("Unknown error");
  });
});

describe("Stage 5 version and legal rendering helpers", () => {
  it("formats the release version label from APP_VERSION", () => {
    expect(versionLabel()).toBe(`ASTRA v${APP_VERSION}`);
    expect(loadingVersionLabel()).toBe(`v${APP_VERSION}`);
    expect(APP_VERSION).toBe("1.0.0-rc1");
  });

  it("exposes the privacy and terms disclosure copy", () => {
    const legal = legalNoticeLines();
    expect(legal.title).toBe(LEGAL_DISCLOSURE.privacyTitle);
    expect(legal.privacy).toContain("guest ID");
    expect(legal.terms).toContain("Save Codes");
  });
});
