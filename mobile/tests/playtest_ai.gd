extends SceneTree
## Headless play-test: a scripted player bot (not part of the test suite) duels the opponent AI, run
## once with the classic AiBrain and once with the learned policy, so the two can be compared.
##
##   godot --headless --path mobile --script res://tests/playtest_ai.gd -- chapter=6 policy=1 n=12 seed=100
##
## Prints one JSON line per duel and a summary line.

var MAX_SECONDS := 150.0
const BOT_HOTBAR := ["basic", "agni", "varuna", "vayu", "parjanya", "naga", "indra"]


func _arg(key: String, fallback: String) -> String:
	for a in OS.get_cmdline_user_args():
		if a.begins_with(key + "="):
			return a.substr(key.length() + 1)
	return fallback


func _initialize() -> void:
	await process_frame
	var gd := root.get_node("GameData")
	root.get_node("ProfileStore").save_enabled = false
	MAX_SECONDS = float(_arg("max", "150"))
	var chapter := int(_arg("chapter", "3"))
	var policy := _arg("policy", "0") == "1"
	var n := int(_arg("n", "10"))
	var seed0 := int(_arg("seed", "100"))
	var diff := _arg("difficulty", "normal")
	var rows: Array = []
	for i in range(n):
		rows.append(_duel(gd, chapter, policy, seed0 + i, diff))
	var wins := 0
	var secs := 0.0
	var hp_left := 0.0
	var shots := 0
	var astra_shots := 0
	var counters := 0
	var supremes := 0
	var timeouts := 0
	for r in rows:
		print(JSON.stringify(r))
		wins += 1 if r["winner"] == "right" else 0
		timeouts += 1 if r["winner"] == "" else 0
		secs += r["seconds"]
		hp_left += r["foe_hp"]
		shots += r["foe_shots"]
		astra_shots += r["foe_astras"]
		counters += r["foe_counters"]
		supremes += r["foe_supremes"]
	print("SUMMARY ", JSON.stringify({
		"chapter": chapter, "policy": policy, "duels": n, "foe_wins": wins, "timeouts": timeouts,
		"avg_seconds": snappedf(secs / n, 0.1), "avg_foe_hp_left": snappedf(hp_left / n, 0.1),
		"foe_shots": shots, "foe_astra_share": snappedf(float(astra_shots) / maxf(1.0, float(shots)), 0.01),
		"foe_counters_per_duel": snappedf(float(counters) / n, 0.1), "foe_supremes": supremes,
	}))
	quit()


func _duel(gd: Node, chapter: int, policy: bool, seed_value: int, diff: String) -> Dictionary:
	var b := Battle.new()
	b.setup(seed_value, {"mode": "duel", "warrior": "arjuna", "foe": gd.ladder[chapter], "difficulty": diff,
		"tapas": 100.0, "hotbar": BOT_HOTBAR, "blessed": BOT_HOTBAR, "policy": policy, "used": {}})
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_value * 7 + 1
	var seen := {}
	var foe_shots := 0
	var foe_astras := 0
	var foe_counters := 0
	var foe_supremes := 0
	var bot_t := 0.6
	var dt := 1.0 / 120.0
	var steps := int(MAX_SECONDS / dt)
	for i in range(steps):
		if b.over:
			break
		if not b.choice.is_empty():
			b.resolve_choice(str(b.choice["options"][0]["id"]))
		bot_t -= dt
		if bot_t <= 0.0 and b.can_shoot(b.left):
			bot_t = rng.randf_range(0.7, 1.3)
			_bot_shoot(b, gd, rng)
		b._update(dt)
		for p in b.projectiles:
			if p["owner"] == "right" and not seen.has(p["id"]) and not p.get("child", false) and not p.get("phantom", false):
				seen[p["id"]] = true
				foe_shots += 1
				if p["astra"] != "basic":
					foe_astras += 1
				if gd.is_supreme(p["astra"]):
					foe_supremes += 1
				if p.get("assist", false) or _answers_left(b, gd, p):
					foe_counters += 1
	return {"seed": seed_value, "winner": b.winner, "seconds": snappedf(b.time, 0.1), "foe_hp": snappedf(float(b.right["hp"]), 0.1),
		"player_hp": snappedf(float(b.left["hp"]), 0.1), "foe_shots": foe_shots, "foe_astras": foe_astras,
		"foe_counters": foe_counters, "foe_supremes": foe_supremes}


## True when the AI shaft that just appeared answers one of the player's shafts in flight.
func _answers_left(b: Battle, gd: Node, p: Dictionary) -> bool:
	for q in b.projectiles:
		if q["owner"] == "left" and q["alive"] and q["astra"] != "basic" and ClashResolver.counters_for(q["astra"]).has(p["astra"]):
			return true
	return false


func _bot_shoot(b: Battle, gd: Node, rng: RandomNumberGenerator) -> void:
	var left := b.left
	var id := "basic"
	if rng.randf() < 0.45:
		var pool: Array = BOT_HOTBAR.filter(func(a: String) -> bool: return a != "basic" and float(left["tapas"]) >= float(Progression.tapas_cost("arjuna", a)))
		if not pool.is_empty():
			id = pool[rng.randi() % pool.size()]
	var sol := Ballistics.solve_aim({
		"origin": Structures.bow_pos(left, Ballistics.rest_angle(1)), "facing": 1,
		"target": Vector2(b.right["x"], b.right["y"] - 62.0), "wind": b.wind, "astra": id,
		"skill": 0.7, "surface": b._surface_callable()}, rng)
	b.shoot(left, sol["angle"], sol["power"], id)
