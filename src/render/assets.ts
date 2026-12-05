import type { AstraId, WarriorId } from "../engine/types";
import warriorsUrl from "../../Images/Warriors.png";
import bowsUrl from "../../Images/Bows.png";
import astrasUrl from "../../Images/Astras.png";
import chariotUrl from "../../Images/Charriot.png";

export type SheetName = "warriors" | "bows" | "astras" | "chariot";

const sheets: Record<SheetName, HTMLCanvasElement | null> = {
  warriors: null,
  bows: null,
  astras: null,
  chariot: null,
};

function punch(img: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return canvas;
  ctx.drawImage(img, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const d = image.data;
  const w = canvas.width;
  const h = canvas.height;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const bg = (p: number) => {
    const i = p * 4;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    return max < 34 && max - min < 18;
  };
  const seed = (p: number) => {
    if (p < 0 || p >= w * h || seen[p] || !bg(p)) return;
    seen[p] = 1;
    stack.push(p);
  };
  for (let x = 0; x < w; x++) {
    seed(x);
    seed((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    seed(y * w);
    seed(y * w + w - 1);
  }
  while (stack.length) {
    const p = stack.pop() as number;
    d[p * 4 + 3] = 0;
    const x = p % w;
    if (x > 0) seed(p - 1);
    if (x + 1 < w) seed(p + 1);
    if (p >= w) seed(p - w);
    if (p + w < w * h) seed(p + w);
  }
  for (let y = Math.floor(h * 0.8); y < h; y++) {
    for (let x = Math.floor(w * 0.86); x < w; x++) d[(y * w + x) * 4 + 3] = 0;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function load(url: string, name: SheetName): void {
  const img = new Image();
  img.onload = () => {
    sheets[name] = punch(img);
  };
  img.src = url;
}

export function loadAssets(): void {
  load(warriorsUrl, "warriors");
  load(bowsUrl, "bows");
  load(astrasUrl, "astras");
  load(chariotUrl, "chariot");
}

export function assetsReady(): boolean {
  return Boolean(sheets.warriors && sheets.bows && sheets.astras && sheets.chariot);
}

function cell(sheet: HTMLCanvasElement, col: number, row: number, cols: number, rows: number): [number, number, number, number] {
  const sw = sheet.width / cols;
  const sh = sheet.height / rows;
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

export function warriorColumn(id: WarriorId | "none", name = ""): number {
  const n = name.toLowerCase();
  if (id === "karna" || n.includes("karna")) return 1;
  if (id === "bhishma" || id === "drona" || n.includes("bhishma") || n.includes("drona")) return 2;
  if (id === "indrajit" || id === "ashwatthama" || n.includes("ashvat") || n.includes("meghan") || n.includes("indrajit")) return 3;
  return 0;
}

export function bowColumn(id: WarriorId | "none"): number {
  if (id === "karna") return 1;
  if (id === "rama" || id === "lakshmana") return 2;
  if (id === "bhishma" || id === "drona" || id === "indrajit" || id === "ashwatthama") return 3;
  return 0;
}

export function arrowRow(id: AstraId): number {
  if (id === "agni" || id === "bhargava") return 1;
  if (id === "varuna" || id === "parjanya") return 2;
  if (id === "naga") return 3;
  if (id === "vajra" || id === "surya") return 4;
  if (id === "brahma" || id === "narayana") return 5;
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
  if (sheet) {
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
