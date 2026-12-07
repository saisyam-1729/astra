# ASTRA — Kurukshetra & Lanka Celestial Archery

An HTML5 Canvas + TypeScript mythological archery dueling game featuring physics-driven ballistics, mid-air Astra-vs-Astra clashes, two-bone IK warriors, soft-body cloth & spring-physics bows, and a 10-chapter antagonist campaign across the **Kurukshetra** and **Lanka** arcs.

## Key Features
- **120 Hz Fixed-Step Ballistics & Wind:** Wind shifts, random gusts, elevated mounds, destructible chariots & horses, and Focus slow-motion interception.
- **17 Astras (Sadharan Bana + 16 Divine Astras including Pashupatastra):**
  - **True Elemental / Lore Counters:** Negate incoming Astras cleanly (e.g. `Varuna` / `Vayu` / `Parjanya` vs `Agni`; `Garuda` vs `Naga`; `Vayu` vs `Parvata` & volleys).
  - **Weakened Breakthrough:** Responding with a non-counter Astra reduces the incoming Astra's capability, but it still breaks through to deal damage.
  - **Supreme Astras (`Vajrastra`, `Brahmastra`, `Narayanastra`, `Pashupatastra`):** Mirror-only negation, zoomed-in **Cosmic Flight & Interception Cinematics**, and a **1-use-per-campaign per warrior** limit on `Brahma`, `Narayana`, and `Pashupata`.
- **Skippable Pre-Astra Mantra Cut-Ins:** Side-View → Front-View invocation sequences with full Sanskrit mantras (Devanagari + transliteration), paired with a Kaggle voice-cloning pipeline in `tools/kaggle/mantras/generate_mantras.py`.
- **Lore-Accurate Antagonist Campaign:** 10 chapters (*Susharma → Jayadratha → Bhagadatta → Ashvatthama → Dronacharya → Bhishma → Karna → Kumbhakarna → Indrajit → Ravana*) plus Pass & Play, Practice Arena, and Ashram progression.

## Controls
- **Aim & Loose:** Drag back anywhere (relative slingshot pull) and release.
- **Select Astra:** `B` (Basic) or `1`–`5` (equipped hotbar).
- **Intercept:** Tap an incoming arrow / trajectory or press `E`.
- **Dodge:** `A` / `D` or on-screen `◀` / `▶` buttons.
- **Split Indrastra:** `Space` or tap mid-flight.
- **Bow to Narayanastra (Pranam):** `S` / `ArrowDown` or tap the **BOW · PRANAM** button.
- **Skip Mantra Cut-In:** `Space`, `Enter`, or tap.
- **Pause / Mute:** `Esc` / `M`.

## Development
```bash
npm install
npm run dev      # Start local dev server
npm test         # Run Vitest suite
npm run build    # Type-check & production Vite build
```
