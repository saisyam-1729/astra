import "@fontsource/cinzel/600.css";
import "@fontsource/cinzel/700.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "./style.css";
import { Game } from "./game/Game";
import { assetsReady, criticalAssetsFailed, loadAssets } from "./render/assets";
import { mulberry32, type TroopId } from "./raid/model";
import type { WarriorId } from "./engine/types";
import { bootstrapCloudSyncFromEnv } from "./progression/supabaseCloud";
import { bootstrapAnalyticsFromEnv, flushAnalytics } from "./telemetry/supabaseAnalytics";
import { trackLifecycle } from "./ui/lifecycle";
import { hideBootSplash, paintBootVersion, showRecoveryBanner } from "./ui/bootShell";
import { sanitizeErrorMessage, webglAvailable } from "./ui/release";

const captureParams = typeof location !== "undefined" ? new URLSearchParams(location.search) : null;
const captureMode = captureParams?.get("capture") === "1";
if (captureMode) {
  const seed = Number(captureParams?.get("seed") ?? "1") || 1;
  Math.random = mulberry32(seed);
}

bootstrapAnalyticsFromEnv();
bootstrapCloudSyncFromEnv();
paintBootVersion();

let capturingError = false;
function captureRuntimeError(raw: unknown): void {
  if (capturingError) return;
  capturingError = true;
  try {
    trackLifecycle("error_captured", { message: sanitizeErrorMessage(raw) });
  } catch {
    /* never let telemetry break the page */
  } finally {
    capturingError = false;
  }
}

window.addEventListener("error", (ev) => {
  captureRuntimeError(ev.error ?? ev.message);
});
window.addEventListener("unhandledrejection", (ev) => {
  captureRuntimeError(ev.reason);
});
const flushOnHide = (): void => {
  void flushAnalytics();
};
window.addEventListener("pagehide", flushOnHide);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) flushOnHide();
});

loadAssets();

const canvas = document.querySelector<HTMLCanvasElement>("#game");
if (!canvas) throw new Error("Missing canvas");

let game: Game;
try {
  game = new Game(canvas);
} catch (err) {
  captureRuntimeError(err);
  showRecoveryBanner(
    "canvas",
    () => location.reload(),
    () => undefined,
  );
  throw err;
}

const bootStarted = performance.now();
function watchBoot(): void {
  if (criticalAssetsFailed()) {
    captureRuntimeError("Critical asset failed to load");
    showRecoveryBanner(
      "assets",
      () => location.reload(),
      () => game.captureSet3d(false),
    );
    return;
  }
  if (assetsReady() || performance.now() - bootStarted > 8000) {
    hideBootSplash();
    return;
  }
  requestAnimationFrame(watchBoot);
}

if (!webglAvailable()) {
  showRecoveryBanner(
    "webgl",
    () => location.reload(),
    () => game.captureSet3d(false),
  );
} else {
  watchBoot();
}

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

if (captureMode) {
  const api = {
    openRaid(chapter: number, seed: number, heroId?: WarriorId) {
      if (typeof seed === "number") Math.random = mulberry32(seed);
      game.captureOpenRaid(chapter, seed, heroId);
    },
    setArmy(id: TroopId, n: number) {
      game.captureSetArmy(id, n);
    },
    deploy(id: TroopId, x: number, y: number) {
      return game.captureDeploy(id, x, y);
    },
    deployHero(x: number, y: number) {
      return game.captureDeployHero(x, y);
    },
    heroAbility() {
      return game.captureHeroAbility();
    },
    findSpot(near?: "wall" | "defense" | "resource" | "commander" | "edge") {
      return game.captureFindSpot(near);
    },
    findSpots(near?: "wall" | "defense" | "resource" | "commander" | "edge", count?: number) {
      return game.captureFindSpots(near, count);
    },
    army() {
      return game.captureArmy();
    },
    project(x: number, y: number) {
      return game.captureProject(x, y);
    },
    lookAt(x: number, y: number, zoom?: number) {
      game.captureLookAt(x, y, zoom);
    },
    step(frames: number) {
      return game.captureStep(frames);
    },
    set3d(on: boolean) {
      game.captureSet3d(on);
    },
    viewReady() {
      return game.captureViewReady();
    },
    setMotion(on: boolean) {
      game.captureSetMotion(on);
    },
    setSpeed(speed: 1 | 2) {
      game.captureSetSpeed(speed);
    },
    pause(on: boolean) {
      game.capturePause(on);
    },
    spectacle() {
      game.captureSpectacle();
    },
    info() {
      return game.captureInfo();
    },
    canvas() {
      return canvas;
    },
  };
  (window as unknown as { __ASTRA_CAPTURE__: typeof api }).__ASTRA_CAPTURE__ = api;
  void Promise.race([fonts, timeout]).then(() => {
    game.captureStep(1);
  });
} else {
  void Promise.race([fonts, timeout]).then(() => {
    last = performance.now();
    requestAnimationFrame(frame);
  });
}

// Offline support. Skipped in dev so the service worker never serves stale modules.
if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((err) => {
      console.warn("Astra: service worker registration failed", err);
    });
  });
}
