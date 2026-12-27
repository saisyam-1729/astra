class_name RaidModel
extends RefCounted
## ASTRA — Vyuha War: Fortress Raid. Data model.
## Port of src/raid/model.ts with identical constants, stats and deterministic fortress layouts.

const GRID := 24
const FORTRESS_COUNT := 10

const TROOP_ORDER := ["padati", "dhanurdhara", "ashvarohi", "gaja", "vanara", "garuda", "mahagaja", "mantrika", "narayani", "setu_vanara"]
const SPELL_ORDER := ["agneya", "indra", "vayavya", "varuna", "parvata", "sammohana", "kavacha", "pratibimba"]

## Pratibimba Astra: the phantom's share of its source's hit points, its lifetime (s) and its distance from the source's centre (tiles).
const PRATIBIMBA_HP_FRAC := 0.35
const PRATIBIMBA_DURATION := 9.0
const PRATIBIMBA_SPAWN_OFFSET := 1.35

const AGNEYA_TOTAL := 520.0
const INDRA_DAMAGE := 700.0
const PARVATA_DAMAGE := 340.0
const VAYAVYA_BOOST := 1.6
const VARUNA_HEAL_PER_SEC := 95.0
const VARUNA_QUENCH_SECONDS := 8.0
const KAVACHA_DAMAGE_MUL := 0.35


static func defense_damage_mul(level: float) -> float:
	return 1.0 + maxf(0.0, level - 1.0) * 0.78

const STAMBHA_RADIUS := 5.5
const STAMBHA_RECOIL := 200.0
const MANDIR_HEAL_RADIUS := 5.5
const MANDIR_HEAL_RATE := 14.0
const AGNI_CHAIN_RADIUS := 2.8
const AGNI_CHAIN_DAMAGE := 240.0
const TRIGGER_CAPTURE_RADIUS := 2.6
const TRIGGER_CAPTURE_SECONDS := 3.0
const ASTRA_TURRET_INTERVAL := 18.0
const MANTRIKA_HEX_SECONDS := 4.5
const NARAYANI_AURA_RADIUS := 2.6
const NARAYANI_AURA_BOOST := 1.2
const VAYU_GUST_PUSH := 1.6
const JWALA_FIRE_SECONDS := 2.0
const JWALA_FIRE_DPS := 10.0


static func turret_astra_for(chapter: int) -> String:
	const ORDER := ["agni", "vajra", "parvata", "naga_pasha", "soma_freeze", "shakti"]
	var idx := maxi(0, chapter - 5) % ORDER.size()
	return ORDER[idx]

const FOE_NAMES := [
	"Susharma",
	"Jayadratha",
	"Bhagadatta",
	"Ashvatthama",
	"Dronacharya",
	"Bhishma",
	"Karna",
	"Kumbhakarna",
	"Indrajit",
	"Ravana",
]

const TROOPS := {
	"padati": {
		"id": "padati", "name": "Padati", "blurb": "Sword infantry. Strikes the nearest building.",
		"hp": 120.0, "damage": 14.0, "interval": 0.9, "speed": 1.55, "range": 0.55,
		"favourite": "any", "favouriteMul": 1.0, "radius": 0.32, "burst": 0.0,
		"color": "#e0873e", "trim": "#ffd98a",
	},
	"dhanurdhara": {
		"id": "dhanurdhara", "name": "Dhanurdhara", "blurb": "Archers. Shoot over walls from range.",
		"hp": 50.0, "damage": 11.0, "interval": 1.0, "speed": 1.75, "range": 3.4,
		"favourite": "any", "favouriteMul": 1.0, "radius": 0.28, "burst": 0.0,
		"color": "#4fb07a", "trim": "#d8ffcf",
	},
	"ashvarohi": {
		"id": "ashvarohi", "name": "Ashvarohi", "blurb": "Riders. Race for treasuries and granaries, 2x damage there.",
		"hp": 95.0, "damage": 16.0, "interval": 0.8, "speed": 2.9, "range": 0.6,
		"favourite": "resource", "favouriteMul": 2.0, "radius": 0.36, "burst": 0.0,
		"color": "#3f7fd6", "trim": "#cfe3ff",
	},
	"gaja": {
		"id": "gaja", "name": "Gaja", "blurb": "War elephants. Huge and slow; go only for towers and cannons.",
		"hp": 1100.0, "damage": 42.0, "interval": 1.6, "speed": 0.95, "range": 0.75,
		"favourite": "defense", "favouriteMul": 1.0, "radius": 0.62, "burst": 0.0,
		"color": "#8d8a99", "trim": "#ff9d2e",
	},
	"vanara": {
		"id": "vanara", "name": "Vanara", "blurb": "Rock-breakers. Leap at walls and shatter them.",
		"hp": 45.0, "damage": 70.0, "interval": 1.0, "speed": 2.6, "range": 0.5,
		"favourite": "wall", "favouriteMul": 14.0, "radius": 0.28, "burst": 1.4,
		"color": "#9a5b2e", "trim": "#ffcf7a",
	},
	"garuda": {
		"id": "garuda", "name": "Garuda", "blurb": "Winged sky-hunters. Glide over walls & moats to dive on archer towers and Astra Turrets.",
		"hp": 185.0, "damage": 28.0, "interval": 1.0, "speed": 2.35, "range": 0.9,
		"favourite": "defense", "favouriteMul": 1.35, "radius": 0.4, "burst": 0.0, "flying": true,
		"color": "#d99b26", "trim": "#fff0a8",
	},
	"mahagaja": {
		"id": "mahagaja", "name": "Mahagaja", "blurb": "Four-tusked siege elephant. Ignores rubble & gate spikes, resists fire, crushes Kantaka gates.",
		"hp": 2100.0, "damage": 78.0, "interval": 1.75, "speed": 0.9, "range": 0.85,
		"favourite": "defense", "favouriteMul": 1.0, "radius": 0.72, "burst": 0.0,
		"color": "#d4dce8", "trim": "#ffd452",
	},
	"mantrika": {
		"id": "mantrika", "name": "Mantrika", "blurb": "Battle mystics. Hex bolts strip Tapa-Stambha wards, silence Mandirs & slow defenses.",
		"hp": 95.0, "damage": 22.0, "interval": 1.4, "speed": 1.55, "range": 4.1,
		"favourite": "defense", "favouriteMul": 1.0, "radius": 0.3, "burst": 0.0,
		"color": "#7a3db8", "trim": "#e5a8ff",
	},
	"narayani": {
		"id": "narayani", "name": "Narayani Sena", "blurb": "Krishna's elite phalanx. -35% arrow/splash damage & rallies nearby Padati and Ashvarohi.",
		"hp": 460.0, "damage": 34.0, "interval": 0.85, "speed": 1.75, "range": 0.65,
		"favourite": "any", "favouriteMul": 1.0, "radius": 0.38, "burst": 0.0,
		"color": "#1f5aa6", "trim": "#ffd84d",
	},
	"setu_vanara": {
		"id": "setu_vanara", "name": "Setu-Vanara", "blurb": "Nala's bridge-builders. Span moats with timber causeways, then fight with mallets.",
		"hp": 110.0, "damage": 18.0, "interval": 0.9, "speed": 2.1, "range": 0.55,
		"favourite": "any", "favouriteMul": 1.0, "radius": 0.3, "burst": 0.0,
		"color": "#b5733a", "trim": "#ffe0a0",
	},
}

# --- Troop levels (the Armoury) ------------------------------------------------------------------

const MAX_TROOP_LEVEL := 5
## Each level past the first adds this share of base hit points and damage.
const LEVEL_STEP := 0.12
const UPGRADE_BASE := {
	"padati": 250, "dhanurdhara": 300, "ashvarohi": 350, "gaja": 500, "vanara": 300, "garuda": 450,
	"mahagaja": 650, "mantrika": 420, "narayani": 520, "setu_vanara": 380,
}
const TROOP_HOUSING := {
	"padati": 1, "dhanurdhara": 1, "vanara": 1, "ashvarohi": 2, "mantrika": 2, "setu_vanara": 2,
	"narayani": 3, "garuda": 3, "gaja": 5, "mahagaja": 7,
}


static func army_housing(army_dict: Dictionary) -> int:
	var total := 0
	for id in TROOP_ORDER:
		total += int(army_dict.get(id, 0)) * int(TROOP_HOUSING.get(id, 1))
	return total


## A troop is unlocked for a chapter when that durg's default army includes it.
static func troop_unlocked(chapter: int, id: String) -> bool:
	return int(fortress_plan(chapter)["army"].get(id, 0)) > 0


## Housing budget for a chapter, taken from its default army.
static func housing_budget(chapter: int) -> int:
	return army_housing(fortress_plan(chapter)["army"])


static func bonus_objective_for(chapter: int) -> Dictionary:
	if chapter >= 5 and chapter % 2 == 1:
		return {"id": "capture_peetha", "label": "Capture Sankalpa Peetha", "reward": 250}
	if chapter % 2 == 0:
		return {"id": "under_120", "label": "Win in under 2 minutes", "reward": 250}
	return {"id": "low_losses", "label": "Keep 50%+ troops alive", "reward": 250}


static func base_levels() -> Dictionary:
	return {"padati": 1, "dhanurdhara": 1, "ashvarohi": 1, "gaja": 1, "vanara": 1, "garuda": 1, "mahagaja": 1, "mantrika": 1, "narayani": 1, "setu_vanara": 1}


static func clamp_level(lvl: Variant) -> int:
	var v := 1
	if lvl is int or lvl is float:
		v = int(floor(float(lvl)))
	elif lvl is String and (lvl as String).is_valid_float():
		v = int(floor((lvl as String).to_float()))
	return clampi(v, 1, MAX_TROOP_LEVEL)


## Hit point and damage multiplier for a troop level.
static func level_mul(lvl: int) -> float:
	return 1.0 + LEVEL_STEP * float(clamp_level(lvl) - 1)


## Gold and grain to raise a troop from lvl to lvl + 1; empty at the top level.
static func upgrade_cost(id: String, lvl: int) -> Dictionary:
	var l := clamp_level(lvl)
	if l >= MAX_TROOP_LEVEL:
		return {}
	var g := int(UPGRADE_BASE[id]) * l
	return {"gold": g, "grain": int(floor(float(g) * 0.75 + 0.5))}


# --- Fortress commanders -------------------------------------------------------------------------

const STYLE_STATS := {
	"blade": {"hp": 1000.0, "damage": 32.0, "interval": 1.0, "range": 0.7, "speed": 1.7, "radius": 0.42},
	"bow": {"hp": 850.0, "damage": 20.0, "interval": 1.15, "range": 3.8, "speed": 1.5, "radius": 0.4},
	"giant": {"hp": 1800.0, "damage": 48.0, "interval": 1.7, "range": 0.95, "speed": 1.05, "radius": 0.6},
}

## One commander per fortress, in campaign order: name, style, ability, ability name, colour, trim.
const COMMANDER_ROWS := [
	["Susharma", "blade", "rage", "Oath of the Samsaptakas", "#8e2a3a", "#ffd34d", "The Samsaptakas have sworn: victory or death!"],
	["Jayadratha", "blade", "rage", "Boon of Shiva", "#5a3a8a", "#e8d8ff", "Hold the Sindhu walls until the sun sets!"],
	["Bhagadatta", "giant", "quake", "Supratika's Charge", "#6a5a3a", "#ffcf7a", "Tremble before Supratika of Pragjyotisha!"],
	["Ashvatthama", "bow", "volley", "Narayanastra", "#3a5a8a", "#cfe3ff", "Feel the wrath of Drona's undying son!"],
	["Dronacharya", "bow", "volley", "Acharya's Rain", "#d8d0c0", "#b5651d", "Break my Chakravyuha if you have learned well."],
	["Bhishma", "bow", "volley", "Arrow Bed", "#f2eee0", "#4fb0d0", "None pass the Grandfather's bow unscathed!"],
	["Karna", "bow", "volley", "Vijaya's Fury", "#c9822a", "#ffe45c", "Come! Let Vijaya and Gandiva settle fate!"],
	["Kumbhakarna", "giant", "quake", "Waking Roar", "#5a4a40", "#ff9d2e", "Who dares wake the colossus of Lanka?!"],
	["Indrajit", "bow", "volley", "Serpent Shower", "#2a3a5a", "#9ad0ff", "Strike shadows in the clouds of Nikumbhila!"],
	["Ravana", "giant", "rage", "Ten-Headed Fury", "#4a1a1a", "#ffd34d", "Golden Lanka shall swallow your army whole!"],
]

## Tiles from his post within which a commander notices troops, and how far he will chase.
const COMMANDER_GUARD := 5.5
const COMMANDER_LEASH := 7.5
const COMMANDER_ABILITY_CD := 11.0
const RAGE_HEAL := 0.3
const RAGE_SECONDS := 7.0
const RAGE_SPEED := 1.6
const VOLLEY_RADIUS := 2.0
const VOLLEY_DAMAGE := 38.0
const QUAKE_RADIUS := 2.4
const QUAKE_DAMAGE := 45.0


static func commander_for(chapter: int) -> Dictionary:
	var r: Array = COMMANDER_ROWS[clampi(chapter, 0, COMMANDER_ROWS.size() - 1)]
	var d: Dictionary = STYLE_STATS[r[1]].duplicate()
	d["name"] = r[0]
	d["style"] = r[1]
	d["ability"] = r[2]
	d["abilityName"] = r[3]
	d["color"] = r[4]
	d["trim"] = r[5]
	d["battleCry"] = r[6]
	return d


## Extra gold and grain the commander carries, dropped when he falls.
static func commander_bounty(chapter: int) -> int:
	return 150 + 60 * maxi(0, chapter)


const SPELLS := {
	"agneya": {
		"id": "agneya", "name": "Agneyastra", "blurb": "Rain of fire; bonus burn on wooden camps & granaries.",
		"radius": 2.4, "duration": 3.0, "color": "#ff7a2e",
	},
	"indra": {
		"id": "indra", "name": "Indrastra", "blurb": "A thunderbolt for one stronghold.",
		"radius": 1.4, "duration": 0.0, "color": "#ffe45c",
	},
	"vayavya": {
		"id": "vayavya", "name": "Vayavyastra", "blurb": "Wind of fury: troops inside move and strike faster.",
		"radius": 3.0, "duration": 8.0, "color": "#c77dff",
	},
	"varuna": {
		"id": "varuna", "name": "Varunastra", "blurb": "Healing rain; quenches Agni Kund fire mortars for 8s.",
		"radius": 3.0, "duration": 6.0, "color": "#4fd0ff",
	},
	"parvata": {
		"id": "parvata", "name": "Parvatastra", "blurb": "Crushes walls & fills moats/slopes into flat stone causeways.",
		"radius": 2.2, "duration": 0.0, "color": "#d8a868",
	},
	"sammohana": {
		"id": "sammohana", "name": "Sammohanastra", "blurb": "Slumber mist: puts defending towers & Commander to sleep.",
		"radius": 3.2, "duration": 6.5, "color": "#b69eff",
	},
	"kavacha": {
		"id": "kavacha", "name": "Kavacha Dome", "blurb": "Divine shield dome: -65% incoming tower, fire & Astra damage + cleanses stuns.",
		"radius": 3.4, "duration": 7.0, "color": "#ffd84d",
	},
	"pratibimba": {
		"id": "pratibimba", "name": "Pratibimba Astra", "blurb": "Mirror phantom: clones an enemy defense for 9s to turn its fire on the fort.",
		"radius": 2.2, "duration": 9.0, "color": "#7ef0ff",
	},
}

# --- Playable Raid Heroes (Track 1) --------------------------------------------------------------

# Passive Command Traits (mirrored 1:1 with src/raid/model.ts). Radii are in tiles, durations in seconds.

## Tiles around a Focus-Fire target within which troops obey the order (Drona's reaches the whole map).
const FOCUS_FIRE_RADIUS := 7.0
## Arjuna, Gandiva Sight: Dhanurdhara and Mantrika attack range.
const TRAIT_ARJUNA_RANGE_MUL := 1.2
## Karna, Kavacha Aura: tower damage taken by melee allies near him.
const TRAIT_KARNA_AURA_RADIUS := 4.0
const TRAIT_KARNA_TOWER_DMG_MUL := 0.85
## Troops with a shorter attack range than this count as melee for Kavacha Aura.
const TRAIT_KARNA_MELEE_RANGE := 2.0
## Bhishma, Grandfather's Vow: army attack speed after Iccha Mrityu or his fall.
const TRAIT_BHISHMA_VOW_DUR := 6.0
const TRAIT_BHISHMA_ASPD_MUL := 1.35
## Ashvatthama, Chintamani Pulse: healing per second for allies near him.
const TRAIT_ASHWATTHAMA_PULSE_RADIUS := 4.0
const TRAIT_ASHWATTHAMA_HEAL_PS := 6.0
## Bhagadatta, Supratika Might: Gaja and Mahagaja damage to walls and gates.
const TRAIT_BHAGADATTA_WALL_MUL := 1.25
## Kumbhakarna, Colossus Anchor: share of gust and blast knockback troops still take.
const TRAIT_KUMBHAKARNA_KB_MUL := 0.5
## Indrajit, Mayavi Veil: allies near him are hidden from towers just after he deploys.
const TRAIT_INDRAJIT_VEIL_DUR := 4.0
const TRAIT_INDRAJIT_VEIL_RADIUS := 4.0
## Ravana, Lanka Plunder: extra Raid Tapas per destroyed defense.
const TRAIT_RAVANA_DEFENSE_TAPAS := 10

const HERO_ORDER := ["arjuna", "ekalavya", "karna", "bhishma", "drona", "ashwatthama", "bhagadatta", "kumbhakarna", "indrajit", "ravana"]

const RAID_HEROES := {
	"arjuna": {
		"id": "arjuna", "name": "Arjuna", "title": "Wielder of Gandiva", "style": "bow",
		"ability": "volley", "abilityName": "Gandiva Volley", "abilityBlurb": "6s rapid-fire + 3 piercing shafts at nearest defense.",
		"trait_name": "Gandiva Sight", "trait_blurb": "Allied Dhanurdhara & Mantrika gain +20% attack range.",
		"hp": 960.0, "damage": 46.0, "interval": 0.9, "speed": 1.85, "range": 4.3, "favourite": "defense", "radius": 0.44,
		"color": "#2b6eb8", "trim": "#ffe078",
	},
	"ekalavya": {
		"id": "ekalavya", "name": "Ekalavya", "title": "Nishada Marksman", "style": "bow",
		"ability": "volley", "abilityName": "Silent Barrage", "abilityBlurb": "Ignores slope drag + 3 precision shafts.",
		"trait_name": "Forest Stride", "trait_blurb": "Allied troops climb slopes at full speed.",
		"hp": 860.0, "damage": 50.0, "interval": 0.85, "speed": 2.15, "range": 4.1, "favourite": "defense", "radius": 0.42,
		"color": "#2d8a5a", "trim": "#d6ffd0",
	},
	"karna": {
		"id": "karna", "name": "Karna", "title": "Son of Surya", "style": "bow",
		"ability": "kavacha", "abilityName": "Kavacha & Vasavi", "abilityBlurb": "+420 golden Kavacha armor + piercing Vasavi lance.",
		"trait_name": "Kavacha Aura", "trait_blurb": "Melee allies within 4 tiles of Karna take -15% tower damage.",
		"hp": 1120.0, "damage": 48.0, "interval": 0.95, "speed": 1.75, "range": 3.9, "favourite": "defense", "radius": 0.45,
		"color": "#c97a22", "trim": "#ffe866",
	},
	"bhishma": {
		"id": "bhishma", "name": "Bhishma", "title": "Grandfather of Kurus", "style": "bow",
		"ability": "vow", "abilityName": "Vow of the Grandfather", "abilityBlurb": "Survives lethal blow once + heals & rallies nearby troops.",
		"trait_name": "Grandfather's Vow", "trait_blurb": "Iccha Mrityu or his fall grants all troops +35% attack speed for 6s.",
		"hp": 1380.0, "damage": 42.0, "interval": 1.0, "speed": 1.55, "range": 3.8, "favourite": "defense", "radius": 0.46,
		"color": "#e8e2d2", "trim": "#62c8e8",
	},
	"drona": {
		"id": "drona", "name": "Dronacharya", "title": "Acharya of the Bow", "style": "bow",
		"ability": "rally", "abilityName": "Vyuha Command", "abilityBlurb": "Heals & hastes allied troops within 6 tiles.",
		"trait_name": "Acharya's Command", "trait_blurb": "Focus-Fire orders reach every troop on the map.",
		"hp": 1020.0, "damage": 44.0, "interval": 0.95, "speed": 1.7, "range": 4.0, "favourite": "any", "radius": 0.44,
		"color": "#d8c8a8", "trim": "#c87222",
	},
	"ashwatthama": {
		"id": "ashwatthama", "name": "Ashvatthama", "title": "The Undying", "style": "blade",
		"ability": "wrath", "abilityName": "Chintamani Wrath", "abilityBlurb": "Passive regen + fiery Agneyastra burst & rage.",
		"trait_name": "Chintamani Pulse", "trait_blurb": "Allied troops within 4 tiles of Ashvatthama regenerate +6 HP/s.",
		"hp": 1220.0, "damage": 54.0, "interval": 0.9, "speed": 1.85, "range": 1.1, "favourite": "defense", "radius": 0.45,
		"color": "#b84434", "trim": "#ffb26b",
	},
	"bhagadatta": {
		"id": "bhagadatta", "name": "Bhagadatta", "title": "Rider of Supratika", "style": "giant",
		"ability": "quake", "abilityName": "Supratika Slam", "abilityBlurb": "Earth-shattering quake that crushes walls & towers.",
		"trait_name": "Supratika Might", "trait_blurb": "Allied Gaja & Mahagaja deal +25% damage to walls & gates.",
		"hp": 1750.0, "damage": 62.0, "interval": 1.4, "speed": 1.25, "range": 1.15, "favourite": "defense", "radius": 0.62,
		"color": "#6b7ea8", "trim": "#ffd278",
	},
	"kumbhakarna": {
		"id": "kumbhakarna", "name": "Kumbhakarna", "title": "Colossus of Lanka", "style": "giant",
		"ability": "quake", "abilityName": "Waking Quake", "abilityBlurb": "Colossal tank + devastating ground slam.",
		"trait_name": "Colossus Anchor", "trait_blurb": "Allied troops take -50% knockback from gusts & cannon blasts.",
		"hp": 2150.0, "damage": 72.0, "interval": 1.55, "speed": 1.1, "range": 1.2, "favourite": "defense", "radius": 0.66,
		"color": "#7a4440", "trim": "#ff9d42",
	},
	"indrajit": {
		"id": "indrajit", "name": "Indrajit", "title": "Meghanada", "style": "bow",
		"ability": "cloak", "abilityName": "Mayavi Cloak", "abilityBlurb": "4.5s untargetable stealth + 3 serpent shafts.",
		"trait_name": "Mayavi Veil", "trait_blurb": "For 4s after he deploys, allies within 4 tiles are hidden from towers.",
		"hp": 940.0, "damage": 48.0, "interval": 0.9, "speed": 1.95, "range": 4.2, "favourite": "defense", "radius": 0.44,
		"color": "#44548a", "trim": "#a8d8ff",
	},
	"ravana": {
		"id": "ravana", "name": "Ravana", "title": "King of Lanka", "style": "giant",
		"ability": "wrath", "abilityName": "Dashamukha Fury", "abilityBlurb": "Massive heal, 6s rage & cosmic flame blast.",
		"trait_name": "Lanka Plunder", "trait_blurb": "Every destroyed defense grants +10 extra Raid Tapas.",
		"hp": 1850.0, "damage": 68.0, "interval": 1.2, "speed": 1.45, "range": 1.3, "favourite": "any", "radius": 0.58,
		"color": "#6e1f24", "trim": "#ffd65c",
	},
}


static func hero_for(id: String) -> Dictionary:
	return RAID_HEROES.get(id, RAID_HEROES["arjuna"])


# --- Durgashastra Fortress Archetypes (Track 2) --------------------------------------------------

const ARCHETYPES := {
	"sthala": {"id": "sthala", "name": "Sthala Durg", "rule": "Open Kurukshetra vanguard bastion", "color": "#e8c488"},
	"giri": {"id": "giri", "name": "Giri Durg", "rule": "Hill citadel · +15% defence range from high ground", "color": "#d4b48a"},
	"agni": {"id": "agni", "name": "Agni Durg", "rule": "Fire bastion · heavy Agni Kund mortars (all Agni Kunds detonate when destroyed)", "color": "#ff9a52"},
	"chakra": {"id": "chakra", "name": "Chakra Durg", "rule": "Walled labyrinth · Tapa-Stambha wards & healing Mandirs", "color": "#d8a8ff"},
	"jala": {"id": "jala", "name": "Jala Durg", "rule": "Water fortress · Parikha moat & anti-Astra obelisk", "color": "#78d4ff"},
	"swarna": {"id": "swarna", "name": "Swarna Durg", "rule": "Golden Citadel of Lanka · twin Tapa-Stambha wards", "color": "#ffe066"},
}


## How hard each durg's defenders are (hit points, defence and commander damage); mirrors the web's
## DURG_STRENGTH, tuned so the road climbs steadily for an army with its hero and astras at the troop
## level its loot affords by then (EXPECTED_LEVEL).
const DURG_STRENGTH := [1.0, 1.25, 1.28, 1.95, 2.28, 2.65, 3.15, 3.15, 4.45, 4.4]
const EXPECTED_LEVEL := [1, 1, 2, 2, 3, 3, 4, 4, 5, 5]


static func archetype_for(chapter: int) -> String:
	if chapter <= 0:
		return "sthala"
	if chapter <= 2:
		return "giri"
	if chapter == 3:
		return "agni"
	if chapter <= 5:
		return "chakra"
	if chapter <= 8:
		return "jala"
	return "swarna"

const BUILDINGS := {
	"rajmahal": {
		"kind": "rajmahal", "name": "Rajmahal", "role": "core", "size": 4, "hp": 2600.0,
		"gold": 500.0, "grain": 500.0,
	},
	"dhanush_burj": {
		"kind": "dhanush_burj", "name": "Dhanush Burj", "role": "defense", "size": 3, "hp": 900.0,
		"range": 7.0, "minRange": 0.0, "damage": 15.0, "interval": 0.85, "splash": 0.0, "airTarget": true,
	},
	"sahasra_burj": {
		"kind": "sahasra_burj", "name": "Sahasra-Dhanush", "role": "defense", "size": 3, "hp": 1000.0,
		"range": 7.2, "minRange": 0.0, "damage": 4.5, "interval": 2.6, "splash": 0.0, "airTarget": true, "volleyCount": 10,
	},
	"shataghni": {
		"kind": "shataghni", "name": "Shataghni", "role": "defense", "size": 3, "hp": 1050.0,
		"range": 6.5, "minRange": 0.0, "damage": 44.0, "interval": 1.8, "splash": 0.9,
	},
	"jwala_yantra": {
		"kind": "jwala_yantra", "name": "Jwala-Yantra", "role": "defense", "size": 3, "hp": 960.0,
		"range": 7.5, "minRange": 0.0, "damage": 26.0, "interval": 3.4, "splash": 1.35,
	},
	"agni_kund": {
		"kind": "agni_kund", "name": "Agni Kund", "role": "defense", "size": 3, "hp": 900.0,
		"range": 9.5, "minRange": 3.5, "damage": 36.0, "interval": 4.6, "splash": 1.6,
	},
	"tapa_stambha": {
		"kind": "tapa_stambha", "name": "Tapa-Stambha", "role": "defense", "size": 2, "hp": 780.0, "range": STAMBHA_RADIUS,
	},
	"vayu_stambha": {
		"kind": "vayu_stambha", "name": "Vayu-Stambha", "role": "defense", "size": 2, "hp": 760.0,
		"range": 5.2, "minRange": 0.0, "damage": 8.0, "interval": 3.6, "airTarget": true,
	},
	"astra_turret": {
		"kind": "astra_turret", "name": "Divya-Astra Turret", "role": "defense", "size": 2, "hp": 820.0,
		"range": 24.0, "minRange": 0.0, "damage": 22.0, "interval": ASTRA_TURRET_INTERVAL, "splash": 2.0, "airTarget": true,
	},
	"trigger_peetha": {
		"kind": "trigger_peetha", "name": "Sankalpa Peetha", "role": "other", "size": 2, "hp": 520.0,
	},
	"kosha": {
		"kind": "kosha", "name": "Kosha", "role": "resource", "size": 3, "hp": 800.0,
		"gold": 700.0, "grain": 0.0,
	},
	"anna": {
		"kind": "anna", "name": "Anna Bhandar", "role": "resource", "size": 3, "hp": 800.0,
		"gold": 0.0, "grain": 700.0,
	},
	"shivir": {
		"kind": "shivir", "name": "Sena Shivir", "role": "other", "size": 3, "hp": 600.0,
	},
	"mandir": {
		"kind": "mandir", "name": "Mandir", "role": "other", "size": 2, "hp": 450.0,
	},
	"wall": {
		"kind": "wall", "name": "Wall", "role": "wall", "size": 1, "hp": 300.0,
	},
	## Kantaka Dwar: iron-spiked gate that wounds the elephants ramming it.
	"kantaka": {
		"kind": "kantaka", "name": "Kantaka Dwar", "role": "wall", "size": 1, "hp": 900.0,
	},
}

# --- Terrain: banked slopes and moats ---
## Open ground.
const TERRAIN_FLAT := 0
## Dhalan: a banked earthen slope thrown up around the defended core.
const TERRAIN_SLOPE := 1
## Parikha: the moat. No landing in it.
const TERRAIN_MOAT := 2
## Setu: a timber causeway laid over the moat. Dry footing for everyone, but it burns.
const TERRAIN_BRIDGE := 3

# Setu-Bandha bridge-building (mirrored 1:1 with src/raid/model.ts). Distances are in tiles, durations in seconds.

## How long a Setu-Vanara works at the moat's edge to lay one causeway.
const SETU_CHANNEL_DUR := 1.2
## Side of the square patch one causeway covers (only its moat tiles turn to timber).
const SETU_BRIDGE_SIZE := 2
## Distance to a moat tile's centre from which a Setu-Vanara can start building.
const SETU_MOAT_REACH := 1.65
## How much further than that jostling may push a builder before it has to start over.
const SETU_CHANNEL_SLACK := 0.6
## Wait before a builder that found no way to the moat looks again (it fights meanwhile).
const SETU_RETRY_DUR := 1.5
## An ignited causeway falls back into the moat after this long, unless Varunastra quenches it.
const BRIDGE_BURN_DUR := 3.0

# --- Named Synergy Pairs ------------------------------------------------------------------------
# Mirrored 1:1 with src/raid/model.ts. Distances are in tiles, durations in seconds.

const SYNERGY_ORDER := ["mantra_agni", "setu_varuna", "breach_charge", "shunya_peetha"]

const SYNERGIES := {
	"mantra_agni": {"name": "MANTRA-AGNI", "subtitle": "+25% Burn in Hexed Ward", "color": "#ff8c42"},
	"setu_varuna": {"name": "SETU-VARUNA", "subtitle": "Bridge Fireproofed + Healed", "color": "#5cd6ff"},
	"breach_charge": {"name": "BREACH-CHARGE", "subtitle": "Riders +30% Sprint (4s)", "color": "#ffd166"},
	"shunya_peetha": {"name": "SHUNYA-PEETHA", "subtitle": "+30 Instant Raid Tapas", "color": "#c084fc"},
}

## Mantra-Agni: Agneyastra burn on buildings inside the ward of a hexed Tapa-Stambha.
const SYNERGY_MANTRA_AGNI_MUL := 1.25
## Setu-Varuna: hit points given to each troop near a causeway saved from fire.
const SYNERGY_SETU_VARUNA_HEAL := 45.0
const SYNERGY_SETU_VARUNA_HEAL_RADIUS := 1.5
## Breach-Charge: how long a Vanara's breach stays fresh, and the sprint it gives riders crossing it.
const SYNERGY_BREACH_WINDOW := 5.0
const SYNERGY_BREACH_SPRINT_MUL := 1.3
const SYNERGY_BREACH_SPRINT_DUR := 4.0
## Shunya-Peetha: Raid Tapas for capturing (not razing) the Sankalpa Peetha.
const SYNERGY_SHUNYA_PEETHA_TAPAS := 30.0
## Least time between two callouts of the same synergy; its payoff is never held back.
const SYNERGY_CALLOUT_COOLDOWN := 2.5

## Share of an elephant's blow the spiked gate gives back to it.
const KANTAKA_RECOIL := 0.35


## Share of a troop's speed it keeps on each kind of ground.
static func terrain_speed(id: String, kind: int) -> float:
	if id == "garuda" or kind == TERRAIN_BRIDGE:
		return 1.0
	if kind == TERRAIN_SLOPE:
		if id == "vanara":
			return 1.0
		return 0.7 if id == "mahagaja" else 0.5
	if kind == TERRAIN_MOAT:
		if id == "gaja" or id == "mahagaja":
			return 1.0
		return 0.3 if id == "ashvarohi" else 0.4
	return 1.0


class Mulberry32:
	extends RefCounted
	var _a: int

	func _init(seed_val: int) -> void:
		_a = seed_val & 0xFFFFFFFF

	static func _imul32(x: int, y: int) -> int:
		var a := x & 0xFFFFFFFF
		var b := y & 0xFFFFFFFF
		var al := a & 0xFFFF
		var ah := (a >> 16) & 0xFFFF
		var bl := b & 0xFFFF
		var bh := (b >> 16) & 0xFFFF
		return ((al * bl) + (((ah * bl + al * bh) & 0xFFFF) << 16)) & 0xFFFFFFFF

	func next() -> float:
		_a = (_a + 0x6D2B79F5) & 0xFFFFFFFF
		var t := _a
		t = _imul32(t ^ (t >> 15), t | 1)
		t = (t ^ ((t + _imul32(t ^ (t >> 7), t | 61)) & 0xFFFFFFFF)) & 0xFFFFFFFF
		return float((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296.0


static func _js_round(v: float) -> int:
	return int(floor(v + 0.5))


## Gold and grain a whole durg holds (before the commander's bounty). It rises down the road;
## the stores are scaled to it, since later forts crowd out Koshas and Anna Bhandars.
static func loot_target(chapter: int) -> Dictionary:
	var c := clampi(chapter, 0, FORTRESS_COUNT - 1)
	return {"gold": 1500.0 + 300.0 * c, "grain": 1300.0 + 260.0 * c}


static func fortress_plan(chapter: int, seed_override: int = -1) -> Dictionary:
	var c := clampi(chapter, 0, FORTRESS_COUNT - 1)
	var rng := Mulberry32.new(seed_override if seed_override >= 0 else 7919 * (c + 1))
	var occupied: Dictionary = {}
	var buildings: Array = []

	var is_free := func(x: int, y: int, s: int, pad: int) -> bool:
		for i in range(x - pad, x + s + pad):
			for j in range(y - pad, y + s + pad):
				if i < 3 or j < 3 or i > GRID - 4 or j > GRID - 4:
					return false
				if occupied.has(j * GRID + i):
					return false
		return true

	var put := func(kind: String, x: int, y: int) -> void:
		var s: int = int(BUILDINGS[kind]["size"])
		for i in range(x, x + s):
			for j in range(y, y + s):
				occupied[j * GRID + i] = true
		buildings.append({"kind": kind, "x": x, "y": y})

	var mid := GRID / 2  # 12
	var core: int = int(BUILDINGS["rajmahal"]["size"])  # 4
	put.call("rajmahal", mid - core / 2, mid - core / 2)

	var inner_wall := c >= 2
	if inner_wall:
		var a := mid - core / 2 - 1
		var b := mid + core / 2
		for i in range(a, b + 1):
			for j in range(a, b + 1):
				if i == a or i == b or j == a or j == b:
					put.call("wall", i, j)

	var ring := func(kind: String, radius: float, angle0: float, allow_tight: bool = false) -> void:
		var s: int = int(BUILDINGS[kind]["size"])
		var pads: Array[int] = [1]
		if allow_tight:
			pads.append(0)
		for pad in pads:
			for attempt in range(48):
				var ang := angle0 + float(attempt) * 0.39
				var r := radius + float(attempt % 3) * 0.8
				var x := _js_round(float(mid) + cos(ang) * r - float(s) / 2.0)
				var y := _js_round(float(mid) + sin(ang) * r - float(s) / 2.0)
				if is_free.call(x, y, s, pad):
					put.call(kind, x, y)
					return

	var towers := mini(6, 2 + int(floor(float(c + 1) / 2.0)))
	var cannons := mini(4, 1 + int(floor(float(c) / 3.0)))
	var mortars := 1 + int(floor(float(c - 3) / 4.0)) if c >= 3 else 0
	var defenses: Array[String] = []
	for i in range(maxi(towers, cannons)):
		if i < towers:
			defenses.append("sahasra_burj" if (c >= 4 and i == 0) else ("vayu_stambha" if (c >= 6 and i == 1) else "dhanush_burj"))
		if i < cannons:
			defenses.append("jwala_yantra" if (c >= 4 and i == 0) else "shataghni")
	for i in range(mortars):
		defenses.append("agni_kund")
	var spin := rng.next() * TAU
	for i in range(defenses.size()):
		ring.call(defenses[i], 5.6 if inner_wall else 4.8, spin + (float(i) / float(defenses.size())) * TAU)
	if c >= 4:
		ring.call("tapa_stambha", 6.8, spin + 0.7)
	if c >= 9:
		ring.call("tapa_stambha", 7.8, spin + 0.7 + PI, true)
	if c >= 5:
		ring.call("astra_turret", 7.8, spin + 2.2)

	var extra := 1 if c >= 5 else 0
	var outer: Array[String] = []
	if c >= 5:
		outer.append("trigger_peetha")
	for i in range(2 + extra):
		outer.append("kosha")
		outer.append("anna")
	outer.append("shivir")
	outer.append("mandir")
	if c >= 4:
		outer.append("mandir")
	var spin2 := rng.next() * TAU
	for i in range(outer.size()):
		ring.call(outer[i], 8.2, spin2 + (float(i) / float(outer.size())) * TAU)

	var gate := {}
	var box := {}
	if c >= 4:
		var x0 := GRID
		var y0 := GRID
		var x1 := 0
		var y1 := 0
		for b in buildings:
			var d: Dictionary = BUILDINGS[b["kind"]]
			var role: String = d["role"]
			if role != "defense" and role != "core":
				continue
			x0 = mini(x0, int(b["x"]))
			y0 = mini(y0, int(b["y"]))
			x1 = maxi(x1, int(b["x"]) + int(d["size"]) - 1)
			y1 = maxi(y1, int(b["y"]) + int(d["size"]) - 1)
		x0 = maxi(2, x0 - 1)
		y0 = maxi(2, y0 - 1)
		x1 = mini(GRID - 3, x1 + 1)
		y1 = mini(GRID - 3, y1 + 1)
		var gate_shift := rng.next()
		var gate_sides := 0 if rng.next() < 0.5 else 1
		var gate_first := rng.next() < 0.5
		for i in range(x0, x1 + 1):
			for j in range(y0, y1 + 1):
				if not (i == x0 or i == x1 or j == y0 or j == y1) or occupied.has(j * GRID + i):
					continue
				var gate_x := _js_round(float(x0 + x1) / 2.0 + (gate_shift - 0.5) * 4.0)
				var gate_y := _js_round(float(y0 + y1) / 2.0 - (gate_shift - 0.5) * 4.0)
				var on_gate := false
				if gate_sides == 0:
					on_gate = (j == y0 or j == y1) and abs(i - gate_x) <= 1 and not (i == x0 or i == x1)
				else:
					on_gate = (i == x0 or i == x1) and abs(j - gate_y) <= 1 and not (j == y0 or j == y1)
				var side_match := (j == (y0 if gate_first else y1)) if gate_sides == 0 else (i == (x0 if gate_first else x1))
				if on_gate:
					# One gate stands open; the other is barred with a spiked Kantaka Dwar.
					if side_match:
						continue
					put.call("kantaka", i, j)
					continue
				put.call("wall", i, j)
		var gx := _js_round(float(x0 + x1) / 2.0 + (gate_shift - 0.5) * 4.0)
		var gy := _js_round(float(y0 + y1) / 2.0 - (gate_shift - 0.5) * 4.0)
		if gate_sides == 0:
			gate = {"x": gx, "y": y0 if gate_first else y1, "dx": 0, "dy": -1 if gate_first else 1}
		else:
			gate = {"x": x0 if gate_first else x1, "y": gy, "dx": -1 if gate_first else 1, "dy": 0}
		box = {"x0": x0, "y0": y0, "x1": x1, "y1": y1}

	# Banked slopes (from chapter 1) and a moat (from chapter 6) ring the defended core. A flat ramp
	# road and a causeway lead straight to the open gate.
	var terrain: Array = []
	terrain.resize(GRID * GRID)
	terrain.fill(TERRAIN_FLAT)
	if c >= 1:
		if box.is_empty():
			var bx0 := GRID
			var by0 := GRID
			var bx1 := 0
			var by1 := 0
			for b in buildings:
				var d: Dictionary = BUILDINGS[b["kind"]]
				var role: String = d["role"]
				if role != "defense" and role != "core":
					continue
				bx0 = mini(bx0, int(b["x"]))
				by0 = mini(by0, int(b["y"]))
				bx1 = maxi(bx1, int(b["x"]) + int(d["size"]) - 1)
				by1 = maxi(by1, int(b["y"]) + int(d["size"]) - 1)
			box = {"x0": bx0 - 1, "y0": by0 - 1, "x1": bx1 + 1, "y1": by1 + 1}
		# Walled forts get a one-tile bank against the wall; open forts a wider earthwork.
		var walled := not gate.is_empty()
		var slope_w := 2 if (not walled and c >= 3) else 1
		for j in range(GRID):
			for i in range(GRID):
				if occupied.has(j * GRID + i):
					continue
				if walled:
					var on_road := false
					if int(gate["dx"]) == 0:
						on_road = abs(i - int(gate["x"])) <= 1 and (j - int(gate["y"])) * int(gate["dy"]) > 0
					else:
						on_road = abs(j - int(gate["y"])) <= 1 and (i - int(gate["x"])) * int(gate["dx"]) > 0
					if on_road:
						continue
				var r: int = maxi(maxi(int(box["x0"]) - i, i - int(box["x1"])), maxi(maxi(int(box["y0"]) - j, j - int(box["y1"])), 0))
				if r >= 1 and r <= slope_w:
					terrain[j * GRID + i] = TERRAIN_SLOPE
				elif walled and c >= 6 and r == slope_w + 1 and i > 0 and j > 0 and i < GRID - 1 and j < GRID - 1:
					terrain[j * GRID + i] = TERRAIN_MOAT

	var army := {
		"padati": 15 + _js_round(float(c) * 1.5),
		"dhanurdhara": 13 + _js_round(float(c) * 1.5),
		"ashvarohi": 5 + int(floor(float(c) * 0.75)),
		"gaja": 2 + int(floor(float(c) / 3.0)),
		"vanara": (4 + int(floor(float(c) / 3.0)) * 2) if c >= 2 else 2,
		"garuda": (1 + int(floor(float(c - 4) / 3.0))) if c >= 4 else 0,
		"mahagaja": (2 if c >= 9 else 1) if c >= 5 else 0,
		"mantrika": (1 + int(floor(float(c - 4) / 3.0))) if c >= 4 else 0,
		"narayani": (1 + int(floor(float(c - 6) / 2.0))) if c >= 6 else 0,
		"setu_vanara": (2 + int(floor(float(c - 6) / 2.0))) if c >= 6 else 0,
	}
	var spells := {
		"agneya": 1 + int(floor(float(c) / 4.0)),
		"indra": 1 + int(floor(float(c) / 5.0)),
		"vayavya": 1 if c >= 1 else 0,
		"varuna": (1 + int(floor(float(c - 3) / 3.0))) if c >= 3 else 0,
		"parvata": 1 if c >= 2 else 0,
		"sammohana": (1 + int(floor(float(c - 5) / 4.0))) if c >= 5 else 0,
		"kavacha": (1 + int(floor(float(c - 4) / 3.0))) if c >= 4 else 0,
		"pratibimba": (1 + int(floor(float(c - 5) / 4.0))) if c >= 5 else 0,
	}
	var foe: String = FOE_NAMES[c] if c < FOE_NAMES.size() else "Foe"
	var raw_gold := 0.0
	var raw_grain := 0.0
	for b in buildings:
		var bdef: Dictionary = BUILDINGS[b["kind"]]
		raw_gold += float(bdef.get("gold", 0.0))
		raw_grain += float(bdef.get("grain", 0.0))
	var want := loot_target(c)
	return {
		"chapter": c,
		"name": "%s's Durg" % foe,
		"foe": foe,
		"archetype": archetype_for(c),
		"level": float(DURG_STRENGTH[c]) if c < DURG_STRENGTH.size() else 1.0 + float(c) * 0.14,
		"buildings": buildings,
		"terrain": terrain,
		"goldMul": float(want["gold"]) / raw_gold if raw_gold > 0.0 else 1.0,
		"grainMul": float(want["grain"]) / raw_grain if raw_grain > 0.0 else 1.0,
		"army": army,
		"spells": spells,
	}
