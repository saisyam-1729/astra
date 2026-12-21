import { describe, expect, it } from "vitest";
import { RaidBattle } from "../src/raid/engine";
import { GRID, TERRAIN_FLAT, TERRAIN_MOAT } from "../src/raid/model";

describe("Tactical Raid Astras & Raid Tapas (Track 3)", () => {
  it("Parvatastra fills Parikha moat tiles into flat walkable stone causeways", () => {
    const b = new RaidBattle(7); // Jala Durg with moat
    const idx = b.terrain.indexOf(TERRAIN_MOAT);
    expect(idx).toBeGreaterThanOrEqual(0);
    const mx = (idx % GRID) + 0.5;
    const my = Math.floor(idx / GRID) + 0.5;
    b.spells.parvata = 1;
    expect(b.cast("parvata", mx, my)).toBe(true);
    expect(b.terrain[idx]).toBe(TERRAIN_FLAT);
    expect(b.consumeEvents().some((e) => e.type === "terrain_bridge")).toBe(true);
  });

  it("Varunastra extinguishes Agni Kund fire mortars and silences them", () => {
    const b = new RaidBattle(4);
    const kund = b.buildings.find((x) => x.kind === "agni_kund")!;
    expect(kund).toBeDefined();
    b.spells.varuna = 1;
    b.cast("varuna", kund.x + kund.size / 2, kund.y + kund.size / 2);
    expect((kund.quenchT ?? 0)).toBeGreaterThan(5);
    expect(b.consumeEvents().some((e) => e.type === "quench")).toBe(true);
  });

  it("Sammohanastra puts defending towers and Commander to sleep inside its mist", () => {
    const b = new RaidBattle(5);
    b.spells.sammohana = 1;
    b.cast("sammohana", b.commander.x, b.commander.y);
    b.step(0.1);
    expect((b.commander.sleepT ?? 0)).toBeGreaterThan(0);
  });

  it("destroying structures builds Raid Tapas and grants a bonus Astra charge at 100 Tapas", () => {
    const b = new RaidBattle(3);
    const totalBefore = Object.values(b.spells).reduce((s, n) => s + n, 0);
    b.addRaidTapas(100, 12, 12);
    const totalAfter = Object.values(b.spells).reduce((s, n) => s + n, 0);
    expect(totalAfter).toBe(totalBefore + 1);
    expect(b.consumeEvents().some((e) => e.type === "tapas_boon")).toBe(true);
  });
});
