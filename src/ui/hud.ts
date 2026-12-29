import { ASTRAS } from "../astras/catalog";
import type { Archer, AstraId, Callout, Hotspot, Mode } from "../engine/types";
import type { Boon } from "../progression/profile";
import { LADDER } from "../ai/roster";
import { hudFontScale, settings } from "../engine/settings";
import type { PostMatchBreakdown } from "../progression/chronicle";
import { dodgeButtonXs, scaledHudSize } from "./a11yHud";
import { drawPostMatchCard, postMatchCardHeight } from "./postMatchCard";
import { FEATS } from "../progression/feats";
import { summarizeAchievements } from "../progression/achievements";
import { profile } from "../progression/profile";
import { accountMeta } from "./account";
import { drawArrowGlyph, drawAstraMedallion, drawWarriorMedallion } from "../render/assets";
import { astraIcon } from "../render/world";
import { formatMinutes } from "./ashram";
import { drawNextObjectiveCard } from "./campaignHub";
import type { CampaignObjective } from "../progression/ftue";
import { loadingVersionLabel, versionLabel } from "./release";

const DISPLAY = "Cinzel, Palatino Linotype, Palatino, serif";
const FONT = "Inter, Segoe UI, sans-serif";

export function hitHotspot(list: Hotspot[], x: number, y: number): string | null {
  for (let i = list.length - 1; i >= 0; i--) {
    const h = list[i];
    if (x >= h.x && y >= h.y && x <= h.x + h.w && y <= h.y + h.h) return h.id;
  }
  return null;
}

export function drawMenu(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, objective?: CampaignObjective): Hotspot[] {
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
  const stacked = !!objective && w < 980;
  if (!stacked) {
    ctx.font = `italic 14px ${FONT}`;
    ctx.fillStyle = "rgba(255, 220, 180, 0.55)";
    ctx.fillText("Drag the bowstring. Loose the astras. Meet them in the air.", w / 2, h * 0.28 + 52);
  }
  if (objective) {
    const cardW = stacked ? Math.min(520, w - 32) : Math.min(420, w * 0.42);
    const cardH = h < 640 ? 56 : 68;
    const cardX = stacked ? (w - cardW) / 2 : 24;
    const cardY = stacked ? h * 0.34 : h * 0.34;
    drawNextObjectiveCard(ctx, spots, objective, cardX, cardY, cardW, cardH);
  }

  const bw = Math.min(280, w * 0.6);
  const short = h < 640;
  const bh = stacked && h < 760 ? 34 : short ? 36 : 42;
  const step = bh + (short ? 4 : 6);
  const x = w / 2 - bw / 2;
  let y = stacked ? h * 0.34 + (h < 640 ? 56 : 68) + 8 : short ? h * 0.34 : h * 0.35;
  button(ctx, spots, "menu-duel", x, y, bw, bh, `Duel  ·  ${LADDER.length} Warriors`);
  y += step;
  button(ctx, spots, "menu-vyuha", x, y, bw, bh, "Vyuha War  ·  Fortress Raid");
  y += step;
  button(ctx, spots, "menu-local", x, y, bw, bh, "Pass & Play");
  y += step;
  button(ctx, spots, "menu-practice", x, y, bw, bh, "Practice Arena");
  y += step;
  button(ctx, spots, "menu-ashram", x, y, bw, bh, "Ashram");
  y += step;
  const feats = summarizeAchievements(data, accountMeta());
  button(ctx, spots, "menu-feats", x, y, bw, bh, `Achievements  ·  ${feats.earned} / ${feats.total}`);
  y += step;
  button(ctx, spots, "menu-chronicle", x, y, bw, bh, "Battle Chronicle");
  y += step;
  button(ctx, spots, "menu-help", x, y, bw, bh, data.tutorialDone ? "How to Loose" : "How to Loose  ·  Tutorial");
  y += step;
  button(ctx, spots, "menu-settings", x, y, bw, bh, "Profile & Saves");

  ctx.font = `12px ${FONT}`;
  ctx.fillStyle = "rgba(255,230,200,0.45)";
  const pulse = 0.45 + Math.sin(time * 2) * 0.15;
  ctx.globalAlpha = pulse;
  ctx.fillText("B basic  ·  1–5 loadout  ·  Space splits Indra  ·  S bows to Narayana  ·  Esc pauses", w / 2, h - 28);
  ctx.globalAlpha = 1;
  ctx.font = `500 11px ${FONT}`;
  ctx.fillStyle = "rgba(255, 230, 200, 0.38)";
  ctx.fillText(versionLabel(), w / 2, h - 12);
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
    "Drag back from anywhere and release — slingshot aim follows your pull.",
    "Head 2×  ·  Torso 1×  ·  Limbs 0.6×. Hits and survived exchanges build Tapas.",
    "True Counters negate incoming astras (e.g. Varuna/Vayu vs Agni, Garuda vs Naga).",
    "Non-counter clashes weaken an incoming astra, but it still breaks through!",
    "Supreme Astras (Vajra, Brahma, Narayana, Pashupata) yield ONLY to their mirror.",
    "Brahma, Narayana & Pashupata can be invoked ONCE per warrior per campaign.",
    "Indrastra splits at the apex, or when you press Space / tap mid-flight.",
    "Narayanastra spares a warrior who bows (S / Down or tap PRANAM).",
    "Fight through the Kurukshetra & Lanka chapters to awaken warriors and astras.",
    "You may intercept while an enemy shaft is still in the air (tap it or press E).",
    "Intercept cues: a red path will wound you, amber falls short. The arc drains as it nears.",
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
  breakdown: PostMatchBreakdown | null = null,
): Hotspot[] {
  const spots: Hotspot[] = [];
  const scale = hudFontScale();
  ctx.fillStyle = "rgba(5, 2, 8, 0.55)";
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  ctx.fillStyle = "#f6e2a8";
  ctx.font = `700 ${Math.round(48 * scale)}px ${DISPLAY}`;
  ctx.fillText(title, w / 2, h * 0.16);
  ctx.font = `${Math.round(18 * scale)}px ${FONT}`;
  ctx.fillStyle = "#f0d8c0";
  ctx.fillText(sub, w / 2, h * 0.16 + 28);
  let boonShift = 0;
  if (summary) {
    ctx.font = `600 18px ${DISPLAY}`;
    ctx.fillStyle = "#e6c15a";
    ctx.fillText(`+${summary.xp} Tapasya`, w / 2, h * 0.16 + 58);
    ctx.font = `${Math.round(13 * scale)}px ${FONT}`;
    ctx.fillStyle = "#f8edd4";
    ctx.fillText(
      `This bout ${formatMinutes(summary.playSeconds)}  ·  Total ${formatMinutes(summary.playtime)}  ·  Wins ${summary.battlesWon}`,
      w / 2,
      h * 0.16 + 80,
    );
    if (summary.unlocks.length) {
      boonShift = drawBoons(ctx, w, h * 0.16 + 98, summary.unlocks);
    }
  }
  let cardShift = 0;
  if (breakdown) {
    const cardW = Math.min(420, w - 40);
    const compact = h < 640;
    const cardH = postMatchCardHeight(breakdown, compact);
    drawPostMatchCard(ctx, (w - cardW) / 2, h * 0.16 + 96 + boonShift, cardW, breakdown, compact);
    cardShift = cardH + 12;
  }
  const by = h * 0.16 + 120 + boonShift + cardShift;
  button(ctx, spots, "end-next", w / 2 - 120, by, 240, 48, primary);
  button(ctx, spots, "end-menu", w / 2 - 120, by + 62, 240, 44, "Kurukshetra Gate");
  return spots;
}

const TUTORIAL_TEXT = [
  "Drag back anywhere on the field, then release to loose an arrow. The shaft flies opposite your pull.",
  "Now strike the target. The wind gauge at the top shows how far it will push your arrows.",
  "Well struck. A headshot lands 2x the force. Aim high on the target.",
  "Well loosed. Fight through the campaign to earn Tapasya, awaken warriors and receive astras.",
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
  ctx.fillText("ASTRA", w / 2, h * 0.42);
  ctx.font = `500 14px ${FONT}`;
  ctx.fillStyle = "rgba(255, 230, 200, 0.7)";
  ctx.fillText(loadingVersionLabel(), w / 2, h * 0.42 + 26);
  const bw = Math.min(260, w * 0.6);
  const x = w / 2 - bw / 2;
  const y = h * 0.42 + 48;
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
  const lx = w / 2 - 230;
  const rx = w / 2 + 10;
  const title = h * 0.16;
  ctx.font = `700 ${Math.round(42 * hudFontScale())}px ${DISPLAY}`;
  if (!compact) ctx.fillText("Held", w / 2, title);
  const topL = compact ? h * 0.12 : h * 0.20;
  button(ctx, spots, "pause-resume", lx, topL, 220, 40, "Resume");
  button(ctx, spots, "pause-menu", lx, topL + 46, 220, 38, "Leave the Field");

  const top = topL;
  const gap = compact ? 38 : 40;
  button(ctx, spots, "pause-sound", rx, top, 220, 34, cfg.muted ? "Sound: Off" : "Sound: On");
  const vy = top + gap;
  button(ctx, spots, "pause-vol-down", rx, vy, 44, 34, "−");
  button(ctx, spots, "pause-vol-up", rx + 176, vy, 44, 34, "+");
  ctx.fillStyle = "#f8edd4";
  ctx.font = `600 ${Math.round(15 * hudFontScale())}px ${DISPLAY}`;
  ctx.textAlign = "center";
  ctx.fillText(`Volume ${Math.round(cfg.volume * 100)}%`, rx + 110, vy + 22);
  button(ctx, spots, "pause-motion", rx, vy + gap, 220, 34, cfg.reducedMotion ? "Reduced Motion: On" : "Reduced Motion: Off");
  button(ctx, spots, "pause-focus", rx, vy + gap * 2, 220, 34, focusLabel);
  ctx.fillStyle = "rgba(248, 237, 212, 0.7)";
  ctx.font = `500 ${Math.round(12 * hudFontScale())}px ${DISPLAY}`;
  ctx.fillText("Focus slows time while an arrow flies at you", rx + 110, vy + gap * 2 + 46);
  const ay = topL + 92;
  button(ctx, spots, "pause-auto", lx, ay, 220, 34, cfg.autoAnswer ? "Auto-answer: On" : "Auto-answer: Off");
  button(ctx, spots, "pause-mantra", lx, ay + 40, 220, 34, cfg.skipMantras ? "Mantra Cut-Ins: Skip" : "Mantra Cut-Ins: On");
  button(ctx, spots, "pause-saves", lx, ay + 80, 220, 34, "Profile & Saves");
  const a11yY = ay + 120;
  button(ctx, spots, "pause-colorblind", lx, a11yY, 220, 32, cfg.colorblindSafe ? "Colorblind Safe: On" : "Colorblind Safe: Off");
  button(ctx, spots, "pause-largetext", rx, a11yY, 220, 32, cfg.largeText ? "Large Text: On" : "Large Text: Off");
  button(ctx, spots, "pause-lefthand", lx, a11yY + 36, 220, 32, cfg.leftHandedHud ? "Left-handed HUD: On" : "Left-handed HUD: Off");
  button(ctx, spots, "pause-haptics", rx, a11yY + 36, 220, 32, cfg.haptics ? "Haptics: On" : "Haptics: Off");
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
  /** True-counter astras for currently incoming enemy shafts (highlighted with a rim pulse). */
  counters?: ReadonlySet<AstraId>;
  /** Once-per-campaign astras already spent by the current warrior. */
  spent?: ReadonlySet<AstraId>;
  /** True when the player is under Narayanastra and can tap PRANAM to bow. */
  canBow?: boolean;
  /** All astras blessed upon the active warrior (including off-quiver ones). */
  blessed?: AstraId[];
  /** Costs aligned with `blessed`. */
  blessedCosts?: number[];
  /** Whether the off-quiver Invocation Drawer is currently open. */
  drawerOpen?: boolean;
  /** Off-quiver true counter for an inbound enemy astra (shown as a quick-invoke button). */
  quickCounter?: { id: AstraId; cost: number } | null;
}): Hotspot[] {
  const { ctx, w, h, left, right } = opts;
  const spots: Hotspot[] = [];
  bar(ctx, left, 24, 18, 1);
  bar(ctx, right, w - 332, 18, -1);
  drawWindPill(ctx, w / 2, 28, opts.wind, opts.time, opts.ladderLabel);
  if (opts.active) {
    const who = opts.active === "left" ? left : right;
    ctx.textAlign = "center";
    ctx.font = `700 ${Math.round(scaledHudSize(13))}px ${DISPLAY}`;
    ctx.fillStyle = opts.intercept ? "#9fffe6" : "#f6e2a8";
    const label = opts.mode === "practice" ? "PRACTICE  ·  TAPAS UNBOUND" : opts.intercept ? `${who.name.toUpperCase()}  ·  INTERCEPT` : `${who.name.toUpperCase()}  ·  LOOSE`;
    ctx.fillText(label, w / 2, 96);
  }

  const actor = opts.mode === "local" ? (opts.active === "right" ? right : left) : left;
  const barIds = opts.hotbar;
  const blessed = opts.blessed ?? barIds;
  const hasExtra = blessed.some((id) => !barIds.includes(id));
  const bw = 86;
  const gap = 10;
  const extraW = hasExtra ? 74 : 0;
  const total = barIds.length * bw + Math.max(0, barIds.length - 1) * gap + (hasExtra ? gap + extraW : 0);
  const x0 = w / 2 - total / 2;
  const y0 = h - 86;
  const selectedIndex = barIds.indexOf(actor.selected);
  const tip = ASTRAS[actor.selected];
  const tipX = selectedIndex >= 0 ? x0 + selectedIndex * (bw + gap) + bw / 2 : w / 2;
  if (!opts.drawerOpen) {
    ctx.globalAlpha = 0.95;
    glass(ctx, tipX - 170, y0 - 58, 340, 46, 8);
    ctx.globalAlpha = 1;
    ctx.textAlign = "center";
    ctx.font = `700 14px ${DISPLAY}`;
    ctx.fillStyle = "#f6e2a8";
    ctx.fillText(selectedIndex >= 0 ? tip.name.toUpperCase() : `${tip.name.toUpperCase()}  ·  INVOKED`, tipX, y0 - 38);
    ctx.font = `12px ${FONT}`;
    ctx.fillStyle = "rgba(248, 237, 212, 0.82)";
    const blurb = tip.blurb.length > 64 ? `${tip.blurb.slice(0, 62)}…` : tip.blurb;
    ctx.fillText(blurb, tipX, y0 - 20);
  }

  barIds.forEach((id, i) => {
    const x = x0 + i * (bw + gap);
    const cost = opts.costs[i] ?? ASTRAS[id].cost;
    const isSpent = opts.spent?.has(id) ?? false;
    const affordable = !isSpent && (opts.mode === "practice" || actor.tapas >= cost);
    const selected = actor.selected === id;
    const isCounter = !isSpent && (opts.counters?.has(id) ?? false);
    spots.push({ id: `astra-${i}`, x, y: y0, w: bw, h: 70 });
    glass(ctx, x, y0, bw, 70, 8);
    if (isCounter) {
      const pulse = 0.55 + Math.sin(opts.time * 9) * 0.35;
      ctx.strokeStyle = `rgba(120, 255, 224, ${pulse})`;
      ctx.lineWidth = 2.5;
      round(ctx, x - 2, y0 - 2, bw + 4, 74, 10);
      ctx.stroke();
    } else if (selected) {
      const pulse = 0.55 + Math.sin(opts.time * 5) * 0.25;
      ctx.strokeStyle = `rgba(230, 193, 90, ${pulse})`;
      ctx.lineWidth = 2;
      round(ctx, x - 1, y0 - 1, bw + 2, 72, 9);
      ctx.stroke();
    }
    ctx.save();
    ctx.globalAlpha = affordable ? 1 : 0.28;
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
    if (ASTRAS[id].campaignLimit && opts.mode === "duel") {
      ctx.fillStyle = isSpent ? "rgba(180, 60, 60, 0.88)" : "rgba(165, 110, 240, 0.82)";
      round(ctx, x + bw - 30, y0 + 5, 25, 14, 4);
      ctx.fill();
      ctx.fillStyle = "#fff8ee";
      ctx.font = `700 8px ${FONT}`;
      ctx.fillText(isSpent ? "0/1" : "1/1", x + bw - 17.5, y0 + 15);
    } else if (isCounter) {
      ctx.fillStyle = "rgba(18, 90, 82, 0.9)";
      round(ctx, x + bw - 44, y0 + 5, 39, 14, 4);
      ctx.fill();
      ctx.fillStyle = "#9fffe6";
      ctx.font = `700 8px ${FONT}`;
      ctx.fillText("COUNTER", x + bw - 24.5, y0 + 15);
    }
    ctx.fillStyle = isSpent ? "rgba(255, 140, 120, 0.75)" : affordable ? "#e6c15a" : "rgba(230, 193, 90, 0.45)";
    ctx.font = `600 11px ${FONT}`;
    ctx.fillText(isSpent ? "SPENT" : cost === 0 ? "free" : `${cost}`, x + bw / 2, y0 + 58);
  });

  // Expandable Invocation Drawer toggle for all blessed astras not on the 5-slot quiver bar.
  if (hasExtra) {
    const dx = x0 + barIds.length * (bw + gap);
    spots.push({ id: "astra-drawer-toggle", x: dx, y: y0, w: extraW, h: 70 });
    glass(ctx, dx, y0, extraW, 70, 8);
    if (opts.drawerOpen || selectedIndex < 0) {
      ctx.strokeStyle = "#9fffe6";
      ctx.lineWidth = 2;
      round(ctx, dx - 1, y0 - 1, extraW + 2, 72, 9);
      ctx.stroke();
    }
    ctx.textAlign = "center";
    ctx.fillStyle = "#f6e2a8";
    ctx.font = `700 18px ${DISPLAY}`;
    ctx.fillText("✦", dx + extraW / 2, y0 + 28);
    ctx.font = `700 10px ${DISPLAY}`;
    ctx.fillText(opts.drawerOpen ? "CLOSE" : "INVOKE", dx + extraW / 2, y0 + 44);
    ctx.font = `600 9px ${FONT}`;
    ctx.fillStyle = "rgba(248, 237, 212, 0.65)";
    ctx.fillText("TAB", dx + extraW / 2, y0 + 58);
  }

  // Contextual quick-invoke button when an inbound astra has an off-quiver blessed counter!
  if (opts.quickCounter && !opts.drawerOpen) {
    const qc = opts.quickCounter;
    const def = ASTRAS[qc.id];
    const qw = 256;
    const qh = 44;
    const qx = w / 2 - qw / 2;
    const qy = y0 - (opts.canBow ? 168 : 114);
    const pulse = 0.65 + Math.sin(opts.time * 10) * 0.35;
    spots.push({ id: `invoke-counter-${qc.id}`, x: qx, y: qy, w: qw, h: qh });
    ctx.save();
    ctx.fillStyle = "rgba(10, 38, 36, 0.92)";
    ctx.strokeStyle = `rgba(120, 255, 224, ${pulse})`;
    ctx.lineWidth = 2.2;
    round(ctx, qx, qy, qw, qh, 10);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillStyle = "#9fffe6";
    ctx.font = `700 13px ${DISPLAY}`;
    ctx.fillText(`✦ INVOKE ${def.name.toUpperCase()} (Q)`, w / 2, qy + 20);
    ctx.font = `11px ${FONT}`;
    ctx.fillStyle = "rgba(248, 237, 212, 0.88)";
    ctx.fillText(`True counter  ·  ${qc.cost} Tapas (off-quiver blessing)`, w / 2, qy + 36);
    ctx.restore();
  }

  // Invocation Drawer: every astra blessed upon this warrior, selectable any time mid-battle.
  if (opts.drawerOpen && hasExtra) {
    const cols = Math.min(6, Math.max(3, Math.floor((w - 140) / 118)));
    const cw = 110;
    const ch = 56;
    const cgap = 8;
    const rows = Math.ceil(blessed.length / cols);
    const pw = cols * cw + (cols - 1) * cgap + 24;
    const ph = rows * ch + (rows - 1) * cgap + 42;
    const px = w / 2 - pw / 2;
    const py = Math.max(110, y0 - ph - 12);
    glass(ctx, px, py, pw, ph, 12);
    ctx.textAlign = "center";
    ctx.fillStyle = "#f6e2a8";
    ctx.font = `700 13px ${DISPLAY}`;
    ctx.fillText(`${actor.name.toUpperCase()}'S BLESSED ASTRAS  ·  CLICK TO INVOKE (TAB TO CLOSE)`, w / 2, py + 22);
    blessed.forEach((id, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = px + 12 + col * (cw + cgap);
      const cy = py + 32 + row * (ch + cgap);
      const cost = opts.blessedCosts?.[idx] ?? ASTRAS[id].cost;
      const isSpent = opts.spent?.has(id) ?? false;
      const affordable = !isSpent && (opts.mode === "practice" || actor.tapas >= cost);
      const isCounter = !isSpent && (opts.counters?.has(id) ?? false);
      const isSel = actor.selected === id;
      spots.push({ id: `invoke-astra-${id}`, x: cx, y: cy, w: cw, h: ch });
      ctx.fillStyle = isSel ? "rgba(240, 215, 140, 0.22)" : isCounter ? "rgba(18, 72, 68, 0.78)" : "rgba(12, 6, 18, 0.84)";
      ctx.strokeStyle = isCounter ? "#9fffe6" : isSel ? "#f6e2a8" : "rgba(212, 175, 55, 0.4)";
      ctx.lineWidth = isCounter || isSel ? 2 : 1;
      round(ctx, cx, cy, cw, ch, 7);
      ctx.fill();
      ctx.stroke();
      ctx.save();
      ctx.globalAlpha = affordable ? 1 : 0.35;
      if (!drawAstraMedallion(ctx, id, cx + 22, cy + 28, 28)) astraIcon(ctx, id, cx + 22, cy + 28);
      ctx.restore();
      ctx.textAlign = "left";
      ctx.fillStyle = affordable ? "#f8edd4" : "rgba(248, 237, 212, 0.45)";
      ctx.font = `700 11px ${DISPLAY}`;
      const nm = ASTRAS[id].name.replace("astra", "").replace("Sadharan Bana", "Basic");
      ctx.fillText(nm, cx + 40, cy + 24);
      ctx.font = `600 10px ${FONT}`;
      ctx.fillStyle = isSpent ? "#ff8c78" : isCounter ? "#9fffe6" : "#e6c15a";
      ctx.fillText(isSpent ? "SPENT" : cost === 0 ? "free" : `${cost} T`, cx + 40, cy + 40);
    });
  }

  if (opts.canBow) {
    const pw = 236;
    const ph = 46;
    const px = w / 2 - pw / 2;
    const py = y0 - 116;
    const pulse = 0.65 + Math.sin(opts.time * 10) * 0.35;
    spots.push({ id: "bow-narayana", x: px, y: py, w: pw, h: ph });
    ctx.save();
    ctx.fillStyle = "rgba(32, 16, 56, 0.92)";
    ctx.strokeStyle = `rgba(215, 196, 255, ${pulse})`;
    ctx.lineWidth = 2.5;
    round(ctx, px, py, pw, ph, 10);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillStyle = "#f4eeff";
    ctx.font = `700 15px ${DISPLAY}`;
    ctx.fillText("BOW  ·  PRANAM (S)", w / 2, py + 22);
    ctx.font = `11px ${FONT}`;
    ctx.fillStyle = "rgba(215, 196, 255, 0.9)";
    ctx.fillText("Hold fire & bow to survive Narayanastra", w / 2, py + 38);
    ctx.restore();
  }

  if (opts.dodge) {
    const d = opts.dodge;
    const bs = 54;
    const by = h - 86 + 8;
    const dodgeX = dodgeButtonXs(w, bs);
    for (const [id, bx, glyph] of [["dodge-l", dodgeX.left, "◀"], ["dodge-r", dodgeX.right, "▶"]] as const) {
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

export function drawBanner(ctx: CanvasRenderingContext2D, w: number, h: number, title: string, sub: string, arc = "", story = ""): void {
  ctx.fillStyle = "rgba(6, 3, 10, 0.52)";
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = "center";
  if (arc) {
    ctx.fillStyle = "rgba(230, 193, 90, 0.85)";
    ctx.font = `700 13px ${DISPLAY}`;
    ctx.fillText(arc.toUpperCase(), w / 2, h * 0.44 - 52);
  }
  ctx.fillStyle = "#f6e2a8";
  ctx.font = `700 48px ${DISPLAY}`;
  ctx.fillText(title, w / 2, h * 0.44);
  ctx.font = `18px ${FONT}`;
  ctx.fillStyle = "#f0d2b4";
  ctx.fillText(sub, w / 2, h * 0.44 + 34);
  if (story) {
    ctx.font = `italic 15px ${FONT}`;
    ctx.fillStyle = "rgba(255, 240, 214, 0.86)";
    ctx.fillText(story, w / 2, h * 0.44 + 66);
  }
}

export interface MantraCutInView {
  warriorId: Archer["warriorId"];
  warriorName: string;
  facing: 1 | -1;
  astra: AstraId;
  /** 0..1 progress across the cut-in (0..0.5 = Side View, 0.5..1 = Front View). */
  progress: number;
  time: number;
}

/**
 * Skippable pre-astra Mantra invocation cut-in:
 * - First half (`progress < 0.5`): Side-view profile focus with eyes closed & mantra chant.
 * - Second half (`progress >= 0.5`): Front-view close-up with glowing eyes & cosmic aura flare.
 */
export function drawMantraCutIn(ctx: CanvasRenderingContext2D, w: number, h: number, view: MantraCutInView): Hotspot[] {
  const spots: Hotspot[] = [];
  const def = ASTRAS[view.astra];
  const isFront = view.progress >= 0.5;
  const localT = isFront ? (view.progress - 0.5) * 2 : view.progress * 2;
  const bandH = Math.min(250, h * 0.44);
  const bandY = h * 0.5 - bandH * 0.5;

  ctx.save();
  // Dark cinematic letterbox + cosmic aura band.
  ctx.fillStyle = "rgba(4, 2, 10, 0.82)";
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createLinearGradient(0, bandY, w, bandY + bandH);
  grad.addColorStop(0, "rgba(12, 6, 22, 0.96)");
  grad.addColorStop(0.5, isFront ? "rgba(34, 18, 52, 0.94)" : "rgba(20, 12, 34, 0.94)");
  grad.addColorStop(1, "rgba(12, 6, 22, 0.96)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, bandY, w, bandH);

  // Glowing golden borders.
  ctx.strokeStyle = def.color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, bandY);
  ctx.lineTo(w, bandY);
  ctx.moveTo(0, bandY + bandH);
  ctx.lineTo(w, bandY + bandH);
  ctx.stroke();

  // Portrait stage: Side View shifts horizontally in profile; Front View centers dramatically.
  const cx = isFront ? w * 0.5 : w * (view.facing > 0 ? 0.24 : 0.76) + view.facing * localT * 18;
  const cy = bandY + bandH * 0.44;
  const r = Math.min(68, bandH * 0.32) * (isFront ? 1.05 + localT * 0.14 : 0.95 + localT * 0.06);

  // Divine halo behind portrait (flares strongly on Front View).
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = isFront ? 0.55 + localT * 0.35 : 0.25;
  const halo = ctx.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 2.2);
  halo.addColorStop(0, def.glow);
  halo.addColorStop(0.45, def.color);
  halo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Warrior portrait medallion (side-view framed in profile; front-view centered & illuminated).
  ctx.save();
  if (!isFront && view.facing < 0) {
    ctx.translate(cx, cy);
    ctx.scale(-1, 1);
    drawWarriorMedallion(ctx, view.warriorId, view.warriorName, 0, 0, r);
  } else {
    drawWarriorMedallion(ctx, view.warriorId, view.warriorName, cx, cy, r);
  }
  ctx.restore();

  // View angle tag & eye/aura flare on front view.
  ctx.textAlign = "center";
  ctx.font = `700 10px ${FONT}`;
  ctx.fillStyle = "rgba(255, 244, 214, 0.7)";
  ctx.fillText(isFront ? "INVOCATION  ·  FRONT VIEW" : "CONCENTRATION  ·  SIDE VIEW", cx, cy + r + 16);

  if (isFront) {
    // Glowing divine eye-flare / tilak shimmer.
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = def.glow;
    ctx.globalAlpha = 0.65 + Math.sin(view.time * 24) * 0.25;
    ctx.beginPath();
    ctx.ellipse(cx, cy - r * 0.14, r * 0.55, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Astra name + Devanagari + transliterated Sanskrit mantra.
  const textX = isFront ? w * 0.5 : w * (view.facing > 0 ? 0.6 : 0.4);
  const titleY = isFront ? bandY + 34 : bandY + bandH * 0.28;
  ctx.textAlign = "center";
  ctx.fillStyle = def.glow;
  ctx.font = `700 ${isFront ? 28 : 24}px ${DISPLAY}`;
  ctx.fillText(`${view.warriorName.toUpperCase()}  ·  ${def.callout}`, textX, titleY);

  const mantra = def.mantra;
  if (mantra) {
    const devY = isFront ? bandY + bandH - 52 : bandY + bandH * 0.54;
    const trY = isFront ? bandY + bandH - 24 : bandY + bandH * 0.74;
    ctx.fillStyle = "#fff6d8";
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText(mantra.devanagari, textX, devY);
    ctx.fillStyle = "rgba(248, 237, 212, 0.85)";
    ctx.font = `italic 14px ${FONT}`;
    ctx.fillText(`"${mantra.text}"`, textX, trY);
  }

  // Skip hotspot (clicking anywhere or pressing Space skips).
  button(ctx, spots, "mantra-skip", w - 188, h - 58, 164, 38, "Skip  (Space)");
  ctx.restore();
  return spots;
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
  ctx.fillStyle = "rgba(8, 5, 12, 0.84)";
  ctx.strokeStyle = "rgba(212, 175, 55, 0.5)";
  ctx.lineWidth = 1;
  round(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.stroke();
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
  ctx.font = `600 ${Math.round(15 * hudFontScale())}px ${DISPLAY}`;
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
