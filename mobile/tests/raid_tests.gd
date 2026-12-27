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
	_run_hero_command_traits()
	_run_setu_bandha_tests()
	_run_synergy_pair_tests()
	_run_pratibimba_tests()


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


# 17. Passive Command Traits for all 10 Raid Heroes (mirrors tests/raidHeroTraits.test.ts)
static func _trait_arena(hero_id: String, chapter_idx: int = 0, keep: String = "") -> RaidBattle:
	var b := RaidBattle.new(chapter_idx, {}, hero_id)
	b.stage = "battle"
	b.commander["dead"] = true
	var kept := false
	for d in b.buildings:
		if d["def"]["role"] != "defense":
			continue
		if keep != "" and d["kind"] == keep and not kept:
			kept = true
		else:
			d["destroyed"] = true
	return b


static func _pin_unit(t: Dictionary, x: float, y: float) -> Dictionary:
	t["x"] = x
	t["y"] = y
	t["spawnT"] = 1.0
	var d: Dictionary = t["def"].duplicate()
	d["speed"] = 0.0
	t["def"] = d
	return t


static func _trait_troop(b: RaidBattle, id: String, x: float, y: float) -> Dictionary:
	b.army[id] = maxi(1, int(b.army[id]))
	b.deploy(id, 0.5, 0.5)
	return _pin_unit(b.troops[b.troops.size() - 1], x, y)


static func _trait_hero(b: RaidBattle, x: float, y: float) -> Dictionary:
	b.deploy_hero(0.5, 0.5)
	return _pin_unit(b.hero, x, y)


static func _trait_steps(b: RaidBattle, n: int, dt: float = 0.05) -> void:
	for _i in range(n):
		b.step(dt)


static func _trait_hit(b: RaidBattle, t: Dictionary, damage: float, extra: Dictionary = {}) -> float:
	t["hp"] = 10000.0
	t["maxHp"] = 10000.0
	var s := {
		"id": 90000, "kind": "arrow", "x0": float(t["x"]), "y0": float(t["y"]),
		"x1": float(t["x"]), "y1": float(t["y"]), "t": 0.2, "dur": 0.2, "arc": 1.0,
		"damage": damage, "splash": 0.0, "troopId": int(t["id"]), "buildingId": -1,
	}
	for k in extra.keys():
		s[k] = extra[k]
	b.shots.append(s)
	b.step(0.05)
	return 10000.0 - float(t["hp"])


func _run_hero_command_traits() -> void:
	print("Raid Hero Command Traits")

	# 1. Constants & metadata for all 10 heroes
	var consts_ok := (
		is_equal_approx(RaidModel.FOCUS_FIRE_RADIUS, 7.0)
		and is_equal_approx(RaidModel.TRAIT_ARJUNA_RANGE_MUL, 1.2)
		and is_equal_approx(RaidModel.TRAIT_KARNA_AURA_RADIUS, 4.0)
		and is_equal_approx(RaidModel.TRAIT_KARNA_TOWER_DMG_MUL, 0.85)
		and is_equal_approx(RaidModel.TRAIT_KARNA_MELEE_RANGE, 2.0)
		and is_equal_approx(RaidModel.TRAIT_BHISHMA_VOW_DUR, 6.0)
		and is_equal_approx(RaidModel.TRAIT_BHISHMA_ASPD_MUL, 1.35)
		and is_equal_approx(RaidModel.TRAIT_ASHWATTHAMA_PULSE_RADIUS, 4.0)
		and is_equal_approx(RaidModel.TRAIT_ASHWATTHAMA_HEAL_PS, 6.0)
		and is_equal_approx(RaidModel.TRAIT_BHAGADATTA_WALL_MUL, 1.25)
		and is_equal_approx(RaidModel.TRAIT_KUMBHAKARNA_KB_MUL, 0.5)
		and is_equal_approx(RaidModel.TRAIT_INDRAJIT_VEIL_DUR, 4.0)
		and is_equal_approx(RaidModel.TRAIT_INDRAJIT_VEIL_RADIUS, 4.0)
		and RaidModel.TRAIT_RAVANA_DEFENSE_TAPAS == 10
	)
	_check.call(consts_ok, "Command Trait constants match web 1:1")

	var hero_ids: Array = RaidModel.RAID_HEROES.keys()
	var trait_names: Dictionary = {}
	var meta_ok := hero_ids.size() == 10
	var timers_zero := true
	for hid in hero_ids:
		var hd: Dictionary = RaidModel.RAID_HEROES[hid]
		var tn := str(hd.get("trait_name", "")).strip_edges()
		var tb := str(hd.get("trait_blurb", "")).strip_edges()
		if tn.is_empty() or tb.is_empty():
			meta_ok = false
		trait_names[tn] = true
		var tbattle := RaidBattle.new(0, {}, str(hid))
		if tbattle.hero_vow_t != 0.0 or tbattle.mayavi_veil_t != 0.0:
			timers_zero = false
	_check.call(meta_ok and trait_names.size() == 10, "all 10 RAID_HEROES have distinct trait_name and non-empty trait_blurb")
	_check.call(timers_zero, "every hero battle starts with hero_vow_t and mayavi_veil_t at 0")

	# 2. Arjuna: Gandiva Sight
	var ba := _trait_arena("arjuna")
	var arj_ranged_ok := true
	for id in ["dhanurdhara", "mantrika"]:
		var tr := _trait_troop(ba, id, 2.0, 1.0)
		if absf(ba.troop_range(tr) - float(RaidModel.TROOPS[id]["range"]) * RaidModel.TRAIT_ARJUNA_RANGE_MUL) > 0.0001:
			arj_ranged_ok = false
	var arj_other_ok := true
	for id in ["padati", "gaja", "garuda"]:
		var tr := _trait_troop(ba, id, 2.0, 1.0)
		if absf(ba.troop_range(tr) - float(RaidModel.TROOPS[id]["range"])) > 0.0001:
			arj_other_ok = false
	var arj_self := _trait_hero(ba, 10.0, 1.0)
	arj_other_ok = arj_other_ok and absf(ba.troop_range(arj_self) - float(RaidModel.RAID_HEROES["arjuna"]["range"])) < 0.0001
	_check.call(arj_ranged_ok and arj_other_ok, "Arjuna Gandiva Sight boosts only allied Dhanurdhara & Mantrika range by +20%")

	var shoots_fn := func(hid: String, unit: String, dist: float) -> bool:
		var sb := _trait_arena(hid)
		var hall := _first(sb, "rajmahal")
		var arch := _trait_troop(sb, unit, float(hall["x"]) - dist, float(hall["y"]) + 2.0)
		arch["target"] = hall
		sb.step(0.05)
		return bool(arch["attacking"])
	var cmd_reach_fn := func(hid: String) -> bool:
		var cb := _trait_arena(hid)
		cb.commander["dead"] = false
		var dist := float(RaidModel.TROOPS["dhanurdhara"]["range"]) + float(RaidModel.TROOPS["dhanurdhara"]["radius"]) + float(cb.commander["def"]["radius"]) + 0.35
		var arch := _trait_troop(cb, "dhanurdhara", float(cb.commander["x"]) - dist, float(cb.commander["y"]))
		arch["cd"] = 0.0
		cb.commander["target"] = arch
		cb.step(0.05)
		for s in cb.shots:
			if bool(s.get("atCommander", false)):
				return true
		return false
	_check.call(
		shoots_fn.call("arjuna", "dhanurdhara", 4.0) and not shoots_fn.call("karna", "dhanurdhara", 4.0)
		and shoots_fn.call("arjuna", "mantrika", 4.7) and not shoots_fn.call("karna", "mantrika", 4.7)
		and cmd_reach_fn.call("arjuna") and not cmd_reach_fn.call("karna"),
		"Arjuna lets archers & Mantrikas shoot buildings and commanders from beyond their usual reach",
	)

	var bs_swap := RaidBattle.new(0, {}, "karna")
	var swapped := bs_swap.set_hero("arjuna")
	var swap_arch := _trait_troop(bs_swap, "dhanurdhara", 2.0, 1.0)
	_check.call(swapped and absf(bs_swap.troop_range(swap_arch) - float(RaidModel.TROOPS["dhanurdhara"]["range"]) * RaidModel.TRAIT_ARJUNA_RANGE_MUL) < 0.0001, "Arjuna trait follows set_hero while scouting")

	# 3. Karna: Kavacha Aura
	var bk := _trait_arena("karna")
	_trait_hero(bk, 10.0, 1.0)
	var k_in := _trait_hit(bk, _trait_troop(bk, "padati", 14.0, 1.0), 100.0)
	var k_out := _trait_hit(bk, _trait_troop(bk, "padati", 5.9, 1.0), 100.0)
	_check.call(absf(k_in - 85.0) < 0.01 and absf(k_out - 100.0) < 0.01, "Karna Kavacha Aura cuts arrow damage at <=4 tiles and not beyond")

	var kp := _trait_troop(bk, "padati", 12.0, 1.0)
	var k_ball := _trait_hit(bk, kp, 100.0, {"troopId": -1, "splash": 0.5, "kind": "ball"})
	var k_fire := _trait_hit(bk, kp, 100.0, {"troopId": -1, "splash": 0.5, "kind": "fireball"})
	var k_jwala := _trait_hit(bk, kp, 100.0, {"troopId": -1, "splash": 0.5, "kind": "jwala_ball"})
	bk.zones.clear()
	var k_nara := _trait_hit(bk, _trait_troop(bk, "narayani", 8.0, 1.0), 100.0)
	kp["hp"] = 10000.0
	kp["maxHp"] = 10000.0
	bk.zones.append({"id": 90001, "spell": "agneya", "enemyFire": true, "x": float(kp["x"]), "y": float(kp["y"]), "t": 0.0, "dur": 5.0, "radius": 0.5})
	bk.step(0.05)
	var k_ground := 10000.0 - float(kp["hp"])
	var kw := _trait_arena("karna", 6, "vayu_stambha")
	var kvayu := _first(kw, "vayu_stambha")
	var kq := _trait_troop(kw, "padati", float(kvayu["x"]) + 3.0, float(kvayu["y"]) + 1.0)
	_trait_hero(kw, float(kvayu["x"]) + 4.5, float(kvayu["y"]) + 1.0)
	kq["hp"] = 10000.0
	kq["maxHp"] = 10000.0
	kvayu["cd"] = 0.0
	kw.step(0.05)
	var k_vayu := 10000.0 - float(kq["hp"])
	var want_vayu := float(kvayu["def"]["damage"]) * RaidModel.defense_damage_mul(float(kw.plan["level"])) * 0.85
	var kat := _trait_arena("karna", 6, "astra_turret")
	var ktur := _first(kat, "astra_turret")
	var kqa := _trait_troop(kat, "padati", 10.0, 1.0)
	_trait_hero(kat, 12.0, 1.0)
	kqa["hp"] = 10000.0
	kqa["maxHp"] = 10000.0
	ktur["cd"] = 0.0
	kat.step(0.05)
	var k_astra := 10000.0 - float(kqa["hp"])
	var want_astra := float(ktur["def"]["damage"]) * RaidModel.defense_damage_mul(float(kat.plan["level"])) * 0.85
	var ksb := _trait_arena("karna", 4, "sahasra_burj")
	var ksah := _first(ksb, "sahasra_burj")
	var kqs := _trait_troop(ksb, "padati", float(ksah["x"]) + 3.0, float(ksah["y"]) + 1.0)
	_trait_hero(ksb, float(ksah["x"]) + 4.5, float(ksah["y"]) + 1.0)
	kqs["hp"] = 10000.0
	kqs["maxHp"] = 10000.0
	ksah["cd"] = 0.0
	_trait_steps(ksb, 15)
	var k_sahasra := 10000.0 - float(kqs["hp"])
	# Sahasra-Dhanush splits its 10-arrow fan across both Karna and the Padati in range (5 arrows each).
	var want_sahasra := float(ksah["def"]["damage"]) * RaidModel.defense_damage_mul(float(ksb.plan["level"])) * (float(ksah["def"]["volleyCount"]) * 0.5) * 0.85
	_check.call(
		absf(k_ball - 85.0) < 0.01
		and absf(k_fire - 85.0) < 0.01
		and absf(k_jwala - 85.0) < 0.01
		and absf(k_nara - 100.0 * 0.65 * 0.85) < 0.01
		and absf(k_ground - RaidModel.JWALA_FIRE_DPS * 0.05 * 0.85) < 0.01
		and absf(k_vayu - want_vayu) < 0.01
		and absf(k_astra - want_astra) < 0.01
		and absf(k_sahasra - want_sahasra) < 0.05,
		"Karna Kavacha Aura covers balls, fireballs, Jwala, ground fire, Vayu, Astra Turret & Sahasra and stacks with Narayani",
	)

	var bk_ex := _trait_arena("karna")
	var kh_ex := _trait_hero(bk_ex, 10.0, 1.0)
	var kp_ex := _trait_troop(bk_ex, "padati", 12.0, 1.0)
	var k_ranged := _trait_hit(bk_ex, _trait_troop(bk_ex, "dhanurdhara", 8.0, 1.0), 100.0)
	var k_mantrika := _trait_hit(bk_ex, _trait_troop(bk_ex, "mantrika", 8.5, 1.0), 100.0)
	var k_self_mul := bk_ex.tower_damage_mul(kh_ex)
	var k_alive_mul := bk_ex.tower_damage_mul(kp_ex)
	kh_ex["hp"] = 0.0
	var k_dead := _trait_hit(bk_ex, kp_ex, 100.0)
	var bk_undeployed := _trait_arena("karna")
	var k_un := _trait_hit(bk_undeployed, _trait_troop(bk_undeployed, "padati", 12.0, 1.0), 100.0)
	_check.call(
		absf(k_ranged - 100.0) < 0.01 and absf(k_mantrika - 100.0) < 0.01 and absf(k_self_mul - 1.0) < 0.001
		and absf(k_alive_mul - 0.85) < 0.001 and absf(k_dead - 100.0) < 0.01
		and absf(k_un - 100.0) < 0.01,
		"Karna aura excludes ranged allies (Dhanurdhara & Mantrika), himself, dead Karna, and undeployed Karna",
	)

	var bk_cmd := _trait_arena("karna")
	_trait_hero(bk_cmd, 10.0, 1.0)
	var k_cmd_shot := _trait_hit(bk_cmd, _trait_troop(bk_cmd, "padati", 12.0, 1.0), 100.0, {"fromCommander": true})
	var bc := _trait_arena("karna", 3)
	bc.commander["dead"] = false
	var ct := _trait_troop(bc, "padati", float(bc.commander["x"]) + 2.0, float(bc.commander["y"]))
	ct["hp"] = 10000.0
	ct["maxHp"] = 10000.0
	var cmd_arrows := 0
	var all_from_cmd := true
	for _i in range(40):
		bc.step(0.05)
		for s in bc.shots:
			if s["kind"] == "arrow":
				cmd_arrows += 1
				if not bool(s.get("fromCommander", false)):
					all_from_cmd = false
	_check.call(absf(k_cmd_shot - 100.0) < 0.01 and cmd_arrows > 0 and all_from_cmd, "Karna aura does not soften commander's own arrows")
	var bcm := _trait_arena("karna", 0)
	bcm.commander["dead"] = false
	var cm_vic := _trait_troop(bcm, "padati", float(bcm.commander["x"]) + 0.5, float(bcm.commander["y"]))
	_trait_hero(bcm, float(bcm.commander["x"]) + 2.0, float(bcm.commander["y"]))
	cm_vic["hp"] = 10000.0
	cm_vic["maxHp"] = 10000.0
	bcm.commander["cd"] = 0.0
	bcm.step(0.05)
	var k_cmd_melee := 10000.0 - float(cm_vic["hp"])
	var bgk := _trait_arena("karna", 5)
	var kgate := _first(bgk, "kantaka")
	kgate["hp"] = 1000000.0
	kgate["maxHp"] = 1000000.0
	var kel := _trait_troop(bgk, "gaja", float(kgate["x"]) - 0.5, float(kgate["y"]) + 0.5)
	_trait_hero(bgk, float(kgate["x"]) - 2.0, float(kgate["y"]) + 0.5)
	kel["hp"] = 10000.0
	kel["maxHp"] = 10000.0
	kel["target"] = kgate
	kel["cd"] = 0.0
	bgk.step(0.05)
	var kg_dealt := 1000000.0 - float(kgate["hp"])
	_check.call(
		absf(k_cmd_melee - float(bcm.commander["def"]["damage"]) * float(bcm.plan["level"])) < 0.01
		and kg_dealt > 0.0 and absf((10000.0 - float(kel["hp"])) - kg_dealt * RaidModel.KANTAKA_RECOIL) < 0.01,
		"Karna aura does not soften commander melee or Kantaka recoil",
	)

	# 4. Bhishma: Grandfather's Vow
	var blow_fn := func(b: RaidBattle) -> Dictionary:
		var hall := _first(b, "rajmahal")
		var t := _trait_troop(b, "padati", float(hall["x"]) - 0.5, float(hall["y"]) + 2.0)
		t["target"] = hall
		t["cd"] = 0.0
		var hp0 := float(hall["hp"])
		b.step(0.05)
		return {"cd": float(t["cd"]), "dealt": hp0 - float(hall["hp"])}

	var bbh := _trait_arena("bhishma")
	var bhh := _trait_hero(bbh, 10.0, 1.0)
	var plain: Dictionary = blow_fn.call(bbh)
	bhh["hp"] = 10.0
	bbh.shots.append({
		"id": 90002, "kind": "arrow", "x0": 1.0, "y0": 1.0, "x1": float(bhh["x"]), "y1": float(bhh["y"]),
		"t": 0.2, "dur": 0.2, "arc": 1.0, "damage": 500.0, "splash": 0.0, "troopId": int(bhh["id"]), "buildingId": -1,
	})
	bbh.step(0.05)
	var iccha_ok := not bool(bhh["vowReady"]) and absf(bbh.hero_vow_t - RaidModel.TRAIT_BHISHMA_VOW_DUR) < 0.0001
	bbh.troops = [bhh]
	var sworn: Dictionary = blow_fn.call(bbh)
	_check.call(
		iccha_ok
		and absf(float(plain["cd"]) - float(RaidModel.TROOPS["padati"]["interval"])) < 0.0001
		and absf(float(sworn["cd"]) - float(RaidModel.TROOPS["padati"]["interval"]) / RaidModel.TRAIT_BHISHMA_ASPD_MUL) < 0.0001
		and absf(float(sworn["dealt"]) - float(plain["dealt"])) < 0.0001,
		"Bhishma Iccha Mrityu triggers 6s +35% attack speed without changing blow damage",
	)

	var bbh_fall := _trait_arena("bhishma")
	var bhh2 := _trait_hero(bbh_fall, 10.0, 1.0)
	bhh2["hp"] = 0.0
	bbh_fall.step(0.05)
	var vow_start := bbh_fall.hero_vow_t
	_trait_steps(bbh_fall, 118)  # 5.9s
	var mid_mul := bbh_fall.attack_speed_mul()
	_trait_steps(bbh_fall, 4)    # 6.1s
	var end_blow: Dictionary = blow_fn.call(bbh_fall)
	_check.call(
		absf(vow_start - 6.0) < 0.0001 and absf(mid_mul - 1.35) < 0.0001
		and bbh_fall.hero_vow_t == 0.0 and absf(bbh_fall.attack_speed_mul() - 1.0) < 0.0001
		and absf(float(end_blow["cd"]) - float(RaidModel.TROOPS["padati"]["interval"])) < 0.0001,
		"Bhishma fall starts 6s Grandfather's Vow and expires cleanly",
	)

	var bbh_ren := _trait_arena("bhishma")
	var bhh3 := _trait_hero(bbh_ren, 10.0, 1.0)
	_trait_hit(bbh_ren, bhh3, 20000.0)
	_trait_steps(bbh_ren, 60)
	var vow_half := bbh_ren.hero_vow_t
	bhh3["hp"] = 0.0
	bbh_ren.step(0.05)
	var b_other_fall := _trait_arena("karna")
	_trait_hero(b_other_fall, 10.0, 1.0)["hp"] = 0.0
	b_other_fall.step(0.05)
	_check.call(
		absf(vow_half - 3.0) < 0.01 and absf(bbh_ren.hero_vow_t - 6.0) < 0.0001 and b_other_fall.hero_vow_t == 0.0,
		"Bhishma fall renews vow to 6s after Iccha Mrityu; other heroes do not trigger vow",
	)
	var bbh_jf := _trait_arena("bhishma")
	var bh_jf := _trait_hero(bbh_jf, 10.0, 1.0)
	bh_jf["vowReady"] = false
	bh_jf["hp"] = 0.05
	bbh_jf.zones.append({"id": 90010, "spell": "agneya", "enemyFire": true, "x": 10.0, "y": 1.0, "t": 0.0, "dur": 5.0, "radius": 1.0})
	bbh_jf.step(0.05)
	var bbh_sp := _trait_arena("bhishma")
	var bh_sp := _trait_hero(bbh_sp, 10.0, 1.0)
	bh_sp["vowReady"] = false
	bh_sp["hp"] = 5.0
	bbh_sp.shots.append({"id": 90011, "kind": "ball", "x0": 10.0, "y0": 1.0, "x1": 10.0, "y1": 1.0, "t": 0.2, "dur": 0.2, "arc": 0.2, "damage": 100.0, "splash": 0.9, "troopId": -1, "buildingId": -1})
	bbh_sp.step(0.05)
	bbh_sp.step(0.05)
	var bbh_cm := _trait_arena("bhishma", 0)
	bbh_cm.commander["dead"] = false
	var bh_cm := _trait_hero(bbh_cm, float(bbh_cm.commander["x"]) + 0.5, float(bbh_cm.commander["y"]))
	bh_cm["vowReady"] = false
	bh_cm["hp"] = 5.0
	bbh_cm.commander["cd"] = 0.0
	bbh_cm.step(0.05)
	var bbh_cv := _trait_arena("bhishma", 5)
	var bh_cv := _trait_hero(bbh_cv, 10.0, 1.0)
	bh_cv["vowReady"] = false
	bh_cv["hp"] = 5.0
	bbh_cv.strikes.append({"id": 90012, "x": 10.0, "y": 1.0, "t": 0.9, "delay": 0.9, "radius": 2.0, "damage": 100.0})
	bbh_cv.step(0.05)
	bbh_cv.step(0.05)
	var bbh_vscmd := _trait_arena("bhishma", 0)
	bbh_vscmd.commander["dead"] = false
	bbh_vscmd.hero_vow_t = RaidModel.TRAIT_BHISHMA_VOW_DUR
	var vf := _trait_troop(bbh_vscmd, "padati", float(bbh_vscmd.commander["x"]) + 0.5, float(bbh_vscmd.commander["y"]))
	bbh_vscmd.commander["target"] = vf
	vf["cd"] = 0.0
	bbh_vscmd.step(0.05)
	_check.call(
		absf(bbh_jf.hero_vow_t - 6.0) < 0.0001 and absf(bbh_sp.hero_vow_t - 6.0) < 0.0001
		and absf(bbh_cm.hero_vow_t - 6.0) < 0.0001 and absf(bbh_cv.hero_vow_t - 6.0) < 0.0001
		and absf(float(vf["cd"]) - float(RaidModel.TROOPS["padati"]["interval"]) / RaidModel.TRAIT_BHISHMA_ASPD_MUL) < 0.0001,
		"Bhishma vow triggers on Jwala fire, splash, commander melee & volley and speeds blows vs commander",
	)

	# 5. Dronacharya: Acharya's Command
	var obeys_fn := func(hid: String, x: float, y: float) -> bool:
		var db := _trait_arena(hid)
		var hall := _first(db, "rajmahal")
		var t := _trait_troop(db, "padati", x, y)
		db.set_focus_target(int(hall["id"]))
		db.step(0.05)
		return t["target"] == hall
	_check.call(
		RaidBattle.new(0, {}, "drona").focus_radius() == INF
		and absf(RaidBattle.new(0, {}, "karna").focus_radius() - 7.0) < 0.0001
		and obeys_fn.call("drona", 1.0, 1.0)
		and not obeys_fn.call("karna", 1.0, 1.0)
		and obeys_fn.call("karna", 4.0, 12.0),
		"Dronacharya Acharya's Command makes Focus-Fire map-wide while others use 7 tiles",
	)
	var dr_rt := _trait_arena("drona", 4)
	var dr_hall := _first(dr_rt, "rajmahal")
	var dr_kosha := _first(dr_rt, "kosha")
	var dr_wall := _first(dr_rt, "wall")
	var dr_ex := _trait_troop(dr_rt, "padati", 1.0, 1.0)
	dr_ex["target"] = dr_kosha
	dr_ex["wall"] = dr_wall
	var tapped_focus := dr_rt.act(float(dr_hall["x"]) + 1.0, float(dr_hall["y"]) + 1.0)
	var cleared_old := dr_ex["target"] == null and dr_ex["wall"] == null
	dr_rt.step(0.05)
	var dr_new := _trait_troop(dr_rt, "padati", 1.0, 2.0)
	dr_rt.step(0.05)
	var both_focused: bool = dr_ex["target"] == dr_hall and dr_new["target"] == dr_hall
	dr_rt.damage_building(dr_hall, 1e9)
	dr_rt.step(0.05)
	_check.call(
		tapped_focus and cleared_old and both_focused and dr_rt.focus_target_id == -1,
		"Dronacharya Focus-Fire retargets existing & newly deployed troops map-wide via act() and clears on destruction",
	)

	# 6. Ekalavya: Forest Stride
	var walk_fn := func(hid: String, ground: int, on_path: bool) -> float:
		var eb := _trait_arena(hid, 4)
		var idx: int = eb.terrain.find(ground)
		eb.deploy("padati", 0.5, 0.5)
		var t: Dictionary = eb.troops[0]
		t["x"] = float(idx % RaidModel.GRID) + 0.5
		t["y"] = float(idx / RaidModel.GRID) + 0.5
		t["spawnT"] = 1.0
		t["path"] = [Vector2(float(t["x"]) + 3.0, float(t["y"]))] if on_path else []
		t["repathIn"] = 99.0
		t["target"] = _first(eb, "rajmahal")
		var x0 := float(t["x"])
		var y0 := float(t["y"])
		eb.step(0.1)
		return Vector2(float(t["x"]) - x0, float(t["y"]) - y0).length()
	var ek_walk_ok := true
	for on_path in [true, false]:
		var flat: float = walk_fn.call("karna", RaidModel.TERRAIN_FLAT, on_path)
		var ek_slope: float = walk_fn.call("ekalavya", RaidModel.TERRAIN_SLOPE, on_path)
		var ka_slope: float = walk_fn.call("karna", RaidModel.TERRAIN_SLOPE, on_path)
		if flat <= 0.1 or absf(ek_slope - flat) > 0.002 or absf(ka_slope - flat * 0.5) > 0.002:
			ek_walk_ok = false
	var be := _trait_arena("ekalavya")
	var bo := _trait_arena("karna")
	var ek_moat_ok := true
	for id in ["padati", "gaja", "mahagaja"]:
		var tr := _trait_troop(be, id, 2.0, 1.0)
		if absf(be.troop_terrain_speed(tr, RaidModel.TERRAIN_SLOPE) - 1.0) > 0.0001:
			ek_moat_ok = false
		if bo.troop_terrain_speed(tr, RaidModel.TERRAIN_SLOPE) >= 1.0:
			ek_moat_ok = false
		if absf(be.troop_terrain_speed(tr, RaidModel.TERRAIN_MOAT) - bo.troop_terrain_speed(tr, RaidModel.TERRAIN_MOAT)) > 0.0001:
			ek_moat_ok = false
	var ek_rub_fn := func(with_rubble: bool) -> float:
		var er := _trait_arena("ekalavya", 4)
		er.deploy("padati", 0.5, 0.5)
		var t: Dictionary = er.troops[0]
		t["spawnT"] = 1.0
		t["path"] = [Vector2(3.5, 0.5)]
		t["repathIn"] = 99.0
		t["target"] = _first(er, "rajmahal")
		if with_rubble:
			er.rubble[0] = true
		er.step(0.1)
		return float(t["x"]) - 0.5
	var ek_rub_ok := absf(float(ek_rub_fn.call(true)) - float(ek_rub_fn.call(false)) * 0.72) < 0.002
	_check.call(ek_walk_ok and ek_moat_ok and ek_rub_ok, "Ekalavya Forest Stride gives 1.0 slope speed for all troops and leaves moats & rubble unchanged")

	# 7. Ashvatthama: Chintamani Pulse
	var bash := _trait_arena("ashwatthama")
	var ah := _trait_hero(bash, 10.0, 1.0)
	var a_near := _trait_troop(bash, "padati", 14.0, 1.0)
	var a_far := _trait_troop(bash, "padati", 5.9, 1.0)
	var a_top := _trait_troop(bash, "padati", 8.0, 1.0)
	a_near["hp"] = 50.0
	a_far["hp"] = 50.0
	a_top["hp"] = float(a_top["maxHp"]) - 0.1
	_trait_steps(bash, 20)
	_check.call(
		absf(float(a_near["hp"]) - (50.0 + RaidModel.TRAIT_ASHWATTHAMA_HEAL_PS)) < 0.01
		and absf(float(a_far["hp"]) - 50.0) < 0.0001
		and absf(float(a_top["hp"]) - float(a_top["maxHp"])) < 0.0001,
		"Ashvatthama Chintamani Pulse heals allies within 4 tiles by +6 HP/s capped at maxHp",
	)
	var bash_pre := _trait_arena("ashwatthama")
	var a_wait := _trait_troop(bash_pre, "padati", 10.0, 1.0)
	a_wait["hp"] = 50.0
	_trait_steps(bash_pre, 20)
	var a_dead := _trait_troop(bash, "padati", 11.0, 1.0)
	a_dead["hp"] = 0.0
	var dead_pulse_zero := bash.aura_heal_per_sec(a_dead) == 0.0
	ah["hp"] = 100.0
	bash.step(0.05)
	var self_regen_ok := absf(float(ah["hp"]) - (100.0 + 24.0 * 0.05)) < 0.001
	ah["hp"] = 0.0
	a_near["hp"] = 50.0
	_trait_steps(bash, 20)
	_check.call(
		absf(float(a_wait["hp"]) - 50.0) < 0.0001 and dead_pulse_zero and self_regen_ok and absf(float(a_near["hp"]) - 50.0) < 0.0001,
		"Ashvatthama pulse needs him deployed, does not revive dead or stack on self-regen, and stops when he falls",
	)

	# 8. Bhagadatta: Supratika Might
	var strike_fn := func(hid: String, tid: String, kind: String) -> float:
		var bb := _trait_arena(hid, 5)
		var goal := _first(bb, kind)
		goal["hp"] = 1000000.0
		goal["maxHp"] = 1000000.0
		var t := _trait_troop(bb, tid, float(goal["x"]) - 0.5, float(goal["y"]) + 0.5)
		t["target"] = goal
		t["cd"] = 0.0
		bb.step(0.05)
		return 1000000.0 - float(goal["hp"])
	var bhag_ok := true
	for tid in ["gaja", "mahagaja"]:
		for kind in ["wall", "kantaka"]:
			var base_d: float = strike_fn.call("karna", tid, kind)
			var boost_d: float = strike_fn.call("bhagadatta", tid, kind)
			if base_d <= 0.0 or absf(boost_d - base_d * RaidModel.TRAIT_BHAGADATTA_WALL_MUL) > 0.01:
				bhag_ok = false
	var bhag_scope_ok := (
		absf(float(strike_fn.call("bhagadatta", "gaja", "rajmahal")) - float(strike_fn.call("karna", "gaja", "rajmahal"))) < 0.001
		and absf(float(strike_fn.call("bhagadatta", "padati", "wall")) - float(strike_fn.call("karna", "padati", "wall"))) < 0.001
	)
	var bbhg := _trait_arena("bhagadatta", 5)
	bhag_scope_ok = bhag_scope_ok and absf(bbhg.wall_damage_mul(_trait_hero(bbhg, 10.0, 1.0), _first(bbhg, "wall")) - 1.0) < 0.0001
	_check.call(bhag_ok and bhag_scope_ok, "Bhagadatta Supratika Might boosts Gaja & Mahagaja +25% on walls & Kantaka gates only")

	# 9. Kumbhakarna: Colossus Anchor
	var gust_fn := func(hid: String, unit: String = "garuda") -> float:
		var gb := _trait_arena(hid, 6, "vayu_stambha")
		var vayu := _first(gb, "vayu_stambha")
		for other in gb.buildings:
			if other != vayu and not other["destroyed"]:
				gb.damage_building(other, 1e9)
		var x0 := float(vayu["x"]) + float(vayu["size"]) * 0.5 + 2.0
		var g := _trait_troop(gb, unit, x0, float(vayu["y"]) + float(vayu["size"]) * 0.5)
		vayu["cd"] = 0.0
		gb.step(0.05)
		return float(g["x"]) - x0
	var g_base: float = gust_fn.call("karna", "garuda")
	var g_kumbha: float = gust_fn.call("kumbhakarna", "garuda")
	var g_maha: float = gust_fn.call("kumbhakarna", "mahagaja")
	_check.call(
		absf(g_base - RaidModel.VAYU_GUST_PUSH) < 0.001
		and absf(g_kumbha - RaidModel.VAYU_GUST_PUSH * RaidModel.TRAIT_KUMBHAKARNA_KB_MUL) < 0.001
		and absf(g_maha - RaidModel.VAYU_GUST_PUSH * 0.35 * RaidModel.TRAIT_KUMBHAKARNA_KB_MUL) < 0.001,
		"Kumbhakarna Colossus Anchor halves Vayu-Stambha gust knockback and stacks with Mahagaja",
	)
	var blast_fn := func(hid: String, kind: String) -> Dictionary:
		var kb := _trait_arena(hid)
		var p := _trait_troop(kb, "padati", 10.0, 1.0)
		var lost := _trait_hit(kb, p, 100.0, {"kind": kind, "troopId": -1, "splash": 0.9, "x1": 9.5, "y1": 1.0})
		return {"lost": lost, "moved": float(p["x"]) - 10.0}
	var kumbha_blast_ok := true
	for kind in ["ball", "fireball", "jwala_ball"]:
		var b0: Dictionary = blast_fn.call("arjuna", kind)
		var b1: Dictionary = blast_fn.call("kumbhakarna", kind)
		if float(b0["moved"]) <= 0.1 or absf(float(b1["moved"]) - float(b0["moved"]) * 0.5) > 0.0001 or absf(float(b1["lost"]) - float(b0["lost"])) > 0.001:
			kumbha_blast_ok = false
	_check.call(kumbha_blast_ok, "Kumbhakarna halves cannon/fireball/jwala knockback without changing damage")

	# 10. Indrajit: Mayavi Veil
	var bi := _trait_arena("indrajit")
	var i_near := _trait_troop(bi, "padati", 14.0, 1.0)
	var i_far := _trait_troop(bi, "padati", 5.9, 1.0)
	var pre_stealth := bi.is_stealthed_from_towers(i_near)
	var ih := _trait_hero(bi, 10.0, 1.0)
	var veil_set := absf(bi.mayavi_veil_t - RaidModel.TRAIT_INDRAJIT_VEIL_DUR) < 0.0001
	var stealth_checks := (
		not pre_stealth and veil_set
		and bi.is_stealthed_from_towers(ih)
		and bi.is_stealthed_from_towers(i_near)
		and not bi.is_stealthed_from_towers(i_far)
	)
	ih["hp"] = 0.0
	stealth_checks = stealth_checks and not bi.is_stealthed_from_towers(i_near)
	_check.call(stealth_checks, "Indrajit Mayavi Veil hides himself and allies within 4 tiles while alive")

	var bi_t := _trait_arena("indrajit", 0, "dhanush_burj")
	var itow := _first(bi_t, "dhanush_burj")
	itow["hp"] = 1000000.0
	itow["maxHp"] = 1000000.0
	var icx := float(itow["x"]) + float(itow["size"]) * 0.5
	var icy := float(itow["y"]) + float(itow["size"]) * 0.5
	_trait_troop(bi_t, "padati", icx + 3.5, icy)
	_trait_hero(bi_t, icx + 2.0, icy)
	bi_t.consume_events()
	_trait_steps(bi_t, 79)  # 3.95s
	var veiled_shots := _count_events(bi_t, "shot")
	var still_veiled := bi_t.mayavi_veil_t > 0.0
	_trait_steps(bi_t, 40)
	var after_shots := _count_events(bi_t, "shot")
	_check.call(still_veiled and veiled_shots == 0 and bi_t.mayavi_veil_t == 0.0 and after_shots > 0, "Indrajit Mayavi Veil holds arrow tower fire for 4s then lapses")

	var bi_out := _trait_arena("indrajit", 0, "dhanush_burj")
	var otow := _first(bi_out, "dhanush_burj")
	var ocx := float(otow["x"]) + float(otow["size"]) * 0.5
	var ocy := float(otow["y"]) + float(otow["size"]) * 0.5
	_trait_hero(bi_out, ocx + 2.0, ocy)
	var exposed := _trait_troop(bi_out, "padati", ocx - 2.5, ocy)
	otow["cd"] = 0.0
	bi_out.step(0.05)
	var targeted_exposed := bi_out.shots.size() == 1 and int(bi_out.shots[0]["troopId"]) == int(exposed["id"])
	_check.call(targeted_exposed, "Indrajit Mayavi Veil leaves allies outside 4 tiles exposed to towers")

	var blind_ok := true
	for entry in [
		["sahasra_burj", 4, 3.0, "volley10"],
		["shataghni", 0, 3.0, "shot"],
		["agni_kund", 3, 5.0, "shot"],
		["jwala_yantra", 4, 3.0, "shot"],
		["vayu_stambha", 6, 3.0, "vayu_gust"],
		["astra_turret", 6, 3.0, "turret_astra"],
	]:
		var bv := _trait_arena("indrajit", int(entry[1]), str(entry[0]))
		var bd := _first(bv, str(entry[0]))
		_trait_hero(bv, float(bd["x"]) + float(bd["size"]) * 0.5 + float(entry[2]), float(bd["y"]) + float(bd["size"]) * 0.5)
		bd["cd"] = 0.0
		bv.consume_events()
		bv.step(0.05)
		if _count_events(bv, str(entry[3])) != 0:
			blind_ok = false
		bv.mayavi_veil_t = 0.0
		bv.step(0.05)
		if _count_events(bv, str(entry[3])) == 0:
			blind_ok = false
	var bi_die := _trait_arena("indrajit", 0, "dhanush_burj")
	var dtow := _first(bi_die, "dhanush_burj")
	var dcx := float(dtow["x"]) + float(dtow["size"]) * 0.5
	var dcy := float(dtow["y"]) + float(dtow["size"]) * 0.5
	var ih_die := _trait_hero(bi_die, dcx + 2.0, dcy)
	_trait_troop(bi_die, "padati", dcx + 3.5, dcy)
	dtow["cd"] = 0.0
	bi_die.consume_events()
	bi_die.step(0.05)
	var held_alive := _count_events(bi_die, "shot") == 0 and bi_die.mayavi_veil_t > 0.0
	ih_die["hp"] = 0.0
	bi_die.step(0.05)
	var shot_after_death := _count_events(bi_die, "shot") > 0
	var bi_cmd := _trait_arena("indrajit", 0)
	bi_cmd.commander["dead"] = false
	_trait_hero(bi_cmd, float(bi_cmd.commander["homeX"]) + 1.5, float(bi_cmd.commander["homeY"]))
	var c_ally := _trait_troop(bi_cmd, "padati", float(bi_cmd.commander["homeX"]) + 2.0, float(bi_cmd.commander["homeY"]))
	var veiled_from_tow := bi_cmd.is_stealthed_from_towers(c_ally)
	bi_cmd.step(0.05)
	var cmd_sees_ally := bi_cmd.commander["target"] != null
	var bi_other := _trait_arena("arjuna")
	var oh := _trait_hero(bi_other, 10.0, 1.0)
	_check.call(
		blind_ok and held_alive and shot_after_death and veiled_from_tow and cmd_sees_ally and bi_other.mayavi_veil_t == 0.0 and not bi_other.is_stealthed_from_towers(oh),
		"Indrajit Mayavi Veil blinds all 7 tower types, drops on death, leaves commander targeting intact, and belongs only to Indrajit",
	)

	# 11. Ravana: Lanka Plunder
	var tapas_for := func(hid: String, kind: String, ch: int = 5) -> float:
		var rb := RaidBattle.new(ch, {}, hid)
		var tgt := _first(rb, kind)
		rb.damage_building(tgt, float(tgt["hp"]))
		return rb.raid_tapas
	var rav_def_ok := true
	for pair in [
		["dhanush_burj", 5], ["tapa_stambha", 5], ["shataghni", 5],
		["sahasra_burj", 5], ["jwala_yantra", 5], ["agni_kund", 5],
		["vayu_stambha", 6], ["astra_turret", 6],
	]:
		var r_t: float = tapas_for.call("ravana", str(pair[0]), int(pair[1]))
		var k_t: float = tapas_for.call("karna", str(pair[0]), int(pair[1]))
		if absf(r_t - (k_t + float(RaidModel.TRAIT_RAVANA_DEFENSE_TAPAS))) > 0.001:
			rav_def_ok = false
	var rav_boon := RaidBattle.new(5, {}, "ravana")
	rav_boon.raid_tapas = 85.0
	var sp_before := 0
	for k in rav_boon.spells:
		sp_before += int(rav_boon.spells[k])
	var rdef := _first(rav_boon, "dhanush_burj")
	rav_boon.damage_building(rdef, float(rdef["hp"]))
	var sp_after := 0
	for k in rav_boon.spells:
		sp_after += int(rav_boon.spells[k])
	var rav_boon_ok := sp_after == sp_before + 1 and absf(rav_boon.raid_tapas - 7.0) < 0.001
	var rav_other_ok := absf(float(tapas_for.call("ravana", "wall", 5))) < 0.001 and absf(float(tapas_for.call("ravana", "kantaka", 5))) < 0.001
	for pair in [["kosha", 0], ["rajmahal", 5], ["anna", 0], ["mandir", 5], ["wall", 5], ["kantaka", 5]]:
		if absf(float(tapas_for.call("ravana", str(pair[0]), int(pair[1]))) - float(tapas_for.call("karna", str(pair[0]), int(pair[1])))) > 0.001:
			rav_other_ok = false
	_check.call(rav_def_ok and rav_boon_ok and rav_other_ok, "Ravana Lanka Plunder grants +10 Tapas on all defenses, triggers boon at 100, and +0 on non-defenses")

	# Battle reset cleanliness across consecutive battles
	var r_first := _trait_arena("indrajit")
	_trait_hero(r_first, 10.0, 1.0)
	r_first.hero_vow_t = 4.5
	r_first.set_focus_target(int(_first(r_first, "rajmahal")["id"]))
	var r_second := RaidBattle.new(0, {}, "bhishma")
	_check.call(
		r_second.hero_vow_t == 0.0 and r_second.mayavi_veil_t == 0.0 and r_second.focus_target_id == -1
		and r_second.hero == null and not r_second.hero_deployed and r_second.raid_tapas == 0.0,
		"a fresh RaidBattle resets all trait timers, hero state, focus target, and Tapas cleanly",
	)

	# 12. Determinism across all 10 heroes
	var sim_snap := func(hid: String) -> Dictionary:
		var sb := RaidBattle.new(5, {}, hid)
		for tid in ["padati", "dhanurdhara", "gaja", "mantrika"]:
			for i in range(3):
				sb.deploy(tid, 2.5 + float(i) * 0.7, 0.5)
		sb.deploy_hero(4.5, 0.5)
		sb.set_focus_target(int(_first(sb, "rajmahal")["id"]))
		for i in range(120):
			if i == 60:
				sb.trigger_hero_ability()
			sb.step(0.1)
		var tr_arr: Array = []
		for t in sb.troops:
			tr_arr.append([int(t["id"]), float(t["x"]), float(t["y"]), float(t["hp"]), float(t["cd"])])
		var b_arr: Array = []
		for b in sb.buildings:
			b_arr.append(float(b["hp"]))
		return {
			"gold": sb.gold, "grain": sb.grain, "percent": sb.percent,
			"tapas": sb.raid_tapas, "vow": sb.hero_vow_t, "veil": sb.mayavi_veil_t,
			"troops": tr_arr, "buildings": b_arr,
		}
	var det_ok := true
	for hid in hero_ids:
		if sim_snap.call(str(hid)) != sim_snap.call(str(hid)):
			det_ok = false
	_check.call(det_ok, "all 10 Hero Command Trait simulations are 100% deterministic")


# 18. Setu-Bandha Vanara Bridge-Builders (mirrors tests/raidSetuBandha.test.ts)
static func _setu_at(x: int, y: int) -> int:
	return y * RaidModel.GRID + x


static func _setu_arena(moat: Array = [], bridge: Array = [], hero_id: String = "arjuna") -> RaidBattle:
	var b := RaidBattle.new(0, {}, hero_id)
	b.stage = "battle"
	b.commander["dead"] = true
	for d in b.buildings:
		if d["def"]["role"] == "defense":
			d["destroyed"] = true
	b.terrain.fill(RaidModel.TERRAIN_FLAT)
	for tile in moat:
		var pt: Vector2i = tile
		b.terrain[_setu_at(pt.x, pt.y)] = RaidModel.TERRAIN_MOAT
	for tile in bridge:
		var pt: Vector2i = tile
		b.terrain[_setu_at(pt.x, pt.y)] = RaidModel.TERRAIN_BRIDGE
	return b


static func _setu_put(b: RaidBattle, id: String, x: float, y: float) -> Dictionary:
	b.army[id] = maxi(1, int(b.army.get(id, 0)))
	b.deploy(id, 0.5, 0.5)
	var t: Dictionary = b.troops[b.troops.size() - 1]
	t["x"] = x
	t["y"] = y
	t["spawnT"] = 1.0
	return t


static func _setu_mason(b: RaidBattle, x: float, y: float) -> Dictionary:
	var t := _setu_put(b, "setu_vanara", x, y)
	var d: Dictionary = (t["def"] as Dictionary).duplicate()
	d["speed"] = 0.0
	t["def"] = d
	return t


static func _setu_steps(b: RaidBattle, n: int, dt: float = 0.05) -> Array:
	var out: Array = []
	for _i in range(n):
		b.step(dt)
		out.append_array(b.consume_events())
	return out


static func _setu_seconds(b: RaidBattle, secs: float, dt: float = 0.05) -> Array:
	return _setu_steps(b, int(round(secs / dt)), dt)


static func _setu_events(ev: Array) -> Array:
	var out: Array = []
	for e in ev:
		if e.get("type", "") == "terrain_bridge" and e.get("kind", "") == "setu":
			out.append(e)
	return out


static func _setu_bridges(b: RaidBattle) -> Array[String]:
	var out: Array[String] = []
	for idx in range(b.terrain.size()):
		if int(b.terrain[idx]) == RaidModel.TERRAIN_BRIDGE:
			out.append("%d,%d" % [idx % RaidModel.GRID, idx / RaidModel.GRID])
	return out


static func _setu_land(b: RaidBattle, x: float, y: float, over: Dictionary) -> void:
	var s := {
		"id": 90000, "kind": "arrow", "x0": x, "y0": y, "x1": x, "y1": y,
		"t": 0.2, "dur": 0.2, "arc": 1.0, "damage": 1.0, "splash": 0.0,
		"troopId": -1, "buildingId": -1,
	}
	for k in over.keys():
		s[k] = over[k]
	b.shots.append(s)
	b.step(0.05)


static func _setu_burns_down(b: RaidBattle, x: int, y: int) -> bool:
	var idx := _setu_at(x, y)
	if b.bridge_burn[idx] <= 0.0:
		return false
	_setu_seconds(b, RaidModel.BRIDGE_BURN_DUR - 0.2)
	if int(b.terrain[idx]) != RaidModel.TERRAIN_BRIDGE:
		return false
	_setu_seconds(b, 0.4)
	return int(b.terrain[idx]) == RaidModel.TERRAIN_MOAT and b.bridge_burn[idx] == 0.0


func _run_setu_bandha_tests() -> void:
	print("Setu-Bandha Bridge-Builders")
	const DT := 0.05

	# 1. Data, housing, order, unlock, default levels, empty stats, fortress armies
	var sv: Dictionary = RaidModel.TROOPS["setu_vanara"]
	var stats_ok: bool = (
		str(sv["id"]) == "setu_vanara"
		and absf(float(sv["hp"]) - 110.0) < 0.001
		and absf(float(sv["damage"]) - 18.0) < 0.001
		and absf(float(sv["interval"]) - 0.9) < 0.001
		and absf(float(sv["speed"]) - 2.1) < 0.001
		and absf(float(sv["range"]) - 0.55) < 0.001
		and str(sv["favourite"]) == "any"
		and absf(float(sv["favouriteMul"]) - 1.0) < 0.001
		and absf(float(sv["radius"]) - 0.3) < 0.001
		and not bool(sv.get("flying", false))
		and int(RaidModel.TROOP_HOUSING["setu_vanara"]) == 2
		and int(RaidModel.UPGRADE_BASE["setu_vanara"]) == 380
		and str(RaidModel.TROOP_ORDER[RaidModel.TROOP_ORDER.size() - 1]) == "setu_vanara"
		and RaidModel.TROOP_ORDER.size() == 10
		and int(RaidModel.base_levels()["setu_vanara"]) == 1
		and int(RaidBattle.empty_stats()["deployed"]["setu_vanara"]) == 0
		and int(RaidBattle.empty_stats()["lost"]["setu_vanara"]) == 0
	)
	_check.call(stats_ok, "setu_vanara has exact stats, housing 2, upgrade base 380, order last, base level 1, zero stats")

	var unlock_ok := true
	for c in range(RaidModel.FORTRESS_COUNT):
		var b := RaidBattle.new(c)
		var expect_on := c >= 6
		if RaidModel.troop_unlocked(c, "setu_vanara") != expect_on:
			unlock_ok = false
		if (int(b.army["setu_vanara"]) > 0) != expect_on:
			unlock_ok = false
		if RaidModel.army_housing(b.army) != RaidModel.housing_budget(c):
			unlock_ok = false
		var without: Dictionary = b.army.duplicate()
		without["setu_vanara"] = 0
		if RaidModel.army_housing(b.army) - RaidModel.army_housing(without) != 2 * int(b.army["setu_vanara"]):
			unlock_ok = false
	_check.call(unlock_ok, "setu_vanara joins the army from durg 7 (chapter 6) on and is counted in army_housing")

	# 2. TERRAIN_BRIDGE = 3 gives 1.0 speed for all troops and matches flat ground movement
	var speed_ok := RaidModel.TERRAIN_BRIDGE == 3
	for id in RaidModel.TROOP_ORDER:
		if absf(RaidModel.terrain_speed(str(id), RaidModel.TERRAIN_BRIDGE) - 1.0) > 0.0001:
			speed_ok = false
	for id in ["padati", "ashvarohi", "gaja", "setu_vanara"]:
		var b_flat := _setu_arena()
		b_flat.terrain.fill(RaidModel.TERRAIN_FLAT)
		var t_flat := _setu_put(b_flat, str(id), 2.5, 1.5)
		_setu_steps(b_flat, 16)
		var b_br := _setu_arena()
		b_br.terrain.fill(RaidModel.TERRAIN_BRIDGE)
		var t_br := _setu_put(b_br, str(id), 2.5, 1.5)
		_setu_steps(b_br, 16)
		var moved := Vector2(float(t_flat["x"]) - 2.5, float(t_flat["y"]) - 1.5).length()
		if moved <= 0.4 or absf(float(t_br["x"]) - float(t_flat["x"])) > 0.0001 or absf(float(t_br["y"]) - float(t_flat["y"])) > 0.0001:
			speed_ok = false
	_check.call(speed_ok, "TERRAIN_BRIDGE = 3 gives 1.0 speed for every troop and matches flat ground traversal")

	# 3. Walks to moat, channels 1.2s, lays 2x2 patch, emits terrain_bridge event
	var pool: Array = [Vector2i(8, 0), Vector2i(9, 0), Vector2i(8, 1), Vector2i(9, 1)]
	var bw := _setu_arena(pool)
	var tw := _setu_put(bw, "setu_vanara", 3.5, 1.5)
	var n_walk := 0
	while not bool(tw["bridgeBuilding"]) and n_walk < 100:
		bw.step(DT)
		n_walk += 1
	var reached_edge := (
		bool(tw["bridgeBuilding"])
		and float(tw["x"]) > 6.0
		and int(bw.terrain[_setu_at(int(tw["bridgeTargetX"]), int(tw["bridgeTargetY"]))]) == RaidModel.TERRAIN_MOAT
	)
	bw.consume_events()
	var early := _setu_events(_setu_seconds(bw, RaidModel.SETU_CHANNEL_DUR - 0.15))
	var before_done := early.is_empty() and _setu_bridges(bw).is_empty() and not bool(tw["attacking"])
	var done := _setu_events(_setu_seconds(bw, 0.2))
	var after_done := (
		done.size() == 1
		and absf(float(done[0]["x"]) - 9.0) < 0.001
		and absf(float(done[0]["y"]) - 1.0) < 0.001
		and int(done[0]["value"]) == 4
		and _setu_bridges(bw) == ["8,0", "9,0", "8,1", "9,1"]
		and not bool(tw["bridgeBuilding"])
	)
	_check.call(reached_edge and before_done and after_done, "setu_vanara walks to moat, channels 1.2s, lays 2x2 bridge and emits terrain_bridge")

	# 4. Deterministic tie-breaking (smallest row, then smallest col) & max-moat footprint
	var rows := _setu_arena([Vector2i(8, 0), Vector2i(8, 1)])
	var a_row := _setu_mason(rows, 7.2, 1.0)
	rows.step(DT)
	var cols := _setu_arena([Vector2i(7, 1), Vector2i(9, 1)])
	var c_col := _setu_mason(cols, 8.5, 1.5)
	cols.step(DT)
	var b_cov := _setu_arena([Vector2i(7, 0), Vector2i(8, 0), Vector2i(7, 1), Vector2i(8, 1)])
	var t_cov := _setu_mason(b_cov, 10.0, 1.6)
	b_cov.step(DT)
	var cov_target_ok := int(t_cov["bridgeTargetX"]) == 8 and int(t_cov["bridgeTargetY"]) == 1
	var cov_ev := _setu_events(_setu_seconds(b_cov, 1.3))
	var tie_and_cov_ok := (
		int(a_row["bridgeTargetX"]) == 8 and int(a_row["bridgeTargetY"]) == 0
		and int(c_col["bridgeTargetX"]) == 7 and int(c_col["bridgeTargetY"]) == 1
		and cov_target_ok
		and cov_ev.size() == 1
		and absf(float(cov_ev[0]["x"]) - 8.0) < 0.001
		and absf(float(cov_ev[0]["y"]) - 1.0) < 0.001
		and int(cov_ev[0]["value"]) == 4
		and _setu_bridges(b_cov) == ["7,0", "8,0", "7,1", "8,1"]
	)
	_check.call(tie_and_cov_ok, "setu_vanara breaks distance ties deterministically and picks the 2x2 patch maximizing moat coverage")

	# 5. Clamps at map edge and never overwrites non-moat tiles
	var b_edge := _setu_arena([Vector2i(23, 23)])
	b_edge.terrain[_setu_at(22, 23)] = RaidModel.TERRAIN_SLOPE
	_setu_mason(b_edge, 22.5, 22.5)
	var edge_ev := _setu_events(_setu_seconds(b_edge, 1.4))
	var edge_ok := (
		edge_ev.size() == 1
		and absf(float(edge_ev[0]["x"]) - 23.0) < 0.001
		and absf(float(edge_ev[0]["y"]) - 23.0) < 0.001
		and int(edge_ev[0]["value"]) == 1
		and _setu_bridges(b_edge) == ["23,23"]
		and int(b_edge.terrain[_setu_at(22, 23)]) == RaidModel.TERRAIN_SLOPE
		and int(b_edge.terrain[_setu_at(22, 22)]) == RaidModel.TERRAIN_FLAT
		and b_edge.terrain.size() == RaidModel.GRID * RaidModel.GRID
	)
	_check.call(edge_ok, "bridge footprint clamps at map edges and never overwrites slope or flat tiles")

	# 6. Killed mid-channel places nothing; target bridged by another retargets cleanly
	var b_kill := _setu_arena(pool)
	var t_kill := _setu_mason(b_kill, 7.2, 1.0)
	_setu_seconds(b_kill, 0.6)
	var was_building := bool(t_kill["bridgeBuilding"])
	_setu_land(b_kill, float(t_kill["x"]), float(t_kill["y"]), {"damage": 10000.0, "troopId": int(t_kill["id"])})
	var after_kill := _setu_events(_setu_seconds(b_kill, 3.0))
	var kill_ok := was_building and not b_kill.troops.has(t_kill) and after_kill.is_empty() and _setu_bridges(b_kill).is_empty()

	var b_re := _setu_arena([Vector2i(8, 0), Vector2i(8, 1)])
	var t_re := _setu_mason(b_re, 7.2, 1.0)
	_setu_seconds(b_re, 0.8)
	b_re.terrain[_setu_at(8, 0)] = RaidModel.TERRAIN_BRIDGE
	b_re.step(DT)
	var retargeted := int(t_re["bridgeTargetX"]) == 8 and int(t_re["bridgeTargetY"]) == 1 and float(t_re["bridgeChannelT"]) < 0.15
	_setu_seconds(b_re, 1.3)
	var re_ok := retargeted and int(b_re.terrain[_setu_at(8, 1)]) == RaidModel.TERRAIN_BRIDGE
	_check.call(kill_ok and re_ok, "killed mid-channel places no bridge; already-bridged target resets channel onto next moat tile")

	# 7. Post-bridge combat fallback, Focus-Fire, and Bhishma's vow
	var b_fight := _setu_arena()
	var t_fight := _setu_put(b_fight, "setu_vanara", 3.5, 1.5)
	var hp_before := 0.0
	for bd in b_fight.buildings:
		if not bd["destroyed"]:
			hp_before += float(bd["hp"])
	var fight_ev := _setu_events(_setu_seconds(b_fight, 15.0))
	var hp_after := 0.0
	for bd in b_fight.buildings:
		if not bd["destroyed"]:
			hp_after += float(bd["hp"])
	var fight_ok := t_fight["target"] != null and not bool(t_fight["bridgeBuilding"]) and fight_ev.is_empty() and hp_after < hp_before

	var b_last := _setu_arena(pool)
	var t_last := _setu_put(b_last, "setu_vanara", 7.2, 1.5)
	_setu_seconds(b_last, 1.6)
	var after_last_ok := not b_last.terrain.has(RaidModel.TERRAIN_MOAT) and t_last["target"] != null

	var b_ff := _setu_arena([], [], "drona")
	var t_ff := _setu_put(b_ff, "setu_vanara", 3.5, 1.5)
	b_ff.step(DT)
	var other_b: Variant = null
	for bd in b_ff.buildings:
		if not bd["destroyed"] and bd["def"]["role"] != "wall" and bd != t_ff["target"] and RaidBattle.dist_to_building(float(t_ff["x"]), float(t_ff["y"]), bd) > 1.0:
			other_b = bd
			break
	var ff_ok := false
	if other_b != null:
		b_ff.set_focus_target(int(other_b["id"]))
		b_ff.step(DT)
		ff_ok = t_ff["target"] == other_b

	var cd_for_vow := func(vow: float) -> float:
		var bv := _setu_arena([], [], "bhishma")
		var goal: Variant = null
		for bd in bv.buildings:
			if not bd["destroyed"] and bd["def"]["role"] != "wall":
				goal = bd
				break
		var tv := _setu_mason(bv, float(goal["x"]) + float(goal["size"]) * 0.5, float(goal["y"]) - 0.2)
		bv.hero_vow_t = vow
		tv["target"] = goal
		tv["cd"] = 0.0
		bv.step(DT)
		return float(tv["cd"]) if bool(tv["attacking"]) else -1.0
	var vow_ok := (
		absf(float(cd_for_vow.call(0.0)) - 0.9) < 0.001
		and absf(float(cd_for_vow.call(5.0)) - 0.9 / RaidModel.TRAIT_BHISHMA_ASPD_MUL) < 0.001
	)
	_check.call(fight_ok and after_last_ok and ff_ok and vow_ok, "setu_vanara fights buildings when no moat remains, obeys Focus-Fire and Bhishma's vow")

	# 8. Fire ignition (Agni Kund fireball, Jwala fireball, ground fire trail, Agni Kund explosion) & non-fire immunity
	var deck: Array = [Vector2i(8, 0), Vector2i(9, 0), Vector2i(8, 1), Vector2i(9, 1)]
	var b_agni := _setu_arena([], deck)
	_setu_land(b_agni, 9.0, 1.0, {"kind": "fireball", "splash": 1.2})
	var agni_lit := true
	for tile in deck:
		var pt: Vector2i = tile
		if absf(b_agni.bridge_burn[_setu_at(pt.x, pt.y)] - RaidModel.BRIDGE_BURN_DUR) > 0.001:
			agni_lit = false
	var agni_ok := agni_lit and _setu_burns_down(b_agni, 8, 1) and _setu_bridges(b_agni).is_empty()

	var b_jwala := _setu_arena([], deck)
	_setu_land(b_jwala, 9.0, 1.0, {"kind": "jwala_ball", "splash": 1.1})
	var jwala_ok := _setu_burns_down(b_jwala, 9, 1)

	var b_trail := _setu_arena([], deck)
	b_trail.zones.append({"id": 91000, "spell": "agneya", "enemyFire": true, "x": 9.0, "y": 1.0, "t": 0.0, "dur": 2.0, "radius": 1.1})
	b_trail.step(DT)
	var trail_ok := _setu_burns_down(b_trail, 9, 1)

	var b_blast := _setu_arena()
	var kund: Dictionary = b_blast.buildings[0]
	for bd in b_blast.buildings:
		if bd["kind"] == "agni_kund" or bd["def"]["role"] == "defense":
			kund = bd
			break
	kund["kind"] = "agni_kund"
	kund["destroyed"] = false
	var kx := int(floor(float(kund["x"]) + float(kund["size"]) * 0.5))
	var ky := int(floor(float(kund["y"]) + float(kund["size"]) * 0.5))
	var kfar := kx + int(ceil(RaidModel.AGNI_CHAIN_RADIUS)) + 1
	b_blast.terrain[_setu_at(kx, ky)] = RaidModel.TERRAIN_BRIDGE
	b_blast.terrain[_setu_at(kfar, ky)] = RaidModel.TERRAIN_BRIDGE
	b_blast.damage_building(kund, 1e9)
	var blast_ok := absf(b_blast.bridge_burn[_setu_at(kx, ky)] - RaidModel.BRIDGE_BURN_DUR) < 0.001 and b_blast.bridge_burn[_setu_at(kfar, ky)] == 0.0

	var b_safe := _setu_arena([Vector2i(10, 1)], deck)
	_setu_land(b_safe, 9.0, 1.0, {"kind": "ball", "splash": 1.2})
	_setu_land(b_safe, 9.0, 1.0, {"kind": "arrow"})
	var safe_ok := true
	for v in b_safe.bridge_burn:
		if v != 0.0:
			safe_ok = false
	b_safe.ignite_bridges_in_radius(10.5, 1.5, 0.6)
	for v in b_safe.bridge_burn:
		if v != 0.0:
			safe_ok = false
	_check.call(agni_ok and jwala_ok and trail_ok and blast_ok and safe_ok, "Agni Kund, Jwala-Yantra & fire trails ignite bridges to moat after 3s; arrows/balls/moat/flat are unaffected")

	# 9. Varunastra quenches & shields bridges; Parvatastra turns burning bridge to stone
	var b_rain := _setu_arena([], deck)
	b_rain.ignite_bridges_in_radius(9.0, 1.0, 1.2)
	_setu_seconds(b_rain, 1.0)
	b_rain.spells["varuna"] = 1
	var cast_v := b_rain.cast("varuna", 9.0, 1.0)
	var quenched := true
	for v in b_rain.bridge_burn:
		if v != 0.0:
			quenched = false
	b_rain.step(DT)
	_setu_land(b_rain, 9.0, 1.0, {"kind": "fireball", "splash": 1.2})
	var shielded := true
	for v in b_rain.bridge_burn:
		if v != 0.0:
			shielded = false
	_setu_seconds(b_rain, 3.5)
	var stayed := _setu_bridges(b_rain).size() == 4
	b_rain.zones.clear()
	b_rain.ignite_bridges_in_radius(9.0, 1.0, 1.2)
	var stayed_fireproof := true
	for v in b_rain.bridge_burn:
		if v != 0.0:
			stayed_fireproof = false

	var b_stone := _setu_arena([], deck)
	b_stone.spells["parvata"] = 1
	var cast_p_dry := b_stone.cast("parvata", 9.0, 1.0)
	var parv_ver := b_stone.terrain_ver
	var parv_ev := b_stone.consume_events()
	var parv_ev_ok := false
	for e in parv_ev:
		if e.get("type", "") == "terrain_bridge" and not e.has("kind") and int(e.get("value", 0)) == 4:
			parv_ev_ok = true
	_setu_land(b_stone, 9.0, 1.0, {"kind": "fireball", "splash": 1.5})
	var stone_dry_ok := cast_p_dry and parv_ver == 1 and parv_ev_ok
	for tile in deck:
		var pt: Vector2i = tile
		var idx := _setu_at(pt.x, pt.y)
		if int(b_stone.terrain[idx]) != RaidModel.TERRAIN_FLAT or b_stone.bridge_burn[idx] != 0.0:
			stone_dry_ok = false

	var b_stone_burn := _setu_arena([], deck)
	b_stone_burn.ignite_bridges_in_radius(9.0, 1.0, 1.2)
	b_stone_burn.spells["parvata"] = 1
	var cast_p := b_stone_burn.cast("parvata", 9.0, 1.0)
	_setu_seconds(b_stone_burn, 3.5)
	var stone_ok := stone_dry_ok and cast_p and b_stone_burn.terrain_ver == 1
	for tile in deck:
		var pt: Vector2i = tile
		var idx := _setu_at(pt.x, pt.y)
		if int(b_stone_burn.terrain[idx]) != RaidModel.TERRAIN_FLAT or b_stone_burn.bridge_burn[idx] != 0.0:
			stone_ok = false
	_check.call(cast_v and quenched and shielded and stayed and stayed_fireproof and stone_ok, "Varunastra quenches and fireproofs causeways (Setu-Varuna); Parvatastra turns dry & burning bridges to stone")

	# 10. Determinism across durgs 6 and 9
	var run_det := func(ch: int) -> Dictionary:
		var bd := RaidBattle.new(ch)
		var log: Array = []
		var laid := 0
		for id in ["setu_vanara", "padati", "gaja"]:
			var y := 1
			while y < RaidModel.GRID and int(bd.army[id]) > 0:
				bd.deploy(str(id), 0.5, float(y) + 0.5)
				y += 2
		for t in bd.troops:
			t["hp"] = 5000.0
			t["maxHp"] = 5000.0
		for i in range(500):
			bd.step(DT)
			for e in _setu_events(bd.consume_events()):
				laid += 1
				log.append([i, float(e["x"]), float(e["y"]), int(e["value"])])
			if i % 50 == 0:
				var tr_snap: Array = []
				for t in bd.troops:
					tr_snap.append([str(t["def"]["id"]), float(t["x"]), float(t["y"]), float(t["hp"])])
				log.append([bd.terrain.duplicate(), Array(bd.bridge_burn), tr_snap])
		return {"log": log, "laid": laid, "deployed": int(bd.stats["deployed"]["setu_vanara"])}
	var setu_det_ok := true
	for ch in [6, 9]:
		var first: Dictionary = run_det.call(ch)
		var second: Dictionary = run_det.call(ch)
		if int(first["deployed"]) <= 0 or int(first["laid"]) <= 0 or first["log"] != second["log"]:
			setu_det_ok = false
	_check.call(setu_det_ok, "Setu-Bandha causeway building and combat are 100% deterministic on moated durgs 6 and 9")

	# 11. Multiple setu_vanara simultaneously + Parvatastra mid-channel retargeting
	var b_multi := _setu_arena([
		Vector2i(8, 0), Vector2i(9, 0), Vector2i(8, 1), Vector2i(9, 1),
		Vector2i(8, 3), Vector2i(9, 3), Vector2i(8, 4), Vector2i(9, 4),
	])
	var m_first := _setu_put(b_multi, "setu_vanara", 7.2, 1.0)
	_setu_seconds(b_multi, 0.5)
	var first_started := bool(m_first["bridgeBuilding"]) and int(m_first["bridgeTargetX"]) == 8 and int(m_first["bridgeTargetY"]) == 0
	var m_second := _setu_put(b_multi, "setu_vanara", 7.3, 1.0)
	_setu_steps(b_multi, 2)
	var second_started := bool(m_second["bridgeBuilding"]) and int(m_second["bridgeTargetX"]) == 8 and int(m_second["bridgeTargetY"]) == 0
	_setu_seconds(b_multi, 0.85)
	var second_retargeted := (
		int(b_multi.terrain[_setu_at(8, 0)]) == RaidModel.TERRAIN_BRIDGE
		and int(b_multi.terrain[_setu_at(9, 1)]) == RaidModel.TERRAIN_BRIDGE
		and int(m_second["bridgeTargetY"]) >= 3
	)
	_setu_seconds(b_multi, 5.0)
	var multi_done := (
		not b_multi.terrain.has(RaidModel.TERRAIN_MOAT)
		and _setu_bridges(b_multi).size() == 8
		and not bool(m_first["bridgeBuilding"])
		and not bool(m_second["bridgeBuilding"])
		and m_first["target"] != null
		and m_second["target"] != null
	)
	var b_parv_re := _setu_arena([
		Vector2i(8, 0), Vector2i(9, 0), Vector2i(8, 1), Vector2i(9, 1),
		Vector2i(8, 4), Vector2i(9, 4),
	])
	var mp := _setu_mason(b_parv_re, 7.2, 1.0)
	_setu_seconds(b_parv_re, 0.6)
	b_parv_re.spells["parvata"] = 1
	var parv_cast := b_parv_re.cast("parvata", 8.5, 0.5)
	b_parv_re.step(DT)
	var parv_re_ok := (
		parv_cast
		and int(b_parv_re.terrain[_setu_at(8, 0)]) == RaidModel.TERRAIN_FLAT
		and not bool(mp["bridgeBuilding"])
		and int(mp["bridgeTargetX"]) == 8
		and int(mp["bridgeTargetY"]) == 4
		and float(mp["bridgeChannelT"]) == 0.0
	)
	_check.call(first_started and second_started and second_retargeted and multi_done and parv_re_ok, "multiple setu_vanara coordinate cleanly and Parvatastra mid-channel forces a clean retarget")

	# 12. Casting Varunastra on a non-burning bridge is a safe no-op and shields it while rain lasts
	var b_noop := _setu_arena([], deck)
	b_noop.spells["varuna"] = 1
	var noop_cast := b_noop.cast("varuna", 9.0, 1.0)
	_setu_land(b_noop, 9.0, 1.0, {"kind": "fireball", "splash": 1.2})
	_setu_land(b_noop, 9.0, 1.0, {"kind": "jwala_ball", "splash": 1.2})
	var noop_unlit := true
	for v in b_noop.bridge_burn:
		if v != 0.0:
			noop_unlit = false
	_setu_seconds(b_noop, 3.5)
	_check.call(noop_cast and noop_unlit and _setu_bridges(b_noop).size() == 4, "Varunastra on a non-burning bridge is safe and shields it from fire while rain lasts")

	# 13. Burning bridge collapsing under a standing ground troop drops speed to moat speed + re-bridging
	var b_col := _setu_arena()
	b_col.terrain.fill(RaidModel.TERRAIN_BRIDGE)
	b_col.ignite_bridges_in_radius(5.0, 5.0, 10.0)
	_setu_seconds(b_col, RaidModel.BRIDGE_BURN_DUR - 0.3)
	var pad := _setu_put(b_col, "padati", 2.5, 2.5)
	b_col.step(DT)
	var bx0 := float(pad["x"])
	var by0 := float(pad["y"])
	_setu_steps(b_col, 2)
	var br_step := Vector2(float(pad["x"]) - bx0, float(pad["y"]) - by0).length()
	var on_br := b_col.terrain_at(float(pad["x"]), float(pad["y"])) == RaidModel.TERRAIN_BRIDGE
	_setu_seconds(b_col, 0.4)
	var px_now := float(pad["x"])
	var py_now := float(pad["y"])
	var collapsed_ok := (
		b_col.terrain_at(px_now, py_now) == RaidModel.TERRAIN_MOAT
		and b_col.bridge_burn[_setu_at(int(floor(px_now)), int(floor(py_now)))] == 0.0
		and is_finite(px_now)
		and is_finite(py_now)
		and float(pad["hp"]) > 0.0
	)
	_setu_steps(b_col, 2)
	var moat_step := Vector2(float(pad["x"]) - px_now, float(pad["y"]) - py_now).length()
	var ratio_ok := br_step > 0.1 and moat_step > 0.03 and absf(moat_step / br_step - RaidModel.terrain_speed("padati", RaidModel.TERRAIN_MOAT)) < 0.06

	var b_rebr := _setu_arena([], deck)
	var re_builder := _setu_put(b_rebr, "setu_vanara", 7.2, 1.0)
	_setu_land(b_rebr, 9.0, 1.0, {"kind": "fireball", "splash": 1.2})
	var burned_away := _setu_burns_down(b_rebr, 8, 1) and _setu_bridges(b_rebr).is_empty()
	_setu_seconds(b_rebr, 7.0)
	var rebridged := float(re_builder["hp"]) > 0.0 and _setu_bridges(b_rebr) == ["8,0", "9,0", "8,1", "9,1"]
	_check.call(on_br and collapsed_ok and ratio_ok and burned_away and rebridged, "collapsing bridge drops troop smoothly to moat speed with no NaN and living setu_vanara re-bridges it")

	# 14. Consecutive battle reset clears bridge_burn, terrain, terrain_ver and channeling state
	var b_prev := RaidBattle.new(6)
	b_prev.stage = "battle"
	b_prev.commander["dead"] = true
	for d in b_prev.buildings:
		if d["def"]["role"] == "defense":
			d["destroyed"] = true
	var moat_idx := b_prev.terrain.find(RaidModel.TERRAIN_MOAT)
	var mx_i := moat_idx % RaidModel.GRID
	var my_i := moat_idx / RaidModel.GRID
	var prev_builder := _setu_mason(b_prev, maxf(0.5, float(mx_i) - 0.5), float(my_i) + 0.5)
	_setu_seconds(b_prev, 0.5)
	var prev_active := bool(prev_builder["bridgeBuilding"]) and float(prev_builder["bridgeChannelT"]) > 0.0
	b_prev.terrain[moat_idx] = RaidModel.TERRAIN_BRIDGE
	b_prev.ignite_bridges_in_radius(float(mx_i) + 0.5, float(my_i) + 0.5, 1.0)
	var prev_lit := absf(b_prev.bridge_burn[moat_idx] - RaidModel.BRIDGE_BURN_DUR) < 0.001

	var b_next := RaidBattle.new(6)
	var next_burn_zero := true
	for v in b_next.bridge_burn:
		if v != 0.0:
			next_burn_zero = false
	var next_deploy := b_next.deploy("setu_vanara", 0.5, 0.5)
	var fresh_sv: Dictionary = b_next.troops[0]
	var reset_ok := (
		moat_idx >= 0
		and prev_active
		and prev_lit
		and next_burn_zero
		and not b_next.terrain.has(RaidModel.TERRAIN_BRIDGE)
		and int(b_next.terrain[moat_idx]) == RaidModel.TERRAIN_MOAT
		and b_next.terrain_ver == 0
		and next_deploy
		and not bool(fresh_sv["bridgeBuilding"])
		and float(fresh_sv["bridgeChannelT"]) == 0.0
		and int(fresh_sv["bridgeTargetX"]) == -1
		and int(fresh_sv["bridgeTargetY"]) == -1
	)
	_check.call(reset_ok, "consecutive RaidBattle resets bridge_burn, terrain, terrain_ver and channeling state cleanly")

	# 15. Knockback past slack resets channel, stun pauses channel, unreachable moat sets SETU_RETRY_DUR
	var bk := _setu_arena(pool)
	var tk := _setu_put(bk, "setu_vanara", 7.2, 1.0)
	_setu_seconds(bk, 0.7)
	var kb_started := bool(tk["bridgeBuilding"]) and float(tk["bridgeChannelT"]) > 0.5
	tk["x"] = 8.5 - (RaidModel.SETU_MOAT_REACH + RaidModel.SETU_CHANNEL_SLACK + 0.4)
	bk.step(DT)
	var kb_dropped := not bool(tk["bridgeBuilding"]) and float(tk["bridgeChannelT"]) == 0.0 and _setu_bridges(bk).is_empty()
	_setu_seconds(bk, 2.5)
	var kb_rebuilt := _setu_bridges(bk) == ["8,0", "9,0", "8,1", "9,1"]

	var bs := _setu_arena(pool)
	var ts := _setu_mason(bs, 7.2, 1.0)
	_setu_seconds(bs, 0.5)
	var ch_before := float(ts["bridgeChannelT"])
	ts["stunT"] = 0.5
	_setu_seconds(bs, 0.4)
	var stun_paused := absf(float(ts["bridgeChannelT"]) - ch_before) < 0.001 and _setu_bridges(bs).is_empty()
	_setu_seconds(bs, 1.0)
	var stun_resumed := _setu_bridges(bs) == ["8,0", "9,0", "8,1", "9,1"]

	var bu := _setu_arena([Vector2i(23, 0)])
	var blocker: Dictionary = bu.buildings[0]
	for bd in bu.buildings:
		if not bd["destroyed"] and bd["def"]["role"] != "wall":
			blocker = bd
			break
	for pt in [Vector2i(22, 0), Vector2i(23, 1), Vector2i(22, 1), Vector2i(21, 0), Vector2i(21, 1), Vector2i(22, 2), Vector2i(23, 2)]:
		bu._cells[_setu_at(pt.x, pt.y)] = blocker
	var tu := _setu_put(bu, "setu_vanara", 18.5, 4.5)
	bu.step(DT)
	var retry_set := absf(float(tu["bridgeRetryT"]) - RaidModel.SETU_RETRY_DUR) < 0.001 and not bool(tu["bridgeBuilding"])
	bu.step(DT)
	var fallback_fight := tu["target"] != null
	_check.call(
		kb_started and kb_dropped and kb_rebuilt and stun_paused and stun_resumed and retry_set and fallback_fight,
		"knockback past slack drops channel, stun pauses channel, and unreachable moat triggers SETU_RETRY_DUR fallback",
	)


# 19. Named Synergy Pairs (mirrors tests/raidSynergyPairs.test.ts)
static func _syn_field(specs: Array) -> Dictionary:
	var b := RaidBattle.new(0)
	b.stage = "battle"
	b.commander["dead"] = true
	b.terrain.fill(RaidModel.TERRAIN_FLAT)
	b._cells.fill(null)
	var base: Dictionary = b.buildings[0]
	var all_specs: Array = specs.duplicate()
	all_specs.append(["rajmahal", 19, 19])
	var list: Array = []
	for i in range(all_specs.size()):
		var spec: Array = all_specs[i]
		var kind: String = str(spec[0])
		var x: int = int(spec[1])
		var y: int = int(spec[2])
		var def: Dictionary = RaidModel.BUILDINGS[kind]
		var d: Dictionary = base.duplicate()
		d["id"] = 10000 + i
		d["kind"] = kind
		d["def"] = def
		d["x"] = x
		d["y"] = y
		d["size"] = int(def["size"])
		d["hp"] = float(def["hp"])
		d["maxHp"] = float(def["hp"])
		d["destroyed"] = false
		d["goldLeft"] = 0.0
		d["grainLeft"] = 0.0
		d["goldMax"] = 0.0
		d["grainMax"] = 0.0
		d["hexT"] = 0.0
		d["quenchT"] = 0.0
		d["sleepT"] = 0.0
		d["captureProgress"] = 0.0
		d["captured"] = false
		list.append(d)
	b.buildings = list
	for d in b.buildings:
		var bx := int(d["x"])
		var by := int(d["y"])
		var sz := int(d["size"])
		for ix in range(bx, bx + sz):
			for iy in range(by, by + sz):
				b._cells[iy * RaidModel.GRID + ix] = d
	return {"b": b, "built": list.slice(0, specs.size())}


static func _syn_put(b: RaidBattle, id: String, x: float, y: float, still: bool = false) -> Dictionary:
	b.army[id] = maxi(1, int(b.army.get(id, 0)))
	b.deploy(id, 0.5, 0.5)
	var t: Dictionary = b.troops[b.troops.size() - 1]
	t["x"] = x
	t["y"] = y
	t["spawnT"] = 1.0
	if still:
		var d: Dictionary = (t["def"] as Dictionary).duplicate()
		d["speed"] = 0.0
		t["def"] = d
	return t


static func _syn_events(ev: Array, id: String = "") -> Array:
	var out: Array = []
	for e in ev:
		if e.get("type", "") == "synergy" and (id == "" or str(e.get("synergy", "")) == id):
			out.append(e)
	return out


func _run_synergy_pair_tests() -> void:
	print("Named Synergy Pairs")
	const DT := 0.05

	# 1. Constants, metadata, and DURG_STRENGTH[4] parity
	var meta_ok: bool = (
		RaidModel.SYNERGY_ORDER == ["mantra_agni", "setu_varuna", "breach_charge", "shunya_peetha"]
		and RaidModel.SYNERGIES["mantra_agni"] == {"name": "MANTRA-AGNI", "subtitle": "+25% Burn in Hexed Ward", "color": "#ff8c42"}
		and RaidModel.SYNERGIES["setu_varuna"] == {"name": "SETU-VARUNA", "subtitle": "Bridge Fireproofed + Healed", "color": "#5cd6ff"}
		and RaidModel.SYNERGIES["breach_charge"] == {"name": "BREACH-CHARGE", "subtitle": "Riders +30% Sprint (4s)", "color": "#ffd166"}
		and RaidModel.SYNERGIES["shunya_peetha"] == {"name": "SHUNYA-PEETHA", "subtitle": "+30 Instant Raid Tapas", "color": "#c084fc"}
		and is_equal_approx(RaidModel.SYNERGY_MANTRA_AGNI_MUL, 1.25)
		and is_equal_approx(RaidModel.SYNERGY_SETU_VARUNA_HEAL, 45.0)
		and is_equal_approx(RaidModel.SYNERGY_SETU_VARUNA_HEAL_RADIUS, 1.5)
		and is_equal_approx(RaidModel.SYNERGY_BREACH_WINDOW, 5.0)
		and is_equal_approx(RaidModel.SYNERGY_BREACH_SPRINT_MUL, 1.3)
		and is_equal_approx(RaidModel.SYNERGY_BREACH_SPRINT_DUR, 4.0)
		and is_equal_approx(RaidModel.SYNERGY_SHUNYA_PEETHA_TAPAS, 30.0)
		and is_equal_approx(RaidModel.SYNERGY_CALLOUT_COOLDOWN, 2.5)
		and is_equal_approx(float(RaidModel.DURG_STRENGTH[4]), 2.28)
	)
	_check.call(meta_ok, "synergy order, metadata, tuning constants, and DURG_STRENGTH[4] = 2.28 match web 1:1")

	# 2. Mantra-Agni: positive + negative cases + real Mantrika bolt + cooldown
	var tick := (RaidModel.AGNEYA_TOTAL / float(RaidModel.SPELLS["agneya"]["duration"])) * DT
	var ma_scene := func() -> Dictionary:
		var res := _syn_field([["tapa_stambha", 4, 4], ["kosha", 6, 4], ["kosha", 10, 4]])
		var b: RaidBattle = res["b"]
		b.zones.append({"id": 90000, "spell": "agneya", "x": 8.3, "y": 5.0, "t": 0.0, "dur": 3.0, "radius": 2.4})
		var built: Array = res["built"]
		return {"b": b, "stambha": built[0], "near": built[1], "far": built[2]}

	var s_pos: Dictionary = ma_scene.call()
	var b_ma: RaidBattle = s_pos["b"]
	var st_ma: Dictionary = s_pos["stambha"]
	var near_ma: Dictionary = s_pos["near"]
	var far_ma: Dictionary = s_pos["far"]
	var far_dist := Vector2(float(far_ma["x"]) + 1.5 - 5.0, float(far_ma["y"]) + 1.5 - 5.0).length()
	st_ma["hexT"] = 2.0
	var ev_ma := _syn_events(_setu_steps(b_ma, 1, DT))
	var ma_pos_ok := (
		far_dist > RaidModel.STAMBHA_RADIUS
		and absf((float(st_ma["maxHp"]) - float(st_ma["hp"])) - tick * 1.25) < 0.01
		and absf((float(near_ma["maxHp"]) - float(near_ma["hp"])) - tick * 1.25) < 0.01
		and absf((float(far_ma["maxHp"]) - float(far_ma["hp"])) - tick) < 0.01
		and ev_ma.size() == 1
		and str(ev_ma[0]["synergy"]) == "mantra_agni"
		and absf(float(ev_ma[0]["x"]) - 8.3) < 0.001
		and absf(float(ev_ma[0]["y"]) - 5.0) < 0.001
		and int(b_ma.stats["synergies"]["mantra_agni"]) == 1
	)
	_check.call(ma_pos_ok, "Mantra-Agni burns hexed Tapa-Stambha and buildings inside STAMBHA_RADIUS 25% harder, and 1x outside")

	var ma_neg_ok := true
	for mode in ["unhexed", "expired", "expiring_this_step", "destroyed"]:
		var sn: Dictionary = ma_scene.call()
		var bn: RaidBattle = sn["b"]
		var stn: Dictionary = sn["stambha"]
		var nrn: Dictionary = sn["near"]
		if mode == "unhexed" or mode == "expired":
			stn["hexT"] = 0.0
		elif mode == "expiring_this_step":
			stn["hexT"] = DT
		elif mode == "destroyed":
			stn["hexT"] = 2.0
			stn["destroyed"] = true
		var evn := _syn_events(_setu_steps(bn, 1, DT))
		if not evn.is_empty() or int(bn.stats["synergies"]["mantra_agni"]) != 0:
			ma_neg_ok = false
		if not stn["destroyed"] and absf((float(stn["maxHp"]) - float(stn["hp"])) - tick) > 0.01:
			ma_neg_ok = false
		if absf((float(nrn["maxHp"]) - float(nrn["hp"])) - tick) > 0.01:
			ma_neg_ok = false

	var s_out: Dictionary = ma_scene.call()
	var b_out: RaidBattle = s_out["b"]
	s_out["stambha"]["hexT"] = 2.0
	b_out.zones[0]["x"] = 12.0
	var ev_out := _syn_events(_setu_steps(b_out, 1, DT))
	ma_neg_ok = (
		ma_neg_ok
		and ev_out.is_empty()
		and absf(float(s_out["near"]["maxHp"]) - float(s_out["near"]["hp"])) < 0.001
		and absf((float(s_out["far"]["maxHp"]) - float(s_out["far"]["hp"])) - tick) < 0.01
	)
	_check.call(ma_neg_ok, "Mantra-Agni gives no bonus for unhexed, expired, expiring-this-step, destroyed stambha, or out-of-radius burns")

	var res_bolt := _syn_field([["tapa_stambha", 4, 4]])
	var b_bolt: RaidBattle = res_bolt["b"]
	var st_bolt: Dictionary = res_bolt["built"][0]
	b_bolt.shots.append({
		"id": 90001, "kind": "troop_arrow", "x0": 5.0, "y0": 5.0, "x1": 5.0, "y1": 5.0,
		"t": 0.2, "dur": 0.2, "arc": 1.0, "damage": 1.0, "splash": 0.0,
		"troopId": -1, "buildingId": int(st_bolt["id"]), "hex": true,
	})
	b_bolt.step(DT)
	var hex_applied := absf(float(st_bolt["hexT"]) - RaidModel.MANTRIKA_HEX_SECONDS) < 0.001
	b_bolt.spells["agneya"] = 1
	b_bolt.cast("agneya", 5.0, 5.0)
	var bolt_ev := _syn_events(_setu_seconds(b_bolt, 1.0, DT), "mantra_agni")

	var s_cd: Dictionary = ma_scene.call()
	var b_cd: RaidBattle = s_cd["b"]
	var st_cd: Dictionary = s_cd["stambha"]
	st_cd["hexT"] = 10.0
	var ev_cd1 := _syn_events(_setu_seconds(b_cd, 2.0, DT))
	var dmg_cd := float(st_cd["maxHp"]) - float(st_cd["hp"])
	var ev_cd2 := _syn_events(_setu_seconds(b_cd, 0.8, DT))
	_check.call(
		hex_applied and bolt_ev.size() == 1 and ev_cd1.size() == 1
		and absf(dmg_cd - tick * 1.25 * 40.0) < 0.05
		and ev_cd2.size() == 1 and int(b_cd.stats["synergies"]["mantra_agni"]) == 2,
		"Mantra-Agni follows real Mantrika bolt + Agneyastra cast and throttles callout while applying bonus every tick",
	)

	# 2b. Mantra-Agni edge cases: multiple stambhas, wooden/wall/defense stacking, exact STAMBHA_RADIUS boundary
	var rf_multi := _syn_field([["tapa_stambha", 4, 4], ["tapa_stambha", 12, 4], ["kosha", 6, 4], ["kosha", 10, 4]])
	var b_multi: RaidBattle = rf_multi["b"]
	var bm: Array = rf_multi["built"]
	bm[0]["hexT"] = 3.0
	bm[1]["hexT"] = 0.0
	b_multi.zones.append({"id": 90010, "spell": "agneya", "x": 9.5, "y": 5.5, "t": 0.0, "dur": 3.0, "radius": 4.5})
	var ev_multi := _syn_events(_setu_steps(b_multi, 1, DT), "mantra_agni")
	var rf_ov := _syn_field([["tapa_stambha", 4, 4], ["tapa_stambha", 7, 4], ["kosha", 5, 7]])
	var b_ov: RaidBattle = rf_ov["b"]
	var bov: Array = rf_ov["built"]
	bov[0]["hexT"] = 3.0
	bov[1]["hexT"] = 3.0
	b_ov.zones.append({"id": 90011, "spell": "agneya", "x": 6.5, "y": 8.5, "t": 0.0, "dur": 3.0, "radius": 2.0})
	_setu_steps(b_ov, 1, DT)
	var rf_mat := _syn_field([["tapa_stambha", 4, 4], ["shivir", 6, 4], ["anna", 6, 7], ["wall", 5, 6], ["dhanush_burj", 2, 6]])
	var b_mat: RaidBattle = rf_mat["b"]
	var bmat: Array = rf_mat["built"]
	bmat[0]["hexT"] = 3.0
	b_mat.zones.append({"id": 90012, "spell": "agneya", "x": 6.0, "y": 6.0, "t": 0.0, "dur": 3.0, "radius": 3.5})
	_setu_steps(b_mat, 1, DT)
	var rf_edge := _syn_field([["tapa_stambha", 4, 4], ["vayu_stambha", 9, 4], ["vayu_stambha", 11, 4]])
	var b_edge: RaidBattle = rf_edge["b"]
	var bedge: Array = rf_edge["built"]
	bedge[0]["hexT"] = 3.0
	bedge[1]["x"] = 9.5
	bedge[2]["x"] = 9.51
	b_edge.zones.append({"id": 90013, "spell": "agneya", "x": 10.5, "y": 5.0, "t": 0.0, "dur": 3.0, "radius": 2.5})
	_setu_steps(b_edge, 1, DT)
	var ma_edge_ok := (
		ev_multi.size() == 1
		and absf((float(bm[2]["maxHp"]) - float(bm[2]["hp"])) - tick * 1.25) < 0.01
		and absf((float(bm[3]["maxHp"]) - float(bm[3]["hp"])) - tick) < 0.01
		and absf((float(bov[2]["maxHp"]) - float(bov[2]["hp"])) - tick * 1.25) < 0.01
		and absf((float(bmat[1]["maxHp"]) - float(bmat[1]["hp"])) - tick * 1.35 * 1.25) < 0.01
		and absf((float(bmat[2]["maxHp"]) - float(bmat[2]["hp"])) - tick * 1.35 * 1.25) < 0.01
		and is_equal_approx(float(bmat[1].get("burnT", 0.0)), 4.0)
		and is_equal_approx(float(bmat[2].get("burnT", 0.0)), 4.0)
		and absf((float(bmat[3]["maxHp"]) - float(bmat[3]["hp"])) - tick * 0.4 * 1.25) < 0.01
		and absf((float(bmat[4]["maxHp"]) - float(bmat[4]["hp"])) - tick * 1.25) < 0.01
		and absf((float(bedge[1]["maxHp"]) - float(bedge[1]["hp"])) - tick * 1.25) < 0.01
		and absf((float(bedge[2]["maxHp"]) - float(bedge[2]["hp"])) - tick) < 0.01
	)
	_check.call(ma_edge_ok, "Mantra-Agni handles multi-stambha wards without double-stack, stacks wood/wall/defense multipliers, and honors exact STAMBHA_RADIUS")

	# 3. Setu-Varuna: extinguish, fireproof, heal once clamped, unlit negative, Parvatastra clear, cooldown payoff
	var deck := [Vector2i(8, 0), Vector2i(9, 0), Vector2i(8, 1), Vector2i(9, 1)]
	var make_deck := func(lit: bool = true) -> RaidBattle:
		var rf := _syn_field([])
		var bd: RaidBattle = rf["b"]
		for pt in deck:
			var v: Vector2i = pt
			bd.terrain[_setu_at(v.x, v.y)] = RaidModel.TERRAIN_BRIDGE
		if lit:
			bd.ignite_bridges_in_radius(9.0, 1.0, 1.2)
		bd.spells["varuna"] = 3
		return bd

	var b_sv: RaidBattle = make_deck.call(true)
	var hurt := _syn_put(b_sv, "padati", 9.0, 1.0)
	var scratched := _syn_put(b_sv, "padati", 8.5, 1.5)
	var full_hp := _syn_put(b_sv, "padati", 8.5, 0.5)
	var far_t := _syn_put(b_sv, "padati", 9.5 + RaidModel.SYNERGY_SETU_VARUNA_HEAL_RADIUS + 0.1, 1.5)
	var fallen := _syn_put(b_sv, "padati", 9.0, 1.0)
	hurt["hp"] = 50.0
	scratched["hp"] = float(scratched["maxHp"]) - 10.0
	far_t["hp"] = 50.0
	fallen["hp"] = 0.0
	b_sv.consume_events()
	var sv_cast := b_sv.cast("varuna", 9.0, 1.0)
	var sv_tiles_ok := true
	for pt in deck:
		var v: Vector2i = pt
		var idx := _setu_at(v.x, v.y)
		if b_sv.bridge_burn[idx] != 0.0 or b_sv.bridge_saved[idx] != 1 or int(b_sv.terrain[idx]) != RaidModel.TERRAIN_BRIDGE:
			sv_tiles_ok = false
	var saved_sum := 0
	for v in b_sv.bridge_saved:
		saved_sum += int(v)
	var ev_sv := _syn_events(b_sv.consume_events())
	var sv_pos_ok := (
		sv_cast and sv_tiles_ok and saved_sum == 4
		and is_equal_approx(float(hurt["hp"]), 50.0 + RaidModel.SYNERGY_SETU_VARUNA_HEAL)
		and is_equal_approx(float(scratched["hp"]), float(scratched["maxHp"]))
		and is_equal_approx(float(full_hp["hp"]), float(full_hp["maxHp"]))
		and is_equal_approx(float(far_t["hp"]), 50.0)
		and is_equal_approx(float(fallen["hp"]), 0.0)
		and ev_sv.size() == 1
		and str(ev_sv[0]["synergy"]) == "setu_varuna"
		and absf(float(ev_sv[0]["x"]) - 9.0) < 0.001
		and absf(float(ev_sv[0]["y"]) - 1.0) < 0.001
		and int(ev_sv[0]["value"]) == 4
		and int(b_sv.stats["synergies"]["setu_varuna"]) == 1
	)
	_check.call(sv_pos_ok, "Setu-Varuna extinguishes burning bridge, sets bridge_saved, heals nearby troops once by +45 clamped to maxHp")

	var b_fp: RaidBattle = make_deck.call(true)
	b_fp.terrain[_setu_at(12, 1)] = RaidModel.TERRAIN_BRIDGE
	b_fp.quench_bridges_in_radius(9.0, 1.0, 1.2)
	b_fp.cast("varuna", 9.0, 1.0)
	_setu_seconds(b_fp, float(RaidModel.SPELLS["varuna"]["duration"]) + 0.2, DT)
	var fp_zones_empty := b_fp.zones.is_empty()
	b_fp.ignite_bridges_in_radius(10.0, 1.0, 4.0)
	var fp_ok := fp_zones_empty and absf(b_fp.bridge_burn[_setu_at(12, 1)] - RaidModel.BRIDGE_BURN_DUR) < 0.001
	for pt in deck:
		var v: Vector2i = pt
		if b_fp.bridge_burn[_setu_at(v.x, v.y)] != 0.0:
			fp_ok = false
	_setu_seconds(b_fp, RaidModel.BRIDGE_BURN_DUR + 0.2, DT)
	for pt in deck:
		var v: Vector2i = pt
		if int(b_fp.terrain[_setu_at(v.x, v.y)]) != RaidModel.TERRAIN_BRIDGE:
			fp_ok = false
	fp_ok = fp_ok and int(b_fp.terrain[_setu_at(12, 1)]) != RaidModel.TERRAIN_BRIDGE

	var b_unlit: RaidBattle = make_deck.call(false)
	var t_unlit := _syn_put(b_unlit, "padati", 9.0, 1.0)
	t_unlit["hp"] = 50.0
	b_unlit.cast("varuna", 9.0, 1.0)
	var unlit_hp_after_cast := float(t_unlit["hp"])
	var unlit_ev1 := _syn_events(b_unlit.consume_events())
	var unlit_ev2 := _syn_events(_setu_steps(b_unlit, 5, DT))
	var unlit_saved_zero := true
	for v in b_unlit.bridge_saved:
		if v != 0:
			unlit_saved_zero = false
	b_unlit.zones.clear()
	b_unlit.ignite_bridges_in_radius(9.0, 1.0, 1.2)
	var unlit_ok := (
		is_equal_approx(unlit_hp_after_cast, 50.0)
		and unlit_ev1.is_empty() and unlit_ev2.is_empty() and unlit_saved_zero
		and absf(b_unlit.bridge_burn[_setu_at(8, 1)] - RaidModel.BRIDGE_BURN_DUR) < 0.001
	)

	var b_parv: RaidBattle = make_deck.call(true)
	b_parv.cast("varuna", 9.0, 1.0)
	b_parv.spells["parvata"] = 1
	b_parv.cast("parvata", 9.0, 1.0)
	var parv_clear_ok := true
	for pt in deck:
		var v: Vector2i = pt
		var idx := _setu_at(v.x, v.y)
		if int(b_parv.terrain[idx]) != RaidModel.TERRAIN_FLAT or b_parv.bridge_saved[idx] != 0:
			parv_clear_ok = false

	var b_sv_cd: RaidBattle = make_deck.call(true)
	b_sv_cd.terrain[_setu_at(12, 1)] = RaidModel.TERRAIN_BRIDGE
	var t_sv_cd := _syn_put(b_sv_cd, "padati", 11.0, 1.5)
	t_sv_cd["hp"] = 10.0
	b_sv_cd.quench_bridges_in_radius(9.0, 1.0, 1.2)
	b_sv_cd.ignite_bridges_in_radius(12.5, 1.5, 0.4)
	b_sv_cd.quench_bridges_in_radius(12.5, 1.5, 0.4)
	var sv_cd_ok := (
		b_sv_cd.bridge_saved[_setu_at(12, 1)] == 1
		and is_equal_approx(float(t_sv_cd["hp"]), 10.0 + 2.0 * RaidModel.SYNERGY_SETU_VARUNA_HEAL)
		and _syn_events(b_sv_cd.consume_events()).size() == 1
		and int(b_sv_cd.stats["synergies"]["setu_varuna"]) == 1
	)
	_check.call(fp_ok and unlit_ok and parv_clear_ok and sv_cd_ok, "Setu-Varuna stays fireproof post-rain, ignores unlit bridges, clears on Parvatastra, and still pays off on cooldown")

	# 3b. Setu-Varuna continuous rain zone quenches frame-0 fire inside radius while leaving outside burning
	var b_cont: RaidBattle = _syn_field([])["b"]
	b_cont.terrain[_setu_at(8, 1)] = RaidModel.TERRAIN_BRIDGE
	b_cont.terrain[_setu_at(12, 1)] = RaidModel.TERRAIN_BRIDGE
	b_cont.zones.append({"id": 90020, "spell": "varuna", "x": 9.0, "y": 1.0, "t": 0.0, "dur": 4.5, "radius": 2.0})
	b_cont.ignite_bridges_in_radius(8.5, 1.5, 0.5)
	b_cont.ignite_bridges_in_radius(12.5, 1.5, 0.5)
	var cont_shield_ok := (
		b_cont.bridge_burn[_setu_at(8, 1)] == 0.0
		and absf(b_cont.bridge_burn[_setu_at(12, 1)] - RaidModel.BRIDGE_BURN_DUR) < 0.001
		and _syn_events(_setu_steps(b_cont, 1, DT), "setu_varuna").is_empty()
		and b_cont.bridge_saved[_setu_at(8, 1)] == 0
	)
	var t_cont := _syn_put(b_cont, "padati", 8.5, 1.5, true)
	t_cont["hp"] = 40.0
	b_cont.bridge_burn[_setu_at(8, 1)] = RaidModel.BRIDGE_BURN_DUR
	var ev_cont := _syn_events(_setu_steps(b_cont, 1, DT), "setu_varuna")
	var cont_quench_ok := (
		ev_cont.size() == 1
		and b_cont.bridge_burn[_setu_at(8, 1)] == 0.0
		and b_cont.bridge_saved[_setu_at(8, 1)] == 1
		and b_cont.bridge_saved[_setu_at(12, 1)] == 0
		and b_cont.bridge_burn[_setu_at(12, 1)] > 0.0
		and float(t_cont["hp"]) >= 40.0 + RaidModel.SYNERGY_SETU_VARUNA_HEAL
	)
	_check.call(cont_shield_ok and cont_quench_ok, "Setu-Varuna active rain zone shields inside, leaves outside burning, and quenches frame-0 fire inside radius")

	# 4. Breach-Charge: Vanara burst & melee, non-Vanara negatives, sprint speed & rubble immunity, expiry, end-to-end
	var rf_burst := _syn_field([["wall", 8, 4]])
	var b_burst: RaidBattle = rf_burst["b"]
	var w_burst: Dictionary = rf_burst["built"][0]
	var van_b := _syn_put(b_burst, "vanara", 7.6, 4.5)
	van_b["cd"] = 0.0
	var ev_burst := _setu_steps(b_burst, 1, DT)
	var saw_burst := false
	for e in ev_burst:
		if e.get("type", "") == "burst":
			saw_burst = true
	var fb_count := 0
	for v in b_burst.fresh_breach:
		if v > 0.0:
			fb_count += 1
	var burst_init_ok := (
		saw_burst and bool(w_burst["destroyed"]) and b_burst.troops.is_empty()
		and is_equal_approx(b_burst.fresh_breach[_setu_at(8, 4)], RaidModel.SYNERGY_BREACH_WINDOW)
		and fb_count == 1
	)
	_setu_seconds(b_burst, 2.0, DT)
	var burst_mid_ok := absf(b_burst.fresh_breach[_setu_at(8, 4)] - 3.0) < 0.01
	_setu_seconds(b_burst, 3.1, DT)
	var burst_end_ok := b_burst.fresh_breach[_setu_at(8, 4)] == 0.0

	var rf_melee := _syn_field([["wall", 8, 4]])
	var b_melee: RaidBattle = rf_melee["b"]
	var w_melee: Dictionary = rf_melee["built"][0]
	var van_m := _syn_put(b_melee, "vanara", 7.6, 4.5)
	var van_m_def: Dictionary = (van_m["def"] as Dictionary).duplicate()
	van_m_def["burst"] = 0.0
	van_m["def"] = van_m_def
	van_m["cd"] = 0.0
	_setu_steps(b_melee, 1, DT)
	var melee_ok := (
		bool(w_melee["destroyed"]) and b_melee.troops.has(van_m)
		and is_equal_approx(b_melee.fresh_breach[_setu_at(8, 4)], RaidModel.SYNERGY_BREACH_WINDOW)
	)
	_check.call(burst_init_ok and burst_mid_ok and burst_end_ok and melee_ok, "Breach-Charge marks 5s fresh_breach on Vanara burst and melee wall breaks and decays cleanly")

	# Negative wall-break sources: Padati, Parvatastra, Indrastra, Agni Kund chain blast
	var rf_pad := _syn_field([["wall", 8, 4]])
	var b_pad: RaidBattle = rf_pad["b"]
	var w_pad: Dictionary = rf_pad["built"][0]
	w_pad["hp"] = 1.0
	var t_pad := _syn_put(b_pad, "padati", 7.6, 4.5)
	t_pad["target"] = w_pad
	t_pad["cd"] = 0.0
	_setu_steps(b_pad, 1, DT)
	var neg_src_ok := bool(w_pad["destroyed"])
	for v in b_pad.fresh_breach:
		if v != 0.0:
			neg_src_ok = false
	for sp_id in ["parvata", "indra"]:
		var rf_sp := _syn_field([["wall", 8, 4]])
		var b_sp: RaidBattle = rf_sp["b"]
		var w_sp: Dictionary = rf_sp["built"][0]
		b_sp.spells[sp_id] = 1
		b_sp.cast(str(sp_id), 8.5, 4.5)
		if not bool(w_sp["destroyed"]) or not b_sp.rubble.has(_setu_at(8, 4)):
			neg_src_ok = false
		for v in b_sp.fresh_breach:
			if v != 0.0:
				neg_src_ok = false
	var rf_chain := _syn_field([["wall", 8, 4], ["agni_kund", 8, 6], ["wall", 12, 7]])
	var b_chain: RaidBattle = rf_chain["b"]
	var near_c: Dictionary = rf_chain["built"][0]
	var kund_c: Dictionary = rf_chain["built"][1]
	var chained_c: Dictionary = rf_chain["built"][2]
	kund_c["hp"] = 1.0
	var van_c := _syn_put(b_chain, "vanara", 8.5, 5.5)
	van_c["cd"] = 0.0
	_setu_steps(b_chain, 1, DT)
	neg_src_ok = (
		neg_src_ok and bool(near_c["destroyed"]) and bool(kund_c["destroyed"]) and bool(chained_c["destroyed"])
		and is_equal_approx(b_chain.fresh_breach[_setu_at(8, 4)], RaidModel.SYNERGY_BREACH_WINDOW)
		and b_chain.fresh_breach[_setu_at(12, 7)] == 0.0
	)
	_check.call(neg_src_ok, "non-Vanara wall breaks, astras, and Agni Kund chain blasts do not set fresh_breach")

	var stride := func(id: String, prep: Callable) -> Dictionary:
		var rf_s := _syn_field([])
		var bs: RaidBattle = rf_s["b"]
		prep.call(bs)
		var ts := _syn_put(bs, id, 8.5, 4.5)
		bs.consume_events()
		var evs := _syn_events(_setu_steps(bs, 1, DT))
		var moved := Vector2(float(ts["x"]) - 8.5, float(ts["y"]) - 4.5).length()
		return {"b": bs, "t": ts, "ev": evs, "moved": moved}
	var add_rub := func(bs: RaidBattle) -> void:
		bs.rubble[_setu_at(8, 4)] = true
	var add_fresh := func(bs: RaidBattle) -> void:
		bs.rubble[_setu_at(8, 4)] = true
		bs.fresh_breach[_setu_at(8, 4)] = RaidModel.SYNERGY_BREACH_WINDOW
	var ride := float(RaidModel.TROOPS["ashvarohi"]["speed"]) * DT

	var st_fresh: Dictionary = stride.call("ashvarohi", add_fresh)
	var st_open: Dictionary = stride.call("ashvarohi", func(_bs: RaidBattle) -> void: pass)
	var st_rub: Dictionary = stride.call("ashvarohi", add_rub)
	var st_old: Dictionary = stride.call("ashvarohi", func(bs: RaidBattle) -> void:
		add_fresh.call(bs)
		_setu_seconds(bs, RaidModel.SYNERGY_BREACH_WINDOW + 0.1, DT)
	)
	var st_pad: Dictionary = stride.call("padati", add_fresh)

	var rf_ci := _syn_field([["wall", 14, 4]])
	var b_ci: RaidBattle = rf_ci["b"]
	var w_ci: Dictionary = rf_ci["built"][0]
	var t_ci := _syn_put(b_ci, "ashvarohi", 8.5, 4.5)
	t_ci["target"] = w_ci
	t_ci["wall"] = w_ci
	t_ci["breachSprintT"] = 2.0
	_setu_steps(b_ci, 1, DT)
	var ci_ok := absf((float(t_ci["x"]) - 8.5) - ride * RaidModel.SYNERGY_BREACH_SPRINT_MUL) < 0.001

	# Sprint lasts 4s after leaving the breach
	var b_dur: RaidBattle = st_fresh["b"]
	var t_dur: Dictionary = st_fresh["t"]
	var fresh_t0 := float(t_dur["breachSprintT"])
	b_dur.fresh_breach.fill(0.0)
	_setu_seconds(b_dur, RaidModel.SYNERGY_BREACH_SPRINT_DUR - 0.1, DT)
	var still_sprinting := float(t_dur["breachSprintT"]) > 0.0
	_setu_seconds(b_dur, 0.2, DT)
	var sprint_ended := float(t_dur["breachSprintT"]) == 0.0

	# End-to-end Vanara -> Ashvarohi charge + squad callout dedupe
	var rf_e2e := _syn_field([["wall", 8, 4]])
	var b_e2e: RaidBattle = rf_e2e["b"]
	var v_e2e := _syn_put(b_e2e, "vanara", 7.6, 4.5)
	v_e2e["cd"] = 0.0
	_setu_steps(b_e2e, 1, DT)
	var rider := _syn_put(b_e2e, "ashvarohi", 6.5, 4.5)
	rider["path"] = [Vector2(7.5, 4.5), Vector2(8.5, 4.5), Vector2(9.5, 4.5)]
	rider["target"] = b_e2e.buildings[1]
	rider["repathIn"] = 9.0
	var e2e_ev := _syn_events(_setu_seconds(b_e2e, 1.0, DT), "breach_charge")

	var rf_sq := _syn_field([])
	var b_sq: RaidBattle = rf_sq["b"]
	add_fresh.call(b_sq)
	var squad: Array = []
	for d_off in [0.0, 0.1, 0.2]:
		squad.append(_syn_put(b_sq, "ashvarohi", 8.4 + float(d_off), 4.5))
	var sq_ev := _syn_events(_setu_steps(b_sq, 1, DT))
	var sq_all_sprint := true
	for st_u in squad:
		if not is_equal_approx(float(st_u["breachSprintT"]), RaidModel.SYNERGY_BREACH_SPRINT_DUR):
			sq_all_sprint = false

	var bc_ok := (
		is_equal_approx(fresh_t0, RaidModel.SYNERGY_BREACH_SPRINT_DUR)
		and absf(float(st_fresh["moved"]) - ride * RaidModel.SYNERGY_BREACH_SPRINT_MUL) < 0.001
		and (st_fresh["ev"] as Array).size() == 1
		and str((st_fresh["ev"] as Array)[0]["synergy"]) == "breach_charge"
		and int((st_fresh["b"] as RaidBattle).stats["synergies"]["breach_charge"]) == 1
		and absf(float(st_open["moved"]) - ride) < 0.001
		and absf(float(st_rub["moved"]) - ride * 0.72) < 0.001
		and ci_ok and still_sprinting and sprint_ended
		and e2e_ev.size() == 1 and float(rider["breachSprintT"]) > 0.0
		and float((st_old["t"] as Dictionary)["breachSprintT"]) == 0.0
		and (st_old["ev"] as Array).is_empty()
		and absf(float(st_old["moved"]) - ride * 0.72) < 0.001
		and float((st_pad["t"] as Dictionary)["breachSprintT"]) == 0.0
		and (st_pad["ev"] as Array).is_empty()
		and absf(float(st_pad["moved"]) - float(RaidModel.TROOPS["padati"]["speed"]) * DT * 0.72) < 0.001
		and sq_ev.size() == 1 and sq_all_sprint and int(b_sq.stats["synergies"]["breach_charge"]) == 1
	)
	_check.call(bc_ok, "Breach-Charge sprints Ashvarohi 1.3x for 4s ignoring rubble (walk & close_in), rejects expired/non-rider, dedupes squad")

	# 4b. Breach-Charge edge cases: refresh without re-emit, clamped boundary coords, fallen rider ignored
	var b_ref: RaidBattle = _syn_field([])["b"]
	add_fresh.call(b_ref)
	var r_ref := _syn_put(b_ref, "ashvarohi", 8.5, 4.5)
	r_ref["breachSprintT"] = 2.0
	b_ref.synergy_cooldown["breach_charge"] = 0.0
	b_ref.consume_events()
	var ev_ref := _syn_events(_setu_steps(b_ref, 1, DT), "breach_charge")
	var ref_ok := (
		is_equal_approx(float(r_ref["breachSprintT"]), RaidModel.SYNERGY_BREACH_SPRINT_DUR)
		and ev_ref.is_empty()
		and int(b_ref.stats["synergies"]["breach_charge"]) == 0
	)
	var b_bnd: RaidBattle = _syn_field([])["b"]
	b_bnd.fresh_breach[_setu_at(0, 0)] = RaidModel.SYNERGY_BREACH_WINDOW
	b_bnd.fresh_breach[_setu_at(RaidModel.GRID - 1, RaidModel.GRID - 1)] = RaidModel.SYNERGY_BREACH_WINDOW
	var r_dead := _syn_put(b_bnd, "ashvarohi", 0.5, 0.5)
	r_dead["hp"] = 0.0
	b_bnd.consume_events()
	var dead_ok := _syn_events(_setu_steps(b_bnd, 1, DT), "breach_charge").is_empty() and int(b_bnd.stats["synergies"]["breach_charge"]) == 0
	var r_lo := _syn_put(b_bnd, "ashvarohi", -0.2, -0.2)
	b_bnd.consume_events()
	var lo_ok := (
		_syn_events(_setu_steps(b_bnd, 1, DT), "breach_charge").size() == 1
		and is_equal_approx(float(r_lo["breachSprintT"]), RaidModel.SYNERGY_BREACH_SPRINT_DUR)
	)
	b_bnd.synergy_cooldown["breach_charge"] = 0.0
	var r_hi := _syn_put(b_bnd, "ashvarohi", float(RaidModel.GRID) + 0.2, float(RaidModel.GRID) + 0.2)
	b_bnd.consume_events()
	var hi_ok := (
		_syn_events(_setu_steps(b_bnd, 1, DT), "breach_charge").size() == 1
		and is_equal_approx(float(r_hi["breachSprintT"]), RaidModel.SYNERGY_BREACH_SPRINT_DUR)
	)
	_check.call(ref_ok and dead_ok and lo_ok and hi_ok, "Breach-Charge refreshes active sprint without re-emitting, clamps boundary coords, and ignores fallen riders")

	# 5. Shunya-Peetha: +30 Tapas once on capture, triggers boon at 100, negative on razing
	var capture_peetha := func(start_tapas: float) -> Dictionary:
		var rf_p := _syn_field([["trigger_peetha", 4, 4]])
		var bp: RaidBattle = rf_p["b"]
		bp.raid_tapas = start_tapas
		_syn_put(bp, "padati", 5.0, 2.6, true)
		return {"b": bp, "peetha": rf_p["built"][0], "ev": _setu_seconds(bp, RaidModel.TRIGGER_CAPTURE_SECONDS + 0.2, DT)}

	var c0: Dictionary = capture_peetha.call(0.0)
	var b_sp0: RaidBattle = c0["b"]
	var p0: Dictionary = c0["peetha"]
	var ev_sp0: Array = _syn_events(c0["ev"])
	var had_boon0 := false
	for e in c0["ev"]:
		if e.get("type", "") == "tapas_boon":
			had_boon0 = true
	var later_sp0 := _syn_events(_setu_seconds(b_sp0, 4.0, DT))

	var overflow_ok := true
	for pair in [[70.0, 0.0], [80.0, 10.0], [85.0, 15.0]]:
		var start_t: float = float(pair[0])
		var rem_t: float = float(pair[1])
		var co: Dictionary = capture_peetha.call(start_t)
		var b_ovp: RaidBattle = co["b"]
		var evo: Array = co["ev"]
		var boons_o := 0
		var i_cap := -1
		var i_boon := -1
		var i_syn := -1
		for ei in range(evo.size()):
			var et: String = str(evo[ei].get("type", ""))
			if et == "trigger_captured" and i_cap < 0:
				i_cap = ei
			elif et == "tapas_boon":
				boons_o += 1
				if i_boon < 0:
					i_boon = ei
			elif et == "synergy" and str(evo[ei].get("synergy", "")) == "shunya_peetha" and i_syn < 0:
				i_syn = ei
		if boons_o != 1 or not is_equal_approx(b_ovp.raid_tapas, rem_t) or int(b_ovp.stats["synergies"]["shunya_peetha"]) != 1 or not (i_cap >= 0 and i_boon > i_cap and i_syn > i_boon):
			overflow_ok = false

	var rf_raze := _syn_field([["trigger_peetha", 4, 4]])
	var b_raze: RaidBattle = rf_raze["b"]
	var p_raze: Dictionary = rf_raze["built"][0]
	b_raze.damage_building(p_raze, 1e6)
	var raze_ev: Array = b_raze.consume_events()
	raze_ev.append_array(_setu_seconds(b_raze, 1.0, DT))
	var saw_trig := false
	for e in raze_ev:
		if e.get("type", "") == "trigger_captured":
			saw_trig = true

	var sp_ok := (
		bool(p0["captured"]) and not bool(p0["destroyed"])
		and is_equal_approx(b_sp0.raid_tapas, RaidModel.SYNERGY_SHUNYA_PEETHA_TAPAS)
		and ev_sp0.size() == 1
		and str(ev_sp0[0]["synergy"]) == "shunya_peetha"
		and absf(float(ev_sp0[0]["x"]) - 5.0) < 0.001
		and absf(float(ev_sp0[0]["y"]) - 5.0) < 0.001
		and is_equal_approx(float(ev_sp0[0]["value"]), 30.0)
		and int(b_sp0.stats["synergies"]["shunya_peetha"]) == 1
		and not had_boon0 and later_sp0.is_empty() and is_equal_approx(b_sp0.raid_tapas, 30.0)
		and overflow_ok
		and bool(p_raze["captured"]) and saw_trig
		and _syn_events(raze_ev).is_empty()
		and is_equal_approx(b_raze.raid_tapas, 8.0)
		and int(b_raze.stats["synergies"]["shunya_peetha"]) == 0
	)
	_check.call(sp_ok, "Shunya-Peetha grants +30 Tapas once on capture, triggers ordered tapas_boon at 70/80/85, and ignores razed Peetha")

	# 6. Cooldown/dedupe, determinism across all 4 synergies, and clean battle reset
	var b_cd_test: RaidBattle = _syn_field([])["b"]
	var cd_ok: bool = (
		b_cd_test.emit_synergy("mantra_agni", 1.0, 2.0, 3)
		and not b_cd_test.emit_synergy("mantra_agni", 1.0, 2.0)
		and b_cd_test.emit_synergy("setu_varuna", 1.0, 2.0)
		and b_cd_test.stats["synergies"] == {"mantra_agni": 1, "setu_varuna": 1, "breach_charge": 0, "shunya_peetha": 0}
	)
	var cd_evs := b_cd_test.consume_events()
	cd_ok = (
		cd_ok and cd_evs.size() == 2
		and cd_evs[0] == {"type": "synergy", "synergy": "mantra_agni", "x": 1.0, "y": 2.0, "value": 3}
		and cd_evs[1] == {"type": "synergy", "synergy": "setu_varuna", "x": 1.0, "y": 2.0}
	)
	_setu_seconds(b_cd_test, RaidModel.SYNERGY_CALLOUT_COOLDOWN - 0.1, DT)
	cd_ok = cd_ok and not b_cd_test.emit_synergy("mantra_agni", 1.0, 2.0)
	_setu_seconds(b_cd_test, 0.15, DT)
	cd_ok = cd_ok and float(b_cd_test.synergy_cooldown["mantra_agni"]) == 0.0 and b_cd_test.emit_synergy("mantra_agni", 1.0, 2.0)
	_check.call(cd_ok, "synergy callouts enforce 2.5s per-synergy cooldown independently")

	var run_all_synergies := func() -> Dictionary:
		var rf_d := _syn_field([["tapa_stambha", 13, 13], ["trigger_peetha", 4, 12], ["wall", 8, 4], ["kosha", 12, 3]])
		var bd: RaidBattle = rf_d["b"]
		var built_d: Array = rf_d["built"]
		for x in [15, 16]:
			bd.terrain[_setu_at(int(x), 1)] = RaidModel.TERRAIN_BRIDGE
		bd.ignite_bridges_in_radius(16.0, 1.5, 1.0)
		_syn_put(bd, "vanara", 7.6, 4.5)
		_syn_put(bd, "padati", 5.0, 10.6)
		bd.spells["varuna"] = 1
		bd.spells["agneya"] = 1
		var log: Array = []
		var seen: Dictionary = {}
		for i in range(160):
			if i == 10:
				bd.cast("varuna", 16.0, 1.5)
			if i == 15:
				_syn_put(bd, "ashvarohi", 6.5, 4.5)
				_syn_put(bd, "ashvarohi", 5.5, 4.5)
			if i == 20:
				built_d[0]["hexT"] = RaidModel.MANTRIKA_HEX_SECONDS
				bd.cast("agneya", 14.0, 14.0)
			for e in _syn_events(_setu_steps(bd, 1, DT)):
				seen[str(e["synergy"])] = true
				log.append([i, e])
			var tr_snap: Array = []
			for t in bd.troops:
				tr_snap.append([int(t["id"]), float(t["x"]), float(t["y"]), float(t["hp"]), float(t.get("breachSprintT", 0.0))])
			var b_snap: Array = []
			for d in bd.buildings:
				b_snap.append(float(d["hp"]))
			log.append([bd.raid_tapas, tr_snap, b_snap])
		return {"log": log, "seen": seen, "stats": bd.stats, "saved": Array(bd.bridge_saved)}

	var det1: Dictionary = run_all_synergies.call()
	var det2: Dictionary = run_all_synergies.call()
	var all_seen := (det1["seen"] as Dictionary).size() == RaidModel.SYNERGY_ORDER.size()
	_check.call(all_seen and det1["log"] == det2["log"] and det1["stats"] == det2["stats"] and det1["saved"] == det2["saved"], "all 4 Named Synergy Pairs fire deterministically in identical raids")

	var b_dirty: RaidBattle = _syn_field([])["b"]
	b_dirty.bridge_saved.fill(1)
	b_dirty.fresh_breach.fill(5.0)
	for sid in RaidModel.SYNERGY_ORDER:
		b_dirty.emit_synergy(str(sid), 1.0, 1.0)
	var b_fresh := RaidBattle.new(6)
	var saved_zero := true
	for v in b_fresh.bridge_saved:
		if v != 0:
			saved_zero = false
	var breach_zero := true
	for v in b_fresh.fresh_breach:
		if v != 0.0:
			breach_zero = false
	var zero_syn := {"mantra_agni": 0, "setu_varuna": 0, "breach_charge": 0, "shunya_peetha": 0}
	var zero_cd := {"mantra_agni": 0.0, "setu_varuna": 0.0, "breach_charge": 0.0, "shunya_peetha": 0.0}
	var fresh_reset_ok: bool = (
		b_fresh.bridge_saved.size() == RaidModel.GRID * RaidModel.GRID
		and b_fresh.fresh_breach.size() == RaidModel.GRID * RaidModel.GRID
		and saved_zero and breach_zero
		and b_fresh.synergy_cooldown == zero_cd
		and b_fresh.stats["synergies"] == zero_syn
		and RaidBattle.empty_stats()["synergies"] == zero_syn
	)
	_check.call(fresh_reset_ok, "fresh RaidBattle initializes bridge_saved, fresh_breach, synergy_cooldown, and stats.synergies cleanly")

	# 7. RaidScene synergy event visual feedback (floater, sparks, 2.2s banner pill & reset)
	var scene_res := load("res://scenes/Raid.tscn") as PackedScene
	if scene_res != null:
		var rs := scene_res.instantiate() as RaidScene
		rs.set_anchors_preset(Control.PRESET_TOP_LEFT)
		rs.size = Vector2(1280.0, 720.0)
		rs.battle = _syn_field([])["b"]
		rs.battle.emit_synergy("setu_varuna", 9.0, 1.0, 4)
		rs._update_fx(DT)
		var has_floater := false
		for fl in rs.floaters:
			if str(fl["text"]) == "SETU-VARUNA" and (fl["color"] as Color).is_equal_approx(Color("#5cd6ff")):
				has_floater = true
		var has_spark := false
		for pt in rs.particles:
			if str(pt["kind"]) == "spark" and (pt["color"] as Color).is_equal_approx(Color("#5cd6ff")):
				has_spark = true
		var banner_set := (
			str(rs.synergy_banner.get("id", "")) == "setu_varuna"
			and is_equal_approx(float(rs.synergy_banner.get("max", 0.0)), 2.2)
		)
		for _i in range(46):
			rs._update_fx(DT)
		var banner_faded := rs.synergy_banner.is_empty()
		rs.battle.synergy_cooldown["setu_varuna"] = 0.0
		rs.battle.emit_synergy("setu_varuna", 9.0, 1.0)
		rs._update_fx(DT)
		var banner_back := not rs.synergy_banner.is_empty()
		rs._reset_fx()
		var banner_reset := rs.synergy_banner.is_empty()
		rs.battle.synergy_cooldown["setu_varuna"] = 0.0
		rs.battle.emit_synergy("setu_varuna", 9.0, 1.0)
		rs._update_fx(DT)
		var banner_before_restart := not rs.synergy_banner.is_empty()
		rs.start_chapter(0)
		var banner_after_restart := rs.synergy_banner.is_empty()
		rs.free()
		_check.call(has_floater and has_spark and banner_set and banner_faded and banner_back and banner_reset and banner_before_restart and banner_after_restart, "RaidScene handles synergy events with floater, sparks, 2.2s fading pill banner, and clean reset/restart")


# 20. Pratibimba Astra (Defense-Cloning Raid Spell — mirrors tests/raidPratibimbaAstra.test.ts)
static func _pr_field(specs: Array, chapter_idx: int = 0) -> Dictionary:
	var b := RaidBattle.new(chapter_idx)
	b.stage = "battle"
	b.commander["dead"] = true
	b.terrain.fill(RaidModel.TERRAIN_FLAT)
	b.spells["pratibimba"] = 1
	b._cells.fill(null)
	var base: Dictionary = b.buildings[0]
	var all_specs: Array = specs.duplicate()
	all_specs.append(["rajmahal", 19, 19])
	var new_buildings: Array = []
	for i in range(all_specs.size()):
		var sp: Array = all_specs[i]
		var kind: String = str(sp[0])
		var bx: int = int(sp[1])
		var by: int = int(sp[2])
		var def: Dictionary = RaidModel.BUILDINGS[kind]
		var sz: int = int(def["size"])
		var hp_v: float = float(def["hp"])
		var d: Dictionary = base.duplicate(true)
		d["id"] = 10000 + i
		d["kind"] = kind
		d["def"] = def
		d["x"] = bx
		d["y"] = by
		d["size"] = sz
		d["hp"] = hp_v
		d["maxHp"] = hp_v
		d["destroyed"] = false
		d["goldLeft"] = 0.0
		d["grainLeft"] = 0.0
		d["goldMax"] = 0.0
		d["grainMax"] = 0.0
		d["sleepT"] = 0.0
		d["quenchT"] = 0.0
		d["hexT"] = 0.0
		d["burnT"] = 0.0
		d["captureProgress"] = 0.0
		d["captured"] = false
		d["turretAstra"] = ""
		new_buildings.append(d)
	b.buildings = new_buildings
	for d_var in b.buildings:
		var d: Dictionary = d_var
		var dx0: int = int(d["x"])
		var dy0: int = int(d["y"])
		var dsz: int = int(d["size"])
		for ix in range(dx0, dx0 + dsz):
			for jy in range(dy0, dy0 + dsz):
				b._cells[jy * RaidModel.GRID + ix] = d
	return {"b": b, "built": b.buildings.slice(0, specs.size())}


static func _pr_mirrored(specs: Array, chapter_idx: int = 0) -> Dictionary:
	var f: Dictionary = _pr_field(specs, chapter_idx)
	var b: RaidBattle = f["b"]
	var built: Array = f["built"]
	var source: Dictionary = built[0]
	for d_var in built:
		var d: Dictionary = d_var
		d["sleepT"] = 999.0
	var cx: float = float(source["x"]) + float(source["size"]) * 0.5
	var cy: float = float(source["y"]) + float(source["size"]) * 0.5
	b.cast("pratibimba", cx + 1.0, cy)
	b.consume_events()
	var phantom: Dictionary = b.allied_turrets[0] if not b.allied_turrets.is_empty() else {}
	return {"b": b, "built": built, "source": source, "phantom": phantom}


static func _pr_commander_at(b: RaidBattle, x: float, y: float, asleep: bool = true) -> void:
	b.commander["dead"] = false
	b.commander["hp"] = float(b.commander["maxHp"])
	b.commander["x"] = x
	b.commander["y"] = y
	b.commander["homeX"] = x
	b.commander["homeY"] = y
	b.commander["sleepT"] = 999.0 if asleep else 0.0


static func _pr_run(b: RaidBattle, secs: float, dt: float = 0.05) -> Array:
	var out: Array = []
	var steps: int = int(round(secs / dt))
	for _i in range(steps):
		b.step(dt)
		out.append_array(b.consume_events())
	return out


static func _pr_types(ev_list: Array) -> Array:
	var out: Array = []
	for e_var in ev_list:
		var e: Dictionary = e_var
		out.append(str(e["type"]))
	return out


static func _pr_lost(d: Dictionary) -> float:
	return float(d["maxHp"]) - float(d["hp"])


static func _pr_hit(b: RaidBattle, kind: String) -> float:
	var bdef: Dictionary = RaidModel.BUILDINGS[kind]
	return float(bdef.get("damage", 0.0)) * RaidModel.defense_damage_mul(float(b.plan["level"]))


func _run_pratibimba_tests() -> void:
	print("Pratibimba Astra")
	const CLONABLE := ["dhanush_burj", "shataghni", "sahasra_burj", "agni_kund", "jwala_yantra", "vayu_stambha", "astra_turret"]

	# 1. Data & constants
	var sp_def: Dictionary = RaidModel.SPELLS.get("pratibimba", {})
	var data_ok: bool = (
		str(sp_def.get("id", "")) == "pratibimba"
		and str(sp_def.get("name", "")) == "Pratibimba Astra"
		and str(sp_def.get("blurb", "")) == "Mirror phantom: clones an enemy defense for 9s to turn its fire on the fort."
		and is_equal_approx(float(sp_def.get("radius", 0.0)), 2.2)
		and is_equal_approx(float(sp_def.get("duration", 0.0)), 9.0)
		and str(sp_def.get("color", "")) == "#7ef0ff"
		and is_equal_approx(RaidModel.PRATIBIMBA_HP_FRAC, 0.35)
		and is_equal_approx(RaidModel.PRATIBIMBA_DURATION, 9.0)
		and is_equal_approx(RaidModel.PRATIBIMBA_SPAWN_OFFSET, 1.35)
		and RaidModel.SPELL_ORDER == ["agneya", "indra", "vayavya", "varuna", "parvata", "sammohana", "kavacha", "pratibimba"]
	)
	_check.call(data_ok, "Pratibimba spell metadata, constants and SPELL_ORDER match web 1:1")

	var charges: Array = []
	for c in range(RaidModel.FORTRESS_COUNT):
		var fp: Dictionary = RaidModel.fortress_plan(c)
		var fps: Dictionary = fp["spells"]
		charges.append(int(fps.get("pratibimba", -1)))
	var b5 := RaidBattle.new(5)
	_check.call(
		charges == [0, 0, 0, 0, 0, 1, 1, 1, 1, 2]
		and int(b5.spells.get("pratibimba", 0)) == 1
		and b5.allied_turrets.is_empty(),
		"Pratibimba unlocks at Ch. VI with a second charge at Ch. X and starts with empty allied_turrets",
	)

	var clonable_found: Array = []
	for k_var in RaidModel.BUILDINGS.keys():
		var kind_k: String = str(k_var)
		var f_k: Dictionary = _pr_field([[kind_k, 4, 4]])
		var built_k: Array = f_k["built"]
		var b_k: Dictionary = built_k[0]
		if RaidBattle.is_clonable_defense(b_k):
			clonable_found.append(kind_k)
	clonable_found.sort()
	var want_clonable: Array = CLONABLE.duplicate()
	want_clonable.sort()
	var f_dead: Dictionary = _pr_field([["dhanush_burj", 4, 4]])
	var dead_b: Dictionary = (f_dead["built"] as Array)[0]
	dead_b["destroyed"] = true
	_check.call(
		clonable_found == want_clonable and not RaidBattle.is_clonable_defense(dead_b),
		"is_clonable_defense matches only standing shooting defenses (all 7 kinds)",
	)

	# 2. Denied casts (free of charge)
	var deny_cases: Array = [
		[15.0, 2.0],
		[5.5, 5.5],
		[13.0, 5.0],
		[4.5, 14.5],
		[13.3, 13.5],
	]
	var deny_ok := true
	for dc_var in deny_cases:
		var dc: Array = dc_var
		var dx: float = float(dc[0])
		var dy: float = float(dc[1])
		var fd: Dictionary = _pr_field([["kosha", 4, 4], ["tapa_stambha", 12, 4], ["wall", 4, 14], ["dhanush_burj", 8, 12]])
		var bd: RaidBattle = fd["b"]
		bd.stage = "scout"
		var ok_c: bool = bd.cast("pratibimba", dx, dy)
		var evs: Array = bd.consume_events()
		var ev0: Dictionary = evs[0] if evs.size() == 1 else {}
		if (
			ok_c
			or evs.size() != 1
			or str(ev0.get("type", "")) != "denied"
			or str(ev0.get("kind", "")) != "pratibimba"
			or int(bd.spells["pratibimba"]) != 1
			or int(bd.stats["spellsCast"]) != 0
			or bd.stage != "scout"
			or not bd.allied_turrets.is_empty()
		):
			deny_ok = false
	_check.call(deny_ok, "Pratibimba cast on empty ground, non-defenses, passive Tapa-Stambha, walls or out-of-reach is denied free of charge")

	# 3. Spawning across all 7 clonable defense kinds
	var spawn_all_ok := true
	for kind_s in CLONABLE:
		var fs: Dictionary = _pr_field([[kind_s, 8, 8]])
		var bs: RaidBattle = fs["b"]
		var src: Dictionary = (fs["built"] as Array)[0]
		if kind_s == "astra_turret":
			src["turretAstra"] = "vajra"
		var cx: float = float(src["x"]) + float(src["size"]) * 0.5
		var cy: float = float(src["y"]) + float(src["size"]) * 0.5
		var ok1: bool = bs.cast("pratibimba", cx + 1.0, cy)
		var evs_s: Array = bs.consume_events()
		var want_hp: float = float(RaidModel._js_round(float(src["maxHp"]) * 0.35))
		var at: Dictionary = bs.allied_turrets[0] if bs.allied_turrets.size() == 1 else {}
		var ev1: Dictionary = evs_s[1] if evs_s.size() == 2 else {}
		var ok2: bool = bs.cast("pratibimba", cx, cy)
		if (
			not ok1 or ok2
			or int(bs.spells["pratibimba"]) != 0
			or int(bs.stats["spellsCast"]) != 1
			or bs.allied_turrets.size() != 1
			or int(at.get("source_id", -1)) != int(src["id"])
			or str(at.get("kind", "")) != kind_s
			or int(at.get("size", -1)) != int(src["size"])
			or not is_equal_approx(float(at.get("hp", -1.0)), want_hp)
			or not is_equal_approx(float(at.get("max_hp", -1.0)), want_hp)
			or not is_equal_approx(float(at.get("t", -1.0)), 0.0)
			or not is_equal_approx(float(at.get("dur", -1.0)), 9.0)
			or not is_equal_approx(float(at.get("cd", -1.0)), 0.25)
			or not is_equal_approx(float(at.get("aim", -1.0)), 0.0)
			or not is_equal_approx(float(at.get("hit_flash", -1.0)), 0.0)
			or not is_equal_approx(float(at.get("since_shot", -1.0)), 9.0)
			or str(at.get("turret_astra", "")) != str(src["turretAstra"])
			or absf(float(at.get("x", 0.0)) - (cx + RaidModel.PRATIBIMBA_SPAWN_OFFSET)) > 0.001
			or absf(float(at.get("y", 0.0)) - cy) > 0.001
			or _pr_types(evs_s) != ["spell", "pratibimba_spawn"]
			or str(ev1.get("kind", "")) != kind_s
		):
			spawn_all_ok = false
	_check.call(spawn_all_ok, "Pratibimba raises a 35% max-HP, 9s phantom with exact fields for all 7 clonable defense kinds")

	# Wounded tower uses maxHp; center cast uses fixed offset; edge cast clamps to [0.8, GRID - 0.8]; tie-break by lowest id
	var fw: Dictionary = _pr_field([["dhanush_burj", 8, 8]])
	var bw: RaidBattle = fw["b"]
	var w_src: Dictionary = (fw["built"] as Array)[0]
	w_src["hp"] = 10.0
	bw.cast("pratibimba", 9.5, 9.5)
	var wounded_hp_ok: bool = is_equal_approx(float((bw.allied_turrets[0] as Dictionary)["hp"]), float(RaidModel._js_round(float(w_src["maxHp"]) * 0.35)))
	var center_off_ok: bool = (
		absf(float((bw.allied_turrets[0] as Dictionary)["x"]) - (9.5 + RaidModel.PRATIBIMBA_SPAWN_OFFSET)) < 0.001
		and absf(float((bw.allied_turrets[0] as Dictionary)["y"]) - 9.85) < 0.001
	)
	var f_edge: Dictionary = _pr_field([["dhanush_burj", 21, 0]])
	var b_edge: RaidBattle = f_edge["b"]
	b_edge.cast("pratibimba", 23.5, 1.5)
	var edge_ok: bool = absf(float((b_edge.allied_turrets[0] as Dictionary)["x"]) - (float(RaidModel.GRID) - 0.8)) < 0.001
	var f_tie: Dictionary = _pr_field([["dhanush_burj", 10, 8], ["shataghni", 4, 8]])
	var b_tie: RaidBattle = f_tie["b"]
	b_tie.cast("pratibimba", 8.5, 9.5)
	var tie_src: int = int((b_tie.allied_turrets[0] as Dictionary)["source_id"])
	var f_near: Dictionary = _pr_field([["dhanush_burj", 10, 8], ["shataghni", 4, 8]])
	var b_near: RaidBattle = f_near["b"]
	b_near.cast("pratibimba", 8.2, 9.5)
	var near_src: int = int((b_near.allied_turrets[0] as Dictionary)["source_id"])
	_check.call(
		wounded_hp_ok and center_off_ok and edge_ok
		and tie_src == int(((f_tie["built"] as Array)[0] as Dictionary)["id"])
		and near_src == int(((f_near["built"] as Array)[1] as Dictionary)["id"]),
		"Pratibimba uses maxHp, fixed center offset, clamped edge offset, nearest targeting and lowest-id tie-breaker",
	)

	# 4. Tapa-Stambha wards & hex/destroyed bypass
	var ward_ok := true
	for wcase_var in [[13, 8.0, false, true], [14, 11.0, true, false]]:
		var wcase: Array = wcase_var
		var wx: int = int(wcase[0])
		var cast_x: float = float(wcase[1])
		var cov_cast: bool = bool(wcase[2])
		var cov_tower: bool = bool(wcase[3])
		var fwa: Dictionary = _pr_field([["dhanush_burj", 8, 8], ["tapa_stambha", wx, 9]])
		var bwa: RaidBattle = fwa["b"]
		var ward_b: Dictionary = (fwa["built"] as Array)[1]
		var d_cast: float = sqrt(pow(float(wx) + 1.0 - cast_x, 2.0) + 0.25)
		var d_tow: float = sqrt(pow(float(wx) + 1.0 - 9.5, 2.0) + 0.25)
		var res_w: bool = bwa.cast("pratibimba", cast_x, 9.5)
		var evs_w: Array = bwa.consume_events()
		var ev1_w: Dictionary = evs_w[1] if evs_w.size() == 2 else {}
		if (
			(d_cast <= RaidModel.STAMBHA_RADIUS) != cov_cast
			or (d_tow <= RaidModel.STAMBHA_RADIUS) != cov_tower
			or not res_w
			or int(bwa.spells["pratibimba"]) != 0
			or not bwa.allied_turrets.is_empty()
			or not is_equal_approx(_pr_lost(ward_b), RaidModel.STAMBHA_RECOIL)
			or _pr_types(evs_w) != ["spell", "stambha_block"]
			or str(ev1_w.get("kind", "")) != "pratibimba"
		):
			ward_ok = false
	var bypass_ok := true
	for mode in ["hex", "dead"]:
		var fwb: Dictionary = _pr_field([["dhanush_burj", 8, 8], ["tapa_stambha", 13, 9]])
		var bwb: RaidBattle = fwb["b"]
		var wb_b: Dictionary = (fwb["built"] as Array)[1]
		if mode == "hex":
			wb_b["hexT"] = 2.0
		else:
			wb_b["destroyed"] = true
		var ok_b: bool = bwb.cast("pratibimba", 9.5, 9.5)
		var evs_b: Array = bwb.consume_events()
		if not ok_b or bwb.allied_turrets.size() != 1 or not is_equal_approx(_pr_lost(wb_b), 0.0) or _pr_types(evs_b) != ["spell", "pratibimba_spawn"]:
			bypass_ok = false
	_check.call(ward_ok and bypass_ok, "Tapa-Stambha blocks Pratibimba on cast point or tower center with recoil, bypassed when hexed or destroyed")

	# 5. Phantom fire across all 7 defense kinds
	# Dhanush Burj -> nearest building
	var m_db: Dictionary = _pr_mirrored([["dhanush_burj", 2, 8], ["kosha", 8, 8]])
	var b_db: RaidBattle = m_db["b"]
	var ev_db: Array = _pr_run(b_db, 0.7)
	var shot_db: Dictionary = {}
	for e_var in ev_db:
		var e: Dictionary = e_var
		if str(e["type"]) == "shot":
			shot_db = e
			break
	_check.call(
		str(shot_db.get("kind", "")) == "dhanush_burj" and bool(shot_db.get("allied", false))
		and absf(_pr_lost(m_db["source"]) - _pr_hit(b_db, "dhanush_burj")) < 0.01
		and is_equal_approx(_pr_lost(b_db.buildings[1]), 0.0),
		"Dhanush Burj phantom fires allied arrow at nearest building",
	)

	# Dhanush Burj -> commander when nearest
	var m_cmd: Dictionary = _pr_mirrored([["dhanush_burj", 2, 8], ["kosha", 9, 8]])
	var b_cmd: RaidBattle = m_cmd["b"]
	(m_cmd["source"] as Dictionary)["destroyed"] = true
	_pr_commander_at(b_cmd, 7.0, 9.5)
	_pr_run(b_cmd, 0.7)
	_check.call(
		absf(_pr_lost(b_cmd.commander) - _pr_hit(b_cmd, "dhanush_burj")) < 0.01
		and is_equal_approx(_pr_lost(b_cmd.buildings[1]), 0.0),
		"Dhanush Burj phantom fires at commander when commander is nearest",
	)

	# Non-wall preference
	var m_wl: Dictionary = _pr_mirrored([["dhanush_burj", 2, 8], ["wall", 6, 9], ["kosha", 8, 8]])
	var b_wl: RaidBattle = m_wl["b"]
	var built_wl: Array = m_wl["built"]
	(m_wl["source"] as Dictionary)["destroyed"] = true
	_pr_run(b_wl, 0.9)
	var wall_spared: bool = is_equal_approx(_pr_lost(built_wl[1]), 0.0) and absf(_pr_lost(built_wl[2]) - _pr_hit(b_wl, "dhanush_burj")) < 0.01
	(built_wl[2] as Dictionary)["destroyed"] = true
	_pr_run(b_wl, 1.2)
	_check.call(wall_spared and _pr_lost(built_wl[1]) > 0.0, "Phantom skips walls while non-wall targets are in range, then shoots walls")

	# Shataghni splash hurts commander, never player's troops
	var m_sh: Dictionary = _pr_mirrored([["shataghni", 2, 8]])
	var b_sh: RaidBattle = m_sh["b"]
	(m_sh["source"] as Dictionary)["destroyed"] = true
	_pr_commander_at(b_sh, 8.0, 9.5)
	b_sh.deploy("padati", 0.5, 0.5)
	var sh_t: Dictionary = b_sh.troops[0]
	sh_t["x"] = 8.3
	sh_t["y"] = 9.5
	sh_t["spawnT"] = 1.0
	var sh_tdef: Dictionary = (sh_t["def"] as Dictionary).duplicate()
	sh_tdef["speed"] = 0.0
	sh_t["def"] = sh_tdef
	_pr_run(b_sh, 0.9)
	_check.call(
		absf(_pr_lost(b_sh.commander) - _pr_hit(b_sh, "shataghni")) < 0.01
		and is_equal_approx(float(sh_t["hp"]), float(sh_t["maxHp"])),
		"Shataghni phantom splash hurts commander but never player's troops",
	)

	# Sahasra-Dhanush 10-arrow fan across buildings and commander
	var m_sa: Dictionary = _pr_mirrored([["sahasra_burj", 2, 8], ["kosha", 7, 8]])
	var b_sa: RaidBattle = m_sa["b"]
	var built_sa: Array = m_sa["built"]
	_pr_commander_at(b_sa, 6.0, 9.5)
	var ev_sa: Array = []
	for _step_i in range(10):
		ev_sa = _pr_run(b_sa, 0.05)
		if _pr_types(ev_sa).has("volley10"):
			break
	var all_allied_arrows := b_sa.shots.size() == 10
	for s_var in b_sa.shots:
		var s: Dictionary = s_var
		if not bool(s.get("allied", false)) or str(s["kind"]) != "arrow":
			all_allied_arrows = false
	_pr_run(b_sa, 1.0)
	var dmg_sa: float = _pr_hit(b_sa, "sahasra_burj")
	_check.call(
		_pr_types(ev_sa).has("volley10") and all_allied_arrows
		and absf(_pr_lost(m_sa["source"]) - 4.0 * dmg_sa) < 0.01
		and absf(_pr_lost(b_sa.commander) - 3.0 * dmg_sa) < 0.01
		and absf(_pr_lost(built_sa[1]) - 3.0 * dmg_sa) < 0.01,
		"Sahasra-Dhanush phantom fans 10 allied arrows across buildings and commander nearest-first",
	)

	# Jwala-Yantra splash + burn ignition (respecting quenchT, creating no enemyFire zones)
	var jwala_ok := true
	for quenched in [false, true]:
		var m_jw: Dictionary = _pr_mirrored([["jwala_yantra", 2, 8]])
		var b_jw: RaidBattle = m_jw["b"]
		var src_jw: Dictionary = m_jw["source"]
		_pr_commander_at(b_jw, 4.5, 9.5)
		if quenched:
			src_jw["quenchT"] = 9.0
		_pr_run(b_jw, 0.8)
		var dmg_jw: float = _pr_hit(b_jw, "jwala_yantra")
		if absf(_pr_lost(b_jw.commander) - dmg_jw) > 0.01 or not b_jw.zones.is_empty():
			jwala_ok = false
		if quenched:
			if absf(_pr_lost(src_jw) - dmg_jw) > 0.01 or float(src_jw.get("burnT", 0.0)) != 0.0:
				jwala_ok = false
		else:
			if _pr_lost(src_jw) <= dmg_jw or float(src_jw.get("burnT", 0.0)) <= 1.0 or float(src_jw.get("burnT", 0.0)) > 2.0:
				jwala_ok = false
	_check.call(jwala_ok, "Jwala-Yantra phantom splashes and ignites unquenched buildings without spawning enemy fire zones")

	# Agni Kund respects minRange blind spot
	var m_ak: Dictionary = _pr_mirrored([["agni_kund", 2, 8], ["kosha", 10, 8]])
	var b_ak: RaidBattle = m_ak["b"]
	var built_ak: Array = m_ak["built"]
	_pr_run(b_ak, 2.3)
	_check.call(
		is_equal_approx(_pr_lost(m_ak["source"]), 0.0)
		and absf(_pr_lost(built_ak[1]) - _pr_hit(b_ak, "agni_kund")) < 0.01,
		"Agni Kund phantom lobs past its minRange blind spot",
	)

	# Vayu-Stambha gust damages and pushes commander unless blocked by a building
	var vayu_ok := true
	for blocked in [false, true]:
		var specs_v: Array = [["vayu_stambha", 2, 8], ["kosha", 6, 8]] if blocked else [["vayu_stambha", 2, 8]]
		var m_vy: Dictionary = _pr_mirrored(specs_v)
		var b_vy: RaidBattle = m_vy["b"]
		_pr_commander_at(b_vy, 5.0, 9.0)
		var ev_vy: Array = _pr_run(b_vy, 0.4)
		var gust_ev: Dictionary = {}
		for e_var in ev_vy:
			var e: Dictionary = e_var
			if str(e["type"]) == "vayu_gust":
				gust_ev = e
				break
		var want_x: float = 5.0 if blocked else 5.0 + RaidModel.VAYU_GUST_PUSH
		if (
			gust_ev.is_empty() or not bool(gust_ev.get("allied", false))
			or absf(_pr_lost(m_vy["source"]) - _pr_hit(b_vy, "vayu_stambha")) > 0.01
			or absf(_pr_lost(b_vy.commander) - _pr_hit(b_vy, "vayu_stambha")) > 0.01
			or absf(float(b_vy.commander["x"]) - want_x) > 0.01
			or absf(float(b_vy.commander["y"]) - 9.0) > 0.01
		):
			vayu_ok = false
	_check.call(vayu_ok, "Vayu-Stambha phantom gust hurts and knocks back commander without pushing into buildings")

	# Divya-Astra Turret map-wide range + Vajra commander sleep
	var f_at: Dictionary = _pr_field([["astra_turret", 2, 8]])
	var b_at: RaidBattle = f_at["b"]
	var src_at: Dictionary = (f_at["built"] as Array)[0]
	src_at["turretAstra"] = "vajra"
	src_at["sleepT"] = 999.0
	b_at.cast("pratibimba", 4.0, 9.0)
	_pr_commander_at(b_at, 4.9, 9.0, false)
	var ev_at: Array = _pr_run(b_at, 0.4)
	var ta_ev: Dictionary = {}
	for e_var in ev_at:
		var e: Dictionary = e_var
		if str(e["type"]) == "turret_astra":
			ta_ev = e
			break
	var m_far: Dictionary = _pr_mirrored([["astra_turret", 2, 2]])
	var b_far: RaidBattle = m_far["b"]
	(m_far["source"] as Dictionary)["destroyed"] = true
	_pr_run(b_far, 0.4)
	_check.call(
		str(ta_ev.get("kind", "")) == "vajra" and bool(ta_ev.get("allied", false))
		and absf(_pr_lost(src_at) - _pr_hit(b_at, "astra_turret")) < 0.01
		and absf(_pr_lost(b_at.commander) - _pr_hit(b_at, "astra_turret")) < 0.01
		and float(b_at.commander["sleepT"]) > 1.0
		and absf(_pr_lost(b_far.buildings[1]) - _pr_hit(b_far, "astra_turret")) < 0.01,
		"Divya-Astra Turret phantom strikes map-wide and Vajra puts commander to sleep",
	)

	# Giri +15% range boost & Sahasra chapter range boost
	var m_st: Dictionary = _pr_mirrored([["dhanush_burj", 2, 8], ["kosha", 12, 8]], 0)
	var b_st: RaidBattle = m_st["b"]
	(m_st["source"] as Dictionary)["destroyed"] = true
	_pr_run(b_st, 1.0)
	var m_gi: Dictionary = _pr_mirrored([["dhanush_burj", 2, 8], ["kosha", 12, 8]], 1)
	var b_gi: RaidBattle = m_gi["b"]
	(m_gi["source"] as Dictionary)["destroyed"] = true
	_pr_run(b_gi, 1.0)
	var m_s0: Dictionary = _pr_mirrored([["sahasra_burj", 2, 8], ["kosha", 13, 8]], 0)
	var b_s0: RaidBattle = m_s0["b"]
	(m_s0["source"] as Dictionary)["destroyed"] = true
	_pr_run(b_s0, 1.2)
	var m_s5: Dictionary = _pr_mirrored([["sahasra_burj", 2, 8], ["kosha", 13, 8]], 5)
	var b_s5: RaidBattle = m_s5["b"]
	(m_s5["source"] as Dictionary)["destroyed"] = true
	_pr_run(b_s5, 1.2)
	_check.call(
		is_equal_approx(_pr_lost((m_st["built"] as Array)[1]), 0.0)
		and _pr_lost((m_gi["built"] as Array)[1]) > 0.0
		and is_equal_approx(_pr_lost((m_s0["built"] as Array)[1]), 0.0)
		and _pr_lost((m_s5["built"] as Array)[1]) > 0.0,
		"Phantom turrets inherit Giri +15% range boost and Sahasra chapter range scaling",
	)

	# 6. Counterfire and lifetime
	var counter_all_ok := true
	for kind_c in CLONABLE:
		var fc: Dictionary = _pr_field([[kind_c, 2, 8], [kind_c, 10, 8]])
		var bc: RaidBattle = fc["b"]
		var ksz: float = float(RaidModel.BUILDINGS[kind_c]["size"])
		bc.cast("pratibimba", 2.0 + ksz * 0.5 + 1.0, 8.0 + ksz * 0.5)
		var at_c: Dictionary = bc.allied_turrets[0]
		_pr_run(bc, 4.0)
		if float(at_c["hp"]) >= float(at_c["max_hp"]):
			counter_all_ok = false
	_check.call(counter_all_ok, "every enemy defense kind (all 7) counterfires and damages a Pratibimba phantom")

	# Shattered before 9s expiry
	var f_shat: Dictionary = _pr_field([
		["dhanush_burj", 8, 8], ["dhanush_burj", 12, 8], ["dhanush_burj", 8, 12],
		["dhanush_burj", 12, 12], ["shataghni", 4, 8],
	])
	var b_shat: RaidBattle = f_shat["b"]
	b_shat.cast("pratibimba", 9.5, 9.5)
	var at_shat: Dictionary = b_shat.allied_turrets[0]
	var ev_shat: Array = _pr_run(b_shat, 8.0)
	var exp_shat: Array = []
	for e_var in ev_shat:
		var e: Dictionary = e_var
		if str(e["type"]) == "pratibimba_expire":
			exp_shat.append(e)
	_check.call(
		is_equal_approx(float(at_shat["hp"]), 0.0)
		and float(at_shat["t"]) < 8.0
		and b_shat.allied_turrets.is_empty()
		and exp_shat.size() == 1
		and str((exp_shat[0] as Dictionary)["kind"]) == "dhanush_burj",
		"enemy counterfire shatters a phantom before 9s and emits pratibimba_expire once",
	)

	# damage_allied_turret flashes and shatters exactly once
	var m_dmg: Dictionary = _pr_mirrored([["dhanush_burj", 2, 8]])
	var b_dmg: RaidBattle = m_dmg["b"]
	var ph_dmg: Dictionary = m_dmg["phantom"]
	b_dmg.damage_allied_turret(ph_dmg, 5.0)
	var flash_set: bool = absf(float(ph_dmg["max_hp"]) - float(ph_dmg["hp"]) - 5.0) < 0.001 and is_equal_approx(float(ph_dmg["hit_flash"]), 1.0)
	b_dmg.damage_allied_turret(ph_dmg, 1e6)
	b_dmg.damage_allied_turret(ph_dmg, 1e6)
	_check.call(
		flash_set and b_dmg.allied_turrets.is_empty() and _pr_types(b_dmg.consume_events()) == ["pratibimba_expire"],
		"damage_allied_turret sets hit_flash and shatters exactly once",
	)

	# 9s expiry
	var m_exp: Dictionary = _pr_mirrored([["dhanush_burj", 2, 8]])
	var b_exp: RaidBattle = m_exp["b"]
	var ev_before: Array = _pr_run(b_exp, 8.9)
	var alive_89: bool = not _pr_types(ev_before).has("pratibimba_expire") and b_exp.allied_turrets.size() == 1
	var ev_after: Array = _pr_run(b_exp, 0.2)
	var exp_count := 0
	for t_name in _pr_types(ev_after):
		if str(t_name) == "pratibimba_expire":
			exp_count += 1
	_check.call(alive_89 and exp_count == 1 and b_exp.allied_turrets.is_empty(), "Pratibimba phantom fades cleanly after 9.0s")

	# Battle-end guard while phantom stands
	var f_end: Dictionary = _pr_field([["dhanush_burj", 2, 8]])
	var b_end: RaidBattle = f_end["b"]
	(b_end.buildings[0] as Dictionary)["sleepT"] = 999.0
	for tid in RaidModel.TROOP_ORDER:
		b_end.army[tid] = 0
	for sid in RaidModel.SPELL_ORDER:
		b_end.spells[sid] = 1 if sid == "pratibimba" else 0
	b_end.hero_deployed = true
	b_end.cast("pratibimba", 4.5, 9.5)
	_pr_run(b_end, 8.8)
	var held_off: bool = b_end.allied_turrets.size() == 1 and b_end.stage == "battle"
	_pr_run(b_end, 1.5)
	_check.call(held_off and b_end.allied_turrets.is_empty() and b_end.stage == "over", "battle-end guard holds off defeat while phantom turret is alive")

	# Post-battle settle only decays hit_flash
	var m_over: Dictionary = _pr_mirrored([["dhanush_burj", 2, 8]])
	var b_over: RaidBattle = m_over["b"]
	var ph_over: Dictionary = m_over["phantom"]
	b_over.damage_allied_turret(ph_over, 5.0)
	b_over.surrender()
	_pr_run(b_over, 1.0)
	_check.call(
		is_equal_approx(float(ph_over["hit_flash"]), 0.0)
		and is_equal_approx(float(ph_over["t"]), 0.0)
		and b_over.shots.is_empty(),
		"after battle ends, phantom only settles hit_flash and does not age or shoot",
	)

	# 7. Determinism, Tapas boon, and legacy save safety
	var play_det := func() -> Array:
		var b := RaidBattle.new(5)
		for d_var in b.buildings:
			var d: Dictionary = d_var
			if str(d["kind"]) == "tapa_stambha":
				d["hexT"] = 60.0
		for i in range(5):
			b.deploy("padati", 0.5 + float(i) * 0.5, 0.5)
		var first_clonable: Dictionary = {}
		for d_var in b.buildings:
			var d: Dictionary = d_var
			if RaidBattle.is_clonable_defense(d):
				first_clonable = d
				break
		b.cast("pratibimba", float(first_clonable["x"]) + 0.5, float(first_clonable["y"]) + 0.5)
		var log: Array = []
		for _i in range(240):
			b.step(0.05)
			var at_snap: Array = []
			for at_var in b.allied_turrets:
				var at_d: Dictionary = at_var
				at_snap.append([int(at_d["id"]), float(at_d["hp"]), float(at_d["t"]), float(at_d["aim"]), float(at_d["cd"])])
			var b_snap: Array = []
			for x_var in b.buildings:
				var x: Dictionary = x_var
				b_snap.append(float(x["hp"]))
			log.append([at_snap, b_snap, float(b.commander["hp"]), b.consume_events()])
		return log
	var det_a: Array = play_det.call()
	var det_b: Array = play_det.call()
	var first_frame_ats: Array = (det_a[0] as Array)[0]
	_check.call(first_frame_ats.size() == 1 and det_a == det_b, "Pratibimba simulation is deterministic across identical runs")

	# Tapas boon
	var b_boon := RaidBattle.new(5)
	b_boon.spells["pratibimba"] = 0
	b_boon.add_raid_tapas(100.0, 3.0, 3.0)
	var boon_evs: Array = b_boon.consume_events()
	var saw_pr_boon := false
	for e_var in boon_evs:
		var e: Dictionary = e_var
		if str(e["type"]) == "tapas_boon" and str(e.get("kind", "")) == "pratibimba":
			saw_pr_boon = true
	_check.call(int(b_boon.spells["pratibimba"]) == 1 and saw_pr_boon, "Tapas boon grants Pratibimba Astra when scarcest")

	# Legacy save safety (missing key in spells / plan.spells)
	var b_leg := RaidBattle.new(5)
	b_leg.spells.erase("pratibimba")
	var leg_cast: bool = b_leg.cast("pratibimba", 12.0, 12.0)
	var leg_evs: Array = b_leg.consume_events()
	var leg_left: int = b_leg.spells_left()
	b_leg.add_raid_tapas(100.0, 3.0, 3.0)
	var b_old := RaidBattle.new(5)
	b_old.spells.erase("pratibimba")
	(b_old.plan["spells"] as Dictionary).erase("pratibimba")
	b_old.add_raid_tapas(300.0, 3.0, 3.0)
	_check.call(
		not leg_cast and leg_evs.is_empty() and leg_left >= 0
		and int(b_leg.spells.get("pratibimba", 0)) == 1
		and not b_old.spells.has("pratibimba"),
		"missing pratibimba spell key is treated safely as 0 charges without error",
	)

	# 8. RaidScene visuals: denied/spawn/expire callouts, cyan particles, clean reset
	var scene_res := load("res://scenes/Raid.tscn") as PackedScene
	if scene_res != null:
		var rs := scene_res.instantiate() as RaidScene
		rs.set_anchors_preset(Control.PRESET_TOP_LEFT)
		rs.size = Vector2(1280.0, 720.0)
		var f_v: Dictionary = _pr_field([["dhanush_burj", 8, 8]])
		rs.battle = f_v["b"]
		var collect_texts := func() -> Array:
			rs.floaters.clear()
			rs._update_fx(0.05)
			var out: Array = []
			for fl_var in rs.floaters:
				var fl: Dictionary = fl_var
				out.append(str(fl["text"]))
			return out
		rs.battle.cast("pratibimba", 2.0, 2.0)
		var t_deny: Array = collect_texts.call()
		rs.battle.cast("pratibimba", 9.5, 9.5)
		var t_spawn: Array = collect_texts.call()
		var has_cyan := false
		for pt_var in rs.particles:
			var pt: Dictionary = pt_var
			if (pt["color"] as Color).is_equal_approx(Color("#7ef0ff")):
				has_cyan = true
		rs.battle.damage_allied_turret(rs.battle.allied_turrets[0], 1e6)
		var t_exp: Array = collect_texts.call()
		rs.start_chapter(5)
		var reset_ok: bool = rs.battle.allied_turrets.is_empty() and rs.particles.is_empty() and rs.floaters.is_empty()
		rs.free()
		_check.call(
			t_deny == ["No defense here to mirror!"]
			and t_spawn == ["Pratibimba Astra!", "DHANUSH BURJ MIRRORED!"]
			and has_cyan
			and t_exp == ["PHANTOM FADES"]
			and reset_ok,
			"RaidScene handles Pratibimba denied, spawn, expire callouts, cyan particles and clean reset",
		)

	# 9. Edge-case parity tests (mirroring tests/raidPratibimbaAstra.test.ts)
	# Low-edge clamping [0.8, GRID - 0.8]
	var f_low: Dictionary = _pr_field([["dhanush_burj", 0, 0]])
	var b_low: RaidBattle = f_low["b"]
	var ok_low: bool = b_low.cast("pratibimba", 0.2, 0.2)
	var at_low: Dictionary = b_low.allied_turrets[0] if not b_low.allied_turrets.is_empty() else {}
	_check.call(
		ok_low and absf(float(at_low.get("x", 0.0)) - 0.8) < 0.001 and absf(float(at_low.get("y", 0.0)) - 0.8) < 0.001,
		"Pratibimba clamps spawn position to low edge [0.8, 0.8]",
	)

	# Source defense destroyed mid-lifetime: phantom survives, retargets, and lives full 9s
	var m_srcd: Dictionary = _pr_mirrored([["dhanush_burj", 2, 8], ["kosha", 8, 8]])
	var b_srcd: RaidBattle = m_srcd["b"]
	var src_d: Dictionary = m_srcd["source"]
	var built_srcd: Array = m_srcd["built"]
	src_d["hp"] = 10.0
	_pr_run(b_srcd, 0.9)
	var src_dead_keep: bool = bool(src_d["destroyed"]) and b_srcd.allied_turrets.size() == 1
	_pr_run(b_srcd, 1.2)
	var retarget_hit: bool = _pr_lost(built_srcd[1]) > 0.0 and b_srcd.allied_turrets.size() == 1
	_pr_run(b_srcd, 7.2)
	_check.call(
		src_dead_keep and retarget_hit and b_srcd.allied_turrets.is_empty(),
		"Pratibimba phantom survives its source defense being destroyed, retargets, and fades at 9s",
	)

	# Two simultaneous clones: tick, fire, expire same tick, and shatter in same splash without skipping indices
	var f_two: Dictionary = _pr_field([["dhanush_burj", 2, 8], ["shataghni", 8, 8], ["kosha", 5, 13]])
	var b_two: RaidBattle = f_two["b"]
	var built_two: Array = f_two["built"]
	b_two.spells["pratibimba"] = 2
	for d_var in built_two:
		var d_t: Dictionary = d_var
		d_t["sleepT"] = 999.0
	var two_c1: bool = b_two.cast("pratibimba", 4.5, 9.5)
	var two_c2: bool = b_two.cast("pratibimba", 8.5, 9.5)
	b_two.consume_events()
	var two_spawned: bool = two_c1 and two_c2 and b_two.allied_turrets.size() == 2
	_pr_run(b_two, 1.5)
	var both_fired: bool = _pr_lost(built_two[0]) > 0.0 and _pr_lost(built_two[1]) > 0.0
	var ev_two_exp: Array = _pr_run(b_two, 8.0)
	var two_exp_cnt := 0
	for tn in _pr_types(ev_two_exp):
		if str(tn) == "pratibimba_expire":
			two_exp_cnt += 1
	var f_spl2: Dictionary = _pr_field([["dhanush_burj", 6, 8], ["shataghni", 12, 8]])
	var b_spl2: RaidBattle = f_spl2["b"]
	var built_spl2: Array = f_spl2["built"]
	b_spl2.spells["pratibimba"] = 2
	(built_spl2[0] as Dictionary)["sleepT"] = 999.0
	b_spl2.cast("pratibimba", 8.5, 9.5)
	b_spl2.cast("pratibimba", 8.6, 9.5)
	b_spl2.consume_events()
	for at_var in b_spl2.allied_turrets:
		var at_s2: Dictionary = at_var
		at_s2["hp"] = 10.0
	var ev_spl2: Array = _pr_run(b_spl2, 3.0)
	var spl2_exp_cnt := 0
	for tn in _pr_types(ev_spl2):
		if str(tn) == "pratibimba_expire":
			spl2_exp_cnt += 1
	_check.call(
		two_spawned and both_fired and b_two.allied_turrets.is_empty() and two_exp_cnt == 2
		and b_spl2.allied_turrets.is_empty() and spl2_exp_cnt == 2,
		"two simultaneous Pratibimba clones tick, fire, take splash, and expire cleanly without skipping indices",
	)

	# Target tie-break: building beats commander at exact equal distance
	var m_tb: Dictionary = _pr_mirrored([["dhanush_burj", 8, 8], ["kosha", 13, 8]])
	var b_tb: RaidBattle = m_tb["b"]
	var built_tb: Array = m_tb["built"]
	var ph_tb: Dictionary = m_tb["phantom"]
	(m_tb["source"] as Dictionary)["destroyed"] = true
	var ph_tb_x: float = float(ph_tb["x"])
	var ph_tb_y: float = float(ph_tb["y"])
	var eq_dist: float = RaidBattle.dist_to_building(ph_tb_x, ph_tb_y, built_tb[1])
	_pr_commander_at(b_tb, ph_tb_x, ph_tb_y + eq_dist)
	_pr_run(b_tb, 0.7)
	_check.call(
		_pr_lost(built_tb[1]) > 0.0 and is_equal_approx(_pr_lost(b_tb.commander), 0.0),
		"phantom target tie-break prefers building over commander at exact equal distance",
	)

	# Allied Jwala-Yantra and Agni Kund never ignite allied timber bridges
	var bridge_safe := true
	for bkind in ["jwala_yantra", "agni_kund"]:
		var m_br: Dictionary = _pr_mirrored([[bkind, 2, 8], ["kosha", 10, 8]])
		var b_br: RaidBattle = m_br["b"]
		var built_br: Array = m_br["built"]
		if bkind == "jwala_yantra":
			(built_br[0] as Dictionary)["destroyed"] = true
		var idx1: int = 9 * RaidModel.GRID + 9
		var idx2: int = 11 * RaidModel.GRID + 10
		b_br.terrain[idx1] = RaidModel.TERRAIN_BRIDGE
		b_br.terrain[idx2] = RaidModel.TERRAIN_BRIDGE
		_pr_run(b_br, 2.5)
		if (
			_pr_lost(built_br[1]) <= 0.0
			or b_br.bridge_burn[idx1] != 0.0
			or b_br.bridge_burn[idx2] != 0.0
			or int(b_br.terrain[idx1]) != RaidModel.TERRAIN_BRIDGE
			or int(b_br.terrain[idx2]) != RaidModel.TERRAIN_BRIDGE
		):
			bridge_safe = false
	_check.call(bridge_safe, "allied Jwala-Yantra and Agni Kund never ignite allied timber bridges")

	# Allied splash / gust / astra never damage player troops, player hero, or another allied turret
	var no_ff := true
	for ff_kind in ["shataghni", "vayu_stambha", "astra_turret"]:
		var f_ff: Dictionary = _pr_field([[ff_kind, 2, 8], ["dhanush_burj", 7, 8]])
		var b_ff: RaidBattle = f_ff["b"]
		var built_ff: Array = f_ff["built"]
		b_ff.spells["pratibimba"] = 2
		(built_ff[0] as Dictionary)["sleepT"] = 999.0
		(built_ff[1] as Dictionary)["sleepT"] = 999.0
		if ff_kind == "astra_turret":
			(built_ff[0] as Dictionary)["turretAstra"] = "vajra"
		var b0_sz: float = float((built_ff[0] as Dictionary)["size"])
		b_ff.cast("pratibimba", 2.0 + b0_sz * 0.5 + 1.0, 8.0 + b0_sz * 0.5)
		b_ff.cast("pratibimba", 8.5, 9.5)
		(built_ff[0] as Dictionary)["destroyed"] = true
		var ally_ph: Dictionary = b_ff.allied_turrets[1]
		ally_ph["cd"] = 999.0
		var tgt_b: Dictionary = built_ff[1]
		var tx_ff: float = float(tgt_b["x"]) + float(tgt_b["size"]) * 0.5
		var ty_ff: float = float(tgt_b["y"]) + float(tgt_b["size"]) * 0.5
		ally_ph["x"] = tx_ff
		ally_ph["y"] = ty_ff
		b_ff.deploy("padati", 0.5, 0.5)
		b_ff.deploy_hero(0.5, 1.5)
		var pad_ff: Dictionary = b_ff.troops[0]
		var hero_ff: Dictionary = b_ff.hero
		for u_dict in [pad_ff, hero_ff]:
			var u: Dictionary = u_dict
			u["x"] = tx_ff
			u["y"] = ty_ff
			u["spawnT"] = 1.0
			u["cd"] = 999.0
			var udef: Dictionary = (u["def"] as Dictionary).duplicate()
			udef["speed"] = 0.0
			u["def"] = udef
		_pr_run(b_ff, 1.2)
		if (
			_pr_lost(tgt_b) <= 0.0
			or not is_equal_approx(float(pad_ff["hp"]), float(pad_ff["maxHp"]))
			or not is_equal_approx(float(hero_ff["hp"]), float(hero_ff["maxHp"]))
			or not is_equal_approx(float(ally_ph["hp"]), float(ally_ph["max_hp"]))
			or float(pad_ff.get("stunT", 0.0)) != 0.0
			or float(hero_ff.get("stunT", 0.0)) != 0.0
			or absf(float(pad_ff["x"]) - tx_ff) > 0.001
			or absf(float(hero_ff["x"]) - tx_ff) > 0.001
		):
			no_ff = false
	_check.call(no_ff, "allied splash, Vayu gust, and Astra strike never harm player troops, hero, or other allied turrets")

	# Hero passive traits (Karna Kavacha Aura & Indrajit Mayavi Veil) do not apply to allied turrets
	var f_karna: Dictionary = _pr_field([["dhanush_burj", 2, 8], ["dhanush_burj", 9, 8]])
	var b_karna: RaidBattle = f_karna["b"]
	var built_karna: Array = f_karna["built"]
	b_karna.hero_id = "karna"
	b_karna.hero_def = RaidModel.hero_for("karna")
	(built_karna[0] as Dictionary)["sleepT"] = 999.0
	b_karna.cast("pratibimba", 4.5, 9.5)
	var ph_k: Dictionary = b_karna.allied_turrets[0]
	ph_k["cd"] = 999.0
	b_karna.deploy_hero(0.5, 0.5)
	var hk: Dictionary = b_karna.hero
	hk["x"] = float(ph_k["x"]) - 1.0
	hk["y"] = float(ph_k["y"])
	hk["spawnT"] = 1.0
	hk["cd"] = 999.0
	hk["cloakedT"] = 99.0
	var hk_def: Dictionary = (hk["def"] as Dictionary).duplicate()
	hk_def["speed"] = 0.0
	hk["def"] = hk_def
	(built_karna[1] as Dictionary)["cd"] = 0.05
	_pr_run(b_karna, 0.7)
	var karna_no_aura: bool = absf((float(ph_k["max_hp"]) - float(ph_k["hp"])) - _pr_hit(b_karna, "dhanush_burj")) < 0.01

	var f_ind: Dictionary = _pr_field([["dhanush_burj", 2, 8], ["dhanush_burj", 9, 8]])
	var b_ind: RaidBattle = f_ind["b"]
	var built_ind: Array = f_ind["built"]
	b_ind.hero_id = "indrajit"
	b_ind.hero_def = RaidModel.hero_for("indrajit")
	(built_ind[0] as Dictionary)["sleepT"] = 999.0
	b_ind.cast("pratibimba", 4.5, 9.5)
	var ph_i: Dictionary = b_ind.allied_turrets[0]
	ph_i["cd"] = 999.0
	b_ind.deploy_hero(0.5, 0.5)
	var hi: Dictionary = b_ind.hero
	hi["x"] = float(ph_i["x"]) + 1.0
	hi["y"] = float(ph_i["y"])
	hi["spawnT"] = 1.0
	hi["cd"] = 999.0
	var hi_def: Dictionary = (hi["def"] as Dictionary).duplicate()
	hi_def["speed"] = 0.0
	hi["def"] = hi_def
	(built_ind[1] as Dictionary)["cd"] = 0.05
	_pr_run(b_ind, 0.7)
	var indrajit_no_veil: bool = is_equal_approx(float(hi["hp"]), float(hi["maxHp"])) and float(ph_i["hp"]) < float(ph_i["max_hp"])
	_check.call(karna_no_aura and indrajit_no_veil, "Karna Kavacha Aura and Indrajit Mayavi Veil do not shield or stealth allied turrets")

	# Victory when phantom destroys the last building / Rajmahal + no further damage once over
	var m_vic: Dictionary = _pr_mirrored([["astra_turret", 2, 8]])
	var b_vic: RaidBattle = m_vic["b"]
	(b_vic.buildings[0] as Dictionary)["destroyed"] = true
	var palace_v: Dictionary = b_vic.buildings[1]
	palace_v["hp"] = 10.0
	var ev_vic: Array = _pr_run(b_vic, 0.5)
	var vic_types: Array = _pr_types(ev_vic)
	var vic_ok: bool = (
		bool(palace_v["destroyed"]) and b_vic.core_down and b_vic.percent == 100
		and b_vic.stars == 3 and b_vic.stage == "over"
		and vic_types.has("destroy") and vic_types.has("star")
	)
	var m_frz: Dictionary = _pr_mirrored([["jwala_yantra", 2, 8]])
	var b_frz: RaidBattle = m_frz["b"]
	var src_frz: Dictionary = m_frz["source"]
	src_frz["burnT"] = 5.0
	var hp_frz: float = float(src_frz["hp"])
	b_frz.surrender()
	_pr_run(b_frz, 2.0)
	_check.call(
		vic_ok and is_equal_approx(float(src_frz["hp"]), hp_frz) and b_frz.shots.is_empty(),
		"phantom destroying last building/Rajmahal wins with 3 stars, and battle end freezes all damage",
	)

	# Defeat after last troop dies during battle and surviving phantom expires
	var f_def: Dictionary = _pr_field([["dhanush_burj", 2, 8], ["shataghni", 9, 8]])
	var b_def: RaidBattle = f_def["b"]
	((f_def["built"] as Array)[0] as Dictionary)["sleepT"] = 999.0
	for tid_d in RaidModel.TROOP_ORDER:
		b_def.army[tid_d] = 1 if tid_d == "padati" else 0
	for sid_d in RaidModel.SPELL_ORDER:
		b_def.spells[sid_d] = 1 if sid_d == "pratibimba" else 0
	b_def.hero_deployed = true
	b_def.deploy("padati", 0.5, 0.5)
	b_def.cast("pratibimba", 4.5, 9.5)
	(b_def.troops[0] as Dictionary)["hp"] = 0.0
	_pr_run(b_def, 0.2)
	var mid_alive: bool = b_def.troops.is_empty() and b_def.allied_turrets.size() == 1 and b_def.stage == "battle"
	_pr_run(b_def, 9.5)
	_check.call(mid_alive and b_def.allied_turrets.is_empty() and b_def.stage == "over", "battle ends cleanly in defeat when last troop dies and surviving phantom expires")
