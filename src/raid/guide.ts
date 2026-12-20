/**
 * ASTRA — Vyuha War: the first-raid guide.
 *
 * A short walk through the first durg: what to destroy, how to land troops, archers, astras, the
 * commander and the stars. Each step moves on by itself once the player has done the thing it asks
 * (read straight off the battle), so the guide never blocks play; it can be skipped at any time.
 * Rendering-independent, so the web and Godot views draw the same steps.
 */
import { COMMANDER_GUARD, GRID } from "./model";
import type { RaidBattle } from "./engine";

export type GuideStepId = "palace" | "land" | "archers" | "land_archers" | "astra" | "commander" | "stars" | "results" | "done";

/** What a step's arrow points at: a tile on the field, a tray card (by hotspot id) or nothing. */
export type GuideAnchor = { kind: "tile"; x: number; y: number } | { kind: "tray"; id: string } | { kind: "none" };

export interface GuideView {
  step: GuideStepId;
  title: string;
  text: string;
  anchor: GuideAnchor;
  /** Shows a "Got it" button that moves the guide on. */
  button: string | null;
  /** 0-based position in the walk, for the "2 / 7" counter. */
  index: number;
  count: number;
}

const ORDER: GuideStepId[] = ["palace", "land", "archers", "land_archers", "astra", "commander", "stars", "results"];

/** Footmen to land before the guide moves on to archers, and archers before astras. */
export const GUIDE_LAND = 4;
/** Seconds a timed step (astra, commander, stars) waits before moving on by itself. */
export const GUIDE_ASTRA_WAIT = 20;
export const GUIDE_COMMANDER_WAIT = 7;
export const GUIDE_STARS_WAIT = 8;

export class RaidGuide {
  step: GuideStepId;
  /** Seconds spent on the current step. */
  t = 0;

  /** The guide was shown on this raid (so finishing it is worth saving). */
  readonly started: boolean;

  constructor(active: boolean) {
    this.step = active ? "palace" : "done";
    this.started = active;
  }

  get active(): boolean {
    return this.step !== "done";
  }

  /** The walk is over (finished, skipped, or the raid has ended): time to remember it. */
  get finished(): boolean {
    return this.step === "done" || this.step === "results";
  }

  skip(): void {
    this.step = "done";
  }

  /** The "Got it" button. */
  next(): void {
    if (this.step === "palace") this.go("land");
    else if (this.step === "commander") this.go("stars");
    else if (this.step === "stars") this.go("results");
    else if (this.step === "results") this.go("done");
  }

  private go(s: GuideStepId): void {
    this.step = s;
    this.t = 0;
  }

  private landed(b: RaidBattle, id: "padati" | "dhanurdhara"): number {
    return b.plan.army[id] - b.army[id];
  }

  /** Moves on whenever the battle shows the current step is done. */
  update(b: RaidBattle, dt: number): void {
    if (!this.active) return;
    this.t += dt;
    if (b.stage === "over") {
      if (this.step !== "results") this.go("results");
      return;
    }
    switch (this.step) {
      case "palace":
        if (b.troops.length > 0 || b.stage === "battle") this.go("land");
        break;
      case "land":
        if (this.landed(b, "padati") >= GUIDE_LAND || b.army.padati === 0) this.go("archers");
        break;
      case "archers":
        if (b.selected.kind === "troop" && b.selected.id === "dhanurdhara") this.go("land_archers");
        else if (this.landed(b, "dhanurdhara") > 0) this.go("land_archers");
        break;
      case "land_archers":
        if (this.landed(b, "dhanurdhara") >= GUIDE_LAND || b.army.dhanurdhara === 0) this.go("astra");
        break;
      case "astra": {
        const cast = Object.keys(b.plan.spells).some((k) => b.spells[k as keyof typeof b.spells] < b.plan.spells[k as keyof typeof b.plan.spells]);
        if (cast || this.t > GUIDE_ASTRA_WAIT) this.go("commander");
        break;
      }
      case "commander":
        if (b.commander.dead || this.t > GUIDE_COMMANDER_WAIT) this.go("stars");
        break;
      case "stars":
        if (this.t > GUIDE_STARS_WAIT) this.go("results");
        break;
      case "results":
        // Waits for the raid to end; shown on the results screen.
        break;
    }
  }

  /** What to show now, or null when the guide is quiet (done, or waiting for the results screen). */
  view(b: RaidBattle): GuideView | null {
    if (!this.active) return null;
    if (this.step === "results" && b.stage !== "over") return null;
    const index = ORDER.indexOf(this.step);
    const count = ORDER.length;
    const core = b.buildings.find((x) => x.def.role === "core");
    const cmd = b.commander;
    const base = { step: this.step, index, count, button: null as string | null };
    switch (this.step) {
      case "palace":
        return {
          ...base, title: `Raid ${b.plan.name}`,
          text: "Bring down the Rajmahal, the palace at the heart of the fort, and wreck as much of the rest as you can.",
          anchor: core ? { kind: "tile", x: core.x + core.size / 2, y: core.y + core.size / 2 } : { kind: "none" },
          button: "Got it",
        };
      case "land": {
        const spot = landingSpot(b);
        return {
          ...base, title: "Land your Padati",
          text: `Tap the grass outside the dashed line to land footmen. Hold to land many. Land ${GUIDE_LAND}.`,
          anchor: spot ? { kind: "tile", x: spot.x, y: spot.y } : { kind: "tray", id: "raid-troop-padati" },
        };
      }
      case "archers":
        return {
          ...base, title: "Bring archers",
          text: "Dhanurdhara shoot over walls from range. Pick them in the tray.",
          anchor: { kind: "tray", id: "raid-troop-dhanurdhara" },
        };
      case "land_archers": {
        const spot = landingSpot(b);
        return {
          ...base, title: "Land the archers",
          text: "Land them behind the footmen, who take the arrows while the archers shoot.",
          anchor: spot ? { kind: "tile", x: spot.x, y: spot.y } : { kind: "none" },
        };
      }
      case "astra": {
        const id = (["agneya", "indra", "vayavya", "varuna"] as const).find((s) => b.spells[s] > 0);
        return {
          ...base, title: "Loose an astra",
          text: "Pick Agneyastra and tap a cluster of buildings to rain fire on them.",
          anchor: id ? { kind: "tray", id: `raid-spell-${id}` } : { kind: "none" },
        };
      }
      case "commander":
        return {
          ...base, title: `${cmd.def.name} guards the palace`,
          text: "The durg's commander fights anyone who comes near. Bring him down for a bounty of gold and grain.",
          anchor: cmd.dead ? { kind: "none" } : { kind: "tile", x: cmd.x, y: cmd.y },
          button: "Got it",
        };
      case "stars":
        return {
          ...base, title: "Three stars",
          text: "One star for half the fort, one for the Rajmahal and one for every last building. Land the rest of your army!",
          anchor: { kind: "none" },
          button: "Got it",
        };
      case "results":
        return {
          ...base, title: "Loot is banked",
          text: "Gold and grain from every raid are kept. Spend them in the Armoury to raise your troops' levels.",
          anchor: { kind: "none" },
          button: "Done",
        };
      default:
        return null;
    }
  }
}

/**
 * A good open tile to land troops: the one nearest the palace on the side facing the camera, but
 * outside the commander's guard ring so a first landing is not cut down at once.
 */
export function landingSpot(b: RaidBattle): { x: number; y: number } | null {
  const core = b.buildings.find((x) => x.def.role === "core");
  const cx = core ? core.x + core.size / 2 : GRID / 2;
  const cy = core ? core.y + core.size / 2 : GRID / 2;
  let best: { x: number; y: number } | null = null;
  let bestD = Infinity;
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const x = i + 0.5;
      const y = j + 0.5;
      // The near (lower) side of the diamond, clear of the tray, and a step in from the rim.
      if (x + y < GRID + 4 || i < 1 || j < 1 || i > GRID - 2 || j > GRID - 2) continue;
      if (!b.canDeploy(x, y)) continue;
      if (Math.hypot(x - b.commander.homeX, y - b.commander.homeY) < COMMANDER_GUARD + 1.5) continue;
      const d = Math.hypot(x - cx, y - cy) + Math.abs(x - y) * 0.35;
      if (d < bestD) {
        bestD = d;
        best = { x, y };
      }
    }
  }
  return best;
}
