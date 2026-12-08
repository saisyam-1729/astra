# Building ASTRA for Android

The Godot project in this folder is landscape-only (`display/window/handheld/orientation`),
uses the Mobile renderer with HDR 2D, and needs only the `VIBRATE` permission (haptics).

## One-time setup

1. Install **JDK 17** and the **Android SDK** (command-line tools are enough): platform-tools,
   `platforms;android-34`, `build-tools;34.0.0`, `cmdline-tools;latest`.
2. In Godot: **Editor > Editor Settings > Export > Android** and set the Android SDK path and
   the JDK path. Godot creates a debug keystore for you (or point it at your own).
3. **Editor > Manage Export Templates** and install the templates for your Godot version
   (4.7.2 here). Without them the export button stays disabled.
4. Copy `export_presets.cfg.example` to `export_presets.cfg` (it is git-ignored), or recreate the
   preset under **Project > Export > Add... > Android**.

## Build

Debug APK, installable with `adb install`:

```powershell
godot --headless --path mobile --import --quit
godot --headless --path mobile --export-debug "Android" build/astra.apk
adb install -r mobile/build/astra.apk
```

Play Store bundle: enable **Use Gradle Build** and set the export format to AAB in the preset,
install the Android build template (**Project > Install Android Build Template**), configure a
release keystore, then `--export-release "Android" build/astra.aab`.

## On-device checklist

- Launches in landscape and stays there when rotated (sensor landscape).
- Menu, Ashram and Settings buttons are comfortably tappable; the HUD clears notches and rounded
  corners (it reads `DisplayServer.get_display_safe_area()`).
- Slingshot draw anywhere on screen, tap-to-intercept, dodge buttons, the INVOKE drawer and pause.
- Haptics: light ticks at half and full draw, medium on release and hits, heavy on headshots,
  chariot wrecks and Supreme clashes (turned off by Settings > Reduced motion & haptics).
- Mantra cut-ins play their clips and flip from side to front view at the clip's `cutMs`; tap skips.
- Devanagari mantra text renders (it relies on a system font with Devanagari glyphs).
- Frame rate holds around 60 FPS during Supreme astra cinematics; if not, lower
  `rendering/viewport/hdr_2d` first, then the glow settings in `scripts/battle_fx.gd`.

None of this has been run on hardware from the development machine, which has no Android SDK.

## Release features (Milestone 10)

- **Graphics quality** (Settings): Auto, Low, Medium, High. Auto starts at High and steps down when
  the 2-second average frame time runs 35% over budget (60 FPS cap on Low/Medium, 120 on High).
- **Icons and splash**: `assets/icons/` holds the adaptive icon layers (foreground, background,
  monochrome), a legacy 192 px icon and the launch splash; the export preset template points at them.
- **Cloud backup**: `user_data_backup/allow=true` lets Android Auto Backup carry
  `user://astra_profile.json` to a new device. Saves are written to a `.tmp` file and renamed.
- **Play Games achievements**: fill the ids from the Play Console into `data/play_games.json`
  (feat id -> achievement id) and install a Godot Play Games plugin that registers the
  `GodotPlayGamesServices` singleton with `unlock_achievement(id)`. Without both, it is a no-op.
- **CI**: `.github/workflows/android.yml` runs the headless tests and uploads a debug APK on every
  push touching `mobile/`.
