# Raid Unit Motion — Stage 3 Review, Fixes, Performance & Godot Parity Plan

**Worktree / Branch:** `raid-unit-motion` (base `a37d2ee`, Stage 1 Claude at `60028d6`, Stage 2 Cursor + Stage 3 Gemini AG fixes uncommitted)
**Verdict:** **PASS WITH ASSET CAVEAT** — 2D raid unit motion is crisp, readable, deterministic, and within budget across all 13 scenarios; 3D instanced transforms, corpses, and contact FX are verified sound and draw-call-efficient, but **desktop 3D readability of the 8 GLB-swapped troop kinds is blocked by pre-existing fragmented TripoSR `.glb` assets from `main`** (`5108074` / `4a9f2a3`), whereas procedural 3D units (Garuda, Hero, Commander, and mobile low-poly fallback) render crisply.

---

## 1. Build & Test Results

- **`npm run build`** (`tsc --noEmit && vite build`): **PASSED** (0 TypeScript errors, clean production bundle).
- **`npm test`** (`vitest run`): **PASSED — 27 / 27 test files, 245 / 245 tests passed** (including all `tests/raidUnitMotion.test.ts` and existing raid engine tests).
- **`node tools/raid_capture/edge.mjs`**: **PASSED** — verified 2× speed, 1× speed, spectacle slow-mo (`0.28×`), pause freeze (`held: true` — exact troop state preserved), mid-battle 2D ↔ 3D toggle, mid-battle `__ASTRA_RAID_MOTION__` flag off/on toggle, second-raid tracker reset (`corpses: 0`), and corpse creation + decay to zero (`corpses: 1 -> 0`).

---

## 2. Shared Spec Constraint Audit

| Constraint | Status | Evidence / Verification |
|---|---|---|
| **Visual-only (`engine.ts` / `model.ts` untouched)** | **PASS** | `git diff --stat src/raid/engine.ts src/raid/model.ts` is empty. Full-raid parity test in `tests/raidUnitMotion.test.ts` confirms identical sim outcome over 1,500 fixed 60 Hz steps. |
| **Zero `Math.random()` in motion/new render code** | **PASS (after Stage 3 fix)** | `src/raid/unitMotion.ts` and `src/raid/art.ts` have 0 `Math.random()` calls. Stage 2's `RaidView.spawnStruckFx()` called pre-existing `this.sparks()` / `this.dust()` (which used `Math.random()`). **Fixed in Stage 3** via deterministic `detSparks()` / `detDust()` driven by `hash01()`. Pre-existing ambient/zone `Math.random()` calls in `render.ts` and `view3d.ts` predate this branch and are seeded by `mulberry32` in `?capture=1`. |
| **Single instanced 3D draw per troop kind** | **PASS (improved in Stage 3)** | `Units3D` uses 1 `InstancedMesh` per troop kind (`kinds`) + at most 1 `InstancedMesh` per kind with active corpses (`corpseKinds`). In Scenario 13 (90 troops + hero + commander, 10 corpses), `Units3D.drawCalls` goes from `17` (off) to `19` (on: `+2` corpse meshes for 2 troop kinds; zero per-unit draw calls). Stage 3 also instanced `Raid3DView.drawStrikeFx()` into 1 `strikeRingMesh` (`InstancedMesh`, cap 48), cutting up to 47 per-ring scene draw calls. |
| **`__ASTRA_RAID_MOTION__` A/B flag** | **PASS** | `isRaidMotionEnabled()` / `setRaidMotionEnabled()` with `globalThis.__ASTRA_RAID_MOTION__` override works in both 2D and 3D. When off, `render.ts` passes `motion = undefined` (running legacy `art.ts` code and legacy `onEvent` sparks) and `units3d.ts` uses legacy `gait()` / `airGait()`. |
| **Reduced motion (`settings().reducedMotion`)** | **PASS (improved in Stage 3)** | `unitMotion.ts` scales `bob`, `lean`, `roll`, `offsetX`, squash, `swayAmp`, and corpse slide/tumble by `0.35` (`REDUCED_MOTION_SCALE`) while preserving weapon/draw/brace/wing clarity. `render.ts` scales contact particle spread/ring size (`0.45×`); Stage 3 added `0.55×` ring scale in `view3d.ts` `drawStrikeFx()`. |
| **Tray / armoury / preview icons stay static** | **PASS (pixel-verified)** | All icon call sites (`render.ts` lines 1767, 1774, 1960, 1966, 2145) omit `motion`. Pixel diff of `tmp/raid_capture/icons/tray-motion-off.png` vs `tray-motion-on.png` via PIL `ImageChops.difference` returned `bbox: None` (**0 differing pixels** across 1280×130). Stage 3 also fixed a `ctx.save()` stack leak in `gaja`/`mahagaja` when `motion` is omitted. |
| **Corpses** | **PASS (improved in Stage 3)** | Hard-capped at `MAX_CORPSES = 48` (oldest dropped). 2D `drawCorpse` depth-sorted, topples, fades, sinks, drops flyers first. Stage 3 fixed flying corpse slope landing (`zLift`), prevented giant commanders from turning into elephants in 2D, added commander scale, and fixed 3D corpse heading + backward slide direction in `units3d.ts`. |
| **Shadows** | **PASS** | 2D ground/flying/commander shadows and 3D `shadow`/`airShadow` scale & soften with `bob` height while staying anchored under true ground position (not `offsetX` lunge). Stage 3 let Garuda's 2D shadow respond slightly to negative dive `bob`. |
| **Projectile trails** | **PASS (improved in Stage 3)** | Short fading secondary trail segments on `troop_arrow` (greenish) and `hex` bolts (violet) in both 2D and 3D with unchanged shot timing. Stage 3 gave 3D secondary trail segments true lower opacity (`0.30` / `0.38`) instead of repeating full opacity. |
| **Frame-rate independence** | **PASS** | Driven by sim timers (`sinceBlow`, `walkPhase`, `cd`, `spawnT`, `hitFlash`), analytical `stepSpring`, and exponential `approach()`. Verified at 30/60/120 fps in `tests/raidUnitMotion.test.ts` and at 1×, 2×, slow-mo, and pause in `edge.mjs`. |
| **Godot (`mobile/`) untouched** | **PASS** | `git diff --stat mobile/` is empty. |

---

## 3. Issues Found & Fixes Applied

### Issues Found During Stage 3 Audit (Orchestrator Findings + Code Review)
1. **Unbalanced `ctx.save()` / `ctx.restore()` Canvas stack leak (`src/raid/art.ts`):** In `case "gaja"` and `case "mahagaja"`, Stage 2 called `ctx.save()` unconditionally but `if (m) ctx.restore()` only when `m` was defined — leaking 1 canvas stack entry on every frame when motion was OFF or in tray/armoury icons.
2. **Shield brace hid shields BEHIND the torso (`src/raid/art.ts`):** In `padati`, `narayani`, and `drawCommander` (`blade`), the shield was drawn before the torso, so adding `+brace * 5` pulled the shield behind the body instead of bracing it forward (visible in `tmp/raid_capture/debug-2d-attack.png` and initial 01 sheets).
3. **Inverted Ashvarohi lance thrust (`src/raid/art.ts`):** `0.55 - m.strike * 0.95` lowered the lance during wind-up (`strike = -1`) and pulled it backward on contact (`strike = +1`).
4. **Bent Narayani spear shaft (`src/raid/art.ts`):** Offsetting the spear tip in X while already rotated bent the shaft away from the spearhead triangle.
5. **Legs stayed splayed when stationary/attacking/dead (`src/raid/art.ts`):** Using `(m || p.walking)` kept legs frozen at `sin(stride)` whenever `motion` was passed, including attacks, idle, and corpses.
6. **2D corpse edge cases (`src/raid/art.ts`):** Giant commanders mapped to `"gaja"` (elephant) on death, commander corpses drew at 1.0× scale, flying corpses ignored `zLift` on banked slopes, and `draw`/`shieldBrace` didn't fade over the first `0.1 s`.
7. **`Math.random()` inside new contact VFX (`src/raid/render.ts`):** `spawnStruckFx()` called `this.sparks()` and `this.dust()`, which use `Math.random()`, breaking render determinism between motion off/on.
8. **3D corpse heading & slide direction (`src/raid/units3d.ts`):** `placeCorpse()` and `placeChampionCorpse()` hardcoded `heading = Math.atan2(16 - g.x, 16 - g.y)` and slid along world X (`-g.facing * fall.slide`) rather than using the unit's last tracked heading.
9. **3D strike FX draw calls, leak across raids, and fade (`src/raid/view3d.ts`):** `drawStrikeFx()` allocated up to 48 individual `THREE.Mesh` rings per frame (adding ~47 draw calls in Scenario 13), never cleared `this.strikeFx` in `resetSceneFor()`, ignored `reducedMotion`, and kept fixed `0.7` opacity. Also, 3D `troop_arrow` secondary trails reused full-opacity trail materials.
10. **Capture sheet truncation & stale frames (`tools/raid_capture/run.mjs`):**
    - Only Scenarios `01` and `13` existed previously because Cursor ran `--quick` then `--only=01`, overwriting `summary.json` with 4 runs of `01`.
    - `sheetPng()` laid out 360 px images in a `1280×720` viewport and called `Page.captureScreenshot` without `captureBeyondViewport: true`, clipping all sheets to 3×3 frames (`1280×720`) with a scrollbar and blank `#1a120c` padding out to `1464×2120`, and without frame labels.
    - Leftover frame PNGs from prior runs were picked up by `sheetPng()`.
    - `summary.json` reported `renderer.info.render.calls` (`490`, full scene including walls/buildings/shadows) under `drawCalls` without separately reporting `Units3D.drawCalls` (`5`).
11. **3D "grey particle cloud" root cause (pre-existing asset defect on `main`):** Inspecting `debug-3d-spawn.png`, `debug-3d-hp.png`, `debug-3d-zoom.png`, and all 8 `.glb` files in `src/assets/models/` revealed that every Kaggle TripoSR GLB committed on `main` (`5108074`, `4a9f2a3`) is a severely fragmented marching-cubes mesh (`1,090–2,150` disconnected components per file, largest component `3.8%–50.9%`, average RGB saturation `7.0–14.7 / 255` = flat grey). This appears identically with motion OFF and ON and is **not** caused by Stage 1 or Stage 2 motion code.
12. **Debug PNG inspection (`tmp/raid_capture/debug-*.png`):**
    - `debug-2d-attack.png`: Close-up of 2D Padati showing the pre-fix shield-behind-torso bug.
    - `debug-3d-spawn.png` / `debug-3d-hp.png` / `debug-3d-zoom.png`: Close-ups of 3D Padati confirming `padati.glb` renders as a grey confetti cloud at both spawn (`0.4×`) and full (`1.0×`) scale.
    - `debug-full.png`: Full 2D frame of Ch 4 (Dronacharya's Durg) + tray.

### Fixes Applied in Stage 3
- **`src/raid/art.ts`**: Fixed `gaja`/`mahagaja` `ctx.save()` leak; moved braced shields (`brace > 0.15`) in front of the torso for `padati`, `narayani`, and `blade` commanders (keeping `brace <= 0.15` / motion OFF / icons identical); gated leg stride on `p.walking`/`walking`; corrected `ashvarohi` lance rotation (`0.45 + m.strike * 0.95`); aligned `narayani` axial spear thrust; refined `mantrika` staff cast rotation (`-0.3 * m.draw + m.strike * 0.55`); fixed `drawCorpse` slope lift, commander scale/silhouette, and `draw`/`shieldBrace` fade; allowed Garuda 2D shadow to respond to dive depth.
- **`src/raid/render.ts`**: Added deterministic `detDust()` and `detSparks()` (via `hash01`) for `spawnStruckFx()` (zero `Math.random()`); exposed `unitDrawCalls()` (`view3d.units.drawCalls`).
- **`src/raid/units3d.ts`**: Preserved unit last headings in `corpseHeadings` so 3D corpses orient and slide backward along their actual facing; cleared `corpseHeadings` on `reset()`; used `TROOPS[id]` color/trim fallback in `corpseMesh()`; fixed `debugDump()` compile error (`this.cmd` -> `this.commander`).
- **`src/raid/view3d.ts`**: Replaced per-ring `new THREE.Mesh` loop in `drawStrikeFx()` with one pooled `THREE.InstancedMesh` (`strikeRingMesh`, cap 48) with per-instance color fade and `reducedMotion` scaling; cleared `strikeFx` in `resetSceneFor()`; gave 3D extended `troop_arrow`/`hex` trail tails lower opacity (`0.30`/`0.38`).
- **`src/game/Game.ts`**: Added `unitDrawCalls` alongside `drawCalls` (`sceneDraws`) in `captureStep()`.
- **`tools/raid_capture/run.mjs`**: Rewrote `sheetPng()` to compose all frames onto an offscreen `<canvas>` in a tight 4-column grid with header and `#NN 0.XXs` labels (zero clipping/blank margin); cleaned stale frame PNGs before each run; added `--view=2d|3d`, `--merge`, `unitDrawCalls`, `maxCorpses`, and compact `summary.json` output.

---

## 4. Per-Scenario Capture Verdicts (`before` vs `after`, 2D & 3D)

All **13 / 13 scenarios** were captured and visually inspected in **both 2D and 3D** (`before-2d`, `after-2d`, `before-3d`, `after-3d` — **52 / 52 runs** in `tmp/raid_capture/summary.json`, 13 labelled contact sheets per bucket).

| # | Scenario | 2D Verdict | 3D Verdict | Notes |
|---|---|---|---|---|
| 01 | `padati-wall` | **PASS** | **PASS (GLB asset caveat)** | 2D: clear shield brace in front, wind-up lean, lunge chop + sparks, hit flinch (`#14`, `#23`). 3D: motion/transforms & strike ring work (`unitDC=5`, +0), but `padati.glb` is a fragmented grey cloud in both before/after. |
| 02 | `dhanurdhara-shoot` | **PASS** | **PASS (GLB asset caveat)** | 2D: bow draw → hold → release snap + glint + arrow trail, hit flinch (`#14`, `#16`, `#26`); Susharma commander shield brace + swing crisp. 3D: Susharma crisp; `dhanurdhara.glb` fragmented grey cloud, corpse recorded (`maxC=1`). |
| 03 | `ashvarohi-charge` | **PASS** | **PASS (GLB asset caveat)** | 2D: gallop bob, rear wind-up, forward couched lance thrust (`#08`, `#16`), hit flinch, clean backward toppling corpse (`#24..#26`). 3D: Susharma crisp; `ashvarohi.glb` fragmented cloud, lunge & corpse (`maxC=1`) verified. |
| 04 | `gaja-mahagaja-tower` | **PASS** | **PASS (GLB asset caveat)** | 2D: heavy slow gait, clear rock-back wind-up (`#13`, `#28`) → head/tusk/trunk slam + dust ring (`#14`, `#19`, `#29`), no `ctx.save` leak. 3D: impact rings & heave visible (`unitDC=6`), but `gaja.glb`/`mahagaja.glb` are grey clouds. |
| 05 | `vanara-leap` | **PASS** | **PASS (GLB asset caveat)** | 2D: bouncy hop, crouch + high leap-slam (`#08..#09`), tumbling corpse ghost fading (`#10..#15`). 3D: leap, wall debris explosion, and corpse tumble (`maxC=1`) verified; `vanara.glb` fragmented grey cloud. |
| 06 | `garuda-dive` | **PASS** | **PASS (CRISP!)** | **Garuda has no GLB**, so **both 2D and 3D are super readable**: wing-beat climb, wing-fold nose-down dive + talon strike (`#12`, `#22`), hit flinch (`#11`, `#17`, `#19`), pull-up recovery. |
| 07 | `mantrika-cast` | **PASS** | **PASS (GLB asset caveat)** | 2D: staff charge glow (`#04..#06`), violet cast flick (`#07..#11`), hit flinch, purple corpse topple & fade (`#15..#19`). 3D: hex bolt + fading violet trail + corpse decay (`maxC=1`, `unitDC=5`, `79.95 ms` on vs `80.33 ms` off); `mantrika.glb` fragmented grey cloud. |
| 08 | `narayani-rally` | **PASS** | **PASS (GLB asset caveat)** | 2D: swaying golden banner, gold rally aura rings, braced diamond shield + aligned axial spear thrust (`#13`, `#22`, `#29`), desynchronized Padati squad swings, squad hit flinches, falling corpse (`#26..#29`). 3D: gold banner aura rings, squad hit/death + corpse (`maxC=1`, `unitDC=7 -> 8` for +1 corpse instanced mesh); `narayani.glb`/`padati.glb` fragmented grey clouds. |
| 09 | `troops-hit` | **PASS** | **PASS (GLB asset caveat)** | 2D: individual hit flinches on Padati & Dhanurdhara (`#14`, `#15`, `#23`, `#24`) on top of white flash, non-lockstep attacks, Dhanurdhara corpse (`#32..#33`). 3D: Susharma procedural mesh crisp; squad flinch + Dhanurdhara corpse (`maxC=1`, `unitDC=6 -> 7`); troop GLBs fragmented grey clouds. |
| 10 | `troop-death` | **PASS** | **PASS (GLB asset caveat)** | 2D: Padati flinches on hits (`#14`, `#23`, `#33`), topples backward (`#34..#37`), sinks & fades cleanly by `#42` (zero clutter). 3D: Susharma crisp; `padati.glb` corpse topple/fade (`maxC=1`, `unitDC=5`). |
| 11 | `hero-ability` | **PASS** | **PASS (CRISP!)** | **Hero Arjuna and Commander Susharma use procedural 3D meshes** — both 2D and 3D clearly show Arjuna's Gandiva Volley rapid draws + gold aura (`#08..#17`), green arrow trails, and Susharma's braced melee duel (`unitDC=8`). |
| 12 | `commander-attack` | **PASS** | **PASS (CRISP!)** | **Giant Commander Bhagadatta uses procedural 3D mesh** — both 2D and 3D clearly show heavy mace wind-up (`#12..#13`), overhead slam (`#14..#16`, `#25`), Supratika's Charge ability (`#33..#39`), and troop corpses (`maxC=2`). |
| 13 | `full-army-perf` | **PASS** | **PASS (GLB asset caveat)** | 90 deployed troops + hero + commander (Ch 9 Lanka), `maxCorpses=10`. Clean 9-frame sheets, zero stale frames, within CPU/draw-call budgets (see table below). |

---

## 5. Performance & Determinism

### Motion Layer Microbenchmark (`src/raid/unitMotion.ts`)
- **Method:** `RaidBattle(9)` with **120 troops + 1 hero + 1 commander** stepped 60 frames into combat, timing `RaidMotionTracker.update(1/60, b)` + all 122 pose queries over 600 frames via `performance.now()`.
- **Result:** **`0.141 ms/frame`** average (**~3.5× under** the `<= 0.5 ms/frame` budget), zero per-frame pose allocations (poses reused in place).

### Scenario 13 Full-Army Capture (`chapter 9`, 90 troops + Hero + Commander, 10 corpses)
Measured via `tools/raid_capture/run.mjs` (`1280×720` headless Chromium with ANGLE software WebGL):

| Mode | Motion Flag | Avg `frameMs` | Last `frameMs` | Scene `drawCalls` (`renderer.info`) | `Units3D.drawCalls` | Max Corpses |
|---|---|---:|---:|---:|---:|---:|
| **2D** | `false` (off) | **8.14 ms** | 7.80 ms | 0 | 0 | 0 |
| **2D** | `true` (on) | **8.40 ms** (`+0.26 ms`) | 9.95 ms | 0 | 0 | 10 |
| **3D** | `false` (off) | **427.01 ms** | 366.10 ms | 730 | **17** | 0 |
| **3D** | `true` (on) | **439.66 ms** (`+3.0%`) | 374.55 ms | 759 (`+29`, down from `783` before Stage 3 instancing) | **19** (`+2` instanced corpse meshes) | 10 |

**Notes on Scenario 01 (`94–107 ms`, `490` draw calls) from initial orchestrator check:**
- `490` was `renderer.info.render.calls` (full 3D scene: ~95 Chapter 4 walls/buildings + props + directional shadow pass), **not** `Units3D.drawCalls` (which is **`5`** both with motion off and motion on).
- `76–99 ms` in Scenario 01 and `427–440 ms` in Scenario 13 are headless software WebGL (ANGLE) rasterization times for high-poly GLB meshes + shadow map passes, not a motion regression (Scenario 01 3D was `79.67 ms` off vs `76.17 ms` on).
- In Scenario 13 3D, `motion=true` adds only **`+2` unit draw calls** (1 instanced corpse mesh per troop kind with active corpses out of 10 fallen units), `+1` instanced `strikeRingMesh` (all up to 48 strike rings in 1 draw call), and `+~26` fading arrow trail line segments.

### Determinism Verification
- `Select-String "Math\.random"` across `src/raid/*.ts`: `0` occurrences in `unitMotion.ts`, `art.ts`, `units3d.ts`, and `0` new occurrences in Stage 2/3 code in `render.ts` or `view3d.ts`.
- `tests/raidUnitMotion.test.ts` confirms identical poses across repeated runs and identical sim state after 1,500 steps with/without tracker.

---

## 6. Remaining Issues (Not Changed in This Pass)

1. **Fragmented Kaggle TripoSR `.glb` Troop Models (Pre-existing on `main`, commits `5108074` / `4a9f2a3`):** All 8 desktop troop `.glb` files (`padati`, `dhanurdhara`, `ashvarohi`, `gaja`, `vanara`, `mahagaja`, `mantrika`, `narayani`) contain `1,090–2,150` disconnected grey marching-cubes fragments and `23k–78k` triangles each, causing troops to render as grey/white particle clouds in desktop 3D (while Garuda, Hero, Commander, and mobile low-poly fallback look crisp). **Recommendation for Sai:** Either regenerate clean low-poly/solid GLBs or disable `loadRaidUnitModels()` on desktop until clean GLBs replace them.
2. **Pre-existing 2D Particle Space Offset When Zoomed (`src/raid/render.ts:435`):** `RaidView.update()` computes particle screen coordinates with un-zoomed `makeIsoCam(w, h)` instead of `this.camera(w, h)`, so at high capture zoom (`2.45×`) 2D explosion debris/dust appears offset downward from the unit/wall (visible in Scenario 05 Vanara burst in both before and after). Pre-existing in `render.ts`; left untouched to keep scope surgical.
3. **Engine Stun/Root/Slow During Attack (`src/raid/engine.ts`):** As noted in `docs/raid-unit-motion.md`, `stepTroops` does not interrupt attacks on stun/root/slow; `unitMotion.ts` honestly shows `attack` + stun wobble. Changing stun to interrupt attacks is a gameplay decision for Sai.
4. **3D Arrow Trail Line Calls:** In Scenario 13 3D, extended `troop_arrow` fading tails add 1 `THREE.Line` per active troop arrow (~26 draw calls at peak volley). Merging all shot trails into a single `THREE.LineSegments` buffer is a clean future micro-optimization if desired.

---

## 7. Godot Parity Plan (`mobile/` Untouched)

Target files (read-only inspected): `mobile/scripts/raid/raid_art.gd` (lines 1232–1255) and `mobile/scripts/raid/raid_scene.gd` (lines 825–827, 986).

- **Current Godot cache key (`raid_art.gd:1232-1255`):**
  `"%s%d%d%d|%d|%d|%d%d" % [tid, face, walking, pb (12), bb (0.04s < 0.6s -> 15), cb (0.08s archer), fb (4), boosted (2)]` — clears `pen.sprites` completely when `size() > 4000`.
- **Port plan:**
  1. **Mirror `unitMotion.ts` as `mobile/scripts/raid/raid_unit_motion.gd`** (`RefCounted` with `CHOREO`, `step_spring`, `attack_curve`, `draw_curve`, `corpse_pose`, `MAX_CORPSES = 48`, `REDUCED_MOTION_SCALE = 0.35`, and `hash01`).
  2. **Apply 8 whole-body channels at stamp time (NOT in the sprite cache key):** Apply `bob`, `lean`, `roll`, `offsetX`, `squashX`, `squashY`, `alpha`, and impact tint via `Transform2D` / `modulate` when blitting the cached sprite. This keeps smooth 60/120 Hz hit flinch, lunges, and reduced-motion scaling without cache explosion.
  3. **Pose channels to add/replace in `pen.sprites` cache key:**
     - Replace `bb` (15 blow buckets) with **`strike` (`sb`)**: **9 buckets** (`round(strike * 4) + 4`, clamped `0` when `abs(strike) < 0.08`).
     - Replace `cb` with **`draw` (`db`)**: **6 buckets** (`0..5`), non-zero only for `dhanurdhara` and `mantrika`.
     - Add **`shieldBrace` (`br`)**: **2 buckets** (`0` or `1`, matching the `brace > 0.15` front-of-torso switch), non-zero only for `padati`, `narayani`, and `blade` commanders.
     - Add **`wing` (`wb`)**: **7 buckets** (`-3..+3`), non-zero only for `garuda`.
     - **Exclude `secondary` (banner/cape/tail sway)** from the cache key; draw Narayani's banner cloth and commander cape as 2 lightweight primitives after blitting the cached sprite (or keep static in cache).
  4. **Cache-size impact vs `4000` cap:** ~80–160 live keys per active troop kind -> **~700–1,400 keys** in a full 9-kind raid, well below the `4000` flush threshold. Keep clearing `pen.sprites` on raid reset (`raid_scene.gd:986`) and optionally raise the safety cap to `6000`.
  5. **Corpses in `raid_scene.gd:825`:** Alongside the existing 6 dust + 1 soul particles on `"death"`, push a `CorpseGhost` record (cap `48`, dropping oldest) and depth-sort it with troops/buildings, stamping the unit's rest sprite with `Transform2D(-face * topple, Vector2.ONE, 0, pos + Vector2(-slide * face, sink))` and `modulate.a = alpha`.

## Stage 4 addendum: opt-in GLB gate

Desktop 3D raid troops no longer hot-swap the eight TripoSR `.glb` meshes unless `window.__ASTRA_RAID_GLB_TROOPS__ === true`. With the flag unset (the default), desktop uses the same solid procedural low-poly `Units3D` figurines as compact/mobile, corpse instanced meshes keep that procedural geometry, and `modelsReady` becomes true immediately.

The `.glb` files in `src/assets/models/`, `loadRaidUnitModels()` / `loadUnitGlb()` in `src/raid/glbLoader.ts`, and `Units3D.setUnitModel()` are kept so the swap can be re-enabled once clean meshes exist. Compact/mobile screens still skip the swap even if the flag is set.

Limited 3D capture verification was run for scenarios `01` padati-wall, `02` dhanurdhara-shoot, `06` garuda-dive, and `10` troop-death (motion off and on). Those troops rendered as solid procedural figurines (`padati` 1980 verts, `dhanurdhara` 1926, `garuda` 1632). Scenario `10` recorded `maxCorpses = 1` with motion on, and the fallen Padati kept the same low-poly mesh while toppling. The remaining nine 3D scenarios were not recaptured in this pass.
