/**
 * Deterministic raid capture. Serves dist/, opens ?capture=1, steps the raid, writes
 * cropped frames, contact sheets and summary.json under tmp/raid_capture/.
 *
 * Uses the installed Chrome or Edge over the DevTools protocol. No extra npm packages.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { join, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { SCENARIOS, pageScript } from "./scenarios.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const DIST = join(ROOT, "dist");
const OUT = process.env.RAID_CAPTURE_OUT || join(ROOT, "tmp", "raid_capture");
const W = 1280;
const H = 720;
const SEED = 17;

const MIME = {
  ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png",
  ".jpg": "image/jpeg", ".webp": "image/webp", ".glb": "model/gltf-binary", ".woff": "font/woff",
  ".woff2": "font/woff2", ".json": "application/json", ".svg": "image/svg+xml", ".wasm": "application/wasm",
};

function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  ].filter(Boolean);
  for (const p of candidates) if (existsSync(p)) return p;
  throw new Error("Chrome or Edge is required for raid capture");
}

function serve(root = DIST) {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      const url = decodeURIComponent((req.url || "/").split("?")[0]);
      let file = join(root, url === "/" ? "index.html" : url);
      if (!file.startsWith(root) || !existsSync(file)) file = join(root, "index.html");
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

async function connect(port) {
  const list = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
  const page = list.find((t) => t.type === "page") || list[0];
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve);
    ws.addEventListener("error", reject);
  });
  const cdp = new Cdp(ws);
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  return { cdp, ws };
}

async function evaluate(cdp, expression) {
  const r = await cdp.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || r.exceptionDetails.exception?.description || "evaluate failed");
  return r.result?.value;
}

async function waitFor(cdp, expression, ms = 15000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await evaluate(cdp, expression)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`timeout waiting for ${expression}`);
}

async function cropBox(_cdp, scenario) {
  if (scenario.fullArmy) return { x: 40, y: 40, width: 1200, height: 600 };
  return { x: 280, y: 80, width: 720, height: 520 };
}

async function shot(cdp, clip) {
  const r = await cdp.send("Page.captureScreenshot", { format: "png", clip: { ...clip, scale: 1 } });
  return Buffer.from(r.data, "base64");
}

async function runOne(cdp, origin, scenario, motion, view3d, bucket) {
  const dir = join(OUT, bucket);
  mkdirSync(dir, { recursive: true });
  for (let i = 0; i < 60; i++) {
    const stale = join(dir, `${scenario.id}-${scenario.name}-${String(i).padStart(2, "0")}.png`);
    if (existsSync(stale)) rmSync(stale, { force: true });
  }
  const url = `${origin}/index.html?capture=1&seed=${SEED}`;
  await cdp.send("Page.navigate", { url });
  await waitFor(cdp, "!!window.__ASTRA_CAPTURE__");
  const setup = await evaluate(cdp, pageScript(scenario, motion, view3d));
  if (view3d) {
    await evaluate(cdp, "window.__ASTRA_CAPTURE__.set3d(true)");
    await evaluate(cdp, "window.__ASTRA_CAPTURE__.step(1)");
    await waitFor(cdp, "window.__ASTRA_CAPTURE__.viewReady()", 20000);
    await evaluate(cdp, "window.__ASTRA_CAPTURE__.step(2)");
  }
  if (!scenario.fullArmy) {
    await evaluate(cdp, `(() => {
      const cap = window.__ASTRA_CAPTURE__;
      const t = cap.info().troops[0];
      if (t) cap.lookAt(t.x, t.y, 2.45);
      cap.step(1);
    })()`);
  }
  if (scenario.fullArmy) {
    await evaluate(cdp, "window.__ASTRA_CAPTURE__.step(20)");
  }
  const frames = [];
  const stats = [];
  const total = scenario.frames;
  const shotEvery = scenario.fullArmy ? 10 : 6;
  let maxCorpses = 0;
  let clip = await cropBox(cdp, scenario);
  for (let i = 0; i < total; i += 2) {
    if (scenario.ability && i === 48) await evaluate(cdp, "window.__ASTRA_CAPTURE__.heroAbility()");
    const st = await evaluate(cdp, "window.__ASTRA_CAPTURE__.step(2)");
    stats.push(st);
    if (i % shotEvery === 0) {
      const snap = await evaluate(cdp, `(() => {
        const cap = window.__ASTRA_CAPTURE__;
        const inf = cap.info();
        if (!${scenario.fullArmy ? "true" : "false"}) {
          const ts = inf.troops;
          if (ts.length) {
            const x = ts.reduce((s, t) => s + t.x, 0) / ts.length;
            const y = ts.reduce((s, t) => s + t.y, 0) / ts.length;
            cap.lookAt(x, y, 2.45);
          }
        }
        return { corpses: inf.corpses || 0 };
      })()`);
      if (snap && snap.corpses > maxCorpses) maxCorpses = snap.corpses;
      const png = await shot(cdp, clip);
      const file = `${scenario.id}-${scenario.name}-${String(frames.length).padStart(2, "0")}.png`;
      writeFileSync(join(dir, file), png);
      frames.push({ file, step: i + 2 });
    }
  }
  const timed = stats.slice(scenario.fullArmy ? 4 : 1);
  const avg = timed.reduce((s, x) => s + (x.frameMs || 0), 0) / Math.max(1, timed.length);
  const last = stats[stats.length - 1] || { frameMs: 0, drawCalls: 0, unitDrawCalls: 0 };
  const maxUnitDraws = stats.reduce((m, x) => Math.max(m, x.unitDrawCalls || 0), 0);
  const maxSceneDraws = stats.reduce((m, x) => Math.max(m, x.drawCalls || 0), 0);
  const finalInfo = await evaluate(cdp, "window.__ASTRA_CAPTURE__.info()");
  const compactInfo = finalInfo
    ? {
        ...finalInfo,
        buildingCount: Array.isArray(finalInfo.buildings) ? finalInfo.buildings.length : 0,
        buildings: undefined,
      }
    : null;
  return {
    id: scenario.id,
    name: scenario.name,
    motion,
    view: view3d ? "3d" : "2d",
    frames: frames.length,
    deployed: setup?.deployed ?? 0,
    frameMs: Math.round(avg * 100) / 100,
    lastFrameMs: Math.round((last.frameMs || 0) * 100) / 100,
    drawCalls: maxSceneDraws,
    unitDrawCalls: maxUnitDraws,
    maxCorpses,
    info: compactInfo,
  };
}

async function sheetPng(cdp, bucket, scenario) {
  const dir = join(OUT, bucket);
  const files = [];
  for (let i = 0; i < 60; i++) {
    const f = `${scenario.id}-${scenario.name}-${String(i).padStart(2, "0")}.png`;
    if (existsSync(join(dir, f))) files.push(f);
  }
  if (!files.length) return;
  const shotEvery = scenario.fullArmy ? 10 : 6;
  const dataUrls = files.map((f) => `data:image/png;base64,${readFileSync(join(dir, f)).toString("base64")}`);
  await cdp.send("Page.navigate", { url: "about:blank" });
  const title = `${bucket} · ${scenario.id}-${scenario.name} (${files.length} frames)`;
  const b64 = await evaluate(cdp, `(async () => {
    const urls = ${JSON.stringify(dataUrls)};
    const imgs = await Promise.all(urls.map((u) => new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = rej;
      im.src = u;
    })));
    const cols = Math.min(4, imgs.length);
    const rows = Math.ceil(imgs.length / cols);
    const cellW = 360;
    const cellH = Math.round(cellW * (imgs[0].naturalHeight / Math.max(1, imgs[0].naturalWidth)));
    const pad = 8, gap = 6, head = 28;
    const c = document.createElement('canvas');
    c.width = pad * 2 + cols * cellW + (cols - 1) * gap;
    c.height = pad * 2 + head + rows * cellH + (rows - 1) * gap;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#1a120c';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#f5dfb8';
    ctx.font = '600 15px monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText(${JSON.stringify(title)}, pad, pad + head / 2);
    imgs.forEach((im, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = pad + col * (cellW + gap);
      const y = pad + head + row * (cellH + gap);
      ctx.drawImage(im, x, y, cellW, cellH);
      const sec = ((idx * ${shotEvery} + 2) / 60).toFixed(2) + 's';
      const label = '#' + String(idx).padStart(2, '0') + ' ' + sec;
      ctx.fillStyle = 'rgba(18, 12, 8, 0.78)';
      ctx.fillRect(x + 4, y + 4, 88, 18);
      ctx.fillStyle = '#ffe8a8';
      ctx.font = '600 11px monospace';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x + 8, y + 13);
    });
    return c.toDataURL('image/png').split(',')[1];
  })()`);
  writeFileSync(join(dir, `${scenario.id}-${scenario.name}-sheet.png`), Buffer.from(b64, "base64"));
}

async function iconsShot(cdp, origin) {
  const dir = join(OUT, "icons");
  mkdirSync(dir, { recursive: true });
  for (const motion of [false, true]) {
    await cdp.send("Page.navigate", { url: `${origin}/index.html?capture=1&seed=${SEED}` });
    await waitFor(cdp, "!!window.__ASTRA_CAPTURE__");
    await evaluate(cdp, `window.__ASTRA_CAPTURE__.setMotion(${motion}); window.__ASTRA_CAPTURE__.openRaid(0, 17, "arjuna"); window.__ASTRA_CAPTURE__.step(1);`);
    const png = await shot(cdp, { x: 0, y: H - 130, width: W, height: 130 });
    writeFileSync(join(dir, motion ? "tray-motion-on.png" : "tray-motion-off.png"), png);
  }
}

async function main() {
  if (!existsSync(join(DIST, "index.html"))) throw new Error("run npm run build first");
  mkdirSync(OUT, { recursive: true });
  const server = await serve();
  const port = server.address().port;
  const origin = `http://127.0.0.1:${port}`;
  const dbg = 9222 + Math.floor(Math.random() * 200);
  const profile = join(OUT, ".chrome");
  rmSync(profile, { recursive: true, force: true });
  mkdirSync(profile, { recursive: true });
  const chrome = spawn(chromePath(), [
    `--remote-debugging-port=${dbg}`,
    `--user-data-dir=${profile}`,
    "--headless=new",
    "--disable-gpu=false",
    "--use-gl=angle",
    `--window-size=${W},${H}`,
    "about:blank",
  ], { stdio: "ignore" });
  try {
    let ready = false;
    for (let i = 0; i < 50; i++) {
      try {
        await fetch(`http://127.0.0.1:${dbg}/json/version`);
        ready = true;
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    if (!ready) throw new Error("Chrome DevTools did not start");
    const { cdp, ws } = await connect(dbg);
    const summaryPath = join(OUT, "summary.json");
    const merge = process.argv.includes("--merge") && existsSync(summaryPath);
    const summary = merge
      ? JSON.parse(readFileSync(summaryPath, "utf8"))
      : { seed: SEED, started: new Date().toISOString(), runs: [] };
    const onlyArg = process.argv.find((a) => a.startsWith("--only="));
    const onlyIds = onlyArg ? onlyArg.slice(7).split(",") : null;
    const viewArg = process.argv.find((a) => a.startsWith("--view="));
    const views = viewArg ? (viewArg.slice(7) === "3d" ? [true] : [false]) : [false, true];
    const only = process.argv.includes("--quick")
      ? SCENARIOS.filter((s) => s.id === "01" || s.id === "13")
      : onlyIds
        ? SCENARIOS.filter((s) => onlyIds.includes(s.id))
        : SCENARIOS;
    if (!process.argv.includes("--no-icons")) await iconsShot(cdp, origin);
    for (const scenario of only) {
      for (const motion of [false, true]) {
        for (const view3d of views) {
          const bucket = `${motion ? "after" : "before"}-${view3d ? "3d" : "2d"}`;
          process.stdout.write(`${bucket} ${scenario.id} ${scenario.name}\n`);
          const row = await runOne(cdp, origin, scenario, motion, view3d, bucket);
          await sheetPng(cdp, bucket, scenario);
          const idx = summary.runs.findIndex((r) => r.id === row.id && r.motion === row.motion && r.view === row.view);
          if (idx >= 0) summary.runs[idx] = row;
          else summary.runs.push(row);
          writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
        }
      }
    }
    summary.finished = new Date().toISOString();
    writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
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
