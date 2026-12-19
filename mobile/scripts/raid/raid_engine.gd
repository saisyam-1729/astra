class_name RaidBattle
extends RefCounted
## ASTRA — Vyuha War: Fortress Raid. Rendering-independent simulation.
## Port of src/raid/engine.ts with identical balance, A* pathfinding, targeting, defences, stars and loot.

const RAID_SECONDS := 180.0
const WALL_DETOUR := 9.0
const SAVE_PATH := "user://raid_stars.json"

var plan: Dictionary
var stage := "scout"  # "scout" | "battle" | "over"
var time := 0.0
var time_left := RAID_SECONDS
var buildings: Array = []
var troops: Array = []
var shots: Array = []
var zones: Array = []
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


func _init(chapter_idx: int = 0) -> void:
	_rng.randomize()
	plan = RaidModel.fortress_plan(chapter_idx)
	army = plan["army"].duplicate(true)
	spells = plan["spells"].duplicate(true)
	_cells.resize(RaidModel.GRID * RaidModel.GRID)
	_cells.fill(null)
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
			"cd": 0.6 + float(_next_id % 5) * 0.15,
			"aim": PI * 0.75,
			"sinceShot": 9.0,
			"hitFlash": 0.0,
			"goldLeft": float(def.get("gold", 0.0)),
			"grainLeft": float(def.get("grain", 0.0)),
		}
		buildings.append(b)
		for i in range(bx, bx + sz):
			for j in range(by, by + sz):
				_cells[j * RaidModel.GRID + i] = b


func chapter() -> int:
	return int(plan["chapter"])


func loot_total() -> Dictionary:
	var g := 0.0
	var r := 0.0
	for b in buildings:
		var def: Dictionary = b["def"]
		g += float(def.get("gold", 0.0))
		r += float(def.get("grain", 0.0))
	return {"gold": g, "grain": r}


func troops_left() -> int:
	var total := 0
	for k in army:
		total += int(army[k])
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


func can_deploy(x: float, y: float) -> bool:
	if x < 0.0 or y < 0.0 or x >= float(RaidModel.GRID) or y >= float(RaidModel.GRID):
		return false
	var i := int(floor(x))
	var j := int(floor(y))
	for a in range(i - 1, i + 2):
		for b in range(j - 1, j + 2):
			if a < 0 or b < 0 or a >= RaidModel.GRID or b >= RaidModel.GRID:
				continue
			if _cells[b * RaidModel.GRID + a] != null:
				return false
	return true


func act(x: float, y: float) -> bool:
	if selected["kind"] == "troop":
		return deploy(str(selected["id"]), x, y)
	return cast(str(selected["id"]), x, y)


func deploy(id: String, x: float, y: float) -> bool:
	if stage == "over" or int(army.get(id, 0)) <= 0:
		return false
	if not can_deploy(x, y):
		events.append({"type": "denied", "x": x, "y": y})
		return false
	_begin()
	army[id] = int(army[id]) - 1
	var def: Dictionary = RaidModel.TROOPS[id]
	var tid := _next_id
	_next_id += 1
	troops.append({
		"id": tid,
		"def": def,
		"x": x,
		"y": y,
		"hp": float(def["hp"]),
		"maxHp": float(def["hp"]),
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
	})
	events.append({"type": "deploy", "x": x, "y": y, "kind": id})
	if int(army[id]) <= 0:
		_select_next_available()
	return true


func cast(id: String, x: float, y: float) -> bool:
	if stage == "over" or int(spells.get(id, 0)) <= 0:
		return false
	if x < 0.0 or y < 0.0 or x >= float(RaidModel.GRID) or y >= float(RaidModel.GRID):
		return false
	_begin()
	spells[id] = int(spells[id]) - 1
	var def: Dictionary = RaidModel.SPELLS[id]
	events.append({"type": "spell", "x": x, "y": y, "kind": id})
	if id == "indra":
		var rad := float(def["radius"])
		for b in buildings:
			if not b["destroyed"] and dist_to_building(x, y, b) <= rad:
				var mul := 0.5 if b["def"]["role"] == "wall" else 1.0
				damage_building(b, RaidModel.INDRA_DAMAGE * mul)
	else:
		var zid := _next_id
		_next_id += 1
		zones.append({
			"id": zid,
			"spell": id,
			"x": x,
			"y": y,
			"t": 0.0,
			"dur": float(def["duration"]),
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
	if stage != "battle":
		return
	time_left = maxf(0.0, time_left - dt)
	_step_zones(dt)
	_step_defenses(dt)
	_step_troops(dt)
	_step_shots(dt)
	_check_end()


func _check_end() -> void:
	var out_of_army := troops_left() == 0 and troops.is_empty()
	var spells_pending := not zones.is_empty() or not shots.is_empty()
	if percent >= 100 or time_left <= 0.0 or (out_of_army and not spells_pending):
		stage = "over"


func _step_zones(dt: float) -> void:
	for t in troops:
		t["boosted"] = false
	for i in range(zones.size() - 1, -1, -1):
		var z: Dictionary = zones[i]
		z["t"] = float(z["t"]) + dt
		var zx := float(z["x"])
		var zy := float(z["y"])
		var rad := float(z["radius"])
		var dur := float(z["dur"])
		if z["spell"] == "agneya":
			for b in buildings:
				if not b["destroyed"] and dist_to_building(zx, zy, b) <= rad:
					var mul := 0.4 if b["def"]["role"] == "wall" else 1.0
					damage_building(b, (RaidModel.AGNEYA_TOTAL / dur) * dt * mul)
		else:
			for t in troops:
				var dx := float(t["x"]) - zx
				var dy := float(t["y"]) - zy
				if sqrt(dx * dx + dy * dy) > rad:
					continue
				if z["spell"] == "vayavya":
					t["boosted"] = true
				else:
					t["hp"] = minf(float(t["maxHp"]), float(t["hp"]) + RaidModel.VARUNA_HEAL_PER_SEC * dt)
		if float(z["t"]) >= dur:
			zones.remove_at(i)


func _step_defenses(dt: float) -> void:
	var level := float(plan["level"])
	for b in buildings:
		if b["destroyed"] or b["def"]["role"] != "defense":
			continue
		var def: Dictionary = b["def"]
		var cx := float(b["x"]) + float(b["size"]) * 0.5
		var cy := float(b["y"]) + float(b["size"]) * 0.5
		var best: Variant = null
		var best_d := float(def.get("range", 0.0))
		var min_r := float(def.get("minRange", 0.0))
		for t in troops:
			var dx := float(t["x"]) - cx
			var dy := float(t["y"]) - cy
			var d := sqrt(dx * dx + dy * dy)
			if d <= best_d and d >= min_r:
				best_d = d
				best = t
		if best == null:
			b["cd"] = maxf(0.0, float(b["cd"]) - dt)
			continue
		var want := atan2(float(best["y"]) - cy, float(best["x"]) - cx)
		var diff := want - float(b["aim"])
		while diff > PI:
			diff -= TAU
		while diff < -PI:
			diff += TAU
		b["aim"] = float(b["aim"]) + clampf(diff, -dt * 6.0, dt * 6.0)
		b["cd"] = float(b["cd"]) - dt
		if float(b["cd"]) > 0.0:
			continue
		b["cd"] = float(def.get("interval", 1.0))
		b["sinceShot"] = 0.0
		var dmg := float(def.get("damage", 0.0)) * level
		var kind: String = b["kind"]
		var sz := 1.4 if kind == "agni_kund" else 0.9
		var shot_kind := "arrow" if kind == "dhanush_burj" else ("ball" if kind == "shataghni" else "fireball")
		var dur := maxf(0.18, best_d / 13.0) if kind == "dhanush_burj" else (maxf(0.25, best_d / 9.0) if kind == "shataghni" else 1.7)
		var arc := 0.9 if kind == "dhanush_burj" else (0.5 if kind == "shataghni" else 4.2)
		var sid := _next_id
		_next_id += 1
		shots.append({
			"id": sid,
			"kind": shot_kind,
			"x0": cx,
			"y0": cy - sz * 0.3,
			"x1": float(best["x"]),
			"y1": float(best["y"]),
			"t": 0.0,
			"dur": dur,
			"arc": arc,
			"damage": dmg,
			"splash": float(def.get("splash", 0.0)),
			"troopId": int(best["id"]) if kind == "dhanush_burj" else -1,
			"buildingId": -1,
		})
		events.append({"type": "shot", "x": cx, "y": cy, "kind": kind})


func _candidates(def: Dictionary) -> Array:
	var alive: Array = []
	for b in buildings:
		if not b["destroyed"]:
			alive.append(b)
	var fav: String = def["favourite"]
	var pool: Array = []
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
	var best: Variant = null
	var best_d := INF
	var tx := float(t["x"])
	var ty := float(t["y"])
	for b in _candidates(t["def"]):
		var d := dist_to_building(tx, ty, b)
		if d < best_d:
			best_d = d
			best = b
	t["target"] = best
	t["wall"] = null
	t["path"] = find_path(t, best) if best != null else []
	t["repathIn"] = 1.5


## A* over tiles from troop to any tile within reach of `goal`. Walls cost WALL_DETOUR (9) tiles.
func find_path(t: Dictionary, goal: Dictionary) -> Array:
	var def: Dictionary = t["def"]
	var reach := float(def["range"]) + float(def["radius"]) + 0.25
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
	var goal_id: int = int(goal["id"])
	var found := -1
	while not open.is_empty():
		var bi := 0
		var bf := INF
		for k in range(open.size()):
			var idx := open[k]
			var hx := float(idx % RaidModel.GRID) + 0.5
			var hy := float(idx / RaidModel.GRID) + 0.5
			var f := g[idx] + maxf(0.0, dist_to_building(hx, hy, goal) - reach)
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
		if dist_to_building(float(cx) + 0.5, float(cy) + 0.5, goal) <= reach:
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
				var step_cost := 1.414 if (dx != 0 and dy != 0) else 1.0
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
		return []
	var out: Array = []
	var c := found
	while c != -1 and c != start:
		out.append(Vector2(float(c % RaidModel.GRID) + 0.5, float(c / RaidModel.GRID) + 0.5))
		c = came[c]
	out.reverse()
	return out


func _step_troops(dt: float) -> void:
	for t in troops:
		t["spawnT"] = float(t["spawnT"]) + dt
		t["hitFlash"] = maxf(0.0, float(t["hitFlash"]) - dt * 5.0)
		t["sinceBlow"] = float(t["sinceBlow"]) + dt
		t["repathIn"] = float(t["repathIn"]) - dt
		var boost := RaidModel.VAYAVYA_BOOST if t["boosted"] else 1.0
		if float(t["spawnT"]) < 0.35:
			continue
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
		var in_reach := dist_to_building(float(t["x"]), float(t["y"]), goal) <= float(def["range"]) + float(def["radius"])
		if in_reach:
			t["attacking"] = true
			var gx := float(goal["x"]) + float(goal["size"]) * 0.5
			var gy := float(goal["y"]) + float(goal["size"]) * 0.5
			t["facing"] = 1 if (gx - float(t["x"]) + (gy - float(t["y"]))) >= 0.0 else -1
			t["cd"] = float(t["cd"]) - dt * boost
			if float(t["cd"]) <= 0.0:
				t["cd"] = float(def["interval"])
				t["sinceBlow"] = 0.0
				_blow(t, goal, boost)
			continue
		t["attacking"] = false
		var path: Array = t["path"]
		if path.is_empty() and float(t["repathIn"]) <= 0.0:
			path = find_path(t, t["target"])
			t["path"] = path
			t["repathIn"] = 1.5
		if path.is_empty():
			continue
		var nxt: Vector2 = path[0]
		var occ = building_at(nxt.x, nxt.y)
		if occ != null and int(occ["id"]) != int(t["target"]["id"]) and occ["def"]["role"] == "wall":
			t["wall"] = occ
			continue
		var dx := nxt.x - float(t["x"])
		var dy := nxt.y - float(t["y"])
		var d := sqrt(dx * dx + dy * dy)
		var sp := float(def["speed"]) * boost * dt
		if d < float(t["stallD"]) - 0.02:
			t["stall"] = 0.0
		else:
			t["stall"] = float(t["stall"]) + dt
		t["stallD"] = minf(float(t["stallD"]), d)
		if d <= maxf(sp, 0.3) or float(t["stall"]) > 1.2:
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

	# Gentle separation so squads spread into a crowd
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
				var push := ((min_d - d) / d) * 0.25
				a["x"] = float(a["x"]) - dx * push
				a["y"] = float(a["y"]) - dy * push
				b["x"] = float(b["x"]) + dx * push
				b["y"] = float(b["y"]) + dy * push

	for i in range(troops.size() - 1, -1, -1):
		var t: Dictionary = troops[i]
		if float(t["hp"]) <= 0.0:
			events.append({"type": "death", "x": float(t["x"]), "y": float(t["y"]), "kind": t["def"]["id"]})
			troops.remove_at(i)


func _blow(t: Dictionary, goal: Dictionary, boost: float) -> void:
	var def: Dictionary = t["def"]
	var fav_str: String = def["favourite"]
	var role: String = goal["def"]["role"]
	var is_fav := (
		(fav_str == "resource" and role == "resource")
		or (fav_str == "defense" and role == "defense")
		or (fav_str == "wall" and role == "wall")
	)
	var dmg := float(def["damage"]) * boost * (float(def["favouriteMul"]) if is_fav else 1.0)
	var burst := float(def.get("burst", 0.0))
	if burst > 0.0:
		var tx := float(t["x"])
		var ty := float(t["y"])
		for b in buildings:
			if not b["destroyed"] and dist_to_building(tx, ty, b) <= burst:
				var b_dmg := float(def["damage"]) * float(def["favouriteMul"]) if b["def"]["role"] == "wall" else float(def["damage"])
				damage_building(b, b_dmg)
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
		})
		return
	damage_building(goal, dmg)
	events.append({"type": "blow", "x": float(t["x"]), "y": float(t["y"]), "kind": def["id"]})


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
		if s["kind"] == "troop_arrow":
			var b = _find_building(int(s["buildingId"]))
			if b != null and not b["destroyed"]:
				damage_building(b, float(s["damage"]))
			continue
		if tid >= 0:
			var tr = _find_troop(tid)
			if tr != null:
				_damage_troop(tr, float(s["damage"]))
		else:
			var sx1 := float(s["x1"])
			var sy1 := float(s["y1"])
			var splash := float(s["splash"])
			var dmg := float(s["damage"])
			for tr in troops:
				var dx := float(tr["x"]) - sx1
				var dy := float(tr["y"]) - sy1
				if sqrt(dx * dx + dy * dy) <= splash + float(tr["def"]["radius"]):
					_damage_troop(tr, dmg)
		events.append({"type": "hit", "x": float(s["x1"]), "y": float(s["y1"]), "kind": s["kind"]})


func _damage_troop(t: Dictionary, amount: float) -> void:
	t["hp"] = float(t["hp"]) - amount
	t["hitFlash"] = 1.0


func damage_building(b: Dictionary, amount: float) -> void:
	if b["destroyed"] or amount <= 0.0:
		return
	var before := float(b["hp"])
	b["hp"] = maxf(0.0, before - amount)
	b["hitFlash"] = 1.0
	var frac := (before - float(b["hp"])) / float(b["maxHp"])
	var def: Dictionary = b["def"]
	var g := minf(float(b["goldLeft"]), float(def.get("gold", 0.0)) * frac)
	var r := minf(float(b["grainLeft"]), float(def.get("grain", 0.0)) * frac)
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
	events.append({
		"type": "destroy",
		"x": float(bx) + float(sz) * 0.5,
		"y": float(by) + float(sz) * 0.5,
		"kind": b["kind"],
		"value": sz,
	})
	if def["role"] == "wall":
		return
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


static func save_raid_stars(best_stars: Array, path: String = SAVE_PATH) -> void:
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f == null:
		return
	var clean: Array = []
	for i in range(RaidModel.FORTRESS_COUNT):
		clean.append(clampi(int(best_stars[i]) if i < best_stars.size() else 0, 0, 3))
	f.store_string(JSON.stringify({"stars": clean}))
	f.close()
