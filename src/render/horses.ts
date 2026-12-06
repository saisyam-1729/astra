/**
 * The chariot team: a harnessed pair drawn ahead of each chariot (see tools/build_horses.py).
 * Standing legs are separate pieces so the near forefoot can paw when the chariot is jolted or,
 * now and then, out of restlessness. Everything sits still under reduced motion.
 */
import type { Archer } from "../engine/types";
import { settings } from "../engine/settings";
import { getSheet } from "./assets";
import { chariotBounce } from "./rigs";

const ATLAS = {
  body: { x: 0, y: 0, w: 724, h: 320 },
  hind: { x: 0, y: 320, w: 154, h: 268 },
  fore: { x: 0, y: 588, w: 122, h: 254 },
  paw: { x: 0, y: 842, w: 172, h: 258 },
};
/** Leg attachment points in body-atlas pixels. */
const HIND_AT = { x: 130, y: 235 };
const FORE_AT = { x: 430, y: 235 };
const PAW_AT = { x: 418, y: 235 };
const FEET = 503;
const SCALE = 0.3;
/** Where the team starts, ahead of the chariot's centre (world px, in the facing direction). */
const AHEAD = 84;
/** World y of the hooves relative to the archer (matches the chariot's wheel line). */
const GROUND = 95;

const pawing = new WeakMap<Archer, { paw: number; t: number }>();

export function drawHorses(ctx: CanvasRenderingContext2D, a: Archer, time: number): boolean {
  const sheet = getSheet("horses");
  if (!sheet) return false;
  const calm = settings().reducedMotion;
  const st = pawing.get(a) ?? { paw: 0, t: time };
  const dt = Math.max(0, Math.min(0.1, time - st.t));
  let paw = st.paw;
  if (!calm) {
    const jolt = Math.abs(chariotBounce(a)) > 4;
    const restless = (time * 0.17 + (a.facing > 0 ? 0 : 0.5)) % 1 < 0.09;
    if (jolt) paw = Math.max(paw, 0.7);
    else if (restless && paw <= 0) paw = 0.8;
    paw = Math.max(0, paw - dt);
  } else paw = 0;
  pawing.set(a, { paw, t: time });

  const hurt = a.horseHit;
  if (hurt > 0.5) paw = Math.max(paw, 0.6);
  pawing.set(a, { paw, t: time });
  const breathe = calm || a.horsesDown ? 0 : Math.sin(time * 1.7 + (a.facing > 0 ? 0 : 2)) * 1.1;
  const bob = calm ? 0 : chariotBounce(a) * 0.5;
  const piece = (k: keyof typeof ATLAS, x: number, y: number, extra = 0): void => {
    const s = ATLAS[k];
    ctx.drawImage(sheet, s.x, s.y, s.w, s.h, x, y + extra, s.w, s.h);
  };

  ctx.save();
  ctx.translate(a.x + a.facing * AHEAD - a.facing * hurt * 7, a.y + GROUND + bob);
  if (a.facing < 0) ctx.scale(-1, 1);
  if (a.horsesDown) {
    // Collapsed in the traces: the body sinks and lists forward, legs folded out of sight.
    ctx.translate(40, 8);
    ctx.rotate(0.16);
    ctx.globalAlpha = 0.92;
  }
  ctx.scale(SCALE, SCALE);
  ctx.translate(0, -FEET + (a.horsesDown ? 70 : 0));
  if (!a.horsesDown) {
    piece("hind", HIND_AT.x, HIND_AT.y);
    if (paw > 0) piece("paw", PAW_AT.x, PAW_AT.y);
    else piece("fore", FORE_AT.x, FORE_AT.y);
  }
  piece("body", 0, 0, breathe / SCALE);
  if (hurt > 0.02) {
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = hurt * 0.5;
    piece("body", 0, 0, breathe / SCALE);
  }
  ctx.restore();
  return true;
}
