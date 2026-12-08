class_name AiPolicyTests
extends RefCounted
## Milestone 11: the learned opponent. Forward pass vs the Python reference, action masking,
## deterministic sampling, battle integration with fallback to the rule-based AiBrain.

var check: Callable
var tree: SceneTree
var gd: Node
var ps: Node


func _init(check_fn: Callable, scene_tree: SceneTree) -> void:
	check = check_fn
	tree = scene_tree
	gd = tree.root.get_node("GameData")
	ps = tree.root.get_node("ProfileStore")
	ps.save_enabled = false


func run() -> void:
	print("Learned AI")
	var pol := AiPolicy.default()
	check.call(pol != null and pol.params > 50000 and pol.params < 500000, "the policy loads (%d parameters)" % (pol.params if pol else 0))
	if pol == null:
		return
	_golden(pol)
	_masks(pol)
	_encoding()
	_battle(pol)
	_fallback()


func _golden(pol: AiPolicy) -> void:
	var cases: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://data/ai_policy_golden.json"))
	check.call(typeof(cases) == TYPE_ARRAY and cases.size() >= 3, "golden vectors are bundled")
	var worst := 0.0
	var agree := true
	for c in cases:
		var x := PackedFloat32Array()
		for v in c["x"]:
			x.append(float(v))
		var hist: Array = []
		for row in c["hist"]:
			var idx := -1
			for i in range(23):
				if float(row[i]) > 0.5:
					idx = i
			hist.append([idx, 1 if float(row[23]) > 0.5 else 0])
		var out := pol.forward(x, hist)
		for i in range(23):
			worst = maxf(worst, absf(out["astra"][i] - float(c["astra"][i])))
		for i in range(6):
			worst = maxf(worst, absf(out["intent"][i] - float(c["intent"][i])))
		agree = agree and _argmax(out["astra"]) == _argmax(PackedFloat32Array(c["astra"]))
	check.call(worst < 0.02, "GDScript forward pass matches the Python reference (max diff %.5f)" % worst)
	check.call(agree, "...and picks the same astra")
	var x0 := PackedFloat32Array()
	x0.resize(AiPolicy.N_IN)
	var a := pol.forward(x0, [])
	var b := pol.forward(x0, [[3, 1], [3, 1], [5, 0]])
	var moved := 0.0
	for i in range(23):
		moved += absf(a["astra"][i] - b["astra"][i])
	check.call(moved > 0.01, "the GRU reads the player's recent astra sequence")
	var t0 := Time.get_ticks_usec()
	for i in range(20):
		pol.forward(x0, [[1, 0], [2, 1], [3, 0], [4, 1], [5, 0], [6, 1]])
	var ms := float(Time.get_ticks_usec() - t0) / 20000.0
	print("       forward pass: %.2f ms per decision" % ms)
	check.call(ms < 60.0, "a decision is fast enough for per-shot use (%.1f ms)" % ms)


func _argmax(v: PackedFloat32Array) -> int:
	var best := 0
	for i in range(v.size()):
		if v[i] > v[best]:
			best = i
	return best


func _masks(pol: AiPolicy) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 11
	var x := PackedFloat32Array()
	x.resize(AiPolicy.N_IN)
	var legal: Array = []
	var counters: Array = []
	for i in range(23):
		legal.append(i == 0 or i == 3 or i == 9)
		counters.append(i == 2 or i == 5)
	var intents := [true, true, false, false, false, true]
	var ok := true
	var seen_wait := false
	for k in range(60):
		for i in range(PackedFloat32Array(x).size()):
			x[i] = rng.randf()
		var pick := pol.decide(x, [], legal, counters, intents, "normal", rng)
		var idx: int = gd.astra_order.find(pick["astra"])
		if pick["astra"] != "" and not legal[idx]:
			ok = false
		if pick["intent"] == AiPolicy.I_INTERCEPT or pick["intent"] == 2 or pick["intent"] == 3:
			ok = false
		seen_wait = seen_wait or pick["intent"] == AiPolicy.I_WAIT
	check.call(ok, "a masked-out astra or intent is never chosen")
	var cm_ok := true
	for k in range(60):
		var pick := pol.decide(x, [], legal, counters, [false, false, false, false, true, true], "normal", rng)
		if pick["intent"] == AiPolicy.I_INTERCEPT and not counters[gd.astra_order.find(pick["astra"])]:
			cm_ok = false
	check.call(cm_ok, "an intercept uses only a legal counter")
	var none := pol.decide(x, [], [false, false, false], [], [false, false, false, false, false, false], "normal", rng)
	check.call(none["intent"] == AiPolicy.I_WAIT, "with nothing legal it holds")
	var r1 := RandomNumberGenerator.new()
	r1.seed = 99
	var r2 := RandomNumberGenerator.new()
	r2.seed = 99
	var p1 := pol.decide(x, [[1, 0]], legal, counters, intents, "normal", r1)
	var p2 := pol.decide(x, [[1, 0]], legal, counters, intents, "normal", r2)
	check.call(p1 == p2, "decisions are deterministic under a seeded RNG")
	var hard := {}
	var easy := {}
	for k in range(80):
		hard[pol.decide(x, [], legal, counters, intents, "hard", rng)["astra"]] = true
		easy[pol.decide(x, [], legal, counters, intents, "easy", rng)["astra"]] = true
	check.call(hard.size() <= easy.size(), "Easy plays more loosely than Hard")


func _encoding() -> void:
	var b := Battle.new()
	b.setup(4, {"mode": "duel", "warrior": "arjuna", "foe": gd.ladder[6], "tapas": 100.0, "policy": true})
	var me: Dictionary = b.right
	me["tapas"] = 50.0
	var x := AiPolicy.encode(b, me, b.left, {}, 4, "hard", gd.warrior_order, gd.astra_order)
	check.call(x.size() == AiPolicy.N_IN, "the input is 59 floats")
	check.call(is_equal_approx(x[6], 0.5) and x[9] == 0.0 and x[0] == 1.0, "own Tapas and the attacking phase are encoded")
	check.call(x[AiPolicy.N_OBS + gd.warrior_order.find("karna")] == 1.0 and x[AiPolicy.N_OBS + 10 + 2] == 1.0, "warrior and difficulty are one-hot")
	var inc := {"astra": "agni", "x": 900.0, "y": 500.0, "vx": -400.0, "vy": 0.0}
	var d := AiPolicy.encode(b, me, b.left, inc, 4, "normal", gd.warrior_order, gd.astra_order)
	check.call(d[9] == 1.0 and d[21 + gd.astra_order.find("agni")] == 1.0 and d[10] > 0.0, "an incoming astra is encoded with its ETA")
	var s := AiPolicy.encode(b, me, b.left, {"astra": "brahma", "x": 900.0, "y": 500.0, "vx": -400.0, "vy": 0.0}, 4, "normal", gd.warrior_order, gd.astra_order)
	check.call(s[11] == 1.0, "a Supreme threat is flagged")


func _battle(pol: AiPolicy) -> void:
	var a := _run_duel(true, 21)
	var b := _run_duel(true, 21)
	check.call(a["trace"].size() > 0, "the policy plays the opponent")
	check.call(str(a["trace"]) == str(b["trace"]) and a["shots"] == b["shots"], "a policy duel replays identically under a seed")
	check.call(a["illegal"] == 0, "the learned opponent never loosed an unaffordable astra")
	var classic := _run_duel(false, 21)
	check.call(classic["trace"].is_empty() and classic["shots"] > 0, "with the policy off the classic AiBrain still plays")
	var bt := Battle.new()
	bt.setup(2, {"mode": "duel", "warrior": "arjuna", "foe": gd.ladder[3], "policy": true})
	var legal := bt._ai_legal(bt.right)
	check.call(legal[0] == true and legal.size() == 23, "legal mask always allows the plain arrow")
	bt.right["tapas"] = 0.0
	check.call(bt._ai_legal(bt.right).count(true) == 1, "with no Tapas only the plain arrow is legal")
	bt.right["tapas"] = 100.0
	bt.campaign_used = {"%s" % bt.right["warrior"]: ["brahma"]}
	var aim_head := bt._ai_aim_point(0)
	var aim_body := bt._ai_aim_point(1)
	check.call(aim_head.y < aim_body.y, "head intent aims above the body")
	var aim_ch := bt._ai_aim_point(2)
	check.call(aim_ch.y > aim_body.y, "chariot intent aims below the body")
	bt.left["wrecked"] = true
	check.call(bt._ai_aim_point(2) == aim_body, "a wrecked chariot falls back to the body")
	# the player's habits are remembered
	var p := Battle.new()
	p.setup(5, {"mode": "duel", "warrior": "arjuna", "foe": gd.ladder[1], "tapas": 100.0})
	p.left["reload"] = 0.0
	for i in range(9):
		p.left["reload"] = 0.0
		p.shoot(p.left, 0.5, 0.5, "basic")
	check.call(p.player_hist.size() == AiPolicy.HIST_LEN, "the player's last six shots are the policy's history")


func _run_duel(policy: bool, seed_value: int) -> Dictionary:
	var b := Battle.new()
	b.setup(seed_value, {"mode": "duel", "warrior": "arjuna", "foe": gd.ladder[5], "tapas": 100.0, "policy": policy, "used": {}})
	b.left["reload"] = 99.0
	b.left["dodge_cd"] = 99.0
	var illegal := 0
	var shots := 0
	var seen := {}
	for i in range(1500):
		b._update(1.0 / 120.0)
		for p in b.projectiles:
			if p["owner"] == "right" and not seen.has(p["id"]):
				seen[p["id"]] = true
				shots += 1
				if gd.astras[p["astra"]]["cost"] > 100.0:
					illegal += 1
	return {"trace": b.ai_trace.map(func(d: Dictionary) -> String: return "%d%s" % [d["intent"], d["astra"]]), "shots": shots, "illegal": illegal}


func _fallback() -> void:
	var p := AiPolicy.new()
	check.call(not p.load_files("res://data/none.bin", "res://data/none.json"), "missing weights fail cleanly")
	var half := AiPolicy.new()
	check.call(half.w.is_empty() and half.params == 0, "an unloaded policy is empty")
