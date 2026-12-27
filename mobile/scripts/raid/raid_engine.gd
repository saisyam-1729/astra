class_name RaidBattle
extends RefCounted
## ASTRA — Vyuha War: Fortress Raid. Rendering-independent simulation.
## Port of src/raid/engine.ts with identical balance, A* pathfinding, targeting, defences, stars and loot.

const RAID_SECONDS := 180.0
const WALL_DETOUR := 9.0
const SAVE_PATH := "user://raid_stars.json"
## Share of its speed a troop keeps while crossing the rubble of a breached wall or gate.
const RUBBLE_SPEED := 0.72
## Distance at which a hero and the commander first call each other out.
const HERO_CLASH_RADIUS := 5.5
## Radius in tiles of a phantom turret as a target for the fortress's fire.
const ALLIED_TURRET_RADIUS := 0.5
## Radius in tiles of a Vayu-Stambha's gust.
const VAYU_GUST_RADIUS := 2.4

var plan: Dictionary
var stage := "scout"  # "scout" | "battle" | "over"
var time := 0.0
var time_left := RAID_SECONDS
var buildings: Array = []
var troops: Array = []
var shots: Array = []
var zones: Array = []
## Phantom defences raised by Pratibimba Astra.
var allied_turrets: Array = []
var events: Array = []
var army: Dictionary = {}
var spells: Dictionary = {}
var selected := {"kind": "troop", "id": "padati"}
var gold := 0.0
var grain := 0.0
var stars := 0
var percent := 0
var core_down := false
var surrendered := false
var _next_id := 1
var _cells: Array = []
var _rng := RandomNumberGenerator.new()
## Armoury levels the army fights at.
var levels: Dictionary = RaidModel.base_levels()
## The fortress's namesake, who guards the palace in person.
var commander: Dictionary = {}
## Arrow volleys on their way down.
var strikes: Array = []
## Ground kind of each tile (RaidModel.TERRAIN_*).
var terrain: Array = []
## Per tile: seconds until a burning timber causeway falls back into the moat (0 = not burning).
var bridge_burn: PackedFloat32Array = PackedFloat32Array()
## Per tile: 1 when Setu-Varuna has made the timber causeway fireproof for the rest of the battle.
var bridge_saved: PackedByteArray = PackedByteArray()
## Per tile: seconds left in which rubble of a wall a Vanara broke gives riders a Breach-Charge.
var fresh_breach: PackedFloat32Array = PackedFloat32Array()
## Seconds until each synergy may be called out again.
var synergy_cooldown: Dictionary = _zero_synergy_timers()
## Incremented whenever terrain changes (causeways built/burned or Parvatastra stone), so the cached ground layer redraws.
var terrain_ver: int = 0
## Tiles of destroyed walls and gates (tile index -> true): passable, but slow to cross.
var rubble: Dictionary = {}
## Playable Hero Warrior deployed in this raid (Track 1).
var hero_id := "arjuna"
var hero_def: Dictionary = {}
var hero_deployed := false
var hero_ability_used := false
var hero: Variant = null
## Seconds left of Bhishma's Grandfather's Vow (army attack speed).
var hero_vow_t: float = 0.0
## Seconds left of Indrajit's Mayavi Veil (allies near him hidden from towers).
var mayavi_veil_t: float = 0.0
var _hero_clash_done := false
## Raid Tapas gauge (0..100): fills on building destruction and grants a bonus Astra at 100.
var raid_tapas := 0.0
var tapas_boons := 0
## Wave A tactical orders: focus-fire target building ID and rally flag.
var focus_target_id := -1
var rally_point := {}
## Post-raid battle statistics & bonus objective state.
var stats: Dictionary = empty_stats()
var bonus_objective := {}
var bonus_completed := false


static func _zero_synergies() -> Dictionary:
	return {"mantra_agni": 0, "setu_varuna": 0, "breach_charge": 0, "shunya_peetha": 0}


static func _zero_synergy_timers() -> Dictionary:
	return {"mantra_agni": 0.0, "setu_varuna": 0.0, "breach_charge": 0.0, "shunya_peetha": 0.0}


static func empty_stats() -> Dictionary:
	var deployed := {}
	var lost := {}
	for id in RaidModel.TROOP_ORDER:
		deployed[id] = 0
		lost[id] = 0
	return {"deployed": deployed, "lost": lost, "spellsCast": 0, "peethaCaptured": false, "synergies": _zero_synergies()}


func _init(chapter_idx: int = 0, troop_levels: Dictionary = {}, warrior_id: String = "arjuna", seed_override: int = -1) -> void:
	_rng.randomize()
	hero_id = warrior_id
	hero_def = RaidModel.hero_for(warrior_id)
	stats = empty_stats()
	for id in RaidModel.TROOP_ORDER:
		levels[id] = RaidModel.clamp_level(troop_levels.get(id, 1))
	plan = RaidModel.fortress_plan(chapter_idx, seed_override)
	bonus_objective = RaidModel.bonus_objective_for(int(plan["chapter"]))
	army = plan["army"].duplicate(true)
	spells = plan["spells"].duplicate(true)
	allied_turrets = []
	_cells.resize(RaidModel.GRID * RaidModel.GRID)
	_cells.fill(null)
	terrain = (plan["terrain"] as Array).duplicate()
	bridge_burn = PackedFloat32Array()
	bridge_burn.resize(RaidModel.GRID * RaidModel.GRID)
	bridge_burn.fill(0.0)
	bridge_saved = PackedByteArray()
	bridge_saved.resize(RaidModel.GRID * RaidModel.GRID)
	bridge_saved.fill(0)
	fresh_breach = PackedFloat32Array()
	fresh_breach.resize(RaidModel.GRID * RaidModel.GRID)
	fresh_breach.fill(0.0)
	synergy_cooldown = _zero_synergy_timers()
	terrain_ver = 0
	var level: float = float(plan["level"])
	for p in plan["buildings"]:
		var kind: String = p["kind"]
		var def: Dictionary = RaidModel.BUILDINGS[kind]
		var hp := float(int(floor(float(def["hp"]) * level + 0.5)))
		var sz: int = int(def["size"])
		var bx: int = int(p["x"])
		var by: int = int(p["y"])
		var bid := _next_id
		_next_id += 1
		var b := {
			"id": bid,
			"kind": kind,
			"def": def,
			"x": bx,
			"y": by,
			"size": sz,
			"hp": hp,
			"maxHp": hp,
			"destroyed": false,
			"cd": 8.5 if kind == "astra_turret" else (0.6 + float(_next_id % 5) * 0.15),
			"aim": PI * 0.75,
			"sinceShot": 9.0,
			"hitFlash": 0.0,
			"sleepT": 0.0,
			"quenchT": 0.0,
			"hexT": 0.0,
			"captureProgress": 0.0,
			"captured": false,
			"turretAstra": RaidModel.turret_astra_for(int(plan["chapter"])) if kind == "astra_turret" else "",
			# What the building held at the start: its kind's store scaled for this durg.
			"goldMax": float(RaidModel._js_round(float(def.get("gold", 0.0)) * float(plan["goldMul"]))),
			"grainMax": float(RaidModel._js_round(float(def.get("grain", 0.0)) * float(plan["grainMul"]))),
		}
		b["goldLeft"] = b["goldMax"]
		b["grainLeft"] = b["grainMax"]
		buildings.append(b)
		for i in range(bx, bx + sz):
			for j in range(by, by + sz):
				_cells[j * RaidModel.GRID + i] = b
	commander = _make_commander(RaidModel.commander_for(int(plan["chapter"])))


## Posts the commander on the open tile nearest the palace's front corner, inside the no-landing apron.
func _make_commander(def: Dictionary) -> Dictionary:
	var fx := float(RaidModel.GRID) * 0.5
	var fy := fx
	for b in buildings:
		if b["def"]["role"] == "core":
			fx = float(b["x"]) + float(b["size"]) + 1.5
			fy = float(b["y"]) + float(b["size"]) + 1.5
	var hx := fx
	var hy := fy
	var best := INF
	for j in range(RaidModel.GRID):
		for i in range(RaidModel.GRID):
			if _cells[j * RaidModel.GRID + i] != null or can_deploy(i + 0.5, j + 0.5):
				continue
			var d := Vector2(i + 0.5 - fx, j + 0.5 - fy).length()
			if d < best:
				best = d
				hx = i + 0.5
				hy = j + 0.5
	var hp := float(int(floor(float(def["hp"]) * float(plan["level"]) + 0.5)))
	return {
		"def": def, "x": hx, "y": hy, "homeX": hx, "homeY": hy, "hp": hp, "maxHp": hp, "cd": 0.5, "abilityCd": 3.0,
		"target": null, "attacking": false, "sinceBlow": 9.0, "facing": 1, "walkPhase": 0.0, "hitFlash": 0.0,
		"rageT": 0.0, "raged": false, "sinceAbility": 99.0, "sleepT": 0.0, "dead": false,
	}


func chapter() -> int:
	return int(plan["chapter"])


func loot_total() -> Dictionary:
	var g := 0.0
	var r := 0.0
	for b in buildings:
		var def: Dictionary = b["def"]
		g += float(b["goldMax"])
		r += float(b["grainMax"])
	return {"gold": g, "grain": r}


func troops_left() -> int:
	var total := 0
	for k in army:
		total += int(army[k])
	return total


func spells_left() -> int:
	var total: int = 0
	for id in RaidModel.SPELL_ORDER:
		var v: Variant = spells.get(id, 0)
		if v is int or v is float:
			total += int(v)
	return total


func consume_events() -> Array:
	var out := events
	events = []
	return out


func building_at(x: float, y: float) -> Variant:
	var i := int(floor(x))
	var j := int(floor(y))
	if i < 0 or j < 0 or i >= RaidModel.GRID or j >= RaidModel.GRID:
		return null
	return _cells[j * RaidModel.GRID + i]


## Ground kind under a point (RaidModel.TERRAIN_*).
func terrain_at(x: float, y: float) -> int:
	var i := int(floor(x))
	var j := int(floor(y))
	if i < 0 or j < 0 or i >= RaidModel.GRID or j >= RaidModel.GRID:
		return RaidModel.TERRAIN_FLAT
	return int(terrain[j * RaidModel.GRID + i])


## Share of its speed a troop keeps at a point given breach rubble. Vanaras and Mahagajas ignore it.
func rubble_speed(id: String, x: float, y: float) -> float:
	if id == "vanara" or id == "mahagaja":
		return 1.0
	var i := int(floor(x))
	var j := int(floor(y))
	if i < 0 or j < 0 or i >= RaidModel.GRID or j >= RaidModel.GRID:
		return 1.0
	return RUBBLE_SPEED if rubble.has(j * RaidModel.GRID + i) else 1.0


## Troops may land anywhere that is not water, nor on or right next to a standing building.
func can_deploy(x: float, y: float) -> bool:
	if x < 0.0 or y < 0.0 or x >= float(RaidModel.GRID) or y >= float(RaidModel.GRID):
		return false
	var i := int(floor(x))
	var j := int(floor(y))
	if int(terrain[j * RaidModel.GRID + i]) == RaidModel.TERRAIN_MOAT:
		return false
	for a in range(i - 1, i + 2):
		for b in range(j - 1, j + 2):
			if a < 0 or b < 0 or a >= RaidModel.GRID or b >= RaidModel.GRID:
				continue
			if _cells[b * RaidModel.GRID + a] != null:
				return false
	return true


## Swaps the raid hero while scouting.
func set_hero(id: String) -> bool:
	if stage != "scout" or hero_deployed:
		return false
	hero_id = id
	hero_def = RaidModel.hero_for(id)
	if selected["kind"] == "hero":
		selected = {"kind": "hero", "id": id}
	return true


# --- Passive Command Traits ---------------------------------------------------------------------
# Army-wide traits follow `hero_id` from the first deploy; auras need the hero on the field, alive.
# A hero borrows a troop's def id for drawing, so traits naming a troop kind must skip hero units.

static func _is_hero_unit(t: Dictionary) -> bool:
	return str(t.get("heroId", "")) != ""


## True while `id` leads the raid, is alive on the field, and stands within `radius` tiles of `t`.
func _in_hero_aura(id: String, t: Dictionary, radius: float) -> bool:
	if hero_id != id or hero == null:
		return false
	var h: Dictionary = hero
	if float(h["hp"]) <= 0.0:
		return false
	var dx := float(t["x"]) - float(h["x"])
	var dy := float(t["y"]) - float(h["y"])
	return sqrt(dx * dx + dy * dy) <= radius


## Attack range in tiles (Arjuna's Gandiva Sight).
func troop_range(t: Dictionary) -> float:
	var tid: String = str(t["def"]["id"])
	var sighted := hero_id == "arjuna" and not _is_hero_unit(t) and (tid == "dhanurdhara" or tid == "mantrika")
	return float(t["def"]["range"]) * (RaidModel.TRAIT_ARJUNA_RANGE_MUL if sighted else 1.0)


## Multiplier on damage dealt to this troop by towers and their ground fire (Karna's Kavacha Aura).
func tower_damage_mul(t: Dictionary) -> float:
	var melee := not _is_hero_unit(t) and float(t["def"]["range"]) < RaidModel.TRAIT_KARNA_MELEE_RANGE
	return RaidModel.TRAIT_KARNA_TOWER_DMG_MUL if (melee and _in_hero_aura("karna", t, RaidModel.TRAIT_KARNA_AURA_RADIUS)) else 1.0


## Army attack-speed multiplier (Bhishma's Grandfather's Vow).
func attack_speed_mul() -> float:
	return RaidModel.TRAIT_BHISHMA_ASPD_MUL if hero_vow_t > 0.0 else 1.0


func _start_grandfathers_vow() -> void:
	hero_vow_t = RaidModel.TRAIT_BHISHMA_VOW_DUR


## Tiles around a Focus-Fire target within which troops obey (Drona's Acharya's Command: map-wide).
func focus_radius() -> float:
	return INF if hero_id == "drona" else RaidModel.FOCUS_FIRE_RADIUS


## Share of its speed this troop keeps on a kind of ground (Ekalavya's Forest Stride).
func troop_terrain_speed(t: Dictionary, ground: int) -> float:
	if hero_id == "ekalavya" and ground == RaidModel.TERRAIN_SLOPE:
		return 1.0
	return RaidModel.terrain_speed(str(t["def"]["id"]), ground)


## Hit points this troop regains per second (Ashvatthama's Chintamani Pulse).
func aura_heal_per_sec(t: Dictionary) -> float:
	if _is_hero_unit(t) or float(t["hp"]) <= 0.0:
		return 0.0
	return RaidModel.TRAIT_ASHWATTHAMA_HEAL_PS if _in_hero_aura("ashwatthama", t, RaidModel.TRAIT_ASHWATTHAMA_PULSE_RADIUS) else 0.0


## Damage multiplier against walls and gates (Bhagadatta's Supratika Might).
func wall_damage_mul(t: Dictionary, goal: Dictionary) -> float:
	var tid: String = str(t["def"]["id"])
	var elephant := not _is_hero_unit(t) and (tid == "gaja" or tid == "mahagaja")
	return RaidModel.TRAIT_BHAGADATTA_WALL_MUL if (hero_id == "bhagadatta" and elephant and str(goal["def"]["role"]) == "wall") else 1.0


## Share of gust and blast knockback the army takes (Kumbhakarna's Colossus Anchor).
func knockback_mul() -> float:
	return RaidModel.TRAIT_KUMBHAKARNA_KB_MUL if hero_id == "kumbhakarna" else 1.0


## Towers cannot aim at this troop: it is cloaked, or under Indrajit's Mayavi Veil.
func is_stealthed_from_towers(t: Dictionary) -> bool:
	if float(t.get("cloakedT", 0.0)) > 0.0:
		return true
	return mayavi_veil_t > 0.0 and _in_hero_aura("indrajit", t, RaidModel.TRAIT_INDRAJIT_VEIL_RADIUS)


## Extra Raid Tapas for a destroyed building (Ravana's Lanka Plunder).
func bonus_tapas(b: Dictionary) -> float:
	return float(RaidModel.TRAIT_RAVANA_DEFENSE_TAPAS) if (hero_id == "ravana" and str(b["def"]["role"]) == "defense") else 0.0


# ------------------------------------------------------------------------------------------------


func act(x: float, y: float) -> bool:
	if stage == "battle" and selected["kind"] != "spell":
		var hit = building_at(x, y)
		if hit != null and not hit["destroyed"] and not can_deploy(x, y):
			set_focus_target(int(hit["id"]))
			return true
	if selected["kind"] == "hero":
		return deploy_hero(x, y)
	if selected["kind"] == "troop":
		return deploy(str(selected["id"]), x, y)
	return cast(str(selected["id"]), x, y)


func deploy_hero(x: float, y: float) -> bool:
	if stage == "over" or hero_deployed:
		return false
	if not can_deploy(x, y):
		events.append({"type": "denied", "x": x, "y": y, "kind": "moat" if terrain_at(x, y) == RaidModel.TERRAIN_MOAT else "close"})
		return false
	_begin()
	hero_deployed = true
	var h := hero_def
	var icon_id := "dhanurdhara" if h["style"] == "bow" else ("gaja" if h["style"] == "giant" else "padati")
	var def := {
		"id": icon_id, "name": h["name"], "blurb": h["abilityBlurb"],
		"hp": float(h["hp"]), "damage": float(h["damage"]), "interval": float(h["interval"]),
		"speed": float(h["speed"]), "range": float(h["range"]), "favourite": h["favourite"],
		"favouriteMul": 1.25, "radius": float(h["radius"]), "burst": 0.0,
		"color": h["color"], "trim": h["trim"],
	}
	# Heroes grow with the road, since they have no Armoury level.
	var power := 1.0 + float(plan["chapter"]) * 0.08
	var hp := float(RaidModel._js_round(float(h["hp"]) * power))
	var tid := _next_id
	_next_id += 1
	var unit := {
		"id": tid, "def": def, "x": x, "y": y, "hp": hp, "maxHp": hp,
		"level": 1, "power": power, "cd": 0.25, "target": null, "wall": null, "path": [],
		"repathIn": 0.0, "attacking": false, "sinceBlow": 9.0, "facing": 1,
		"walkPhase": 0.0, "hitFlash": 0.0, "boosted": false, "spawnT": 0.0, "stall": 0.0, "stallD": INF,
		"heroId": hero_id, "heroDef": h, "armor": 200.0 if hero_id == "karna" else 0.0, "vowReady": h["ability"] == "vow",
		"cloakedT": 0.0, "heroActiveT": 0.0, "stunT": 0.0, "rootT": 0.0, "slowT": 0.0,
	}
	hero = unit
	troops.append(unit)
	if hero_id == "indrajit":
		mayavi_veil_t = RaidModel.TRAIT_INDRAJIT_VEIL_DUR
	events.append({"type": "hero_deploy", "x": x, "y": y, "kind": hero_id})
	_select_next_available()
	return true


func trigger_hero_ability() -> bool:
	if stage != "battle" or not hero_deployed or hero_ability_used or hero == null or float(hero["hp"]) <= 0.0:
		return false
	hero_ability_used = true
	var h := hero_def
	var hx := float(hero["x"])
	var hy := float(hero["y"])
	var power := float(hero["power"])
	var max_hp := float(hero["maxHp"])
	events.append({"type": "hero_ability", "x": hx, "y": hy, "kind": h["abilityName"]})
	match str(h["ability"]):
		"volley":
			hero["heroActiveT"] = 6.0
			_fire_piercing_volley(3, 175.0 * power)
		"kavacha":
			hero["heroActiveT"] = 6.0
			hero["armor"] = float(hero["armor"]) + 420.0
			_fire_piercing_volley(1, 440.0 * power)
		"vow", "rally":
			hero["heroActiveT"] = 6.5
			hero["hp"] = minf(max_hp, float(hero["hp"]) + max_hp * 0.4)
			_add_hero_zone("vayavya", hx, hy, 6.5, 5.5)
			for t in troops:
				if Vector2(float(t["x"]) - hx, float(t["y"]) - hy).length() <= 6.0:
					t["hp"] = minf(float(t["maxHp"]), float(t["hp"]) + float(t["maxHp"]) * 0.35)
		"quake":
			hero["heroActiveT"] = 4.0
			for b in buildings:
				if not b["destroyed"] and dist_to_building(hx, hy, b) <= 3.4:
					damage_building(b, (680.0 if b["def"]["role"] == "wall" else 340.0) * power)
			if not commander["dead"] and Vector2(float(commander["x"]) - hx, float(commander["y"]) - hy).length() <= 3.6:
				damage_commander(280.0 * power)
		"cloak":
			hero["cloakedT"] = 4.5
			hero["heroActiveT"] = 5.0
			_fire_piercing_volley(3, 165.0 * power)
		"wrath":
			hero["heroActiveT"] = 6.5
			hero["hp"] = minf(max_hp, float(hero["hp"]) + max_hp * 0.32)
			_add_hero_zone("agneya", hx, hy, 2.5, 2.6)
	return true


func _add_hero_zone(spell: String, x: float, y: float, dur: float, radius: float) -> void:
	var zid := _next_id
	_next_id += 1
	zones.append({"id": zid, "spell": spell, "x": x, "y": y, "t": 0.0, "dur": dur, "radius": radius})


## Looses the hero's shafts: the first at a living commander, the rest at the nearest buildings.
func _fire_piercing_volley(count: int, damage: float) -> void:
	var hx := float(hero["x"])
	var hy := float(hero["y"])
	var targets: Array = []
	for b in buildings:
		if not b["destroyed"] and b["def"]["role"] != "wall":
			targets.append(b)
	var nearer := func(p: Dictionary, q: Dictionary) -> bool:
		var dp := dist_to_building(hx, hy, p)
		var dq := dist_to_building(hx, hy, q)
		if dp == dq:
			return int(p["id"]) < int(q["id"])
		return dp < dq
	targets.sort_custom(nearer)
	for i in range(count):
		var at_commander: bool = not commander["dead"] and (i == 0 or targets.is_empty())
		if not at_commander and targets.is_empty():
			return
		var shot := {
			"kind": "troop_arrow", "x0": hx, "y0": hy, "t": 0.0,
			"damage": damage, "splash": 0.0, "troopId": -1, "buildingId": -1,
		}
		shot["id"] = _next_id
		_next_id += 1
		if at_commander:
			shot["x1"] = float(commander["x"])
			shot["y1"] = float(commander["y"])
			shot["dur"] = 0.32 + float(i) * 0.08
			shot["arc"] = 1.4
			shot["atCommander"] = true
		else:
			var b: Dictionary = targets[i % targets.size()]
			shot["x1"] = float(b["x"]) + float(b["size"]) * 0.5
			shot["y1"] = float(b["y"]) + float(b["size"]) * 0.5
			shot["dur"] = 0.3 + float(i) * 0.08
			shot["arc"] = 1.5
			shot["buildingId"] = int(b["id"])
		shots.append(shot)


func set_focus_target(building_id: int) -> void:
	focus_target_id = building_id
	if building_id < 0:
		return
	var fb = _find_building(building_id)
	if fb == null or fb["destroyed"]:
		focus_target_id = -1
		return
	var rad := focus_radius()
	for t in troops:
		if float(t["hp"]) > 0.0 and dist_to_building(float(t["x"]), float(t["y"]), fb) <= rad:
			t["target"] = null
			t["wall"] = null


func set_rally_point(x: float, y: float) -> void:
	rally_point = {"x": x, "y": y, "t": 8.0}


func deploy(id: String, x: float, y: float) -> bool:
	if stage == "over" or int(army.get(id, 0)) <= 0:
		return false
	if not can_deploy(x, y):
		events.append({"type": "denied", "x": x, "y": y, "kind": "moat" if terrain_at(x, y) == RaidModel.TERRAIN_MOAT else "close"})
		return false
	_begin()
	army[id] = int(army[id]) - 1
	var def: Dictionary = RaidModel.TROOPS[id]
	var lvl := RaidModel.clamp_level(levels.get(id, 1))
	var power := RaidModel.level_mul(lvl)
	var hp := float(int(floor(float(def["hp"]) * power + 0.5)))
	var tid := _next_id
	_next_id += 1
	troops.append({
		"id": tid,
		"def": def,
		"x": x,
		"y": y,
		"hp": hp,
		"maxHp": hp,
		"level": lvl,
		"power": power,
		"cd": 0.3,
		"target": null,
		"wall": null,
		"path": [],
		"repathIn": 0.0,
		"attacking": false,
		"sinceBlow": 9.0,
		"facing": 1,
		"walkPhase": _rng.randf() * 6.0,
		"hitFlash": 0.0,
		"boosted": false,
		"spawnT": 0.0,
		"stall": 0.0,
		"stallD": INF,
		"stunT": 0.0,
		"rootT": 0.0,
		"slowT": 0.0,
		"bridgeTargetX": -1,
		"bridgeTargetY": -1,
		"bridgeBuilding": false,
		"bridgeChannelT": 0.0,
		"bridgeRetryT": 0.0,
		"breachSprintT": 0.0,
	})
	var deployed_map: Dictionary = stats["deployed"]
	deployed_map[id] = int(deployed_map.get(id, 0)) + 1
	events.append({"type": "deploy", "x": x, "y": y, "kind": id})
	if int(army[id]) <= 0:
		_select_next_available()
	return true


## Can Pratibimba Astra mirror this building? Only standing defences that shoot (not the passive Tapa-Stambha).
static func is_clonable_defense(b: Dictionary) -> bool:
	if b.is_empty() or bool(b.get("destroyed", false)):
		return false
	var def: Dictionary = b["def"]
	return str(def.get("role", "")) == "defense" and float(def.get("damage", 0.0)) > 0.0


## Flight of a single-shot tower's projectile over `d` tiles; `lift` raises the muzzle.
static func _tower_shot(kind: String, d: float) -> Dictionary:
	match kind:
		"dhanush_burj":
			return {"kind": "arrow", "dur": maxf(0.18, d / 13.0), "arc": 0.85, "lift": 0.27}
		"shataghni":
			return {"kind": "ball", "dur": maxf(0.18, d / 12.0), "arc": 0.28, "lift": 0.27}
		"jwala_yantra":
			return {"kind": "jwala_ball", "dur": maxf(0.28, d / 8.0), "arc": 0.35, "lift": 0.27}
		_:
			return {"kind": "fireball", "dur": 1.65, "arc": 4.5, "lift": 0.42}


## Turns an angle toward another, by at most `max_step` radians.
static func _turn_toward(from: float, to: float, max_step: float) -> float:
	var diff: float = to - from
	while diff > PI:
		diff -= TAU
	while diff < -PI:
		diff += TAU
	return from + clampf(diff, -max_step, max_step)


## Nearest clonable defense within `radius` (tie-break: lowest building id), or `{}` if none.
func find_clonable_defense(x: float, y: float, radius: float = -1.0) -> Dictionary:
	var best_d: float = float(RaidModel.SPELLS["pratibimba"]["radius"]) if radius < 0.0 else radius
	var target: Dictionary = {}
	for b_var in buildings:
		var b: Dictionary = b_var
		if not is_clonable_defense(b):
			continue
		var d: float = dist_to_building(x, y, b)
		if d > best_d or (not target.is_empty() and d == best_d and int(b["id"]) > int(target["id"])):
			continue
		best_d = d
		target = b
	return target


## Returns the living un-hexed Tapa-Stambha warding (x, y) or `target`'s center, or `{}` if unwarded.
func pratibimba_ward(x: float, y: float, target: Dictionary) -> Dictionary:
	if target.is_empty():
		return {}
	var cx: float = float(target["x"]) + float(target["size"]) * 0.5
	var cy: float = float(target["y"]) + float(target["size"]) * 0.5
	for w_var in buildings:
		var w: Dictionary = w_var
		if bool(w["destroyed"]) or str(w["kind"]) != "tapa_stambha" or float(w.get("hexT", 0.0)) > 0.0:
			continue
		var wx: float = float(w["x"]) + float(w["size"]) * 0.5
		var wy: float = float(w["y"]) + float(w["size"]) * 0.5
		var dc: float = sqrt((wx - x) * (wx - x) + (wy - y) * (wy - y))
		var dt_b: float = sqrt((wx - cx) * (wx - cx) + (wy - cy) * (wy - cy))
		if dc <= RaidModel.STAMBHA_RADIUS or dt_b <= RaidModel.STAMBHA_RADIUS:
			return w
	return {}


func is_pratibimba_warded(x: float, y: float, target: Dictionary) -> bool:
	return not pratibimba_ward(x, y, target).is_empty()


## What Pratibimba Astra cast at (x, y) would mirror, and the Tapa-Stambha (if any) that would block it.
func pratibimba_target(x: float, y: float) -> Dictionary:
	var target: Dictionary = find_clonable_defense(x, y)
	if target.is_empty():
		return {"target": {}, "ward": {}}
	return {"target": target, "ward": pratibimba_ward(x, y, target)}


## Raises a phantom of `b` beside it, on the side of the cast point (x, y).
func _spawn_allied_turret(b: Dictionary, x: float, y: float) -> void:
	var cx: float = float(b["x"]) + float(b["size"]) * 0.5
	var cy: float = float(b["y"]) + float(b["size"]) * 0.5
	var dx: float = x - cx
	var dy: float = y - cy
	var d: float = sqrt(dx * dx + dy * dy)
	var ox: float = (dx / d) * RaidModel.PRATIBIMBA_SPAWN_OFFSET if d > 0.25 else RaidModel.PRATIBIMBA_SPAWN_OFFSET
	var oy: float = (dy / d) * RaidModel.PRATIBIMBA_SPAWN_OFFSET if d > 0.25 else 0.35
	var sx: float = clampf(cx + ox, 0.8, float(RaidModel.GRID) - 0.8)
	var sy: float = clampf(cy + oy, 0.8, float(RaidModel.GRID) - 0.8)
	var hp_val: float = float(maxi(1, RaidModel._js_round(float(b["maxHp"]) * RaidModel.PRATIBIMBA_HP_FRAC)))
	var aid: int = _next_id
	_next_id += 1
	var bdef: Dictionary = b["def"]
	var at: Dictionary = {
		"id": aid,
		"source_id": int(b["id"]),
		"kind": str(b["kind"]),
		"def": bdef,
		"x": sx,
		"y": sy,
		"size": int(b["size"]),
		"hp": hp_val,
		"max_hp": hp_val,
		"t": 0.0,
		"dur": RaidModel.PRATIBIMBA_DURATION,
		"cd": 0.25,
		"aim": 0.0,
		"hit_flash": 0.0,
		"since_shot": 9.0,
		"turret_astra": str(b.get("turretAstra", "")),
	}
	allied_turrets.append(at)
	events.append({"type": "pratibimba_spawn", "x": sx, "y": sy, "kind": str(b["kind"])})


func cast(id: String, x: float, y: float) -> bool:
	var cur_var: Variant = spells.get(id, 0)
	var cur_charges: int = int(cur_var) if (cur_var is int or cur_var is float) else 0
	if stage == "over" or cur_charges <= 0:
		return false
	if x < 0.0 or y < 0.0 or x >= float(RaidModel.GRID) or y >= float(RaidModel.GRID):
		return false
	var mirror: Dictionary = pratibimba_target(x, y) if id == "pratibimba" else {}
	var mirror_target: Dictionary = mirror.get("target", {}) if not mirror.is_empty() else {}
	if id == "pratibimba" and mirror_target.is_empty():
		events.append({"type": "denied", "x": x, "y": y, "kind": id})
		return false
	_begin()
	spells[id] = cur_charges - 1
	stats["spellsCast"] = int(stats["spellsCast"]) + 1
	var def: Dictionary = RaidModel.SPELLS[id]
	events.append({"type": "spell", "x": x, "y": y, "kind": id})
	# Tapa-Stambha obelisks ward off offensive Astras (Agneyastra / Indrastra): one cast in a ward lands at a quarter strength.
	var spell_scale := 1.0
	if id == "agneya" or id == "indra":
		for st in buildings:
			if st["destroyed"] or st["kind"] != "tapa_stambha" or float(st.get("hexT", 0.0)) > 0.0:
				continue
			var sx := float(st["x"]) + float(st["size"]) * 0.5
			var sy := float(st["y"]) + float(st["size"]) * 0.5
			if Vector2(x - sx, y - sy).length() <= RaidModel.STAMBHA_RADIUS:
				spell_scale = 0.25
				events.append({"type": "stambha_block", "x": sx, "y": sy, "kind": id})
				damage_building(st, RaidModel.STAMBHA_RECOIL)
				break
	if not mirror_target.is_empty():
		var w: Dictionary = mirror["ward"]
		if not w.is_empty():
			events.append({
				"type": "stambha_block",
				"x": float(w["x"]) + float(w["size"]) * 0.5,
				"y": float(w["y"]) + float(w["size"]) * 0.5,
				"kind": id,
			})
			damage_building(w, RaidModel.STAMBHA_RECOIL)
		else:
			_spawn_allied_turret(mirror_target, x, y)
	elif id == "indra":
		var rad := float(def["radius"])
		for b in buildings:
			if not b["destroyed"] and dist_to_building(x, y, b) <= rad:
				var mul := 0.5 if b["def"]["role"] == "wall" else 1.0
				damage_building(b, RaidModel.INDRA_DAMAGE * spell_scale * mul)
	elif id == "parvata":
		# Parvatastra: crushes walls/buildings AND fills moats/slopes into flat stone causeways!
		# Timber causeways turn to stone too, which puts out any fire on them and cannot burn again.
		var rad := float(def["radius"])
		for b in buildings:
			if not b["destroyed"] and dist_to_building(x, y, b) <= rad:
				var mul := 2.0 if b["def"]["role"] == "wall" else 1.0
				damage_building(b, RaidModel.PARVATA_DAMAGE * spell_scale * mul)
		var bridged := 0
		for j in range(RaidModel.GRID):
			for i in range(RaidModel.GRID):
				var pdx := float(i) + 0.5 - x
				var pdy := float(j) + 0.5 - y
				if sqrt(pdx * pdx + pdy * pdy) <= rad:
					var idx := j * RaidModel.GRID + i
					if int(terrain[idx]) != RaidModel.TERRAIN_FLAT:
						terrain[idx] = RaidModel.TERRAIN_FLAT
						bridge_burn[idx] = 0.0
						bridge_saved[idx] = 0
						bridged += 1
		if bridged > 0:
			terrain_ver += 1
			events.append({"type": "terrain_bridge", "x": x, "y": y, "value": bridged})
	else:
		if id == "varuna":
			var rad := float(def["radius"])
			for b in buildings:
				if not b["destroyed"] and (b["kind"] == "agni_kund" or b["kind"] == "jwala_yantra") and dist_to_building(x, y, b) <= rad:
					b["quenchT"] = maxf(float(b["quenchT"]), RaidModel.VARUNA_QUENCH_SECONDS)
					events.append({"type": "quench", "x": float(b["x"]) + float(b["size"]) * 0.5, "y": float(b["y"]) + float(b["size"]) * 0.5})
			for zi in range(zones.size() - 1, -1, -1):
				var ez: Dictionary = zones[zi]
				if ez.get("enemyFire", false) and Vector2(float(ez["x"]) - x, float(ez["y"]) - y).length() <= rad + float(ez["radius"]):
					zones.remove_at(zi)
			quench_bridges_in_radius(x, y, rad)
		var zid := _next_id
		_next_id += 1
		zones.append({
			"id": zid,
			"spell": id,
			"x": x,
			"y": y,
			"t": 0.0,
			"dur": float(def["duration"]) * spell_scale,
			"radius": float(def["radius"]),
		})
	if int(spells[id]) <= 0:
		_select_next_available()
	return true


func surrender() -> void:
	if stage == "over":
		return
	surrendered = true
	stage = "over"


func _begin() -> void:
	if stage == "scout":
		stage = "battle"


func _select_next_available() -> void:
	for k in RaidModel.TROOP_ORDER:
		if int(army.get(k, 0)) > 0:
			if selected["kind"] == "troop" and int(army.get(selected["id"], 0)) > 0:
				return
			selected = {"kind": "troop", "id": k}
			return
	for k in RaidModel.SPELL_ORDER:
		if int(spells.get(k, 0)) > 0:
			selected = {"kind": "spell", "id": k}
			return


# --- Simulation ---------------------------------------------------------------------------------

func step(dt: float) -> void:
	time += dt
	for b in buildings:
		b["hitFlash"] = maxf(0.0, float(b["hitFlash"]) - dt * 5.0)
		b["sinceShot"] = float(b["sinceShot"]) + dt
		b["sleepT"] = maxf(0.0, float(b.get("sleepT", 0.0)) - dt)
		b["quenchT"] = maxf(0.0, float(b.get("quenchT", 0.0)) - dt)
		b["hexT"] = maxf(0.0, float(b.get("hexT", 0.0)) - dt)
		# Fire burns only while the battle runs, and spreads to wooden camps and granaries close by.
		if stage == "battle" and not b["destroyed"] and float(b.get("burnT", 0.0)) > 0.0:
			b["burnT"] = maxf(0.0, float(b["burnT"]) - dt)
			damage_building(b, 35.0 * dt)
			if not b["destroyed"] and float(b["burnT"]) > 1.0:
				var bx := float(b["x"]) + float(b["size"]) * 0.5
				var by := float(b["y"]) + float(b["size"]) * 0.5
				for adj in buildings:
					if adj["destroyed"] or adj == b or float(adj.get("burnT", 0.0)) > 0.0 or float(adj.get("quenchT", 0.0)) > 0.0:
						continue
					if adj["kind"] != "shivir" and adj["kind"] != "anna":
						continue
					if Vector2(float(adj["x"]) + float(adj["size"]) * 0.5 - bx, float(adj["y"]) + float(adj["size"]) * 0.5 - by).length() <= 4.2:
						adj["burnT"] = 3.2
	if stage != "battle":
		for at_var in allied_turrets:
			var at: Dictionary = at_var
			_tick_allied_flash(at, dt)
		return
	time_left = maxf(0.0, time_left - dt)
	if not rally_point.is_empty():
		rally_point["t"] = float(rally_point["t"]) - dt
		if float(rally_point["t"]) <= 0.0:
			rally_point = {}
	if focus_target_id >= 0:
		var focus_b = _find_building(focus_target_id)
		if focus_b == null or focus_b["destroyed"]:
			focus_target_id = -1
	if hero != null and float(hero["hp"]) > 0.0:
		hero["heroActiveT"] = maxf(0.0, float(hero.get("heroActiveT", 0.0)) - dt)
		hero["cloakedT"] = maxf(0.0, float(hero.get("cloakedT", 0.0)) - dt)
	_step_synergy_timers(dt)
	_step_bridges(dt)
	_step_zones(dt)
	_step_structures(dt)
	_step_defenses(dt)
	_step_allied_turrets(dt)
	# Counted down only after the towers have aimed, so the veil lasts its full time.
	mayavi_veil_t = maxf(0.0, mayavi_veil_t - dt)
	_step_commander(dt)
	_step_troops(dt)
	_step_shots(dt)
	_step_strikes(dt)
	_check_end()


# --- Named Synergy Pairs ------------------------------------------------------------------------

## Counts and calls out a synergy, unless it was called out moments ago. The payoff never depends on this.
func emit_synergy(id: String, x: float, y: float, value: Variant = null) -> bool:
	if float(synergy_cooldown.get(id, 0.0)) > 0.0:
		return false
	synergy_cooldown[id] = RaidModel.SYNERGY_CALLOUT_COOLDOWN
	var syn_stats: Dictionary = stats["synergies"]
	syn_stats[id] = int(syn_stats.get(id, 0)) + 1
	var ev := {"type": "synergy", "synergy": id, "x": x, "y": y}
	if value != null:
		ev["value"] = value
	events.append(ev)
	return true


func _step_synergy_timers(dt: float) -> void:
	for id in RaidModel.SYNERGY_ORDER:
		synergy_cooldown[id] = maxf(0.0, float(synergy_cooldown.get(id, 0.0)) - dt)
	for idx in range(fresh_breach.size()):
		if fresh_breach[idx] > 0.0:
			fresh_breach[idx] = maxf(0.0, fresh_breach[idx] - dt)


## Mantra-Agni: true when a standing, hexed Tapa-Stambha has this building's centre inside its ward (its own included).
func _in_hexed_ward(b: Dictionary) -> bool:
	var cx := float(b["x"]) + float(b["size"]) * 0.5
	var cy := float(b["y"]) + float(b["size"]) * 0.5
	for s in buildings:
		if s["destroyed"] or s["kind"] != "tapa_stambha" or float(s.get("hexT", 0.0)) <= 0.0:
			continue
		var dx := float(s["x"]) + float(s["size"]) * 0.5 - cx
		var dy := float(s["y"]) + float(s["size"]) * 0.5 - cy
		if sqrt(dx * dx + dy * dy) <= RaidModel.STAMBHA_RADIUS:
			return true
	return false


## Breach-Charge: runs down a troop's sprint, and starts it afresh while a rider is on a fresh Vanara breach.
func _step_breach_charge(t: Dictionary, dt: float) -> void:
	var cur := float(t.get("breachSprintT", 0.0))
	if cur > 0.0:
		cur = maxf(0.0, cur - dt)
		t["breachSprintT"] = cur
	if str(t["def"]["id"]) != "ashvarohi" or float(t["hp"]) <= 0.0:
		return
	var i := clampi(int(floor(float(t["x"]))), 0, RaidModel.GRID - 1)
	var j := clampi(int(floor(float(t["y"]))), 0, RaidModel.GRID - 1)
	if fresh_breach[j * RaidModel.GRID + i] <= 0.0:
		return
	if cur <= 0.0:
		emit_synergy("breach_charge", float(t["x"]), float(t["y"]))
	t["breachSprintT"] = RaidModel.SYNERGY_BREACH_SPRINT_DUR


## Speed multiplier from Breach-Charge.
func _sprint_mul(t: Dictionary) -> float:
	return RaidModel.SYNERGY_BREACH_SPRINT_MUL if float(t.get("breachSprintT", 0.0)) > 0.0 else 1.0


# --- Timber causeways (Setu-Bandha) -------------------------------------------------------------

## Sets timber causeways near a point alight, except those already burning, saved by Setu-Varuna, or under Varunastra's rain.
func ignite_bridges_in_radius(cx: float, cy: float, radius: float) -> void:
	var j0 := maxi(0, int(floor(cy - radius)))
	var j1 := mini(RaidModel.GRID - 1, int(floor(cy + radius)))
	var i0 := maxi(0, int(floor(cx - radius)))
	var i1 := mini(RaidModel.GRID - 1, int(floor(cx + radius)))
	for j in range(j0, j1 + 1):
		for i in range(i0, i1 + 1):
			var tx := float(i) + 0.5
			var ty := float(j) + 0.5
			var dx := tx - cx
			var dy := ty - cy
			if sqrt(dx * dx + dy * dy) > radius:
				continue
			var idx := j * RaidModel.GRID + i
			if int(terrain[idx]) != RaidModel.TERRAIN_BRIDGE or bridge_burn[idx] > 0.0 or bridge_saved[idx] == 1:
				continue
			var shielded_by_rain := false
			for z in zones:
				if z["spell"] == "varuna":
					var zdx := tx - float(z["x"])
					var zdy := ty - float(z["y"])
					if sqrt(zdx * zdx + zdy * zdy) <= float(z["radius"]):
						shielded_by_rain = true
						break
			if shielded_by_rain:
				continue
			bridge_burn[idx] = RaidModel.BRIDGE_BURN_DUR


## Setu-Varuna: puts out burning causeways near a point, makes them fireproof for the rest of the battle, and
## heals each troop on or beside them once.
func quench_bridges_in_radius(cx: float, cy: float, radius: float) -> void:
	var j0 := maxi(0, int(floor(cy - radius)))
	var j1 := mini(RaidModel.GRID - 1, int(floor(cy + radius)))
	var i0 := maxi(0, int(floor(cx - radius)))
	var i1 := mini(RaidModel.GRID - 1, int(floor(cx + radius)))
	var saved: Array[Vector2] = []
	for j in range(j0, j1 + 1):
		for i in range(i0, i1 + 1):
			var tx := float(i) + 0.5
			var ty := float(j) + 0.5
			var dx := tx - cx
			var dy := ty - cy
			if sqrt(dx * dx + dy * dy) <= radius:
				var idx := j * RaidModel.GRID + i
				if int(terrain[idx]) != RaidModel.TERRAIN_BRIDGE or bridge_burn[idx] <= 0.0:
					continue
				bridge_burn[idx] = 0.0
				bridge_saved[idx] = 1
				saved.append(Vector2(tx, ty))
	if saved.is_empty():
		return
	for t in troops:
		if float(t["hp"]) <= 0.0:
			continue
		var near_saved := false
		for s in saved:
			var tdx := float(t["x"]) - s.x
			var tdy := float(t["y"]) - s.y
			if sqrt(tdx * tdx + tdy * tdy) <= RaidModel.SYNERGY_SETU_VARUNA_HEAL_RADIUS:
				near_saved = true
				break
		if not near_saved:
			continue
		t["hp"] = minf(float(t["maxHp"]), float(t["hp"]) + RaidModel.SYNERGY_SETU_VARUNA_HEAL)
	var sx := 0.0
	var sy := 0.0
	for s in saved:
		sx += s.x
		sy += s.y
	sx /= float(saved.size())
	sy /= float(saved.size())
	emit_synergy("setu_varuna", sx, sy, saved.size())


## Burning causeways fall back into the moat when their time runs out.
func _step_bridges(dt: float) -> void:
	var changed := false
	for idx in range(bridge_burn.size()):
		if bridge_burn[idx] <= 0.0:
			continue
		var rem := bridge_burn[idx] - dt
		if rem > 0.0:
			bridge_burn[idx] = rem
			continue
		bridge_burn[idx] = 0.0
		if int(terrain[idx]) == RaidModel.TERRAIN_BRIDGE:
			terrain[idx] = RaidModel.TERRAIN_MOAT
			bridge_saved[idx] = 0
			changed = true
	if changed:
		terrain_ver += 1


## The moat tile nearest a point (ties: smallest row, then smallest column), or {} when none is left.
func _nearest_moat(x: float, y: float) -> Dictionary:
	var best_i := -1
	var best_j := -1
	var best_d := INF
	for j in range(RaidModel.GRID):
		for i in range(RaidModel.GRID):
			if int(terrain[j * RaidModel.GRID + i]) != RaidModel.TERRAIN_MOAT:
				continue
			var dx := float(i) + 0.5 - x
			var dy := float(j) + 0.5 - y
			var d := sqrt(dx * dx + dy * dy)
			if best_i < 0 or d < best_d:
				best_i = i
				best_j = j
				best_d = d
	if best_i < 0:
		return {}
	return {"i": best_i, "j": best_j, "d": best_d}


## Lays one causeway over moat tile (i, j): of the square patches that cover it, the one with the most
## water (ties: the patch starting at the tile itself). Only moat tiles turn to timber.
func _place_bridge(i: int, j: int) -> void:
	var sz := RaidModel.SETU_BRIDGE_SIZE
	var bx := 0
	var by := 0
	var tiles: Array[int] = []
	for dy in range(sz):
		for dx in range(sz):
			var ox := clampi(i - dx, 0, RaidModel.GRID - sz)
			var oy := clampi(j - dy, 0, RaidModel.GRID - sz)
			var found: Array[int] = []
			for y in range(oy, oy + sz):
				for x in range(ox, ox + sz):
					if int(terrain[y * RaidModel.GRID + x]) == RaidModel.TERRAIN_MOAT:
						found.append(y * RaidModel.GRID + x)
			if found.size() <= tiles.size():
				continue
			tiles = found
			bx = ox
			by = oy
	if tiles.is_empty():
		return
	for idx in tiles:
		terrain[idx] = RaidModel.TERRAIN_BRIDGE
		bridge_burn[idx] = 0.0
		bridge_saved[idx] = 0
	terrain_ver += 1
	events.append({
		"type": "terrain_bridge",
		"x": float(bx) + float(sz) * 0.5,
		"y": float(by) + float(sz) * 0.5,
		"kind": "setu",
		"value": tiles.size(),
	})


## Drops a builder's moat target and any half-built causeway.
func _clear_bridge_target(t: Dictionary) -> void:
	t["bridgeTargetX"] = -1
	t["bridgeTargetY"] = -1
	t["bridgeBuilding"] = false
	t["bridgeChannelT"] = 0.0
	t["wall"] = null
	t["path"] = []
	t["stall"] = 0.0
	t["stallD"] = INF


## One step of a Setu-Vanara's bridge work: walk to the nearest moat tile, then build at its edge.
## Returns false when no moat is left (or none can be reached for now), and the Setu-Vanara fights like any other troop.
func _step_bridge_builder(t: Dictionary, dt: float, boost: float, attack_speed: float) -> bool:
	t["bridgeRetryT"] = maxf(0.0, float(t.get("bridgeRetryT", 0.0)) - dt)
	var near: Dictionary = {} if float(t["bridgeRetryT"]) > 0.0 else _nearest_moat(float(t["x"]), float(t["y"]))
	if near.is_empty():
		if int(t.get("bridgeTargetX", -1)) >= 0:
			_clear_bridge_target(t)
		return false
	t["target"] = null  # the enemy waits: a new one is chosen when the bridge work is done
	t["attacking"] = false
	if float(t["hp"]) <= 0.0:
		return true
	var stunned := float(t.get("stunT", 0.0)) > 0.0
	var status_speed_mul := _tick_status(t, dt)
	if stunned:
		return true

	# Drop a target someone else has bridged, or one it was thrown clear of while building.
	var btx := int(t.get("bridgeTargetX", -1))
	var bty := int(t.get("bridgeTargetY", -1))
	if btx >= 0 and bty >= 0:
		var adx := float(btx) + 0.5 - float(t["x"])
		var ady := float(bty) + 0.5 - float(t["y"])
		var away := sqrt(adx * adx + ady * ady)
		var water := int(terrain[bty * RaidModel.GRID + btx]) == RaidModel.TERRAIN_MOAT
		if not water or (bool(t.get("bridgeBuilding", false)) and away > RaidModel.SETU_MOAT_REACH + RaidModel.SETU_CHANNEL_SLACK):
			_clear_bridge_target(t)
	if not bool(t.get("bridgeBuilding", false)) and float(near["d"]) <= RaidModel.SETU_MOAT_REACH:
		_clear_bridge_target(t)
		t["bridgeTargetX"] = int(near["i"])
		t["bridgeTargetY"] = int(near["j"])
		t["bridgeBuilding"] = true
	elif int(t.get("bridgeTargetX", -1)) < 0:
		t["bridgeTargetX"] = int(near["i"])
		t["bridgeTargetY"] = int(near["j"])
		t["repathIn"] = 0.0
	var i := int(t["bridgeTargetX"])
	var j := int(t["bridgeTargetY"])

	if bool(t.get("bridgeBuilding", false)):
		t["facing"] = 1 if ((float(i) + 0.5 - float(t["x"])) - (float(j) + 0.5 - float(t["y"]))) >= 0.0 else -1
		t["bridgeChannelT"] = float(t.get("bridgeChannelT", 0.0)) + dt
		if float(t["bridgeChannelT"]) >= RaidModel.SETU_CHANNEL_DUR:
			_place_bridge(i, j)
			_clear_bridge_target(t)
		return true

	if float(t["repathIn"]) <= 0.0:
		var route_res: Variant = _route(
			t,
			func(x: float, y: float) -> float:
				var rdx := float(i) + 0.5 - x
				var rdy := float(j) + 0.5 - y
				return sqrt(rdx * rdx + rdy * rdy),
			RaidModel.SETU_MOAT_REACH,
			-1
		)
		if route_res == null:
			_clear_bridge_target(t)
			t["bridgeRetryT"] = RaidModel.SETU_RETRY_DUR
			return false
		t["path"] = route_res
		t["wall"] = null
		t["repathIn"] = 1.5
		t["stall"] = 0.0
		t["stallD"] = INF
	if t["wall"] != null and t["wall"]["destroyed"]:
		t["wall"] = null
	var path: Array = t["path"]
	var nxt: Vector2 = path[0] if not path.is_empty() else Vector2(float(i) + 0.5, float(j) + 0.5)
	var wall_occ = t["wall"] if t["wall"] != null else building_at(nxt.x, nxt.y)
	if wall_occ == null:
		_walk_to(t, nxt, dt, boost, status_speed_mul)
	elif dist_to_building(float(t["x"]), float(t["y"]), wall_occ) <= troop_range(t) + float(t["def"]["radius"]):
		_strike(t, wall_occ, dt, boost, attack_speed)
	else:
		_close_in(t, wall_occ, dt, boost * status_speed_mul)
	return true


# ------------------------------------------------------------------------------------------------


func is_trigger_active() -> bool:
	var has_trigger := false
	for b_var in buildings:
		var b: Dictionary = b_var
		if str(b["kind"]) == "trigger_peetha":
			has_trigger = true
			if not bool(b["destroyed"]) and not bool(b.get("captured", false)):
				return true
	return not has_trigger


func _step_structures(dt: float) -> void:
	# Sankalpa Peetha trigger points: standing attacking troops capture them in TRIGGER_CAPTURE_SECONDS.
	for p in buildings:
		if p["destroyed"] or p["kind"] != "trigger_peetha" or p.get("captured", false):
			continue
		var px := float(p["x"]) + float(p["size"]) * 0.5
		var py := float(p["y"]) + float(p["size"]) * 0.5
		var contesting := false
		for t in troops:
			if float(t["hp"]) > 0.0 and Vector2(float(t["x"]) - px, float(t["y"]) - py).length() <= RaidModel.TRIGGER_CAPTURE_RADIUS:
				contesting = true
				break
		if contesting:
			p["captureProgress"] = float(p.get("captureProgress", 0.0)) + dt
			if float(p["captureProgress"]) >= RaidModel.TRIGGER_CAPTURE_SECONDS:
				p["captureProgress"] = RaidModel.TRIGGER_CAPTURE_SECONDS
				p["captured"] = true
				stats["peethaCaptured"] = true
				events.append({"type": "trigger_captured", "x": px, "y": py})
				add_raid_tapas(RaidModel.SYNERGY_SHUNYA_PEETHA_TAPAS, px, py)
				emit_synergy("shunya_peetha", px, py, RaidModel.SYNERGY_SHUNYA_PEETHA_TAPAS)
		else:
			p["captureProgress"] = maxf(0.0, float(p.get("captureProgress", 0.0)) - dt * 0.4)
	# Intact Mandirs heal damaged defenses and the Commander within MANDIR_HEAL_RADIUS (unless hexed).
	for m in buildings:
		if m["destroyed"] or m["kind"] != "mandir" or float(m.get("hexT", 0.0)) > 0.0:
			continue
		var mx := float(m["x"]) + float(m["size"]) * 0.5
		var my := float(m["y"]) + float(m["size"]) * 0.5
		for b in buildings:
			if b["destroyed"] or b["def"]["role"] != "defense" or float(b["hp"]) >= float(b["maxHp"]):
				continue
			var bx := float(b["x"]) + float(b["size"]) * 0.5
			var by := float(b["y"]) + float(b["size"]) * 0.5
			if Vector2(bx - mx, by - my).length() <= RaidModel.MANDIR_HEAL_RADIUS:
				b["hp"] = minf(float(b["maxHp"]), float(b["hp"]) + RaidModel.MANDIR_HEAL_RATE * 0.7 * dt)
		if not commander["dead"] and float(commander["hp"]) < float(commander["maxHp"]):
			if Vector2(float(commander["x"]) - mx, float(commander["y"]) - my).length() <= RaidModel.MANDIR_HEAL_RADIUS:
				commander["hp"] = minf(float(commander["maxHp"]), float(commander["hp"]) + RaidModel.MANDIR_HEAL_RATE * dt)


func _check_end() -> void:
	var out_of_army := troops_left() == 0 and troops.is_empty() and hero_deployed and spells_left() == 0
	var spells_pending := not allied_turrets.is_empty() or not zones.is_empty() or not shots.is_empty() or not strikes.is_empty()
	if percent >= 100 or time_left <= 0.0 or (out_of_army and not spells_pending):
		stage = "over"


func _step_zones(dt: float) -> void:
	for t in troops:
		t["boosted"] = false
		t["shielded"] = false
		t["fireWard"] = false
	for i in range(zones.size() - 1, -1, -1):
		var z: Dictionary = zones[i]
		z["t"] = float(z["t"]) + dt
		var zx := float(z["x"])
		var zy := float(z["y"])
		var rad := float(z["radius"])
		var dur := float(z["dur"])
		if z.get("enemyFire", false):
			ignite_bridges_in_radius(zx, zy, rad)
			for t in troops:
				if t["def"].get("flying", false) or t.get("fireWard", false):
					continue
				if Vector2(float(t["x"]) - zx, float(t["y"]) - zy).length() <= rad + float(t["def"]["radius"]):
					var tid_f: String = t["def"]["id"]
					var fmul := 0.6 if tid_f == "mahagaja" else (0.65 if tid_f == "narayani" else 1.0)
					_damage_troop(t, RaidModel.JWALA_FIRE_DPS * dt * fmul * tower_damage_mul(t))
		elif z["spell"] == "agneya":
			for b in buildings:
				if not b["destroyed"] and dist_to_building(zx, zy, b) <= rad:
					var wooden: bool = b["kind"] == "shivir" or b["kind"] == "anna"
					var mul := 0.4 if b["def"]["role"] == "wall" else (1.35 if wooden else 1.0)
					var hexed_ward := _in_hexed_ward(b)
					# The rate is fixed by the astra's full span, so a warded (shortened) fire deals only its share.
					damage_building(b, (RaidModel.AGNEYA_TOTAL / float(RaidModel.SPELLS["agneya"]["duration"])) * dt * mul * (RaidModel.SYNERGY_MANTRA_AGNI_MUL if hexed_ward else 1.0))
					if hexed_ward:
						emit_synergy("mantra_agni", zx, zy)
					if wooden and not b["destroyed"] and float(b.get("quenchT", 0.0)) <= 0.0:
						b["burnT"] = maxf(float(b.get("burnT", 0.0)), 4.0)
		elif z["spell"] == "sammohana":
			# The mist holds sleepers only while it lasts and only where it lies.
			for b in buildings:
				if not b["destroyed"] and b["def"]["role"] == "defense" and dist_to_building(zx, zy, b) <= rad:
					b["sleepT"] = maxf(float(b.get("sleepT", 0.0)), 0.35)
			if not commander["dead"] and Vector2(float(commander["x"]) - zx, float(commander["y"]) - zy).length() <= rad:
				commander["sleepT"] = maxf(float(commander.get("sleepT", 0.0)), 0.35)
		elif z["spell"] == "kavacha":
			for t in troops:
				if Vector2(float(t["x"]) - zx, float(t["y"]) - zy).length() <= rad:
					t["shielded"] = true
					t["stunT"] = 0.0
					t["rootT"] = 0.0
					t["slowT"] = 0.0
		elif z["spell"] == "vayavya" or z["spell"] == "varuna":
			if z["spell"] == "varuna":
				quench_bridges_in_radius(zx, zy, rad)
				for b in buildings:
					if not b["destroyed"] and float(b.get("burnT", 0.0)) > 0.0 and dist_to_building(zx, zy, b) <= rad:
						b["burnT"] = 0.0
			for t in troops:
				var dx := float(t["x"]) - zx
				var dy := float(t["y"]) - zy
				if sqrt(dx * dx + dy * dy) > rad:
					continue
				if z["spell"] == "vayavya":
					t["boosted"] = true
				else:
					t["fireWard"] = true
					t["hp"] = minf(float(t["maxHp"]), float(t["hp"]) + RaidModel.VARUNA_HEAL_PER_SEC * dt)
		if float(z["t"]) >= dur:
			zones.remove_at(i)


func _step_defenses(dt: float) -> void:
	var level := RaidModel.defense_damage_mul(float(plan["level"]))
	var range_mul := 1.15 if plan.get("archetype", "") == "giri" else 1.0
	var trigger_live := is_trigger_active()
	for b in buildings:
		if b["destroyed"] or b["def"]["role"] != "defense" or float(b["def"].get("damage", 0.0)) <= 0.0:
			continue
		if float(b.get("sleepT", 0.0)) > 0.0 or float(b.get("quenchT", 0.0)) > 0.0:
			continue
		var def: Dictionary = b["def"]
		var cx := float(b["x"]) + float(b["size"]) * 0.5
		var cy := float(b["y"]) + float(b["size"]) * 0.5
		var kind: String = b["kind"]
		var cd_rate := 0.65 if float(b.get("hexT", 0.0)) > 0.0 else 1.0
		if kind == "astra_turret":
			if not trigger_live or (troops.is_empty() and allied_turrets.is_empty()):
				continue
			b["cd"] = float(b["cd"]) - dt * cd_rate
			if float(b["cd"]) > 0.0:
				continue
			var best_t: Variant = null
			var best_score := -1
			var splash_r := float(def.get("splash", 2.0))
			var crowd: Array = []
			crowd.append_array(troops)
			crowd.append_array(allied_turrets)
			var in_sight: Array = []
			for cand_t_var in troops:
				var cand_t: Dictionary = cand_t_var
				if not is_stealthed_from_towers(cand_t):
					in_sight.append(cand_t)
			in_sight.append_array(allied_turrets)
			for cand_var in in_sight:
				var cand: Dictionary = cand_var
				var score := 0
				for other_var in crowd:
					var other: Dictionary = other_var
					var odx: float = float(other["x"]) - float(cand["x"])
					var ody: float = float(other["y"]) - float(cand["y"])
					if sqrt(odx * odx + ody * ody) <= splash_r:
						score += 1
				if score > best_score:
					best_score = score
					best_t = cand
			if best_t == null:
				b["cd"] = 0.0  # everyone is hidden: hold the astra until someone shows
				continue
			b["cd"] = float(def.get("interval", RaidModel.ASTRA_TURRET_INTERVAL))
			b["sinceShot"] = 0.0
			var tx := float(best_t["x"])
			var ty := float(best_t["y"])
			var astra: String = str(b.get("turretAstra", "agni"))
			var dmg := float(def.get("damage", 22.0)) * level
			for tr in troops:
				if Vector2(float(tr["x"]) - tx, float(tr["y"]) - ty).length() <= splash_r + float(tr["def"]["radius"]):
					_damage_troop(tr, dmg * tower_damage_mul(tr))
					if astra == "vajra" or astra == "parvata":
						tr["stunT"] = maxf(float(tr.get("stunT", 0.0)), 1.6)
					elif astra == "naga_pasha":
						tr["rootT"] = maxf(float(tr.get("rootT", 0.0)), 2.6)
					elif astra == "soma_freeze":
						tr["slowT"] = maxf(float(tr.get("slowT", 0.0)), 3.5)
			_damage_allied_turrets_around(tx, ty, splash_r, dmg)
			events.append({"type": "turret_astra", "x": tx, "y": ty, "kind": astra})
			continue
		if kind == "vayu_stambha":
			var v_range := float(def.get("range", 5.2)) * range_mul
			var pick: Variant = null
			var pick_score := INF
			for t in troops:
				if is_stealthed_from_towers(t):
					continue
				var td := Vector2(float(t["x"]) - cx, float(t["y"]) - cy).length()
				if td > v_range:
					continue
				var pri := 0.45 if t["def"].get("flying", false) else (0.7 if t["def"]["id"] == "ashvarohi" else 1.0)
				if td * pri < pick_score:
					pick_score = td * pri
					pick = t
			for at_var in allied_turrets:
				var at: Dictionary = at_var
				var adx: float = float(at["x"]) - cx
				var ady: float = float(at["y"]) - cy
				var ad: float = sqrt(adx * adx + ady * ady)
				if ad <= v_range and ad < pick_score:
					pick_score = ad
					pick = at
			if pick == null:
				b["cd"] = maxf(0.0, float(b["cd"]) - dt * cd_rate)
				continue
			b["aim"] = atan2(float(pick["y"]) - cy, float(pick["x"]) - cx)
			b["cd"] = float(b["cd"]) - dt * cd_rate
			if float(b["cd"]) > 0.0:
				continue
			b["cd"] = float(def.get("interval", 3.6))
			b["sinceShot"] = 0.0
			var vdmg := float(def.get("damage", 8.0)) * level
			_damage_allied_turrets_around(float(pick["x"]), float(pick["y"]), VAYU_GUST_RADIUS, vdmg)
			for tr in troops:
				if Vector2(float(tr["x"]) - float(pick["x"]), float(tr["y"]) - float(pick["y"])).length() <= VAYU_GUST_RADIUS + float(tr["def"]["radius"]):
					_damage_troop(tr, vdmg * tower_damage_mul(tr))
					var gx := float(tr["x"]) - cx
					var gy := float(tr["y"]) - cy
					var gd := maxf(0.001, sqrt(gx * gx + gy * gy))
					var push := RaidModel.VAYU_GUST_PUSH * (0.35 if tr["def"]["id"] == "mahagaja" else 1.0) * knockback_mul()
					var nx := clampf(float(tr["x"]) + (gx / gd) * push, 0.4, float(RaidModel.GRID) - 0.4)
					var ny := clampf(float(tr["y"]) + (gy / gd) * push, 0.4, float(RaidModel.GRID) - 0.4)
					if tr["def"].get("flying", false) or building_at(nx, ny) == null:
						tr["x"] = nx
						tr["y"] = ny
			events.append({"type": "vayu_gust", "x": float(pick["x"]), "y": float(pick["y"]), "kind": kind})
			continue
		var durg_range_mul := (1.0 + float(plan["chapter"]) * 0.04) if kind == "sahasra_burj" else 1.0
		var max_r := float(def.get("range", 0.0)) * range_mul * durg_range_mul
		var min_r := float(def.get("minRange", 0.0))
		var hits_air: bool = def.get("airTarget", false)
		var in_range: Array = []
		var best: Dictionary = {}
		var best_d := max_r
		for t in troops:
			if is_stealthed_from_towers(t):
				continue
			if t["def"].get("flying", false) and not hits_air:
				continue
			var dx := float(t["x"]) - cx
			var dy := float(t["y"]) - cy
			var d := sqrt(dx * dx + dy * dy)
			if d <= max_r and d >= min_r:
				var mark: Dictionary = {"x": float(t["x"]), "y": float(t["y"]), "troopId": int(t["id"]), "allied_turret_id": -1}
				in_range.append(mark)
				if d <= best_d:
					best_d = d
					best = mark
		for at_var in allied_turrets:
			var at: Dictionary = at_var
			var adx: float = float(at["x"]) - cx
			var ady: float = float(at["y"]) - cy
			var ad: float = sqrt(adx * adx + ady * ady)
			if ad > max_r or ad < min_r:
				continue
			var amark: Dictionary = {"x": float(at["x"]), "y": float(at["y"]), "troopId": -1, "allied_turret_id": int(at["id"])}
			in_range.append(amark)
			if best.is_empty() or ad < best_d:
				best_d = ad
				best = amark
		if best.is_empty():
			b["cd"] = maxf(0.0, float(b["cd"]) - dt)
			continue
		b["aim"] = _turn_toward(float(b["aim"]), atan2(float(best["y"]) - cy, float(best["x"]) - cx), dt * 6.0)
		b["cd"] = float(b["cd"]) - dt * cd_rate
		if float(b["cd"]) > 0.0:
			continue
		b["cd"] = float(def.get("interval", 1.0))
		b["sinceShot"] = 0.0
		var dmg := float(def.get("damage", 0.0)) * level
		if kind == "sahasra_burj":
			var count := int(def.get("volleyCount", 10))
			for k in range(count):
				var tgt: Dictionary = in_range[k % in_range.size()]
				var td := Vector2(float(tgt["x"]) - cx, float(tgt["y"]) - cy).length()
				var sid_v := _next_id
				_next_id += 1
				shots.append({
					"id": sid_v, "kind": "arrow", "x0": cx, "y0": cy - 0.35,
					"x1": float(tgt["x"]), "y1": float(tgt["y"]), "t": 0.0,
					"dur": maxf(0.18, td / 13.5), "arc": 0.95 + float(k % 3) * 0.14,
					"damage": dmg, "splash": 0.0,
					"troopId": int(tgt["troopId"]),
					"allied_turret_id": int(tgt["allied_turret_id"]),
					"buildingId": -1,
				})
			events.append({"type": "volley10", "x": cx, "y": cy, "kind": kind})
			continue
		var fly: Dictionary = _tower_shot(kind, best_d)
		var sid := _next_id
		_next_id += 1
		shots.append({
			"id": sid,
			"kind": str(fly["kind"]),
			"x0": cx,
			"y0": cy - float(fly["lift"]),
			"x1": float(best["x"]),
			"y1": float(best["y"]),
			"t": 0.0,
			"dur": float(fly["dur"]),
			"arc": float(fly["arc"]),
			"damage": dmg,
			"splash": float(def.get("splash", 0.0)),
			"troopId": int(best["troopId"]) if kind == "dhanush_burj" else -1,
			"allied_turret_id": int(best["allied_turret_id"]),
			"buildingId": -1,
		})
		events.append({"type": "shot", "x": cx, "y": cy, "kind": kind})


# --- Phantom turrets (Pratibimba Astra) ---------------------------------------------------------

func _tick_allied_flash(at: Dictionary, dt: float) -> void:
	at["hit_flash"] = maxf(0.0, float(at["hit_flash"]) - dt * 5.0)
	at["since_shot"] = float(at["since_shot"]) + dt


func _remove_allied_turret(at: Dictionary) -> void:
	var idx: int = allied_turrets.find(at)
	if idx < 0:
		return
	allied_turrets.remove_at(idx)
	events.append({"type": "pratibimba_expire", "x": float(at["x"]), "y": float(at["y"]), "kind": str(at["kind"])})


## Hurts a phantom turret; it shatters at once when its hit points run out.
func damage_allied_turret(at: Dictionary, amount: float) -> void:
	if float(at["hp"]) <= 0.0 or amount <= 0.0:
		return
	at["hp"] = maxf(0.0, float(at["hp"]) - amount)
	at["hit_flash"] = 1.0
	if float(at["hp"]) <= 0.0:
		_remove_allied_turret(at)


func _damage_allied_turrets_around(x: float, y: float, radius: float, amount: float) -> void:
	for at_var in allied_turrets.duplicate():
		var at: Dictionary = at_var
		var dx: float = float(at["x"]) - x
		var dy: float = float(at["y"]) - y
		if sqrt(dx * dx + dy * dy) <= radius + ALLIED_TURRET_RADIUS:
			damage_allied_turret(at, amount)


func _find_allied_turret(aid: int) -> Variant:
	for at_var in allied_turrets:
		var at: Dictionary = at_var
		if int(at["id"]) == aid:
			return at
	return null


## Everything a phantom turret may fire at, nearest first (ties: lowest building id, the commander last).
## Walls count only when nothing else is in range.
func _allied_targets(at: Dictionary, min_range: float, max_range: float) -> Array:
	var ax: float = float(at["x"])
	var ay: float = float(at["y"])
	var found: Array = []
	var walls: Array = []
	for b_var in buildings:
		var b: Dictionary = b_var
		if bool(b["destroyed"]):
			continue
		var d: float = dist_to_building(ax, ay, b)
		if d < min_range or d > max_range:
			continue
		var entry: Dictionary = {
			"x": float(b["x"]) + float(b["size"]) * 0.5,
			"y": float(b["y"]) + float(b["size"]) * 0.5,
			"d": d,
			"building": b,
		}
		if str(b["def"]["role"]) == "wall":
			walls.append(entry)
		else:
			found.append(entry)
	var c: Dictionary = commander
	if not bool(c["dead"]):
		var cdx: float = float(c["x"]) - ax
		var cdy: float = float(c["y"]) - ay
		var cd_val: float = sqrt(cdx * cdx + cdy * cdy)
		if cd_val >= min_range and cd_val <= max_range:
			found.append({"x": float(c["x"]), "y": float(c["y"]), "d": cd_val, "building": {}})
	var pool: Array = found if not found.is_empty() else walls
	pool.sort_custom(func(p: Dictionary, q: Dictionary) -> bool:
		var dp: float = float(p["d"])
		var dq: float = float(q["d"])
		if dp != dq:
			return dp < dq
		var pb: Dictionary = p["building"]
		var qb: Dictionary = q["building"]
		var pid: float = float(int(pb["id"])) if not pb.is_empty() else INF
		var qid: float = float(int(qb["id"])) if not qb.is_empty() else INF
		return pid < qid
	)
	return pool


## Damages every building, and the commander, around a point. Returns true if the commander was in it.
func _allied_blast(x: float, y: float, radius: float, commander_pad: float, damage: float, ignite: bool = false) -> bool:
	for b_var in buildings:
		var b: Dictionary = b_var
		if bool(b["destroyed"]) or dist_to_building(x, y, b) > radius:
			continue
		damage_building(b, damage)
		if ignite and not bool(b["destroyed"]) and float(b.get("quenchT", 0.0)) <= 0.0:
			b["burnT"] = maxf(float(b.get("burnT", 0.0)), RaidModel.JWALA_FIRE_SECONDS)
	var c: Dictionary = commander
	if bool(c["dead"]):
		return false
	var dx: float = float(c["x"]) - x
	var dy: float = float(c["y"]) - y
	if sqrt(dx * dx + dy * dy) > radius + commander_pad:
		return false
	damage_commander(damage)
	return true


func _step_allied_turrets(dt: float) -> void:
	var range_mul: float = 1.15 if str(plan.get("archetype", "")) == "giri" else 1.0
	for at_var in allied_turrets.duplicate():
		var at: Dictionary = at_var
		at["t"] = float(at["t"]) + dt
		_tick_allied_flash(at, dt)
		if float(at["hp"]) <= 0.0 or float(at["t"]) >= float(at["dur"]):
			_remove_allied_turret(at)
			continue
		var kind: String = str(at["kind"])
		var def: Dictionary = at["def"]
		var durg_range_boost: float = (1.0 + float(plan["chapter"]) * 0.04) if kind == "sahasra_burj" else 1.0
		var max_range: float = INF if kind == "astra_turret" else float(def.get("range", 7.0)) * range_mul * durg_range_boost
		var targets: Array = _allied_targets(at, float(def.get("minRange", 0.0)), max_range)
		if targets.is_empty():
			at["cd"] = maxf(0.0, float(at["cd"]) - dt)
			continue
		var tgt0: Dictionary = targets[0]
		at["aim"] = _turn_toward(float(at["aim"]), atan2(float(tgt0["y"]) - float(at["y"]), float(tgt0["x"]) - float(at["x"])), dt * 6.0)
		at["cd"] = float(at["cd"]) - dt
		if float(at["cd"]) > 0.0:
			continue
		at["cd"] = float(def.get("interval", 1.0))
		at["since_shot"] = 0.0
		_fire_allied_turret(at, targets)


## Looses one phantom turret's attack at `targets[0]` (a Sahasra volley fans over them all).
func _fire_allied_turret(at: Dictionary, targets: Array) -> void:
	var tgt: Dictionary = targets[0]
	var kind: String = str(at["kind"])
	var def: Dictionary = at["def"]
	var ax: float = float(at["x"])
	var ay: float = float(at["y"])
	var tx: float = float(tgt["x"])
	var ty: float = float(tgt["y"])
	var dmg: float = float(def.get("damage", 0.0)) * RaidModel.defense_damage_mul(float(plan["level"]))
	var c: Dictionary = commander

	if kind == "astra_turret":
		var astra: String = str(at.get("turret_astra", ""))
		if astra == "":
			astra = RaidModel.turret_astra_for(int(plan["chapter"]))
		var hit_cmd: bool = _allied_blast(tx, ty, float(def.get("splash", 2.2)), 0.0, dmg)
		if hit_cmd and not bool(c["dead"]) and astra == "vajra":
			c["sleepT"] = maxf(float(c.get("sleepT", 0.0)), 1.4)
		events.append({"type": "turret_astra", "x": tx, "y": ty, "kind": astra, "allied": true})
		return

	if kind == "vayu_stambha":
		var hit_cmd_v: bool = _allied_blast(tx, ty, VAYU_GUST_RADIUS, 0.0, dmg)
		if hit_cmd_v and not bool(c["dead"]):
			var gx: float = float(c["x"]) - ax
			var gy: float = float(c["y"]) - ay
			var gd: float = sqrt(gx * gx + gy * gy)
			if gd == 0.0:
				gd = 1.0
			var nx: float = clampf(float(c["x"]) + (gx / gd) * RaidModel.VAYU_GUST_PUSH, 0.4, float(RaidModel.GRID) - 0.4)
			var ny: float = clampf(float(c["y"]) + (gy / gd) * RaidModel.VAYU_GUST_PUSH, 0.4, float(RaidModel.GRID) - 0.4)
			if building_at(nx, ny) == null:
				c["x"] = nx
				c["y"] = ny
		events.append({"type": "vayu_gust", "x": tx, "y": ty, "kind": kind, "allied": true})
		return

	var volley: int = int(def.get("volleyCount", 1))
	if volley > 1:
		for vi in range(volley):
			var v: Dictionary = targets[vi % targets.size()]
			var vx: float = float(v["x"])
			var vy: float = float(v["y"])
			var vb: Dictionary = v["building"]
			var vd: float = sqrt((vx - ax) * (vx - ax) + (vy - ay) * (vy - ay))
			var sid_v: int = _next_id
			_next_id += 1
			shots.append({
				"id": sid_v, "kind": "arrow", "x0": ax, "y0": ay - 0.9, "x1": vx, "y1": vy, "t": 0.0,
				"dur": maxf(0.18, vd / 13.0) + float(vi % 3) * 0.03,
				"arc": 0.75 + float(vi % 4) * 0.12,
				"damage": dmg, "splash": 0.0, "troopId": -1,
				"buildingId": int(vb["id"]) if not vb.is_empty() else -1,
				"atCommander": vb.is_empty(),
				"allied": true,
			})
		events.append({"type": "volley10", "x": ax, "y": ay, "kind": kind, "allied": true})
		return

	var td: float = sqrt((tx - ax) * (tx - ax) + (ty - ay) * (ty - ay))
	var fly: Dictionary = _tower_shot(kind, td)
	var tb: Dictionary = tgt["building"]
	var sid: int = _next_id
	_next_id += 1
	shots.append({
		"id": sid, "kind": str(fly["kind"]), "x0": ax, "y0": ay - float(fly["lift"]), "x1": tx, "y1": ty, "t": 0.0,
		"dur": float(fly["dur"]), "arc": float(fly["arc"]),
		"damage": dmg, "splash": float(def.get("splash", 0.0)), "troopId": -1,
		"buildingId": int(tb["id"]) if not tb.is_empty() else -1,
		"atCommander": tb.is_empty(),
		"allied": true,
	})
	events.append({"type": "shot", "x": ax, "y": ay, "kind": kind, "allied": true})


func _land_allied_shot(s: Dictionary) -> void:
	var sx1: float = float(s["x1"])
	var sy1: float = float(s["y1"])
	var splash: float = float(s["splash"])
	var dmg: float = float(s["damage"])
	if splash > 0.0:
		_allied_blast(sx1, sy1, splash, 0.5, dmg, str(s["kind"]) == "jwala_ball")
	elif bool(s.get("atCommander", false)):
		damage_commander(dmg)
	else:
		var b_var: Variant = _find_building(int(s["buildingId"]))
		if b_var != null:
			var b: Dictionary = b_var
			damage_building(b, dmg)
	events.append({"type": "hit", "x": sx1, "y": sy1, "kind": str(s["kind"]), "allied": true})


func _step_commander(dt: float) -> void:
	var c := commander
	c["hitFlash"] = maxf(0.0, float(c["hitFlash"]) - dt * 5.0)
	c["sinceBlow"] = float(c["sinceBlow"]) + dt
	c["sinceAbility"] = float(c["sinceAbility"]) + dt
	if c["dead"]:
		return
	c["sleepT"] = maxf(0.0, float(c.get("sleepT", 0.0)) - dt)
	if float(c["sleepT"]) > 0.0:
		c["attacking"] = false
		return
	var def: Dictionary = c["def"]
	c["rageT"] = maxf(0.0, float(c["rageT"]) - dt)
	var fury := RaidModel.RAGE_SPEED if float(c["rageT"]) > 0.0 else 1.0
	var cx := float(c["x"])
	var cy := float(c["y"])
	var hx := float(c["homeX"])
	var hy := float(c["homeY"])
	if c["target"] != null and (float(c["target"]["hp"]) <= 0.0 or not troops.has(c["target"])):
		c["target"] = null
	if c["target"] == null or Vector2(float(c["target"]["x"]) - hx, float(c["target"]["y"]) - hy).length() > RaidModel.COMMANDER_LEASH:
		c["target"] = null
		var best_d := INF
		for t in troops:
			if float(t["spawnT"]) < 0.35 or float(t.get("cloakedT", 0.0)) > 0.0:
				continue
			var from_home := Vector2(float(t["x"]) - hx, float(t["y"]) - hy).length()
			var from_him := Vector2(float(t["x"]) - cx, float(t["y"]) - cy).length()
			if from_home > RaidModel.COMMANDER_GUARD and from_him > 2.0:
				continue
			if from_him < best_d:
				best_d = from_him
				c["target"] = t
	var tg = c["target"]
	if tg == null:
		c["attacking"] = false
		c["abilityCd"] = maxf(float(c["abilityCd"]), 2.0)
		_walk_commander(hx, hy, 0.1, dt, fury)
		return
	c["abilityCd"] = float(c["abilityCd"]) - dt
	var tx := float(tg["x"])
	var ty := float(tg["y"])
	var d := Vector2(tx - cx, ty - cy).length()
	var lvl := float(plan["level"])
	if def["ability"] == "rage" and not c["raged"] and float(c["hp"]) < float(c["maxHp"]) * 0.5:
		c["raged"] = true
		c["rageT"] = RaidModel.RAGE_SECONDS
		c["hp"] = minf(float(c["maxHp"]), float(c["hp"]) + float(c["maxHp"]) * RaidModel.RAGE_HEAL)
		c["sinceAbility"] = 0.0
		events.append({"type": "cmd_ability", "x": cx, "y": cy, "kind": "rage"})
	if float(c["abilityCd"]) <= 0.0 and def["ability"] != "rage":
		c["abilityCd"] = RaidModel.COMMANDER_ABILITY_CD
		c["sinceAbility"] = 0.0
		if def["ability"] == "volley":
			var sid := _next_id
			_next_id += 1
			strikes.append({"id": sid, "x": tx, "y": ty, "t": 0.0, "delay": 0.9, "radius": RaidModel.VOLLEY_RADIUS, "damage": RaidModel.VOLLEY_DAMAGE * lvl})
			events.append({"type": "cmd_ability", "x": tx, "y": ty, "kind": "volley"})
		else:
			for tr in troops:
				if Vector2(float(tr["x"]) - cx, float(tr["y"]) - cy).length() <= RaidModel.QUAKE_RADIUS + float(tr["def"]["radius"]):
					_damage_troop(tr, RaidModel.QUAKE_DAMAGE * lvl)
			events.append({"type": "cmd_ability", "x": cx, "y": cy, "kind": "quake"})
	if d <= float(def["range"]) + float(def["radius"]) + float(tg["def"]["radius"]):
		c["attacking"] = true
		c["facing"] = 1 if (tx - cx - (ty - cy)) >= 0.0 else -1
		c["cd"] = float(c["cd"]) - dt * fury
		if float(c["cd"]) <= 0.0:
			c["cd"] = float(def["interval"])
			c["sinceBlow"] = 0.0
			var dmg := float(def["damage"]) * lvl
			if def["style"] == "bow":
				var sid2 := _next_id
				_next_id += 1
				shots.append({
					"id": sid2, "kind": "arrow", "x0": cx, "y0": cy - 0.3, "x1": tx, "y1": ty, "t": 0.0,
					"dur": maxf(0.18, d / 12.0), "arc": 0.8, "damage": dmg, "splash": 0.0, "troopId": int(tg["id"]), "buildingId": -1,
					"fromCommander": true,
				})
				events.append({"type": "shot", "x": cx, "y": cy, "kind": "dhanush_burj"})
			else:
				_damage_troop(tg, dmg)
				events.append({"type": "cmd_blow", "x": tx, "y": ty, "kind": def["style"]})
		return
	c["attacking"] = false
	_walk_commander(tx, ty, 0.0, dt, fury)


## Moves the commander straight toward a point; he knows the fort's passages, so walls do not stop him.
func _walk_commander(x: float, y: float, stop_at: float, dt: float, fury: float) -> void:
	var c := commander
	var dx := x - float(c["x"])
	var dy := y - float(c["y"])
	var d := sqrt(dx * dx + dy * dy)
	if d <= stop_at:
		return
	var sp := minf(d, float(c["def"]["speed"]) * fury * dt)
	c["x"] = float(c["x"]) + (dx / d) * sp
	c["y"] = float(c["y"]) + (dy / d) * sp
	if absf(dx - dy) > 0.01:
		c["facing"] = 1 if (dx - dy) > 0.0 else -1
	c["walkPhase"] = float(c["walkPhase"]) + dt * (6.0 + float(c["def"]["speed"]) * 2.5) * fury


func _step_strikes(dt: float) -> void:
	for i in range(strikes.size() - 1, -1, -1):
		var s: Dictionary = strikes[i]
		s["t"] = float(s["t"]) + dt
		if float(s["t"]) < float(s["delay"]):
			continue
		strikes.remove_at(i)
		for tr in troops:
			if Vector2(float(tr["x"]) - float(s["x"]), float(tr["y"]) - float(s["y"])).length() <= float(s["radius"]) + float(tr["def"]["radius"]):
				_damage_troop(tr, float(s["damage"]))
		events.append({"type": "volley_land", "x": float(s["x"]), "y": float(s["y"])})


## Can this troop strike the commander from where it stands? Rock-breakers ignore him.
func _reaches_commander(t: Dictionary) -> bool:
	var c := commander
	if c["dead"] or float(t["def"].get("burst", 0.0)) > 0.0:
		return false
	var d := Vector2(float(c["x"]) - float(t["x"]), float(c["y"]) - float(t["y"])).length()
	return d <= troop_range(t) + float(t["def"]["radius"]) + float(c["def"]["radius"])


func damage_commander(amount: float) -> void:
	var c := commander
	if c["dead"] or amount <= 0.0:
		return
	c["hp"] = maxf(0.0, float(c["hp"]) - amount)
	c["hitFlash"] = 1.0
	if float(c["hp"]) > 0.0:
		return
	c["dead"] = true
	c["target"] = null
	c["attacking"] = false
	var bounty := RaidModel.commander_bounty(int(plan["chapter"]))
	gold += float(bounty)
	grain += float(bounty)
	events.append({"type": "cmd_fall", "x": float(c["x"]), "y": float(c["y"]), "value": bounty})


func _candidates(def: Dictionary) -> Array:
	var alive: Array = []
	for b in buildings:
		if not b["destroyed"]:
			alive.append(b)
	var fav: String = def["favourite"]
	var pool: Array = []
	if def.get("flying", false):
		for b in alive:
			if b["kind"] == "dhanush_burj" or b["kind"] == "sahasra_burj" or b["kind"] == "astra_turret" or b["kind"] == "vayu_stambha":
				pool.append(b)
		if not pool.is_empty():
			return pool
	if def["id"] == "mantrika":
		for b in alive:
			if b["kind"] == "tapa_stambha" or b["kind"] == "mandir":
				pool.append(b)
		if not pool.is_empty():
			return pool
	if fav == "defense":
		for b in alive:
			if b["def"]["role"] == "defense":
				pool.append(b)
	elif fav == "resource":
		for b in alive:
			if b["def"]["role"] == "resource":
				pool.append(b)
	elif fav == "wall":
		for b in alive:
			if b["def"]["role"] == "wall":
				pool.append(b)
	if pool.is_empty():
		for b in alive:
			if b["def"]["role"] != "wall":
				pool.append(b)
	return pool


func _choose_target(t: Dictionary) -> void:
	var tx := float(t["x"])
	var ty := float(t["y"])
	var best: Variant = null
	if focus_target_id >= 0:
		var fb = _find_building(focus_target_id)
		if fb != null and not fb["destroyed"] and dist_to_building(tx, ty, fb) <= focus_radius():
			best = fb
		elif fb == null or fb["destroyed"]:
			focus_target_id = -1
	if best == null:
		var ref_x := float(rally_point["x"]) if not rally_point.is_empty() else tx
		var ref_y := float(rally_point["y"]) if not rally_point.is_empty() else ty
		var best_d := INF
		for b in _candidates(t["def"]):
			var d := dist_to_building(ref_x, ref_y, b)
			if d < best_d:
				best_d = d
				best = b
	t["target"] = best
	t["wall"] = null
	t["path"] = [] if t["def"].get("flying", false) else (find_path(t, best) if best != null else [])
	t["repathIn"] = 1.5


## A* over tiles from troop to any tile within reach of `goal`. Walls cost WALL_DETOUR (9) tiles.
func find_path(t: Dictionary, goal: Dictionary) -> Array:
	var def: Dictionary = t["def"]
	var reach := troop_range(t) + float(def["radius"]) - 0.05
	var res: Variant = _route(t, func(x: float, y: float) -> float: return dist_to_building(x, y, goal), reach, int(goal["id"]))
	return res if res != null else []


## The search behind find_path: tiles from the troop to the first one whose centre is within `reach`
## by `dist_fn`, walking into no building but walls and `goal_id` (-1 for none). Empty when the troop's
## own tile will do, null when there is no way.
func _route(t: Dictionary, dist_fn: Callable, reach: float, goal_id: int) -> Variant:
	var def: Dictionary = t["def"]
	var sx := clampi(int(floor(float(t["x"]))), 0, RaidModel.GRID - 1)
	var sy := clampi(int(floor(float(t["y"]))), 0, RaidModel.GRID - 1)
	var n := RaidModel.GRID * RaidModel.GRID
	var g := PackedFloat32Array()
	g.resize(n)
	g.fill(INF)
	var came := PackedInt32Array()
	came.resize(n)
	came.fill(-1)
	var closed := PackedByteArray()
	closed.resize(n)
	closed.fill(0)
	var open: Array[int] = []
	var start := sy * RaidModel.GRID + sx
	g[start] = 0.0
	open.append(start)
	var walls_are_target: bool = def["favourite"] == "wall"
	var found := -1
	while not open.is_empty():
		var bi := 0
		var bf := INF
		for k in range(open.size()):
			var idx := open[k]
			var hx := float(idx % RaidModel.GRID) + 0.5
			var hy := float(idx / RaidModel.GRID) + 0.5
			var f := g[idx] + maxf(0.0, float(dist_fn.call(hx, hy)) - reach)
			if f < bf:
				bf = f
				bi = k
		var cur := open[bi]
		open[bi] = open[open.size() - 1]
		open.pop_back()
		if closed[cur] != 0:
			continue
		closed[cur] = 1
		var cx := cur % RaidModel.GRID
		var cy := cur / RaidModel.GRID
		if float(dist_fn.call(float(cx) + 0.5, float(cy) + 0.5)) <= reach:
			found = cur
			break
		for dx in range(-1, 2):
			for dy in range(-1, 2):
				if dx == 0 and dy == 0:
					continue
				var nx := cx + dx
				var ny := cy + dy
				if nx < 0 or ny < 0 or nx >= RaidModel.GRID or ny >= RaidModel.GRID:
					continue
				var ni := ny * RaidModel.GRID + nx
				if closed[ni] != 0:
					continue
				var occ = _cells[ni]
				var step_cost := (1.414 if (dx != 0 and dy != 0) else 1.0) / troop_terrain_speed(t, int(terrain[ni]))
				if occ != null and int(occ["id"]) != goal_id:
					if occ["def"]["role"] != "wall":
						continue
					if dx != 0 and dy != 0:
						continue
					step_cost += 0.0 if walls_are_target else WALL_DETOUR
				if dx != 0 and dy != 0:
					if _cells[cy * RaidModel.GRID + nx] != null or _cells[ny * RaidModel.GRID + cx] != null:
						continue
				var ng := g[cur] + step_cost
				if ng < g[ni]:
					g[ni] = ng
					came[ni] = cur
					open.append(ni)
	if found < 0:
		return null
	var out: Array = []
	var c := found
	while c != -1 and c != start:
		out.append(Vector2(float(c % RaidModel.GRID) + 0.5, float(c / RaidModel.GRID) + 0.5))
		c = came[c]
	out.reverse()
	return out


func _step_troops(dt: float) -> void:
	# The vow speeds this step's blows, then ticks; a vow begun later in the step starts whole.
	var attack_speed := attack_speed_mul()
	hero_vow_t = maxf(0.0, hero_vow_t - dt)
	var narayanis: Array = []
	for u in troops:
		if u["def"]["id"] == "narayani" and float(u["hp"]) > 0.0:
			narayanis.append(u)
	for t in troops:
		var banner := false
		if t["def"]["id"] == "padati" or t["def"]["id"] == "ashvarohi":
			for n in narayanis:
				if Vector2(float(n["x"]) - float(t["x"]), float(n["y"]) - float(t["y"])).length() <= RaidModel.NARAYANI_AURA_RADIUS:
					banner = true
					break
		t["bannerBoosted"] = banner
		t["spawnT"] = float(t["spawnT"]) + dt
		t["hitFlash"] = maxf(0.0, float(t["hitFlash"]) - dt * 5.0)
		t["sinceBlow"] = float(t["sinceBlow"]) + dt
		t["repathIn"] = float(t["repathIn"]) - dt
		_step_breach_charge(t, dt)
		if t.has("heroId"):
			if t["heroId"] == "ashwatthama" and float(t["hp"]) > 0.0:
				t["hp"] = minf(float(t["maxHp"]), float(t["hp"]) + 24.0 * dt)
			# Hero and commander call each other out the first time they come close.
			if not _hero_clash_done and not commander["dead"] and Vector2(float(t["x"]) - float(commander["x"]), float(t["y"]) - float(commander["y"])).length() <= HERO_CLASH_RADIUS:
				_hero_clash_done = true
				events.append({
					"type": "hero_clash",
					"x": (float(t["x"]) + float(commander["x"])) * 0.5,
					"y": (float(t["y"]) + float(commander["y"])) * 0.5,
					"kind": "%s vs %s" % [str(t["heroDef"]["name"]), str(commander["def"]["name"])],
				})
		var pulse := aura_heal_per_sec(t)
		if pulse > 0.0:
			t["hp"] = minf(float(t["maxHp"]), float(t["hp"]) + pulse * dt)
		var hero_boost := 1.55 if float(t.get("heroActiveT", 0.0)) > 0.0 else 1.0
		var boost := (RaidModel.VAYAVYA_BOOST if t["boosted"] else 1.0) * hero_boost * (RaidModel.NARAYANI_AURA_BOOST if banner else 1.0)
		if float(t["spawnT"]) < 0.35:
			continue
		# Bridges come first: a Setu-Vanara only fights once the moat is spanned.
		if t["def"]["id"] == "setu_vanara" and _step_bridge_builder(t, dt, boost, attack_speed):
			continue
		# A commander in reach who is in the fight gets fought back.
		if (commander["target"] != null or commander["attacking"]) and _reaches_commander(t):
			var cdef: Dictionary = t["def"]
			t["attacking"] = true
			t["facing"] = 1 if (float(commander["x"]) - float(t["x"]) - (float(commander["y"]) - float(t["y"]))) >= 0.0 else -1
			t["cd"] = float(t["cd"]) - dt * boost
			if float(t["cd"]) <= 0.0:
				t["cd"] = float(cdef["interval"]) / attack_speed
				t["sinceBlow"] = 0.0
				var cdmg := float(cdef["damage"]) * float(t["power"]) * boost
				if float(cdef["range"]) > 1.5:
					var cdx := float(commander["x"]) - float(t["x"])
					var cdy := float(commander["y"]) - float(t["y"])
					var csid := _next_id
					_next_id += 1
					shots.append({
						"id": csid, "kind": "troop_arrow", "x0": float(t["x"]), "y0": float(t["y"]),
						"x1": float(commander["x"]), "y1": float(commander["y"]), "t": 0.0,
						"dur": maxf(0.2, sqrt(cdx * cdx + cdy * cdy) / 11.0), "arc": 1.1, "damage": cdmg, "splash": 0.0,
						"troopId": -1, "buildingId": -1, "atCommander": true,
					})
				else:
					damage_commander(cdmg)
					events.append({"type": "blow", "x": float(t["x"]), "y": float(t["y"]), "kind": cdef["id"]})
			continue
		if focus_target_id >= 0:
			var fb = _find_building(focus_target_id)
			if fb != null and not fb["destroyed"] and dist_to_building(float(t["x"]), float(t["y"]), fb) <= focus_radius() and t["target"] != fb:
				_choose_target(t)
		if t["target"] == null or t["target"]["destroyed"]:
			_choose_target(t)
		if t["target"] == null:
			t["attacking"] = false
			continue
		if t["wall"] != null and t["wall"]["destroyed"]:
			t["wall"] = null
			t["path"] = find_path(t, t["target"])
		var goal: Dictionary = t["wall"] if t["wall"] != null else t["target"]
		var def: Dictionary = t["def"]
		var in_reach := dist_to_building(float(t["x"]), float(t["y"]), goal) <= troop_range(t) + float(def["radius"])
		if in_reach:
			_strike(t, goal, dt, boost, attack_speed)
			continue
		var status_speed_mul := _tick_status(t, dt)
		t["attacking"] = false
		if def.get("flying", false):
			_close_in(t, goal, dt, boost * status_speed_mul)
			continue
		var path: Array = t["path"]
		if path.is_empty() and float(t["repathIn"]) <= 0.0:
			path = find_path(t, t["target"])
			t["path"] = path
			t["repathIn"] = 1.5
		# Out of route but not yet in reach (a crowd shoved it back, or the goal is a wall it was
		# told to break): close the last stretch straight on rather than standing about.
		if path.is_empty() or t["wall"] != null:
			_close_in(t, goal, dt, boost * status_speed_mul)
			continue
		var nxt: Vector2 = path[0]
		var occ = building_at(nxt.x, nxt.y)
		if occ != null and int(occ["id"]) != int(t["target"]["id"]) and occ["def"]["role"] == "wall":
			t["wall"] = occ
			_close_in(t, occ, dt, boost * status_speed_mul)
			continue
		_walk_to(t, nxt, dt, boost, status_speed_mul)

	# Gentle dt-scaled separation so squads spread cleanly without pushing into buildings
	var sep_gain := minf(0.4, dt * 15.0)
	for i in range(troops.size()):
		var a: Dictionary = troops[i]
		var ar := float(a["def"]["radius"])
		for j in range(i + 1, troops.size()):
			var b: Dictionary = troops[j]
			var dx := float(b["x"]) - float(a["x"])
			var dy := float(b["y"]) - float(a["y"])
			var d := sqrt(dx * dx + dy * dy)
			var min_d := (ar + float(b["def"]["radius"])) * 0.8
			if d > 0.0001 and d < min_d:
				var push := ((min_d - d) / d) * sep_gain
				var nax := float(a["x"]) - dx * push
				var nay := float(a["y"]) - dy * push
				if building_at(nax, nay) == null:
					a["x"] = nax
					a["y"] = nay
				var nbx := float(b["x"]) + dx * push
				var nby := float(b["y"]) + dy * push
				if building_at(nbx, nby) == null:
					b["x"] = nbx
					b["y"] = nby

	for i in range(troops.size() - 1, -1, -1):
		var t: Dictionary = troops[i]
		if float(t["hp"]) <= 0.0:
			var tid_l: String = t["def"]["id"]
			if not _is_hero_unit(t):
				var lost_map: Dictionary = stats["lost"]
				lost_map[tid_l] = int(lost_map.get(tid_l, 0)) + 1
			if str(t.get("heroId", "")) == "bhishma":
				_start_grandfathers_vow()
			events.append({"type": "death", "x": float(t["x"]), "y": float(t["y"]), "kind": tid_l})
			troops.remove_at(i)


## Runs down a troop's stun, root and slow timers; returns the share of its speed they leave it.
func _tick_status(t: Dictionary, dt: float) -> float:
	if float(t.get("stunT", 0.0)) > 0.0:
		t["stunT"] = maxf(0.0, float(t["stunT"]) - dt)
	if float(t.get("rootT", 0.0)) > 0.0:
		t["rootT"] = maxf(0.0, float(t["rootT"]) - dt)
	if float(t.get("slowT", 0.0)) > 0.0:
		t["slowT"] = maxf(0.0, float(t["slowT"]) - dt)
	if float(t.get("stunT", 0.0)) > 0.0:
		return 0.3
	if float(t.get("rootT", 0.0)) > 0.0:
		return 0.35
	if float(t.get("slowT", 0.0)) > 0.0:
		return 0.55
	return 1.0


## Attacks a building in reach, landing a blow each time the cooldown runs out.
func _strike(t: Dictionary, goal: Dictionary, dt: float, boost: float, attack_speed: float) -> void:
	var def: Dictionary = t["def"]
	t["attacking"] = true
	var gx := float(goal["x"]) + float(goal["size"]) * 0.5
	var gy := float(goal["y"]) + float(goal["size"]) * 0.5
	t["facing"] = 1 if (gx - float(t["x"]) + (gy - float(t["y"]))) >= 0.0 else -1
	t["cd"] = float(t["cd"]) - dt * boost
	if float(t["cd"]) > 0.0:
		return
	t["cd"] = float(def["interval"]) / attack_speed
	t["sinceBlow"] = 0.0
	_blow(t, goal, boost)


## Walks one step along the troop's path toward `nxt`, its first waypoint.
func _walk_to(t: Dictionary, nxt: Vector2, dt: float, boost: float, status_speed_mul: float) -> void:
	var def: Dictionary = t["def"]
	var dx := nxt.x - float(t["x"])
	var dy := nxt.y - float(t["y"])
	var d := sqrt(dx * dx + dy * dy)
	var sprint := _sprint_mul(t)
	boost *= sprint
	var rub_mul := rubble_speed(def["id"], float(t["x"]), float(t["y"])) if sprint == 1.0 else 1.0
	var ground_mul := troop_terrain_speed(t, terrain_at(float(t["x"]), float(t["y"]))) * rub_mul
	var sp := float(def["speed"]) * boost * dt * ground_mul * status_speed_mul
	if d < float(t["stallD"]) - 0.02:
		t["stall"] = 0.0
	else:
		t["stall"] = float(t["stall"]) + dt
	t["stallD"] = minf(float(t["stallD"]), d)
	if d <= maxf(sp, 0.3) or float(t["stall"]) > 1.2:
		var path: Array = t["path"]
		if not path.is_empty():
			path.pop_front()
		t["stall"] = 0.0
		t["stallD"] = INF
		if d <= sp:
			t["x"] = nxt.x
			t["y"] = nxt.y
	else:
		t["x"] = float(t["x"]) + (dx / d) * sp
		t["y"] = float(t["y"]) + (dy / d) * sp
	if absf(dx - dy) > 0.01:
		t["facing"] = 1 if (dx - dy) > 0.0 else -1
	t["walkPhase"] = float(t["walkPhase"]) + dt * (6.0 + float(def["speed"]) * 2.5) * boost


## Walks straight at the nearest point of `goal`, stopping at any other building in the way.
func _close_in(t: Dictionary, goal: Dictionary, dt: float, boost: float) -> void:
	var def: Dictionary = t["def"]
	var tx := float(t["x"])
	var ty := float(t["y"])
	var gx0 := float(goal["x"])
	var gy0 := float(goal["y"])
	var gs := float(goal["size"])
	var px := clampf(tx, gx0, gx0 + gs)
	var py := clampf(ty, gy0, gy0 + gs)
	var dx := px - tx
	var dy := py - ty
	var d := sqrt(dx * dx + dy * dy)
	if d < 0.0001:
		return
	boost *= _sprint_mul(t)
	var sp := minf(float(def["speed"]) * boost * dt * troop_terrain_speed(t, terrain_at(tx, ty)), d)
	var nx := tx + (dx / d) * sp
	var ny := ty + (dy / d) * sp
	if not def.get("flying", false):
		var occ = building_at(nx, ny)
		if occ != null and int(occ["id"]) != int(goal["id"]):
			if occ["def"]["role"] == "wall" and t["wall"] == null:
				t["wall"] = occ
			else:
				t["repathIn"] = minf(float(t["repathIn"]), 0.2)
			return
	t["x"] = nx
	t["y"] = ny
	if absf(dx - dy) > 0.01:
		t["facing"] = 1 if (dx - dy) > 0.0 else -1
	t["walkPhase"] = float(t["walkPhase"]) + dt * (6.0 + float(def["speed"]) * 2.5) * boost


func _blow(t: Dictionary, goal: Dictionary, boost: float) -> void:
	var def: Dictionary = t["def"]
	var fav_str: String = def["favourite"]
	var role: String = goal["def"]["role"]
	var is_fav := (
		(fav_str == "resource" and role == "resource")
		or (fav_str == "defense" and role == "defense")
		or (fav_str == "wall" and role == "wall")
	)
	var power := float(t.get("power", 1.0))
	var dmg := float(def["damage"]) * power * boost * (float(def["favouriteMul"]) if is_fav else 1.0) * wall_damage_mul(t, goal)
	var from_vanara: bool = str(def["id"]) == "vanara"
	var burst := float(def.get("burst", 0.0))
	if burst > 0.0:
		var tx := float(t["x"])
		var ty := float(t["y"])
		for b in buildings:
			if not b["destroyed"] and dist_to_building(tx, ty, b) <= burst:
				var b_dmg := float(def["damage"]) * float(def["favouriteMul"]) if b["def"]["role"] == "wall" else float(def["damage"])
				damage_building(b, b_dmg * power, from_vanara)
		events.append({"type": "burst", "x": tx, "y": ty})
		t["hp"] = 0.0
		return
	if float(def["range"]) > 1.5:
		var gx := float(goal["x"]) + float(goal["size"]) * 0.5
		var gy := float(goal["y"]) + float(goal["size"]) * 0.5
		var dx := gx - float(t["x"])
		var dy := gy - float(t["y"])
		var sid := _next_id
		_next_id += 1
		shots.append({
			"id": sid,
			"kind": "troop_arrow",
			"x0": float(t["x"]),
			"y0": float(t["y"]),
			"x1": gx,
			"y1": gy,
			"t": 0.0,
			"dur": maxf(0.2, sqrt(dx * dx + dy * dy) / 11.0),
			"arc": 1.1,
			"damage": dmg,
			"splash": 0.0,
			"troopId": -1,
			"buildingId": int(goal["id"]),
			"hex": def["id"] == "mantrika",
		})
		return
	var gate_mul := (2.5 if def["id"] == "mahagaja" else (1.45 if def["id"] == "gaja" else 1.0)) if goal["kind"] == "kantaka" else 1.0
	var hit_dmg := dmg * gate_mul
	damage_building(goal, hit_dmg, from_vanara)
	events.append({"type": "blow", "x": float(t["x"]), "y": float(t["y"]), "kind": def["id"]})
	if goal["kind"] == "kantaka" and def["id"] == "gaja":
		# The iron spikes of the gate bite back at the elephant ramming it.
		_damage_troop(t, hit_dmg * RaidModel.KANTAKA_RECOIL)
		events.append({"type": "spikes", "x": float(t["x"]), "y": float(t["y"])})


func _find_troop(tid: int) -> Variant:
	for t in troops:
		if int(t["id"]) == tid:
			return t
	return null


func _find_building(bid: int) -> Variant:
	for b in buildings:
		if int(b["id"]) == bid:
			return b
	return null


func _step_shots(dt: float) -> void:
	for i in range(shots.size() - 1, -1, -1):
		var s: Dictionary = shots[i]
		var tid := int(s["troopId"])
		if tid >= 0:
			var tr = _find_troop(tid)
			if tr != null:
				s["x1"] = float(tr["x"])
				s["y1"] = float(tr["y"])
		s["t"] = float(s["t"]) + dt
		if float(s["t"]) < float(s["dur"]):
			continue
		shots.remove_at(i)
		if bool(s.get("allied", false)):
			_land_allied_shot(s)
			continue
		if s.get("atCommander", false):
			damage_commander(float(s["damage"]))
			continue
		if s["kind"] == "troop_arrow":
			var b = _find_building(int(s["buildingId"]))
			if b != null and not b["destroyed"]:
				damage_building(b, float(s["damage"]))
				if s.get("hex", false) and not b["destroyed"]:
					b["hexT"] = maxf(float(b.get("hexT", 0.0)), RaidModel.MANTRIKA_HEX_SECONDS)
					events.append({"type": "mantra_hex", "x": float(b["x"]) + float(b["size"]) * 0.5, "y": float(b["y"]) + float(b["size"]) * 0.5, "kind": b["kind"]})
			continue
		var aid: int = int(s.get("allied_turret_id", -1))
		if tid >= 0:
			var tr = _find_troop(tid)
			if tr != null:
				var pmul := 0.65 if tr["def"]["id"] == "narayani" else 1.0
				var tmul := 1.0 if bool(s.get("fromCommander", false)) else tower_damage_mul(tr)
				_damage_troop(tr, float(s["damage"]) * pmul * tmul)
		elif aid >= 0 and float(s["splash"]) <= 0.0:
			var at_var: Variant = _find_allied_turret(aid)
			if at_var != null:
				var at_hit: Dictionary = at_var
				damage_allied_turret(at_hit, float(s["damage"]))
		else:
			var sx1 := float(s["x1"])
			var sy1 := float(s["y1"])
			var splash := float(s["splash"])
			var dmg := float(s["damage"])
			_damage_allied_turrets_around(sx1, sy1, splash, dmg)
			var is_fire: bool = s["kind"] == "fireball" or s["kind"] == "jwala_ball"
			var ground_only: bool = s["kind"] == "ball" or is_fire
			for tr in troops:
				if ground_only and tr["def"].get("flying", false):
					continue
				var dx := float(tr["x"]) - sx1
				var dy := float(tr["y"]) - sy1
				var dist := sqrt(dx * dx + dy * dy)
				if dist <= splash + float(tr["def"]["radius"]):
					var rmul := 0.6 if (tr["def"]["id"] == "mahagaja" and is_fire) else (0.65 if tr["def"]["id"] == "narayani" else 1.0)
					_damage_troop(tr, dmg * rmul * tower_damage_mul(tr))
					# The blast shoves troops outward, never into a standing building.
					if dist > 0.01 and ground_only:
						var kb := (0.26 if s["kind"] == "fireball" else 0.16) * knockback_mul()
						var kx := float(tr["x"]) + (dx / dist) * kb
						var ky := float(tr["y"]) + (dy / dist) * kb
						if building_at(kx, ky) == null:
							tr["x"] = kx
							tr["y"] = ky
					# War elephants briefly recoil from Agni Kund fireballs; the Mahagaja does not.
					if s["kind"] == "fireball" and tr["def"]["id"] == "gaja":
						tr["cd"] = float(tr["cd"]) + 0.35
			if is_fire:
				ignite_bridges_in_radius(sx1, sy1, splash)
			if s["kind"] == "jwala_ball":
				var zid_f := _next_id
				_next_id += 1
				zones.append({"id": zid_f, "spell": "agneya", "enemyFire": true, "x": sx1, "y": sy1, "t": 0.0, "dur": RaidModel.JWALA_FIRE_SECONDS, "radius": splash})
		events.append({"type": "hit", "x": float(s["x1"]), "y": float(s["y1"]), "kind": s["kind"]})


func _damage_troop(t: Dictionary, amount: float) -> void:
	var dmg := amount * (RaidModel.KAVACHA_DAMAGE_MUL if t.get("shielded", false) else 1.0)
	var armor := float(t.get("armor", 0.0))
	if armor > 0.0:
		var soaked := minf(armor, dmg)
		t["armor"] = armor - soaked
		dmg -= soaked
	if dmg <= 0.0:
		t["hitFlash"] = 0.5
		return
	t["hitFlash"] = 1.0
	# Iccha Mrityu: Bhishma chooses his hour, so the first lethal blow leaves him standing at 1.
	if t.get("vowReady", false) and float(t["hp"]) - dmg <= 0.0:
		t["vowReady"] = false
		if str(t.get("heroId", "")) == "bhishma":
			_start_grandfathers_vow()
		t["hp"] = 1.0
		t["heroActiveT"] = maxf(float(t.get("heroActiveT", 0.0)), 3.5)
		events.append({"type": "hero_ability", "x": float(t["x"]), "y": float(t["y"]), "kind": "Iccha Mrityu!"})
		return
	t["hp"] = float(t["hp"]) - dmg


## `from_vanara` marks a Vanara's own blow: a wall it brings down leaves a fresh breach for Breach-Charge.
func damage_building(b: Dictionary, amount: float, from_vanara: bool = false) -> void:
	if b["destroyed"] or amount <= 0.0:
		return
	var before := float(b["hp"])
	b["hp"] = maxf(0.0, before - amount)
	b["hitFlash"] = 1.0
	var frac := (before - float(b["hp"])) / float(b["maxHp"])
	var def: Dictionary = b["def"]
	var g := minf(float(b["goldLeft"]), float(b["goldMax"]) * frac)
	var r := minf(float(b["grainLeft"]), float(b["grainMax"]) * frac)
	b["goldLeft"] = float(b["goldLeft"]) - g
	b["grainLeft"] = float(b["grainLeft"]) - r
	gold += g
	grain += r
	if float(b["hp"]) > 0.0:
		return
	b["destroyed"] = true
	gold += float(b["goldLeft"])
	grain += float(b["grainLeft"])
	b["goldLeft"] = 0.0
	b["grainLeft"] = 0.0
	var bx := int(b["x"])
	var by := int(b["y"])
	var sz := int(b["size"])
	for i in range(bx, bx + sz):
		for j in range(by, by + sz):
			_cells[j * RaidModel.GRID + i] = null
			if def["role"] != "wall":
				continue
			rubble[j * RaidModel.GRID + i] = true
			if from_vanara:
				fresh_breach[j * RaidModel.GRID + i] = RaidModel.SYNERGY_BREACH_WINDOW
	events.append({
		"type": "destroy",
		"x": float(bx) + float(sz) * 0.5,
		"y": float(by) + float(sz) * 0.5,
		"kind": b["kind"],
		"value": sz,
	})
	if b["kind"] == "trigger_peetha" and not b.get("captured", false):
		b["captured"] = true
		stats["peethaCaptured"] = true
		events.append({"type": "trigger_captured", "x": float(bx) + float(sz) * 0.5, "y": float(by) + float(sz) * 0.5})
	# Agni Kund volatile chain-reaction blast on destruction.
	if b["kind"] == "agni_kund":
		var cx := float(bx) + float(sz) * 0.5
		var cy := float(by) + float(sz) * 0.5
		events.append({"type": "chain_blast", "x": cx, "y": cy})
		ignite_bridges_in_radius(cx, cy, RaidModel.AGNI_CHAIN_RADIUS)
		for other in buildings:
			if not other["destroyed"] and other != b and dist_to_building(cx, cy, other) <= RaidModel.AGNI_CHAIN_RADIUS:
				damage_building(other, RaidModel.AGNI_CHAIN_DAMAGE * (1.4 if other["def"]["role"] == "wall" else 1.0))
	if def["role"] == "wall":
		return
	var tapas_gain := 18.0 if (b["kind"] == "mandir" or b["kind"] == "tapa_stambha") else (12.0 if def["role"] == "defense" else 8.0)
	add_raid_tapas(tapas_gain + bonus_tapas(b), float(bx) + float(sz) * 0.5, float(by) + float(sz) * 0.5)
	var total_counted := 0
	var down_counted := 0
	for x in buildings:
		if x["def"]["role"] != "wall":
			total_counted += 1
			if x["destroyed"]:
				down_counted += 1
	percent = int(floor((float(down_counted) / float(maxi(1, total_counted))) * 100.0 + 0.5))
	if def["role"] == "core":
		core_down = true
	var new_stars := (1 if percent >= 50 else 0) + (1 if core_down else 0) + (1 if percent >= 100 else 0)
	if new_stars > stars:
		stars = new_stars
		events.append({
			"type": "star",
			"x": float(bx) + float(sz) * 0.5,
			"y": float(by) + float(sz) * 0.5,
			"value": stars,
		})


## Raid Tapas economy: every 100 grants one more charge of the scarcest astra this durg's plan allows.
func add_raid_tapas(amount: float, x: float, y: float) -> void:
	if amount <= 0.0:
		return
	raid_tapas += amount
	while raid_tapas >= 100.0:
		raid_tapas -= 100.0
		tapas_boons += 1
		var pick := ""
		var pick_cnt: int = 0
		var plan_spells: Dictionary = plan["spells"]
		for id in RaidModel.SPELL_ORDER:
			var pv: Variant = plan_spells.get(id, 0)
			var p_cnt: int = int(pv) if (pv is int or pv is float) else 0
			if p_cnt <= 0:
				continue
			var sv: Variant = spells.get(id, 0)
			var s_cnt: int = int(sv) if (sv is int or sv is float) else 0
			if pick == "" or s_cnt < pick_cnt:
				pick = id
				pick_cnt = s_cnt
		if pick == "":
			pick = "agneya"
			var av: Variant = spells.get(pick, 0)
			pick_cnt = int(av) if (av is int or av is float) else 0
		spells[pick] = pick_cnt + 1
		events.append({"type": "tapas_boon", "x": x, "y": y, "kind": pick})


# --- Static helpers & persistence ---------------------------------------------------------------

static func dist_to_building(px: float, py: float, b: Dictionary) -> float:
	var bx := float(b["x"])
	var by := float(b["y"])
	var sz := float(b["size"])
	var dx := maxf(maxf(bx - px, 0.0), px - (bx + sz))
	var dy := maxf(maxf(by - py, 0.0), py - (by + sz))
	return sqrt(dx * dx + dy * dy)


static func unlocked_fortress(best_stars: Array) -> int:
	var i := 0
	while i < best_stars.size() - 1 and int(best_stars[i]) > 0:
		i += 1
	return i


## Everything the raid keeps between visits: best stars, banked loot and troop levels.
## Older saves that hold only stars still load.
static func fresh_progress() -> Dictionary:
	var st: Array = []
	st.resize(RaidModel.FORTRESS_COUNT)
	st.fill(0)
	var dw: Array = []
	dw.resize(RaidModel.FORTRESS_COUNT)
	dw.fill(false)
	return {"stars": st, "duelsWon": dw, "gold": 0, "grain": 0, "levels": RaidModel.base_levels(), "guided": false, "tips": []}


static func record_commander_duel_win(prog: Dictionary, chapter_idx: int) -> Dictionary:
	var c := clampi(chapter_idx, 0, RaidModel.FORTRESS_COUNT - 1)
	if not (prog.get("duelsWon") is Array):
		var dw: Array = []
		dw.resize(RaidModel.FORTRESS_COUNT)
		dw.fill(false)
		prog["duelsWon"] = dw
	var arr: Array = prog["duelsWon"]
	if bool(arr[c]):
		return {"firstWin": false, "gold": 0, "grain": 0}
	arr[c] = true
	var bonus := 350 + c * 100
	prog["gold"] = int(prog.get("gold", 0)) + bonus
	prog["grain"] = int(prog.get("grain", 0)) + bonus
	return {"firstWin": true, "gold": bonus, "grain": bonus}


static func parse_progress(text: String) -> Dictionary:
	var p := fresh_progress()
	# A JSON instance reports bad input by return code instead of logging an engine error.
	var json := JSON.new()
	var parsed = json.data if text != "" and json.parse(text) == OK else null
	if not (parsed is Dictionary):
		return p
	if parsed.get("stars") is Array:
		var arr: Array = parsed["stars"]
		for i in range(mini(RaidModel.FORTRESS_COUNT, arr.size())):
			var v = arr[i]
			p["stars"][i] = clampi(int(v) if (v is int or v is float) else 0, 0, 3)
	if parsed.get("duelsWon") is Array:
		var darr: Array = parsed["duelsWon"]
		for i in range(mini(RaidModel.FORTRESS_COUNT, darr.size())):
			p["duelsWon"][i] = bool(darr[i])
	for k in ["gold", "grain"]:
		var v = parsed.get(k, 0)
		p[k] = maxi(0, int(floor(float(v)))) if (v is int or v is float) else 0
	var lv = parsed.get("levels", {})
	if lv is Dictionary:
		for id in RaidModel.TROOP_ORDER:
			p["levels"][id] = RaidModel.clamp_level(lv.get(id, 1))
	# Players who already won a star before the guide existed have no need of it.
	var any_star := false
	for n in p["stars"]:
		if int(n) > 0:
			any_star = true
	p["guided"] = parsed.get("guided", false) == true or any_star
	# First-meeting tips already shown: unique short strings only.
	var tips = parsed.get("tips", [])
	if tips is Array:
		for t in tips:
			if t is String and t.length() > 0 and t.length() < 24 and not p["tips"].has(t) and p["tips"].size() < 16:
				p["tips"].append(t)
	return p


static func load_progress(path: String = SAVE_PATH) -> Dictionary:
	if not FileAccess.file_exists(path):
		return fresh_progress()
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		return fresh_progress()
	var text := f.get_as_text()
	f.close()
	return parse_progress(text)


static func save_progress(p: Dictionary, path: String = SAVE_PATH) -> void:
	var tmp := path + ".tmp"
	var f := FileAccess.open(tmp, FileAccess.WRITE)
	if f == null:
		return
	f.store_string(JSON.stringify(p))
	f.close()
	var err := DirAccess.rename_absolute(ProjectSettings.globalize_path(tmp), ProjectSettings.globalize_path(path))
	if err != OK:
		var direct := FileAccess.open(path, FileAccess.WRITE)
		if direct != null:
			direct.store_string(JSON.stringify(p))
			direct.close()


## Banks a finished raid: adds its loot and keeps the better star count. True if the stars improved.
static func bank_raid(p: Dictionary, chapter_idx: int, got_stars: int, got_gold: float, got_grain: float) -> bool:
	p["gold"] = int(p["gold"]) + int(floor(got_gold))
	p["grain"] = int(p["grain"]) + int(floor(got_grain))
	if got_stars > int(p["stars"][chapter_idx]):
		p["stars"][chapter_idx] = got_stars
		return true
	return false


## Spends banked loot to raise a troop one level. False if it is maxed or too dear.
static func buy_upgrade(p: Dictionary, id: String) -> bool:
	var cur := int(p["levels"].get(id, 1))
	var cost := RaidModel.upgrade_cost(id, cur)
	if cost.is_empty() or int(p["gold"]) < int(cost["gold"]) or int(p["grain"]) < int(cost["grain"]):
		return false
	p["gold"] = int(p["gold"]) - int(cost["gold"])
	p["grain"] = int(p["grain"]) - int(cost["grain"])
	p["levels"][id] = RaidModel.clamp_level(cur + 1)
	return true


static func load_raid_stars(path: String = SAVE_PATH) -> Array[int]:
	var out: Array[int] = []
	out.resize(RaidModel.FORTRESS_COUNT)
	out.fill(0)
	if not FileAccess.file_exists(path):
		return out
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		return out
	var parsed = JSON.parse_string(f.get_as_text())
	f.close()
	if parsed is Dictionary and parsed.get("stars") is Array:
		var arr: Array = parsed["stars"]
		for i in range(mini(out.size(), arr.size())):
			out[i] = clampi(int(arr[i]), 0, 3)
	return out


## Saves best stars, keeping the treasury and troop levels already in the file.
static func save_raid_stars(best_stars: Array, path: String = SAVE_PATH) -> void:
	var p := load_progress(path)
	for i in range(RaidModel.FORTRESS_COUNT):
		p["stars"][i] = clampi(int(best_stars[i]) if i < best_stars.size() else 0, 0, 3)
	save_progress(p, path)
