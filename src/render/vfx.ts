/**
 * Kaggle-rendered 16-frame (4x4) additive VFX flipbooks + dynamic elemental light halos.
 * Brings the Godot 2.5D combat glow and Supreme Chakra shockwave bursts to Canvas 2D.
 */
import { isSupremeAstra } from "../astras/clash";
import type { AstraId, Projectile } from "../engine/types";
import { getSheet, type SheetName } from "./assets";

export type VfxKind = "fire" | "lightning" | "water" | "cosmic";

export interface VfxBurst {
  x: number;
  y: number;
  kind: VfxKind;
  t: number;
  dur: number;
  size: number;
  rot: number;
  /** When true, render behind warriors so body-impact blasts don't obscure hit reactions. */
  behind?: boolean;
}

const SHEET_FOR: Record<VfxKind, SheetName> = {
  fire: "vfxFire",
  lightning: "vfxLightning",
  water: "vfxWater",
  cosmic: "vfxCosmic",
};

const LIGHT_COLOR_FOR: Record<VfxKind, [number, number, number]> = {
  fire: [255, 148, 52],
  lightning: [128, 224, 255],
  water: [92, 210, 245],
  cosmic: [255, 205, 96],
};

export function vfxKindFor(astra: AstraId, forceSupreme = false): VfxKind {
  if (forceSupreme || isSupremeAstra(astra)) return "cosmic";
  switch (astra) {
    case "agni":
    case "surya":
    case "bhargava":
      return "fire";
    case "vajra":
    case "indra":
    case "vasavi":
      return "lightning";
    case "varuna":
    case "parjanya":
    case "somastra":
    case "vayu":
      return "water";
    default:
      return "fire";
  }
}

export function astraLightRgb(astra: AstraId): [number, number, number] {
  if (astra === "naga" || astra === "nagapasha" || astra === "sammohana" || astra === "twashtra") {
    return [148, 242, 108];
  }
  return LIGHT_COLOR_FOR[vfxKindFor(astra)];
}

export class VfxPool {
  bursts: VfxBurst[] = [];

  clear(): void {
    this.bursts.length = 0;
  }

  spawn(x: number, y: number, astra: AstraId, scale = 1, supreme = false, behind = false): void {
    const isSup = supreme || isSupremeAstra(astra);
    const kind = vfxKindFor(astra, isSup);
    this.bursts.push({
      x,
      y,
      kind,
      t: 0,
      dur: isSup ? 0.62 : 0.44,
      size: (isSup ? 290 : 175) * scale,
      rot: (Math.random() - 0.5) * 0.8,
      behind,
    });
    if (this.bursts.length > 24) this.bursts.shift();
  }

  step(dt: number): void {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      this.bursts[i].t += dt;
      if (this.bursts[i].t >= this.bursts[i].dur) {
        this.bursts.splice(i, 1);
      }
    }
  }

  drawBursts(ctx: CanvasRenderingContext2D, behindOnly?: boolean): void {
    if (this.bursts.length === 0) return;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const b of this.bursts) {
      if (behindOnly !== undefined && Boolean(b.behind) !== behindOnly) continue;
      const img = getSheet(SHEET_FOR[b.kind]);
      if (!img) continue;
      const frac = Math.min(0.999, Math.max(0, b.t / b.dur));
      const frame = Math.min(15, Math.floor(frac * 16));
      const col = frame % 4;
      const row = Math.floor(frame / 4);
      const cw = img.naturalWidth / 4;
      const ch = img.naturalHeight / 4;
      const half = b.size * 0.5;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.rot + (b.kind === "cosmic" ? frac * 0.65 : 0));
      ctx.globalAlpha = Math.min(1, (1 - frac) * 2.2);
      ctx.drawImage(img, col * cw, row * ch, cw, ch, -half, -half, b.size, b.size);
      ctx.restore();
    }
    ctx.restore();
  }

  /** Soft additive radial light halos around flying divine Astras and active clash bursts. */
  drawDynamicLights(ctx: CanvasRenderingContext2D, projectiles: Projectile[], time: number): void {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    for (const p of projectiles) {
      if (!p.alive || p.astra === "basic") continue;
      const sup = isSupremeAstra(p.astra);
      const [r, g, b] = astraLightRgb(p.astra);
      const pulse = 1 + Math.sin(time * 16 + p.id) * 0.08;
      const radius = (sup ? 260 : 145) * pulse;
      const grad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, radius);
      grad.addColorStop(0, `rgba(${r},${g},${b},${sup ? 0.34 : 0.22})`);
      grad.addColorStop(0.45, `rgba(${r},${g},${b},${sup ? 0.14 : 0.08})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const b of this.bursts) {
      const frac = Math.min(1, b.t / b.dur);
      const [r, g, bCol] = LIGHT_COLOR_FOR[b.kind];
      const radius = b.size * (0.95 + frac * 0.55);
      const alpha = (1 - frac) * (b.kind === "cosmic" ? 0.38 : 0.24);
      const grad = ctx.createRadialGradient(b.x, b.y, 4, b.x, b.y, radius);
      grad.addColorStop(0, `rgba(${r},${g},${bCol},${alpha})`);
      grad.addColorStop(1, `rgba(${r},${g},${bCol},0)`);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(b.x, b.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
