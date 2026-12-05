import "./style.css";
import { Game } from "./game/Game";
import { loadAssets } from "./render/assets";

loadAssets();

const canvas = document.querySelector<HTMLCanvasElement>("#game");
if (!canvas) throw new Error("Missing canvas");

const game = new Game(canvas);
let last = performance.now();

function frame(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.frame(dt);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
