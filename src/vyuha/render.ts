/**
 * Tilted 2.5D Perspective Canvas Renderer & Commander Action Dock for ASTRA Vyuha Warfare.
 * Strictly reads VyuhaBattle state and converts 3D world coords (x, y, z) to screen space.
 */
import { LADDER } from "../ai/roster";
import { countersFor } from "../astras/clash";
import type { Hotspot } from "../engine/types";
import type { VfxPool } from "../render/vfx";
import {
  COMMANDER_ASTRAS,
  COMMANDER_SHIELDS,
  REGIMENT_BY_ID,
  VYUHAS,
  unlockedRegiments,
} from "./catalog";
import {
  VyuhaBattle,
  integrityStatus,
  type CommanderState,
  type VyuhaShield,
  type VyuhaUnit,
} from "./engine";

export interface VyuhaCamera {
  w: number;
  h: number;
  topY: number;
  botY: number;
  topHalfW: number;
  botHalfW: number;
  heightScale: number;
}

export interface VyuhaFloatingText {
  x: number;
  y: number;
  z: number;
  text: string;
  color: string;
  life: number;
  max: number;
}

export function makeVyuhaCamera(w: number, h: number): VyuhaCamera {
  const topY = Math.max(76, h * 0.13);
  const botY = h - Math.max(138, h * 0.21);
  const fieldW = Math.min(w * 0.92, 1120);
  return {
    w,
    h,
    topY,
    botY,
    topHalfW: fieldW * 0.29,
    botHalfW: fieldW * 0.49,
    heightScale: Math.max(220, (botY - topY) * 0.78),
  };
}

/** Projects normalized 3D world (x in [-1,1], y >= 0, z in [0,1]) to screen pixels + perspective scale. */
export function project3D(
  x: number,
  y: number,
  z: number,
  cam: VyuhaCamera
): { sx: number; sy: number; scale: number } {
  const zClamped = Math.max(-0.08, Math.min(1.08, z));
  // Mild perspective curve gives natural Clash-Royale-style foreshortening
  const zp = Math.pow(Math.max(0, Math.min(1, zClamped)), 1.15);
  const halfW = cam.topHalfW + (cam.botHalfW - cam.topHalfW) * zp;
  const syGround = cam.topY + (cam.botY - cam.topY) * zp;
  const scale = 0.62 + 0.56 * zp;
  return {
    sx: cam.w * 0.5 + x * halfW,
    sy: syGround - y * cam.heightScale * scale,
    scale,
  };
}

/** Converts screen click/tap (sx, sy) onto normalized ground coordinates (x, z), or null if outside field. */
export function screenToArena(
  sx: number,
  sy: number,
  cam: VyuhaCamera
): { x: number; z: number } | null {
  if (sy < cam.topY - 12 || sy > cam.botY + 18) return null;
  const zp = Math.max(0, Math.min(1, (sy - cam.topY) / Math.max(1, cam.botY - cam.topY)));
  const z = Math.pow(zp, 1 / 1.15);
  const halfW = cam.topHalfW + (cam.botHalfW - cam.topHalfW) * zp;
  const x = (sx - cam.w * 0.5) / Math.max(1, halfW);
  if (Math.abs(x) > 1.06) return null;
  return { x: Math.max(-0.92, Math.min(0.92, x)), z: Math.max(0.05, Math.min(0.95, z)) };
}

function addBtn(
  ctx: CanvasRenderingContext2D,
  spots: Hotspot[],
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  sub: string | null,
  active: boolean,
  accent: string,
  enabled = true
): void {
  spots.push({ id, x, y, w, h });
  ctx.save();
  ctx.globalAlpha = enabled ? 1 : 0.45;
  ctx.fillStyle = active ? "rgba(62, 42, 18, 0.94)" : "rgba(18, 15, 26, 0.88)";
  ctx.strokeStyle = active ? accent : "rgba(255, 224, 160, 0.28)";
  ctx.lineWidth = active ? 2 : 1.1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = active ? accent : "#f5ebd6";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "600 12px Inter, sans-serif";
  ctx.fillText(label, x + w * 0.5, sub ? y + h * 0.36 : y + h * 0.5);
  if (sub) {
    ctx.font = "500 10.5px Inter, sans-serif";
    ctx.fillStyle = "rgba(255, 232, 186, 0.78)";
    ctx.fillText(sub, x + w * 0.5, y + h * 0.72);
  }
  ctx.restore();
}

export function drawVyuhaScene(
  ctx: CanvasRenderingContext2D,
  battle: VyuhaBattle,
  w: number,
  h: number,
  hoverPos: { x: number; y: number } | null,
  vfx: VfxPool,
  floaters: VyuhaFloatingText[]
): Hotspot[] {
  const spots: Hotspot[] = [];
  const cam = makeVyuhaCamera(w, h);

  // 1. Atmospheric dusk sky + Kurukshetra horizon
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, battle.chapter >= 7 ? "#140d24" : "#1c1428");
  sky.addColorStop(0.32, battle.chapter >= 7 ? "#2e1730" : "#3a2324");
  sky.addColorStop(1, "#120d16");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // 2. 2.5D Perspective Battlefield Trapezoid
  drawBattlefield(ctx, cam, battle, hoverPos);

  // 3. Commanders at far (Enemy) & near (Player) ends + Depth-Sorted Units
  drawCommander(ctx, battle.enemy, cam, battle.time);

  const sortedUnits = [...battle.units].sort((a, b) => a.z - b.z);
  for (const u of sortedUnits) {
    drawUnitSquad(ctx, u, cam, battle.time);
  }

  drawCommander(ctx, battle.player, cam, battle.time);

  // 4. Shimmering 3D Defensive Shield Domes
  for (const s of battle.shields) {
    drawShieldDome(ctx, s, cam, battle.time);
  }

  // 5. Arcing Regiment Arrows / Bolts
  for (const b of battle.bolts) {
    const f = Math.max(0, Math.min(1, b.t / b.dur));
    const bx = b.sx + (b.tx - b.sx) * f;
    const bz = b.sz + (b.tz - b.sz) * f;
    const by = 0.14 * 4 * f * (1 - f);
    const p = project3D(bx, by, bz, cam);
    ctx.save();
    ctx.fillStyle = b.color;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, 2.6 * p.scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 6. Soaring 3D Parabolic Divine Astras + Ground Warning Reticles
  for (const a of battle.astras) {
    if (!a.alive) continue;
    drawFlyingAstra(ctx, a, cam, battle.time);
  }

  // 7. Kaggle VFX Flipbook Bursts (projected into screen space when spawned)
  vfx.drawBursts(ctx);

  // 8. Floating 3D Callouts
  for (const fl of floaters) {
    const p = project3D(fl.x, fl.y + (1 - fl.life / fl.max) * 0.08, fl.z, cam);
    ctx.save();
    ctx.globalAlpha = Math.min(1, (fl.life / fl.max) * 1.6);
    ctx.font = "700 13px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(0,0,0,0.65)";
    ctx.fillText(fl.text, p.sx + 1, p.sy + 1);
    ctx.fillStyle = fl.color;
    ctx.fillText(fl.text, p.sx, p.sy);
    ctx.restore();
  }

  // 9. Top HUD Bar (Commander HPs, Vyuha Integrity, Timer, Menu)
  drawTopHud(ctx, spots, battle, w);

  // 10. Priority Mid-Air Intercept Banner if an Enemy Astra is inbound
  if (battle.stage === "battle" && battle.incomingEnemyAstra) {
    const inc = battle.incomingEnemyAstra;
    const counters = countersFor(inc.astra).slice(0, 2).join(" / ").toUpperCase();
    const bw = Math.min(420, w - 40);
    const bx = (w - bw) * 0.5;
    const by = 68;
    addBtn(
      ctx,
      spots,
      "vyuha-intercept",
      bx,
      by,
      bw,
      36,
      `⚡ INCOMING ${inc.astra.toUpperCase()} — CLICK OR PRESS [E] TO INTERCEPT`,
      counters ? `True counters: ${counters}` : "Counter-launch mid-air!",
      true,
      "#9fffe6",
      battle.player.tapas >= 35
    );
  }

  // 11. Bottom Commander Dock (Battle) OR Formation Setup Panel (Setup) OR End Banner
  if (battle.stage === "setup") {
    drawSetupOverlay(ctx, spots, battle, w, h);
  } else if (battle.stage === "battle") {
    drawBottomDock(ctx, spots, battle, w, h);
  } else {
    drawEndOverlay(ctx, spots, battle, w, h);
  }

  return spots;
}

function drawBattlefield(
  ctx: CanvasRenderingContext2D,
  cam: VyuhaCamera,
  battle: VyuhaBattle,
  hoverPos: { x: number; y: number } | null
): void {
  const tl = project3D(-1, 0, 0, cam);
  const tr = project3D(1, 0, 0, cam);
  const bl = project3D(-1, 0, 1, cam);
  const br = project3D(1, 0, 1, cam);

  // Ground gradient (ochre Kurukshetra dust / volcanic Lanka stone)
  const g = ctx.createLinearGradient(0, cam.topY, 0, cam.botY);
  if (battle.chapter >= 7) {
    g.addColorStop(0, "#2f222c");
    g.addColorStop(0.5, "#3e2b2e");
    g.addColorStop(1, "#2a1f22");
  } else {
    g.addColorStop(0, "#473422");
    g.addColorStop(0.5, "#60442a");
    g.addColorStop(1, "#45301e");
  }
  ctx.save();
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(tl.sx, tl.sy);
  ctx.lineTo(tr.sx, tr.sy);
  ctx.lineTo(br.sx, br.sy);
  ctx.lineTo(bl.sx, bl.sy);
  ctx.closePath();
  ctx.fill();

  // Outer golden border
  ctx.strokeStyle = "rgba(246, 206, 128, 0.42)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // 3 main lanes + 2 flanks perspective lines
  ctx.strokeStyle = "rgba(255, 224, 165, 0.10)";
  ctx.lineWidth = 1;
  for (const lx of [-0.62, -0.22, 0.22, 0.62]) {
    const a = project3D(lx, 0, 0, cam);
    const b = project3D(lx, 0, 1, cam);
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.stroke();
  }
  // Depth grid lines + central battle line
  for (const lz of [0.22, 0.5, 0.78]) {
    const a = project3D(-1, 0, lz, cam);
    const b = project3D(1, 0, lz, cam);
    ctx.strokeStyle = lz === 0.5 ? "rgba(255, 210, 120, 0.34)" : "rgba(255, 224, 165, 0.11)";
    ctx.lineWidth = lz === 0.5 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(a.sx, a.sy);
    ctx.lineTo(b.sx, b.sy);
    ctx.stroke();
  }

  // Highlight player deployment zone when in DEPLOY mode
  if (battle.stage === "battle" && battle.mode === "DEPLOY") {
    const dl1 = project3D(-0.96, 0, 0.52, cam);
    const dr1 = project3D(0.96, 0, 0.52, cam);
    const dl2 = project3D(-0.96, 0, 0.9, cam);
    const dr2 = project3D(0.96, 0, 0.9, cam);
    ctx.fillStyle = "rgba(120, 230, 175, 0.06)";
    ctx.beginPath();
    ctx.moveTo(dl1.sx, dl1.sy);
    ctx.lineTo(dr1.sx, dr1.sy);
    ctx.lineTo(dr2.sx, dr2.sy);
    ctx.lineTo(dl2.sx, dl2.sy);
    ctx.closePath();
    ctx.fill();
  }

  // Hover targeting preview ring on the 3D ground!
  if (battle.stage === "battle" && hoverPos) {
    const hit = screenToArena(hoverPos.x, hoverPos.y, cam);
    if (hit) {
      const targetZ = battle.mode === "DEPLOY" ? Math.max(0.52, Math.min(0.88, hit.z)) : hit.z;
      const p = project3D(hit.x, 0, targetZ, cam);
      const rad =
        battle.mode === "ASTRA"
          ? (COMMANDER_ASTRAS.find((a) => a.id === battle.selectedAstraId)?.radius ?? 0.18) * cam.botHalfW * 0.55 * p.scale
          : battle.mode === "SHIELD"
          ? (COMMANDER_SHIELDS.find((s) => s.id === battle.selectedShieldId)?.radius ?? 0.21) * cam.botHalfW * 0.55 * p.scale
          : 26 * p.scale;
      ctx.strokeStyle =
        battle.mode === "ASTRA" ? "#ff9b48" : battle.mode === "SHIELD" ? "#9ef0ff" : "#9effc6";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(p.sx, p.sy, rad, rad * 0.44, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCommander(
  ctx: CanvasRenderingContext2D,
  cmd: CommanderState,
  cam: VyuhaCamera,
  time: number
): void {
  const p = project3D(cmd.x, 0, cmd.z, cam);
  const s = p.scale;
  const isPlayer = cmd.side === "player";
  const col = isPlayer ? "#ffd875" : "#ff6b54";

  ctx.save();
  // Ground shadow & gilded command dais
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.ellipse(p.sx, p.sy + 4 * s, 38 * s, 14 * s, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = cmd.hitFlash > 0.1 ? "#ffffff" : isPlayer ? "#4a3316" : "#441a1e";
  ctx.strokeStyle = col;
  ctx.lineWidth = 2.4 * s;
  ctx.beginPath();
  ctx.ellipse(p.sx, p.sy, 32 * s, 12 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Elevated chariot canopy / commander silhouette
  const bob = Math.sin(time * 3 + (isPlayer ? 0 : 2)) * 1.5 * s;
  ctx.fillStyle = cmd.hitFlash > 0.1 ? "#fff4d6" : col;
  ctx.beginPath();
  ctx.arc(p.sx, p.sy - 20 * s + bob, 11 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#16101c";
  ctx.font = `700 ${Math.round(13 * s)}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("★", p.sx, p.sy - 20 * s + bob);

  // Label & HP bar
  const pct = Math.max(0, cmd.hp / Math.max(1, cmd.maxHp));
  const bw = 68 * s;
  const by = p.sy - 38 * s;
  ctx.fillStyle = "rgba(8, 8, 14, 0.8)";
  ctx.fillRect(p.sx - bw * 0.5, by, bw, 6 * s);
  ctx.fillStyle = col;
  ctx.fillRect(p.sx - bw * 0.5 + 1, by + 1, (bw - 2) * pct, 6 * s - 2);
  ctx.font = `600 ${Math.max(10, Math.round(11 * s))}px Georgia, serif`;
  ctx.fillStyle = "#fff4dc";
  ctx.fillText(isPlayer ? `★ ${cmd.name} (You)` : `★ ${cmd.name}`, p.sx, by - 7 * s);
  ctx.restore();
}

function drawUnitSquad(
  ctx: CanvasRenderingContext2D,
  u: VyuhaUnit,
  cam: VyuhaCamera,
  time: number
): void {
  const p = project3D(u.x, 0, u.z, cam);
  const s = p.scale;
  const isPlayer = u.side === "player";

  ctx.save();
  // Anchor ring under designated Vyuha formation anchors
  if (u.isAnchor) {
    ctx.strokeStyle = isPlayer ? "rgba(255, 220, 120, 0.65)" : "rgba(255, 115, 95, 0.65)";
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.ellipse(p.sx, p.sy + 2 * s, 21 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Draw squad miniatures arranged in a tight 2.5D cluster
  const count = u.def.squadSize;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + 0.4;
    const spread = count === 2 ? 9 * s : 11 * s;
    const ox = Math.cos(ang) * spread;
    const oy = Math.sin(ang) * spread * 0.45;
    const bob = Math.abs(Math.sin(u.walkPhase + i)) * 2.5 * s;
    const mx = p.sx + ox;
    const my = p.sy + oy;

    // Ground contact shadow
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.beginPath();
    ctx.ellipse(mx, my + 2 * s, 6 * s, 2.5 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    const bodyCol = u.hitFlash > 0.1 ? "#ffffff" : isPlayer ? u.def.color : "#c94842";
    const trimCol = isPlayer ? u.def.accent : "#ffcab8";

    if (u.def.cls === "elephant") {
      // Armored war-elephant + howdah tower
      ctx.fillStyle = bodyCol;
      ctx.beginPath();
      ctx.ellipse(mx, my - 9 * s - bob, 11 * s, 8 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = trimCol;
      ctx.fillRect(mx - 5 * s, my - 18 * s - bob, 10 * s, 6 * s);
    } else if (u.def.cls === "chariot") {
      // Twin-wheel chariot + pennant
      ctx.fillStyle = bodyCol;
      ctx.fillRect(mx - 8 * s, my - 11 * s - bob, 16 * s, 8 * s);
      ctx.strokeStyle = trimCol;
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.arc(mx - 6 * s, my - 3 * s, 3.5 * s, 0, Math.PI * 2);
      ctx.arc(mx + 6 * s, my - 3 * s, 3.5 * s, 0, Math.PI * 2);
      ctx.stroke();
    } else if (u.def.cls === "cavalry") {
      // Mounted horseman silhouette
      ctx.fillStyle = bodyCol;
      ctx.beginPath();
      ctx.ellipse(mx, my - 7 * s - bob, 8 * s, 4.5 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = trimCol;
      ctx.beginPath();
      ctx.arc(mx, my - 13 * s - bob, 3.4 * s, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Infantry / Archer / Support soldier
      ctx.fillStyle = bodyCol;
      ctx.fillRect(mx - 3.2 * s, my - 11 * s - bob, 6.4 * s, 10 * s);
      ctx.fillStyle = trimCol;
      ctx.beginPath();
      ctx.arc(mx, my - 13.5 * s - bob, 3.1 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Support aura ring
  if (u.def.healPerSec || u.def.speedAura) {
    ctx.strokeStyle = u.def.healPerSec ? "rgba(122, 230, 154, 0.35)" : "rgba(246, 216, 138, 0.35)";
    ctx.lineWidth = 1.5;
    const pulse = 1 + Math.sin(time * 5) * 0.08;
    ctx.beginPath();
    ctx.ellipse(p.sx, p.sy, 32 * s * pulse, 14 * s * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Class badge + mini HP bar
  const pct = Math.max(0, u.hp / Math.max(1, u.maxHp));
  const bw = 28 * s;
  const by = p.sy - (u.def.cls === "elephant" ? 27 : 22) * s;
  ctx.fillStyle = "rgba(8,8,14,0.75)";
  ctx.fillRect(p.sx - bw * 0.5, by, bw, 4 * s);
  ctx.fillStyle = isPlayer ? "#7ef0a8" : "#ff6b5a";
  ctx.fillRect(p.sx - bw * 0.5, by, bw * pct, 4 * s);
  ctx.font = `700 ${Math.max(8, Math.round(9 * s))}px Inter, sans-serif`;
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.fillText(u.def.code, p.sx, by - 2 * s);
  ctx.restore();
}

function drawShieldDome(
  ctx: CanvasRenderingContext2D,
  s: VyuhaShield,
  cam: VyuhaCamera,
  time: number
): void {
  const p = project3D(s.x, 0, s.z, cam);
  const rx = s.radius * cam.botHalfW * 0.52 * p.scale;
  const ry = rx * 0.72;
  const pct = Math.max(0, s.hp / Math.max(1, s.maxHp));

  ctx.save();
  const grad = ctx.createRadialGradient(p.sx, p.sy - ry * 0.45, rx * 0.1, p.sx, p.sy - ry * 0.2, rx);
  grad.addColorStop(0, "rgba(255, 250, 220, 0.05)");
  grad.addColorStop(0.7, s.side === "player" ? "rgba(255, 214, 110, 0.24)" : "rgba(255, 110, 90, 0.24)");
  grad.addColorStop(1, "rgba(255, 240, 190, 0.52)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(p.sx, p.sy, rx, ry, 0, Math.PI, Math.PI * 2);
  ctx.ellipse(p.sx, p.sy, rx, rx * 0.36, 0, 0, Math.PI);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = s.color;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.65 + Math.sin(time * 8) * 0.2;
  ctx.beginPath();
  ctx.ellipse(p.sx, p.sy, rx, rx * 0.36, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Remaining shield HP arc
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(p.sx, p.sy - ry * 0.2, rx * 0.45, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * pct);
  ctx.stroke();
  ctx.restore();
}

function drawFlyingAstra(
  ctx: CanvasRenderingContext2D,
  a: { astra: string; side: string; sx: number; sz: number; tx: number; tz: number; t: number; dur: number; peakY: number; radius: number; color: string },
  cam: VyuhaCamera,
  time: number
): void {
  const pos = VyuhaBattle.astraPos(a as never);
  const p = project3D(pos.x, pos.y, pos.z, cam);
  const gnd = project3D(a.tx, 0, a.tz, cam);
  const rad = a.radius * cam.botHalfW * 0.52 * gnd.scale;

  ctx.save();
  // Ground target warning reticle
  ctx.strokeStyle = a.side === "enemy" ? "#ff5c48" : a.color;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.55 + Math.sin(time * 14) * 0.25;
  ctx.beginPath();
  ctx.ellipse(gnd.sx, gnd.sy, rad, rad * 0.44, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Dotted arc preview from current pos to landing point
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(p.sx, p.sy);
  ctx.lineTo(gnd.sx, gnd.sy);
  ctx.stroke();
  ctx.setLineDash([]);

  // Glowing elevated Astra comet
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 1;
  const r = (a.astra === "brahma" ? 26 : 16) * p.scale;
  const grad = ctx.createRadialGradient(p.sx, p.sy, 2, p.sx, p.sy, r * 2.2);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.35, a.color);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(p.sx, p.sy, r * 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTopHud(
  ctx: CanvasRenderingContext2D,
  spots: Hotspot[],
  battle: VyuhaBattle,
  w: number
): void {
  ctx.save();
  ctx.fillStyle = "rgba(10, 8, 16, 0.84)";
  ctx.fillRect(0, 0, w, 58);

  // Back to Menu button
  addBtn(ctx, spots, "vyuha-menu", 12, 11, 86, 36, "← Menu", null, false, "#ffd875");

  // Player status (left-center)
  const px = 112;
  const barW = Math.min(220, w * 0.22);
  ctx.fillStyle = "#ffd875";
  ctx.font = "700 12px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText(
    `${battle.player.name} · ${battle.playerVyuha.name} (${battle.player.integrity}% ${integrityStatus(battle.player.integrity)})`,
    px,
    18
  );
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(px, 26, barW, 10);
  ctx.fillStyle = "#7ef0a8";
  ctx.fillRect(px, 26, barW * Math.max(0, battle.player.hp / battle.player.maxHp), 10);
  ctx.fillStyle = "#e8dec8";
  ctx.font = "500 10.5px Inter, sans-serif";
  ctx.fillText(`HP ${Math.max(0, Math.ceil(battle.player.hp))} / ${battle.player.maxHp}`, px, 49);

  // Center timer & chapter label
  const sec = Math.ceil(battle.timeLeft);
  const mm = Math.floor(sec / 60);
  const ss = String(sec % 60).padStart(2, "0");
  ctx.textAlign = "center";
  const surge = battle.surge;
  ctx.fillStyle = surge ? `rgba(255, 170, 80, ${0.75 + 0.25 * Math.sin(battle.time * 6)})` : "#f6e2a8";
  ctx.font = "700 15px Georgia, serif";
  ctx.fillText(`${mm}:${ss}`, w * 0.5, 22);
  ctx.font = "500 11px Inter, sans-serif";
  ctx.fillStyle = surge ? "#ffb35c" : "rgba(255, 232, 188, 0.72)";
  ctx.fillText(
    surge ? "Rana Ghosha · 2x CP & Tapas" : `Chapter ${battle.chapter + 1} · ${LADDER[battle.chapter].name}`,
    w * 0.5,
    42
  );

  // Enemy status (right)
  const ex = w - 16 - barW;
  ctx.textAlign = "right";
  ctx.fillStyle = "#ff8570";
  ctx.font = "700 12px Georgia, serif";
  ctx.fillText(
    `${battle.enemy.name} · ${battle.enemyVyuha.name} (${battle.enemy.integrity}%)`,
    w - 16,
    18
  );
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(ex, 26, barW, 10);
  ctx.fillStyle = "#ff6b5a";
  ctx.fillRect(ex, 26, barW * Math.max(0, battle.enemy.hp / battle.enemy.maxHp), 10);
  ctx.fillStyle = "#e8dec8";
  ctx.font = "500 10.5px Inter, sans-serif";
  ctx.fillText(`HP ${Math.max(0, Math.ceil(battle.enemy.hp))} / ${battle.enemy.maxHp}`, w - 16, 49);
  ctx.restore();
}

function drawSetupOverlay(
  ctx: CanvasRenderingContext2D,
  spots: Hotspot[],
  battle: VyuhaBattle,
  w: number,
  h: number
): void {
  const pw = Math.min(680, w - 32);
  const ph = 152;
  const px = (w - pw) * 0.5;
  const py = h - ph - 16;

  ctx.save();
  ctx.fillStyle = "rgba(12, 10, 20, 0.92)";
  ctx.strokeStyle = "rgba(246, 206, 128, 0.45)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 14);
  ctx.fill();
  ctx.stroke();

  const v = battle.playerVyuha;
  const foe = LADDER[battle.chapter];
  const unlockedCount = unlockedRegiments(Math.max(battle.unlockedChapter, battle.chapter)).length;

  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd875";
  ctx.font = "700 16px Georgia, serif";
  ctx.fillText(`${v.name} (${v.sanskrit})`, px + 18, py + 28);
  ctx.fillStyle = "#9ef0c8";
  ctx.font = "600 12px Inter, sans-serif";
  ctx.fillText(`Bonus: ${v.bonusLabel}  ·  Break: ${v.breakRule}`, px + 18, py + 50);
  ctx.fillStyle = "rgba(255, 232, 188, 0.78)";
  ctx.font = "500 11.5px Inter, sans-serif";
  ctx.fillText(
    `Enemy: ${foe.name} (${battle.enemyVyuha.name})  ·  ${unlockedCount}/23 Regiments Available`,
    px + 18,
    py + 72
  );

  // Controls row
  const by = py + 94;
  addBtn(ctx, spots, "vyuha-prev-chap", px + 18, by, 96, 42, "◀ Chapter", `Ch. ${battle.chapter + 1}/10`, false, "#ffd875");
  addBtn(ctx, spots, "vyuha-next-chap", px + 122, by, 96, 42, "Chapter ▶", foe.name, false, "#ffd875");
  addBtn(ctx, spots, "vyuha-prev-form", px + 228, by, 108, 42, "◀ Vyuha", `${battle.playerVyuhaIndex + 1}/${VYUHAS.length}`, false, "#9ef0ff");
  addBtn(ctx, spots, "vyuha-next-form", px + 344, by, 108, 42, "Vyuha ▶", v.name.split(" ")[0], false, "#9ef0ff");
  addBtn(ctx, spots, "vyuha-start", px + pw - 208, by, 190, 42, "BEGIN BATTLE", "Sound Shankha", true, "#ffd875");
  ctx.restore();
}

function drawBottomDock(
  ctx: CanvasRenderingContext2D,
  spots: Hotspot[],
  battle: VyuhaBattle,
  w: number,
  h: number
): void {
  const dockH = 126;
  const dockY = h - dockH;
  ctx.save();
  ctx.fillStyle = "rgba(10, 8, 18, 0.92)";
  ctx.fillRect(0, dockY, w, dockH);
  ctx.strokeStyle = "rgba(246, 206, 128, 0.3)";
  ctx.beginPath();
  ctx.moveTo(0, dockY);
  ctx.lineTo(w, dockY);
  ctx.stroke();

  // Dual Economy Bars: Command Points (CP) + Tapas
  const barX = 16;
  const barW = Math.min(200, w * 0.22);
  ctx.font = "700 11px Inter, sans-serif";
  ctx.textAlign = "left";
  ctx.fillStyle = "#9ef0c8";
  ctx.fillText(`COMMAND POINTS: ${battle.player.cp.toFixed(1)} / ${battle.player.maxCp}`, barX, dockY + 18);
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fillRect(barX, dockY + 24, barW, 8);
  ctx.fillStyle = "#62e0a4";
  ctx.fillRect(barX, dockY + 24, barW * (battle.player.cp / battle.player.maxCp), 8);

  const tx = barX + barW + 22;
  ctx.fillStyle = "#ffd875";
  ctx.fillText(`TAPAS (ASTRAS & SHIELDS): ${Math.floor(battle.player.tapas)} / ${battle.player.maxTapas}`, tx, dockY + 18);
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  ctx.fillRect(tx, dockY + 24, barW, 8);
  ctx.fillStyle = "#ffc44a";
  ctx.fillRect(tx, dockY + 24, barW * (battle.player.tapas / battle.player.maxTapas), 8);

  // Mode Switch Tabs (right side of top row)
  const tabW = 94;
  const tabY = dockY + 8;
  const tabStart = Math.max(tx + barW + 18, w - tabW * 3 - 32);
  addBtn(ctx, spots, "vyuha-mode-DEPLOY", tabStart, tabY, tabW, 28, "DEPLOY", null, battle.mode === "DEPLOY", "#62e0a4");
  addBtn(ctx, spots, "vyuha-mode-ASTRA", tabStart + tabW + 8, tabY, tabW, 28, "ASTRA", null, battle.mode === "ASTRA", "#ff9b48");
  addBtn(ctx, spots, "vyuha-mode-SHIELD", tabStart + (tabW + 8) * 2, tabY, tabW, 28, "SHIELD", null, battle.mode === "SHIELD", "#9ef0ff");

  // Contextual Action Cards (bottom row)
  const cardY = dockY + 46;
  const cardH = 68;
  if (battle.mode === "DEPLOY") {
    const n = battle.hand.length;
    const cw = Math.min(185, (w - 32 - (n - 1) * 10) / Math.max(1, n));
    const startX = (w - (cw * n + (n - 1) * 10)) * 0.5;
    for (let i = 0; i < n; i++) {
      const def = REGIMENT_BY_ID[battle.hand[i]];
      if (!def) continue;
      const can = battle.player.cp >= def.cost;
      addBtn(
        ctx,
        spots,
        `vyuha-hand-${i}`,
        startX + i * (cw + 10),
        cardY,
        cw,
        cardH,
        `[${def.code}] ${def.name}`,
        `${def.cost} CP · HP ${def.hp} · ${def.cls}`,
        battle.selectedHandIndex === i,
        def.accent,
        can
      );
    }
  } else if (battle.mode === "ASTRA" || battle.mode === "INTERCEPT") {
    const n = COMMANDER_ASTRAS.length;
    const cw = Math.min(155, (w - 32 - (n - 1) * 8) / n);
    const startX = (w - (cw * n + (n - 1) * 8)) * 0.5;
    for (let i = 0; i < n; i++) {
      const a = COMMANDER_ASTRAS[i];
      const can = battle.player.tapas >= a.tapasCost;
      addBtn(
        ctx,
        spots,
        `vyuha-astra-${a.id}`,
        startX + i * (cw + 8),
        cardY,
        cw,
        cardH,
        a.label,
        `${a.tapasCost} Tapas · ${a.damage} DMG`,
        battle.selectedAstraId === a.id,
        a.color,
        can
      );
    }
  } else if (battle.mode === "SHIELD") {
    const n = COMMANDER_SHIELDS.length;
    const cw = Math.min(200, (w - 32 - (n - 1) * 10) / n);
    const startX = (w - (cw * n + (n - 1) * 10)) * 0.5;
    for (let i = 0; i < n; i++) {
      const s = COMMANDER_SHIELDS[i];
      const can = battle.player.tapas >= s.tapasCost;
      addBtn(
        ctx,
        spots,
        `vyuha-shield-${s.id}`,
        startX + i * (cw + 10),
        cardY,
        cw,
        cardH,
        s.label,
        `${s.tapasCost} Tapas · ${s.hp} HP · ${s.duration}s`,
        battle.selectedShieldId === s.id,
        s.color,
        can
      );
    }
  }
  ctx.restore();
}

function drawEndOverlay(
  ctx: CanvasRenderingContext2D,
  spots: Hotspot[],
  battle: VyuhaBattle,
  w: number,
  h: number
): void {
  const pw = Math.min(460, w - 40);
  const ph = 185;
  const px = (w - pw) * 0.5;
  const py = (h - ph) * 0.5;
  const win = battle.stage === "victory";

  ctx.save();
  ctx.fillStyle = "rgba(10, 8, 18, 0.94)";
  ctx.strokeStyle = win ? "#ffd875" : "#ff6b5a";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(px, py, pw, ph, 16);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = win ? "#ffd875" : "#ff7b6b";
  ctx.font = "700 28px Georgia, serif";
  ctx.fillText(win ? "VYUHA VICTORY" : "ARMY OVERRUN", w * 0.5, py + 46);
  ctx.fillStyle = "#e8dec8";
  ctx.font = "500 13px Inter, sans-serif";
  ctx.fillText(
    win
      ? `${battle.enemy.name}'s ${battle.enemyVyuha.name} shattered! New regiments unlocked.`
      : `${battle.enemy.name} held the battlefield. Reform your Vyuha and strike again.`,
    w * 0.5,
    py + 82
  );

  const by = py + 116;
  if (win && battle.chapter < LADDER.length - 1) {
    addBtn(ctx, spots, "vyuha-next-battle", px + 24, by, 196, 44, "Next Chapter ▶", LADDER[battle.chapter + 1].name, true, "#ffd875");
  } else {
    addBtn(ctx, spots, "vyuha-replay", px + 24, by, 196, 44, "Battle Again", null, true, "#ffd875");
  }
  addBtn(ctx, spots, "vyuha-menu", px + pw - 220, by, 196, 44, "Main Menu", null, false, "#f6e2a8");
  ctx.restore();
}
