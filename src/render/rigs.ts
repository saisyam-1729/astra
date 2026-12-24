/**
 * Physics-driven drawing for the chariot and arrows.
 *
 * Layers come from tools/build_rigs.py (chariot) and the existing arrow sheet; the motion is
 * simulated here: a sprung chassis that bounces on hits and recoil, wheels with inertia, a flag
 * that streams along a chain of coupled strips, and arrows whose shafts flex while in flight.
 * Everything is cosmetic: it reads game state but never changes it.
 */
import type { Archer, Projectile } from "../engine/types";
import { settings } from "../engine/settings";
import { arrowRow, drawSlice, getSheet } from "./assets";
import { BOW_GEOMETRY } from "./bows.generated";

// Source-pixel geometry of the chariot layers (frame 2752 x 1536); see tools/build_rigs.py.
const FRAME_W = 2752;
const FRAME_H = 1536;
const WHEELS = [
  { sheet: "chariotWheelL", cx: 1110, cy: 1207, r: 268 },
  { sheet: "chariotWheelR", cx: 1907, cy: 1241, r: 227 },
] as const;
const FLAG = { x0: 430, y0: 150, x1: 1042, y1: 470 };

const STRIPS = 9;

let rigWind = 0;

/** Same world wind that pushes arrows; the flag streams with it. */
export function setRigWind(wind: number): void {
  rigWind = wind;
}

interface ChariotState {
  t: number;
  lastHp: number;
  lastX: number;
  fireRecoil: number;
  bounce: number;
  bounceV: number;
  tilt: number;
  tiltV: number;
  spin: number;
  spinV: number;
  lastWheel: number;
  flagY: Float32Array;
  flagV: Float32Array;
}

const chariots = new WeakMap<Archer, ChariotState>();

/** How far the chariot chassis is currently bouncing (px), so the team can react to jolts. */
export function chariotBounce(a: Archer): number {
  return chariots.get(a)?.bounce ?? 0;
}

function stateFor(a: Archer, time: number): ChariotState {
  let s = chariots.get(a);
  if (!s) {
    s = {
      t: time,
      lastHp: a.hp,
      lastX: a.x,
      fireRecoil: a.fireRecoil,
      bounce: 0,
      bounceV: 0,
      tilt: 0,
      tiltV: 0,
      spin: a.wheel,
      spinV: 0,
      lastWheel: a.wheel,
      flagY: new Float32Array(STRIPS),
      flagV: new Float32Array(STRIPS),
    };
    chariots.set(a, s);
  }
  return s;
}

function stepChariot(s: ChariotState, a: Archer, time: number, calm: number): void {
  const dt = Math.min(0.05, Math.max(0, time - s.t));
  s.t = time;
  if (dt <= 0) return;

  // Impulses: a hit thumps the chassis down, loosing a shaft kicks it back.
  if (a.hp < s.lastHp) {
    const hit = Math.min(1, (s.lastHp - a.hp) / 40);
    s.bounceV += 70 * hit;
    s.tiltV += -0.9 * a.facing * hit;
    s.spinV += 5 * hit * a.facing;
  }
  s.lastHp = a.hp;
  if (a.fireRecoil > s.fireRecoil + 0.02) {
    s.tiltV += 0.55 * a.facing * Math.min(1, a.fireRecoil - s.fireRecoil + 0.25);
    s.bounceV += 14 * Math.min(1.4, a.fireRecoil + 0.4);
  }
  s.fireRecoil = a.fireRecoil;
  s.lastX = a.x;

  // Sprung chassis: damped springs for height and pitch.
  const sub = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / sub;
  for (let i = 0; i < sub; i++) {
    s.bounceV += (-210 * s.bounce - 9 * s.bounceV) * h;
    s.bounce += s.bounceV * h;
    s.tiltV += (-160 * s.tilt - 7 * s.tiltV) * h;
    s.tilt += s.tiltV * h;
  }
  s.bounce = Math.max(-14, Math.min(14, s.bounce));
  s.tilt = Math.max(-0.08, Math.min(0.08, s.tilt));

  // Wheels carry on turning after a jolt, then settle back to their idle roll.
  const idle = (a.wheel - s.lastWheel) / dt;
  s.lastWheel = a.wheel;
  s.spinV += (-2.2 * s.spinV) * dt;
  s.spin += (idle + s.spinV) * dt;

  // Flag: a chain of vertical strips. Strip 0 is pinned to the pole; each strip is pulled
  // toward its neighbours, damped, and shoved by wind gusts that grow toward the free tip.
  const wind = rigWind * a.facing;
  const { flagY, flagV } = s;
  for (let k = 0; k < sub; k++) {
    for (let i = 1; i < STRIPS; i++) {
      const reach = i / (STRIPS - 1);
      const prev = flagY[i - 1];
      const next = i < STRIPS - 1 ? flagY[i + 1] : flagY[i];
      const phase = time * 4.2 - i * 0.85;
      const gust = calm * reach * (Math.sin(phase) * 130 + Math.sin(phase * 0.47 + 1.3) * 60);
      const lift = calm * reach * wind * 1.8 * Math.sin(time * 2.1 + i);
      const spring = -34 * flagY[i];
      const couple = 160 * (prev - flagY[i]) + 90 * (next - flagY[i]);
      flagV[i] += (spring + couple + gust + lift - 3.2 * flagV[i]) * h;
      flagY[i] = Math.max(-34, Math.min(34, flagY[i] + flagV[i] * h));
    }
  }
}

/** Chariot with sprung chassis, inertial wheels and a flag that streams in the wind. */
export function drawChariotRig(ctx: CanvasRenderingContext2D, a: Archer, time: number): boolean {
  const body = getSheet("chariotBody");
  const flag = getSheet("chariotFlag");
  if (!body || !flag) return false;
  const calm = settings().reducedMotion ? 0.3 : 1;
  const s = stateFor(a, time);
  stepChariot(s, a, time, calm);

  const width = 340;
  const height = width / 2;
  const top = a.y - height * 0.4;
  const k = width / FRAME_W;
  const pivotX = 0.5 * FRAME_W * k - width / 2; // roughly the middle of the chassis
  const pivotY = top + 1200 * (height / FRAME_H);

  const hurt = a.chariotHit * calm;
  const wreck = a.wrecked ? 1 : 0;
  ctx.save();
  ctx.translate(a.x + Math.sin(time * 70) * 4 * hurt, 0);
  if (a.facing < 0) ctx.scale(-1, 1);

  // Chassis frame: bobbing and pitching about the axle line. A wreck slumps onto its broken axle.
  ctx.translate(pivotX, pivotY + s.bounce * calm + wreck * 9);
  ctx.rotate(s.tilt * calm * (a.facing < 0 ? -1 : 1) + wreck * 0.085);
  ctx.translate(-pivotX, -pivotY);

  ctx.drawImage(body, -width / 2, top, width, height);
  if (hurt > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = hurt * 0.55;
    ctx.drawImage(body, -width / 2, top, width, height);
    ctx.restore();
  }
  drawCracks(ctx, a, width, top, height);

  for (let i = 0; i < WHEELS.length; i++) {
    if (wreck && i === 0) continue;
    const w = WHEELS[i];
    const img = getSheet(w.sheet);
    if (!img) continue;
    const r = w.r * k;
    const cx = w.cx * k - width / 2;
    const cy = top + w.cy * (height / FRAME_H);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(s.spin * (i === 0 ? 1 : 1.18));
    ctx.drawImage(img, -r, -r, r * 2, r * 2);
    ctx.restore();
  }

  // Flag strips, from the pole outward.
  const fw = (FLAG.x1 - FLAG.x0) * k;
  const fh = (FLAG.y1 - FLAG.y0) * (height / FRAME_H);
  const poleX = FLAG.x1 * k - width / 2;
  const fy = top + FLAG.y0 * (height / FRAME_H);
  // Wind from behind lengthens the streamer a little; a headwind shortens it.
  const stretch = Math.max(0.78, Math.min(1.12, 1 + rigWind * a.facing * 0.004 * calm));
  const sw = flag.naturalWidth / STRIPS;
  const dw = (fw / STRIPS) * stretch;
  let xRight = poleX;
  for (let i = 0; i < STRIPS; i++) {
    const sx = flag.naturalWidth - (i + 1) * sw;
    const slope = i > 0 ? (s.flagY[i - 1] - s.flagY[i]) / dw : 0;
    ctx.save();
    ctx.translate(xRight - dw, fy + s.flagY[i]);
    ctx.transform(1, slope, 0, 1, 0, 0);
    ctx.drawImage(flag, sx, 0, sw + 1, flag.naturalHeight, 0, 0, dw + 0.6, fh);
    ctx.restore();
    xRight -= dw;
  }

  ctx.restore();
  return true;
}

/** Fixed crack lines across the chassis; more appear as the chariot loses hit points. */
const CRACKS: [number, number][][] = [
  [[-0.3, 0.3], [-0.22, 0.42], [-0.28, 0.5], [-0.2, 0.62]],
  [[0.2, 0.28], [0.12, 0.4], [0.18, 0.52], [0.08, 0.6]],
  [[-0.05, 0.22], [0.02, 0.34], [-0.06, 0.45]],
  [[0.34, 0.4], [0.26, 0.5], [0.3, 0.6]],
  [[-0.38, 0.45], [-0.3, 0.55], [-0.36, 0.66]],
];

function drawCracks(ctx: CanvasRenderingContext2D, a: Archer, width: number, top: number, height: number): void {
  const frac = a.wrecked ? 0 : Math.max(0, a.chariotHp / 90);
  const shown = a.wrecked ? CRACKS.length : Math.floor((1 - frac) * CRACKS.length * 1.15);
  if (shown <= 0) return;
  ctx.save();
  ctx.strokeStyle = "rgba(10, 4, 8, 0.85)";
  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  for (let i = 0; i < Math.min(shown, CRACKS.length); i++) {
    ctx.beginPath();
    CRACKS[i].forEach(([cx, cy], j) => {
      const x = cx * width;
      const y = top + cy * height;
      if (j === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- arrows

const ARROW_SLICES = 8;
const flex = new Map<number, { phase: number; lastAng: number; spin: number }>();

/**
 * Draws an arrow from its sheet row with a flexing shaft: right after release the shaft
 * oscillates (the archer's paradox), and it bends against the turn as gravity curves the flight.
 * Returns false if the arrow sheet is not loaded.
 */
export function drawArrowRig(ctx: CanvasRenderingContext2D, p: Projectile, time: number): boolean {
  const sheet = getSheet("astras");
  if (!sheet) return false;
  if (settings().reducedMotion) return drawSlice(ctx, "astras", 0, arrowRow(p.astra), 1, 6, -40, -12, 80, 24);

  const ang = Math.atan2(p.vy, p.vx);
  let f = flex.get(p.id);
  if (!f || p.age < 0.02) {
    f = { phase: 0, lastAng: ang, spin: 0 };
    flex.set(p.id, f);
  }
  let turn = ang - f.lastAng;
  if (turn > Math.PI) turn -= Math.PI * 2;
  if (turn < -Math.PI) turn += Math.PI * 2;
  f.lastAng = ang;
  if (flex.size > 400) flex.clear();

  const speed = Math.hypot(p.vx, p.vy);
  // Paradox: strong at release, dying out over ~0.45 s.
  const paradox = Math.exp(-p.age * 6.5) * 2.6 * Math.min(1, speed / 700);
  const wobble = Math.sin(p.age * 52) * paradox;
  // Bend from curving flight: the shaft lags behind the nose.
  const bend = Math.max(-3, Math.min(3, turn * -300));
  // Fletching ripples faster than the shaft.
  const flutter = Math.sin(time * 70 + p.id) * 0.5 * Math.min(1, speed / 900);

  const row = arrowRow(p.astra);
  const sw = sheet.naturalWidth;
  const sh = sheet.naturalHeight / 6;
  const sy = row * sh;
  const W = 80;
  const H = 24;
  const x0 = -40;
  const y0 = -12;
  const n = ARROW_SLICES;
  const disp = (s: number): number => {
    const mode = Math.sin(Math.PI * s);
    const tail = (1 - s) * (1 - s) * flutter * 2;
    return mode * (wobble + bend) + tail;
  };
  for (let i = 0; i < n; i++) {
    const s0 = i / n;
    const s1 = (i + 1) / n;
    const y = disp((s0 + s1) / 2);
    const slope = (disp(s1) - disp(s0)) / (W / n);
    ctx.save();
    ctx.translate(x0 + s0 * W, y0 + y);
    ctx.transform(1, slope, 0, 1, 0, 0);
    ctx.drawImage(sheet, s0 * sw, sy, (sw / n) + 1, sh, 0, 0, W / n + 0.6, H);
    ctx.restore();
  }
  return true;
}

// ---------------------------------------------------------------- bows

const BOW_W = 44;
const BOW_H = 104;
const STRING_NODES = 13;

interface BowState {
  t: number;
  pull: number;
  wasDrawing: boolean;
  flex: number;
  flexV: number;
  u: Float32Array;
  v: Float32Array;
}

const bows = new WeakMap<Archer, BowState>();

function bowState(a: Archer, time: number): BowState {
  let s = bows.get(a);
  if (!s) {
    s = { t: time, pull: 0, wasDrawing: false, flex: 0, flexV: 0, u: new Float32Array(STRING_NODES), v: new Float32Array(STRING_NODES) };
    bows.set(a, s);
  }
  return s;
}

/**
 * Draws a bow whose limbs flex and whose string is simulated. Call with the context already
 * translated to the bow and rotated by the aim angle. While drawn, the string holds a V shape;
 * on release it is let go and rings down as a plucked string, while the limbs spring past
 * rest and settle. Returns false if the bow sheet is not loaded.
 */
export interface BowRigOverride {
  /** Exact string pull distance behind the rest string line (px, >= 0). */
  pullDist?: number;
  /** True while the draw hand is locked to the string nock; false lets the string ring free. */
  stringLocked?: boolean;
  /** When true, translate the bow so its grip pivot sits at (0, 0) (locked to front hand). */
  anchorAtPivot?: boolean;
}

export function bowBraceHeight(column: number): number {
  const geo = BOW_GEOMETRY[column];
  return geo ? (geo.pivotX - geo.stringX) * BOW_W : 12.7;
}

export function drawBowRig(
  ctx: CanvasRenderingContext2D,
  a: Archer,
  column: number,
  glow: string,
  time: number,
  override?: BowRigOverride,
): boolean {
  const sheet = getSheet("bows");
  const geo = BOW_GEOMETRY[column];
  if (!sheet || !geo) return false;
  const calm = settings().reducedMotion ? 0.35 : 1;
  const s = bowState(a, time);
  const dt = Math.min(0.05, Math.max(0, time - s.t));
  s.t = time;

  const drawing = override?.stringLocked !== undefined ? override.stringLocked : a.drawing;
  const target = drawing ? (override?.pullDist !== undefined ? override.pullDist : 16 + a.aimPower * 28) : 0;
  const n = STRING_NODES;
  const mid = (n - 1) / 2;
  if (drawing) {
    s.pull = override?.pullDist !== undefined ? target : s.pull + (target - s.pull) * Math.min(1, dt * 18);
    for (let i = 0; i < n; i++) {
      s.u[i] = -s.pull * (1 - Math.abs(i - mid) / mid);
      s.v[i] = 0;
    }
  } else if (dt > 0) {
    if (s.wasDrawing) s.pull = 0; // released this frame: the string starts from the V in u[]
    const sub = Math.max(1, Math.ceil(dt / (1 / 600)));
    const h = dt / sub;
    for (let k = 0; k < sub; k++) {
      for (let i = 1; i < n - 1; i++) {
        const acc = 80000 * (s.u[i - 1] - 2 * s.u[i] + s.u[i + 1]) - 7 * s.v[i] - 30 * s.u[i];
        s.v[i] += acc * h;
      }
      for (let i = 1; i < n - 1; i++) s.u[i] += s.v[i] * h;
    }
  }
  s.wasDrawing = drawing;

  // Limb flex follows the draw through an underdamped spring, so it overshoots on release.
  const flexTarget = Math.asin(Math.min(0.85, (0.28 * (drawing ? s.pull : 0)) / 36)) * calm;
  if (dt > 0) {
    const sub = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / sub;
    for (let k = 0; k < sub; k++) {
      s.flexV += (-380 * (s.flex - flexTarget) - 13 * s.flexV) * h;
      s.flex += s.flexV * h;
    }
  }
  const th = Math.max(-0.5, Math.min(0.5, s.flex));

  const cw = sheet.naturalWidth / 4;
  const ch = sheet.naturalHeight;
  const sxBase = column * cw;
  const X = (u: number): number => -BOW_W / 2 + u * BOW_W;
  const Y = (v: number): number => -BOW_H / 2 + v * BOW_H;
  const px = X(geo.pivotX);
  const py = Y(geo.pivotY);
  const split = geo.pivotY * ch;
  const lap = 2; // source px of overlap so the halves meet without a seam

  ctx.save();
  if (override?.anchorAtPivot) ctx.translate(-px, -py);

  const half = (upper: boolean): void => {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(upper ? -th : th);
    ctx.translate(-px, -py);
    if (upper) ctx.drawImage(sheet, sxBase, 0, cw, split + lap, X(0), Y(0), BOW_W, (split + lap) / ch * BOW_H);
    else ctx.drawImage(sheet, sxBase, split - lap, cw, ch - split + lap, X(0), Y((split - lap) / ch), BOW_W, ((ch - split + lap) / ch) * BOW_H);
    ctx.restore();
  };
  half(true);
  half(false);

  // String ends ride on the flexed limb tips.
  const tip = (v: number, sign: number): { x: number; y: number } => {
    const dx = X(geo.stringX) - px;
    const dy = Y(v) - py;
    const c = Math.cos(sign * th);
    const sn = Math.sin(sign * th);
    return { x: px + dx * c - dy * sn, y: py + dx * sn + dy * c };
  };
  const top = tip(geo.topY, -1);
  const bot = tip(geo.botY, 1);
  ctx.save();
  ctx.strokeStyle = glow;
  ctx.shadowColor = glow;
  ctx.shadowBlur = drawing ? 10 : 5;
  ctx.lineWidth = 1.1;
  ctx.lineCap = "round";
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1);
    const x = top.x + (bot.x - top.x) * f + s.u[i] * calm + (drawing ? 0 : 0);
    const y = top.y + (bot.y - top.y) * f;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();
  ctx.restore();
  return true;
}

// ---------------------------------------------------------------- special projectiles

/** Row of the extra-projectile sheet (tools/build_projectiles.py) and its drawn length in px. */
function specialLook(p: Projectile): { row: number; len: number } | null {
  if (p.disc || p.astra === "narayana") return { row: 4, len: 84 };
  switch (p.astra) {
    case "naga":
      return { row: 0, len: 150 };
    case "garuda":
      return { row: 1, len: 160 };
    case "parvata":
      return { row: 2, len: 140 };
    case "vajra":
      return { row: 3, len: 150 };
    case "surya":
      return { row: 5, len: 150 };
    default:
      return null;
  }
}

/**
 * Draws serpent, eagle, boulder, lightning, light-disc and sun projectiles from their painted
 * sprites, head forward, with the context already translated to the projectile and rotated to
 * its heading. Returns false for ordinary arrows or while the sheet is loading.
 */
export function drawSpecialProjectile(ctx: CanvasRenderingContext2D, p: Projectile): boolean {
  const look = specialLook(p);
  const sheet = getSheet("astras2");
  if (!look || !sheet) return false;
  const cellH = sheet.naturalHeight / 6;
  const h = (look.len * cellH) / sheet.naturalWidth;
  ctx.drawImage(sheet, 0, look.row * cellH, sheet.naturalWidth, cellH, -look.len * 0.88, -h / 2, look.len, h);
  return true;
}
