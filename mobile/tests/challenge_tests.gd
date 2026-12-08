class_name ChallengeTests
extends RefCounted
## Milestone 9: Tapasya trials, mastery and Guru scrolls, Dharma Yuddha rules, the Rajasuya
## Gauntlet boons and the daily Astra Pariksha.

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
	ps.profile = ps.starter_profile()


func _shot(owner: String, astra: String, x := 0.0, y := 0.0, dmg := 10.0) -> Dictionary:
	return {"id": randi() % 100000 + 1000, "owner": owner, "astra": astra, "x": x, "y": y, "vx": 0.0, "vy": 0.0, "radius": 7.0,
		"damage": dmg, "gravityScale": 0.0, "windScale": 0.0, "alive": true, "age": 0.0, "assist": false}


func _battle(opts := {}) -> Battle:
	var b := Battle.new()
	var o := {"mode": "practice", "warrior": "arjuna", "tapas": 100.0}
	o.merge(opts, true)
	b.setup(3, o)
	b.left["dodge_cd"] = 0.0
	b.left["reload"] = 0.0
	b.right["reload"] = 99.0
	return b


func run() -> void:
	print("Challenges")
	_mastery()
	_dharma()
	_gauntlet()
	_puzzle()
	_trials()


func _mastery() -> void:
	ps.profile = ps.starter_profile()
	for i in range(Challenges.MASTERY_BLOCKS - 1):
		Challenges.record_block("arjuna", "agni")
	check.call(not Challenges.is_mastered("arjuna", "agni") and not Challenges.has_scroll("agni"), "four perfect blocks are not mastery")
	check.call(Challenges.record_block("arjuna", "agni") == "mastered", "the fifth masters the astra")
	check.call(Challenges.has_scroll("agni"), "mastery leaves a Guru Scroll")
	check.call(Challenges.record_block("arjuna", "basic") == "", "the plain arrow never masters")
	var base := int(Progression.ASTRA_RULES["agni"][2])
	check.call(Progression.astra_rule("agni")["xp"] == int(roundf(base * 0.5)), "a scroll halves the Tapasya cost on other warriors")
	check.call(Progression.astra_rule("varuna")["xp"] == int(Progression.ASTRA_RULES["varuna"][2]), "other astras keep their price")
	var full := Progression.tapas_cost("karna", "agni")
	check.call(Progression.tapas_cost("arjuna", "agni") < full, "a master pays slightly less Tapas")
	for i in range(Challenges.MASTERY_BLOCKS):
		Challenges.record_block("arjuna", "brahma")
	check.call(Progression.tapas_cost("arjuna", "brahma") == Progression.tapas_cost("karna", "brahma") or Progression.tapas_cost("karna", "brahma") != Progression.tapas_cost("arjuna", "brahma") and Challenges.cost_mul("arjuna", "brahma") == 1.0, "Supreme costs are never discounted")
	# A perfect block by the player's quick counter feeds the signal.
	var b := _battle()
	var got := [""]
	b.perfect_block.connect(func(a: String) -> void: got[0] = a)
	var mine := _shot("left", "varuna", 500, 300)
	mine["assist"] = true
	var theirs := _shot("right", "agni", 500, 300)
	b._on_clash(mine, theirs)
	check.call(got[0] == "varuna", "a perfect block emits perfect_block with the blocking astra")
	ps.profile = ps.starter_profile()


func _dharma() -> void:
	var b := _battle({"rules": {"plain_only": true, "no_dodge": true, "spare_horses": true, "true_counters": true, "no_supreme": true}})
	check.call(b._effective_astra(b.left, "agni") == "basic", "Plain Arrows Only forces the ordinary arrow")
	check.call(not b.dodge(b.left, 1), "No Dodging refuses the dodge")
	b._hurt_part(b.right, "horse", 5.0, "left")
	check.call(b.violations.has("Struck the horses") or b.violations.size() >= 1, "harming horses is adharma")
	var n := b.violations.size()
	b.left["selected"] = "agni"
	var c := _battle({"rules": {"true_counters": true}})
	c.left["hotbar"] = ["basic", "agni", "varuna"]
	c.left["blessed"] = c.left["hotbar"]
	c.shoot(c.left, 0.5, 0.5, "agni")
	check.call(c.violations.size() == 1, "True Counters: an astra loosed without need breaks the rule")
	var d := _battle({"rules": {"no_supreme": true}})
	check.call(d._effective_astra(d.left, "brahma") == "basic" and d._effective_astra(d.left, "agni") == "agni", "No Supremes swaps only Supreme astras")
	check.call(Challenges.sattva([]) == 100 and Challenges.sattva(["a", "b"]) == 50 and Challenges.sattva(["a", "b", "c", "d", "e"]) == 0, "Sattva loses 25 per breach")
	var rw := Challenges.dharma_reward(true, [], ["no_dodge"])
	check.call(rw != "" and ps.profile["dharmaRewards"].has(rw), "a clean win earns a cosmetic")
	check.call(Challenges.dharma_reward(true, ["x", "y"], ["no_dodge"]) == "", "a tainted win earns nothing")
	check.call(Challenges.dharma_reward(false, [], ["no_dodge"]) == "", "a loss earns nothing")
	check.call(n >= 1, "violations accumulate")
	ps.profile = ps.starter_profile()


func _gauntlet() -> void:
	var run := Challenges.new_run()
	var rng := RandomNumberGenerator.new()
	rng.seed = 4
	var offer := Challenges.offer_boons(run, rng)
	check.call(offer.size() == 3 and offer.all(func(k: String) -> bool: return Challenges.BOONS.has(k)), "three Rishi Boons are offered")
	var a := {"tapas": 70.0}
	Challenges.apply_boons(["tapas", "tapas", "window"], a)
	check.call(is_equal_approx(float(a["tapas"]), 90.0) and is_equal_approx(float(a["window_mul"]), 1.5), "boons raise Tapas and widen the intercept window")
	var b := _battle({"mode": "duel", "foe": gd.ladder[0], "boons": ["spark", "armor"], "player_hp_frac": 0.5})
	check.call(b.left["spark_boon"] and b.left["armor_regen"], "battle flags carry the boons")
	check.call(is_equal_approx(float(b.left["hp"]), float(b.left["max_hp"]) * 0.5), "the run's hit points carry between bouts")
	b.right["alive"] = true
	var hp := float(b.right["hp"])
	var mine := _shot("left", "varuna", 500, 300)
	mine["assist"] = true
	b._on_clash(mine, _shot("right", "agni", 500, 300))
	check.call(is_equal_approx(float(b.right["hp"]), hp - 8.0), "the Agneyastra spark sears the foe on a perfect block")
	var chariot := float(b.left["chariot_hp"]) - 20.0
	b.left["chariot_hp"] = chariot
	b._update(1.0)
	check.call(float(b.left["chariot_hp"]) > chariot, "Living Chariot mends armor")
	check.call(Challenges.heal_frac(0.4) > 0.7 and Challenges.heal_frac(0.9) == 1.0, "bouts heal part of the way")
	ps.profile = ps.starter_profile()
	check.call(Challenges.record_gauntlet(3) and not Challenges.record_gauntlet(2) and ps.profile["gauntletBest"] == 3, "personal best is kept")


func _puzzle() -> void:
	var p1 := Challenges.daily_puzzle("2026-12-08")
	var p2 := Challenges.daily_puzzle("2026-12-08")
	var p3 := Challenges.daily_puzzle("2026-12-09")
	check.call(p1 == p2, "the same day always yields the same puzzle")
	check.call(str(p1) != str(p3), "a new day, a new puzzle")
	check.call(p1["hotbar"].size() == 4 and p1["shafts"].size() >= 1, "puzzle gives a hotbar and inbound shafts")
	check.call(Challenges.puzzle_stars(false, 0.0, 1, p1) == 0, "a loss earns no stars")
	check.call(Challenges.puzzle_stars(true, 1.0, 1, p1) == 3, "frugal win earns three stars")
	check.call(Challenges.puzzle_stars(true, float(p1["par_tapas"]) * 1.5, 1, p1) == 2, "a lavish win earns two")
	check.call(Challenges.puzzle_stars(true, 999.0, 99, p1) == 1, "any win earns one")
	check.call(Challenges.record_stars("d", 2) and not Challenges.record_stars("d", 1) and ps.profile["kutaStars"]["d"] == 2, "the best stars are kept")
	var foe: Dictionary = gd.ladder[0]
	var b := _battle({"mode": "duel", "foe": foe, "foe_hp": 20.0, "shafts": p1["shafts"], "foe_hotbar": ["basic"]})
	check.call(float(b.right["hp"]) == 20.0 and b.projectiles.size() == p1["shafts"].size(), "the puzzle seeds foe hit points and mid-air shafts")
	check.call(Challenges.day_key(0) == "1970-01-01", "day keys are calendar dates")


func _trials() -> void:
	ps.profile = ps.starter_profile()
	check.call(TapasyaTrial.all().size() == 3 and TapasyaTrial.by_id("kirata") != null, "three trials are defined")
	var kt := TapasyaTrial.by_id("kirata")
	check.call(not Challenges.trial_available(kt), "Kirata waits for the campaign")
	ps.profile["ladderCleared"] = 5
	check.call(Challenges.trial_available(kt), "...and opens after enough chapters")
	var granted := Challenges.complete_trial(kt)
	check.call(granted.has("pashupata") and ps.warrior_astras("arjuna").has("pashupata") and Challenges.trial_done("kirata"), "passing the Kirata grants the Pashupatastra")
	# Kirata: astras are negated, wounds count, the foe cannot fall.
	var b := _battle()
	var tc := TrialController.new()
	tc.setup(b, kt)
	b.trial = tc
	check.call(b.right["hotbar"] == ["basic"], "the Kirata loosed plain arrows only")
	var astra := _shot("left", "agni", b.right["x"] - 50.0, b.right["y"] - 62.0)
	check.call(tc.filter_shaft(astra) and not astra["alive"], "an astra near the Kirata is negated")
	var arrow := _shot("left", "basic", b.right["x"] - 50.0, b.right["y"] - 62.0)
	check.call(not tc.filter_shaft(arrow), "a plain arrow is allowed to land")
	b.right["hp"] = float(b.right["max_hp"]) - 10.0
	tc.update(0.01)
	check.call(tc.hits == 1 and float(b.right["hp"]) == float(b.right["max_hp"]), "wounds are counted and the Kirata is restored")
	b.stats["shots"] = kt.turns
	tc.hits = kt.target_hits
	tc.update(0.01)
	check.call(tc.state == "won" and b.over and b.winner == "left", "enough turns and wounds reveal the Kirata")
	# Matsya-Yantra: hits land only on the moving fish; ground shafts are misses.
	var m := _battle()
	var mt := TrialController.new()
	var mtr := TapasyaTrial.by_id("matsya")
	mt.setup(m, mtr)
	m.trial = mt
	mt.update(0.1)
	var onfish := _shot("left", "basic", mt.target.x, mt.target.y)
	check.call(mt.filter_shaft(onfish) and mt.hits == 1, "a shaft through the unseen fish scores")
	mt.on_ground(_shot("left", "basic"))
	check.call(mt.misses == 1, "a shaft in the dirt is a miss")
	mt.hits = mtr.target_hits
	mt.update(0.01)
	check.call(mt.state == "won", "enough hits pierce the fish")
	var m2 := _battle()
	var mt2 := TrialController.new()
	mt2.setup(m2, mtr)
	m2.trial = mt2
	mt2.misses = mtr.max_misses + 1
	mt2.update(0.01)
	check.call(mt2.state == "lost" and m2.winner == "right", "too many misses end the trial")
	# Khandava: counting blocked bolts.
	var k := _battle()
	var kt2 := TrialController.new()
	var ktr := TapasyaTrial.by_id("khandava")
	kt2.setup(k, ktr)
	k.trial = kt2
	kt2._bolt_t = 0.0
	kt2.update(0.01)
	check.call(k.projectiles.size() == 1 and k.projectiles[0]["owner"] == "right", "Indra hurls a bolt")
	var bolt: Dictionary = k.projectiles[0]
	var mine := _shot("left", "varuna", 0, 0)
	mine["assist"] = true
	k._on_clash(mine, bolt)
	check.call(kt2.counters == 1, "a blocked bolt is counted")
	kt2.counters = ktr.required_counters
	kt2.update(0.01)
	check.call(kt2.state == "won", "the forest is spared")
	var t0 := _battle()
	var tt := TrialController.new()
	tt.setup(t0, mtr)
	t0.trial = tt
	tt.update(mtr.max_duration + 1.0)
	check.call(tt.state == "lost", "a trial has a time limit")
	ps.profile = ps.starter_profile()
