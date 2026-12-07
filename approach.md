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

> *"Read `approach.md` and inspect the referenced source files in `src/`. Begin with **Milestone 1**: create `tools/export_godot_data.mjs` to export `mobile/data/astra_data.json` and copy sprites/mantras, then scaffold the Godot 4 project in `mobile/` with `project.godot` and the autoload singletons (`GameData.gd`, `ProfileStore.gd`, `AudioManager.gd`, `Haptics.gd`)."*
