import "@fontsource/cinzel/600.css";
import "@fontsource/cinzel/700.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "./style.css";
import { Game } from "./game/Game";
import { loadAssets } from "./render/assets";

loadAssets();

const canvas = document.querySelector<HTMLCanvasElement>("#game");
if (!canvas) throw new Error("Missing canvas");

const game = new Game(canvas);

// Canvas text does not trigger web-font loading, so request the faces explicitly and
// start the loop once they are ready (or after a short timeout, using fallback fonts).
const fonts = Promise.all(
  ["700 20px Cinzel", "600 20px Cinzel", "500 14px Inter", "600 14px Inter"].map((f) => document.fonts.load(f)),
).catch(() => undefined);
const timeout = new Promise((resolve) => setTimeout(resolve, 2000));

let last = performance.now();

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.frame(dt);
  requestAnimationFrame(frame);
}

void Promise.race([fonts, timeout]).then(() => {
  last = performance.now();
  requestAnimationFrame(frame);
});

// Offline support. Skipped in dev so the service worker never serves stale modules.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((err) => {
      console.warn("Astra: service worker registration failed", err);
    });
  });
}
