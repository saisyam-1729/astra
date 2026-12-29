import { ASTRA_ORDER, ASTRAS } from "../astras/catalog";
import {
  SANDBOX_ALLOWED,
  astraRule,
  astraUnlocked,
  profile,
  progressFraction,
  sealedHint,
  warriorRule,
  warriorUnlocked,
} from "../progression/profile";
import { WARRIOR_ORDER, WARRIORS } from "../progression/warriors";
import { BOWS } from "../progression/bows";
import type { AstraId, Hotspot, Mode, WarriorId } from "../engine/types";
import { DIFFICULTIES } from "../ai/roster";
import { drawArrowGlyph, drawAstraMedallion, drawWarriorMedallion } from "../render/assets";
import { astraIcon } from "../render/world";

const DISPLAY = "Cinzel, Palatino Linotype, Palatino, serif";
const FONT = "Inter, Segoe UI, sans-serif";

function round(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function button(ctx: CanvasRenderingContext2D, spots: Hotspot[], id: string, x: number, y: number, w: number, h: number, label: string, hot = false): void {
  spots.push({ id, x, y, w, h });
  ctx.fillStyle = hot ? "rgba(240, 215, 140, 0.2)" : "rgba(10, 5, 12, 0.62)";
  ctx.strokeStyle = "#f0d78c";
  ctx.lineWidth = 1.5;
  round(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f8edd4";
  ctx.font = `600 14px ${DISPLAY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textBaseline = "alphabetic";
}

export function drawAshram(ctx: CanvasRenderingContext2D, w: number, h: number, tab: "warriors" | "astras", page: number): Hotspot[] {
  const spots: Hotspot[] = [];
  const data = profile();
  ctx.fillStyle = "rgba(6, 3, 10, 0.78)";
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = "#f6e2a8";
  ctx.font = `700 36px ${DISPLAY}`;
  ctx.fillText("Ashram", w / 2, 54);
  ctx.font = `14px ${FONT}`;
  ctx.fillStyle = "#f0d8c0";
  ctx.fillText(
    `Tapasya ${Math.floor(data.tapasyaXP)}   ·   Wins ${data.battlesWon}   ·   Play ${formatMinutes(data.totalPlaytimeSeconds)}   ·   Clashes ${data.astraClashes}`,
    w / 2,
    80,
  );
  button(ctx, spots, "ashram-warriors", w / 2 - 330, 98, 108, 40, "Warriors", tab === "warriors");
  button(ctx, spots, "ashram-astras", w / 2 - 216, 98, 108, 40, "Astras", tab === "astras");
  button(ctx, spots, "ashram-treasury", w / 2 - 102, 98, 108, 40, "Treasury");
  button(ctx, spots, "ashram-saves", w / 2 + 12, 98, 96, 40, "Saves");
  button(ctx, spots, "ashram-chronicle", w / 2 + 114, 98, 128, 40, "Chronicle");

  const items = tab === "warriors" ? WARRIOR_ORDER : ASTRA_ORDER.filter((id) => id !== "basic");
  const pageSize = 4;
  const pages = Math.max(1, Math.ceil(items.length / pageSize));
  const safePage = Math.max(0, Math.min(page, pages - 1));
  const compact = h < 640;
  const by = compact ? h - 52 : h - 78;
  const slice = items.slice(safePage * pageSize, safePage * pageSize + pageSize);
  slice.forEach((id, i) => {
    const y = (compact ? 148 : 160) + i * (compact ? 86 : 92);
    if (tab === "warriors") drawWarriorCard(ctx, spots, id as WarriorId, 48, y, w - 96);
    else drawAstraCard(ctx, spots, id as AstraId, 48, y, w - 96);
  });
  if (pages > 1) {
    button(ctx, spots, "ashram-prev", w / 2 - 180, by, 80, 36, "Prev");
    button(ctx, spots, "ashram-next", w / 2 + 100, by, 80, 36, "Next");
    ctx.fillStyle = "#f6e2a8";
    ctx.font = `14px ${FONT}`;
    ctx.fillText(`${safePage + 1} / ${pages}`, w / 2, by + 24);
  }
  button(ctx, spots, "ashram-back", 28, by, 120, 36, "Return");
  if (SANDBOX_ALLOWED) button(ctx, spots, "ashram-sandbox", w - 250, by, 220, 36, data.sandbox ? "Sandbox: On (dev)" : "Unlock All (dev)");
  return spots;
}

function drawWarriorCard(ctx: CanvasRenderingContext2D, spots: Hotspot[], id: WarriorId, x: number, y: number, w: number): void {
  const data = profile();
  const warrior = WARRIORS[id];
  const rule = warriorRule(id);
  const open = warriorUnlocked(id);
  const equipped = data.selectedWarrior === id;
  ctx.fillStyle = "rgba(12, 6, 14, 0.88)";
  ctx.strokeStyle = equipped ? warrior.tint : "rgba(240,215,140,0.45)";
  round(ctx, x, y, w, 82, 8);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = "left";
  if (open) drawWarriorMedallion(ctx, id, warrior.name, x + 28, y + 40, 18);
  else sealMark(ctx, x + 28, y + 40);
  ctx.fillStyle = open ? "#f8edd4" : "rgba(248,237,212,0.55)";
  ctx.font = `700 18px ${DISPLAY}`;
  ctx.fillText(open ? warrior.name : "???", x + 56, y + 28);
  ctx.font = `13px ${FONT}`;
  ctx.fillStyle = open ? warrior.tint : "rgba(212,175,55,0.7)";
  ctx.fillText(open ? `${warrior.passive}  ·  ${warrior.bow}  ·  ${warrior.hp} HP` : "A sealed warrior", x + 56, y + 48);
  ctx.fillStyle = "rgba(243,230,212,0.8)";
  ctx.fillText(open ? warrior.blurb : sealedHint(rule), x + 56, y + 68);
  bar(ctx, x + w * 0.48, y + 16, Math.min(180, w * 0.22), progressFraction(rule, data), open);
  if (open) button(ctx, spots, `ashram-w-${id}`, x + w - 150, y + 22, 130, 36, equipped ? "Chosen" : "Choose", equipped);
  else if (rule.xp > 0 && data.tapasyaXP >= rule.xp) button(ctx, spots, `ashram-buy-w-${id}`, x + w - 166, y + 22, 146, 36, `Awaken · ${rule.xp}`, true);
  else button(ctx, spots, `ashram-sealed-w-${id}`, x + w - 150, y + 22, 130, 36, rule.xp > 0 ? `${rule.xp} XP` : "Sealed");
}

function drawAstraCard(ctx: CanvasRenderingContext2D, spots: Hotspot[], id: AstraId, x: number, y: number, w: number): void {
  const data = profile();
  const astra = ASTRAS[id];
  const rule = astraRule(id);
  const open = astraUnlocked(id);
  ctx.fillStyle = "rgba(12, 6, 14, 0.88)";
  ctx.strokeStyle = open ? astra.glow : "rgba(240,215,140,0.35)";
  round(ctx, x, y, w, 82, 8);
  ctx.fill();
  ctx.stroke();
  if (open) {
    if (!drawAstraMedallion(ctx, id, x + 36, y + 41, 52) && !drawArrowGlyph(ctx, id, x + 36, y + 36, 56, 18)) astraIcon(ctx, id, x + 36, y + 36);
  } else sealMark(ctx, x + 36, y + 36);
  ctx.textAlign = "left";
  ctx.fillStyle = open ? "#f8edd4" : "rgba(248,237,212,0.55)";
  ctx.font = `700 18px ${DISPLAY}`;
  ctx.fillText(open ? `${astra.name}  ·  ${astra.cost} Tapas` : "???", x + 70, y + 30);
  ctx.font = `13px ${FONT}`;
  ctx.fillStyle = "rgba(243,230,212,0.8)";
  ctx.fillText(open ? astra.blurb : sealedHint(rule), x + 70, y + 54);
  bar(ctx, x + w * 0.5, y + 62, Math.min(160, w * 0.18), progressFraction(rule, data), open);
  if (!open) {
    if (rule.xp > 0 && data.tapasyaXP >= rule.xp) button(ctx, spots, `ashram-buy-a-${id}`, x + w - 166, y + 22, 146, 36, `Awaken · ${rule.xp}`, true);
    else button(ctx, spots, `ashram-sealed-a-${id}`, x + w - 150, y + 22, 130, 36, rule.xp > 0 ? `${rule.xp} XP` : "Sealed");
  } else {
    ctx.fillStyle = astra.color;
    ctx.font = `13px ${FONT}`;
    ctx.textAlign = "right";
    ctx.fillText("Unlocked", x + w - 16, y + 46);
  }
}

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, t: number, done: boolean): void {
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  round(ctx, x, y, w, 8, 3);
  ctx.fill();
  ctx.fillStyle = done ? "#e6c15a" : "#a84832";
  round(ctx, x, y, Math.max(0, w * t), 8, 3);
  ctx.fill();
}

export function drawLoadout(ctx: CanvasRenderingContext2D, w: number, h: number, slot: number, modeLabel: string, mode: Mode): Hotspot[] {
  const spots: Hotspot[] = [];
  const data = profile();
  ctx.fillStyle = "rgba(6, 3, 10, 0.8)";
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = "#f6e2a8";
  ctx.font = `700 32px ${DISPLAY}`;
  ctx.fillText("Before the Bow", w / 2, 46);
  ctx.font = `14px ${FONT}`;
  ctx.fillStyle = "#f0d8c0";
  ctx.fillText(`${modeLabel}  ·  Choose a warrior, then fill up to five astra slots. Sadharan Bana is always yours.`, w / 2, 70);

  const cols = Math.max(2, Math.floor((w - 40) / 150));
  WARRIOR_ORDER.forEach((id, i) => {
    const open = warriorUnlocked(id);
    const bw = Math.min(148, (w - 48) / cols - 8);
    const x = 24 + (i % cols) * (bw + 8);
    const y = 88 + Math.floor(i / cols) * 48;
    const warrior = WARRIORS[id];
    spots.push({ id: open ? `loadout-w-${id}` : `loadout-locked-${id}`, x, y, w: bw, h: 40 });
    const chosen = data.selectedWarrior === id;
    ctx.fillStyle = chosen ? "rgba(240,215,140,0.22)" : "rgba(10,5,12,0.7)";
    ctx.strokeStyle = chosen ? warrior.tint : "rgba(240,215,140,0.4)";
    ctx.globalAlpha = open ? 1 : 0.4;
    round(ctx, x, y, bw, 40, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f8edd4";
    ctx.font = `600 13px ${DISPLAY}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(open ? warrior.name : "???", x + bw / 2, y + 20);
    ctx.textBaseline = "alphabetic";
    ctx.globalAlpha = 1;
  });

  const slotsY = 88 + Math.ceil(WARRIOR_ORDER.length / cols) * 48 + 16;
  ctx.textAlign = "left";
  ctx.fillStyle = "#f6e2a8";
  ctx.font = `600 16px ${FONT}`;
  ctx.fillText("Hotbar  1 – 5", 28, slotsY);
  for (let i = 0; i < 5; i++) {
    const id = data.equippedLoadout[i];
    const x = 28 + i * 150;
    const y = slotsY + 12;
    spots.push({ id: `loadout-slot-${i}`, x, y, w: 140, h: 64 });
    ctx.fillStyle = slot === i ? "rgba(240,215,140,0.2)" : "rgba(10,5,12,0.72)";
    ctx.strokeStyle = slot === i ? "#f6e2a8" : "rgba(240,215,140,0.4)";
    round(ctx, x, y, 140, 64, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f8edd4";
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillText(String(i + 1), x + 70, y + 16);
    if (id) {
      if (!drawAstraMedallion(ctx, id, x + 30, y + 32, 38)) astraIcon(ctx, id, x + 70, y + 36);
      ctx.font = `11px ${FONT}`;
      ctx.fillText(ASTRAS[id].name, x + 70, y + 56);
    } else {
      ctx.fillStyle = "rgba(248,237,212,0.45)";
      ctx.fillText("Empty", x + 70, y + 40);
    }
  }

  const gridY = slotsY + 92;
  const roster = ASTRA_ORDER.filter((id) => id !== "basic");
  roster.forEach((id, i) => {
    const bw = 150;
    const x = 28 + (i % 6) * (bw + 8);
    const y = gridY + Math.floor(i / 6) * 42;
    if (y > h - 70) return;
    const open = astraUnlocked(id);
    const equipped = data.equippedLoadout.includes(id);
    const label = open ? (equipped ? `${ASTRAS[id].name} ✓` : ASTRAS[id].name) : "???";
    button(ctx, spots, open ? `loadout-a-${id}` : `loadout-sealed-a-${id}`, x, y, bw, 36, label, equipped);
    if (!open) {
      ctx.fillStyle = "rgba(8,4,12,0.35)";
      round(ctx, x, y, bw, 36, 6);
      ctx.fill();
    }
  });

  // Mode option & Divine Bow selector sit cleanly along the bottom bar.
  const bowName = data.selectedBow === "default" ? WARRIORS[data.selectedWarrior].bow : BOWS[data.selectedBow].name;
  button(ctx, spots, "loadout-bow", 178, h - 56, 210, 40, `Bow: ${bowName}`);
  if (mode === "duel") {
    button(ctx, spots, "loadout-difficulty", w / 2 + 10, h - 56, 180, 40, `Difficulty: ${DIFFICULTIES[data.difficulty].label}`);
  } else if (mode === "local") {
    const rival = data.rivalWarrior === "none" ? "Susharma" : WARRIORS[data.rivalWarrior].name;
    button(ctx, spots, "loadout-rival", w / 2 + 10, h - 56, 180, 40, `Rival: ${rival}`);
  }
  button(ctx, spots, "loadout-back", 28, h - 56, 140, 40, "Return");
  button(ctx, spots, "loadout-begin", w - 220, h - 56, 190, 40, "Take the Field");
  return spots;
}

function sealMark(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = "rgba(212, 175, 55, 0.7)";
  ctx.fillStyle = "rgba(20, 10, 16, 0.9)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-10, -6);
  ctx.lineTo(10, -6);
  ctx.lineTo(12, 8);
  ctx.lineTo(-12, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -6, 5, Math.PI, 0);
  ctx.stroke();
  ctx.restore();
}

function formatMinutes(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}m ${s.toString().padStart(2, "0")}s`;
}

export { formatMinutes };
