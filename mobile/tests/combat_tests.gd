class_name CombatTests
extends RefCounted
## Ports of tests/clash.test.ts, physics.test.ts, intercept.test.ts and structures.test.ts.
## `check` is a Callable(cond: bool, label: String) supplied by run_tests.gd.

var check: Callable


func _init(check_fn: Callable) -> void:
	check = check_fn


func _flat(_x: float) -> float:
	return Ballistics.GROUND_Y


func _shaft(x: float, y: float, vx: float, vy: float, gs := 1.0, ws := 1.0) -> Dictionary:
	return {"x": x, "y": y, "vx": vx, "vy": vy, "gravityScale": gs, "windScale": ws, "radius": 7.0}


## Flies our shaft and the enemy's with the same update and returns their closest approach.
func _closest(angle: float, power: float, target: Dictionary, wind: float, lead := 0.0) -> float:
	var def: Dictionary = Ballistics.astra_def("basic")
	var dt := Ballistics.SIM_STEP
	var ex: float = target["x"]
	var ey: float = target["y"]
	var evx: float = target["vx"]
	var evy: float = target["vy"]
	var t := 0.0
	while t < lead:
		evx += wind * target["windScale"] * dt
		evy += Ballistics.GRAVITY * target["gravityScale"] * dt
		ex += evx * dt
		ey += evy * dt
		t += dt
	var speed := Ballistics.launch_speed(power, def["speedMul"])
	var x := 380.0 + cos(angle) * 24.0
	var y := 560.0 + sin(angle) * 24.0
	var vx := cos(angle) * speed
	var vy := sin(angle) * speed
	var best := INF
	for i in range(200):
		evx += wind * target["windScale"] * dt
		evy += Ballistics.GRAVITY * target["gravityScale"] * dt
		ex += evx * dt
		ey += evy * dt
		vx += wind * def["windScale"] * dt
		vy += Ballistics.GRAVITY * def["gravityScale"] * dt
		x += vx * dt
		y += vy * dt
		best = minf(best, Vector2(x - ex, y - ey).length())
	return best


## Plays the player's side with a simple bot so the whole loop can run headless.
func _bot(b: Battle, rng: RandomNumberGenerator) -> void:
	var a: Dictionary = b.left
	if not b.can_shoot(a):
		return
	for p in b.incoming_for(a):
		if not a.has("seen_%d" % p["id"]):
			a["seen_%d" % p["id"]] = true
			if rng.randf() < 0.5 and b.intercept(a, p):
				return
	if rng.randf() < 0.02:
		var aim := Ballistics.solve_aim({
			"origin": Structures.bow_pos(a, a["aim_angle"]), "facing": 1, "target": Vector2(b.right["x"], b.right["y"] - 62.0),
			"wind": b.wind, "astra": a["selected"], "skill": 0.7, "surface": Callable(b, "surface"),
		}, rng)
		a["aim_angle"] = aim["angle"]
		b.shoot(a, aim["angle"], aim["power"])


func _play(seed_value: int, seconds: float) -> Battle:
	var b := Battle.new()
	b.setup(seed_value)
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_value + 99
	var n := int(seconds * 120.0)
	for i in range(n):
		_bot(b, rng)
		b.step(1.0 / 120.0)
		if b.over:
			break
	return b


func run_battle() -> void:
	print("Battle loop")
	var b := _play(11, 90.0)
	check.call(b.stats["shots"] > 6, "both sides loose shots (%d)" % b.stats["shots"])
	check.call(b.stats["hits"] + b.stats["clashes"] + b.stats["horses_down"] + b.stats["wrecks"] > 0, "shafts land or meet (%s)" % str(b.stats))
	check.call(b.left["hp"] < 100.0 or b.right["hp"] < 100.0 or b.stats["clashes"] > 0, "the duel has consequences")
	var c := _play(11, 90.0)
	check.call(c.stats == b.stats and is_equal_approx(c.left["hp"], b.left["hp"]) and is_equal_approx(c.right["hp"], b.right["hp"]), "same seed gives the same match")
	var d := _play(12, 90.0)
	check.call(d.stats != b.stats or d.left["hp"] != b.left["hp"], "a different seed differs")

	var t := Battle.new()
	t.setup(5)
	# A horse takes enough hits to go down: stun and no more target.
	t.right["horse_hp"] = 1.0
	var h := Structures.horse_shape(t.right)
	t.left["reload"] = 0.0
	var shot := {"id": 900, "owner": "left", "astra": "basic", "x": h["x"], "y": h["y"], "vx": 0.0, "vy": 0.0, "radius": 7.0, "damage": 20.0, "gravityScale": 0.0, "windScale": 0.0, "alive": true, "age": 0.0, "assist": false}
	t.projectiles.append(shot)
	t.step(0.05)
	check.call(t.right["horses_down"] and t.right["stun"] > 1.0, "a shot horse goes down and stuns its driver")
	var w := Battle.new()
	w.setup(5)
	w.right["chariot_hp"] = 1.0
	var cc := Structures.chariot_centre(w.right)
	w.projectiles.append({"id": 901, "owner": "left", "astra": "basic", "x": cc.x, "y": cc.y, "vx": 0.0, "vy": 0.0, "radius": 7.0, "damage": 20.0, "gravityScale": 0.0, "windScale": 0.0, "alive": true, "age": 0.0, "assist": false})
	w.step(0.05)
	check.call(w.right["wrecked"] and w.right["hp"] < 100.0, "a wrecked chariot hurts and wobbles aim")
	var k := Battle.new()
	k.setup(5)
	k.right["dodge_cd"] = 99.0  # the AI would sidestep a shaft sitting on its head
	var hd: Dictionary = Structures.body_hits(k.right)[0]
	k.projectiles.append({"id": 902, "owner": "left", "astra": "basic", "x": hd["x"], "y": hd["y"], "vx": 0.0, "vy": 0.0, "radius": 7.0, "damage": 20.0, "gravityScale": 0.0, "windScale": 0.0, "alive": true, "age": 0.0, "assist": false})
	k.step(0.02)
	check.call(is_equal_approx(k.right["hp"], 60.0), "a headshot lands double damage")

	var f := Battle.new()
	f.setup(3)
	f.left["reload"] = 0.0
	f.right["reload"] = 0.0
	f.projectiles.append({"id": 903, "owner": "right", "astra": "basic", "x": 700.0, "y": 400.0, "vx": -900.0, "vy": -100.0, "radius": 7.0, "damage": 20.0, "gravityScale": 1.0, "windScale": 1.0, "alive": true, "age": 0.0, "assist": false})
	var ok := f.intercept(f.left, f.projectiles[0])
	check.call(ok and f.left.has("queued"), "intercept queues a quick-draw shot")
	for i in range(240):
		f.step(1.0 / 120.0)
	check.call(f.stats["intercepts"] >= 1, "the assisted shot meets the incoming shaft")


func run() -> void:
	var flat := Callable(self, "_flat")

	print("Clash resolver")
	for sup in ClashResolver.SUPREME:
		check.call(ClashResolver.counters_for(sup) == [sup], "%s has no external counters" % sup)
		check.call(not ClashResolver.is_hard_counter(sup, "varuna") and ClashResolver.is_hard_counter(sup, sup), "%s mirror-only" % sup)
		var r1 := ClashResolver.resolve(sup, "agni")
		check.call(not r1["killA"] and r1["killB"] and r1["keepA"] == 1.0, "%s vaporises agni" % sup)
		var r2 := ClashResolver.resolve("vayu", sup)
		check.call(r2["killA"] and not r2["killB"] and r2["keepB"] == 1.0, "vayu loses to %s" % sup)
	for same in ["brahma", "pashupata", "narayana", "vajra"]:
		var m := ClashResolver.resolve(same, same)
		check.call(m["killA"] and m["killB"], "mirror %s destroys both" % same)
	check.call(ClashResolver.resolve("brahma", "brahma")["purify"], "mirror brahma purifies")
	for water in ["varuna", "parjanya", "somastra"]:
		var w := ClashResolver.resolve("agni", water)
		check.call(w["killA"] and w["killB"] and w["kind"] == "steam", "agni vs %s steams" % water)
	var gv := ClashResolver.resolve("agni", "vayu")
	check.call(gv["killA"] and not gv["killB"] and gv["kind"] == "gust", "vayu gusts agni away")
	var gn := ClashResolver.resolve("garuda", "naga")
	check.call(not gn["killA"] and gn["killB"] and gn["kind"] == "feather" and gn["keepA"] > 0.35 and gn["keepA"] < 1.0, "garuda tears naga")
	var gp := ClashResolver.resolve("naga", "garuda")
	check.call(gp["killA"] and not gp["killB"], "naga vs garuda reversed")
	check.call(ClashResolver.resolve("vayu", "parvata")["killA"], "vayu cancels parvata")
	var vi := ClashResolver.resolve("indra", "vayu")
	check.call(vi["killA"] and not vi["killB"] and vi["kind"] == "gust", "vayu disperses indra")
	check.call(ClashResolver.resolve("basic", "basic")["kind"] == "sparks", "basic mirror sparks")
	var wk := ClashResolver.resolve("agni", "basic", 230.0, 140.0)
	check.call(not wk["killA"] and wk["killB"] and wk["text"] == "WEAKENED" and wk["keepA"] >= 0.35 and wk["keepA"] < 1.0, "agni weakened breakthrough")
	var wr := ClashResolver.resolve("basic", "parvata", 140.0, 544.0)
	check.call(wr["killA"] and not wr["killB"] and wr["keepB"] > 0.35 and wr["keepB"] < 1.0, "parvata outweighs basic")

	print("Ballistics")
	var base := {"origin": Vector2(300, 600), "angle": -0.7, "power": 0.8, "astra": "basic", "wind": 0.0, "surface": flat}
	var pts := Ballistics.predict(base)
	check.call(pts[pts.size() - 1].y >= Ballistics.GROUND_Y and pts[pts.size() - 1].x > 300.0, "predict ends at the ground, forward")
	check.call(Ballistics.predict(base) == pts, "predict is deterministic")
	var gusty := base.duplicate()
	gusty["wind"] = 80.0
	check.call(Ballistics.predict(gusty)[-1].x > pts[-1].x, "wind pushes the shaft")
	var v0 := base.duplicate()
	v0["astra"] = "vayu"
	var v1 := v0.duplicate()
	v1["wind"] = 80.0
	check.call(absf(Ballistics.predict(v0)[-1].x - Ballistics.predict(v1)[-1].x) < 2.0, "vayu ignores wind")
	var weak := base.duplicate()
	weak["power"] = 0.4
	var strong := base.duplicate()
	strong["power"] = 1.0
	check.call(Ballistics.predict(strong)[-1].x > Ballistics.predict(weak)[-1].x, "more power flies farther")
	var rng := RandomNumberGenerator.new()
	rng.seed = 7
	var aim := Ballistics.solve_aim({"origin": Vector2(400, 600), "facing": 1, "target": Vector2(1200, 600), "wind": 0.0, "astra": "basic", "skill": 1.0, "surface": flat}, rng)
	var miss := Ballistics.score_shot({"origin": Vector2(400, 600), "angle": aim["angle"], "power": aim["power"], "astra": "basic", "wind": 0.0, "surface": flat, "target": Vector2(1200, 600)})
	check.call(miss < 120.0, "AI aim lands near the target (miss %.0f)" % miss)
	var left := Ballistics.solve_aim({"origin": Vector2(1300, 600), "facing": -1, "target": Vector2(500, 600), "wind": 0.0, "astra": "basic", "skill": 1.0, "surface": flat}, rng)
	check.call(cos(left["angle"]) < 0.0, "left-facing aim points left")
	var mounds := [{"anchor": 380.0, "y": 600.0}, {"anchor": 1280.0, "y": 600.0}]
	check.call(Ballistics.surface_at(380.0, mounds) == 600.0 and Ballistics.surface_at(800.0, mounds) == 720.0, "mound surface")

	print("Intercept")
	var target := _shaft(1300, 560, -900, -260)
	var sol := Ballistics.solve_intercept({"origin": Vector2(380, 560), "facing": 1, "astra": "basic", "wind": 0.0, "surface": flat, "target": target})
	check.call(not sol.is_empty() and sol["miss"] < 20.0, "finds a shot that meets an incoming shaft")
	check.call(not sol.is_empty() and _closest(sol["angle"], sol["power"], target, 0.0) < 20.0, "the shot really meets it")
	var wsol := Ballistics.solve_intercept({"origin": Vector2(380, 560), "facing": 1, "astra": "basic", "wind": 90.0, "surface": flat, "target": target, "lead": 0.07})
	check.call(not wsol.is_empty() and _closest(wsol["angle"], wsol["power"], target, 90.0, 0.07) < 22.0, "accounts for wind and quick-draw delay")
	var back := _shaft(380, 560, 900, -260)
	var lsol := Ballistics.solve_intercept({"origin": Vector2(1300, 560), "facing": -1, "astra": "basic", "wind": 0.0, "surface": flat, "target": back})
	check.call(not lsol.is_empty() and cos(lsol["angle"]) < 0.0, "mirrors for a left-facing archer")
	var far := _shaft(1300, -2000, -900, -900, 0.0, 0.0)
	check.call(Ballistics.solve_intercept({"origin": Vector2(380, 560), "facing": 1, "astra": "basic", "wind": 0.0, "surface": flat, "target": far}).is_empty(), "gives up on an unreachable shaft")
	var path := Ballistics.project_path(target, 0.0, 1.6, flat)
	var near: Vector2 = path[int(path.size() * 0.7)]
	var nsol := Ballistics.solve_intercept({"origin": Vector2(380, 560), "facing": 1, "astra": "basic", "wind": 0.0, "surface": flat, "target": target, "near": near})
	check.call(not nsol.is_empty(), "solves near a tapped spot")
	if not nsol.is_empty():
		var hit: Vector2 = path[mini(path.size() - 1, roundi(nsol["time"] * 120.0))]
		check.call(hit.distance_to(near) < 140.0, "meeting point is near the tap")

	print("Structures")
	var arch := {"x": 1280.0, "y": 600.0, "facing": -1, "horses_down": false, "wrecked": false}
	var hs := Structures.horse_shape(arch)
	check.call(hs["x"] < arch["x"], "horses are ahead of the chariot")
	check.call(Structures.structure_at(arch, hs["x"], hs["y"], 7.0) == "horse", "finds the horse")
	var cb := Structures.chariot_box(arch)
	check.call(Structures.structure_at(arch, arch["x"] + 100.0, (cb["y0"] + cb["y1"]) / 2.0, 7.0) == "chariot", "finds the chariot")
	check.call(Structures.structure_at(arch, arch["x"], arch["y"] - 200.0, 7.0) == "", "open sky hits nothing")
	var down := {"x": 1280.0, "y": 600.0, "facing": 1, "horses_down": true, "wrecked": true}
	var dh := Structures.horse_shape(down)
	check.call(Structures.structure_at(down, dh["x"], dh["y"], 7.0) == "", "a downed team is not hit")
	check.call(Structures.structure_at(down, down["x"], down["y"] + 60.0, 7.0) == "", "a wrecked chariot is not hit")
