import { describe, expect, it } from "vitest";
import { resolveClash } from "../src/astras/clash";

describe("resolveClash", () => {
  it("destroys both when two Brahmastras meet", () => {
    const r = resolveClash("brahma", "brahma");
    expect(r.killA && r.killB).toBe(true);
    expect(r.purify).toBe(true);
  });

  it("lets Brahmastra survive against anything else, in either order", () => {
    expect(resolveClash("brahma", "agni")).toMatchObject({ killA: false, killB: true });
    expect(resolveClash("agni", "brahma")).toMatchObject({ killA: true, killB: false });
  });

  it("cancels fire against water and rain", () => {
    for (const water of ["varuna", "parjanya"] as const) {
      expect(resolveClash("agni", water)).toMatchObject({ killA: true, killB: true, kind: "steam" });
      expect(resolveClash(water, "agni")).toMatchObject({ killA: true, killB: true, kind: "steam" });
    }
  });

  it("lets Garuda destroy Naga but survive", () => {
    expect(resolveClash("garuda", "naga")).toMatchObject({ killA: false, killB: true });
    expect(resolveClash("naga", "garuda")).toMatchObject({ killA: true, killB: false });
  });

  it("lets Vayu scatter other shafts but not another Vayu", () => {
    expect(resolveClash("vayu", "basic")).toMatchObject({ killA: false, killB: true });
    expect(resolveClash("basic", "vayu")).toMatchObject({ killA: true, killB: false });
    expect(resolveClash("vayu", "vayu")).toMatchObject({ killA: true, killB: true });
  });

  it("breaks both shafts by default", () => {
    expect(resolveClash("basic", "basic")).toMatchObject({ killA: true, killB: true, kind: "sparks" });
  });
});
