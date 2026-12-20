class_name RaidModel
extends RefCounted
## ASTRA — Vyuha War: Fortress Raid. Data model.
## Port of src/raid/model.ts with identical constants, stats and deterministic fortress layouts.

const GRID := 24
const FORTRESS_COUNT := 10

const TROOP_ORDER := ["padati", "dhanurdhara", "ashvarohi", "gaja", "vanara"]
const SPELL_ORDER := ["agneya", "indra", "vayavya", "varuna"]

const AGNEYA_TOTAL := 520.0
const INDRA_DAMAGE := 700.0
const VAYAVYA_BOOST := 1.6
const VARUNA_HEAL_PER_SEC := 70.0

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
}

# --- Troop levels (the Armoury) ------------------------------------------------------------------

const MAX_TROOP_LEVEL := 5
## Each level past the first adds this share of base hit points and damage.
const LEVEL_STEP := 0.12
const UPGRADE_BASE := {"padati": 250, "dhanurdhara": 300, "ashvarohi": 350, "gaja": 500, "vanara": 300}


static func base_levels() -> Dictionary:
	return {"padati": 1, "dhanurdhara": 1, "ashvarohi": 1, "gaja": 1, "vanara": 1}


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
	["Susharma", "blade", "rage", "Oath of the Samsaptakas", "#8e2a3a", "#ffd34d"],
	["Jayadratha", "blade", "rage", "Boon of Shiva", "#5a3a8a", "#e8d8ff"],
	["Bhagadatta", "giant", "quake", "Supratika's Charge", "#6a5a3a", "#ffcf7a"],
	["Ashvatthama", "bow", "volley", "Narayanastra", "#3a5a8a", "#cfe3ff"],
	["Dronacharya", "bow", "volley", "Acharya's Rain", "#d8d0c0", "#b5651d"],
	["Bhishma", "bow", "volley", "Arrow Bed", "#f2eee0", "#4fb0d0"],
	["Karna", "bow", "volley", "Vijaya's Fury", "#c9822a", "#ffe45c"],
	["Kumbhakarna", "giant", "quake", "Waking Roar", "#5a4a40", "#ff9d2e"],
	["Indrajit", "bow", "volley", "Serpent Shower", "#2a3a5a", "#9ad0ff"],
	["Ravana", "giant", "rage", "Ten-Headed Fury", "#4a1a1a", "#ffd34d"],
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
	return d


## Extra gold and grain the commander carries, dropped when he falls.
static func commander_bounty(chapter: int) -> int:
	return 150 + 60 * maxi(0, chapter)


const SPELLS := {
	"agneya": {
		"id": "agneya", "name": "Agneyastra", "blurb": "Rain of fire on buildings.",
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
		"id": "varuna", "name": "Varunastra", "blurb": "Healing rain for troops inside.",
		"radius": 3.0, "duration": 6.0, "color": "#4fd0ff",
	},
}

const BUILDINGS := {
	"rajmahal": {
		"kind": "rajmahal", "name": "Rajmahal", "role": "core", "size": 4, "hp": 2600.0,
		"gold": 500.0, "grain": 500.0,
	},
	"dhanush_burj": {
		"kind": "dhanush_burj", "name": "Dhanush Burj", "role": "defense", "size": 3, "hp": 900.0,
		"range": 7.0, "minRange": 0.0, "damage": 15.0, "interval": 0.85, "splash": 0.0,
	},
	"shataghni": {
		"kind": "shataghni", "name": "Shataghni", "role": "defense", "size": 3, "hp": 1050.0,
		"range": 6.5, "minRange": 0.0, "damage": 44.0, "interval": 1.8, "splash": 0.9,
	},
	"agni_kund": {
		"kind": "agni_kund", "name": "Agni Kund", "role": "defense", "size": 3, "hp": 900.0,
		"range": 9.5, "minRange": 3.5, "damage": 36.0, "interval": 4.6, "splash": 1.6,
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
## Share of an elephant's blow the spiked gate gives back to it.
const KANTAKA_RECOIL := 0.35


## Share of a troop's speed it keeps on each kind of ground.
static func terrain_speed(id: String, kind: int) -> float:
	if kind == TERRAIN_SLOPE:
		return 1.0 if id == "vanara" else 0.5
	if kind == TERRAIN_MOAT:
		if id == "gaja":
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


static func fortress_plan(chapter: int) -> Dictionary:
	var c := clampi(chapter, 0, FORTRESS_COUNT - 1)
	var rng := Mulberry32.new(7919 * (c + 1))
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

	var ring := func(kind: String, radius: float, angle0: float) -> void:
		var s: int = int(BUILDINGS[kind]["size"])
		for attempt in range(48):
			var ang := angle0 + float(attempt) * 0.39
			var r := radius + float(attempt % 3) * 0.8
			var x := _js_round(float(mid) + cos(ang) * r - float(s) / 2.0)
			var y := _js_round(float(mid) + sin(ang) * r - float(s) / 2.0)
			if is_free.call(x, y, s, 1):
				put.call(kind, x, y)
				return

	var towers := mini(6, 2 + int(floor(float(c + 1) / 2.0)))
	var cannons := mini(4, 1 + int(floor(float(c) / 3.0)))
	var mortars := 1 + int(floor(float(c - 3) / 4.0)) if c >= 3 else 0
	var defenses: Array[String] = []
	for i in range(maxi(towers, cannons)):
		if i < towers:
			defenses.append("dhanush_burj")
		if i < cannons:
			defenses.append("shataghni")
	for i in range(mortars):
		defenses.append("agni_kund")
	var spin := rng.next() * TAU
	for i in range(defenses.size()):
		ring.call(defenses[i], 5.6 if inner_wall else 4.8, spin + (float(i) / float(defenses.size())) * TAU)

	var extra := 1 if c >= 5 else 0
	var outer: Array[String] = []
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
	}
	var spells := {
		"agneya": 1 + int(floor(float(c) / 4.0)),
		"indra": 1 + int(floor(float(c) / 5.0)),
		"vayavya": 1 if c >= 1 else 0,
		"varuna": 1 if c >= 3 else 0,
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
		"level": 1.0 + float(c) * 0.11,
		"buildings": buildings,
		"terrain": terrain,
		"goldMul": float(want["gold"]) / raw_gold if raw_gold > 0.0 else 1.0,
		"grainMul": float(want["grain"]) / raw_grain if raw_grain > 0.0 else 1.0,
		"army": army,
		"spells": spells,
	}
