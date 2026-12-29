# ASTRA v1.0.0-rc1 — Release Readiness & Platform Parity Checklist

## 1. Automated Quality Gates (CI)
- **Web Unit & Contract Suite (`npm test`):** 42 test files covering Duel physics, 4-tier Astra clash matrix, Fortress Raid balance & determinism, Stage 2–5 progression/FTUE/Chronicle/Cloud adapters.
- **Web Type-Check & Production Bundle (`npm run build`):** `tsc --noEmit && vite build` with zero errors.
- **Godot Headless Contract Suite (`.github/workflows/ci.yml` & `android.yml`):** Runs `res://tests/contract_tests.gd` (Renown, Siege Consequences, Clash Matrix, FTUE, Progressive Unlocks) and `res://tests/run_tests.gd`.

## 2. Web ↔ Godot v1 Parity Matrix

| System | Shared Contract | Web Module | Godot Module | Status |
|---|---|---|---|---|
| 4-Tier Astra Clash Matrix | `shared/v1/clash_fixtures.json` | `src/astras/clash.ts` | `mobile/scripts/clash_resolver.gd` | Converged |
| Campaign Renown & Diminishing Returns | `shared/v1/economy_rules.json` | `src/progression/renown.ts` | `mobile/scripts/progression_v1.gd` | Converged |
| Siege Consequences (Raid → Duel) | `shared/v1/economy_rules.json` | `src/progression/renown.ts`, `src/raid/siege.ts` | `mobile/scripts/progression_v1.gd` | Converged |
| Treasury Cosmetics (Non-P2W) | `shared/v1/economy_rules.json` | `src/progression/cosmetics.ts`, `src/ui/treasury.ts` | `mobile/scripts/progression_v1.gd` | Converged |
| FTUE & Progressive Unlocks | `shared/v1/unlock_schedule.json` | `src/progression/ftue.ts` | `mobile/scripts/ftue_v1.gd` | Converged |
| Versioned Local-First Save (v2) | `SAVE_SCHEMA_VERSION = 2` | `src/progression/saveStore.ts` | `mobile/autoload/ProfileStore.gd` | Converged |
| Accessibility Settings | `colorblindSafe`, `largeText`, `leftHandedHud`, `haptics` | `src/engine/settings.ts` | `mobile/autoload/ProfileStore.gd` | Converged |
| Cloud Sync & Analytics Backend | `docs/supabase_v1_schema.sql` | `src/progression/supabaseCloud.ts`, `src/telemetry/supabaseAnalytics.ts` | Planned for Android Play Games / Supabase | Ready (Env-gated) |

## 3. Enabling Optional Cloud Sync (Supabase)
1. Run `docs/supabase_v1_schema.sql` in your Supabase project's SQL Editor.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in your hosting environment (GitHub Pages / Vercel / Cloudflare Pages).
3. When unset, ASTRA runs 100% locally with automatic backup (`astra_v1_backup`) and manual Save Code export/import.

## 4. Pre-Launch Manual Sign-Off (Stage 6 Beta)
- [ ] Playtest first 15 minutes (FTUE Steps 1–5) on desktop Chrome + mobile Safari/Chrome without coaching.
- [ ] Verify Save Code export/import round-trip across two browsers.
- [ ] Verify Colorblind Safe, Large Text, Left-Handed HUD, and Reduced Motion toggles in both Duel and Raid.
- [ ] Verify Android `.aab` signed build on low-, mid-, and high-range Android devices via Play Console Internal/Closed Testing.
- [ ] Tighten Supabase RLS policies to authenticated user IDs before general public launch.
