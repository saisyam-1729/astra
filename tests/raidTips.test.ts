import { describe, expect, it } from "vitest";
import { RaidBattle, freshProgress, parseProgress } from "../src/raid/engine";
import { FORTRESS_COUNT, TERRAIN_MOAT, TERRAIN_SLOPE } from "../src/raid/model";
import { TIP_ORDER, TIPS, pendingTip, tipAnchors } from "../src/raid/tips";

/** The first durg (in order) that has each feature. */
function firstWith(id: string): number {
  for (let c = 0; c < FORTRESS_COUNT; c++) if (tipAnchors(new RaidBattle(c))[id as "slope"]) return c;
  return -1;
}

describe("First-meeting tips", () => {
  it("has a title and text for every tip", () => {
    for (const id of TIP_ORDER) {
      expect(TIPS[id].title.length).toBeGreaterThan(0);
      expect(TIPS[id].text.length).toBeGreaterThan(20);
    }
  });

  it("points at a tile of the feature it explains", () => {
    for (let c = 0; c < FORTRESS_COUNT; c++) {
      const b = new RaidBattle(c);
      const at = tipAnchors(b);
      if (at.slope) expect(b.terrainAt(at.slope.x, at.slope.y)).toBe(TERRAIN_SLOPE);
      if (at.moat) expect(b.terrainAt(at.moat.x, at.moat.y)).toBe(TERRAIN_MOAT);
      if (at.kantaka) {
        const k = at.kantaka;
        expect(b.buildings.some((x) => x.kind === "kantaka" && x.x + 0.5 === k.x && x.y + 0.5 === k.y)).toBe(true);
      }
      // Whatever the durg has, it has an anchor for.
      expect(!!at.slope).toBe(b.terrain.includes(TERRAIN_SLOPE));
      expect(!!at.moat).toBe(b.terrain.includes(TERRAIN_MOAT));
      expect(!!at.kantaka).toBe(b.buildings.some((x) => x.kind === "kantaka"));
    }
  });

  it("shows nothing on the first durg, where the guide teaches", () => {
    expect(pendingTip(new RaidBattle(0), [])).toBeNull();
  });

  it("brings each tip at the first durg that has it, one at a time, and never again once seen", () => {
    for (const id of TIP_ORDER) {
      const c = firstWith(id);
      expect(c).toBeGreaterThan(0);
      // Everything met on earlier durgs has been seen by then.
      const seen = TIP_ORDER.filter((o) => o !== id && firstWith(o) < c);
      const b = new RaidBattle(c);
      const first = pendingTip(b, seen);
      expect(first).not.toBeNull();
      // Work through this durg's tips in order: the one we are checking comes up, then is gone.
      const shown: string[] = [...seen];
      let t = first;
      while (t) {
        shown.push(t);
        t = pendingTip(b, shown);
      }
      expect(shown).toContain(id);
      expect(pendingTip(b, shown)).toBeNull();
    }
  });

  it("saves seen tips, and older saves start with none", () => {
    expect(freshProgress().tips).toEqual([]);
    expect(parseProgress(JSON.stringify({ stars: [1] })).tips).toEqual([]);
    const p = parseProgress(JSON.stringify({ stars: [1], tips: ["moat", "slope", "moat", 7, "", null] }));
    expect(p.tips).toEqual(["moat", "slope"]);
  });
});
