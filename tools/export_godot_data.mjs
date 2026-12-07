// Exports the game's rules and art to the Godot 4 project in mobile/ (see approach.md, Milestone 1).
// Bundles the pure data modules with esbuild so no TypeScript runtime is needed.
//   node tools/export_godot_data.mjs
import { build } from "esbuild";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = (p) => path.join(root, "src", p).split(path.sep).join("/");
const out = path.join(root, "mobile");

const entry = `
export * as math from "${src("engine/math.ts")}";
export * as physics from "${src("engine/physics.ts")}";
export * as structures from "${src("engine/structures.ts")}";
export * as catalog from "${src("astras/catalog.ts")}";
export * as clash from "${src("astras/clash.ts")}";
export * as mantras from "${src("astras/mantras.generated.ts")}";
export * as warriors from "${src("progression/warriors.ts")}";
export * as bows from "${src("progression/bows.ts")}";
export * as roster from "${src("ai/roster.ts")}";
export * as rig from "${src("render/rigparts.generated.ts")}";
export * as bowgeo from "${src("render/bows.generated.ts")}";
export * as pose from "${src("entities/pose.ts")}";
`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "astra-export-"));
const bundle = path.join(tmp, "bundle.mjs");
await build({ stdin: { contents: entry, resolveDir: root, loader: "ts" }, bundle: true, format: "esm", platform: "node", outfile: bundle, logLevel: "error" });
const m = await import(pathToFileURL(bundle).href);

const numbers = (ns) => Object.fromEntries(Object.entries(ns).filter(([, v]) => typeof v === "number"));

const data = {
  constants: { ...numbers(m.math), ...numbers(m.physics), ...numbers(m.structures), OVERPOWER: m.clash.OVERPOWER },
  astras: m.catalog.ASTRAS,
  astraOrder: m.catalog.ASTRA_ORDER,
  supremeAstras: [...m.clash.SUPREME_ASTRAS],
  hardCounters: m.clash.HARD_COUNTERS,
  mantras: m.mantras.MANTRA_AUDIO,
  warriors: m.warriors.WARRIORS,
  warriorOrder: m.warriors.WARRIOR_ORDER,
  bows: m.bows.BOWS,
  bowOrder: m.bows.BOW_ORDER,
  ladder: m.roster.LADDER,
  difficulties: m.roster.DIFFICULTIES,
  difficultyOrder: m.roster.DIFFICULTY_ORDER,
  bodyScale: m.pose.BODY_SCALE,
  rigParts: m.rig.RIG_PARTS,
  bowGeometry: m.bowgeo.BOW_GEOMETRY,
};

fs.mkdirSync(path.join(out, "data"), { recursive: true });
fs.writeFileSync(path.join(out, "data", "astra_data.json"), JSON.stringify(data, null, 1) + "\n");

const copy = (from, to, filter) => {
  fs.mkdirSync(to, { recursive: true });
  let n = 0;
  for (const f of fs.readdirSync(from)) {
    if (filter(f)) {
      fs.copyFileSync(path.join(from, f), path.join(to, f));
      n++;
    }
  }
  return n;
};
const sprites = copy(path.join(root, "src/assets/sprites"), path.join(out, "assets/sprites"), (f) => f.endsWith(".webp"));
const clips = copy(path.join(root, "public/mantras/default_male"), path.join(out, "assets/mantras/default_male"), (f) => f.endsWith(".mp3"));
fs.rmSync(tmp, { recursive: true, force: true });

console.log(
  `astras=${Object.keys(data.astras).length} warriors=${Object.keys(data.warriors).length} bows=${Object.keys(data.bows).length} ` +
    `ladder=${data.ladder.length} mantras=${Object.keys(data.mantras).length} sprites=${sprites} clips=${clips}`,
);
