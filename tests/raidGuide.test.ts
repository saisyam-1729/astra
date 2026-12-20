import { describe, expect, it } from "vitest";
import { COMMANDER_GUARD } from "../src/raid/model";
import { RaidBattle, freshProgress, parseProgress } from "../src/raid/engine";
import { GUIDE_ASTRA_WAIT, GUIDE_LAND, RaidGuide, landingSpot } from "../src/raid/guide";

function land(b: RaidBattle, id: "padati" | "dhanurdhara", n: number): void {
  const s = landingSpot(b)!;
  b.selected = { kind: "troop", id };
  for (let i = 0; i < n; i++) expect(b.deploy(id, s.x, s.y)).toBe(true);
}

describe("first-raid guide", () => {
  it("is off unless started, and new players have not been guided", () => {
    expect(new RaidGuide(false).active).toBe(false);
    expect(new RaidGuide(false).view(new RaidBattle(0))).toBeNull();
    expect(freshProgress().guided).toBe(false);
  });

  it("walks the first raid step by step as the player does each thing", () => {
    const b = new RaidBattle(0);
    const g = new RaidGuide(true);
    expect(g.view(b)?.step).toBe("palace");
    expect(g.view(b)?.anchor.kind).toBe("tile");
    g.next();
    expect(g.step).toBe("land");
    land(b, "padati", GUIDE_LAND - 1);
    g.update(b, 0.1);
    expect(g.step).toBe("land");
    land(b, "padati", 1);
    g.update(b, 0.1);
    expect(g.step).toBe("archers");
    expect(g.view(b)?.anchor).toEqual({ kind: "tray", id: "raid-troop-dhanurdhara" });
    b.selected = { kind: "troop", id: "dhanurdhara" };
    g.update(b, 0.1);
    expect(g.step).toBe("land_archers");
    land(b, "dhanurdhara", GUIDE_LAND);
    g.update(b, 0.1);
    expect(g.step).toBe("astra");
    expect(g.view(b)?.anchor).toEqual({ kind: "tray", id: "raid-spell-agneya" });
    b.cast("agneya", 12, 12);
    g.update(b, 0.1);
    expect(g.step).toBe("commander");
    g.next();
    expect(g.step).toBe("stars");
    g.next();
    // Quiet until the results screen.
    expect(g.view(b)).toBeNull();
    b.surrender();
    g.update(b, 0.1);
    expect(g.view(b)?.step).toBe("results");
    expect(g.finished).toBe(true);
    g.next();
    expect(g.active).toBe(false);
  });

  it("moves on by itself if the player lands troops before tapping Got it, or ignores the astras", () => {
    const b = new RaidBattle(0);
    const g = new RaidGuide(true);
    land(b, "padati", 1);
    g.update(b, 0.1);
    expect(g.step).toBe("land");
    land(b, "padati", GUIDE_LAND);
    land(b, "dhanurdhara", 1);
    g.update(b, 0.1);
    g.update(b, 0.1);
    g.update(b, 0.1);
    expect(g.step).toBe("land_archers");
    land(b, "dhanurdhara", GUIDE_LAND);
    g.update(b, 0.1);
    expect(g.step).toBe("astra");
    g.update(b, GUIDE_ASTRA_WAIT + 1);
    expect(g.step).toBe("commander");
  });

  it("jumps to the results step if the raid ends early, and skipping ends it", () => {
    const b = new RaidBattle(0);
    const g = new RaidGuide(true);
    b.surrender();
    g.update(b, 0.1);
    expect(g.step).toBe("results");
    const h = new RaidGuide(true);
    h.skip();
    expect(h.finished).toBe(true);
    expect(h.view(new RaidBattle(0))).toBeNull();
  });

  it("points new players at open ground near the palace", () => {
    const b = new RaidBattle(0);
    const s = landingSpot(b)!;
    expect(b.canDeploy(s.x, s.y)).toBe(true);
    expect(Math.hypot(s.x - b.commander.homeX, s.y - b.commander.homeY)).toBeGreaterThan(COMMANDER_GUARD);
  });

  it("saves the guide as seen, and counts old saves with stars as guided", () => {
    expect(parseProgress(JSON.stringify({ ...freshProgress(), guided: true })).guided).toBe(true);
    expect(parseProgress(JSON.stringify({ stars: [2, 0, 0] })).guided).toBe(true);
    expect(parseProgress(JSON.stringify({ stars: [0] })).guided).toBe(false);
    expect(parseProgress("not json").guided).toBe(false);
  });
});
