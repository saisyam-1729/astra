import { describe, expect, it } from "vitest";
import { RAID_SECONDS, RaidBattle, distToBuilding } from "../src/raid/engine";
import { GRID, bonusObjective } from "../src/raid/model";
import { FEATS, newlyEarned, type MatchStats } from "../src/progression/feats";
import type { Profile } from "../src/progression/profile";
import { banterFor } from "../src/game/storyBanter";

function deploySpot(b: RaidBattle, near?: { x: number; y: number; size: number }): { x: number; y: number } {
  if (near) {
    for (let r = 2.2; r <= 6.5; r += 0.4) {
      for (let k = 0; k < 20; k++) {
        const a = (k / 20) * Math.PI * 2;
        const x = near.x + near.size / 2 + Math.cos(a) * r;
        const y = near.y + near.size / 2 + Math.sin(a) * r;
        if (x > 0.4 && y > 0.4 && x < GRID - 0.4 && y < GRID - 0.4 && b.canDeploy(x, y)) return { x, y };
      }
    }
  }
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      if (b.canDeploy(x + 0.5, y + 0.5)) return { x: x + 0.5, y: y + 0.5 };
    }
  }
  return { x: 0.5, y: 0.5 };
}

function run(b: RaidBattle, seconds: number): void {
  for (let t = 0; t < seconds && b.stage !== "over"; t += 0.05) b.step(0.05);
}

function blankProfile(): Profile {
  return {
    version: 1,
    tapasyaXP: 0,
    totalMatches: 0,
    battlesWon: 0,
    ladderCleared: 0,
    unlockedAstras: [],
    unlockedWarriors: ["arjuna"],
    selectedWarrior: "arjuna",
    feats: [],
    tutorialDone: false,
  } as unknown as Profile;
}

function raidStats(over: Partial<MatchStats> = {}): MatchStats {
  return {
    mode: "practice",
    won: false,
    ladder: 0,
    difficulty: "normal",
    damageTaken: 0,
    astraShots: 0,
    heads: 0,
    damage: 0,
    seconds: 0,
    ...over,
  };
}

describe("Rally Flag and Focus-Fire", () => {
  it("lets a battle tap on a standing building set focus-fire", () => {
    const b = new RaidBattle(0);
    const spot = deploySpot(b);
    expect(b.deploy("padati", spot.x, spot.y)).toBe(true);
    const hall = b.buildings.find((x) => x.kind === "rajmahal")!;
    expect(b.act(hall.x + 0.5, hall.y + 0.5)).toBe(true);
    expect(b.focusTargetId).toBe(hall.id);
  });

  it("sends troops within 7 tiles at the focused building", () => {
    const b = new RaidBattle(0);
    const hall = b.buildings.find((x) => x.kind === "rajmahal")!;
    const spot = deploySpot(b, hall);
    expect(b.deploy("padati", spot.x, spot.y)).toBe(true);
    const troop = b.troops[0];
    expect(distToBuilding(troop.x, troop.y, hall)).toBeLessThanOrEqual(7);
    run(b, 0.5);
    const nearer = b.buildings
      .filter((x) => !x.destroyed && x.id !== hall.id)
      .sort((a, c) => distToBuilding(troop.x, troop.y, a) - distToBuilding(troop.x, troop.y, c))[0];
    b.setFocusTarget(hall.id);
    run(b, 0.1);
    expect(b.troops[0]?.target?.id).toBe(hall.id);
    expect(nearer).toBeTruthy();
  });

  it("steers newly deployed troops toward a rally flag for 8 seconds", () => {
    const b = new RaidBattle(0);
    const first = deploySpot(b);
    expect(b.deploy("padati", first.x, first.y)).toBe(true);
    const far = [...b.buildings].sort((a, c) => Math.hypot(c.x - first.x, c.y - first.y) - Math.hypot(a.x - first.x, a.y - first.y))[0];
    b.placeRally(far.x + far.size / 2, far.y + far.size / 2);
    const second = deploySpot(b);
    expect(b.deploy("dhanurdhara", second.x, second.y)).toBe(true);
    const rallied = b.troops.find((t) => t.def.id === "dhanurdhara")!;
    expect(rallied.rally).toBe(true);
    run(b, 0.5);
    expect(rallied.target).toBeTruthy();
    const dRally = Math.hypot(rallied.target!.x + rallied.target!.size / 2 - b.rallyPoint!.x, rallied.target!.y + rallied.target!.size / 2 - b.rallyPoint!.y);
    const nearest = [...b.buildings].sort((a, c) => distToBuilding(rallied.x, rallied.y, a) - distToBuilding(rallied.x, rallied.y, c))[0];
    const dNear = Math.hypot(nearest.x + nearest.size / 2 - b.rallyPoint!.x, nearest.y + nearest.size / 2 - b.rallyPoint!.y);
    expect(dRally).toBeLessThanOrEqual(dNear + 0.01);
    run(b, 8.1);
    expect(b.rallyPoint).toBeNull();
  });
});

describe("Raid stats tracking", () => {
  it("counts deploys, losses, astras and peetha capture", () => {
    const b = new RaidBattle(5);
    const spot = deploySpot(b);
    expect(b.stats.deployed.padati).toBe(0);
    expect(b.deploy("padati", spot.x, spot.y)).toBe(true);
    expect(b.stats.deployed.padati).toBe(1);
    expect(b.cast("agneya", 12, 12)).toBe(true);
    expect(b.stats.spellsCast).toBe(1);
    b.troops[0].hp = 0;
    b.step(0.05);
    expect(b.stats.lost.padati).toBe(1);
    const peetha = b.buildings.find((x) => x.kind === "trigger_peetha");
    expect(peetha).toBeTruthy();
    b.damageBuilding(peetha!, peetha!.hp);
    expect(b.stats.peethaCaptured).toBe(true);
  });
});

describe("Raid bonus objectives", () => {
  it("assigns one bonus objective to every durg", () => {
    const kinds = new Set<string>();
    for (let c = 0; c < 10; c++) {
      const obj = bonusObjective(c);
      expect(obj.gold).toBe(250);
      expect(obj.grain).toBe(250);
      expect(["peetha", "time", "survive"]).toContain(obj.kind);
      kinds.add(obj.kind);
      if (obj.kind === "peetha") expect(c).toBeGreaterThanOrEqual(5);
    }
    expect(kinds.size).toBe(3);
  });

  it("pays +250 gold and grain when a starred raid meets its bonus", () => {
    const timeRaid = new RaidBattle(0);
    const spot = deploySpot(timeRaid);
    timeRaid.deploy("padati", spot.x, spot.y);
    timeRaid.stars = 1;
    timeRaid.timeLeft = RAID_SECONDS - 40;
    const gold = timeRaid.gold;
    const grain = timeRaid.grain;
    timeRaid.surrender();
    expect(timeRaid.bonusComplete()).toBe(true);
    expect(timeRaid.bonusDone).toBe(true);
    expect(timeRaid.gold).toBe(gold + 250);
    expect(timeRaid.grain).toBe(grain + 250);

    const survive = new RaidBattle(1);
    const s1 = deploySpot(survive);
    survive.deploy("padati", s1.x, s1.y);
    const s2 = deploySpot(survive);
    survive.deploy("padati", s2.x, s2.y);
    survive.stars = 1;
    expect(survive.bonusComplete()).toBe(true);
    survive.surrender();
    expect(survive.bonusDone).toBe(true);

    const peetha = new RaidBattle(5);
    peetha.stats.peethaCaptured = true;
    peetha.stars = 1;
    peetha.surrender();
    expect(peetha.bonusDone).toBe(true);

    const missed = new RaidBattle(0);
    missed.stars = 1;
    missed.timeLeft = RAID_SECONDS - 150;
    missed.surrender();
    expect(missed.bonusDone).toBe(false);
  });
});

describe("Raid feats and story banter", () => {
  it("adds four raid feats judged from raid match stats", () => {
    const ids = FEATS.map((f) => f.id);
    expect(ids).toEqual(expect.arrayContaining(["raid-breach", "raid-peetha", "raid-swift", "raid-host"]));
    const p = blankProfile();
    expect(newlyEarned(p, raidStats({ raidStars: 1 })).map((f) => f.id)).toContain("raid-breach");
    expect(newlyEarned(p, raidStats({ raidPeetha: true })).map((f) => f.id)).toContain("raid-peetha");
    expect(newlyEarned(p, raidStats({ raidStars: 2, raidSeconds: 90 })).map((f) => f.id)).toContain("raid-swift");
    expect(newlyEarned(p, raidStats({ raidStars: 1, raidAliveFrac: 0.7 })).map((f) => f.id)).toContain("raid-host");
  });

  it("ports the two-line pre-duel exchanges", () => {
    const lines = banterFor("Susharma");
    expect(lines).toHaveLength(2);
    expect(lines[0].speaker).toBe("Susharma");
    expect(lines[1].speaker).toBe("Arjuna");
    expect(banterFor("Unknown")).toEqual([]);
  });
});
