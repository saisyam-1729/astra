class_name RaidTests
extends RefCounted
## Mirrors tests/raid.test.ts: fortress layouts, deploy rules, targeting, wall breaking,
## defences, astras, stars, loot, chapters 1-3 winnable by full-army deploy, and persistence.

var _check: Callable


func _init(check_cb: Callable) -> void:
	_check = check_cb


static func _deploy_all(b: RaidBattle) -> void:
	var spots: Array = []
	for k in range(64):
		var a := (float(k) / 64.0) * TAU
		for r in [11.4, 10.5, 9.6]:
			spots.append(Vector2(float(RaidModel.GRID) * 0.5 + cos(a) * r, float(RaidModel.GRID) * 0.5 + sin(a) * r))
	var s := 0
	for id in ["vanara", "gaja", "padati", "dhanurdhara", "ashvarohi"]:
		var tries := 0
		while int(b.army[id]) > 0 and tries < 400:
			tries += 1
			var pt: Vector2 = spots[s % spots.size()]
			s += 1
			b.deploy(id, pt.x, pt.y)


static func _run(b: RaidBattle, seconds: float) -> void:
	var t := 0.0
	while t < seconds and b.stage != "over":
		b.step(0.05)
		t += 0.05


func run() -> void:
	print("Fortress Raid")

	# 1. Ten fortresses fit the field without overlapping and grow tougher
	var prev_defenses := 0
	var all_valid := true
	var monotonic_def := true
	for c in range(RaidModel.FORTRESS_COUNT):
		var plan := RaidModel.fortress_plan(c)
		var seen: Dictionary = {}
		var cores := 0
		var defenses := 0
		for p in plan["buildings"]:
			var def: Dictionary = RaidModel.BUILDINGS[p["kind"]]
			var sz := int(def["size"])
			var bx := int(p["x"])
			var by := int(p["y"])
			for i in range(bx, bx + sz):
				for j in range(by, by + sz):
					if i < 0 or j < 0 or i >= RaidModel.GRID or j >= RaidModel.GRID:
						all_valid = false
					var key := j * RaidModel.GRID + i
					if seen.has(key):
						all_valid = false
					seen[key] = true
			if p["kind"] == "rajmahal":
				cores += 1
			if def["role"] == "defense":
				defenses += 1
		if cores != 1:
			all_valid = false
		if defenses < prev_defenses:
			monotonic_def = false
		prev_defenses = defenses
	_check.call(all_valid, "ten fortresses fit without overlap and each has one Rajmahal")
	_check.call(monotonic_def, "defences grow tougher across chapters")
	var ch9_walls := 0
	for p in RaidModel.fortress_plan(9)["buildings"]:
		if p["kind"] == "wall":
			ch9_walls += 1
	_check.call(ch9_walls > 0, "chapter 10 fortress has walls")

	# 2. Deploy rules and clock start
	var b0 := RaidBattle.new(0)
	var core0: Dictionary = {}
	for x in b0.buildings:
		if x["kind"] == "rajmahal":
			core0 = x
			break
	_check.call(not b0.deploy("padati", float(core0["x"]) + 1.0, float(core0["y"]) + 1.0), "cannot deploy inside fortress")
	_check.call(b0.stage == "scout", "denied deploy keeps scout stage")
	_check.call(b0.deploy("padati", 0.5, 0.5), "can deploy on outer grass")
	_check.call(b0.stage == "battle", "first deploy starts battle clock")
	_check.call(int(b0.army["padati"]) == int(RaidModel.fortress_plan(0)["army"]["padati"]) - 1, "deploy spends troop from army")

	# 3. Favourite targeting
	var b3 := RaidBattle.new(3)
	b3.deploy("gaja", 0.5, 0.5)
	b3.deploy("ashvarohi", float(RaidModel.GRID) - 0.5, 0.5)
	b3.deploy("vanara", 0.5, float(RaidModel.GRID) - 0.5)
	_run(b3, 0.6)
	_check.call(b3.troops[0]["target"] != null and b3.troops[0]["target"]["def"]["role"] == "defense", "gaja targets defense")
	_check.call(b3.troops[1]["target"] != null and b3.troops[1]["target"]["def"]["role"] == "resource", "ashvarohi targets resource")
	_check.call(b3.troops[2]["target"] != null and b3.troops[2]["target"]["def"]["role"] == "wall", "vanara targets wall")

	# 4. Walls get broken when enclosed
	var b2 := RaidBattle.new(2)
	var core2: Dictionary = {}
	for x in b2.buildings:
		if x["kind"] == "rajmahal":
			core2 = x
			break
	for x in b2.buildings:
		if x["def"]["role"] != "wall" and int(x["id"]) != int(core2["id"]):
			b2.damage_building(x, 1e9)
	b2.deploy("padati", 0.5, float(RaidModel.GRID) * 0.5)
	_run(b2, 40.0)
	var broken_walls := 0
	for x in b2.buildings:
		if x["def"]["role"] == "wall" and x["destroyed"]:
			broken_walls += 1
	_check.call(broken_walls > 0, "enclosed palace causes troops to break through walls")
	_check.call(float(core2["hp"]) < float(core2["maxHp"]), "troops damage palace after breaching wall")

	# 5. Towers shoot troops in range
	var bt := RaidBattle.new(0)
	var tower: Dictionary = {}
	for x in bt.buildings:
		if x["kind"] == "dhanush_burj":
			tower = x
			break
	bt.deploy("padati", 0.5, 0.5)
	var dummy: Dictionary = bt.troops[0]
	dummy["x"] = float(tower["x"]) - 2.5
	dummy["y"] = float(tower["y"]) + 1.0
	dummy["spawnT"] = 1.0
	var hp_before := float(dummy["hp"])
	_run(bt, 3.0)
	_check.call(bt.troops.is_empty() or float(bt.troops[0]["hp"]) < hp_before, "archer tower shoots troops in range")

	# 6. Indrastra and Agneyastra damage buildings and spend charges
	var b5 := RaidBattle.new(5)
	var core5: Dictionary = {}
	for x in b5.buildings:
		if x["kind"] == "rajmahal":
			core5 = x
			break
	var cx5 := float(core5["x"]) + 2.0
	var cy5 := float(core5["y"]) + 2.0
	_check.call(b5.cast("indra", cx5, cy5), "Indrastra casts on palace")
	_check.call(float(core5["hp"]) < float(core5["maxHp"]), "Indrastra damages palace")
	var after_bolt := float(core5["hp"])
	_check.call(b5.cast("agneya", cx5, cy5), "Agneyastra casts on palace")
	_run(b5, 4.0)
	_check.call(float(core5["hp"]) < after_bolt, "Agneyastra burns palace over time")
	_check.call(int(b5.spells["indra"]) == int(RaidModel.fortress_plan(5)["spells"]["indra"]) - 1, "casting spends astra charge")

	# 7. Stars for 50%, palace, and 100%
	var bs := RaidBattle.new(0)
	bs.stage = "battle"
	var counted: Array = []
	var core_s: Dictionary = {}
	for x in bs.buildings:
		if x["kind"] == "rajmahal":
			core_s = x
		elif x["def"]["role"] != "wall":
			counted.append(x)
	var half_n := int(ceil(float(counted.size() + 1) / 2.0))
	for i in range(mini(half_n, counted.size())):
		bs.damage_building(counted[i], 1e9)
	_check.call(bs.stars == 1, "50% destruction awards 1 star")
	bs.damage_building(core_s, 1e9)
	_check.call(bs.stars == 2, "destroying Rajmahal awards 2nd star")
	for x in bs.buildings:
		if x["def"]["role"] != "wall":
			bs.damage_building(x, 1e9)
	_check.call(bs.percent == 100 and bs.stars == 3, "100% destruction awards 3 stars")
	bs.step(0.05)
	_check.call(bs.stage == "over", "battle ends at 100% destruction")

	# 8. Loot released proportionally
	var bl := RaidBattle.new(0)
	var kosha: Dictionary = {}
	for x in bl.buildings:
		if x["kind"] == "kosha":
			kosha = x
			break
	bl.damage_building(kosha, float(kosha["maxHp"]) * 0.5)
	_check.call(bl.gold > 0.0, "damaging Kosha releases gold")
	bl.damage_building(kosha, float(kosha["maxHp"]))
	_check.call(absf(bl.gold - float(kosha["goldMax"])) < 1.0, "destroying Kosha releases full gold")

	# 9. Chapters 1-3 winnable by full-army deploy
	for c in [0, 1, 2]:
		var bw := RaidBattle.new(c)
		_deploy_all(bw)
		_run(bw, 200.0)
		_check.call(bw.stage == "over" and bw.stars >= 1, "chapter %d winnable by full-army deploy (%d stars, %d%%)" % [c + 1, bw.stars, bw.percent])

	# 10. Unlocking, distance helper, star persistence, and scene load
	_check.call(RaidBattle.unlocked_fortress([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]) == 0, "starts with fortress 1 unlocked")
	_check.call(RaidBattle.unlocked_fortress([1, 3, 0, 0, 0, 0, 0, 0, 0, 0]) == 2, "unlocks next fortress after any star")
	_check.call(is_equal_approx(RaidBattle.dist_to_building(0.0, 0.0, {"x": 1, "y": 0, "size": 2}), 1.0), "dist_to_building measures to footprint edge")

	var test_path := "user://raid_stars_test.json"
	RaidBattle.save_raid_stars([3, 2, 1, 0, 0, 0, 0, 0, 0, 0], test_path)
	var loaded := RaidBattle.load_raid_stars(test_path)
	_check.call(loaded.size() == 10 and loaded[0] == 3 and loaded[1] == 2 and loaded[2] == 1 and loaded[3] == 0, "raid stars save/load round-trips via user://")
	if FileAccess.file_exists(test_path):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(test_path))

	var scene_res := load("res://scenes/Raid.tscn") as PackedScene
	_check.call(scene_res != null, "Raid.tscn loads")
	if scene_res != null:
		var inst := scene_res.instantiate()
		_check.call(inst is RaidScene, "Raid.tscn instantiates RaidScene")
		if inst is RaidScene:
			var rs := inst as RaidScene
			var vs := Vector2(1680.0, 720.0)
			var probe_tile := Vector2(12.5, 9.25)

			# Zoom 1.0x, no pan
			rs.reset_view()
			var s1 := rs.tile_to_screen(probe_tile, vs)
			var t1 := rs.screen_to_tile(s1, vs)
			_check.call(t1.distance_to(probe_tile) < 0.001, "screen_to_tile matches at zoom 1.0x")

			# Zoom 1.6x with pan offset
			var pan := Vector2(-240.0, -110.0)
			rs.set_view(1.6, pan, vs)
			_check.call(is_equal_approx(rs.view_zoom, 1.6) and rs.view_pan.distance_to(pan) < 0.001, "set_view applies zoom 1.6x and pan")
			var s2 := rs.tile_to_screen(probe_tile, vs)
			var t2 := rs.screen_to_tile(s2, vs)
			_check.call(t2.distance_to(probe_tile) < 0.001, "screen_to_tile matches at zoom 1.6x with pan")
			_check.call(s2.distance_to(s1) > 10.0, "zoom and pan move screen projection")

			# Clamping & reset
			rs.set_view(3.0, Vector2(100.0, 100.0), vs)
			_check.call(is_equal_approx(rs.view_zoom, RaidScene.MAX_ZOOM) and rs.view_pan == Vector2.ZERO, "zoom clamps to 1.8x and pan clamps inside field")
			rs.reset_view()
			_check.call(is_equal_approx(rs.view_zoom, 1.0) and rs.view_pan == Vector2.ZERO, "reset_view restores 1.0x and zero pan")
		inst.free()

	# 11. Procedural RaidSfx: every named sound builds, are non-empty, and under 1.5 s
	var sfx_map := RaidSfx.build_all()
	_check.call(sfx_map.size() == RaidSfx.NAMES.size() and sfx_map.size() >= 12, "RaidSfx builds every sound it names")
	for sfx_name in RaidSfx.NAMES:
		var wav: AudioStreamWAV = sfx_map.get(sfx_name)
		var ok := wav != null and wav.data.size() > 0 and wav.get_length() > 0.0 and wav.get_length() < 1.5
		_check.call(ok, "RaidSfx '%s' is non-empty and under 1.5 s (%.2fs)" % [sfx_name, wav.get_length() if wav != null else 0.0])

	_run_armoury()
	_run_commanders()
	_run_terrain()
	_run_guide()
	_run_map()
	_run_tips()
	_run_rule_parity()


static func _place(b: RaidBattle, id: String, x: float, y: float) -> Dictionary:
	b.army[id] = maxi(1, int(b.army[id]))
	b.deploy(id, 0.5, 0.5)
	var t: Dictionary = b.troops[b.troops.size() - 1]
	t["x"] = x
	t["y"] = y
	t["spawnT"] = 1.0
	return t


## A troop that neither walks nor fights back, and cannot die.
static func _dummy(t: Dictionary) -> void:
	var d: Dictionary = t["def"].duplicate()
	d["speed"] = 0.0
	d["damage"] = 0.0
	t["def"] = d
	t["hp"] = 1e6
	t["maxHp"] = 1e6


# 12. Armoury: saved treasury and troop levels (mirrors tests/raidArmoury.test.ts)
func _run_armoury() -> void:
	var old := RaidBattle.parse_progress(JSON.stringify({"stars": [3, 1, 9, -2]}))
	_check.call(old["stars"][0] == 3 and old["stars"][2] == 3 and old["stars"][3] == 0 and int(old["gold"]) == 0 and int(old["levels"]["gaja"]) == 1, "old star-only saves load with an empty treasury")
	_check.call(int(RaidBattle.parse_progress("not json")["levels"]["padati"]) == 1, "a corrupt save starts fresh")
	var q := RaidBattle.parse_progress(JSON.stringify({"gold": 50.7, "grain": "x", "levels": {"padati": 99, "vanara": 0}}))
	_check.call(int(q["gold"]) == 50 and int(q["grain"]) == 0 and int(q["levels"]["padati"]) == RaidModel.MAX_TROOP_LEVEL and int(q["levels"]["vanara"]) == 1, "save values are cleaned and clamped")

	var p := RaidBattle.fresh_progress()
	var improved := RaidBattle.bank_raid(p, 2, 2, 400.9, 300.0)
	var again := RaidBattle.bank_raid(p, 2, 1, 100.0, 100.0)
	_check.call(improved and not again and int(p["stars"][2]) == 2 and int(p["gold"]) == 500 and int(p["grain"]) == 400, "loot banks every raid and the best stars stay")

	var u := RaidBattle.fresh_progress()
	_check.call(not RaidBattle.buy_upgrade(u, "padati"), "upgrades need loot")
	u["gold"] = 1000000
	u["grain"] = 1000000
	var spent := 0
	for l in range(1, RaidModel.MAX_TROOP_LEVEL):
		spent += int(RaidModel.upgrade_cost("padati", l)["gold"])
	for _i in range(10):
		RaidBattle.buy_upgrade(u, "padati")
	_check.call(int(u["levels"]["padati"]) == RaidModel.MAX_TROOP_LEVEL and 1000000 - int(u["gold"]) == spent and RaidModel.upgrade_cost("padati", RaidModel.MAX_TROOP_LEVEL).is_empty(), "levels stop at the cap and cost what the table says")

	var weak := RaidBattle.new(0)
	var strong := RaidBattle.new(0, {"padati": 4})
	weak.deploy("padati", 0.5, 0.5)
	strong.deploy("padati", 0.5, 0.5)
	_check.call(float(weak.troops[0]["maxHp"]) == 120.0 and float(strong.troops[0]["maxHp"]) == round(120.0 * RaidModel.level_mul(4)), "levelled troops land with more hit points")

	var path := "user://raid_progress_test.json"
	RaidBattle.save_progress({"stars": [1, 0, 0, 0, 0, 0, 0, 0, 0, 0], "gold": 77, "grain": 66, "levels": {"gaja": 3}}, path)
	RaidBattle.save_raid_stars([2, 1], path)
	var back := RaidBattle.load_progress(path)
	_check.call(int(back["gold"]) == 77 and int(back["levels"]["gaja"]) == 3 and int(back["stars"][1]) == 1, "saving stars keeps the treasury and levels")
	DirAccess.remove_absolute(ProjectSettings.globalize_path(path))


# 13. Fortress commanders (mirrors tests/raidCommander.test.ts)
func _run_commanders() -> void:
	var names_ok := true
	var posts_ok := true
	for c in range(RaidModel.FORTRESS_COUNT):
		var b := RaidBattle.new(c)
		var cm: Dictionary = b.commander
		if str(cm["def"]["name"]) != RaidModel.FOE_NAMES[c]:
			names_ok = false
		if b.building_at(float(cm["x"]), float(cm["y"])) != null or b.can_deploy(float(cm["x"]), float(cm["y"])):
			posts_ok = false
	_check.call(names_ok, "each fortress is commanded by its foe")
	_check.call(posts_ok, "commanders stand on open ground where troops cannot land")

	var g := RaidBattle.new(0)
	var gc: Dictionary = g.commander
	var far := _place(g, "padati", 0.5, 0.5)
	_run(g, 3.0)
	_check.call(Vector2(float(gc["x"]) - float(gc["homeX"]), float(gc["y"]) - float(gc["homeY"])).length() < 0.2 and float(far["hp"]) == float(far["maxHp"]), "a commander stays at his post with no one near")
	var near := _place(g, "padati", float(gc["homeX"]) + RaidModel.COMMANDER_GUARD - 1.0, float(gc["homeY"]))
	_dummy(near)
	_run(g, 6.0)
	_check.call(gc["target"] == near and float(near["hp"]) < 1e6, "he goes for a troop inside his guard ring")

	var f := RaidBattle.new(1)
	var fc: Dictionary = f.commander
	for i in range(8):
		_place(f, "gaja", float(fc["x"]) + 0.6 * cos(float(i)), float(fc["y"]) + 0.6 * sin(float(i)))
	var before := f.gold
	var fell := false
	var t := 0.0
	while t < 40.0 and not fc["dead"]:
		f.step(0.05)
		t += 0.05
		for ev in f.consume_events():
			if ev["type"] == "cmd_fall":
				fell = true
	_check.call(fc["dead"] and fell and f.gold - before >= float(RaidModel.commander_bounty(1)), "troops fight back, he falls and pays his bounty")

	var r := RaidBattle.new(0)
	var rc: Dictionary = r.commander
	var rt := _place(r, "padati", float(rc["x"]) + 0.6, float(rc["y"]))
	_dummy(rt)
	r.damage_commander(float(rc["maxHp"]) * 0.6)
	_run(r, 0.2)
	_check.call(rc["def"]["ability"] == "rage" and rc["raged"] and float(rc["rageT"]) > 0.0 and float(rc["hp"]) > float(rc["maxHp"]) * 0.6, "rage heals him once below half health")

	var v := RaidBattle.new(5)
	var vc: Dictionary = v.commander
	var va := _place(v, "gaja", float(vc["x"]) + 2.5, float(vc["y"]))
	_dummy(va)
	vc["abilityCd"] = 0.0
	_run(v, 0.1)
	var queued := v.strikes.size() == 1
	var hp0 := float(va["hp"])
	_run(v, 1.2)
	_check.call(vc["def"]["ability"] == "volley" and queued and v.strikes.is_empty() and float(va["hp"]) < hp0, "an arrow volley lands on the troop he shoots at")

	var q := RaidBattle.new(2)
	var qc: Dictionary = q.commander
	var ts: Array = []
	for i in range(3):
		var tq := _place(q, "gaja", float(qc["x"]) + 0.9 + float(i) * 0.4, float(qc["y"]))
		_dummy(tq)
		ts.append(tq)
	qc["abilityCd"] = 0.0
	_run(q, 0.06)
	var all_hit := true
	for tq in ts:
		if float(tq["hp"]) >= 1e6:
			all_hit = false
	_check.call(qc["def"]["ability"] == "quake" and all_hit, "a ground quake hurts every troop near him")


# 14. Banked slopes, moats, spiked gates and busy troops (mirrors tests/raidTerrain.test.ts)
func _run_terrain() -> void:
	var g := RaidModel.GRID
	var lay_ok := true
	for c in range(RaidModel.FORTRESS_COUNT):
		var p := RaidModel.fortress_plan(c)
		var slopes := (p["terrain"] as Array).count(RaidModel.TERRAIN_SLOPE)
		var moat := (p["terrain"] as Array).count(RaidModel.TERRAIN_MOAT)
		var gates := 0
		for bp in p["buildings"]:
			if bp["kind"] == "kantaka":
				gates += 1
		if (slopes > 20) != (c >= 1) or (moat > 20) != (c >= 6) or (gates > 0) != (c >= 4):
			lay_ok = false
	_check.call(lay_ok, "slopes from durg 2, a moat from durg 7, spiked gates on walled forts")

	var under_ok := true
	for c in range(RaidModel.FORTRESS_COUNT):
		var b := RaidBattle.new(c)
		for j in range(g):
			for i in range(g):
				if b.building_at(float(i) + 0.5, float(j) + 0.5) != null and int(b.terrain[j * g + i]) != 0:
					under_ok = false
	_check.call(under_ok, "no ground feature lies under a building")

	var m := RaidBattle.new(7)
	var mi: int = m.terrain.find(RaidModel.TERRAIN_MOAT)
	_check.call(mi >= 0 and not m.can_deploy(float(mi % g) + 0.5, float(mi / g) + 0.5), "no landing in the moat")

	var walk := func(on_slope: bool) -> float:
		var w := RaidBattle.new(4)
		var idx: int = w.terrain.find(RaidModel.TERRAIN_SLOPE if on_slope else 0)
		var t := _place(w, "padati", float(idx % g) + 0.5, float(idx / g) + 0.5)
		t["path"] = [Vector2(float(t["x"]) + 3.0, float(t["y"]))]
		t["repathIn"] = 99.0
		for bd in w.buildings:
			if bd["def"]["role"] == "core":
				t["target"] = bd
		var x0 := float(t["x"])
		w.step(0.1)
		return float(t["x"]) - x0
	var slow: float = walk.call(true)
	var flat: float = walk.call(false)
	_check.call(absf(slow - flat * 0.5) < 0.005 and flat > 0.0, "a footman climbs the bank at half pace")

	var gb := RaidBattle.new(5)
	var gate: Dictionary = {}
	for bd in gb.buildings:
		if bd["kind"] == "kantaka":
			gate = bd
			break
	var el := _place(gb, "gaja", float(gate["x"]) + 0.5, float(gate["y"]) - 0.9)
	if gb.building_at(float(el["x"]), float(el["y"])) != null:
		el["y"] = float(gate["y"]) + 1.9
	el["cd"] = 0.0
	el["target"] = gate
	gb.commander["dead"] = true
	var hp0 := float(el["hp"])
	var ghp0 := float(gate["hp"])
	gb.step(0.02)
	var dealt := ghp0 - float(gate["hp"])
	_check.call(dealt > 0.0 and absf((hp0 - float(el["hp"])) - dealt * RaidModel.KANTAKA_RECOIL) < 0.01, "the spiked gate bites the elephant ramming it")

	var idle := 0
	for c in [2, 6, 9]:
		var b := RaidBattle.new(c, {"padati": 3, "dhanurdhara": 3, "ashvarohi": 3, "gaja": 3, "vanara": 3})
		_deploy_all(b)
		var last := {}
		var f := 0
		while f < 60 * 150 and b.stage != "over":
			b.step(1.0 / 60.0)
			f += 1
			for t in b.troops:
				var tid: int = int(t["id"])
				var st: Array = last.get(tid, [float(t["x"]), float(t["y"]), 0.0])
				var moved := Vector2(float(t["x"]) - float(st[0]), float(t["y"]) - float(st[1])).length()
				var still: float = float(st[2]) + 1.0 / 60.0 if (not t["attacking"] and moved < 0.002 and float(t["spawnT"]) > 0.5) else 0.0
				if still > 2.0:
					idle += 1
				last[tid] = [float(t["x"]), float(t["y"]), still]
	_check.call(idle == 0, "no troop stands about while buildings remain (idle frames: %d)" % idle)


# 15. First-raid guide (mirrors tests/raidGuide.test.ts)
static func _guide_land(b: RaidBattle, id: String, n: int) -> void:
	var s := RaidGuide.landing_spot(b)
	b.selected = {"kind": "troop", "id": id}
	for i in range(n):
		b.deploy(id, s.x, s.y)


func _run_guide() -> void:
	_check.call(not RaidGuide.new(false).is_active() and RaidGuide.new(false).view(RaidBattle.new(0)).is_empty(), "the guide is off unless started")
	_check.call(RaidBattle.fresh_progress()["guided"] == false, "new players have not been guided")

	var b := RaidBattle.new(0)
	var g := RaidGuide.new(true)
	var walk_ok: bool = g.view(b)["step"] == "palace" and g.view(b)["anchor"]["kind"] == "tile"
	g.next()
	walk_ok = walk_ok and g.step == "land"
	_guide_land(b, "padati", RaidGuide.GUIDE_LAND - 1)
	g.update(b, 0.1)
	walk_ok = walk_ok and g.step == "land"
	_guide_land(b, "padati", 1)
	g.update(b, 0.1)
	walk_ok = walk_ok and g.step == "archers" and g.view(b)["anchor"]["id"] == "raid-troop-dhanurdhara"
	b.selected = {"kind": "troop", "id": "dhanurdhara"}
	g.update(b, 0.1)
	walk_ok = walk_ok and g.step == "land_archers"
	_guide_land(b, "dhanurdhara", RaidGuide.GUIDE_LAND)
	g.update(b, 0.1)
	walk_ok = walk_ok and g.step == "astra" and g.view(b)["anchor"]["id"] == "raid-spell-agneya"
	b.cast("agneya", 12.0, 12.0)
	g.update(b, 0.1)
	walk_ok = walk_ok and g.step == "commander"
	g.next()
	g.next()
	walk_ok = walk_ok and g.view(b).is_empty()
	b.surrender()
	g.update(b, 0.1)
	walk_ok = walk_ok and g.view(b)["step"] == "results" and g.is_finished()
	g.next()
	walk_ok = walk_ok and not g.is_active()
	_check.call(walk_ok, "the guide walks the first raid step by step")

	var e := RaidBattle.new(0)
	var eg := RaidGuide.new(true)
	e.surrender()
	eg.update(e, 0.1)
	var sk := RaidGuide.new(true)
	sk.skip()
	_check.call(eg.step == "results" and sk.is_finished(), "the guide jumps to results when the raid ends, and skipping ends it")

	var lb := RaidBattle.new(0)
	var spot := RaidGuide.landing_spot(lb)
	var far := Vector2(spot.x - float(lb.commander["homeX"]), spot.y - float(lb.commander["homeY"])).length() > RaidModel.COMMANDER_GUARD
	_check.call(lb.can_deploy(spot.x, spot.y) and far, "the guide points at open ground outside the commander's ring")

	var saved_ok: bool = RaidBattle.parse_progress('{"stars":[0],"guided":true}')["guided"] == true
	saved_ok = saved_ok and RaidBattle.parse_progress('{"stars":[2,0]}')["guided"] == true
	saved_ok = saved_ok and RaidBattle.parse_progress('{"stars":[0]}')["guided"] == false
	_check.call(saved_ok, "the guide is saved as seen; old saves with stars count as guided")


func _run_map() -> void:
	_check.call(RaidMap.NODES.size() == RaidModel.FORTRESS_COUNT, "the Durg map has a node for every fortress")
	var fits := true
	for sz in [Vector2(1280, 720), Vector2(780, 360), Vector2(1920, 1080), Vector2(640, 360)]:
		var lay := RaidMap.layout(sz.x, sz.y)
		var r := float(lay["r"])
		var card: Rect2 = lay["card"]
		var nodes: Array = lay["nodes"]
		for i in range(nodes.size()):
			var n: Vector2 = nodes[i]
			fits = fits and n.x - r * 1.4 >= 0.0 and n.x + r * 1.4 <= sz.x
			fits = fits and n.y - r * 1.5 > (38.0 if bool(lay["short"]) else 50.0) and n.y + r * 1.25 < card.position.y
			for j in range(i + 1, nodes.size()):
				fits = fits and n.distance_to(nodes[j]) > r * 2.4
	_check.call(fits, "map durgs stay on screen, apart, and clear of the header and card")
	var lay0 := RaidMap.layout(1280, 720)
	var taps := RaidMap.node_at(lay0, 2.0, 2.0) == -1
	for i in range(lay0["nodes"].size()):
		var n: Vector2 = lay0["nodes"][i]
		taps = taps and RaidMap.node_at(lay0, n.x, n.y) == i
	_check.call(taps, "a tap finds the durg under it and nothing on empty paper")
	var loot_ok := str(RaidMap.durg_info(0)["foe"]) == "Susharma" and str(RaidMap.durg_info(0)["name"]) == "Susharma's Durg"
	for c in range(RaidModel.FORTRESS_COUNT):
		var lt := RaidBattle.new(c).loot_total()
		var info := RaidMap.durg_info(c)
		loot_ok = loot_ok and int(info["gold"]) == int(lt["gold"]) + RaidModel.commander_bounty(c)
		loot_ok = loot_ok and int(info["grain"]) == int(lt["grain"]) + RaidModel.commander_bounty(c)
	_check.call(loot_ok, "map cards show each durg's commander and the loot a full raid carries off")
	var kinds_ok: bool = RaidMap.DURG_EPITHETS.size() == RaidModel.FORTRESS_COUNT
	var used := {}
	for c in range(RaidModel.FORTRESS_COUNT):
		var info := RaidMap.durg_info(c)
		kinds_ok = kinds_ok and str(info["archetype"]) == RaidModel.archetype_for(c) and RaidModel.ARCHETYPES.has(info["archetype"]) and str(info["epithet"]).length() > 3
		used[info["archetype"]] = true
	_check.call(kinds_ok and used.size() == RaidModel.ARCHETYPES.size(), "every durg's card names its archetype, and every archetype is on the road")

	# Fire burns only while the battle runs.
	var fb := RaidBattle.new(2)
	fb.stage = "battle"
	var camp: Dictionary = {}
	for x in fb.buildings:
		if x["kind"] == "shivir" or x["kind"] == "anna":
			camp = x
			break
	camp["burnT"] = 10.0
	fb.step(0.5)
	var burnt := float(camp["hp"]) < float(camp["maxHp"])
	fb.surrender()
	var frozen := [float(camp["hp"]), fb.gold, fb.grain, fb.percent, fb.stars]
	for i in range(600):
		fb.step(1.0 / 60.0)
	_check.call(burnt and frozen == [float(camp["hp"]), fb.gold, fb.grain, fb.percent, fb.stars], "fire spreads damage in battle and stops once the raid is over")
	# A Tapa-Stambha ward cuts Agneyastra to a quarter.
	var dmg := []
	for wards_up in [false, true]:
		var wb := RaidBattle.new(5)
		var wards: Array = wb.buildings.filter(func(x): return x["kind"] == "tapa_stambha")
		var target: Dictionary = {}
		for x in wb.buildings:
			if x["kind"] in ["tapa_stambha", "shivir", "anna"] or x["def"]["role"] == "wall":
				continue
			for w in wards:
				if Vector2(float(w["x"]) + float(w["size"]) * 0.5 - float(x["x"]) - float(x["size"]) * 0.5, float(w["y"]) + float(w["size"]) * 0.5 - float(x["y"]) - float(x["size"]) * 0.5).length() <= RaidModel.STAMBHA_RADIUS - 0.5:
					target = x
			if not target.is_empty():
				break
		if not wards_up:
			for w in wards:
				w["destroyed"] = true
		target["hp"] = 1e9
		target["maxHp"] = 1e9
		wb.spells["agneya"] = 1
		wb.cast("agneya", float(target["x"]) + float(target["size"]) * 0.5, float(target["y"]) + float(target["size"]) * 0.5)
		for i in range(400):
			wb.step(1.0 / 60.0)
		dmg.append(1e9 - float(target["hp"]))
	_check.call(absf(float(dmg[0]) - RaidModel.AGNEYA_TOTAL) < 30.0 and absf(float(dmg[1]) - float(dmg[0]) * 0.25) < 15.0, "a Tapa-Stambha ward cuts Agneyastra to a quarter (%d vs %d)" % [int(dmg[1]), int(dmg[0])])
	var rising := true
	var prev := {"gold": 0.0, "grain": 0.0}
	for c in range(RaidModel.FORTRESS_COUNT):
		var lt := RaidBattle.new(c).loot_total()
		var want := RaidModel.loot_target(c)
		rising = rising and absf(float(lt["gold"]) - float(want["gold"])) <= 5.0 and absf(float(lt["grain"]) - float(want["grain"])) <= 5.0
		rising = rising and float(lt["gold"]) > float(prev["gold"]) and float(lt["grain"]) > float(prev["grain"])
		prev = lt
	_check.call(rising, "every durg down the road holds more loot, close to its target")

func _run_tips() -> void:
	var text_ok := true
	for id in RaidTips.ORDER:
		text_ok = text_ok and str(RaidTips.TIPS[id]["title"]).length() > 0 and str(RaidTips.TIPS[id]["text"]).length() > 20
	_check.call(text_ok, "every first-meeting tip has a title and text")
	var anchor_ok := true
	for c in range(RaidModel.FORTRESS_COUNT):
		var b := RaidBattle.new(c)
		var at := RaidTips.anchors(b)
		var has_kantaka := false
		for bd in b.buildings:
			if bd["kind"] == "kantaka":
				has_kantaka = true
		if at.has("slope"):
			anchor_ok = anchor_ok and b.terrain_at(at["slope"].x, at["slope"].y) == RaidModel.TERRAIN_SLOPE
		if at.has("moat"):
			anchor_ok = anchor_ok and b.terrain_at(at["moat"].x, at["moat"].y) == RaidModel.TERRAIN_MOAT
		anchor_ok = anchor_ok and at.has("slope") == b.terrain.has(RaidModel.TERRAIN_SLOPE)
		anchor_ok = anchor_ok and at.has("moat") == b.terrain.has(RaidModel.TERRAIN_MOAT)
		anchor_ok = anchor_ok and at.has("kantaka") == has_kantaka
	_check.call(anchor_ok, "tips point at a tile of the ground they explain, on every durg that has it")
	_check.call(RaidTips.pending(RaidBattle.new(0), []) == "", "no tip on the first durg, where the guide teaches")
	var once_ok := true
	for c in range(1, RaidModel.FORTRESS_COUNT):
		var b := RaidBattle.new(c)
		var seen: Array = []
		var t := RaidTips.pending(b, seen)
		while t != "":
			once_ok = once_ok and not seen.has(t)
			seen.append(t)
			t = RaidTips.pending(b, seen)
	_check.call(once_ok, "each durg's tips come one at a time and never twice")
	var p := RaidBattle.parse_progress(JSON.stringify({"stars": [1], "tips": ["moat", "slope", "moat", 7, ""]}))
	_check.call(RaidBattle.fresh_progress()["tips"] == [] and p["tips"] == ["moat", "slope"], "seen tips are saved; older saves start with none")


static func _first(b: RaidBattle, kind: String) -> Dictionary:
	for x in b.buildings:
		if x["kind"] == kind and not x["destroyed"]:
			return x
	return {}


static func _hero_battle(c: int, id: String) -> RaidBattle:
	var b := RaidBattle.new(c, {}, id)
	b.deploy_hero(0.5, 0.5)
	return b


static func _count_events(b: RaidBattle, type: String) -> int:
	var n := 0
	for ev in b.consume_events():
		if ev["type"] == type:
			n += 1
	return n


## Distance a troop walks in one step over open ground, with or without rubble under it.
static func _rubble_walk(id: String, on_rubble: bool) -> float:
	var b := RaidBattle.new(4)
	var t := _place(b, id, 0.5, 0.5)
	t["target"] = _first(b, "rajmahal")
	t["path"] = [Vector2(3.5, 0.5)]
	t["repathIn"] = 99.0
	if on_rubble:
		b.rubble[0] = true
	b.step(0.1)
	return float(t["x"]) - 0.5


## Lands one splash shot on a troop from `gap` tiles to its left; returns how far it was shoved.
static func _splash_shove(b: RaidBattle, t: Dictionary, kind: String, gap: float) -> float:
	var x0 := float(t["x"])
	b.shots = [{
		"id": 99999, "kind": kind, "x0": x0 - gap, "y0": float(t["y"]), "x1": x0 - gap, "y1": float(t["y"]),
		"t": 1.0, "dur": 1.0, "arc": 0.2, "damage": 1.0, "splash": 0.9, "troopId": -1, "buildingId": -1,
	}]
	b._step_shots(0.05)
	return float(t["x"]) - x0


# 16. Rules kept in step with src/raid/engine.ts
func _run_rule_parity() -> void:
	# Breach rubble
	var rb := RaidBattle.new(4)
	var rw := _first(rb, "wall")
	var rg := _first(rb, "kantaka")
	var laid := true
	for w in [rw, rg]:
		rb.damage_building(w, 1e9)
		var at := int(w["y"]) * RaidModel.GRID + int(w["x"])
		laid = laid and rb.rubble.has(at) and rb.building_at(float(w["x"]) + 0.5, float(w["y"]) + 0.5) == null
	var before_house := rb.rubble.size()
	rb.damage_building(_first(rb, "kosha"), 1e9)
	_check.call(laid and rb.rubble.size() == before_house, "fallen walls and gates, and nothing else, leave passable rubble")
	var foot_flat := _rubble_walk("padati", false)
	var foot_rubble := _rubble_walk("padati", true)
	_check.call(foot_flat > 0.0 and absf(foot_rubble - foot_flat * 0.72) < 0.001, "rubble slows a footman to 72% pace")
	var free_ok := true
	for id in ["vanara", "mahagaja"]:
		var open_walk := _rubble_walk(id, false)
		free_ok = free_ok and open_walk > 0.0 and absf(_rubble_walk(id, true) - open_walk) < 0.001
	_check.call(free_ok, "Vanaras and Mahagajas ignore rubble")

	# Hero clash
	var hc := _hero_battle(0, "indrajit")
	hc.consume_events()
	hc.step(0.05)
	var early := _count_events(hc, "hero_clash")
	hc.hero["x"] = float(hc.commander["x"]) - 2.0
	hc.hero["y"] = float(hc.commander["y"])
	hc.step(0.05)
	var met := _count_events(hc, "hero_clash")
	hc.step(0.05)
	_check.call(early == 0 and met == 1 and _count_events(hc, "hero_clash") == 0, "hero and commander clash once, when they first come close")

	# Heroes: scaling, armour and abilities
	var ar := _hero_battle(5, "arjuna")
	_check.call(is_equal_approx(float(ar.hero["maxHp"]), 1344.0) and is_equal_approx(float(ar.hero["power"]), 1.4), "heroes grow 8% stronger with each durg")
	_check.call(is_equal_approx(float(ar.hero["def"]["favouriteMul"]), 1.25) and ar.hero["def"]["blurb"] == RaidModel.hero_for("arjuna")["abilityBlurb"], "heroes hit their favourite targets 25% harder")
	var fired := ar.trigger_hero_ability()
	var volley_ok := fired and ar.shots.size() == 3 and bool(ar.shots[0].get("atCommander", false))
	for i in range(ar.shots.size()):
		volley_ok = volley_ok and is_equal_approx(float(ar.shots[i]["damage"]), 245.0)
		volley_ok = volley_ok and (i == 0 or int(ar.shots[i]["buildingId"]) >= 0)
	_check.call(volley_ok and is_equal_approx(float(ar.hero["heroActiveT"]), 6.0) and not ar.trigger_hero_ability(), "Gandiva Volley looses three shafts, once per raid")

	var ka := _hero_battle(0, "karna")
	var armor0 := float(ka.hero["armor"])
	ka.trigger_hero_ability()
	_check.call(armor0 == 200.0 and float(ka.hero["armor"]) == 620.0 and ka.shots.size() == 1, "Karna is born armoured, and his Kavacha adds 420 with a Vasavi lance")

	var bh := _hero_battle(0, "bhishma")
	bh._damage_troop(bh.hero, 1e6)
	var stood: bool = float(bh.hero["hp"]) == 1.0 and float(bh.hero["heroActiveT"]) >= 3.5
	bh._damage_troop(bh.hero, 1e6)
	_check.call(stood and float(bh.hero["hp"]) <= 0.0, "Iccha Mrityu holds Bhishma at 1 hit point, once")

	var dr := _hero_battle(0, "drona")
	dr.trigger_hero_ability()
	var ra := _hero_battle(0, "ravana")
	ra.trigger_hero_ability()
	_check.call(dr.zones.size() == 1 and dr.zones[0]["spell"] == "vayavya" and ra.zones.size() == 1 and ra.zones[0]["spell"] == "agneya", "rally raises a wind of haste and wrath a ring of fire")

	var qu := _hero_battle(2, "bhagadatta")
	var qw := _first(qu, "wall")
	qu.hero["x"] = float(qw["x"]) + 0.5
	qu.hero["y"] = float(qw["y"]) + 0.5
	qu.trigger_hero_ability()
	_check.call(qw["destroyed"], "a hero's quake shatters the walls round him")

	var kq := _hero_battle(0, "kumbhakarna")
	kq.hero["x"] = float(kq.commander["x"])
	kq.hero["y"] = float(kq.commander["y"])
	var kq_cmd0 := float(kq.commander["hp"])
	kq.trigger_hero_ability()
	_check.call(absf((kq_cmd0 - float(kq.commander["hp"])) - 280.0) < 0.5 and is_equal_approx(float(kq.hero["heroActiveT"]), 4.0), "Kumbhakarna quake deals 280*power to commander with 4.0s active")

	var ic := _hero_battle(0, "indrajit")
	ic.hero["x"] = float(ic.commander["homeX"]) + 1.0
	ic.hero["y"] = float(ic.commander["homeY"])
	ic.hero["spawnT"] = 1.0
	ic.trigger_hero_ability()
	ic._step_commander(0.05)
	_check.call(ic.commander["target"] == null and is_equal_approx(float(ic.hero["heroActiveT"]), 5.0) and ic.shots.size() == 3, "Indrajit cloak hides him from the commander and looses three shafts")

	var aw := _hero_battle(0, "ashwatthama")
	aw.hero["hp"] = float(aw.hero["maxHp"]) - 100.0
	aw._step_troops(0.5)
	_check.call(absf(float(aw.hero["maxHp"]) - float(aw.hero["hp"]) - 88.0) < 0.01, "Ashvatthama mends 24 hit points a second")

	# Astras
	var pv := RaidBattle.new(4)
	var pw := _first(pv, "wall")
	pw["hp"] = 1e6
	pw["maxHp"] = 1e6
	pv.spells["parvata"] = 1
	pv.cast("parvata", float(pw["x"]) + 0.5, float(pw["y"]) + 0.5)
	var pw_dmg := 1e6 - float(pw["hp"])
	var pv2 := RaidBattle.new(4)
	var pd := _first(pv2, "dhanush_burj")
	pd["hp"] = 1e6
	pd["maxHp"] = 1e6
	pv2.spells["parvata"] = 1
	pv2.cast("parvata", float(pd["x"]) + 1.5, float(pd["y"]) + 1.5)
	var pd_dmg := 1e6 - float(pd["hp"])
	_check.call(absf(pw_dmg - RaidModel.PARVATA_DAMAGE * 2.0) < 0.01 and absf(pd_dmg - RaidModel.PARVATA_DAMAGE) < 0.01, "Parvatastra hits walls twice as hard and buildings at 1x")

	var pv_br := RaidBattle.new(4)
	var slope_idx: int = pv_br.terrain.find(RaidModel.TERRAIN_SLOPE)
	pv_br.spells["parvata"] = 1
	pv_br.consume_events()
	pv_br.cast("parvata", float(slope_idx % RaidModel.GRID) + 0.5, float(slope_idx / RaidModel.GRID) + 0.5)
	var bridge_val := 0
	for ev in pv_br.consume_events():
		if ev["type"] == "terrain_bridge":
			bridge_val = int(ev.get("value", 0))
	_check.call(bridge_val > 0, "Parvatastra terrain_bridge event reports bridged tile count")

	var sm := RaidBattle.new(5)
	var st := _first(sm, "dhanush_burj")
	sm.cast("sammohana", float(st["x"]) + 1.5, float(st["y"]) + 1.5)
	sm.step(0.05)
	var dozing := float(st["sleepT"])
	_run(sm, 8.0)
	_check.call(dozing > 0.0 and dozing <= 0.35 and float(st["sleepT"]) == 0.0, "Sammohana's mist holds towers asleep only while it lasts")

	# Structures
	var mb := RaidBattle.new(4)
	mb.stage = "battle"
	var shrine := _first(mb, "mandir")
	for x in mb.buildings:
		if x["kind"] == "mandir" and x != shrine:
			x["destroyed"] = true
	var hurt := _first(mb, "dhanush_burj")
	hurt["x"] = shrine["x"]
	hurt["y"] = shrine["y"]
	hurt["hp"] = 100.0
	mb.commander["x"] = float(shrine["x"]) + float(shrine["size"]) * 0.5
	mb.commander["y"] = float(shrine["y"]) + float(shrine["size"]) * 0.5
	mb.commander["hp"] = 100.0
	mb.commander["maxHp"] = 1000.0
	mb.step(0.5)
	_check.call(absf(float(hurt["hp"]) - 100.0 - RaidModel.MANDIR_HEAL_RATE * 0.35) < 0.01 and absf(float(mb.commander["hp"]) - 100.0 - RaidModel.MANDIR_HEAL_RATE * 0.5) < 0.01, "a Mandir mends defences at 70% of its commander rate")

	var ab := RaidBattle.new(4)
	var kund := _first(ab, "agni_kund")
	var near_wall := _first(ab, "wall")
	var near_bldg := _first(ab, "kosha")
	near_wall["x"] = int(kund["x"]) - 1
	near_wall["y"] = int(kund["y"]) + 1
	near_wall["hp"] = 1e6
	near_wall["maxHp"] = 1e6
	near_bldg["x"] = int(kund["x"])
	near_bldg["y"] = int(kund["y"])
	near_bldg["hp"] = 1e6
	near_bldg["maxHp"] = 1e6
	ab.damage_building(kund, 1e9)
	_check.call(absf(1e6 - float(near_wall["hp"]) - RaidModel.AGNI_CHAIN_DAMAGE * 1.4) < 0.01 and absf(1e6 - float(near_bldg["hp"]) - RaidModel.AGNI_CHAIN_DAMAGE) < 0.01, "an erupting Agni Kund hits walls 40% harder and buildings at 1x")

	var twins := 0
	var stambha_ok := true
	for c in range(RaidModel.FORTRESS_COUNT):
		var n := 0
		for bp in RaidModel.fortress_plan(c)["buildings"]:
			if bp["kind"] == "tapa_stambha":
				n += 1
		stambha_ok = stambha_ok and (n >= 1) == (c >= 4)
		twins = n
	var ts_b := RaidBattle.new(4)
	var stambha := _first(ts_b, "tapa_stambha")
	var ts_def_ok: bool = not stambha.is_empty() and stambha["def"]["role"] == "defense" and float(stambha["def"]["hp"]) == 780.0
	ts_b.damage_building(stambha, 1e9)
	_check.call(stambha_ok and twins == 2 and ts_def_ok and absf(ts_b.raid_tapas - 18.0) < 0.01, "Tapa-Stambhas stand from durg 5, Lanka has two, role defense, 780 HP, 18 Tapas")

	# Defense shot trajectories (dur / arc parity)
	var db := RaidBattle.new(3)
	var shat := _first(db, "shataghni")
	var agni_k := _first(db, "agni_kund")
	var burj := _first(db, "dhanush_burj")
	for b in db.buildings:
		if b != shat and b != agni_k and b != burj and b["def"]["role"] == "defense":
			b["destroyed"] = true
	shat["cd"] = 0.0
	agni_k["cd"] = 0.0
	burj["cd"] = 0.0
	var bait_s := _place(db, "gaja", float(shat["x"]) + 1.5, float(shat["y"]) + 1.5 + 3.0)
	_dummy(bait_s)
	var bait_a := _place(db, "gaja", float(agni_k["x"]) + 1.5, float(agni_k["y"]) + 1.5 + 5.0)
	_dummy(bait_a)
	var bait_b := _place(db, "gaja", float(burj["x"]) + 1.5, float(burj["y"]) + 1.5 + 3.0)
	_dummy(bait_b)
	db._step_defenses(0.05)
	var arc_ok := false
	var saw_ball := false
	var saw_fire := false
	var saw_arrow := false
	for s in db.shots:
		if s["kind"] == "ball":
			saw_ball = is_equal_approx(float(s["arc"]), 0.28)
		elif s["kind"] == "fireball":
			saw_fire = is_equal_approx(float(s["arc"]), 4.5) and is_equal_approx(float(s["dur"]), 1.65)
		elif s["kind"] == "arrow":
			saw_arrow = is_equal_approx(float(s["arc"]), 0.85)
	arc_ok = saw_ball and saw_fire and saw_arrow
	_check.call(arc_ok, "defense shot trajectories match web dur and arc")

	# Raid Tapas
	var tp := RaidBattle.new(4)
	tp.damage_building(_first(tp, "dhanush_burj"), 1e9)
	var gains := [tp.raid_tapas]
	tp.damage_building(_first(tp, "mandir"), 1e9)
	gains.append(tp.raid_tapas)
	tp.damage_building(_first(tp, "rajmahal"), 1e9)
	gains.append(tp.raid_tapas)
	_check.call(gains == [12.0, 30.0, 38.0], "tapas flows 12 for defences, 18 for shrines and wards, 8 for the rest")
	var bn := RaidBattle.new(3)
	bn.spells["varuna"] = 0
	bn.add_raid_tapas(100.0, 12.0, 12.0)
	_check.call(int(bn.spells["varuna"]) == 1 and int(bn.spells["sammohana"]) == 0 and bn.raid_tapas == 0.0 and _count_events(bn, "tapas_boon") == 1, "a tapas boon refills the scarcest astra the durg allows")

	# Splash knockback
	var kb := RaidBattle.new(0)
	var foot := _place(kb, "padati", 1.5, 1.5)
	var ball := _splash_shove(kb, foot, "ball", 0.3)
	var el := _place(kb, "gaja", 1.5, 1.5)
	var cd0 := float(el["cd"])
	var fire := _splash_shove(kb, el, "fireball", 0.3)
	_check.call(absf(ball - 0.16) < 0.001 and absf(fire - 0.26) < 0.001 and absf(float(el["cd"]) - cd0 - 0.35) < 0.001, "blasts shove troops outward and fireballs stagger elephants")
	var wb := RaidBattle.new(0)
	var palace := _first(wb, "rajmahal")
	var pinned := _place(wb, "padati", float(palace["x"]) - 0.05, float(palace["y"]) + 1.5)
	_check.call(_splash_shove(wb, pinned, "ball", 0.3) == 0.0, "a blast never shoves a troop inside a building")
