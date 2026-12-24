# ASTRA — Godot 4 Mobile App Architecture & Build Approach

> **Purpose of this document:** A complete, self-contained engineering handoff so you (and an AI coding agent on another device) can build the **native Godot 4 Android/iOS mobile version of ASTRA** using this repository (`https://github.com/saisyam-1729/astra`) as the canonical source of truth for game rules, physics, art, rigs, and Sanskrit mantra audio.

---

## 1. Vision & Technical Direction

- **Target Engine:** **Godot 4.3+** (GDScript, **Mobile** renderer — Vulkan on modern Android / Metal on iOS, with Compatibility GLES3 fallback).
- **Target Platforms:** Android (`.apk` / `.aab` ARM64) first, iOS (`.ipa`) second.
- **Why Godot 4:** True native 2D engine with HDR Bloom, custom `.gdshader` effects (cosmic nebula, shockwave refraction, heat distortion, flag/cloth wind), `Skeleton2D` + `AnimationTree` blended warrior rigs, `GPUParticles2D`, native haptics, ~25–35 MB APK size, and 100% text-based `.tscn`/`.gd`/`.gdshader` files ideal for AI-assisted development.
- **Canonical Base:** Do **not** reinvent game balance, lore, or assets from scratch. Every Astra stat, counter rule, warrior passive, Divine Bow, campaign chapter, joint coordinate, sprite sheet, and Sanskrit mantra audio clip already lives in this repo.

---

## 2. Source-of-Truth File Map in This Repository

Before writing Godot code, the agent should read these exact files from this repo:

| System | Canonical Files in This Repo |
|---|---|
| **World & Physics Math** | `src/engine/math.ts`, `src/engine/physics.ts`, `src/engine/intercept.ts`, `src/engine/structures.ts`, `src/engine/types.ts` |
| **23 Astras & Sanskrit Mantras** | `src/astras/catalog.ts`, `src/astras/mantras.generated.ts`, `astras.md` (expansion backlog) |
| **Astra-vs-Astra Clash Matrix** | `src/astras/clash.ts`, `tests/clash.test.ts` |
| **10 Warriors & 6 Divine Bows** | `src/progression/warriors.ts`, `src/progression/bows.ts` |
| **Per-Warrior Blessings & Save** | `src/progression/profile.ts`, `src/progression/feats.ts`, `src/engine/settings.ts` |
| **10-Chapter Campaign & AI** | `src/ai/roster.ts`, `src/ai/brain.ts` |
| **Core Loop, Camera, Cut-Ins** | `src/game/Game.ts`, `src/ui/hud.ts`, `src/ui/ashram.ts` |
| **Art Assets & Rig Geometry** | `src/assets/sprites/*.webp` (29 sheets), `src/render/rigparts.generated.ts`, `src/render/bows.generated.ts`, `src/render/partsrig.ts`, `src/render/rigs.ts` |
| **22 Sanskrit Mantra Audio Clips** | `public/mantras/default_male/*.mp3` (22 clips, ~38–44 KB each) + `tools/kaggle/mantras/` (`saisyamp/astra-mantras` Kaggle voice-cloning pipeline) |

---

## 3. Recommended Directory Layout

Create the Godot 4 project inside `mobile/` at the root of this repository (or in a sibling folder pointing at the same assets):

```text
mobile/
  project.godot
  export_presets.cfg
  assets/
    sprites/          # Copied from src/assets/sprites/*.webp
    mantras/          # Copied from public/mantras/default_male/*.mp3
    fonts/            # Cinzel & Inter .ttf/.woff2
  data/
    astra_data.json   # Exported from TS (astras, counters, warriors, bows, ladder, rig joints, mantra timings)
  autoload/
    GameData.gd       # Loads astra_data.json into typed dictionaries
    ProfileStore.gd   # Persistent save at user://astra_profile.json (per-warrior blessings, bow, feats, settings)
    AudioManager.gd   # Separate SFX + Mantra buses, procedural/layered SFX + MP3 mantra player
    Haptics.gd        # Tactile vibration helper (draw ticks, release, headshot, cosmic clash)
  scripts/
    ballistics.gd     # 120 Hz fixed-step trajectory, wind/gusts, predict(), solve_intercept()
    clash_resolver.gd # 4-tier Astra-vs-Astra head-to-head resolver
    ai_brain.gd       # Latched pick_counter(), solve_intercept() countering, aggression-weighted pick_offense()
  shaders/
    cosmic_backdrop.gdshader
    shockwave_ring.gdshader
    heat_distortion.gdshader
    flag_wind.gdshader
    hit_flash.gdshader
  scenes/
    Main.tscn
    Menu.tscn
    Ashram.tscn
    Loadout.tscn
    Battle.tscn
    entities/
      WarriorRig.tscn
      BowRig.tscn
      ChariotRig.tscn
      HorseTeam.tscn
      Projectile.tscn
    ui/
      BattleHud.tscn
      InvocationDrawer.tscn
      MantraCutIn.tscn
```

---

## 4. Godot 4 Project Settings (Mobile-First)

Configure `mobile/project.godot` with:
- **Viewport:** `width = 1680`, `height = 720`, `stretch/mode = "canvas_items"`, `stretch/aspect = "expand"`.
- **Orientation:** `display/window/handheld/orientation = "sensor_landscape"` (landscape-only, no portrait rotate overlay needed).
- **Fixed Physics Tick:** `physics/common/physics_ticks_per_second = 120` (exact parity with `SIM_STEP = 1/120` in `src/engine/math.ts`).
- **Renderer:** `rendering/renderer/rendering_method = "mobile"` + HDR 2D (`rendering/viewport/hdr_2d = true`) so `WorldEnvironment` Glow/Bloom lights up Astras, sparks, and cosmic clashes cleanly on phones.
- **Input:** `input_devices/pointing/emulate_touch_from_mouse = true` for easy desktop testing of touch controls.
- **Safe Area:** Wrap HUD top/bottom bars in a helper reading `DisplayServer.get_display_safe_area()` so phone notches/rounded corners never clip HP bars or Dodge buttons.

---

## 5. Step 0 — Export Shared Data (`astra_data.json`)

Before porting logic, write a small Node script `tools/export_godot_data.mjs` (or `npx tsx`) in this repo that imports:
- `ASTRAS`, `ASTRA_ORDER` (`src/astras/catalog.ts`)
- `SUPREME_ASTRAS`, `HARD_COUNTERS` (`src/astras/clash.ts`)
- `MANTRA_AUDIO` (`src/astras/mantras.generated.ts`)
- `WARRIORS`, `WARRIOR_ORDER` (`src/progression/warriors.ts`)
- `BOWS`, `BOW_ORDER` (`src/progression/bows.ts`)
- `LADDER`, `DIFFICULTIES` (`src/ai/roster.ts`)
- `RIG_PARTS` (`src/render/rigparts.generated.ts`)
- `BOW_GEOMETRY` (`src/render/bows.generated.ts`)

and writes `mobile/data/astra_data.json` + copies `src/assets/sprites/*.webp` → `mobile/assets/sprites/` and `public/mantras/default_male/*.mp3` → `mobile/assets/mantras/default_male/`.

---

## 6. Core Gameplay & Physics Invariants (Must Preserve)

Port these exact rules from `src/game/Game.ts`, `src/engine/`, and `src/astras/`:

1. **Ballistics & Terrain:**
   - `GRAVITY = 1180.0`, `WORLD_W = 1680.0`, `GROUND_Y = 720.0`.
   - `launch_speed(power, speed_mul) = (580.0 + clamp(power, 0.0, 1.0) * 700.0) * speed_mul`.
   - Substep fast projectiles (`<= 16 px` per substep) with continuous closest-approach mid-air clash detection.
   - Wind shifts every 2 shots + periodic `7–12 s` gusts (`0.9 s` visual dust warning + directional surge).
   - Garuda unified constants: `GARUDA_MIN_POWER = 0.62`, `GARUDA_CLIMB_MUL = 1.15`, `GARUDA_DIVE_SPEED = 1080.0`.
   - Destructible **Horses** (`70 HP` — disables dodge on fall) and **Chariot** (`90 HP` — adds `±0.05 rad` aim scatter when wrecked).
   - Hit zones: **Head `2×`** (`1.3×` vs Ravana, `2.6×` for Ekalavya), **Torso `1×`** (Karna's `40` Kavacha reduces non-piercing torso hits to `0.7×`), **Limbs `0.6×`**.
   - **Dodge:** `76 px` ease-out burst along the mound, `2.4 s` cooldown, `0.08 s` peak i-frames (bypassed by `Vasavi Shakti`).
   - **Bhishma (`Iccha Mrityu`):** Once per match survives fatal hit at `1 HP`, `+50 Tapas`, cleanses burn/poison, and gains `0.9 s` grace invulnerability.
   - **Ekalavya (`Relentless`):** Holds turn for 1 rapid follow-up shot (`extraShots`) before handing off turn.

2. **4-Tier Astra-vs-Astra Head-to-Head Clash Engine (`clash_resolver.gd`):**
   - **Tier 1 — Mirror Match (`a == b`):** Mutual negation (`purify` clears field/DoTs for `brahma`, `pashupata`, `vaishnava`, `brahmashira`).
   - **Tier 2 — Supreme Astras (`vajra`, `brahma`, `narayana`, `pashupata`, `vasavi`, `vaishnava`, `brahmashira`):** **Mirror-only negation.** Any non-supreme Astra is vaporized while the Supreme continues at `100%`. Two *different* Supremes pass through at `75%` with a massive cosmic clash.
   - **Tier 3 — True Elemental / Lore Counters (`HARD_COUNTERS`):** Cleanly negates incoming Astra (e.g., `varuna`/`vayu`/`parjanya`/`somastra` vs `agni`; `garuda`/`agni` vs `naga`/`nagapasha`; `vayu` vs `parvata` & volleys).
   - **Tier 4 — Non-Counter Mismatch:** Does **not** negate; stronger Astra continues at `capability = clamp(1 - (weaker/stronger)*0.55, 0.35, 0.85)`, scaling damage, AoE, burn/poison/stun/blind duration, and visual scale.

3. **Story Campaign, Once-Per-Campaign Seals & Per-Warrior Blessings:**
   - **10-Chapter Lore-Accurate Antagonist Campaign** (`Kurukshetra Arc`: Susharma → Jayadratha → Bhagadatta → Ashvatthama → Dronacharya → Bhishma → Karna; `Lanka Arc`: Kumbhakarna → Indrajit → Ravana). Allies (Uttara, Ekalavya) are strictly for Sparring/Practice/Playable roster.
   - **Once-Per-Campaign Per-Warrior Limit:** `brahma`, `narayana`, `pashupata`, `vasavi`, `vaishnava`, `brahmashira` can each be invoked **once per warrior per campaign run**, irrespective of Tapas (`1/1` → `SPENT`).
   - **Per-Warrior Astra Blessings:** Track `warrior_astras`, `warrior_wins`, and `warrior_playtime` per warrior. An Astra attained by Arjuna cannot be used by Karna until Karna attains it through his own battles/Tapasya.
   - **Off-Quiver Invocation:** Any Astra blessed upon the active warrior can be invoked mid-battle even if not on the 5-slot quiver bar via:
     1. Contextual **`✦ INVOKE <COUNTER>`** quick-pill when an inbound enemy Astra has an off-quiver true counter.
     2. Expandable **`✦ INVOKE`** drawer (engages Focus slow-motion) showing all blessed Astras for that warrior.
   - **Divine Bows (`BOWS`):** Equipable in Loadout (`Signature`, `Raudra`, `Pushpadhanush`, `Mahendra`, `Pinaka`, `Sharnga/Kodanda`) modifying draw speed, velocity, damage, knockback, preview, and Astra Tapas discounts.

4. **AI Fairness:**
   - Latch `ai_counter_checked` per incoming projectile ID so `pick_counter()` is rolled **once** per volley.
   - Route AI counter shots through `solve_intercept()` (with skill-scaled noise) for real mid-air clashes.
   - Smoothly slew AI `aim_angle` during `"think"` and `"draw"` (no snapping).
   - Throttle `ai_dodge()` to `10–12 Hz` and ignore child/disc swarms.

---

## 7. Godot 4 Graphics, Animations & Shader Upgrades

This is where the native Godot 4 app goes far beyond the Canvas 2D web version:

1. **Warrior Skeletal Rig (`WarriorRig.tscn`):**
   - Build a reusable `Skeleton2D` rig using the exact Atlas regions & joint offsets from `rigparts.generated.ts` (`pants`, `skirt`, `sash`, `torso`, `head`, `armBUp`, `armBFore`, `armFUp`, `armFFore`).
   - Use **`SkeletonModification2DTwoBoneIK`** on both arms targeting `BowGripTarget` and `StringHandTarget`.
   - Use **`AnimationPlayer` + `AnimationTree`** (StateMachine + BlendSpace) for silky transitions between:
     - `idle` (breathing + wind cloth sway via `flag_wind.gdshader`)
     - `draw` (leaning into aim angle + straining shoulder)
     - `release_recoil` (crisp upper-body follow-through on loose)
     - `hit_flinch` (directional knockback + `hit_flash.gdshader` white pulse)
     - `stun` (slumped dazed sway + orbiting `GPUParticles2D` stars)
     - `pranam_bow` (deep respectful kneel/bow pose + violet/gold protective dome for Narayanastra)
     - `death_shatter` (rigid-body / polygon shard scatter)

2. **Chariot, Bow & Horses (`ChariotRig.tscn`, `BowRig.tscn`, `HorseTeam.tscn`):**
   - Damped spring chassis bounce reacting to `fire_recoil` (on release) and hits separately; inertial spinning wheels; `flag_wind.gdshader` vertex-wave streamer scaling with live wind & gusts.
   - Flexing bow limbs + plucked `Line2D` bowstring wave.
   - `PointLight2D` attached to glowing bowstrings and projectiles casting real dynamic light onto the chariot and ground!

3. **Skippable Side-View → Front-View Mantra Cut-In (`MantraCutIn.tscn`):**
   - Triggered before loosing divine Astras (with instant tap skip + Pause-menu `Skip Mantras` toggle).
   - Plays `mobile/assets/mantras/default_male/<astra>.mp3` via `AudioStreamPlayer` and transitions from **Side View (concentration)** to **Front View (eyes flare + divine mandala + bloom)** at the exact `cutMs` timestamp from `astra_data.json`.
   - Displays warrior name, Astra callout, Devanagari mantra, and transliteration.

4. **Zoomed-In Cosmic Flight & Mirror Interception (`BattleCamera2D` + Shaders):**
   - For all **7 Supreme Astras** (`vajra`, `brahma`, `narayana`, `pashupata`, `vasavi`, `vaishnava`, `brahmashira`):
     - Smoothly zoom `Camera2D` to `1.5×–1.85×` tracking the velocity-led projectile (or framing the midpoint of two converging Supremes).
     - Cross-fade `cosmic_backdrop.gdshader` (deep starfield, nebula swirl, radial warp streaks).
     - On **Supreme Mirror Clash**, trigger a `0.2 s` hit-stop freeze, `shockwave_ring.gdshader` screen-space distortion dome, HDR bloom flash, and `GPUParticles2D` cosmic embers.
   - Use `heat_distortion.gdshader` over *Agneyastra* and *Brahmashirsha*'s 12-second scorched-earth zones.

5. **Mobile Touch Ergonomics & Haptics (`Haptics.gd`):**
   - Relative `pointer_down` slingshot pull anywhere on the screen + visible cancel deadzone ring.
   - Large thumb-zone `◀` / `▶` Dodge buttons, pulsing **`BOW · PRANAM`** button during Narayanastra, contextual **`✦ INVOKE <COUNTER>`** pill, and **`✦ INVOKE`** drawer.
   - Haptics (`Input.vibrate_handheld`): light pulse (`12 ms`) at 50%/100% draw tension, medium (`25 ms`) on release/hit, heavy (`60 ms`) on headshot/chariot shatter/cosmic clash.

---

## 8. Phased Build Milestones (For the Agent on Your Other Device)

Execute in order; verify each milestone runs cleanly in Godot 4 before moving to the next:

- **Milestone 1 — Project Scaffold & Data Pipeline:** Create `tools/export_godot_data.mjs`, generate `mobile/data/astra_data.json`, copy `.webp` sprites and `.mp3` mantras, configure `mobile/project.godot` (120 Hz, landscape, Mobile HDR renderer), and implement `GameData.gd`, `ProfileStore.gd`, `AudioManager.gd`, and `Haptics.gd`.
- **Milestone 2 — Core Combat & Ballistics:** Implement `ballistics.gd`, `clash_resolver.gd` (all 23 Astras + 4-tier matrix + `capability` attenuation), `Battle.tscn`, relative touch slingshot aiming, wind/gusts, destructible horses/chariot, Focus slow-mo, and tap-to-intercept.
- **Milestone 3 — Skeletal Rigs & Shaders:** Build `WarriorRig.tscn` (`Skeleton2D` + 2-bone IK + `AnimationTree` for `idle`/`draw`/`recoil`/`stun`/`pranam_bow`), `BowRig.tscn`, `ChariotRig.tscn`, `WorldEnvironment` HDR bloom, and the 5 `.gdshader` effects (`cosmic_backdrop`, `shockwave_ring`, `heat_distortion`, `flag_wind`, `hit_flash`).
- **Milestone 4 — AI, 10-Chapter Campaign, Per-Warrior Blessings & Divine Bows:** Port `ai_brain.gd` (latched `pick_counter`, `solve_intercept` counters, smooth angle slew, throttled `ai_dodge`), wire the 10-chapter Kurukshetra + Lanka campaign, Ashram/Loadout screens, Divine Bow bonuses, once-per-campaign Supreme seals, and off-quiver Invocation Drawer + Quick-Counter pill.
- **Milestone 5 — Mantra Cut-Ins, Cosmic Flight Cinema & Android Export:** Build `MantraCutIn.tscn` (Side → Front synced to `.mp3` + `cutMs`), `BattleCamera2D` zoomed cosmic flight & mirror clash cinematics, safe-area HUD polish, and Android `.apk`/`.aab` export preset testing on a physical phone.

---

## 9. Kickoff Prompt for Your Other Device's AI Agent

Once you clone/pull `https://github.com/saisyam-1729/astra` on your other device (with Godot 4.3+ installed), start with:

> *"Read `approach.md` (including Section 10: Agent Implementation Playbook) and inspect the referenced source files in `src/`. Begin with **Milestone 1**: create `tools/export_godot_data.mjs` to export `mobile/data/astra_data.json` and copy sprites/mantras, then scaffold the Godot 4 project in `mobile/` with `project.godot`, the autoload singletons (`GameData.gd`, `ProfileStore.gd`, `AudioManager.gd`, `Haptics.gd`), and a headless test runner (`mobile/tests/run_tests.gd`)."*

---

## 10. Agent Implementation Playbook & Known Pitfalls

*(Read this section carefully before writing Godot code—these are exact asset conventions and subtle bugs already solved in TypeScript that must not be reintroduced.)*

### 10.1 Exact Coordinate, Atlas & Rig Conventions
- **World Space:** `WORLD_W = 1680`, `GROUND_Y = 720`. Left archer spawns around `x ≈ 350–400`, right archer around `x ≈ 1280–1330`, on elevated mounds (`y = 530..636`, flat across `|dx| < 100`, linear slope across `100..186`).
- **Parts Rig Scale (`src/render/partsrig.ts`, `rigparts.generated.ts`):**
  - World pixels per atlas pixel: `BASE_S = 0.21`, multiplied by `BODY_SCALE` (`kumbhakarna: 1.24`, `ravana: 1.1`, `bhagadatta: 1.05`, others `1.0`).
  - Feet sit `FEET_DY = 4 px` below `archer.y`. Right-side warriors mirror horizontally via `scale.x = -1`.
  - 12 painted part-rig atlases exist: `arjuna`, `karna`, `bheeshma` (`bhishma`), `ashwathama` (`ashwatthama`), `drona`, `ekalavya`, `indrajit`, `ravana`, `bhagadatta`, `kumbhakarna`, `uttara`, `jayadratha`. Opponents without a part-rig (e.g., **Susharma** in Chapter I) fall back to `warriors.webp` (4 columns × 1 row).
- **Additive VFX Sheets (`src/render/effects.ts`):**
  - `effects.webp` (rows: `0=fire`, `1=water`, `2=wind`, `3=light`) and `effects2.webp` (rows: `0=clash`, `1=cosmic`, `2=wound`, `3=block`) are **4×4 grids painted on black**—render with `CanvasItemMaterial.BLEND_MODE_ADD` (no alpha mask needed) and cross-fade neighboring frames across `t = 0..1`.
- **Chariot & Bow Geometry (`src/render/rigs.ts`, `bows.generated.ts`):**
  - Chariot layers (`chariot-body.webp`, `chariot-flag.webp`, `chariot-wheel-l.webp`, `chariot-wheel-r.webp`) share a `2752 × 1536` source canvas drawn at `width = 340, height = 170` (`top = archer.y - 68`).
  - `bows.webp` is 4 columns × 1 row (`BOW_W = 44, BOW_H = 104`), split at `geo.pivotY` so upper and lower limbs flex independently around `(pivotX, pivotY)`.
- **Hitboxes (`src/entities/pose.ts`, `src/engine/structures.ts`):**
  - 9 body circles (`head r=13*k`, `chest r=14*k`, `hip r=12*k`, 6 limbs `r=6..7`).
  - Horses: ellipse centered at `(x + facing * 190, y + 60)`; Chariot: AABB `±150 px` around `x`.

### 10.2 Bugs Already Solved in TS (Do NOT Reintroduce in Godot)
1. **AI `pick_counter` 120 Hz re-roll bug:** Roll `pick_counter()` **once per incoming projectile ID** (store checked IDs in a dictionary/set cleared when no player shafts are airborne). Never roll every physics tick.
2. **AI `ai_dodge` CPU spike:** Throttle to **`10–12 Hz`** (every 10–12 physics frames) and skip `child` / `disc` swarm projectiles (`indra` 10 arrows, `narayana` 14 discs).
3. **Chariot recoil bounce bug:** Keep `fire_recoil` (set on bow release) separate from hit `recoil` (directional knockback), so recovering from negative hit recoil never triggers a spurious chassis bounce.
4. **Garuda preview mismatch:** Share the exact same `GARUDA_MIN_POWER = 0.62`, `GARUDA_CLIMB_MUL = 1.15`, and `GARUDA_DIVE_SPEED = 1080.0` constants in both `predict()` and live projectile flight.
5. **Indrastra split ownership:** Only allow player tap / Space to split projectiles owned by the player (`p.owner == "left"` in solo modes).
6. **Bhishma `Iccha Mrityu` DoT death:** On fatal revival at `1 HP`, immediately clear `burn = 0`, `poison = 0`, and grant `grace = 0.9 s` (respected by body hits AND storm ticks).
7. **Narayanastra enrage check:** Firing a **mirror** `narayana` must **not** trigger `enraged = true`; only firing a non-mirror Astra while `narayana > 0 && !bowed` doubles disc damage.
8. **Per-warrior Astra isolation:** Never store unlocked Astras in a single global list. Track `warrior_astras[warrior_id]`, `warrior_wins[warrior_id]`, and `warrior_playtime[warrior_id]` separately so each warrior attains Astras via their own Tapas.

### 10.3 Headless Self-Verification in Godot
Add `mobile/tests/run_tests.gd` (extending `SceneTree`) runnable from CLI with:
```bash
godot --headless --path mobile --script res://tests/run_tests.gd
```
Port the assertions from `tests/clash.test.ts`, `tests/physics.test.ts`, `tests/intercept.test.ts`, and `tests/profile.test.ts` into `run_tests.gd` so every milestone can be verified automatically before testing on a device.

### 10.4 Future-Proof Asset Hooks (Voice Cloning & Portraits)
- **Voice-Cloned Mantras (Kaggle `saisyamp/astra-mantras`):** In `AudioManager.play_mantra(astra_id, warrior_id)`, check `res://assets/mantras/<warrior_id>/<astra_id>.mp3` first and automatically fall back to `res://assets/mantras/default_male/<astra_id>.mp3`. When cloned voices are later generated on Kaggle, dropping them into `<warrior_id>/` requires zero code changes.
- **Dedicated Side/Front Cut-In Portraits:** In `MantraCutIn.tscn`, check `res://assets/portraits/<warrior_id>_side.webp` and `_front.webp` first, falling back to the cropped rig head from `rigparts.generated.ts`.
- **Expansion Backlog:** See `astras.md` for the next wave of scriptural Astras (*Brahmanda*, *Sudarshana*, *Raudrastra*, *Mayastra*, *Trishulastra*, *Anjalikastra*) and playable warriors (*Abhimanyu* with *Raudra*, *Rama* with *Kodanda*).

### 10.5 Milestone Acceptance Criteria (Definition of Done)
- **M1 Done:** `astra_data.json` generated with all 23 Astras, 10 warriors, 6 bows, 10 ladder chapters, 22 mantra timings; `mobile/project.godot` opens cleanly; `run_tests.gd` passes `GameData` & `ProfileStore` checks.
- **M2 Done:** Playable duel loop at `120 Hz` with relative touch slingshot, wind/gusts, Focus slow-mo, tap-to-intercept, and `run_tests.gd` passing all 4-tier clash & ballistics tests.
- **M3 Done:** `WarriorRig.tscn` IK arms track bow/string smoothly with blended `idle`/`draw`/`recoil`/`stun`/`pranam_bow` states; HDR bloom + all 5 `.gdshader` effects visible at 60 FPS.
- **M4 Done:** Full 10-chapter Kurukshetra + Lanka campaign playable with Ashram XP unlocks, Divine Bow selection, once-per-campaign Supreme seals, and off-quiver `✦ INVOKE` drawer + `Q` quick-counter.
- **M5 Done:** Skippable Side → Front Mantra Cut-In plays synced `.mp3` audio, zoomed cosmic flight & mirror clash camera triggers on all 7 Supreme Astras, and Android `.apk` installs and runs smoothly in landscape with haptics on a physical phone.

---

## 11. Milestone 6 — Visual Polish, Mobile HUD Parity & Hardware Readiness

*(Milestones 1–5 are complete as of commit `82323ec`. This pass replaces the remaining placeholder drawing primitives in `mobile/scripts/battle.gd`, fixes HUD zoom/control gaps in `mobile/scripts/battle_hud.gd`, and brings the Godot 4 mobile app to release-grade visual quality.)*

### 11.1 Replace Placeholder Battle Visuals (`mobile/scripts/battle.gd`)
1. **Painted Parallax Battlefield:** Replace flat rectangles/polygons in `_paint_sky()` and `_paint_ground()` (`battle.gd:975-988`) with the 6 painted layers already imported in `mobile/assets/sprites/` (`scene-sky.webp`, `scene-mountains.webp`, `scene-camp.webp`, `scene-ground.webp`, `scene-fore.webp`, `ground.webp`) driven by `Parallax2D` so they scroll smoothly with `BattleCamera2D` zoom and pan.
2. **Painted Projectiles & Supreme VFX:** Replace the plain `draw_circle` projectiles (`battle.gd:993-995`) with:
   - `astras.webp` (6-row arrow sheet with archer's paradox wobble) and `astras2.webp` (`naga`, `garuda`, `parvata`, `vajra`, `narayana`, `surya`).
   - Additive `effects.webp` & `effects2.webp` 4×4 impact/clash/wound/block bursts (`CanvasItemMaterial.BLEND_MODE_ADD`) replacing the single `draw_arc` ring (`battle.gd:997`).
   - `GPUParticles2D` elemental trails/sparks, `PointLight2D` dynamic glow on Astras, floating pop-in damage numbers (`CRIT` gold outline), and bespoke cosmic graphics for all 7 Supreme Astras (`vajra`, `brahma`, `narayana`, `pashupata`, `vasavi`, `vaishnava`, `brahmashira`).
3. **Painted Horses & Death Shatter:** Replace the brown ellipse horse placeholder (`battle.gd:1020-1024`) with `horses.webp` (breathing/pawing animation + hit flash). Replace `warrior.visible = a["alive"]` on defeat with a polygon shard shatter / ragdoll burst.
4. **Incoming Intercept Cues & Aim Readout:** Render dashed red (lethal) / amber (miss) predicted trajectory arcs, pulsing impact `X`, and countdown reticles around incoming enemy shafts, plus an angle/power arc readout around the player's bow during drag.

### 11.2 Mobile HUD & Controls Parity (`mobile/scripts/battle_hud.gd`, `mobile/scripts/battle.gd`)
1. **Move HP Bars, Wind & Banners into `BattleHud` (`CanvasLayer`):** Remove world-space `_draw_hud()` (`battle.gd:1036-1053`) so HP bars, warrior medallions, horse/chariot/Kavacha status pips, wind gauge, gust warnings, and callouts stay locked to the screen safe area even when `BattleFx` zooms `1.6×` on Supreme Astras.
2. **Add `BOW · PRANAM` Touch Button & Indrastra Split:**
   - Surface a prominent pulsing **`BOW · PRANAM`** button in `BattleHud` whenever `left.narayana > 0 && !left.bowed` (plus `KeyS` / `ArrowDown` on keyboard).
   - Allow tapping mid-flight (or pressing `Space` / a contextual **`SPLIT INDRA`** button) to split the player's own *Indrastra* into 10 arrows.
3. **Astra Medallion Icons & Counter Highlights:** Render `astra-icons.webp` medallions inside quiver and `✦ INVOKE` drawer buttons, with a glowing cyan `COUNTER` border on any button that hard-counters an inbound enemy Astra.
4. **Bundled Typography:** Bundle `Cinzel`, `Inter`, and `NotoSansDevanagari` `.ttf` fonts in `mobile/assets/fonts/` and apply them in `UiKit` and `MantraCutIn` so Latin display headings and Sanskrit Devanagari mantras render identically across all Android devices.

### 11.3 Modes, Audio Atmosphere & Hardware Verification
1. **Menu Modes:** Add **Guided 4-Step Tutorial**, **Feats** screen, and **Pass & Play (2P)** to `menu_screen.gd`.
2. **Battlefield Ambience:** Add a subtle looping tanpura / war-drum `Music` bus in `AudioManager.gd` (ducks cleanly during `MantraCutIn` chants).
3. **On-Device Android Test:** Follow `mobile/ANDROID.md` to build `mobile/build/astra.apk`, install via `adb install -r`, and verify 60 FPS under HDR bloom, safe-area clearance, haptics, and Devanagari rendering on a physical Android phone.

### 11.4 Milestone 6 Kickoff Prompt (For Your Other Device's AI Agent)
> *"Pull `main` and read Section 11 of `approach.md`. Execute **Milestone 6** in order: (1) move HP bars, medallions, rig pips, wind gauge, and banners from `battle.gd._draw_hud()` into `BattleHud` (`CanvasLayer`) and add the `BOW · PRANAM` touch button + Indrastra split trigger; (2) replace placeholder sky/ground/horses/circle-projectiles/arcs in `battle.gd` with the painted parallax layers, `horses.webp`, `astras*.webp`, additive `effects*.webp`, `GPUParticles2D`, floating damage numbers, and intercept cues; (3) add `astra-icons.webp` medallions to quiver/drawer buttons, bundle Cinzel/Inter/Devanagari fonts, and run `mobile/tests/run_tests.gd` to confirm all tests pass."*

---

## 12. Post-Milestone 6 Godot 4 Roadmap (Milestones 7–10 — Studio-Grade Mobile Upgrades)

Once Milestone 6 finishes visual parity, these four milestones unlock **Godot 4's native strengths** (dynamic 2D lighting, GPU particles, shaders, adaptive audio, and store-ready mobile polish) to make **ASTRA** stand out on Android and iOS.

### Milestone 7 — Dynamic 2D Lighting, Chapter Atmospheres & Weather
- **Per-Chapter Lighting & Mood (`CanvasModulate` + `WorldEnvironment`):**
  - Give each chapter a distinct time-of-day palette across the 10-duel campaign: golden dawn (*Susharma*), crimson pre-sunset (*Jayadratha*), storm-lit twilight (*Dronacharya*), ash-silver dusk (*Bhishma*), blazing solar noon (*Karna*), and volcanic obsidian night (*Kumbhakarna*, *Indrajit*, *Ravana*).
- **Real-Time Elemental `PointLight2D` + 2D Normal Maps:**
  - Attach colored `PointLight2D` nodes to glowing Astras, burning ground zones, and charged bowstrings so flying *Agneyastra*, *Vajrastra*, and *Pashupatastra* dynamically illuminate the warriors, chariots, and mounds as they pass overhead.
  - Add lightweight 2D normal maps (`CanvasTexture` normal slot) to `chariot-body.webp`, `ground.webp`, and warrior rigs so fire/lightning flashes catch armor edges (especially Karna's golden *Kavacha*).
- **Dynamic Weather (`GPUParticles2D`):**
  - Chapter-driven dust, drifting embers, and rain streaks synced to `Battle.wind` and `gust`, with subtle thunder flashes during *Indrajit* and *Parjanyastra* storms.

### Milestone 8 — Boss Phase Engine, Signature Chapter Mechanics & Transactional Seals
- **Reusable `BossPhase` Resource (`mobile/resources/boss_phase.gd`):**
  - Data-driven `.tres` phases (`phase_name`, `hp_threshold`, `attack_interval`, `aggression_multiplier`, `enabled_astras`, `environment_id`, `special_ability_id`) managed by a dedicated `BossPhaseController` without bloating `battle.gd`.
  - **Safe Transition Rule:** Never trigger a phase transition while an active mid-air interception or mantra cut-in is in progress.
- **Signature Chapter Mechanics (Build First 3 → Then Remaining 7):**
  1. **Chapter II — Jayadratha (*The Sunset Vow*):** Dynamic Solar Dial twilight timer (`CanvasModulate` shifts daylight → orange dusk); headshots & perfect intercepts delay sunset; in the final 2 turns Krishna's *Sudarshana* eclipse baits Jayadratha into dropping his guard (`1.5×` incoming damage) for a climactic finish.
  2. **Chapter VII — Karna (*The Wheel of Fate*):** Scripted chariot-wheel sink (`-45 px` Y-offset, disables dodge) at `<50%` HP with a **Dharma-Sankata** choice (*Strike while sunken* for a free crit + `+20%` enemy wrath, or *Hold fire for Kshatriya Dharma* for `+35` Tapas & discounted counter-seal).
  3. **Chapter IX — Indrajit (*Nikumbhila Yajna*):** Vanishes into storm clouds (`alpha = 0.15`) after Astras (`Shabdavedhi` / `Suryastra` / `Vayavyastra` reveals him); at `35%` HP retreats behind an `80 HP` **Nikumbhila Yajna Altar** charging `Brahmastra` over 3 turns—forcing a DPS race to shatter the altar.
  4. **Remaining Chapters:**
     - *Susharma* (Samsaptaka flanker chariots every 3 turns cleared by AoE/volley Astras)
     - *Bhagadatta* (high war-elephant elevation `+140 px` + timed **INTERPOSE** prompt where Krishna absorbs *Vaishnavastra* into a *Vaijayanti* garland for `+40` Tapas)
     - *Ashwatthama* (2 headshots or *Vajra*/*Parvata* head-strike shatters his forehead *Chintamani* gem to stop regeneration)
     - *Dronacharya* (3-ring *Chakravyuha* rotating lotus-shield barriers penetrated by high-arc or piercing Astras)
     - *Bhishma* (below `30%` HP, pin him in ***Sharasayya*** arrow-bed via 5 consecutive hits or *Indrastra*/*Bhargavastra* on a wrecked chariot)
     - *Kumbhakarna* (3-turn drowsy shield; waking early with fire/thunder triggers rampage boulders)
     - *Ravana* (10 glowing crown head-orbs; severed heads regenerate in 2 turns unless cauterized by `Agneyastra` / `Suryastra`, culminating in a Supreme showdown beatable even with `0/6` seals).
- **Transactional Supreme Seal Inventory & Bhasma Shatter (`ProfileStore.gd`):**
  - Display all 6 Supreme Seals as glowing *Rudraksha/Yantra* medallions on the Campaign Map (**Supreme Seals Preserved: `X / 6`**) that crack into **Ash (`Bhasma`)** via dissolve shader when spent.
  - **Pre-Duel Snapshot Rule:** Snapshot spent seals on duel start and only commit seal consumption on duel completion—retrying a chapter or losing app focus/crashing mid-duel restores the pre-duel snapshot.
  - **Maha-Tapasya Shrine (Anti-Softlock Safety Valve):** Optional high-difficulty shrine node that can re-forge **1 shattered Supreme Seal** if a player burns all 6 early.
- **Pre-Battle Story Dialogues, Dedicated Portraits, Cloned Voices & Final-Blow Kill Cam:**
  - Skippable 2-line epic banter before boss fights; drop-in hooks for `mobile/assets/portraits/<warrior>_side.webp` & `_front.webp` and Kaggle cloned voices (`mobile/assets/mantras/<warrior>/<astra>.mp3`).
  - `0.25×` slow-motion final-blow kill cam (`0.18 s` before lethal impact) with deep shankha/gong resonance.

### Milestone 9 — Tapasya Penance Trials, Roster Expansion & Replayable Modes
- **Reusable `TapasyaTrial` Framework (`mobile/resources/tapasya_trial.gd`):**
  - One configurable trial controller (`trial_id`, `reward_astra`, `target_hits`, `max_misses`, `required_counters`, `max_duration`, `minimum_tapas`) so iconic Astras are earned through skill trials rather than plain win grinding:
    1. **Indrakila Mountain (*Kirata's Test* → `Pashupatastra`):** Shiva disguised as a Kirata negates every Astra you fire; survive 6 turns using pure ballistics, headshots, and `0.08 s` dodge i-frames until he reveals the Trishula.
    2. **The Blindfolded Sabha (*Matsya-Yantra* → `Shabdavedhi`):** Pitch-black arena (`CanvasModulate`) except for a lower water reflection pool and spatial audio chimes—aim strictly by reflection and sound.
    3. **Khandava Forest (*Agni's Canopy* → `Varunastra` & `Parjanyastra`):** Intercept Indra's falling lightning bolts mid-air (`Perfect Mid-Air Blocks`) to build Tapas and quench forest fire nodes.
    4. **Trial of Preservation (`Vaishnavastra`) & Trial of Creation (`Brahmashirsha`):** Multi-wave elemental counter defense and 4-target shifting-wind ballistic mastery.
  - *3-Stage Astra Progression + Guru-Shishya Scrolls:* Discovery → Blessing (per warrior) → Mastery (modest usability perk, **never** bypassing the Supreme mirror-only rule). Mastering an Astra on one warrior (e.g., 5 Perfect Blocks with `Garudastra` as Arjuna) grants a **Guru Scroll** halving its Tapasya XP unlock cost on other roster warriors—rewarding roster experimentation while preserving per-warrior attainment.
- **Three Short-Session Replayable Modes (2–4 min mobile sessions):**
  1. **Akshaya Astra / Rajasuya Gauntlet (Endless / 5-Duel Roguelike Survival):** Escalating opponent waves with temporary **Rishi Boons** between bouts (`+10` Tapas reserve, Perfect Block fires free `Agneyastra` spark, regenerative chariot armor, wider intercept window) and personal-best tracking.
  2. **Astra-Kuta / Astra Pariksha (Daily 2-Min Tactical Puzzle):** Deterministic JSON mid-duel snapshot shared daily (e.g., *"Ekalavya at `15 HP` with `Naga-Pasha` & `Agneyastra` already mid-air—survive and win in 2 turns"*), 3-star ranked by lowest Tapas spent and fewest shots.
  3. **Dharma Yuddha (Karmic Challenge):** Rule-bound constraint duels (*No Supremes*, *No Dodging*, *Plain Arrows Only*, *Never Harm Horses*, *True Counters Only*) with a post-duel Dharma evaluation (*Sattva*) and cosmetic battlefield rewards.
- **New Playable Warriors & Scriptural Astras (from `astras.md`):**
  - **Abhimanyu** (*Raudra Dhanush*) & **Rama** (*Sharnga / Kodanda*); next-wave Astras: **Brahmanda Astra**, **Sudarshana Astra**, **Mayastra**, **Anjalikastra**.
- **Optional Future Experiment (Post-Playtest Only):** Chariot 3-position relocation (Lower / Elevated / Damaged) and 3-way Stances (*Kavacha* / *Dhyana* / *Pratighata*)—defer until Milestones 6–9 are validated on physical phones so mobile touch controls remain uncluttered.

### Milestone 10 — Adaptive Mobile Performance, Rich Audio & Store Release
- **Design Invariants (Non-Negotiable):**
  - Chapter gimmicks may alter visibility, timing, weather, or aggression, **never** silently override the 23-Astra counter matrix or Supreme mirror-only rules.
  - Keep existing `mobile/scripts/` & `mobile/autoload/` layout intact; add new `.tres` data classes cleanly under `mobile/resources/`.
- **Adaptive Quality Presets (`Low` / `Medium` / `High` in Settings):**
  - Allow players (or auto-fallback on frame drops) to toggle `hdr_2d`, `PointLight2D`, and `GPUParticles2D` density so budget Android phones stay locked at `60 FPS` and flagship phones run at `120 FPS`.
- **Layered Organic SFX & Adaptive Music:**
  - Layer organic audio (bow wood tension creak, velocity-pitched arrow whoosh, splintering wood on chariot hits, horse whinny, thunder crack) + an adaptive tanpura/mridangam/war-drum loop that intensifies when either warrior drops below `35%` HP and ducks cleanly during Mantra chants.
- **Store & CI Readiness:**
  - Atomic save writes in `ProfileStore.gd` (`user://astra_profile.json.tmp` → rename) so sudden app kills never corrupt campaign/seal progress.
  - Android Adaptive Icon, launch splash screen, Google Play Games achievements (mapped to `feats.ts`) + cloud save backup.
  - Add `.github/workflows/android.yml` using `chickensoft-games/setup-godot` to automatically run `mobile/tests/run_tests.gd` and build debug `.apk` artifacts on every push.

### Milestone 11 — Self-Play Tactical Decision AI (Kaggle-Trained Policy Network)
Replace static opponent heuristics with a **lightweight, purpose-built decision model (~100K–500K params, ~200–500 KB weights)** trained via self-play on Kaggle GPU—inspired by competitive game-AI (Pokémon / simulation RL) architectures rather than heavy on-device LLMs:
- **Compact State & History Encoding (~50 floats + 5–8 turn window):**
  - Encodes own/foe HP, chariot HP, horse state, Tapas, wind/gust, incoming Astra ID & ETA, spent Supreme seals, warrior/bow IDs, and the player's recent Astra/target sequence so a **GRU or tiny Decision Transformer** reads player habits mid-match (e.g., baiting a player who repeatedly counters `Agneyastra` with `Varunastra`).
- **Action-Masked Tactical Head (Zero Hallucinations):**
  - Strictly masks output logits to **legal, affordable, unsealed Astras** plus high-level intent (`head`, `body`, `chariot`, `horses`, `mid-air intercept`, `dodge/wait`).
  - Exact trajectory, wind compensation, and lead-angle math remain delegated to the deterministic `Ballistics` solver.
- **Personality & Difficulty Conditioning (`tools/kaggle/ai_policy/`):**
  - Fast Python combat-matrix simulator on Kaggle GPU running PPO / self-play conditioned on `(warrior_id, difficulty)` so a single ~300 KB model naturally plays distinct styles (patient Bhishma, high-risk Karna, deceptive Indrajit) across Easy / Normal / Hard.
- **Zero-Dependency Mobile Inference (`mobile/scripts/ai_brain.gd`):**
  - Pure GDScript forward pass (`<0.5 ms` per decision on mid-range Android CPUs, zero APK/RAM bloat, zero thermal spike), deterministic under seeded RNG for `combat_tests.gd`, with clean fallback to the rule-based `AiBrain`.

### Milestone 12 — Fortress Raid Phase 2: Mythic Roster, Air Layer & Capturable Astra Turrets
Expand Fortress Raid (`src/raid/` + `mobile/scripts/raid/`) from the initial 5-troop / 3-defense roster into a deeper air-and-ground tactical siege with capture-the-objective counterplay:

#### New Troops
- **Garudas (`garuda` — Air Unit):** Flying celestial eagles that glide over walls, moats, rubble, and ground splash (*Shataghni* / *Kantaka* spikes), prioritizing *Dhanush Burj*, *Sahasra-Dhanush*, and *Astra Turrets*. Only anti-air arrow towers and *Astra Turrets* can hit air units.
- **Mahagaja / Airavata (`mahagaja` — Tier-2 Multi-Tusked War Elephant):** Unlocked in late Durgs (Ch. VI+). Four-tusked armored siege juggernaut with higher HP/damage than standard *Gaja*, unaffected by rubble slow, shatters *Kantaka Dwar* gates in 2–3 blows, and resists *Agni Kund* fire recoil.
- **Mantrikas (`mantrika` — Battle Mystics):** Fragile ranged casters who channel mantric hex bolts that strip *Tapa-Stambha* wards from range, suppress *Mandir* healing, and slow enemy defense attack rates.
- **Narayani Sena (`narayani` — Krishna's Elite Vanguard):** High-HP, high-DPS elite phalanx with `-35%` incoming arrow/splash damage and a banner aura boosting nearby *Padati* and *Ashvarohi*.
- **Additional Dynamic Units (Batch 2+):**
  - **Naga-Diggers (*Patala* Tunnelers):** Burrow under walls and moats to surface inside the courtyard and ambush *Mandirs* or capture **Astra Trigger Points**.
  - **Rathis (War Chariots):** Fast ranged skirmishers firing while moving along outer flanks to draw arrow-tower fire away from *Mantrikas*.
  - **Vaidya / Ashwini Healers:** Trailing battlefield support units that heal *Mahagaja* / *Narayani Sena* and cleanse burn, freeze, and *Naga-Pasha* binds.

#### New Defenses & Strategic Objective
- **Sahasra-Dhanush (`sahasra_burj` — 10-Arrow Volley Tower):** Releases a fan of **10 arrows at once**, punishing light troop swarms (*Padati*, *Vanara*, *Garudas*); range and volley spread scale up with Durg rating (Ch. V–X), rewarding heavy tanking (*Gaja* / *Mahagaja* / *Narayani Sena*).
- **Divya-Astra Turret (`astra_turret`) + Capturable Trigger Point (`trigger_peetha`):**
  - Late Durgs link 1–2 **Astra Turrets** (loaded with chapter-themed Divya Astras: *Agni*, *Shakti*, *Vajra*, *Parvata*, *Naga-Pasha*, *Somastra* freeze) via glowing ground conduits to a **Trigger Point (*Sankalpa Peetha*)**.
  - Whenever the defending Commander (or garrison) holds the Trigger Point, the turret fires its Divya Astra anywhere on the battlefield on a cooldown (~18 s).
  - **Tactical Counterplay:** If attacking troops **capture and hold the Trigger Point** (stand inside its ring for 3 s, or destroy its shrine), the linked Astra Turrets shut down—creating a genuine strategic decision between rushing the Trigger Point vs. pushing straight for the *Rajmahal*.
- **Jwala-Yantra (`jwala_yantra` — Fireball Launcher):** Fires low-arc rolling fireballs down a lane with no close-range blind spot, leaving short burning ground trails countered by flanking or *Varunastra*.
- **Vayu-Stambha (`vayu_stambha` — Wind Repulsor Tower):** Periodically blasts a directional gale pushing *Garudas* and charging *Ashvarohi* back off the ramparts.

#### Parallel Implementation Split (Antigravity vs. Cursor)
- **Batch 1 (Air Layer + Volley Tower + Capturable Astra Turret):**
  - **Antigravity:** Simulation & data model (`src/raid/model.ts`, `src/raid/engine.ts`, `tests/raidPhase2.test.ts`), Godot parity (`mobile/scripts/raid/raid_model.gd`, `raid_engine.gd`), plus Kaggle GPU sculpted `.glb` models (`tools/kaggle/units_3d/` → `garuda.glb`, `vanara.glb`, `mahagaja.glb`, `mantrika.glb`, `narayani.glb`).
  - **Cursor:** 3D & 2D visuals (`src/raid/view3d.ts`, `src/raid/units3d.ts`, `src/raid/art.ts`, `src/raid/render.ts`) — flying altitude & bob for `garuda`, 10-arrow fan volley trails for `sahasra_burj`, glowing turret-to-trigger conduit lines & capture progress ring for `trigger_peetha` / `astra_turret`, and Divya Astra impact VFX (freeze tint, *Naga-Pasha* vine coils, *Vajra* stun arcs).
- **Batch 2 (Mahagaja, Mantrikas, Narayani Sena & Jwala-Yantra):** Same clean engine-vs-renderer split once Batch 1 is tested and balanced. *(Completed in `0719cde`, `9e83d90`, `eb2a753`, `c09e658`, `640f3d3`.)*

---

### Milestone 13 — Fortress Raid Phase 3: Tactical Control, Mythic Innovations & Duel Synergies

*(Follows Milestone 12 and the Wave A upgrades — Rally/Focus-Fire, Scout Hero Picker, 1×/2× Speed, Post-Raid Stats, Story Banter, and Bonus Objectives.)*

#### Track A — Top 5 High-Impact Novel Additions
1. **Setu-Bandha Vanara Bridge-Builders (`setu_vanara`):**
   - Engineering troop (`housing: 2`) that channels `1.2 s` at a moat edge to build a permanent `2×2` walkable timber causeway (`TERRAIN_BRIDGE = 3`, `1.0×` speed for all ground troops), saving *Parvatastra*.
   - **Fire Counterplay:** *Agni Kund* / *Jwala-Yantra* fire burns bridges back to water in `3.0 s` unless quenched by *Varunastra*.
2. **Pratibimba Astra (`pratibimba` — Defense-Cloning Raid Spell):**
   - Cast on any enemy defense (`radius: 2.2`, unlocked Ch. VI+; blocked by *Tapa-Stambha* wards) to spawn a fragile allied holographic copy (`35%` HP, `9 s` duration) in `alliedTurrets[]` that turns the fortress's own tower against enemy buildings and the commander.
3. **Named Synergy Pairs (Combo Callouts + Tactical Payoffs):**
   - **`Mantra-Agni`** (*Mantrika Hex + Agneyastra*): `+25%` burn damage on hexed *Tapa-Stambha* zones.
   - **`Setu-Varuna`** (*Varunastra + Burning Bridge*): Permanently saves a burning bridge and heals troops on it.
   - **`Breach-Charge`** (*Vanara Breach + Ashvarohi*): Riders crossing fresh wall rubble (`< 5 s`) gain `+30%` sprint for `4 s`.
   - **`Shunya-Peetha`** (*Peetha Capture*): Capturing `trigger_peetha` grants `+30` instant Raid Tapas.
4. **Manavastra (Knockback Wind-Wave — Raid & Duel):**
   - **Raid:** Instant wind-wave (`radius: 3.5`) that hurls the defending Commander `5.5` tiles away from the palace, resetting `abilityCd` with a `2.5 s` stagger (*Kumbhakarna* / giant commanders resist `50%`).
   - **Duel:** Non-lethal wind shaft (`12` dmg) that pushes the opponent `140 px` backward along the mound, drains `-20` Tapas, and resets dodge cooldown (countered by *Parvatastra*).
5. **Passive Command Traits for All 10 Raid Heroes:**
   - **Arjuna:** Allied *Dhanurdhara* & *Mantrika* gain `+20%` range.
   - **Karna:** *Kavacha Aura* — melee allies within `4` tiles take `-15%` tower damage.
   - **Bhishma:** *Grandfather's Vow* — triggering *Iccha Mrityu* or falling grants all allies `+35%` attack speed for `6 s`.
   - **Dronacharya:** *Acharya's Command* — Focus-Fire orders apply map-wide instead of `7`-tile radius.
   - **Ekalavya:** *Forest Stride* — allied troops ignore `TERRAIN_SLOPE` drag.
   - **Ashvatthama:** *Chintamani Pulse* — allied troops within `4` tiles regenerate `+6 HP/s`.
   - **Bhagadatta:** *Supratika Might* — *Gaja* & *Mahagaja* deal `+25%` damage to walls & gates.
   - **Kumbhakarna:** *Colossus Anchor* — allies resist `-50%` knockback from *Vayu-Stambha* & cannons.
   - **Indrajit:** *Mayavi Veil* — first `4 s` after hero deploy, allies within `4` tiles are stealthed from towers.
   - **Ravana:** *Lanka Plunder* — every destroyed defense grants `+10` extra Raid Tapas.

#### Track B — Next-Wave Depth & Enemy Variety (Backlog)
- **Quick Wins:** In-raid **Troop Veterancy Chevrons** (`+10%` dmg/HP at 2 & 4 destroyed buildings), **Commander Fort Boons** (1 passive per boss durg), **Duel Astra Chaining** (winning a true counter imbues the next plain arrow with that element), **Armoury Level-5 Specialisations**, and **Charioteer (Sarathi) Duel Traits**.
- **New Units & Enemy AI:** **Chhaya-Sena Decoys** (taunt fire from towers/commander), **Pasha-Dhari** (single-target ranged binder), **Shakata Supply Carts** (mobile heal + bonus loot), **Ghatotkacha** (flying-to-giant shapeshifter buffed under *Night Raid*), **Garrison Sally from Shivir** (defending soldiers deploy at 50% time or palace hit), and **Rakshasa Night Patrols** in Lanka durgs.
- **Additional Astras:** **Kalachakra Zone** (raid time-slow field), **Bhaumastra** (temporary earthen cover rampart), **Varuna-Pasha** (drags defending commander/crew), **Gandharvastra** (duel cue flicker countered by *Shabdavedhi*), and **Akshaya Tuna** (duel plain-arrow clash split).
- **Web Modes & Accessibility:** Port Godot's extra duel modes to web (*Daily Astra Pariksha*, *Tapasya Trials*, *Rajasuya Gauntlet*), colour-blind-safe deploy/range markers, web vibration haptics, and shareable 3-star / Daily Durg seed cards.
