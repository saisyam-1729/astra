# ASTRA — Kurukshetra & Lanka

ASTRA is a browser game of the great wars. One road runs through the same ten foes twice: once as a celestial archery duel, and once as a fortress raid. You drag a bowstring, meet divine weapons in the air, and later land an army on the walls those same commanders hold.

![The Kurukshetra gate](docs/images/menu.png)

*The gate. Duel the ten warriors, raid their forts, or open the Ashram and learn the bow.*

Play it landscape, with a mouse or a finger. Duels are drawn in HTML5 Canvas, Fortress Raids render in real-time **3D PBR (Three.js)** with a live **3D / 2D** toggle, and a full **Godot 4** mobile port lives in [`mobile/`](mobile/). The rules, ballistics, and art live in this TypeScript repo.

## Two ways to fight

| Mode | What you do |
| --- | --- |
| **Duel** | A 10-chapter archery campaign. Aim, loose, and answer the enemy shaft before it lands. |
| **Vyuha War** | The same ten commanders, now behind walls. Scout the fort, drop troops, and call astras onto the buildings. |
| **Pass & Play** | Two players share one device and take turns on the bow. |
| **Practice Arena** | A target, a full Tapas bar, and room to miss. |
| **Ashram** | Wake warriors, receive astras, and choose a divine bow. |
| **Feats** | Thirteen lifetime challenges, from a first clash to clearing the campaign on Hard. |

## Celestial archery

![Arjuna facing Susharma on Kurukshetra](docs/images/duel.png)

*Chapter I. Arjuna and Susharma on their chariots, with Tapas, horses, and the chariot still intact.*

A duel is a turn-based archery exchange on a windy field. Drag back from anywhere and release: the shaft flies opposite your pull, like a slingshot. Gravity, wind, and sudden gusts bend the arc. A headshot lands for twice the force, a torso hit for full force, and a limb for less. Hits, and shots you survive, fill **Tapas**, the meter that pays for divine weapons.

Plain arrows are free. An astra is not. Before a divine shaft leaves the bow, the warrior can chant: a skippable side-view then front-view cut-in, with the Sanskrit mantra in Devanagari and in transliteration.

The real fight is often in the air. While an enemy arrow is still flying you can intercept it, tap the incoming path, or press `E`. A red path will wound you; an amber path falls short. Focus can slow time while a shaft is coming at you, so there is room to choose an answer.

When two astras meet, the clash has a rule:

- The **same astra** answers itself. Both shafts die.
- A **true counter** kills the incoming astra cleanly. Water, wind, and rain put out fire. Garuda breaks the serpents. Wind scatters a mountain and a volley.
- Any other answer **weakens** the incoming astra. It still breaks through, smaller and less able to burn, poison, stun, or blast.
- A **supreme astra** yields only to its own mirror: Vajra, Brahma, Narayana, Pashupata, Vasavi Shakti, Vaishnava, and Brahmashira. Two different supremes tear past each other, diminished, in a cosmic clash.

Brahma, Narayana, Pashupata, Vasavi Shakti, Vaishnava, and Brahmashira may be invoked **once per warrior per campaign**. Spend one, and that warrior cannot call it again on this road.

Chariots and horses are part of the duel, not scenery. Wreck the chariot and the aim scatters. Drop the horses and the dodge is gone. Dodge itself is a short burst along the mound, with a cooldown.

### The ten chapters

Each chapter is a named antagonist, and each one changes the field.

| | Foe | The field |
| --- | --- | --- |
| I | Susharma, King of Trigarta | The Samsaptaka vanguard draws you out of the formation. |
| II | Jayadratha, King of Sindhu | A vow before sunset. The clock is part of the duel. |
| III | Bhagadatta, King of Pragjyotisha | He fights from the back of Supratika, the war elephant. |
| IV | Ashvatthama, son of Drona | The Chintamani gem keeps him standing until it breaks. |
| V | Dronacharya | The preceptor bars the field inside a Chakravyuha. |
| VI | Bhishma | Iccha Mrityu, and then the bed of arrows. |
| VII | Karna, son of Surya | Vijaya meets Gandiva, and the wheel of fate sinks. |
| VIII | Kumbhakarna | Six months of slumber, then the colossus wakes. |
| IX | Indrajit, Meghanada | Maya, stealth, and the Nikumbhila sacrifice. |
| X | Ravana, King of Lanka | Ten heads. The last reckoning belongs to the supreme astras. |

Difficulty is Easy, Normal, or Hard. Hard sharpens the opponent and pays more Tapasya.

### Warriors, bows, and the Ashram

Ten warriors can take the bow: Arjuna, Ekalavya, Bhagadatta, Kumbhakarna, Karna, Indrajit, Dronacharya, Bhishma, Ashvatthama, and Ravana. Each has a passive. Arjuna draws faster and, every third plain arrow, looses a twin. Ekalavya can hold the turn for a second shot. Karna’s Kavacha blunts torso hits. Bhishma, once a match, survives a killing blow at 1 HP. Ravana’s ten heads make a headshot worth far less.

Wins and time on the field earn **Tapasya**. Tapasya wakes warriors and astras in the Ashram. A blessing belongs to the warrior who earned it: an astra Arjuna has received is not yet Karna’s. The hotbar holds five astras beside the plain shaft. Anything else that warrior has been blessed with can still be invoked from the drawer, and a true counter that is off the hotbar offers a quick **Invoke** pill while the enemy shaft is in the air.

Six bows change the draw. The signature bow is the warrior’s own. Raudra, Pushpadhanush, Mahendra, Pinaka, and Sharnga unlock with wins, and each one shifts speed, damage, knockback, preview, or the Tapas cost of the astras it favours.

There are **23 weapons** in the duel: Sadharan Bana, and twenty-two astras from Agneyastra through Brahmashira, including Somastra, Shabdavedhi, Naga-Pasha, Vasavi Shakti, and Vaishnavastra.

## Vyuha War — Fortress Raid

![The ten durgs on the campaign map](docs/images/durg-map.png)

*The Ten Durgs. A road from Susharma’s camp to Lanka across the sea. Stars, gold, and grain stay with the raid between visits.*

After the duels, or beside them, the same ten foes hold forts. The map is a parchment road across six **Durgashastra** archetypes—**Sthala**, **Giri**, **Agni**, **Chakra**, **Jala**, and **Swarna** durgs—shifting from sunlit Kurukshetra plains (Ch. I–VII) to crimson-gold Lanka dusk (Ch. VIII–X). Clear a fort with at least one star and the next one opens.

Raids default to **real-time 3D PBR** (lazy-loaded Three.js with sun shadows, instanced low-poly troops, and an automatic **Follow / Overview** camera once the full army is deployed) and can flip to the procedural **2D** view at any moment.

![Scouting Susharma’s Durg](docs/images/fortress.png)

*Scouting Susharma’s Durg, a Sthala fort. The palace, archer towers, treasury, granary, and the commander are all on the field before a single troop lands.*

A raid begins in scout. Read the walls, the slopes, the moat, and the commander, then drop the army on open ground outside the buildings. The clock is three minutes.

![Infantry at the edge of the fort](docs/images/raid.png)

*The raid underway. Padati have reached the near buildings, loot is coming out of the stores, and the commander still holds the palace.*

Nine kinds of troops do different work:

- **Padati** — sword infantry. They strike the nearest building.
- **Dhanurdhara** — archers. They shoot over walls.
- **Ashvarohi** — riders. They race for treasuries and granaries, and hit those stores twice as hard.
- **Gaja** — war elephants. Slow, huge, and aimed at towers and cannons.
- **Vanara** — rock-breakers. They leap at walls and shatter them.
- **Garuda** — winged sky-hunters. They fly over walls, moats, and ground cannons to dive on archer towers and Astra Turrets.
- **Mahagaja** — four-tusked *Airavata* siege juggernauts. Ignore rubble and gate spikes, resist fire, and crush *Kantaka* gates.
- **Mantrika** — battle mystics. Their ranged hex bolts strip *Tapa-Stambha* wards, silence healing *Mandirs*, and slow defending towers.
- **Narayani Sena** — Krishna's elite phalanx. Mitigate arrow & splash damage by 35% and rally nearby *Padati* and *Ashvarohi*.

The selected warrior walks in as the **hero**, with one signature ability: Arjuna’s Gandiva volley, Karna’s Kavacha, Bhishma’s vow, Drona’s rally, and so on. Each fort’s commander fights back with a blade, a bow, or a giant’s mace, and uses a signature move once the fight is joined.

Forts are built from real pieces. The **Rajmahal** is the core. **Dhanush Burj** archer towers, **Sahasra-Dhanush** 10-arrow volley towers, **Shataghni** cannons, **Jwala-Yantra** rolling-fireball launchers, **Agni Kund** fire mortars (which detonate in a chain blast when destroyed), and **Vayu-Stambha** wind repulsor towers defend it. A **Tapa-Stambha** wards off offensive astras, and a **Mandir** heals the commander and nearby defences within range. Late forts link map-wide **Divya-Astra Turrets** to a capturable **Sankalpa Peetha** courtyard shrine—capture or destroy the Peetha to silence the turrets. **Kosha** and **Anna Bhandar** hold the gold and grain, and wooden camps and granaries catch and spread fire from Agneyastra. Later forts add banked slopes, spiked **Kantaka** gates, passable breach rubble, and moats that most troops cannot land in.

Seven raid astras answer those pieces: **Agneyastra** rains fire, **Indrastra** strikes one stronghold with thunder, **Vayavyastra** hastens troops inside its ring, **Varunastra** heals, quenches fire mortars, and shields troops from fire trails, **Parvatastra** crushes walls and fills moats into causeways, **Sammohanastra** puts towers and the commander to sleep, and **Kavacha Dome** shields troops inside from 65% of incoming damage while cleansing stuns and binds. Destroying structures fills **Raid Tapas**; a full bar grants another astra charge.

Stars are earned on the field: one for half the fort, one for the palace, one for razing everything. Loot banks when the raid ends. Gold and grain raise troop levels in the **Armoury**, up to level 5.

### Breach → 1v1 Commander Duel

Breaching any fortress with at least **1★ (50%+)** unlocks a direct **⚔ Confront Commander (1v1)** showdown against that durg’s warrior, carrying **Siege Momentum** into the archery duel:

- **1★ Breach:** Face the commander 1v1 on standard terms.
- **2★ Siege Momentum:** Enter the duel with **+15 starting Tapas**.
- **3★ Total Rout:** Enter the duel with **+25 starting Tapas** and **−15% enemy chariot HP**.

Winning the commander duel returns you straight to the **Next Durg** on the road.

## Controls

### Duel

- **Aim and loose:** drag back anywhere and release.
- **Choose an astra:** `B` for the plain shaft, `1`–`5` for the hotbar.
- **Intercept:** tap the incoming arrow or its path, or press `E`.
- **Dodge:** `A` / `D`, or the on-screen dodge buttons.
- **Split Indrastra:** `Space`, or tap while it is in flight.
- **Bow to Narayanastra:** `S`, `ArrowDown`, or the **Bow · Pranam** button.
- **Skip a mantra:** `Space`, `Enter`, or tap.
- **Pause / mute:** `Esc` / `M`.

### Fortress raid

- **Drop troops or cast:** tap the ground. Hold to keep landing the selected troop.
- **Select troops / astras:** `1`–`5` for troops, `Q W E R T Y` for raid astras.
- **Hero:** `H` selects the hero to deploy, and triggers their signature ability once on the field.
- **Camera & view:** mouse wheel or `+` / `−` to zoom, `0` to reset; HUD buttons toggle **3D / 2D** and **Follow / Overview**.
- **Pause the battle:** `P`.
- **Step back:** `Esc` ends a live raid (banking earned loot and stars), returns from scout to the map, and returns from the map to the gate.

## Development

```bash
npm install
npm run dev      # Start local dev server
npm test         # Run Vitest suite
npm run build    # Type-check and production Vite build
```

The duel runs on a fixed physics step. Raid battles step at 60 Hz. Tests cover clashes, ballistics, the campaign bosses, and the fortress rules.

### Godot 4 mobile port (`mobile/`)

A full Godot 4.3+ port for desktop and Android lives in [`mobile/`](mobile/), mirroring both the 10-chapter archery duels and Fortress Raid (all 9 troop types, 10 heroes, 6 Durgashastra archetypes, Phase 2 defenses & capturable Peetha turrets, 7 raid astras including Kavacha Dome, Raid Tapas, and the Breach → Duel bridge).

```bash
# Run headless Godot unit & raid tests
godot --headless --path mobile -s res://tests/run_tests.gd
godot --headless --path mobile -s res://tests/raid_tests.gd
```

See [`mobile/ANDROID.md`](mobile/ANDROID.md) for Android APK export and USB one-click deploy, [`approach.md`](approach.md) for the porting architecture and roadmap, and [`astras.md`](astras.md) for further catalogued astras and bows.
