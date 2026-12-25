/**
 * Edge-case checks for raid motion: speed, pause, view and flag switches, a second raid,
 * and a raid ending while corpses fade. Writes tmp/raid_capture/edge.json.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { join, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DIST = join(ROOT, "dist");
const OUT = join(ROOT, "tmp", "raid_capture");
const W = 1280;
const H = 720;

const MIME = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png",
  ".glb": "model/gltf-binary", ".woff2": "font/woff2", ".json": "application/json", ".svg": "image/svg+xml",
};

function chromePath() {
  for (const p of [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ]) if (existsSync(p)) return p;
  throw new Error("Chrome or Edge is required");
}

function serve() {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const url = decodeURIComponent((req.url || "/").split("?")[0]);
      let file = join(DIST, url === "/" ? "index.html" : url);
      if (!file.startsWith(DIST) || !existsSync(file)) file = join(DIST, "index.html");
      res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" });
      res.end(readFileSync(file));
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(typeof ev.data === "string" ? ev.data : ev.data.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
}

async function evaluate(cdp, expression) {
  const r = await cdp.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || "evaluate failed");
  return r.result?.value;
}

async function waitFor(cdp, expression, ms = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await evaluate(cdp, expression)) return;
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error(`timeout waiting for ${expression}`);
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const server = await serve();
  const origin = `http://127.0.0.1:${server.address().port}`;
  const dbg = 9333;
  const profile = join(OUT, ".chrome-edge");
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(profile, { recursive: true });
  const chrome = spawn(chromePath(), [
    `--remote-debugging-port=${dbg}`, `--user-data-dir=${profile}`, "--headless=new",
    "--use-gl=angle", `--window-size=${W},${H}`, "about:blank",
  ], { stdio: "ignore" });
  const notes = [];
  try {
    for (let i = 0; i < 50; i++) {
      try { await fetch(`http://127.0.0.1:${dbg}/json/version`); break; } catch { await new Promise((r) => setTimeout(r, 100)); }
    }
    const list = await fetch(`http://127.0.0.1:${dbg}/json/list`).then((r) => r.json());
    const page = list.find((t) => t.type === "page") || list[0];
    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { ws.addEventListener("open", resolve); ws.addEventListener("error", reject); });
    const cdp = new Cdp(ws);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    await cdp.send("Page.navigate", { url: `${origin}/index.html?capture=1&seed=17` });
    await waitFor(cdp, "!!window.__ASTRA_CAPTURE__");

    const boot = `(() => {
      const cap = window.__ASTRA_CAPTURE__;
      cap.setMotion(true);
      cap.openRaid(0, 17, "arjuna");
      cap.setArmy("padati", 8);
      const spots = cap.findSpots("defense", 4);
      spots.forEach((s, i) => cap.deploy("padati", s.x, s.y));
      return cap.info();
    })()`;
    notes.push({ step: "open", info: await evaluate(cdp, boot) });

    await evaluate(cdp, "window.__ASTRA_CAPTURE__.setSpeed(2)");
    notes.push({ step: "speed2", info: await evaluate(cdp, "window.__ASTRA_CAPTURE__.step(30); window.__ASTRA_CAPTURE__.info()") });

    await evaluate(cdp, "window.__ASTRA_CAPTURE__.setSpeed(1)");
    notes.push({ step: "speed1", info: await evaluate(cdp, "window.__ASTRA_CAPTURE__.step(10); window.__ASTRA_CAPTURE__.info()") });

    await evaluate(cdp, "window.__ASTRA_CAPTURE__.spectacle()");
    notes.push({ step: "slowMo", info: await evaluate(cdp, "window.__ASTRA_CAPTURE__.step(20); window.__ASTRA_CAPTURE__.info()") });

    await evaluate(cdp, "window.__ASTRA_CAPTURE__.pause(true)");
    const pausedA = await evaluate(cdp, "window.__ASTRA_CAPTURE__.info()");
    await evaluate(cdp, "window.__ASTRA_CAPTURE__.step(20)");
    const pausedB = await evaluate(cdp, "window.__ASTRA_CAPTURE__.info()");
    notes.push({
      step: "pause",
      held: JSON.stringify(pausedA.troops) === JSON.stringify(pausedB.troops),
      paused: pausedB.paused,
    });
    await evaluate(cdp, "window.__ASTRA_CAPTURE__.pause(false)");

    await evaluate(cdp, "window.__ASTRA_CAPTURE__.set3d(true); window.__ASTRA_CAPTURE__.step(1)");
    await waitFor(cdp, "window.__ASTRA_CAPTURE__.viewReady()", 20000);
    notes.push({ step: "switch3d", info: await evaluate(cdp, "window.__ASTRA_CAPTURE__.step(8); window.__ASTRA_CAPTURE__.info()") });

    await evaluate(cdp, "window.__ASTRA_CAPTURE__.set3d(false)");
    notes.push({ step: "switch2d", info: await evaluate(cdp, "window.__ASTRA_CAPTURE__.step(8); window.__ASTRA_CAPTURE__.info()") });

    await evaluate(cdp, "window.__ASTRA_CAPTURE__.setMotion(false)");
    notes.push({ step: "flagOff", info: await evaluate(cdp, "window.__ASTRA_CAPTURE__.step(8); window.__ASTRA_CAPTURE__.info()") });
    await evaluate(cdp, "window.__ASTRA_CAPTURE__.setMotion(true)");
    notes.push({ step: "flagOn", info: await evaluate(cdp, "window.__ASTRA_CAPTURE__.step(8); window.__ASTRA_CAPTURE__.info()") });

    notes.push({ step: "secondRaid", info: await evaluate(cdp, boot) });
    notes.push({ step: "secondRaidStep", info: await evaluate(cdp, "window.__ASTRA_CAPTURE__.step(20); window.__ASTRA_CAPTURE__.info()") });

    await evaluate(cdp, `(() => {
      const cap = window.__ASTRA_CAPTURE__;
      cap.openRaid(0, 19, "arjuna");
      cap.setArmy("padati", 6);
      cap.findSpots("defense", 6).forEach((s) => cap.deploy("padati", s.x, s.y));
    })()`);
    let endInfo = null;
    for (let i = 0; i < 40; i++) {
      await evaluate(cdp, "window.__ASTRA_CAPTURE__.step(30)");
      endInfo = await evaluate(cdp, "window.__ASTRA_CAPTURE__.info()");
      if (endInfo.stage === "over" || (endInfo.corpses ?? 0) > 0) break;
    }
    notes.push({ step: "endOrCorpses", info: endInfo });
    if (endInfo && endInfo.stage !== "over") {
      for (let i = 0; i < 50; i++) {
        await evaluate(cdp, "window.__ASTRA_CAPTURE__.step(30)");
        endInfo = await evaluate(cdp, "window.__ASTRA_CAPTURE__.info()");
        if (endInfo.stage === "over") break;
      }
    }
    notes.push({ step: "afterEnd", info: await evaluate(cdp, "window.__ASTRA_CAPTURE__.step(20); window.__ASTRA_CAPTURE__.info()") });

    writeFileSync(join(OUT, "edge.json"), JSON.stringify({ notes }, null, 2));
    ws.close();
  } finally {
    chrome.kill();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
