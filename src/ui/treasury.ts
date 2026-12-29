/**
 * Non-P2W Treasury cosmetics shop. Purchases spend raid gold/grain and persist
 * owned/equipped state on AccountMeta.
 */
import type { Hotspot } from "../engine/types";
import {
  COSMETICS,
  canPurchaseCosmetic,
  equipCosmetic,
  purchaseCosmetic,
  type CosmeticDef,
} from "../progression/cosmetics";
import { renownRankFor } from "../progression/renown";
import type { AccountMeta } from "../progression/saveStore";
import type { RaidProgress } from "../raid/engine";

const DISPLAY = "Cinzel, Palatino Linotype, Palatino, serif";
const FONT = "Inter, Segoe UI, sans-serif";

export interface TreasuryBuyResult {
  ok: boolean;
  meta: AccountMeta;
  gold: number;
  grain: number;
  reason?: string;
}

export function buyTreasuryCosmetic(
  meta: AccountMeta,
  progress: Pick<RaidProgress, "gold" | "grain">,
  id: string,
): TreasuryBuyResult {
  const rank = renownRankFor(meta.renownPoints).rank;
  const bought = purchaseCosmetic(meta.cosmetics, id, { gold: progress.gold, grain: progress.grain }, rank);
  if (!bought.ok) {
    return { ok: false, meta, gold: progress.gold, grain: progress.grain, reason: bought.reason };
  }
  return {
    ok: true,
    meta: { ...meta, cosmetics: bought.state },
    gold: bought.gold,
    grain: bought.grain,
  };
}

export function equipTreasuryCosmetic(meta: AccountMeta, id: string): AccountMeta {
  return { ...meta, cosmetics: equipCosmetic(meta.cosmetics, id) };
}

export function cosmeticLockReason(
  def: CosmeticDef,
  meta: AccountMeta,
  gold: number,
  grain: number,
): string | null {
  const rank = renownRankFor(meta.renownPoints).rank;
  const check = canPurchaseCosmetic(def.id, gold, grain, rank, meta.cosmetics.owned);
  if (check.ok) return null;
  if (check.reason === "owned") return "Owned";
  if (check.reason === "renown") return `Rank ${def.minRenownRank}`;
  if (check.reason === "funds") return "Need more Treasury";
  return "Unavailable";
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

function button(
  ctx: CanvasRenderingContext2D, spots: Hotspot[], id: string, x: number, y: number, w: number, h: number, label: string, fill: string,
): void {
  spots.push({ id, x, y, w, h });
  ctx.fillStyle = fill;
  ctx.strokeStyle = "#2a180c";
  ctx.lineWidth = 1.6;
  round(ctx, x, y, w, h, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#fff8e8";
  ctx.font = `700 12px ${DISPLAY}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
}

/** Draws the 8-cosmetic Treasury shop. `idPrefix` is `raid` on the map and `ashram` in the Ashram. */
export function drawTreasuryShop(
  ctx: CanvasRenderingContext2D,
  spots: Hotspot[],
  w: number,
  h: number,
  meta: AccountMeta,
  gold: number,
  grain: number,
  idPrefix: "raid" | "ashram",
  note: string,
): void {
  ctx.fillStyle = "rgba(15, 8, 4, 0.62)";
  ctx.fillRect(0, 0, w, h);
  spots.push({ id: `${idPrefix}-treasury-close`, x: 0, y: 0, w, h });
  const pw = Math.min(720, w - 20);
  const ph = Math.min(520, h - 16);
  const x = (w - pw) / 2;
  const y = (h - ph) / 2;
  ctx.fillStyle = "rgba(52, 32, 20, 0.97)";
  ctx.strokeStyle = "#f0d78c";
  ctx.lineWidth = 2;
  round(ctx, x, y, pw, ph, 14);
  ctx.fill();
  ctx.stroke();
  spots.push({ id: `${idPrefix}-treasury-panel`, x, y, w: pw, h: ph });

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffe39a";
  ctx.font = `700 22px ${DISPLAY}`;
  ctx.fillText("Treasury", x + 18, y + 28);
  ctx.font = `600 13px ${FONT}`;
  ctx.fillStyle = "#f3e2bd";
  ctx.fillText(`${gold} gold  ·  ${grain} grain  ·  cosmetics only`, x + 140, y + 30);

  const cols = pw > 560 ? 2 : 1;
  const rows = Math.ceil(COSMETICS.length / cols);
  const gap = 8;
  const cardW = (pw - 28 - (cols - 1) * gap) / cols;
  const cardH = Math.min(88, (ph - 78) / rows - 6);
  COSMETICS.forEach((def, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cx = x + 14 + col * (cardW + gap);
    const cy = y + 52 + row * (cardH + 6);
    const owned = meta.cosmetics.owned.includes(def.id);
    const equipped = meta.cosmetics.equipped[def.slot] === def.id;
    ctx.fillStyle = equipped ? "rgba(90, 58, 22, 0.95)" : "rgba(28, 16, 10, 0.9)";
    ctx.strokeStyle = equipped ? "#ffd24a" : "rgba(240,215,140,0.4)";
    round(ctx, cx, cy, cardW, cardH, 8);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffe39a";
    ctx.font = `700 13px ${DISPLAY}`;
    ctx.fillText(def.name, cx + 10, cy + 16);
    ctx.font = `500 11px ${FONT}`;
    ctx.fillStyle = "#e8d8bc";
    ctx.fillText(`${def.slot}  ·  ${def.gold}g  ${def.grain}gr  ·  rank ${def.minRenownRank}`, cx + 10, cy + 34);
    const bw = 78;
    const bh = 28;
    const bx = cx + cardW - bw - 8;
    const by = cy + (cardH - bh) / 2;
    ctx.fillStyle = "rgba(243,226,189,0.8)";
    ctx.fillText(def.blurb, cx + 10, cy + 50, cardW - bw - 24);
    if (owned) {
      button(ctx, spots, `${idPrefix}-cosmetic-equip-${def.id}`, bx, by, bw, bh, equipped ? "Equipped" : "Equip", equipped ? "#4caf50" : "#3f8fd6");
    } else {
      const lock = cosmeticLockReason(def, meta, gold, grain);
      button(
        ctx, spots, `${idPrefix}-cosmetic-buy-${def.id}`, bx, by, bw, bh,
        lock ?? "Buy",
        lock ? "#6d5a4a" : "#c9542a",
      );
    }
  });

  if (note) {
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffd86b";
    ctx.font = `700 12px ${FONT}`;
    ctx.fillText(note, w / 2, y + ph - 16);
  }
}
