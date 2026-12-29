import type { AstraId, BowId, WarriorId } from "../engine/types";
import { BOWS } from "../progression/bows";
import { RIG_PARTS } from "./rigparts.generated";
// Sheets are pre-processed (background removed, downscaled, WebP) by tools/build_sprites.py.
import warriorsUrl from "../assets/sprites/warriors.webp";
import bowsUrl from "../assets/sprites/bows.webp";
import astrasUrl from "../assets/sprites/astras.webp";
import chariotBodyUrl from "../assets/sprites/chariot-body.webp";
import chariotFlagUrl from "../assets/sprites/chariot-flag.webp";
import chariotWheelLUrl from "../assets/sprites/chariot-wheel-l.webp";
import chariotWheelRUrl from "../assets/sprites/chariot-wheel-r.webp";
import sceneSkyUrl from "../assets/sprites/scene-sky.webp";
import sceneMountainsUrl from "../assets/sprites/scene-mountains.webp";
import sceneCampUrl from "../assets/sprites/scene-camp.webp";
import sceneForeUrl from "../assets/sprites/scene-fore.webp";
import effectsUrl from "../assets/sprites/effects.webp";
import effects2Url from "../assets/sprites/effects2.webp";
import astras2Url from "../assets/sprites/astras2.webp";
import horsesUrl from "../assets/sprites/horses.webp";
import arjunaRigUrl from "../assets/sprites/arjuna-rig.webp";
import karnaRigUrl from "../assets/sprites/karna-rig.webp";
import bheeshmaRigUrl from "../assets/sprites/bheeshma-rig.webp";
import ravanaRigUrl from "../assets/sprites/ravana-rig.webp";
import bhagadattaRigUrl from "../assets/sprites/bhagadatta-rig.webp";
import kumbhakarnaRigUrl from "../assets/sprites/kumbhakarna-rig.webp";
import ekalavyaRigUrl from "../assets/sprites/ekalavya-rig.webp";
import indrajitRigUrl from "../assets/sprites/indrajit-rig.webp";
import uttaraRigUrl from "../assets/sprites/uttara-rig.webp";
import jayadrathaRigUrl from "../assets/sprites/jayadratha-rig.webp";
import dronaRigUrl from "../assets/sprites/drona-rig.webp";
import ashwathamaRigUrl from "../assets/sprites/ashwathama-rig.webp";
import groundUrl from "../assets/sprites/ground.webp";
import astraIconsUrl from "../assets/sprites/astra-icons.webp";
import vfxFireUrl from "../assets/vfx/vfx-fire-burst.webp";
import vfxLightningUrl from "../assets/vfx/vfx-lightning-arc.webp";
import vfxWaterUrl from "../assets/vfx/vfx-water-splash.webp";
import vfxCosmicUrl from "../assets/vfx/vfx-cosmic-clash.webp";

export type SheetName =
  | "warriors"
  | "bows"
  | "astras"
  | "chariotBody"
  | "chariotFlag"
  | "chariotWheelL"
  | "chariotWheelR"
  | "sceneSky"
  | "sceneMountains"
  | "sceneCamp"
  | "sceneFore"
  | "effects"
  | "effects2"
  | "astras2"
  | "astraIcons"
  | "ground"
  | "arjunaRig"
  | "karnaRig"
  | "bheeshmaRig"
  | "ashwathamaRig"
  | "dronaRig"
  | "uttaraRig"
  | "jayadrathaRig"
  | "ekalavyaRig"
  | "indrajitRig"
  | "ravanaRig"
  | "bhagadattaRig"
  | "kumbhakarnaRig"
  | "horses"
  | "vfxFire"
  | "vfxLightning"
  | "vfxWater"
  | "vfxCosmic";

const SOURCES: Record<SheetName, string> = {
  warriors: warriorsUrl,
  bows: bowsUrl,
  astras: astrasUrl,
  chariotBody: chariotBodyUrl,
  chariotFlag: chariotFlagUrl,
  chariotWheelL: chariotWheelLUrl,
  chariotWheelR: chariotWheelRUrl,
  sceneSky: sceneSkyUrl,
  sceneMountains: sceneMountainsUrl,
  sceneCamp: sceneCampUrl,
  sceneFore: sceneForeUrl,
  effects: effectsUrl,
  effects2: effects2Url,
  astras2: astras2Url,
  astraIcons: astraIconsUrl,
  ground: groundUrl,
  arjunaRig: arjunaRigUrl,
  karnaRig: karnaRigUrl,
  bheeshmaRig: bheeshmaRigUrl,
  ashwathamaRig: ashwathamaRigUrl,
  dronaRig: dronaRigUrl,
  uttaraRig: uttaraRigUrl,
  jayadrathaRig: jayadrathaRigUrl,
  ekalavyaRig: ekalavyaRigUrl,
  indrajitRig: indrajitRigUrl,
  ravanaRig: ravanaRigUrl,
  bhagadattaRig: bhagadattaRigUrl,
  kumbhakarnaRig: kumbhakarnaRigUrl,
  horses: horsesUrl,
  vfxFire: vfxFireUrl,
  vfxLightning: vfxLightningUrl,
  vfxWater: vfxWaterUrl,
  vfxCosmic: vfxCosmicUrl,
};

const sheets: Record<SheetName, HTMLImageElement | null> = {
  warriors: null,
  bows: null,
  astras: null,
  chariotBody: null,
  chariotFlag: null,
  chariotWheelL: null,
  chariotWheelR: null,
  sceneSky: null,
  sceneMountains: null,
  sceneCamp: null,
  sceneFore: null,
  effects: null,
  effects2: null,
  astras2: null,
  astraIcons: null,
  ground: null,
  arjunaRig: null,
  karnaRig: null,
  bheeshmaRig: null,
  ashwathamaRig: null,
  dronaRig: null,
  uttaraRig: null,
  jayadrathaRig: null,
  ekalavyaRig: null,
  indrajitRig: null,
  ravanaRig: null,
  bhagadattaRig: null,
  kumbhakarnaRig: null,
  horses: null,
  vfxFire: null,
  vfxLightning: null,
  vfxWater: null,
  vfxCosmic: null,
};

const TOTAL = Object.keys(SOURCES).length;
let settled = 0;
const failed = new Set<SheetName>();
const CRITICAL_SHEETS: readonly SheetName[] = ["warriors", "bows", "astras", "sceneSky", "ground"];

export function loadAssets(): void {
  for (const name of Object.keys(SOURCES) as SheetName[]) {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      sheets[name] = img;
      settled += 1;
    };
    // A failed sheet falls back to the vector drawings, so loading still completes.
    img.onerror = () => {
      console.warn(`Astra: failed to load sprite sheet "${name}"`);
      failed.add(name);
      settled += 1;
    };
    img.src = SOURCES[name];
  }
}

export function failedAssets(): SheetName[] {
  return [...failed];
}

export function criticalAssetsFailed(): boolean {
  return CRITICAL_SHEETS.some((name) => failed.has(name));
}

/** The loaded sprite sheet image, or null until it has loaded. */
export function getSheet(name: SheetName): HTMLImageElement | null {
  return sheets[name];
}

/** Fraction of sprite sheets that have finished loading (successfully or not). */
export function assetProgress(): number {
  return settled / TOTAL;
}

export function assetsReady(): boolean {
  return settled >= TOTAL;
}

function cell(sheet: HTMLImageElement, col: number, row: number, cols: number, rows: number): [number, number, number, number] {
  const sw = sheet.naturalWidth / cols;
  const sh = sheet.naturalHeight / rows;
  return [col * sw, row * sh, sw, sh];
}

export function drawSlice(
  ctx: CanvasRenderingContext2D,
  name: SheetName,
  col: number,
  row: number,
  cols: number,
  rows: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
): boolean {
  const sheet = sheets[name];
  if (!sheet) return false;
  const [sx, sy, sw, sh] = cell(sheet, col, row, cols, rows);
  ctx.drawImage(sheet, sx, sy, sw, sh, dx, dy, dw, dh);
  return true;
}

const PORTRAITS = {
  ravana: { sheet: "ravanaRig", head: RIG_PARTS.ravana.head },
  bhagadatta: { sheet: "bhagadattaRig", head: RIG_PARTS.bhagadatta.head },
  kumbhakarna: { sheet: "kumbhakarnaRig", head: RIG_PARTS.kumbhakarna.head },
  uttara: { sheet: "uttaraRig", head: RIG_PARTS.uttara.head },
  jayadratha: { sheet: "jayadrathaRig", head: RIG_PARTS.jayadratha.head },
} as const;

export function warriorColumn(id: WarriorId | "none", name = ""): number {
  const n = name.toLowerCase();
  if (id === "karna" || n.includes("karna")) return 1;
  if (id === "bhishma" || id === "drona" || id === "bhagadatta" || id === "ravana" || n.includes("bhishma") || n.includes("drona")) return 2;
  if (id === "indrajit" || id === "ashwatthama" || id === "kumbhakarna" || n.includes("ashvat") || n.includes("meghan") || n.includes("indrajit")) return 3;
  return 0;
}

export function bowColumn(id: WarriorId | "none", bowId: BowId = "default"): number {
  const override = BOWS[bowId]?.spriteCol;
  if (override !== undefined) return override;
  if (id === "karna") return 1;
  if (id === "bhagadatta") return 2;
  if (id === "bhishma" || id === "drona" || id === "indrajit" || id === "ashwatthama" || id === "ravana" || id === "kumbhakarna") return 3;
  return 0;
}

export function arrowRow(id: AstraId): number {
  if (id === "agni" || id === "bhargava" || id === "vasavi") return 1;
  if (id === "varuna" || id === "parjanya" || id === "somastra") return 2;
  if (id === "naga" || id === "nagapasha") return 3;
  if (id === "vajra" || id === "surya" || id === "shabdavedhi") return 4;
  if (id === "brahma" || id === "narayana" || id === "pashupata" || id === "vaishnava" || id === "brahmashira") return 5;
  return 0;
}

export function drawWarriorMedallion(
  ctx: CanvasRenderingContext2D,
  id: WarriorId | "none",
  name: string,
  x: number,
  y: number,
  r: number,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = "#12080c";
  ctx.fill();
  ctx.clip();
  const sheet = sheets.warriors;
  const pid = id === "none" ? (/uttara/i.test(name) ? "uttara" : /jayadratha/i.test(name) ? "jayadratha" : "") : id;
  const portrait = pid in PORTRAITS ? PORTRAITS[pid as keyof typeof PORTRAITS] : undefined;
  const rigSheet = portrait ? sheets[portrait.sheet] : null;
  if (portrait && rigSheet) {
    // Warriors with a painted parts sheet use their head piece as the portrait.
    const h = portrait.head;
    const s = Math.min((r * 2.3) / h.w, (r * 2.4) / h.h);
    ctx.drawImage(rigSheet, h.x, h.y, h.w, h.h, x - (h.w * s) * 0.58, y - (h.h * s) * 0.55, h.w * s, h.h * s);
  } else if (sheet) {
    const col = warriorColumn(id, name);
    const [sx, sy, sw, sh] = cell(sheet, col, 0, 4, 1);
    ctx.drawImage(sheet, sx + sw * 0.18, sy + sh * 0.06, sw * 0.46, sh * 0.42, x - r * 1.05, y - r * 1.15, r * 2.1, r * 2.3);
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(212, 175, 55, 0.85)";
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function drawArrowGlyph(ctx: CanvasRenderingContext2D, id: AstraId, x: number, y: number, w: number, h: number): boolean {
  return drawSlice(ctx, "astras", 0, arrowRow(id), 1, 6, x - w / 2, y - h / 2, w, h);
}

/** Painted medallion cell (col,row in the 4x2 icon sheet) for astras that have one. */
const MEDALLION: Partial<Record<AstraId, [number, number]>> = {
  agni: [0, 0],
  bhargava: [0, 0],
  varuna: [1, 0],
  parjanya: [1, 0],
  vayu: [2, 0],
  naga: [3, 0],
  garuda: [0, 1],
  parvata: [1, 1],
  vajra: [2, 1],
  indra: [2, 1],
  surya: [3, 1],
};

/** Draws the painted medallion centred at (x,y) with the given diameter; false if none/not loaded. */
export function drawAstraMedallion(ctx: CanvasRenderingContext2D, id: AstraId, x: number, y: number, size: number): boolean {
  const m = MEDALLION[id];
  if (!m) return false;
  const pad = size * 0.14; // the sheet cell includes a glow margin around the ring
  const d = size + pad * 2;
  return drawSlice(ctx, "astraIcons", m[0], m[1], 4, 2, x - d / 2, y - d / 2, d, d);
}
