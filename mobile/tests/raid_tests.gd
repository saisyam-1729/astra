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
	_check.call(absf(bl.gold - float(RaidModel.BUILDINGS["kosha"]["gold"])) < 1.0, "destroying Kosha releases full gold")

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

	# 11. Procedural RaidSfx: all 9 sounds build, are non-empty, and under 1.5 s
	var sfx_map := RaidSfx.build_all()
	_check.call(sfx_map.size() == 9, "RaidSfx builds all 9 sounds")
	for sfx_name in RaidSfx.NAMES:
		var wav: AudioStreamWAV = sfx_map.get(sfx_name)
		var ok := wav != null and wav.data.size() > 0 and wav.get_length() > 0.0 and wav.get_length() < 1.5
		_check.call(ok, "RaidSfx '%s' is non-empty and under 1.5 s (%.2fs)" % [sfx_name, wav.get_length() if wav != null else 0.0])
