/** Settings/profile Save Code export, preview, and confirmed import. */
import type { Hotspot } from "../engine/types";
import { exportSaveEnvelope, importSaveEnvelope, type SaveEnvelope } from "../progression/saveStore";

const DISPLAY = "Cinzel, Palatino Linotype, Palatino, serif";
const FONT = "Inter, Segoe UI, sans-serif";

export interface SavePreview {
  ok: boolean;
  playerId?: string;
  renownPoints?: number;
  owned?: number;
  error?: string;
}

export function previewSaveCode(raw: string): SavePreview {
  try {
    const env = JSON.parse(raw) as Partial<SaveEnvelope>;
    if (!env || typeof env !== "object" || typeof env.schemaVersion !== "number" || !env.meta) {
      return { ok: false, error: "That Save Code is not valid." };
    }
    return {
      ok: true,
      playerId: typeof env.meta.playerId === "string" ? env.meta.playerId : "unknown",
      renownPoints: typeof env.meta.renownPoints === "number" ? env.meta.renownPoints : 0,
      owned: Array.isArray(env.meta.cosmetics?.owned) ? env.meta.cosmetics.owned.length : 0,
    };
  } catch {
    return { ok: false, error: "That Save Code is not valid." };
  }
}

export function exportSaveCode(storage?: Pick<Storage, "getItem">): string {
  return JSON.stringify(exportSaveEnvelope(storage));
}

export function applySaveCode(raw: string, storage?: Pick<Storage, "getItem" | "setItem">): boolean {
  return importSaveEnvelope(raw, storage);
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

function button(ctx: CanvasRenderingContext2D, spots: Hotspot[], id: string, x: number, y: number, w: number, h: number, label: string): void {
  spots.push({ id, x, y, w, h });
  ctx.fillStyle = "rgba(10, 5, 12, 0.72)";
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
}

export function drawSavePanel(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  toast: string,
  preview: SavePreview | null,
): Hotspot[] {
  const spots: Hotspot[] = [];
  ctx.fillStyle = "rgba(6, 3, 10, 0.78)";
  ctx.fillRect(0, 0, w, h);
  const pw = Math.min(520, w - 32);
  const ph = preview?.ok ? 392 : 332;
  const x = (w - pw) / 2;
  const y = (h - ph) / 2;
  ctx.fillStyle = "rgba(16, 8, 14, 0.94)";
  ctx.strokeStyle = "#f0d78c";
  ctx.lineWidth = 1.5;
  round(ctx, x, y, pw, ph, 10);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#f6e2a8";
  ctx.font = `700 28px ${DISPLAY}`;
  ctx.fillText("Profile & Saves", w / 2, y + 40);
  ctx.font = `13px ${FONT}`;
  ctx.fillStyle = "#f0d8c0";
  ctx.fillText("Export a Save Code, or import one to restore this device.", w / 2, y + 68);

  button(ctx, spots, "save-export", w / 2 - 150, y + 96, 300, 42, "Export Save Code");
  button(ctx, spots, "save-import", w / 2 - 150, y + 148, 300, 42, "Import Save Code");
  button(ctx, spots, "save-replay-ftue", w / 2 - 150, y + 200, 300, 42, "Replay Guided Tutorial");

  if (preview?.ok) {
    ctx.fillStyle = "#ffe39a";
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText(`Preview: ${preview.renownPoints} Renown  ·  ${preview.owned} cosmetics`, w / 2, y + 258);
    ctx.fillStyle = "#f0d8c0";
    ctx.fillText("Importing overwrites this device's campaign, raids, and Treasury.", w / 2, y + 278);
    button(ctx, spots, "save-import-confirm", w / 2 - 150, y + 296, 145, 40, "Overwrite");
    button(ctx, spots, "save-import-cancel", w / 2 + 5, y + 296, 145, 40, "Cancel");
  } else if (preview && !preview.ok) {
    ctx.fillStyle = "#ff8a7a";
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText(preview.error ?? "Invalid Save Code", w / 2, y + 258);
  }

  if (toast) {
    ctx.fillStyle = "#9be07a";
    ctx.font = `700 13px ${FONT}`;
    ctx.fillText(toast, w / 2, y + ph - 48);
  }
  button(ctx, spots, "save-back", w / 2 - 70, y + ph - 36, 140, 28, "Return");
  return spots;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through */
  }
  return false;
}

export async function readClipboard(): Promise<string | null> {
  try {
    if (navigator.clipboard?.readText) return await navigator.clipboard.readText();
  } catch {
    /* permission or unsupported */
  }
  if (typeof prompt === "function") return prompt("Paste your Save Code") ?? null;
  return null;
}
