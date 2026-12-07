import { describe, expect, it } from "vitest";
import { countersFor, isHardCounter, isSupremeAstra, resolveClash } from "../src/astras/clash";

describe("resolveClash", () => {
  it("destroys both when two identical Supreme Astras meet", () => {
    const brahma = resolveClash("brahma", "brahma");
    expect(brahma.killA && brahma.killB).toBe(true);
    expect(brahma.purify).toBe(true);

    const pashupata = resolveClash("pashupata", "pashupata");
    expect(pashupata.killA && pashupata.killB).toBe(true);
    expect(pashupata.purify).toBe(true);

    const narayana = resolveClash("narayana", "narayana");
    expect(narayana.killA && narayana.killB).toBe(true);

    const vajra = resolveClash("vajra", "vajra");
    expect(vajra.killA && vajra.killB).toBe(true);
  });

  it("refuses any non-mirror negation against Supreme Astras (Vajra, Brahma, Narayana, Pashupata, Vasavi, Vaishnava, Brahmashirsha)", () => {
    for (const sup of ["vajra", "brahma", "narayana", "pashupata", "vasavi", "vaishnava", "brahmashira"] as const) {
      expect(isSupremeAstra(sup)).toBe(true);
      expect(countersFor(sup)).toEqual([sup]);
      expect(isHardCounter(sup, "varuna")).toBe(false);
      expect(isHardCounter(sup, sup)).toBe(true);
      expect(resolveClash(sup, "agni")).toMatchObject({ killA: false, killB: true, keepA: 1 });
      expect(resolveClash("vayu", sup)).toMatchObject({ killA: true, killB: false, keepB: 1 });
    }
  });

  it("cancels Agneyastra against Varuna, Vayu, Parjanya, and Somastra, and lets Garuda tear down Naga-Pasha", () => {
    for (const water of ["varuna", "parjanya", "somastra"] as const) {
      expect(resolveClash("agni", water)).toMatchObject({ killA: true, killB: true, kind: "steam" });
      expect(resolveClash(water, "agni")).toMatchObject({ killA: true, killB: true, kind: "steam" });
    }
    expect(resolveClash("agni", "vayu")).toMatchObject({ killA: true, killB: false, kind: "gust" });
    expect(resolveClash("vayu", "agni")).toMatchObject({ killA: false, killB: true, kind: "gust" });
    expect(resolveClash("garuda", "nagapasha")).toMatchObject({ killA: false, killB: true, kind: "feather" });
  });

  it("lets Garuda destroy Naga and survive weakened", () => {
    const r = resolveClash("garuda", "naga");
    expect(r).toMatchObject({ killA: false, killB: true, kind: "feather" });
    expect(r.keepA).toBeGreaterThan(0.35);
    expect(r.keepA).toBeLessThan(1);
    expect(resolveClash("naga", "garuda")).toMatchObject({ killA: true, killB: false, kind: "feather" });
  });

  it("lets Vayu cancel Parvatastra and disperse volleys, while canceling another Vayu", () => {
    expect(resolveClash("vayu", "parvata")).toMatchObject({ killA: true, killB: true });
    expect(resolveClash("indra", "vayu")).toMatchObject({ killA: true, killB: false, kind: "gust" });
    expect(resolveClash("vayu", "vayu")).toMatchObject({ killA: true, killB: true });
  });

  it("breaks both plain arrows on a basic mirror clash", () => {
    expect(resolveClash("basic", "basic")).toMatchObject({ killA: true, killB: true, kind: "sparks" });
  });
});

describe("non-counter attenuated breakthrough", () => {
  it("does NOT negate Agneyastra when met with a non-counter; Agni breaks through weakened", () => {
    const r = resolveClash("agni", "basic", 230, 140);
    expect(r).toMatchObject({ killA: false, killB: true, text: "WEAKENED" });
    expect(r.keepA).toBeGreaterThanOrEqual(0.35);
    expect(r.keepA).toBeLessThan(1);
  });

  it("lets the stronger non-counter shaft continue with reduced capability regardless of order", () => {
    const r = resolveClash("basic", "parvata", 140, 544);
    expect(r).toMatchObject({ killA: true, killB: false, text: "WEAKENED" });
    expect(r.keepB).toBeGreaterThan(0.35);
    expect(r.keepB).toBeLessThan(1);
  });
});
