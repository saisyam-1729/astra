import { ASTRAS } from "../astras/catalog";
import type { Archer, AstraId, Decal, FireZone, Floater, Pose, Projectile, Ring } from "../engine/types";
import { GROUND_Y, WORLD_W, restAngle } from "../engine/math";
import { arrowRow, bowColumn, drawSlice, getSheet, warriorColumn } from "./assets";
import { clearShatter, drawShatter, drawSoftSprite, getClothWind } from "./softsprite";
import { bowBraceHeight, drawArrowRig, drawBowRig, drawChariotRig, drawSpecialProjectile } from "./rigs";
import { drawSceneBack } from "./scene";
import { drawPartsRig, hasPartsRig } from "./partsrig";
import { getLastSkeletonPose, isStickmanSkeletonEnabled } from "./skeleton";
import { drawEffect } from "./effects";

export function drawSky(ctx: CanvasRenderingContext2D, w: number, h: number, camX: number, time: number): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#140e28");
  g.addColorStop(0.42, "#6a2848");
  g.addColorStop(0.7, "#c45a32");
  g.addColorStop(0.88, "#e39a58");
  g.addColorStop(1, "#2a120e");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  const painted = drawSceneBack(ctx, w, h, camX, time);
  if (!painted) {
    const sunX = w * 0.72 - (camX - WORLD_W / 2) * 0.03;
    const sunY = h * 0.34;
    const haze = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, w * 0.55);
    haze.addColorStop(0, "rgba(255, 214, 150, 0.28)");
    haze.addColorStop(0.45, "rgba(180, 70, 40, 0.12)");
    haze.addColorStop(1, "rgba(40, 10, 20, 0)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, Math.min(w, h) * 0.22);
    glow.addColorStop(0, "rgba(255, 248, 220, 0.95)");
    glow.addColorStop(0.18, "rgba(255, 186, 90, 0.55)");
    glow.addColorStop(0.5, "rgba(220, 80, 40, 0.18)");
    glow.addColorStop(1, "rgba(80, 20, 20, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, Math.min(w, h) * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff6d8";
    ctx.beginPath();
    ctx.arc(sunX, sunY, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#fff1c8";
    ctx.beginPath();
    ctx.ellipse(sunX + 70, sunY + 8, 46, 10, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.2;
    ctx.beginPath();
    ctx.arc(sunX - 36, sunY + 22, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    const par = (camX - WORLD_W / 2) * 0.08;
    ridge(ctx, w, h * 0.62, "#3a1834", par * 0.25, 46, 0.011);
    ridge(ctx, w, h * 0.72, "#241018", par * 0.55, 34, 0.018);
    army(ctx, w, h * 0.78, par, time);
  }

  for (let i = 0; i < 28; i++) {
    const x = ((i * 137 + time * (12 + (i % 4) * 8)) % (w + 80)) - 40;
    const y = (i * 53 + Math.sin(time * 0.7 + i) * 18) % (h * 0.7);
    ctx.globalAlpha = 0.2 + (i % 5) * 0.08;
    ctx.fillStyle = i % 3 === 0 ? "#ffe1b0" : "#ff8a3c";
    ctx.beginPath();
    ctx.arc(x, y, i % 4 === 0 ? 1.8 : 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function ridge(ctx: CanvasRenderingContext2D, w: number, base: number, color: string, shift: number, amp: number, freq: number): void {
  ctx.beginPath();
  ctx.moveTo(-40, base + 180);
  for (let x = -40; x <= w + 40; x += 18) {
    const jag = Math.sin((x + shift) * freq) * amp + Math.sin((x + shift) * freq * 2.7) * amp * 0.45;
    const tooth = ((x + shift) % 54) < 10 ? -amp * 0.35 : 0;
    ctx.lineTo(x, base + jag + tooth);
  }
  ctx.lineTo(w + 40, base + 180);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function army(ctx: CanvasRenderingContext2D, w: number, base: number, shift: number, time: number): void {
  ctx.fillStyle = "#140910";
  for (let i = 0; i < 48; i++) {
    const x = ((i * 34 - shift * 1.4) % (w + 80)) - 40;
    const h = 16 + (i % 5) * 6;
    const sway = Math.sin(time * 0.7 + i) * 1.5;
    ctx.fillRect(x, base - h, 2, h);
    ctx.beginPath();
    ctx.arc(x + 1 + sway, base - h - 3, 3.2, 0, Math.PI * 2);
    ctx.fill();
    if (i % 2 === 0) {
      ctx.beginPath();
      ctx.moveTo(x + 1, base - h + 2);
      ctx.lineTo(x + 12, base - h - 16);
      ctx.strokeStyle = "#140910";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    if (i % 5 === 0) {
      ctx.fillStyle = "#6a2030";
      ctx.beginPath();
      ctx.moveTo(x + 2, base - h - 2);
      const flap = Math.sin(time * 2 + i) * 3;
      ctx.lineTo(x + 14, base - h + flap);
      ctx.lineTo(x + 2, base - h + 8);
      ctx.fill();
      ctx.fillStyle = "#140910";
    }
  }
}

/** Row of the painted ground tile where its ridge sits on average (see tools/build_ground.py). */
const GROUND_RIDGE = 49;

function drawPaintedGround(ctx: CanvasRenderingContext2D): boolean {
  const img = getSheet("ground");
  if (!img) return false;
  const tw = img.naturalWidth;
  const th = img.naturalHeight;
  const top = GROUND_Y - 4 - GROUND_RIDGE;
  ctx.fillStyle = "#12080c";
  ctx.fillRect(-400, top + th - 2, WORLD_W + 800, 700);
  const start = -400;
  for (let i = 0; start + i * tw < WORLD_W + 400; i++) {
    const x = start + i * tw;
    if (i % 2 === 0) {
      ctx.drawImage(img, x, top, tw + 1, th);
    } else {
      ctx.save();
      ctx.translate(x + tw, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, top, tw + 1, th);
      ctx.restore();
    }
  }
  return true;
}

export function drawGround(ctx: CanvasRenderingContext2D): void {
  if (drawPaintedGround(ctx)) return;
  ctx.beginPath();
  ctx.moveTo(-400, GROUND_Y);
  for (let x = -400; x <= WORLD_W + 400; x += 22) {
    const jag = Math.sin(x * 0.07) * 7 + ((x / 22) % 3) * 4;
    ctx.lineTo(x, GROUND_Y - 4 + jag);
  }
  ctx.lineTo(WORLD_W + 400, GROUND_Y + 420);
  ctx.lineTo(-400, GROUND_Y + 420);
  ctx.closePath();
  const rock = ctx.createLinearGradient(0, GROUND_Y - 10, 0, GROUND_Y + 420);
  rock.addColorStop(0, "#3a221c");
  rock.addColorStop(0.35, "#1a0d10");
  rock.addColorStop(1, "#12080c");
  ctx.fillStyle = rock;
  ctx.fill();
}

export function drawMound(ctx: CanvasRenderingContext2D, a: Archer): void {
  const deck = a.y + 8;
  const edge = [
    [-250, 36],
    [-210, -18],
    [-176, 28],
    [-150, -6],
    [-118, 14],
    [-96, 0],
    [96, 0],
    [124, 16],
    [156, -8],
    [188, 30],
    [220, -16],
    [258, 40],
  ];
  ctx.beginPath();
  ctx.moveTo(a.anchor - 250, GROUND_Y + 48);
  for (const [dx, dy] of edge) ctx.lineTo(a.anchor + dx, dx < -96 || dx > 96 ? deck + 20 + dy : deck);
  ctx.lineTo(a.anchor + 258, GROUND_Y + 260);
  ctx.lineTo(a.anchor - 250, GROUND_Y + 260);
  ctx.closePath();
  const cliff = ctx.createLinearGradient(a.anchor, deck, a.anchor, GROUND_Y);
  cliff.addColorStop(0, "#4a2c24");
  cliff.addColorStop(0.4, "#241116");
  cliff.addColorStop(1, "#10080c");
  ctx.fillStyle = cliff;
  ctx.fill();
  ctx.strokeStyle = "rgba(212, 175, 55, 0.28)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(a.anchor - 96, deck);
  ctx.lineTo(a.anchor + 96, deck);
  ctx.stroke();
}

export function drawChariot(ctx: CanvasRenderingContext2D, a: Archer, time: number): void {
  if (drawChariotRig(ctx, a, time)) return;
  drawChariotFallback(ctx, a, time);
}

function drawChariotFallback(ctx: CanvasRenderingContext2D, a: Archer, time: number): void {
  const x = a.x;
  const y = a.y;
  for (const wx of [-30, 32]) {
    const wy = y + 16;
    ctx.beginPath();
    ctx.arc(x + wx, wy, 15, 0, Math.PI * 2);
    ctx.strokeStyle = "#f0d2a2";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + wx, wy, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#f0d2a2";
    ctx.fill();
    ctx.strokeStyle = "rgba(240, 210, 162, 0.7)";
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) {
      const ang = a.wheel + (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(x + wx, wy);
      ctx.lineTo(x + wx + Math.cos(ang) * 13, wy + Math.sin(ang) * 13);
      ctx.stroke();
    }
  }
  ctx.fillStyle = "#12080d";
  ctx.strokeStyle = a.tint;
  ctx.lineWidth = 1.5;
  round(ctx, x - 50, y - 8, 100, 14, 3);
  ctx.fill();
  ctx.stroke();

  const pole = x + a.facing * 46;
  ctx.strokeStyle = "#d9c097";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x + a.facing * 36, y - 2);
  ctx.lineTo(x + a.facing * 78, y + 2);
  ctx.stroke();

  const hx = x + a.facing * 84;
  const sway = Math.sin(time * 2 + x) * 2;
  ctx.beginPath();
  ctx.moveTo(pole, y);
  ctx.quadraticCurveTo(hx, y - 8, hx + a.facing * 10, y - 20 + sway);
  ctx.quadraticCurveTo(hx + a.facing * 22, y - 30, hx + a.facing * 18, y - 40 + sway);
  ctx.quadraticCurveTo(hx + a.facing * 8, y - 36, hx + a.facing * 6, y - 22);
  ctx.strokeStyle = "#1a0d12";
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = a.tint;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = a.tint;
  ctx.fillRect(x - a.facing * 34, y - 46, 3, 38);
  ctx.beginPath();
  ctx.moveTo(x - a.facing * 31, y - 46);
  const flap = Math.sin(time * 3 + a.x) * 4;
  ctx.lineTo(x - a.facing * 8, y - 38 + flap);
  ctx.lineTo(x - a.facing * 31, y - 28);
  ctx.closePath();
  ctx.globalAlpha = 0.9;
  ctx.fill();
  ctx.globalAlpha = 1;
}

export function drawArcher(ctx: CanvasRenderingContext2D, a: Archer, pose: Pose, time: number): void {
  if (!a.alive && a.ragdoll) {
    const h = SPRITE_HEIGHT;
    if (!drawShatter(ctx, a, warriorColumn(a.warriorId, a.name), h * SPRITE_ASPECT, h, time)) drawRagdoll(ctx, a);
    return;
  }
  if (a.alive) clearShatter(a);
  if (drawWarriorSprite(ctx, a, pose, time)) return;
  const color = "#14080e";
  const trim = a.tint;
  const veiled = a.veil > 0;
  if (veiled) ctx.globalAlpha = 0.35;
  const capeSway = Math.sin(time * 2.4 + a.x) * 8;
  ctx.strokeStyle = color;
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(pose.shoulder.x, pose.shoulder.y);
  ctx.quadraticCurveTo(
    pose.shoulder.x - a.facing * (26 + capeSway),
    pose.chest.y + 10,
    pose.hip.x - a.facing * 14,
    pose.hip.y + 6,
  );
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(pose.hip.x - 12, pose.hip.y - 2);
  ctx.lineTo(pose.hip.x + 12, pose.hip.y - 2);
  ctx.lineTo(pose.hip.x + a.facing * 4, pose.hip.y + 20);
  ctx.closePath();
  ctx.fill();

  ctx.lineWidth = 4.5;
  ctx.strokeStyle = color;
  limb(ctx, pose.hip, pose.kneeL);
  limb(ctx, pose.kneeL, pose.footL);
  limb(ctx, pose.hip, pose.kneeR);
  limb(ctx, pose.kneeR, pose.footR);
  limb(ctx, pose.hip, pose.chest);
  limb(ctx, pose.chest, pose.head);

  ctx.beginPath();
  ctx.arc(pose.head.x, pose.head.y, 12, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = trim;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  drawCrest(ctx, a, pose.head.x, pose.head.y, trim);

  if (a.alive) {
    ctx.fillStyle = trim;
    ctx.fillRect(pose.head.x + a.facing * 3 - 1, pose.head.y - 2, 2, 2);
  }

  limb(ctx, pose.shoulder, pose.bow);
  limb(ctx, pose.shoulder, pose.elbow);
  limb(ctx, pose.elbow, pose.hand);

  const def = ASTRAS[a.selected];
  ctx.strokeStyle = trim;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(pose.tipA.x, pose.tipA.y);
  ctx.quadraticCurveTo(pose.bowCtrl.x, pose.bowCtrl.y, pose.tipB.x, pose.tipB.y);
  ctx.stroke();

  ctx.strokeStyle = def.glow;
  ctx.shadowColor = def.glow;
  ctx.shadowBlur = a.drawing ? 16 : 8;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(pose.tipA.x, pose.tipA.y);
  ctx.lineTo(pose.hand.x, pose.hand.y);
  ctx.lineTo(pose.tipB.x, pose.tipB.y);
  ctx.stroke();
  ctx.shadowBlur = 0;

  if (a.aura > 0) {
    ctx.globalAlpha = Math.min(1, a.aura);
    drawMandala(ctx, pose.chest.x, pose.chest.y, 46 + (1 - a.aura) * 20, time * 2, a.aura);
    ctx.globalAlpha = 1;
  }

  if (a.burn > 0) {
    ctx.fillStyle = "rgba(255, 120, 40, 0.35)";
    ctx.beginPath();
    ctx.arc(pose.chest.x, pose.chest.y, 18, 0, Math.PI * 2);
    ctx.fill();
  }
  if (a.poison > 0) {
    ctx.fillStyle = "rgba(90, 220, 70, 0.28)";
    ctx.beginPath();
    ctx.arc(pose.chest.x, pose.chest.y + 6, 16, 0, Math.PI * 2);
    ctx.fill();
  }
  if (a.warriorId === "karna") {
    ctx.strokeStyle = "#ffc14d";
    ctx.lineWidth = 2;
    ctx.strokeRect(pose.chest.x - 8, pose.chest.y - 6, 16, 18);
  }
  ctx.globalAlpha = 1;
  if (veiled) {
    ctx.fillStyle = "rgba(210, 220, 235, 0.35)";
    ctx.beginPath();
    ctx.ellipse(pose.chest.x, pose.chest.y, 28, 16, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

const SPRITE_HEIGHT = 188;
/** Width of a warrior's sheet cell relative to its drawn height. */
const SPRITE_ASPECT = 0.46;

function drawWarriorSprite(ctx: CanvasRenderingContext2D, a: Archer, pose: Pose, time: number): boolean {
  const column = warriorColumn(a.warriorId, a.name);
  const height = SPRITE_HEIGHT;
  const width = height * SPRITE_ASPECT;
  const col = bowColumn(a.warriorId, a.bowId);
  const brace = bowBraceHeight(col);
  let drew = false;
  let usedPartsRig = false;
  if (hasPartsRig(a.warriorId, a.name)) {
    ctx.save();
    if (a.veil > 0) ctx.globalAlpha = 0.38;
    drew = drawPartsRig(ctx, a, pose, time, getClothWind(), brace);
    usedPartsRig = drew;
    ctx.restore();
  }
  if (!drew) {
  ctx.save();
  if (a.veil > 0) ctx.globalAlpha = 0.38;
  ctx.translate(a.x, a.y + Math.sin(time * 2.2 + a.x) * 1.2);
  if (a.facing < 0) ctx.scale(-1, 1);
  const delta = Math.max(-0.4, Math.min(0.45, a.aimAngle - restAngle(a.facing)));
  ctx.rotate(a.facing < 0 ? -delta : delta);
  // Physics-driven mesh first; if the sheet is missing fall back to the rigid, clipped slice.
  drew = drawSoftSprite(ctx, a, column, width, height, time);
  if (!drew) {
    ctx.beginPath();
    ctx.rect(-width * 0.55, -height * 0.86, width * 0.72, height);
    ctx.clip();
    drew = drawSlice(ctx, "warriors", column, 0, 4, 1, -width / 2, -height * 0.82, width, height);
  }
  ctx.restore();
  }
  if (!drew) return false;

  const skel = usedPartsRig && isStickmanSkeletonEnabled() ? getLastSkeletonPose(a.side) : null;
  ctx.save();
  if (skel) {
    ctx.translate(skel.bow.grip.x, skel.bow.grip.y);
    ctx.rotate(skel.bow.aimAngle);
    drawBowRig(ctx, a, col, ASTRAS[a.selected].glow, time, {
      pullDist: skel.bow.pullDist,
      stringLocked: skel.bow.stringLocked,
      anchorAtPivot: true,
    });
    if (skel.bow.showArrow) {
      drawSlice(ctx, "astras", 0, arrowRow(a.selected), 1, 6, -(brace + skel.bow.pullDist) - 6, -8, 72, 16);
    }
  } else {
    ctx.translate(pose.bow.x, pose.bow.y);
    ctx.rotate(a.aimAngle);
    drawBowRig(ctx, a, col, ASTRAS[a.selected].glow, time);
    if (a.drawing) {
      const pull = 16 + a.aimPower * 28;
      drawSlice(ctx, "astras", 0, arrowRow(a.selected), 1, 6, -pull - 20, -8, 72, 16);
    }
  }
  ctx.restore();

  if (a.aura > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, a.aura);
    drawMandala(ctx, pose.chest.x, pose.chest.y, 54, time * 2, a.aura);
    ctx.restore();
  }
  if (a.veil > 0) {
    ctx.fillStyle = "rgba(210, 220, 235, 0.28)";
    ctx.beginPath();
    ctx.ellipse(pose.chest.x, pose.chest.y - 10, 36, 48, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const fxChest = skel ? skel.joints.chest : pose.chest;
  const fxHead = skel ? skel.joints.head : pose.head;
  if (a.hitFlash > 0) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const alpha = Math.min(0.26, a.hitFlash * 2.1);
    const grad = ctx.createRadialGradient(fxChest.x, fxChest.y - 4, 4, fxChest.x, fxChest.y - 4, 36);
    grad.addColorStop(0, `rgba(255, 246, 224, ${alpha})`);
    grad.addColorStop(0.55, `rgba(255, 214, 150, ${alpha * 0.42})`);
    grad.addColorStop(1, "rgba(255, 214, 150, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(fxChest.x, fxChest.y - 4, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  if (a.stun > 0) {
    ctx.save();
    ctx.strokeStyle = "#ead8ff";
    ctx.fillStyle = "#ffe58a";
    for (let i = 0; i < 3; i++) {
      const ang = time * 4.5 + (i * Math.PI * 2) / 3;
      const sx = fxHead.x + Math.cos(ang) * 18;
      const sy = fxHead.y - 18 + Math.sin(ang) * 6;
      ctx.beginPath();
      ctx.arc(sx, sy, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  if (a.bowed) {
    ctx.save();
    ctx.strokeStyle = "rgba(215, 196, 255, 0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(fxChest.x, fxChest.y - 4, 42 + Math.sin(time * 5) * 3, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  return true;
}

function drawCrest(ctx: CanvasRenderingContext2D, a: Archer, x: number, y: number, trim: string): void {
  ctx.strokeStyle = trim;
  ctx.fillStyle = trim;
  ctx.lineWidth = 2;
  if (a.warriorId === "ekalavya") {
    ctx.beginPath();
    ctx.moveTo(x - 12, y - 2);
    ctx.lineTo(x + 12, y - 6);
    ctx.stroke();
    return;
  }
  if (a.warriorId === "bhishma") {
    ctx.beginPath();
    ctx.moveTo(x, y - 8);
    ctx.lineTo(x, y - 28);
    ctx.stroke();
  }
  if (a.warriorId === "ashwatthama") {
    ctx.beginPath();
    ctx.arc(x + a.facing * 2, y - 8, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  const tall = a.warriorId === "bhishma" ? 8 : 0;
  ctx.beginPath();
  ctx.moveTo(x - 11, y - 4);
  ctx.lineTo(x - 7, y - 18 - tall);
  ctx.lineTo(x - 1, y - 8);
  ctx.lineTo(x + 5, y - 20 - tall);
  ctx.lineTo(x + 12, y - 4);
  ctx.stroke();
}

function drawRagdoll(ctx: CanvasRenderingContext2D, a: Archer): void {
  const parts = a.ragdoll;
  if (!parts || parts.length < 9) return;
  const [head, chest, hip, hand, elbow, kneeL, footL, kneeR, footR] = parts;
  const bones: [typeof head, typeof head][] = [
    [head, chest],
    [chest, hip],
    [chest, elbow],
    [elbow, hand],
    [hip, kneeL],
    [kneeL, footL],
    [hip, kneeR],
    [kneeR, footR],
  ];
  ctx.strokeStyle = "#14080e";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  for (const [p, q] of bones) {
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
  }
  ctx.fillStyle = "#14080e";
  ctx.beginPath();
  ctx.arc(head.x, head.y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = a.tint;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

export function drawMandala(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, alpha: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = 0.85 * alpha;
  ctx.strokeStyle = "#f6e2a8";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.ellipse(r * 0.62, 0, r * 0.22, r * 0.1, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.rotate(-rot);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = "#fff4c8";
  ctx.font = "16px Palatino Linotype, Palatino, serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("ॐ", 0, 1);
  ctx.restore();
}

export function drawZone(ctx: CanvasRenderingContext2D, z: FireZone, time: number): void {
  const a = Math.max(0, z.life / z.max);
  const grd = ctx.createRadialGradient(z.x, z.y, 4, z.x, z.y, z.r);
  grd.addColorStop(0, `rgba(255, 210, 90, ${0.7 * a})`);
  grd.addColorStop(0.45, `rgba(255, 80, 20, ${0.45 * a})`);
  grd.addColorStop(1, "rgba(120, 20, 0, 0)");
  ctx.fillStyle = grd;
  ctx.beginPath();
  ctx.ellipse(z.x, z.y, z.r, z.r * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(255, 170, 60, ${0.8 * a})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const ox = Math.sin(time * 5 + i * 1.7) * z.r * 0.45;
    const h = 10 + Math.sin(time * 9 + i) * 6;
    ctx.beginPath();
    ctx.moveTo(z.x + ox - 4, z.y);
    ctx.quadraticCurveTo(z.x + ox, z.y - h, z.x + ox + 4, z.y);
    ctx.stroke();
  }
}

export function drawDecal(ctx: CanvasRenderingContext2D, d: Decal): void {
  const a = Math.min(1, d.life);
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.angle);
  ctx.globalAlpha = Math.min(1, a);
  ctx.strokeStyle = d.color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(8, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(2, -3);
  ctx.lineTo(2, 3);
  ctx.closePath();
  ctx.fillStyle = d.color;
  ctx.fill();
  ctx.restore();
}

export function drawCosmicBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  intensity: number,
  accent: string,
  time: number,
): void {
  if (intensity <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = Math.min(0.86, intensity * 0.82);
  ctx.fillStyle = "#060312";
  ctx.fillRect(0, 0, w, h);

  // Subtle nebula band tinted by the supreme astra.
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = intensity * 0.26;
  const g = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.45, Math.max(w, h) * 0.65);
  g.addColorStop(0, accent);
  g.addColorStop(0.55, "rgba(40, 22, 90, 0.45)");
  g.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Cosmic starfield & radial warp streaks.
  ctx.globalAlpha = intensity * 0.8;
  for (let i = 0; i < 64; i++) {
    const sx = ((i * 197 + time * (24 + (i % 5) * 14)) % (w + 40)) - 20;
    const sy = (i * 89 + Math.sin(time + i) * 6) % h;
    const r = i % 7 === 0 ? 2.2 : 1.1;
    ctx.fillStyle = i % 5 === 0 ? accent : "#f6f0ff";
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.2;
  ctx.globalAlpha = intensity * 0.22;
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2 + time * 0.15;
    const r0 = Math.min(w, h) * 0.28;
    const r1 = Math.max(w, h) * 0.72;
    ctx.beginPath();
    ctx.moveTo(w / 2 + Math.cos(ang) * r0, h / 2 + Math.sin(ang) * r0);
    ctx.lineTo(w / 2 + Math.cos(ang) * r1, h / 2 + Math.sin(ang) * r1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSupremeProjectile(ctx: CanvasRenderingContext2D, p: Projectile, time: number): boolean {
  const id = p.astra;
  if (
    id !== "brahma" &&
    id !== "pashupata" &&
    id !== "vajra" &&
    id !== "narayana" &&
    id !== "vasavi" &&
    id !== "vaishnava" &&
    id !== "brahmashira"
  ) {
    return false;
  }
  if (id === "narayana" && p.disc) {
    // Luminous spinning Sudarshana-style celestial disc.
    ctx.save();
    ctx.rotate(time * 18 + p.id);
    ctx.strokeStyle = "#f4eeff";
    ctx.fillStyle = "#d7c4ff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(9, -2);
      ctx.lineTo(15, 0);
      ctx.lineTo(9, 2);
      ctx.fill();
    }
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return true;
  }

  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  if (id === "brahma") {
    // Blazing golden-white solar warhead + concentric sacred halo rings.
    const grad = ctx.createLinearGradient(-72, 0, 34, 0);
    grad.addColorStop(0, "rgba(255, 224, 130, 0)");
    grad.addColorStop(0.55, "rgba(255, 238, 175, 0.85)");
    grad.addColorStop(1, "#ffffff");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(34, 0);
    ctx.lineTo(-68, -15);
    ctx.lineTo(-50, 0);
    ctx.lineTo(-68, 15);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#ffe596";
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const rx = -12 - i * 18;
      const ry = 14 + i * 5 + Math.sin(time * 16 + i) * 2;
      ctx.beginPath();
      ctx.ellipse(rx, 0, 5, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(16, 0, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === "pashupata") {
    // Violet-indigo & ash-white Trishula flame spear + dark-cosmic rings.
    const grad = ctx.createLinearGradient(-78, 0, 38, 0);
    grad.addColorStop(0, "rgba(130, 60, 255, 0)");
    grad.addColorStop(0.5, "rgba(197, 140, 255, 0.9)");
    grad.addColorStop(1, "#ffffff");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(38, 0);
    ctx.lineTo(-74, -18);
    ctx.lineTo(-48, 0);
    ctx.lineTo(-74, 18);
    ctx.closePath();
    ctx.fill();
    // Glowing Trishula prongs at the tip.
    ctx.strokeStyle = "#f5e6ff";
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-22, 0);
    ctx.lineTo(36, 0);
    ctx.moveTo(6, 0);
    ctx.quadraticCurveTo(18, -14, 30, -10);
    ctx.moveTo(6, 0);
    ctx.quadraticCurveTo(18, 14, 30, 10);
    ctx.stroke();
    ctx.strokeStyle = "#c58cff";
    ctx.lineWidth = 1.8;
    for (let i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.ellipse(-10 - i * 22, 0, 6, 18 + i * 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (id === "vajra") {
    // Crackling sapphire-white thunderbolt spear + Mach shock cones.
    ctx.strokeStyle = "#8fd4ff";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-58, 0);
    ctx.lineTo(30, 0);
    ctx.stroke();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-48, 0);
    for (let i = 0; i < 6; i++) {
      const lx = -40 + i * 12;
      const ly = Math.sin(time * 60 + i * 2.3) * 6;
      ctx.lineTo(lx, ly);
    }
    ctx.lineTo(32, 0);
    ctx.stroke();
    ctx.strokeStyle = "rgba(170, 225, 255, 0.75)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(14, -16);
    ctx.lineTo(32, 0);
    ctx.lineTo(14, 16);
    ctx.stroke();
  } else if (id === "narayana") {
    // Pre-burst golden-violet chakra orb.
    ctx.strokeStyle = "#f4eeff";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 16 + Math.sin(time * 20) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ffe596";
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === "vasavi") {
    // Indra's infallible golden-crimson celestial javelin with blazing wings.
    const grad = ctx.createLinearGradient(-74, 0, 38, 0);
    grad.addColorStop(0, "rgba(255, 110, 40, 0)");
    grad.addColorStop(0.55, "rgba(255, 180, 72, 0.92)");
    grad.addColorStop(1, "#ffffff");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(38, 0);
    ctx.lineTo(-70, -10);
    ctx.lineTo(-54, 0);
    ctx.lineTo(-70, 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#fff2cc";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(10, -18);
    ctx.lineTo(38, 0);
    ctx.lineTo(10, 18);
    ctx.stroke();
  } else if (id === "vaishnava") {
    // Vishnu's radiant golden-azure cosmic warhead + rotating chakra halo.
    const grad = ctx.createLinearGradient(-76, 0, 36, 0);
    grad.addColorStop(0, "rgba(90, 180, 255, 0)");
    grad.addColorStop(0.55, "rgba(140, 215, 255, 0.9)");
    grad.addColorStop(1, "#ffffff");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(36, 0);
    ctx.lineTo(-72, -16);
    ctx.lineTo(-50, 0);
    ctx.lineTo(-72, 16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#ffe596";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(4, 0, 16 + Math.sin(time * 18) * 2, 0, Math.PI * 2);
    ctx.stroke();
  } else if (id === "brahmashira") {
    // Four-headed blazing solar-gold warhead with twin mandala rings.
    const grad = ctx.createLinearGradient(-84, 0, 40, 0);
    grad.addColorStop(0, "rgba(255, 180, 50, 0)");
    grad.addColorStop(0.5, "rgba(255, 228, 122, 0.95)");
    grad.addColorStop(1, "#ffffff");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(40, 0);
    ctx.lineTo(-80, -22);
    ctx.lineTo(-56, 0);
    ctx.lineTo(-80, 22);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "#fff6c8";
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.ellipse(-6 - i * 16, 0, 6, 16 + i * 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
  return true;
}

export function drawProjectile(ctx: CanvasRenderingContext2D, p: Projectile, time: number): void {
  const def = ASTRAS[p.astra];
  const cap = p.capability ?? 1;
  if (p.trail.length > 1) {
    ctx.beginPath();
    ctx.moveTo(p.trail[0].x, p.trail[0].y);
    for (const t of p.trail) ctx.lineTo(t.x, t.y);
    ctx.strokeStyle = def.glow;
    ctx.globalAlpha = (0.35 + 0.3 * cap);
    ctx.lineWidth = (p.astra === "brahma" || p.astra === "pashupata" ? 10 : p.astra === "vajra" ? 6 : p.astra === "vayu" ? 4 : 2) * (0.65 + 0.35 * cap);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.save();
  ctx.translate(p.x, p.y);
  if (p.phantom) ctx.globalAlpha = 0.45;
  else if (cap < 0.99) ctx.globalAlpha = 0.55 + 0.45 * cap;
  const ang = Math.atan2(p.vy, p.vx);
  ctx.rotate(ang);
  if (cap < 0.99) {
    const s = 0.72 + 0.28 * cap;
    ctx.scale(s, s);
  }
  if (drawSupremeProjectile(ctx, p, time)) {
    ctx.restore();
    return;
  }
  if (drawSpecialProjectile(ctx, p)) {
    ctx.restore();
    return;
  }
  if (!p.disc && p.astra !== "narayana" && p.astra !== "garuda" && p.astra !== "parvata" && p.astra !== "sammohana") {
    if (drawArrowRig(ctx, p, time)) {
      ctx.restore();
      return;
    }
  }
  ctx.shadowColor = def.glow;
  ctx.shadowBlur = p.astra === "brahma" ? 28 : 12;
  if (p.astra === "naga") {
    ctx.rotate(-ang);
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const px = -i * 5;
      const py = Math.sin(time * 14 + i) * 4;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = def.glow;
    ctx.beginPath();
    ctx.arc(4, 0, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.astra === "garuda") {
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-10, -10);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-10, 10);
    ctx.closePath();
    ctx.fill();
  } else if (p.astra === "brahma") {
    ctx.fillStyle = "#fffaf0";
    ctx.fillRect(-28, -5, 46, 10);
    ctx.fillStyle = def.glow;
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(8, -8);
    ctx.lineTo(8, 8);
    ctx.closePath();
    ctx.fill();
  } else if (p.astra === "varuna") {
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.astra === "vajra" || p.astra === "surya") {
    ctx.fillStyle = def.glow;
    ctx.fillRect(-18, p.astra === "surya" ? -4 : -2, 32, p.astra === "surya" ? 8 : 4);
  } else if (p.astra === "narayana" || p.disc) {
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, p.disc ? 7 : 5, 0, Math.PI * 2);
    ctx.stroke();
  } else if (p.astra === "parvata") {
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.astra === "sammohana" || p.astra === "parjanya") {
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (p.astra === "agni" || p.astra === "bhargava") {
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-12, -5);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, 5);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(8, 0);
    ctx.stroke();
    ctx.fillStyle = def.glow;
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(6, -3.5);
    ctx.lineTo(6, 3.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.shadowBlur = 0;
}

export function drawTrajectory(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[], color: string): void {
  if (pts.length < 2) return;
  ctx.save();
  ctx.setLineDash([1.5, 8]);
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.8;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
  ctx.restore();
}

export function drawRing(ctx: CanvasRenderingContext2D, ring: Ring): void {
  const t = 1 - ring.life / ring.max;
  if (ring.fx && drawEffect(ctx, ring.fx.row, t, ring.x, ring.y, ring.fx.size, ring.fx)) {
    if (ring.fx.sheet) return;
    ctx.globalAlpha = Math.max(0, ring.life / ring.max) * 0.5;
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, ring.r * (0.3 + t), 0, Math.PI * 2);
    ctx.strokeStyle = ring.color;
    ctx.lineWidth = Math.max(1, ring.width * 0.5);
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }
  ctx.beginPath();
  ctx.arc(ring.x, ring.y, ring.r * (0.3 + t), 0, Math.PI * 2);
  ctx.strokeStyle = ring.color;
  ctx.globalAlpha = Math.max(0, ring.life / ring.max);
  ctx.lineWidth = ring.width;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

/** Damage numbers pop in large, settle, then fade; heavier wounds are drawn bigger and outlined for legibility. */
export function drawFloater(ctx: CanvasRenderingContext2D, f: Floater): void {
  const t = Math.max(0, f.life / f.max);
  const age = 1 - t;
  const pop = age < 0.14 ? 1 + (1 - age / 0.14) * 0.55 : 1;
  const size = (f.size ?? (f.crit ? 22 : 16)) * pop;
  ctx.save();
  ctx.globalAlpha = Math.min(1, t * 2.2);
  ctx.font = `${f.crit ? 800 : 700} ${size.toFixed(1)}px Palatino Linotype, Palatino, Georgia, serif`;
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.lineWidth = f.crit ? 4 : 3;
  ctx.strokeStyle = "rgba(20, 8, 4, 0.78)";
  ctx.strokeText(f.text, f.x, f.y);
  ctx.fillStyle = f.color;
  ctx.fillText(f.text, f.x, f.y);
  ctx.restore();
}

/** Thin lines radiating from a point, used for the flash of a clash or a heavy blow. */
export function drawRays(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  count: number,
  inner: number,
  outer: number,
  seed: number,
  color: string,
  alpha: number,
  width: number,
): void {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const ang = seed + (i / count) * Math.PI * 2 + Math.sin(i * 12.9898 + seed) * 0.12;
    const len = outer * (0.55 + 0.45 * Math.abs(Math.sin(i * 78.233 + seed * 3)));
    ctx.lineWidth = width * (i % 3 === 0 ? 1.6 : 1);
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang) * inner, y + Math.sin(ang) * inner);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawAimReadout(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  deg: number,
  power: number,
): void {
  ctx.save();
  ctx.font = "600 13px Palatino Linotype, Palatino, Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255, 244, 220, 0.95)";
  ctx.fillText(`${Math.round(deg)}°  ·  ${Math.round(power * 100)}%`, x, y - 20);
  // Subtle dark track behind the gold power arc so it reads crisply above the warrior's crown.
  ctx.strokeStyle = "rgba(20, 14, 10, 0.45)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(240, 215, 140, 0.88)";
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(x, y, 13, -Math.PI / 2, -Math.PI / 2 + power * Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function limb(ctx: CanvasRenderingContext2D, a: { x: number; y: number }, b: { x: number; y: number }): void {
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function astraIcon(ctx: CanvasRenderingContext2D, id: AstraId, x: number, y: number): void {
  const c = ASTRAS[id].color;
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = c;
  ctx.fillStyle = c;
  ctx.lineWidth = 1.6;
  if (id === "basic") {
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(6, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(3, -3);
    ctx.lineTo(3, 3);
    ctx.closePath();
    ctx.fill();
  } else if (id === "agni") {
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.quadraticCurveTo(8, 0, 0, -8);
    ctx.quadraticCurveTo(-2, -2, 0, 8);
    ctx.fill();
  } else if (id === "varuna") {
    ctx.beginPath();
    ctx.ellipse(0, 1, 7, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === "vayu") {
    for (const yy of [-4, 0, 4]) {
      ctx.beginPath();
      ctx.moveTo(-8, yy);
      ctx.quadraticCurveTo(0, yy - 3, 8, yy);
      ctx.stroke();
    }
  } else if (id === "naga") {
    ctx.beginPath();
    ctx.moveTo(-8, 4);
    ctx.quadraticCurveTo(-2, -6, 4, 0);
    ctx.quadraticCurveTo(8, 4, 7, -4);
    ctx.stroke();
  } else if (id === "garuda") {
    ctx.beginPath();
    ctx.moveTo(8, 0);
    ctx.lineTo(-6, -6);
    ctx.lineTo(-2, 0);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
  } else if (id === "parjanya") {
    ctx.beginPath();
    ctx.arc(0, -2, 6, Math.PI, 0);
    ctx.stroke();
  } else if (id === "parvata") {
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === "sammohana") {
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 4, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (id === "twashtra") {
    for (const dx of [-5, 0, 5]) {
      ctx.beginPath();
      ctx.moveTo(dx - 2, 4);
      ctx.lineTo(dx + 2, -5);
      ctx.stroke();
    }
  } else if (id === "vajra") {
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(3, -1);
    ctx.lineTo(0, 8);
    ctx.lineTo(-3, -1);
    ctx.closePath();
    ctx.fill();
  } else if (id === "surya") {
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (id === "bhargava") {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(-6, -4 + i * 4);
      ctx.lineTo(7, -4 + i * 4);
      ctx.stroke();
    }
  } else if (id === "narayana") {
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.stroke();
  } else if (id === "indra") {
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-6 + i * 4, -6);
      ctx.lineTo(i * 3, 7);
      ctx.stroke();
    }
  } else if (id === "pashupata") {
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, -8);
    ctx.moveTo(-6, -4);
    ctx.quadraticCurveTo(-5, 1, 0, 1);
    ctx.quadraticCurveTo(5, 1, 6, -4);
    ctx.stroke();
  } else if (id === "somastra") {
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0.4, Math.PI * 1.7);
    ctx.stroke();
  } else if (id === "shabdavedhi") {
    for (const r of [3, 6, 9]) {
      ctx.beginPath();
      ctx.arc(-4, 0, r, -0.7, 0.7);
      ctx.stroke();
    }
  } else if (id === "nagapasha") {
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.moveTo(-6, 5);
    ctx.lineTo(6, -5);
    ctx.stroke();
  } else if (id === "vasavi") {
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(8, 0);
    ctx.moveTo(3, -5);
    ctx.lineTo(8, 0);
    ctx.lineTo(3, 5);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
