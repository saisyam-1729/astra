import { ASTRAS } from "../astras/catalog";
import type { Archer, AstraId, Callout, Hotspot, Mode } from "../engine/types";
import type { Boon } from "../progression/profile";
import { LADDER } from "../ai/roster";
import { settings } from "../engine/settings";
import { FEATS } from "../progression/feats";
import { profile } from "../progression/profile";
import { drawArrowGlyph, drawAstraMedallion, drawWarriorMedallion } from "../render/assets";
import { astraIcon } from "../render/world";
import { formatMinutes } from "./ashram";

const DISPLAY = "Cinzel, Palatino Linotype, Palatino, serif";
const FONT = "Inter, Segoe UI, sans-serif";

export function hitHotspot(list: Hotspot[], x: number, y: number): string | null {
  for (let i = list.length - 1; i >= 0; i--) {
    const h = list[i];
    if (x >= h.x && y >= h.y && x <= h.x + h.w && y <= h.y + h.h) return h.id;
  }
  return null;
}

export function drawMenu(ctx: CanvasRenderingContext2D, w: number, h: number, time: number): Hotspot[] {
  const data = profile();
  const spots: Hotspot[] = [];
  ctx.fillStyle = "rgba(6, 3, 10, 0.28)";
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = "#f6e2a8";
  ctx.font = `700 ${Math.min(92, w * 0.09)}px ${DISPLAY}`;
  ctx.fillText("ASTRA", w / 2, h * 0.28);
  ctx.font = `500 16px ${FONT}`;
  ctx.fillStyle = "rgba(255, 236, 210, 0.8)";
  ctx.fillText("Kurukshetra  ·  Celestial Archery", w / 2, h * 0.28 + 28);
  ctx.font = `italic 14px ${FONT}`;
  ctx.fillStyle = "rgba(255, 220, 180, 0.55)";
  ctx.fillText("Drag the bowstring. Loose the astras. Meet them in the air.", w / 2, h * 0.28 + 52);

  const bw = Math.min(280, w * 0.6);
  const bh = 48;
  const x = w / 2 - bw / 2;
  let y = h * 0.38;
  button(ctx, spots, "menu-duel", x, y, bw, bh, `Duel  ·  ${LADDER.length} Warriors`);
  y += 54;
  button(ctx, spots, "menu-local", x, y, bw, bh, "Pass & Play");
  y += 54;
  button(ctx, spots, "menu-practice", x, y, bw, bh, "Practice Arena");
  y += 54;
  button(ctx, spots, "menu-ashram", x, y, bw, bh, "Ashram");
  y += 54;
  button(ctx, spots, "menu-feats", x, y, bw, bh, `Feats  ·  ${data.feats.length} / ${FEATS.length}`);
  y += 54;
  button(ctx, spots, "menu-help", x, y, bw, bh, data.tutorialDone ? "How to Loose" : "How to Loose  ·  Tutorial");

  ctx.font = `12px ${FONT}`;
  ctx.fillStyle = "rgba(255,230,200,0.45)";
  const pulse = 0.45 + Math.sin(time * 2) * 0.15;
  ctx.globalAlpha = pulse;
  ctx.fillText("B basic  ·  1–5 loadout  ·  Space splits Indra  ·  S bows to Narayana  ·  Esc pauses", w / 2, h - 28);
  ctx.globalAlpha = 1;
  return spots;
}

export function drawHelp(ctx: CanvasRenderingContext2D, w: number, h: number): Hotspot[] {
  const spots: Hotspot[] = [];
  ctx.fillStyle = "rgba(6, 3, 10, 0.72)";
  ctx.fillRect(0, 0, w, h);
  const panelW = Math.min(640, w - 40);
  const x = w / 2 - panelW / 2;
  const y = 48;
  ctx.fillStyle = "rgba(16, 8, 14, 0.92)";
  ctx.strokeStyle = "#f0d78c";
  ctx.lineWidth = 1.5;
  round(ctx, x, y, panelW, Math.min(560, h - 110), 8);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = "left";
  ctx.fillStyle = "#f6e2a8";
  ctx.font = `700 28px ${DISPLAY}`;
  ctx.fillText("How to Loose", x + 28, y + 46);
  ctx.font = `15px ${FONT}`;
  ctx.fillStyle = "#f3e6d4";
  const lines = [
    "Drag anywhere away from the bow and release. The shaft flies the other way.",
    "Head 2.5×  ·  Torso 1×  ·  Limbs 0.6×. A headshot finishes a wounded foe.",
    "Hits and a survived exchange fill Tapas. Spend it before you draw.",
    "Agneyastra burns. Varunastra quenches it in the air and on the ground.",
    "Nagastra bends toward the body. Garudastra dives and tears it down.",
    "Vayavyastra ignores the wind and shoves other shafts aside.",
    "Indrastra splits at the apex, or when you press Space.",
    "Brahmastra yields only to Brahmastra. Narayana spares a foe who bows with S.",
    "Only Sadharan Bana is known at first. Clear duels to receive a divine boon.",
    "You may intercept while an enemy shaft is still in the air.",
  ];
  lines.forEach((line, i) => {
    ctx.fillText(line, x + 28, y + 86 + i * 32);
  });
  const by = y + Math.min(560, h - 110) - 64;
  button(ctx, spots, "help-back", w / 2 - 190, by, 180, 44, "Return");
  button(ctx, spots, "help-tutorial", w / 2 + 10, by, 180, 44, "Practice the Bow");
  return spots;
}

export interface EndSummary {
  xp: number;
  won: boolean;
  playSeconds: number;
  tapasya: number;
  battlesWon: number;
  playtime: number;
  unlocks: Boon[];
}

export function drawEnd(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  title: string,
  sub: string,
  primary: string,
  summary: EndSummary | null,
): Hotspot[] {
  const spots: Hotspot[] = [];
  ctx.fillStyle = "rgba(5, 2, 8, 0.55)";
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = "#f6e2a8";
  ctx.font = `700 48px ${DISPLAY}`;
  ctx.fillText(title, w / 2, h * 0.18);
  ctx.font = `18px ${FONT}`;
  ctx.fillStyle = "#f0d8c0";
  ctx.fillText(sub, w / 2, h * 0.18 + 28);
  let boonShift = 0;
  if (summary) {
    ctx.font = `600 18px ${DISPLAY}`;
    ctx.fillStyle = "#e6c15a";
    ctx.fillText(`+${summary.xp} Tapasya`, w / 2, h * 0.18 + 58);
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = "#f8edd4";
    ctx.fillText(
      `This bout ${formatMinutes(summary.playSeconds)}  ·  Total ${formatMinutes(summary.playtime)}  ·  Wins ${summary.battlesWon}`,
      w / 2,
      h * 0.18 + 80,
    );
    if (summary.unlocks.length) {
      boonShift = drawBoons(ctx, w, h * 0.18 + 98, summary.unlocks);
    }
  }
  const by = h * 0.18 + 120 + boonShift;
  button(ctx, spots, "end-next", w / 2 - 120, by, 240, 48, primary);
  button(ctx, spots, "end-menu", w / 2 - 120, by + 62, 240, 44, "Kurukshetra Gate");
  return spots;
}

const TUTORIAL_TEXT = [
  "Drag back from your archer, then release to loose an arrow. The shaft flies the opposite way.",
  "Now strike the target. The wind gauge at the top shows how far it will push your arrows.",
  "Well struck. A headshot lands 2.5x the force. Aim high on the target.",
  "Well loosed. Win duels to earn Tapasya, awaken warriors and receive astras.",
];

/** Guided-practice caption. `step` is 0..3; the last step offers a Finish button. */
export function drawTutorial(ctx: CanvasRenderingContext2D, w: number, h: number, step: number): Hotspot[] {
  const spots: Hotspot[] = [];
  const pw = Math.min(560, w - 32);
  const x = w / 2 - pw / 2;
  const y = Math.min(104, h * 0.15);
  const ph = 86;
  glass(ctx, x, y, pw, ph, 10);
  ctx.textAlign = "left";
  ctx.fillStyle = "#f6e2a8";
  ctx.font = `700 13px ${DISPLAY}`;
  ctx.fillText(`LESSON ${Math.min(step, 3) + 1} OF 4`, x + 16, y + 22);
  ctx.fillStyle = "#f8edd4";
  ctx.font = `14px ${FONT}`;
  wrapText(ctx, TUTORIAL_TEXT[Math.min(step, 3)], x + 16, y + 44, pw - 32, 19);
  if (step >= 3) button(ctx, spots, "tutorial-done", w / 2 - 90, y + ph + 10, 180, 40, "Finish");
  else button(ctx, spots, "tutorial-skip", x + pw - 92, y + ph + 8, 92, 30, "Skip");
  return spots;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lineH: number): void {
  let line = "";
  let yy = y;
  for (const word of text.split(" ")) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = word;
      yy += lineH;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
}

/** Lifetime stats and the list of feats, earned and unearned. */
export function drawFeats(ctx: CanvasRenderingContext2D, w: number, h: number): Hotspot[] {
  const spots: Hotspot[] = [];
  const data = profile();
  ctx.fillStyle = "rgba(6, 3, 10, 0.82)";
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = "#f6e2a8";
  ctx.font = `700 30px ${DISPLAY}`;
  ctx.fillText("Feats", w / 2, 44);
  ctx.font = `13px ${FONT}`;
  ctx.fillStyle = "#f0d8c0";
  const stats = [
    `Duels won ${data.battlesWon}`,
    `Campaign ${Math.min(data.ladderCleared, LADDER.length)} / ${LADDER.length}`,
    `Headshots ${data.totalHeadshots}`,
    `Damage dealt ${data.totalDamage}`,
    `Mid-air clashes ${data.astraClashes}`,
    `Feats ${data.feats.length} / ${FEATS.length}`,
  ];
  ctx.fillText(stats.join("   \u00b7   "), w / 2, 68);

  const cols = w >= 640 ? 2 : 1;
  const gap = 12;
  const cw = Math.min(420, (w - 40 - gap * (cols - 1)) / cols);
  const left = w / 2 - (cw * cols + gap * (cols - 1)) / 2;
  const perCol = Math.ceil(FEATS.length / cols);
  const rowH = Math.max(46, Math.min(68, (h - 88 - 76) / perCol - 8));
  FEATS.forEach((feat, i) => {
    const col = Math.floor(i / perCol);
    const row = i % perCol;
    const x = left + col * (cw + gap);
    const y = 88 + row * (rowH + 8);
    const earned = data.feats.includes(feat.id);
    glass(ctx, x, y, cw, rowH, 8);
    ctx.globalAlpha = earned ? 1 : 0.5;
    ctx.textAlign = "left";
    ctx.fillStyle = earned ? "#e6c15a" : "rgba(248,237,212,0.5)";
    ctx.font = `700 22px ${DISPLAY}`;
    ctx.fillText(earned ? "\u2605" : "\u2606", x + 14, y + 36);
    ctx.fillStyle = earned ? "#f6e2a8" : "#f3e6d4";
    ctx.font = `700 15px ${DISPLAY}`;
    ctx.fillText(feat.name, x + 44, y + 24);
    ctx.fillStyle = "#f3e6d4";
    ctx.font = `12px ${FONT}`;
    wrapText(ctx, earned ? feat.hint : `${feat.hint} (+${feat.xp} Tapasya)`, x + 44, y + 41, cw - 56, 14);
    ctx.globalAlpha = 1;
  });
  button(ctx, spots, "feats-back", w / 2 - 90, h - 60, 180, 44, "Return");
  return spots;
}

/** Boot screen shown while sprite sheets load. `progress` is 0..1. */
export function drawLoading(ctx: CanvasRenderingContext2D, w: number, h: number, progress: number, time: number): void {
  ctx.fillStyle = "#07040c";
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = "#f6e2a8";
  ctx.font = `700 ${Math.min(72, w * 0.08)}px ${DISPLAY}`;
  ctx.fillText("ASTRA", w / 2, h * 0.44);
  const bw = Math.min(260, w * 0.6);
  const x = w / 2 - bw / 2;
  const y = h * 0.44 + 34;
  ctx.fillStyle = "rgba(255, 236, 210, 0.12)";
  ctx.fillRect(x, y, bw, 4);
  ctx.fillStyle = "#e6c15a";
  ctx.fillRect(x, y, bw * Math.max(0.04, Math.min(1, progress)), 4);
  ctx.font = `500 13px ${FONT}`;
  ctx.fillStyle = `rgba(255, 230, 200, ${0.45 + Math.sin(time * 4) * 0.15})`;
  ctx.fillText("Stringing the bows…", w / 2, y + 28);
}

export function drawPause(ctx: CanvasRenderingContext2D, w: number, h: number): Hotspot[] {
  const spots: Hotspot[] = [];
  ctx.fillStyle = "rgba(5, 2, 8, 0.55)";
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = "#f6e2a8";
  const cfg = settings();
  const focusLabel = `Focus: ${cfg.focus === "off" ? "Off" : cfg.focus === "gentle" ? "Gentle" : "Strong"}`;
  // Short screens (a phone held sideways) get two columns so nothing runs off the bottom.
  const compact = h < 600;
  const lx = compact ? w / 2 - 230 : w / 2 - 110;
  const rx = compact ? w / 2 + 10 : w / 2 - 110;
  const title = h * 0.3;
  ctx.font = `700 42px ${DISPLAY}`;
  if (!compact) ctx.fillText("Held", w / 2, title);
  const topL = compact ? h * 0.3 : h * 0.37;
  button(ctx, spots, "pause-resume", lx, topL, 220, 46, "Resume");
  button(ctx, spots, "pause-menu", lx, topL + 58, 220, 44, "Leave the Field");

  const top = compact ? topL : h * 0.37 + 128;
  const gap = compact ? 46 : 48;
  button(ctx, spots, "pause-sound", rx, top, 220, 40, cfg.muted ? "Sound: Off" : "Sound: On");
  const vy = compact ? top + gap : top + 48;
  button(ctx, spots, "pause-vol-down", rx, vy, 44, 40, "−");
  button(ctx, spots, "pause-vol-up", rx + 176, vy, 44, 40, "+");
  ctx.fillStyle = "#f8edd4";
  ctx.font = `600 15px ${DISPLAY}`;
  ctx.textAlign = "center";
  ctx.fillText(`Volume ${Math.round(cfg.volume * 100)}%`, rx + 110, vy + 25);
  button(ctx, spots, "pause-motion", rx, vy + gap, 220, 40, cfg.reducedMotion ? "Reduced Motion: On" : "Reduced Motion: Off");
  button(ctx, spots, "pause-focus", rx, vy + gap * 2, 220, 40, focusLabel);
  ctx.fillStyle = "rgba(248, 237, 212, 0.7)";
  ctx.font = `500 12px ${DISPLAY}`;
  ctx.fillText("Focus slows time while an arrow flies at you", rx + 110, vy + gap * 2 + 56);
  const ay = compact ? topL + 116 : vy + gap * 3 + 12;
  button(ctx, spots, "pause-auto", compact ? lx : rx, compact ? ay : ay + 20, 220, 40, cfg.autoAnswer ? "Auto-answer: On" : "Auto-answer: Off");
  return spots;
}

export function drawPlayHud(opts: {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  left: Archer;
  right: Archer;
  wind: number;
  mode: Mode;
  ladderLabel: string;
  callouts: Callout[];
  time: number;
  active: "left" | "right" | null;
  intercept: boolean;
  hotbar: AstraId[];
  costs: number[];
  /** Sidestep buttons: shown for the archer the player controls, with seconds left on the cooldown. */
  dodge: { cd: number; max: number; ready: boolean } | null;
}): Hotspot[] {
  const { ctx, w, h, left, right } = opts;
  const spots: Hotspot[] = [];
  bar(ctx, left, 24, 18, 1);
  bar(ctx, right, w - 332, 18, -1);
  drawWindPill(ctx, w / 2, 28, opts.wind, opts.time, opts.ladderLabel);
  if (opts.active) {
    const who = opts.active === "left" ? left : right;
    ctx.textAlign = "center";
    ctx.font = `700 13px ${DISPLAY}`;
    ctx.fillStyle = opts.intercept ? "#9fffe6" : "#f6e2a8";
    const label = opts.mode === "practice" ? "PRACTICE  ·  TAPAS UNBOUND" : opts.intercept ? `${who.name.toUpperCase()}  ·  INTERCEPT` : `${who.name.toUpperCase()}  ·  LOOSE`;
    ctx.fillText(label, w / 2, 96);
  }

  const actor = opts.mode === "local" ? (opts.active === "right" ? right : left) : left;
  const barIds = opts.hotbar;
  const bw = 86;
  const gap = 10;
  const total = barIds.length * bw + Math.max(0, barIds.length - 1) * gap;
  const x0 = w / 2 - total / 2;
  const y0 = h - 86;
  const selectedIndex = Math.max(0, barIds.indexOf(actor.selected));
  const tip = ASTRAS[barIds[selectedIndex] ?? actor.selected];
  const tipX = x0 + selectedIndex * (bw + gap) + bw / 2;
  ctx.globalAlpha = 0.95;
  glass(ctx, tipX - 170, y0 - 58, 340, 46, 8);
  ctx.globalAlpha = 1;
  ctx.textAlign = "center";
  ctx.font = `700 14px ${DISPLAY}`;
  ctx.fillStyle = "#f6e2a8";
  ctx.fillText(tip.name.toUpperCase(), tipX, y0 - 38);
  ctx.font = `12px ${FONT}`;
  ctx.fillStyle = "rgba(248, 237, 212, 0.82)";
  const blurb = tip.blurb.length > 64 ? `${tip.blurb.slice(0, 62)}…` : tip.blurb;
  ctx.fillText(blurb, tipX, y0 - 20);

  barIds.forEach((id, i) => {
    const x = x0 + i * (bw + gap);
    const cost = opts.costs[i] ?? ASTRAS[id].cost;
    const affordable = opts.mode === "practice" || actor.tapas >= cost;
    const selected = actor.selected === id;
    spots.push({ id: `astra-${i}`, x, y: y0, w: bw, h: 70 });
    glass(ctx, x, y0, bw, 70, 8);
    if (selected) {
      const pulse = 0.55 + Math.sin(opts.time * 5) * 0.25;
      ctx.strokeStyle = `rgba(230, 193, 90, ${pulse})`;
      ctx.lineWidth = 2;
      round(ctx, x - 1, y0 - 1, bw + 2, 72, 9);
      ctx.stroke();
    }
    ctx.save();
    ctx.globalAlpha = affordable ? 1 : 0.32;
    if (!drawAstraMedallion(ctx, id, x + bw / 2, y0 + 29, 34) && !drawArrowGlyph(ctx, id, x + bw / 2, y0 + 28, 70, 20)) astraIcon(ctx, id, x + bw / 2, y0 + 26);
    ctx.restore();
    ctx.fillStyle = "rgba(8, 4, 12, 0.85)";
    ctx.strokeStyle = "rgba(212, 175, 55, 0.7)";
    ctx.lineWidth = 1;
    round(ctx, x + 6, y0 + 6, 16, 16, 4);
    ctx.fill();
    ctx.stroke();
    ctx.font = `600 10px ${FONT}`;
    ctx.textAlign = "center";
    ctx.fillStyle = "#f8edd4";
    ctx.fillText(i === 0 ? "B" : String(i), x + 14, y0 + 18);
    ctx.fillStyle = affordable ? "#e6c15a" : "rgba(230, 193, 90, 0.45)";
    ctx.font = `600 11px ${FONT}`;
    ctx.fillText(cost === 0 ? "free" : `${cost}`, x + bw / 2, y0 + 58);
  });

  if (opts.dodge) {
    const d = opts.dodge;
    const bs = 54;
    const by = h - 86 + 8;
    for (const [id, bx, glyph] of [["dodge-l", 20, "◀"], ["dodge-r", w - 20 - bs, "▶"]] as const) {
      spots.push({ id, x: bx, y: by, w: bs, h: bs });
      glass(ctx, bx, by, bs, bs, 12);
      ctx.save();
      ctx.beginPath();
      round(ctx, bx, by, bs, bs, 12);
      ctx.clip();
      if (!d.ready) {
        ctx.fillStyle = "rgba(230, 193, 90, 0.22)";
        const f = 1 - Math.min(1, d.cd / d.max);
        ctx.fillRect(bx, by + bs * (1 - f), bs, bs * f);
      }
      ctx.restore();
      ctx.textAlign = "center";
      ctx.font = `700 22px ${DISPLAY}`;
      ctx.fillStyle = d.ready ? "#f6e2a8" : "rgba(246, 226, 168, 0.4)";
      ctx.fillText(glyph, bx + bs / 2, by + 28);
      ctx.font = `600 9px ${FONT}`;
      ctx.fillStyle = "rgba(248, 237, 212, 0.7)";
      ctx.fillText(id === "dodge-l" ? "DODGE A" : "DODGE D", bx + bs / 2, by + 46);
    }
  }

  opts.callouts.slice(0, 2).forEach((c, i) => {
    const fade = Math.min(1, c.life / 0.25) * Math.min(1, c.life);
    ctx.globalAlpha = Math.max(0, Math.min(1, fade));
    ctx.textAlign = "center";
    ctx.fillStyle = c.color;
    ctx.font = `700 ${c.text.length > 18 ? 26 : 36}px ${DISPLAY}`;
    const y = h * 0.3 - i * 52;
    ctx.fillText(c.text, w / 2, y);
    if (c.sub) {
      ctx.font = `16px ${FONT}`;
      ctx.fillStyle = "#fff6e4";
      ctx.fillText(c.sub, w / 2, y + 26);
    }
  });
  ctx.globalAlpha = 1;
  return spots;
}

export function drawBanner(ctx: CanvasRenderingContext2D, w: number, h: number, title: string, sub: string): void {
  ctx.fillStyle = "rgba(6, 3, 10, 0.35)";
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = "#f6e2a8";
  ctx.font = `700 48px ${DISPLAY}`;
  ctx.fillText(title, w / 2, h * 0.44);
  ctx.font = `18px ${FONT}`;
  ctx.fillStyle = "#f0d2b4";
  ctx.fillText(sub, w / 2, h * 0.44 + 34);
}

function bar(ctx: CanvasRenderingContext2D, a: Archer, x: number, y: number, align: 1 | -1): void {
  const medalX = align === 1 ? x + 22 : x + 286;
  drawWarriorMedallion(ctx, a.warriorId, a.name, medalX, y + 28, 22);
  const textX = align === 1 ? x + 52 : x + 8;
  const textW = 220;
  ctx.textAlign = align === 1 ? "left" : "right";
  ctx.font = `700 16px ${DISPLAY}`;
  ctx.fillStyle = "#f6e2a8";
  ctx.fillText(a.name, align === 1 ? textX : textX + textW, y + 16);
  ctx.font = `11px ${FONT}`;
  ctx.fillStyle = "rgba(255,230,200,0.7)";
  ctx.fillText(a.title, align === 1 ? textX : textX + textW, y + 32);
  const by = y + 42;
  obsidianMeter(ctx, textX, by, textW, 11, Math.max(0, a.hp / a.maxHp), ["#6a1020", "#e23b3b", "#ffb4a2"]);
  obsidianMeter(ctx, textX, by + 16, textW, 8, Math.min(1, a.tapas / 100), ["#6a4a10", "#e6c15a", "#fff1c0"]);
  if (a.tapas > 100) {
    // Tapas beyond a full bar stack as a bright second pass along the bar.
    const extra = Math.min(1, (a.tapas - 100) / 100);
    ctx.fillStyle = "#fff6d8";
    ctx.shadowColor = "#ffd76a";
    ctx.shadowBlur = 8;
    ctx.fillRect(align === 1 ? textX : textX + textW - textW * extra, by + 18, textW * extra, 4);
    ctx.shadowBlur = 0;
  }
  ctx.font = `11px ${FONT}`;
  ctx.fillStyle = "#f8efd8";
  ctx.fillText(`${Math.ceil(a.hp)}  ·  Tapas ${Math.floor(a.tapas)}`, align === 1 ? textX : textX + textW, by + 38);
  // Rig status: horses, chariot, and Karna's kavacha while it lasts.
  const pips: { label: string; frac: number; color: string }[] = [
    { label: "Horses", frac: a.horsesDown ? 0 : a.horseHp / 70, color: "#c88a5a" },
    { label: "Chariot", frac: a.wrecked ? 0 : a.chariotHp / 90, color: "#d9b27c" },
  ];
  if (a.warriorId === "karna") pips.push({ label: "Kavacha", frac: a.armor / 40, color: "#ffd76a" });
  const pw = (textW - (pips.length - 1) * 6) / pips.length;
  pips.forEach((p, i) => {
    const px = textX + i * (pw + 6);
    ctx.fillStyle = "rgba(8, 4, 12, 0.7)";
    ctx.fillRect(px, by + 46, pw, 5);
    ctx.fillStyle = p.frac > 0 ? p.color : "rgba(120, 40, 40, 0.8)";
    ctx.fillRect(px, by + 46, pw * Math.max(0, Math.min(1, p.frac)), 5);
    ctx.font = `9px ${FONT}`;
    ctx.fillStyle = p.frac > 0 ? "rgba(248, 239, 216, 0.6)" : "rgba(255, 150, 130, 0.9)";
    ctx.textAlign = "center";
    ctx.fillText(p.frac > 0 ? p.label : `${p.label} lost`, px + pw / 2, by + 61);
  });
  ctx.textAlign = align === 1 ? "left" : "right";
}

function obsidianMeter(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, t: number, stops: [string, string, string]): void {
  ctx.save();
  ctx.shadowColor = "rgba(212, 175, 55, 0.35)";
  ctx.shadowBlur = 8;
  ctx.fillStyle = "rgba(8, 5, 12, 0.82)";
  ctx.strokeStyle = "rgba(212, 175, 55, 0.5)";
  ctx.lineWidth = 1;
  round(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  const inner = (w - 2) * Math.max(0, Math.min(1, t));
  if (inner < 2) {
    ctx.restore();
    return;
  }
  round(ctx, x + 1, y + 1, inner, h - 2, (h - 2) / 2);
  const fill = ctx.createLinearGradient(x, y, x + w, y);
  fill.addColorStop(0, stops[0]);
  fill.addColorStop(0.6, stops[1]);
  fill.addColorStop(1, stops[2]);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function drawWindPill(ctx: CanvasRenderingContext2D, x: number, y: number, wind: number, time: number, label: string): void {
  glass(ctx, x - 118, y, 236, 36, 18);
  ctx.textAlign = "center";
  ctx.font = `600 11px ${DISPLAY}`;
  ctx.fillStyle = "#f6e2a8";
  ctx.fillText(label, x, y + 14);
  const mag = Math.min(1, Math.abs(wind) / 140);
  const dir = Math.sign(wind) || 1;
  ctx.save();
  ctx.translate(x + dir * (8 + mag * 18), y + 24);
  ctx.rotate(dir > 0 ? 0 : Math.PI);
  ctx.strokeStyle = "#f0d78c";
  ctx.fillStyle = "#f0d78c";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-16, 0);
  ctx.lineTo(10, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(6, -4);
  ctx.lineTo(14, 0);
  ctx.lineTo(6, 4);
  ctx.fill();
  ctx.restore();
  const bars = Math.max(1, Math.round(mag * 4));
  for (let i = 0; i < 4; i++) {
    ctx.globalAlpha = i < bars ? 0.9 : 0.25;
    ctx.fillStyle = "#e6c15a";
    ctx.fillRect(x - 36 + i * 6, y + 20, 3, 8);
  }
  ctx.globalAlpha = 1;
  void time;
}

function glass(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.fillStyle = "rgba(10, 6, 14, 0.72)";
  ctx.strokeStyle = "rgba(212, 175, 55, 0.55)";
  ctx.lineWidth = 1;
  round(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = "rgba(255, 236, 190, 0.35)";
  ctx.strokeRect(x + 3, y + 3, 6, 1);
  ctx.strokeRect(x + w - 9, y + 3, 6, 1);
  ctx.strokeRect(x + 3, y + h - 4, 6, 1);
  ctx.strokeRect(x + w - 9, y + h - 4, 6, 1);
}

function drawBoons(ctx: CanvasRenderingContext2D, w: number, y: number, boons: Boon[]): number {
  const shown = boons.slice(0, 2);
  ctx.textAlign = "center";
  ctx.font = `700 22px ${DISPLAY}`;
  ctx.fillStyle = "#fff1c4";
  ctx.fillText(shown.every((b) => b.kind === "feat") ? "FEAT ACHIEVED" : "DIVINE BOON BESTOWED", w / 2, y + 22);
  shown.forEach((boon, i) => {
    const cardY = y + 36 + i * 78;
    glass(ctx, w / 2 - 230, cardY, 460, 70, 10);
    if (boon.kind === "astra") {
      if (!drawAstraMedallion(ctx, boon.id as AstraId, w / 2 - 180, cardY + 35, 52) && !drawArrowGlyph(ctx, boon.id as AstraId, w / 2 - 180, cardY + 35, 84, 24)) {
        astraIcon(ctx, boon.id as AstraId, w / 2 - 180, cardY + 35);
      }
    } else if (boon.kind === "feat") {
      ctx.fillStyle = "#e6c15a";
      ctx.font = `700 30px ${DISPLAY}`;
      ctx.textAlign = "center";
      ctx.fillText("\u2605", w / 2 - 180, cardY + 46);
    } else {
      drawWarriorMedallion(ctx, boon.id as Archer["warriorId"], boon.name, w / 2 - 180, cardY + 35, 22);
    }
    ctx.textAlign = "left";
    ctx.font = `700 18px ${DISPLAY}`;
    ctx.fillStyle = "#f6e2a8";
    ctx.fillText(boon.name, w / 2 - 120, cardY + 28);
    ctx.fillStyle = "#f3e6d4";
    // Shrink long text to fit the card instead of spilling past its edge.
    const room = 460 - 130;
    let size = 13;
    ctx.font = `${size}px ${FONT}`;
    while (size > 10 && ctx.measureText(boon.lore).width > room) {
      size -= 0.5;
      ctx.font = `${size}px ${FONT}`;
    }
    const lore = ctx.measureText(boon.lore).width > room ? `${boon.lore.slice(0, 64)}…` : boon.lore;
    ctx.fillText(lore, w / 2 - 120, cardY + 50);
  });
  return 36 + shown.length * 78;
}

function button(
  ctx: CanvasRenderingContext2D,
  spots: Hotspot[],
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
): void {
  spots.push({ id, x, y, w, h });
  ctx.fillStyle = "rgba(10, 5, 12, 0.62)";
  ctx.strokeStyle = "#f0d78c";
  ctx.lineWidth = 1.5;
  round(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f8edd4";
  ctx.font = `600 15px ${DISPLAY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  ctx.textBaseline = "alphabetic";
}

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
