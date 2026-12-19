/**
 * ASTRA — Vyuha War: Fortress Raid. Scene, effects and HUD.
 *
 * RaidView turns engine events into juice (dust, debris, sparks, flying coins, lightning, screen
 * shake, star pops) and draws the depth-sorted isometric scene, the troop tray and the overlays.
 */
import type { Hotspot } from "../engine/types";
import {
  HUD_TOP,
  drawBuilding,
  drawGround,
  drawProp,
  drawSpellEmblem,
  drawTroop,
  drawTroopAt,
  drawWall,
  iso,
  makeIsoCam,
  rimProps,
  screenToTile,
  trayH,
  type IsoCam,
} from "./art";
import type { RaidBattle, RaidEvent } from "./engine";
import { FORTRESS_COUNT, GRID, SPELLS, SPELL_ORDER, TROOPS, TROOP_ORDER, type SpellId, type TroopId } from "./model";

export type RaidSfx = "deploy" | "hit" | "release" | "boom" | "crumble" | "thunder" | "star" | "spell" | "deny";

interface Particle {
  kind: "dust" | "debris" | "spark" | "smoke" | "coin" | "ring" | "fire" | "drop" | "soul";
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  rot: number;
  vr: number;
  ground: number;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  max: number;
  size: number;
}

const DISPLAY = "Cinzel, Palatino Linotype, Palatino, serif";
const FONT = "Inter, Segoe UI, sans-serif";
const INK = "rgba(42, 24, 14, 0.95)";

function chunkyText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, fill: string, font = FONT, weight = 800): void {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.lineJoin = "round";
  ctx.lineWidth = Math.max(3, size * 0.22);
  ctx.strokeStyle = INK;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, filled: boolean): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  if (filled) {
    const g = ctx.createLinearGradient(0, y - r, 0, y + r);
    g.addColorStop(0, "#fff3a0");
    g.addColorStop(0.5, "#ffc928");
    g.addColorStop(1, "#e08a10");
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = "rgba(30, 20, 15, 0.55)";
  }
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.14);
  ctx.strokeStyle = INK;
  ctx.lineJoin = "round";
  ctx.stroke();
}

function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

/** A chunky glossy button. */
function button(
  ctx: CanvasRenderingContext2D, spots: Hotspot[], id: string, x: number, y: number, w: number, h: number, label: string,
  color: string, hover: { x: number; y: number }, size = 17
): void {
  spots.push({ id, x, y, w, h });
  const hot = hover.x >= x && hover.x <= x + w && hover.y >= y && hover.y <= y + h;
  ctx.beginPath();
  ctx.roundRect(x, y + 4, w, h, 12);
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x, y - (hot ? 1 : 0), w, h, 12);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.08, color);
  g.addColorStop(1, color);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(x + 5, y + 4 - (hot ? 1 : 0), w - 10, h * 0.38, 8);
  ctx.fillStyle = "rgba(255,255,255,0.28)";
  ctx.fill();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  chunkyText(ctx, label, x + w / 2, y + h / 2 + 1 - (hot ? 1 : 0), size, "#fffaf0");
}

export class RaidView {
  particles: Particle[] = [];
  floaters: Floater[] = [];
  shake = 0;
  flash = 0;
  bolts: { x: number; y: number; t: number; seed: number }[] = [];
  denyT = 0;
  overT = 0;
  shownGold = 0;
  shownGrain = 0;
  /** Deploy hint fades after the first landing. */
  hintT = 0;
  private props = rimProps();
  private sfxCd: Partial<Record<RaidSfx, number>> = {};
  private apron = new Set<number>();
  private apronFor: RaidBattle | null = null;

  reset(): void {
    this.particles = [];
    this.floaters = [];
    this.shake = 0;
    this.flash = 0;
    this.bolts = [];
    this.denyT = 0;
    this.overT = 0;
    this.shownGold = 0;
    this.shownGrain = 0;
    this.hintT = 0;
    this.apronFor = null;
  }

  camera(w: number, h: number): IsoCam {
    return makeIsoCam(w, h);
  }

  tileAt(w: number, h: number, sx: number, sy: number): { x: number; y: number } {
    return screenToTile(makeIsoCam(w, h), sx, sy);
  }

  private sound(name: RaidSfx, gap: number, play: (s: RaidSfx) => void): void {
    if ((this.sfxCd[name] ?? 0) > 0) return;
    this.sfxCd[name] = gap;
    play(name);
  }

  private add(p: Partial<Particle> & { kind: Particle["kind"]; x: number; y: number }): void {
    this.particles.push({
      vx: 0, vy: 0, life: 0.6, max: 0.6, size: 6, color: "#ffffff", rot: 0, vr: 0, ground: p.y, ...p,
    } as Particle);
    if (this.particles.length > 900) this.particles.splice(0, this.particles.length - 900);
  }

  private dust(x: number, y: number, n: number, k: number, color = "rgba(225, 205, 170, 0.85)", spread = 1): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (20 + Math.random() * 55) * k * spread;
      const life = 0.5 + Math.random() * 0.5;
      this.add({ kind: "dust", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.5 - 12 * k, life, max: life, size: (5 + Math.random() * 7) * k * spread, color });
    }
  }

  private debris(x: number, y: number, n: number, k: number, colors: string[]): void {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const s = (90 + Math.random() * 150) * k;
      const life = 0.9 + Math.random() * 0.5;
      this.add({
        kind: "debris", x, y: y - 10 * k, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life,
        size: (3 + Math.random() * 5) * k, color: colors[i % colors.length], rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14,
        ground: y + (Math.random() - 0.3) * 14 * k,
      });
    }
  }

  private sparks(x: number, y: number, n: number, k: number, color = "#ffe9a0"): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (60 + Math.random() * 90) * k;
      this.add({ kind: "spark", x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30 * k, life: 0.25, max: 0.25, size: 2.2 * k, color });
    }
  }

  private float(x: number, y: number, text: string, color: string, size: number, life = 1.1): void {
    this.floaters.push({ x, y, text, color, life, max: life, size });
  }

  /** Consumes engine events and advances every effect. */
  update(dt: number, b: RaidBattle, w: number, h: number, play: (s: RaidSfx) => void): void {
    const cam = makeIsoCam(w, h);
    const k = cam.k;
    for (const key of Object.keys(this.sfxCd) as RaidSfx[]) this.sfxCd[key] = (this.sfxCd[key] ?? 0) - dt;
    for (const ev of b.consumeEvents()) this.onEvent(ev, b, cam, play);

    // Ongoing astra zones.
    for (const z of b.zones) {
      const c = iso(cam, z.x, z.y);
      const rx = z.radius * cam.tw * 0.707;
      const ry = z.radius * cam.th * 0.707;
      if (z.spell === "agneya" && Math.random() < dt * 22) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random());
        const gx = c.sx + Math.cos(a) * rx * r;
        const gy = c.sy + Math.sin(a) * ry * r;
        this.add({ kind: "fire", x: gx - 60 * k, y: gy - 260 * k, vx: 60 * k / 0.45, vy: 260 * k / 0.45, life: 0.45, max: 0.45, size: 7 * k, color: "#ff8a2e", ground: gy });
      }
      if (z.spell === "varuna" && Math.random() < dt * 30) {
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(Math.random());
        const gy = c.sy + Math.sin(a) * ry * r;
        this.add({ kind: "drop", x: c.sx + Math.cos(a) * rx * r, y: gy - 120 * k, vx: 0, vy: 420 * k, life: 0.29, max: 0.29, size: 2 * k, color: "#9fe6ff", ground: gy });
      }
      if (z.spell === "vayavya" && Math.random() < dt * 14) {
        const a = Math.random() * Math.PI * 2;
        this.add({ kind: "spark", x: c.sx + Math.cos(a) * rx, y: c.sy + Math.sin(a) * ry, vx: -Math.sin(a) * 80 * k, vy: Math.cos(a) * 40 * k - 20 * k, life: 0.6, max: 0.6, size: 2.6 * k, color: "#e0b0ff" });
      }
    }
    // Smoke from badly damaged buildings.
    for (const bd of b.buildings) {
      if (bd.destroyed || bd.def.role === "wall" || bd.hp > bd.maxHp * 0.5) continue;
      if (Math.random() < dt * (bd.hp < bd.maxHp * 0.25 ? 6 : 3)) {
        const p = iso(cam, bd.x + bd.size / 2 + (Math.random() - 0.5), bd.y + bd.size / 2 + (Math.random() - 0.5), 1.6);
        this.add({ kind: "smoke", x: p.sx, y: p.sy, vx: (Math.random() - 0.3) * 10 * k, vy: -28 * k, life: 1.6, max: 1.6, size: 6 * k, color: "rgba(70, 60, 55, 0.5)" });
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        if (p.kind === "fire") {
          this.dust(p.x, p.ground, 3, k, "rgba(255, 160, 70, 0.7)", 0.6);
          this.sparks(p.x, p.ground, 3, k, "#ffcf6a");
        }
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === "debris") {
        p.vy += 520 * k * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
        if (p.y > p.ground && p.vy > 0) {
          p.y = p.ground;
          p.vy *= -0.35;
          p.vx *= 0.6;
          p.vr *= 0.5;
        }
      } else if (p.kind === "coin") {
        // Coins hop, then fly to the loot counter at the top left.
        const f = 1 - p.life / p.max;
        if (f < 0.35) {
          p.vy += 600 * k * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        } else {
          const tx = 70;
          const ty = 44;
          p.x += (tx - p.x) * Math.min(1, dt * 7);
          p.y += (ty - p.y) * Math.min(1, dt * 7);
        }
        p.rot += dt * 12;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === "dust" || p.kind === "smoke") {
          p.vx *= 1 - dt * 2.5;
          p.vy *= 1 - dt * 2.5;
        }
      }
    }
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      f.y -= 26 * dt;
      if (f.life <= 0) this.floaters.splice(i, 1);
    }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      this.bolts[i].t += dt;
      if (this.bolts[i].t > 0.35) this.bolts.splice(i, 1);
    }
    this.shake = Math.max(0, this.shake - dt * 30);
    this.flash = Math.max(0, this.flash - dt * 3);
    this.denyT = Math.max(0, this.denyT - dt);
    if (b.stage === "over") this.overT += dt;
    if (b.stage !== "scout") this.hintT += dt;
    this.shownGold += (b.gold - this.shownGold) * Math.min(1, dt * 6);
    this.shownGrain += (b.grain - this.shownGrain) * Math.min(1, dt * 6);
  }

  private onEvent(ev: RaidEvent, b: RaidBattle, cam: IsoCam, play: (s: RaidSfx) => void): void {
    const k = cam.k;
    const g = iso(cam, ev.x, ev.y);
    switch (ev.type) {
      case "deploy":
        this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.4, max: 0.4, size: 16 * k, color: "rgba(255, 245, 200, 0.9)" });
        this.dust(g.sx, g.sy, 5, k, "rgba(235, 225, 190, 0.8)", 0.7);
        this.sound("deploy", 0.07, play);
        break;
      case "blow":
        this.sparks(g.sx + (Math.random() - 0.5) * 10 * k, g.sy - 14 * k, ev.kind === "gaja" ? 8 : 3, k);
        if (ev.kind === "gaja") this.shake = Math.max(this.shake, 2.5);
        this.sound("hit", 0.09, play);
        break;
      case "shot":
        if (ev.kind === "shataghni") {
          const m = iso(cam, ev.x, ev.y, 1.0);
          this.dust(m.sx, m.sy - 6 * k, 6, k, "rgba(240, 240, 235, 0.75)", 0.8);
          this.sound("boom", 0.12, play);
        } else if (ev.kind === "agni_kund") {
          const m = iso(cam, ev.x, ev.y, 1.0);
          this.sparks(m.sx, m.sy - 10 * k, 10, k, "#ffb12e");
          this.sound("boom", 0.12, play);
        } else {
          this.sound("release", 0.1, play);
        }
        break;
      case "hit":
        if (ev.kind === "ball" || ev.kind === "fireball") {
          const big = ev.kind === "fireball";
          this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.35, max: 0.35, size: (big ? 34 : 20) * k, color: big ? "rgba(255, 140, 50, 0.9)" : "rgba(255, 240, 200, 0.85)" });
          this.dust(g.sx, g.sy, big ? 10 : 6, k, big ? "rgba(255, 150, 70, 0.75)" : undefined, big ? 1.2 : 0.8);
          this.sparks(g.sx, g.sy - 4 * k, big ? 10 : 5, k, "#ffd27a");
          this.shake = Math.max(this.shake, big ? 4 : 2);
        }
        break;
      case "destroy": {
        const size = ev.value ?? 1;
        const isWall = ev.kind === "wall";
        const top = iso(cam, ev.x, ev.y, isWall ? 0.5 : 1.2);
        this.dust(top.sx, g.sy, isWall ? 6 : 14 + size * 4, k, "rgba(225, 205, 170, 0.9)", isWall ? 0.8 : 1.4);
        this.debris(top.sx, g.sy, isWall ? 5 : 8 + size * 4, k, ["#d8bb8c", "#b89a6c", "#8c7452", "#e6c48a"]);
        if (!isWall) {
          this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.5, max: 0.5, size: size * 22 * k, color: "rgba(255, 240, 210, 0.9)" });
          this.shake = Math.max(this.shake, 3 + size * 2);
          this.sound("crumble", 0.15, play);
        } else {
          this.sound("hit", 0.08, play);
        }
        if (ev.kind === "kosha" || ev.kind === "rajmahal") {
          for (let i = 0; i < 14; i++) {
            const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.8;
            const s = (120 + Math.random() * 120) * k;
            this.add({ kind: "coin", x: top.sx, y: top.sy, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1.4, max: 1.4, size: 4.5 * k, color: "#ffd24a" });
          }
        }
        if (ev.kind === "rajmahal") {
          this.flash = 0.8;
          this.float(cam.w / 2, cam.h * 0.36, "Rajmahal falls!", "#ffd24a", 34, 1.8);
        }
        break;
      }
      case "death": {
        this.dust(g.sx, g.sy - 10 * k, 6, k, "rgba(255, 255, 255, 0.85)", 0.6);
        this.add({ kind: "soul", x: g.sx, y: g.sy - 16 * k, vx: 0, vy: -50 * k, life: 0.9, max: 0.9, size: 5 * k, color: "#bfe8ff" });
        break;
      }
      case "burst":
        this.debris(g.sx, g.sy, 8, k, ["#8f8d86", "#b6b4ac", "#d8bb8c"]);
        this.dust(g.sx, g.sy, 10, k, undefined, 1.1);
        this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.35, max: 0.35, size: 28 * k, color: "rgba(255, 230, 180, 0.9)" });
        this.shake = Math.max(this.shake, 4);
        this.sound("crumble", 0.12, play);
        break;
      case "spell":
        if (ev.kind === "indra") {
          this.bolts.push({ x: g.sx, y: g.sy, t: 0, seed: Math.random() * 1000 });
          this.flash = 1;
          this.shake = Math.max(this.shake, 9);
          this.dust(g.sx, g.sy, 18, k, "rgba(255, 250, 220, 0.9)", 1.4);
          this.sparks(g.sx, g.sy, 20, k, "#fff7a0");
          this.sound("thunder", 0.2, play);
        } else {
          const def = SPELLS[ev.kind as SpellId];
          this.add({ kind: "ring", x: g.sx, y: g.sy, life: 0.5, max: 0.5, size: def.radius * cam.tw * 0.707, color: def.color });
          this.sound("spell", 0.2, play);
        }
        this.float(g.sx, g.sy - 40 * k, SPELLS[ev.kind as SpellId].name + "!", SPELLS[ev.kind as SpellId].color, 20);
        break;
      case "star":
        this.float(cam.w / 2, cam.h * 0.42, "★".repeat(ev.value ?? 1), "#ffd24a", 52, 1.6);
        this.sound("star", 0.3, play);
        break;
      case "denied":
        this.denyT = 0.8;
        this.float(g.sx, g.sy - 20 * k, "Too close to the fortress!", "#ff8a7a", 15, 0.9);
        this.sound("deny", 0.4, play);
        break;
    }
    void b;
  }

  // --- Drawing --------------------------------------------------------------------------------

  draw(
    ctx: CanvasRenderingContext2D, b: RaidBattle, w: number, h: number, hover: { x: number; y: number }, time: number,
    best: number[], unlocked: number
  ): Hotspot[] {
    const spots: Hotspot[] = [];
    const cam = makeIsoCam(w, h);
    const k = cam.k;
    if (this.apronFor !== b) {
      this.apron = new Set();
      for (const bd of b.buildings) {
        for (let i = bd.x - 1; i < bd.x + bd.size + 1; i++) {
          for (let j = bd.y - 1; j < bd.y + bd.size + 1; j++) if (i >= 0 && j >= 0 && i < GRID && j < GRID) this.apron.add(j * GRID + i);
        }
      }
      this.apronFor = b;
    }

    // Backdrop beyond the field: deep forest green.
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#2f5a2a");
    bg.addColorStop(1, "#1d3a1c");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    if (this.shake > 0) ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    drawGround(ctx, cam, time, this.apron);
    if (b.stage !== "over") this.drawDeployEdge(ctx, b, cam);

    // Astra zones on the ground.
    for (const z of b.zones) {
      const c = iso(cam, z.x, z.y);
      const def = SPELLS[z.spell];
      const pulse = 1 + Math.sin(time * 8) * 0.03;
      ctx.beginPath();
      ctx.ellipse(c.sx, c.sy, z.radius * cam.tw * 0.707 * pulse, z.radius * cam.th * 0.707 * pulse, 0, 0, Math.PI * 2);
      ctx.fillStyle = def.color + "33";
      ctx.fill();
      ctx.lineWidth = 3 * k;
      ctx.setLineDash([10 * k, 7 * k]);
      ctx.lineDashOffset = -time * 40;
      ctx.strokeStyle = def.color;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Depth-sorted entities: props, buildings (by centre), troops.
    type Ent = { key: number; draw: () => void };
    const ents: Ent[] = [];
    const wallAt = new Set<number>();
    for (const bd of b.buildings) if (bd.def.role === "wall" && !bd.destroyed) wallAt.add(bd.y * GRID + bd.x);
    for (const p of this.props) ents.push({ key: p.x + p.y, draw: () => drawProp(ctx, cam, p, time) });
    for (const bd of b.buildings) {
      if (bd.def.role === "wall" && !bd.destroyed) {
        const e = wallAt.has(bd.y * GRID + bd.x + 1);
        const s = wallAt.has((bd.y + 1) * GRID + bd.x);
        ents.push({ key: bd.x + bd.y + 1, draw: () => drawWall(ctx, cam, bd, e, s) });
      } else {
        ents.push({ key: bd.x + bd.y + bd.size - (bd.destroyed ? 2 : 0), draw: () => drawBuilding(ctx, cam, bd, time) });
      }
    }
    for (const t of b.troops) ents.push({ key: t.x + t.y, draw: () => drawTroop(ctx, cam, t) });
    ents.sort((a, c) => a.key - c.key);
    for (const e of ents) e.draw();

    this.drawShots(ctx, b, cam);
    this.drawParticles(ctx, k);
    this.drawBolts(ctx, cam);
    ctx.restore();

    if (this.flash > 0) {
      ctx.fillStyle = `rgba(255, 252, 230, ${this.flash * 0.5})`;
      ctx.fillRect(0, 0, w, h);
    }
    for (const f of this.floaters) {
      const a = Math.min(1, f.life / (f.max * 0.4));
      const pop = 1 + Math.max(0, (f.life - f.max * 0.8) / (f.max * 0.2)) * 0.4;
      ctx.globalAlpha = a;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      chunkyText(ctx, f.text, f.x, f.y, f.size * pop, f.color);
      ctx.globalAlpha = 1;
    }

    this.drawPreview(ctx, b, cam, hover);
    this.drawTopHud(ctx, b, w, spots, hover);
    this.drawTray(ctx, b, w, h, spots, hover, time);
    if (b.stage === "scout") this.drawScout(ctx, b, w, h, spots, hover, best, unlocked);
    if (b.stage === "over") this.drawResults(ctx, b, w, h, spots, hover);
    return spots;
  }

  /** Dashed white edge between where troops may land and the fortress (red right after a refusal). */
  private drawDeployEdge(ctx: CanvasRenderingContext2D, b: RaidBattle, cam: IsoCam): void {
    const blocked = (x: number, y: number) => x >= 0 && y >= 0 && x < GRID && y < GRID && !b.canDeploy(x + 0.5, y + 0.5);
    ctx.beginPath();
    for (let x = 0; x < GRID; x++) {
      for (let y = 0; y < GRID; y++) {
        if (!blocked(x, y)) continue;
        if (!blocked(x, y - 1)) {
          const a = iso(cam, x, y);
          const c = iso(cam, x + 1, y);
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(c.sx, c.sy);
        }
        if (!blocked(x, y + 1)) {
          const a = iso(cam, x, y + 1);
          const c = iso(cam, x + 1, y + 1);
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(c.sx, c.sy);
        }
        if (!blocked(x - 1, y)) {
          const a = iso(cam, x, y);
          const c = iso(cam, x, y + 1);
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(c.sx, c.sy);
        }
        if (!blocked(x + 1, y)) {
          const a = iso(cam, x + 1, y);
          const c = iso(cam, x + 1, y + 1);
          ctx.moveTo(a.sx, a.sy);
          ctx.lineTo(c.sx, c.sy);
        }
      }
    }
    const deny = this.denyT > 0;
    ctx.lineWidth = (deny ? 3 : 1.6) * cam.k;
    ctx.strokeStyle = deny ? `rgba(255, 70, 50, ${0.5 + this.denyT * 0.6})` : "rgba(255, 255, 255, 0.45)";
    ctx.setLineDash([6 * cam.k, 5 * cam.k]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private drawShots(ctx: CanvasRenderingContext2D, b: RaidBattle, cam: IsoCam): void {
    const k = cam.k;
    for (const s of b.shots) {
      const f = Math.min(1, s.t / s.dur);
      const z0 = s.kind === "arrow" ? 3.6 : s.kind === "ball" ? 1.0 : s.kind === "fireball" ? 1.0 : 0.9;
      const at = (q: number) => {
        const x = s.x0 + (s.x1 - s.x0) * q;
        const y = s.y0 + (s.y1 - s.y0) * q;
        const z = z0 + (0.4 - z0) * q + s.arc * 4 * q * (1 - q) * 1.6;
        return { g: iso(cam, x, y), p: iso(cam, x, y, z) };
      };
      const cur = at(f);
      const nxt = at(Math.min(1, f + 0.03));
      // Shadow on the ground
      ctx.fillStyle = "rgba(20, 15, 5, 0.25)";
      ctx.beginPath();
      ctx.ellipse(cur.g.sx, cur.g.sy, 4 * k, 2 * k, 0, 0, Math.PI * 2);
      ctx.fill();
      if (s.kind === "arrow" || s.kind === "troop_arrow") {
        const ang = Math.atan2(nxt.p.sy - cur.p.sy, nxt.p.sx - cur.p.sx);
        ctx.save();
        ctx.translate(cur.p.sx, cur.p.sy);
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.moveTo(-10 * k, 0);
        ctx.lineTo(6 * k, 0);
        ctx.lineWidth = 2.6 * k;
        ctx.strokeStyle = INK;
        ctx.stroke();
        ctx.lineWidth = 1.4 * k;
        ctx.strokeStyle = s.kind === "arrow" ? "#f3e6c8" : "#d7ffd0";
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(8 * k, 0);
        ctx.lineTo(3 * k, -2.5 * k);
        ctx.lineTo(3 * k, 2.5 * k);
        ctx.closePath();
        ctx.fillStyle = "#dfe6ee";
        ctx.fill();
        ctx.restore();
      } else {
        const fire = s.kind === "fireball";
        const r = (fire ? 7 : 4.5) * k;
        for (let i = 1; i <= 4; i++) {
          const tr = at(Math.max(0, f - i * 0.04));
          ctx.beginPath();
          ctx.arc(tr.p.sx, tr.p.sy, r * (1 - i * 0.18), 0, Math.PI * 2);
          ctx.fillStyle = fire ? `rgba(255, ${150 - i * 20}, 40, ${0.5 - i * 0.1})` : `rgba(230, 230, 230, ${0.4 - i * 0.08})`;
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(cur.p.sx, cur.p.sy, r, 0, Math.PI * 2);
        ctx.fillStyle = fire ? "#ffb12e" : "#3a3530";
        ctx.fill();
        ctx.lineWidth = 1.6 * k;
        ctx.strokeStyle = INK;
        ctx.stroke();
        if (fire) {
          ctx.beginPath();
          ctx.arc(cur.p.sx - r * 0.3, cur.p.sy - r * 0.3, r * 0.45, 0, Math.PI * 2);
          ctx.fillStyle = "#fff3b0";
          ctx.fill();
        }
      }
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, k: number): void {
    for (const p of this.particles) {
      const f = p.life / p.max;
      switch (p.kind) {
        case "dust":
        case "smoke": {
          ctx.globalAlpha = Math.min(1, f * 1.4);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1.6 - f * 0.6), 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
          break;
        }
        case "debris": {
          ctx.globalAlpha = Math.min(1, f * 3);
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size, -p.size * 0.7, p.size * 2, p.size * 1.4);
          ctx.lineWidth = 1.2 * k;
          ctx.strokeStyle = INK;
          ctx.strokeRect(-p.size, -p.size * 0.7, p.size * 2, p.size * 1.4);
          ctx.restore();
          break;
        }
        case "spark": {
          ctx.globalAlpha = f;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
          ctx.lineWidth = p.size;
          ctx.strokeStyle = p.color;
          ctx.lineCap = "round";
          ctx.stroke();
          break;
        }
        case "ring": {
          ctx.globalAlpha = f;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size * (1.6 - f * 0.9), p.size * 0.5 * (1.6 - f * 0.9), 0, 0, Math.PI * 2);
          ctx.lineWidth = 3 * k * f + 1;
          ctx.strokeStyle = p.color;
          ctx.stroke();
          break;
        }
        case "fire": {
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.06, p.y - p.vy * 0.06);
          ctx.lineWidth = p.size * 1.2;
          ctx.strokeStyle = "rgba(255, 120, 40, 0.5)";
          ctx.lineCap = "round";
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fillStyle = "#ffcf5a";
          ctx.fill();
          break;
        }
        case "drop": {
          ctx.globalAlpha = 0.85;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x, p.y - 8 * k);
          ctx.lineWidth = p.size;
          ctx.strokeStyle = p.color;
          ctx.stroke();
          break;
        }
        case "coin": {
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size * Math.abs(Math.cos(p.rot)) + 1, p.size, 0, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.lineWidth = 1.2 * k;
          ctx.strokeStyle = INK;
          ctx.stroke();
          break;
        }
        case "soul": {
          ctx.globalAlpha = f * 0.9;
          ctx.beginPath();
          ctx.arc(p.x + Math.sin(f * 12) * 3 * k, p.y, p.size, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
          break;
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawBolts(ctx: CanvasRenderingContext2D, cam: IsoCam): void {
    for (const bolt of this.bolts) {
      const a = 1 - bolt.t / 0.35;
      let seed = bolt.seed;
      const rnd = () => {
        seed = (seed * 9301 + 49297) % 233280;
        return seed / 233280;
      };
      const pts: { x: number; y: number }[] = [];
      const steps = 12;
      for (let i = 0; i <= steps; i++) {
        const f = i / steps;
        pts.push({ x: bolt.x + (rnd() - 0.5) * 40 * cam.k * (1 - f * 0.6), y: -20 + (bolt.y + 20) * f });
      }
      for (const [wd, col] of [[14, `rgba(255, 240, 140, ${a * 0.35})`], [6, `rgba(255, 250, 200, ${a})`], [2.5, `rgba(255, 255, 255, ${a})`]] as const) {
        ctx.beginPath();
        pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
        ctx.lineWidth = wd * cam.k;
        ctx.strokeStyle = col;
        ctx.lineJoin = "round";
        ctx.stroke();
      }
    }
  }

  /** Ghost of the selected troop or the astra's reach under the pointer. */
  private drawPreview(ctx: CanvasRenderingContext2D, b: RaidBattle, cam: IsoCam, hover: { x: number; y: number }): void {
    if (b.stage === "over" || hover.y > cam.h - trayH(cam.h) || hover.y < HUD_TOP) return;
    const t = screenToTile(cam, hover.x, hover.y);
    if (t.x < 0 || t.y < 0 || t.x >= GRID || t.y >= GRID) return;
    const g = iso(cam, t.x, t.y);
    if (b.selected.kind === "spell") {
      const def = SPELLS[b.selected.id];
      if (b.spells[b.selected.id] <= 0) return;
      ctx.beginPath();
      ctx.ellipse(g.sx, g.sy, def.radius * cam.tw * 0.707, def.radius * cam.th * 0.707, 0, 0, Math.PI * 2);
      ctx.fillStyle = def.color + "22";
      ctx.fill();
      ctx.lineWidth = 2 * cam.k;
      ctx.strokeStyle = def.color;
      ctx.stroke();
      return;
    }
    if (b.army[b.selected.id] <= 0) return;
    const ok = b.canDeploy(t.x, t.y);
    ctx.globalAlpha = 0.5;
    drawTroopAt(ctx, cam.k, g.sx, g.sy, b.selected.id, { phase: 0, walking: false, blow: 9, interval: 1, cd: 1, face: 1, flash: ok ? 0 : 0.6, spawn: 1, boosted: false });
    ctx.globalAlpha = 1;
    if (!ok) {
      ctx.strokeStyle = "#ff5a45";
      ctx.lineWidth = 3 * cam.k;
      ctx.beginPath();
      ctx.moveTo(g.sx - 7 * cam.k, g.sy - 7 * cam.k);
      ctx.lineTo(g.sx + 7 * cam.k, g.sy + 7 * cam.k);
      ctx.moveTo(g.sx + 7 * cam.k, g.sy - 7 * cam.k);
      ctx.lineTo(g.sx - 7 * cam.k, g.sy + 7 * cam.k);
      ctx.stroke();
    }
  }

  private drawTopHud(ctx: CanvasRenderingContext2D, b: RaidBattle, w: number, spots: Hotspot[], hover: { x: number; y: number }): void {
    // Left: fortress and loot.
    panel(ctx, 10, 8, 232, 78, 12, "rgba(30, 18, 12, 0.72)");
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    chunkyText(ctx, b.plan.name, 22, 24, 15, "#ffe39a", DISPLAY);
    const total = b.lootTotal;
    const coin = (x: number, y: number, c: string) => {
      ctx.beginPath();
      ctx.arc(x, y, 7, 0, Math.PI * 2);
      ctx.fillStyle = c;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = INK;
      ctx.stroke();
    };
    coin(30, 46, "#ffd24a");
    chunkyText(ctx, `${Math.round(this.shownGold)} / ${total.gold}`, 44, 46, 14, "#fff2c0");
    coin(30, 68, "#e8dcae");
    chunkyText(ctx, `${Math.round(this.shownGrain)} / ${total.grain}`, 44, 68, 14, "#fff8e8");

    // Right: stars, damage, timer.
    const rx = w - 220;
    panel(ctx, rx, 8, 210, 78, 12, "rgba(30, 18, 12, 0.72)");
    for (let i = 0; i < 3; i++) star(ctx, rx + 30 + i * 34, 30, 13, b.stars > i);
    ctx.textAlign = "right";
    chunkyText(ctx, `${b.percent}%`, w - 22, 30, 22, "#ffffff");
    const sec = Math.ceil(b.timeLeft);
    ctx.textAlign = "left";
    chunkyText(ctx, b.stage === "scout" ? "Scouting" : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`, rx + 14, 66, 16, sec <= 30 && b.stage === "battle" ? "#ff8a7a" : "#ffe39a");
    if (b.stage === "battle") button(ctx, spots, "raid-end", w - 104, 54, 88, 26, "End Raid", "#d9452b", hover, 13);
    else if (b.stage === "scout") button(ctx, spots, "raid-menu", w - 104, 54, 88, 26, "Back", "#6d5a4a", hover, 13);
  }

  private drawTray(ctx: CanvasRenderingContext2D, b: RaidBattle, w: number, h: number, spots: Hotspot[], hover: { x: number; y: number }, time: number): void {
    const TRAY_H = trayH(h);
    const y0 = h - TRAY_H;
    const g = ctx.createLinearGradient(0, y0, 0, h);
    g.addColorStop(0, "#5a3a22");
    g.addColorStop(1, "#3a2414");
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, w, TRAY_H);
    ctx.fillStyle = "#2a160c";
    ctx.fillRect(0, y0, w, 4);
    const items: ({ kind: "troop"; id: TroopId } | { kind: "spell"; id: SpellId })[] = [
      ...TROOP_ORDER.map((id) => ({ kind: "troop" as const, id })),
      ...SPELL_ORDER.filter((id) => b.plan.spells[id] > 0).map((id) => ({ kind: "spell" as const, id })),
    ];
    const gap = 8;
    const sep = 18;
    const cw = Math.min(84, (w - 30 - sep - gap * items.length) / items.length);
    const ch = TRAY_H - 22;
    const totalW = items.length * (cw + gap) - gap + sep;
    let x = (w - totalW) / 2;
    items.forEach((it, i) => {
      if (i > 0 && it.kind === "spell" && items[i - 1].kind === "troop") x += sep;
      const count = it.kind === "troop" ? b.army[it.id] : b.spells[it.id];
      const sel = b.selected.kind === it.kind && b.selected.id === it.id;
      const y = y0 + 12 - (sel ? 6 : 0);
      spots.push({ id: `raid-${it.kind}-${it.id}`, x, y, w: cw, h: ch });
      ctx.globalAlpha = count > 0 ? 1 : 0.45;
      ctx.beginPath();
      ctx.roundRect(x, y + 3, cw, ch, 10);
      ctx.fillStyle = "rgba(0,0,0,0.4)";
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(x, y, cw, ch, 10);
      const cg = ctx.createLinearGradient(0, y, 0, y + ch);
      if (it.kind === "troop") {
        cg.addColorStop(0, sel ? "#fff1c0" : "#f2e2c0");
        cg.addColorStop(1, sel ? "#e8b860" : "#c9ad80");
      } else {
        cg.addColorStop(0, sel ? "#f0dcff" : "#e2d4f2");
        cg.addColorStop(1, sel ? "#b07ae0" : "#9b86b8");
      }
      ctx.fillStyle = cg;
      ctx.fill();
      ctx.lineWidth = sel ? 3.5 : 2.5;
      ctx.strokeStyle = sel ? "#ffdf5a" : INK;
      ctx.stroke();
      const s = cw / 84;
      if (it.kind === "troop") {
        const kk = (it.id === "gaja" ? 0.75 : it.id === "ashvarohi" ? 0.95 : 1.25) * s;
        const bounce = sel ? Math.abs(Math.sin(time * 6)) * 3 : 0;
        drawTroopAt(ctx, kk, x + cw / 2 - (it.id === "gaja" ? 6 : 0) * s, y + ch - 22 * s - bounce, it.id, {
          phase: time * 6, walking: sel, blow: 9, interval: 1, cd: 0.4, face: 1, flash: 0, spawn: 1, boosted: false,
        });
      } else {
        drawSpellEmblem(ctx, 1.15 * s, x + cw / 2, y + ch * 0.42, it.id, SPELLS[it.id].color);
      }
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const name = it.kind === "troop" ? TROOPS[it.id].name : SPELLS[it.id].name;
      chunkyText(ctx, name, x + cw / 2, y + ch - 10, Math.max(9, 11 * s), "#fffaf0", FONT, 700);
      // Count badge
      ctx.beginPath();
      ctx.roundRect(x + 4, y + 4, 30 * s + 6, 18, 6);
      ctx.fillStyle = "#2a160c";
      ctx.fill();
      ctx.textAlign = "left";
      chunkyText(ctx, `x${count}`, x + 8, y + 13, 12, count > 0 ? "#ffe39a" : "#a08a70");
      ctx.globalAlpha = 1;
      x += cw + gap;
    });
    void hover;
  }

  private drawScout(
    ctx: CanvasRenderingContext2D, b: RaidBattle, w: number, h: number, spots: Hotspot[], hover: { x: number; y: number }, best: number[], unlocked: number
  ): void {
    const bw = Math.min(520, w - 40);
    const x = (w - bw) / 2;
    const y = h - trayH(h) - 104;
    panel(ctx, x, y, bw, 92, 14, "rgba(30, 18, 12, 0.8)");
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    chunkyText(ctx, `Durg ${b.chapter + 1} of ${FORTRESS_COUNT}  ·  ${b.plan.name}`, w / 2, y + 22, 19, "#ffe39a", DISPLAY);
    const bs = best[b.chapter] ?? 0;
    for (let i = 0; i < 3; i++) star(ctx, w / 2 - 34 + i * 34, y + 50, 11, bs > i);
    chunkyText(ctx, "Tap the grass outside the dashed line to land troops. Hold to land many.", w / 2, y + 76, 12, "#f8ecd4", FONT, 600);
    if (b.chapter > 0) button(ctx, spots, "raid-prev", x + 10, y + 34, 40, 34, "<", "#8a6a4a", hover, 18);
    if (b.chapter < unlocked && b.chapter < FORTRESS_COUNT - 1) button(ctx, spots, "raid-next", x + bw - 50, y + 34, 40, 34, ">", "#8a6a4a", hover, 18);
  }

  private drawResults(ctx: CanvasRenderingContext2D, b: RaidBattle, w: number, h: number, spots: Hotspot[], hover: { x: number; y: number }): void {
    const a = Math.min(1, this.overT / 0.4);
    ctx.fillStyle = `rgba(15, 8, 4, ${0.62 * a})`;
    ctx.fillRect(0, 0, w, h);
    if (this.overT < 0.25) return;
    const pw = Math.min(520, w - 40);
    const ph = 300;
    const x = (w - pw) / 2;
    const y = Math.max(20, (h - ph) / 2 - 20);
    panel(ctx, x, y, pw, ph, 18, "rgba(52, 32, 20, 0.95)");
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const won = b.stars > 0;
    chunkyText(ctx, won ? "Victory!" : "Defeat", w / 2, y + 42, 38, won ? "#ffd24a" : "#ff8a7a", DISPLAY);
    for (let i = 0; i < 3; i++) {
      const t = this.overT - 0.5 - i * 0.4;
      const got = b.stars > i && t > 0;
      const pop = got ? 1 + Math.max(0, 0.5 - t) * 1.4 : 1;
      star(ctx, w / 2 - 70 + i * 70, y + 108 - (i === 1 ? 10 : 0), 26 * pop, got);
    }
    chunkyText(ctx, `Damage ${b.percent}%`, w / 2, y + 160, 20, "#ffffff");
    chunkyText(ctx, `Loot  ${Math.round(b.gold)} gold  ·  ${Math.round(b.grain)} grain`, w / 2, y + 190, 15, "#ffe39a", FONT, 700);
    const by = y + ph - 62;
    const nb = won && b.chapter < FORTRESS_COUNT - 1 ? 3 : 2;
    const bw = Math.min(150, (pw - 40 - (nb - 1) * 12) / nb);
    let bx = w / 2 - (nb * bw + (nb - 1) * 12) / 2;
    button(ctx, spots, "raid-menu", bx, by, bw, 44, "Menu", "#6d5a4a", hover);
    bx += bw + 12;
    button(ctx, spots, "raid-again", bx, by, bw, 44, "Raid Again", "#3f8fd6", hover);
    bx += bw + 12;
    if (nb === 3) button(ctx, spots, "raid-next-durg", bx, by, bw, 44, "Next Durg", "#4caf50", hover);
  }
}
