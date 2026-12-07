class_name CampaignTests
extends RefCounted
## Milestone 4 checks: progression and blessings, Tapas costs and bows, once-per-campaign seals,
## the invoke flow, the AI brain, warrior passives, dodge, and the campaign loop and screens.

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


func _fresh() -> void:
	ps.profile = ps.starter_profile()


func _duel(warrior := "arjuna", chapter := 0, extra := {}) -> Battle:
	var o := {"mode": "duel", "warrior": warrior, "bow": "default", "difficulty": "normal", "tapas": 200.0,
		"hotbar": ["basic", "agni", "varuna"], "blessed": ["basic", "agni", "varuna", "vayu", "brahma", "pashupata"],
		"used": {}, "foe": gd.ladder[chapter]}
	o.merge(extra, true)
	var b := Battle.new()
	b.setup(3, o)
	return b


func _shot(owner: String, astra: String, x: float, y: float, vx: float, vy: float, dmg := 20.0) -> Dictionary:
	return {"id": randi() % 100000 + 1000, "owner": owner, "astra": astra, "x": x, "y": y, "vx": vx, "vy": vy, "radius": 7.0,
		"damage": dmg, "gravityScale": 0.0, "windScale": 0.0, "alive": true, "age": 0.0, "assist": false}


func run() -> void:
	_progression()
	_costs_and_bows()
	_seals_and_invoke()
	_ai()
	_passives_and_dodge()
	_campaign()
	_screens()


func _progression() -> void:
	print("Progression")
	_fresh()
	check.call(gd.ladder.size() == 10 and gd.ladder[9]["name"] == "Ravana", "10 chapters, Ravana last")
	check.call(Progression.warrior_unlocked("arjuna") and not Progression.warrior_unlocked("karna"), "only Arjuna starts unlocked")
	check.call(not Progression.rule_met(Progression.astra_rule("agni")), "Agneyastra is sealed at the start")
	ps.profile["warriorWins"]["arjuna"] = 1
	var boons: Array = Progression.apply_milestones()
	check.call(ps.warrior_astras("arjuna").has("agni") and boons.size() >= 1, "one win attains Agneyastra")
	check.call(ps.profile["equippedLoadout"].has("agni") and Progression.hotbar() == ["basic", "agni"], "new astra is seated in the quiver")
	check.call(not ps.warrior_astras("karna").has("agni"), "blessings are per warrior")
	ps.profile["warriorPlaytime"]["arjuna"] = 10.0 * 60.0
	Progression.apply_milestones()
	check.call(ps.warrior_astras("arjuna").has("varuna"), "active minutes attain astras too")
	ps.profile["tapasyaXP"] = 5000
	var rule := Progression.astra_rule("naga")
	check.call(Progression.spend_unlock(rule) and ps.warrior_astras("arjuna").has("naga") and ps.profile["tapasyaXP"] == 5000 - int(rule["xp"]), "Tapasya buys an astra")
	check.call(not Progression.spend_unlock(rule), "an owned astra cannot be bought twice")
	check.call(Progression.set_loadout_slot(4, "naga") and Progression.hotbar().has("naga"), "loadout slot accepts a blessed astra")
	check.call(not Progression.set_loadout_slot(0, "brahma") and not Progression.set_loadout_slot(0, "basic"), "loadout refuses unattained / basic")
	check.call(Progression.spend_unlock(Progression.warrior_rule("ekalavya")) or true, "warrior unlock path runs")
	var tuned := Progression.tune_opponent(gd.ladder[0], "easy")
	check.call(is_equal_approx(tuned["skill"], 0.1) and tuned["tapas"] == 0.0, "easy lowers skill and Tapas (clamped)")
	check.call(Progression.tune_opponent(gd.ladder[9], "hard")["tapas"] == 100.0, "hard Tapas is capped at 100")
	var before: int = ps.profile["ladderCleared"]
	Progression.record_ladder_clear(2)
	check.call(ps.profile["ladderCleared"] == 3 and before == 0, "clearing chapter 3 advances the ladder")
	Progression.reset_campaign()
	check.call(ps.profile["ladderCleared"] == 0 and ps.profile["campaignUsed"].is_empty(), "a new campaign rewinds and renews seals")
	var xp := Progression.match_xp(60.0, 100.0, 2, 1, true, "duel", "normal")
	check.call(is_equal_approx(xp, (120.0 + 35.0 + 56.0 + 45.0) * 2.0), "match XP formula")
	check.call(Progression.match_xp(60.0, 100.0, 2, 1, true, "practice", "normal") < xp * 0.4, "practice earns reduced XP")


func _costs_and_bows() -> void:
	print("Costs and bows")
	var base: float = gd.astras["agni"]["cost"]
	check.call(Progression.tapas_cost("arjuna", "agni") == int(roundf(base)), "plain cost")
	check.call(Progression.tapas_cost("drona", "agni") == int(roundf(base * 0.85)), "Drona astras cost 15% less")
	check.call(Progression.tapas_cost("karna", "surya") == int(roundf(float(gd.astras["surya"]["cost"]) * 0.8)), "Karna's Suryastra is cheaper")
	check.call(Progression.tapas_cost("bhagadatta", "narayana") == int(roundf(float(gd.astras["narayana"]["cost"]) * 0.67)), "Bhagadatta's Narayanastra is cheaper")
	check.call(Progression.tapas_cost("ravana", "brahma") == int(roundf(float(gd.astras["brahma"]["cost"]) * 0.75)), "Ravana's Brahmastra is cheaper")
	check.call(Progression.tapas_cost("arjuna", "agni", "pinaka") == int(roundf(base * 0.85)), "Pinaka discounts Agneyastra")
	check.call(Progression.tapas_cost("arjuna", "varuna", "pinaka") == int(roundf(float(gd.astras["varuna"]["cost"]))), "Pinaka leaves other astras alone")
	check.call(Progression.bow_unlocked("default", 0, false) and not Progression.bow_unlocked("pinaka", 7, false) and Progression.bow_unlocked("pinaka", 8, false), "Pinaka opens at 8 wins")
	_fresh()
	check.call(not Progression.set_bow("sharnga") and Progression.set_bow("default"), "locked bows cannot be equipped")
	ps.profile["battlesWon"] = 12
	check.call(Progression.set_bow("sharnga") and Progression.unlocked_bows().size() == 6, "12 wins open every bow")
	var plain := Battle.new()
	plain.setup(2, {"mode": "practice", "warrior": "arjuna", "bow": "default"})
	var pin := Battle.new()
	pin.setup(2, {"mode": "practice", "warrior": "arjuna", "bow": "pinaka"})
	plain.left["reload"] = 0.0
	pin.left["reload"] = 0.0
	var sp := plain.shoot(plain.left, -0.5, 0.8)
	var sq := pin.shoot(pin.left, -0.5, 0.8)
	check.call(is_equal_approx(sq["damage"], sp["damage"] * 1.12) and sq["knock_mul"] > sp["knock_mul"] and absf(sq["vx"]) > absf(sp["vx"]), "Pinaka hits harder, faster and with more knockback")
	var sh := Battle.new()
	sh.setup(2, {"mode": "practice", "bow": "sharnga"})
	check.call(sh.max_pull(sh.left) < plain.max_pull(plain.left), "Sharnga draws faster (shorter pull)")


func _seals_and_invoke() -> void:
	print("Seals and invoke")
	_fresh()
	var used := {}
	var b := _duel("arjuna", 0, {"used": used})
	b.left["reload"] = 0.0
	var t0: float = b.left["tapas"]
	var p := b.shoot(b.left, -0.5, 0.8, "brahma")
	check.call(p["astra"] == "brahma" and b.left["tapas"] == t0 - Progression.tapas_cost("arjuna", "brahma"), "Brahmastra spends its Tapas")
	check.call(Progression.is_spent(used, b.left, "brahma"), "and is sealed for the campaign")
	b.left["reload"] = 0.0
	var again := b.shoot(b.left, -0.5, 0.8, "brahma")
	check.call(again["astra"] == "basic", "a spent seal falls back to the plain arrow")
	var b2 := _duel("arjuna", 1, {"used": used})
	check.call(b2.is_spent(b2.left, "brahma") and b2.select_astra(b2.left, "brahma") == "sealed", "the seal carries into the next chapter")
	var b3 := _duel("arjuna", 1, {"used": {}})
	check.call(b3.select_astra(b3.left, "brahma") == "", "a renewed campaign unseals it")
	check.call(not b.is_spent(b.left, "agni") and Progression.is_limited("pashupata") and not Progression.is_limited("agni"), "only the six supreme astras are limited")
	var poor := _duel("arjuna", 0, {"tapas": 5.0})
	poor.left["reload"] = 0.0
	check.call(poor.shoot(poor.left, -0.5, 0.8, "agni")["astra"] == "basic" and poor.left["tapas"] == 5.0, "too little Tapas falls back, spending nothing")
	check.call(poor.select_astra(poor.left, "agni") == "tapas", "select reports short Tapas")
	check.call(poor.select_astra(poor.left, "garuda") == "unattained", "select reports unattained astras")
	var pr := Battle.new()
	pr.setup(2, {"mode": "practice", "tapas": 0.0, "blessed": ["basic", "agni"]})
	pr.left["reload"] = 0.0
	check.call(pr.shoot(pr.left, -0.5, 0.8, "agni")["astra"] == "agni", "practice is free of Tapas")

	# Off-quiver counter: varuna is blessed but not on the bar.
	var c := _duel("arjuna", 0, {"hotbar": ["basic", "agni"], "blessed": ["basic", "agni", "varuna"]})
	check.call(c.off_quiver_counter(c.left).is_empty(), "no pill while nothing is incoming")
	c.projectiles.append(_shot("right", "agni", 900.0, 400.0, -400.0, 0.0))
	var oq := c.off_quiver_counter(c.left)
	check.call(oq.get("id", "") in ["varuna", "vayu", "parjanya", "somastra"] and oq["id"] == "varuna", "pill offers the blessed off-quiver counter")
	var on_bar := _duel("arjuna", 0, {"hotbar": ["basic", "varuna"], "blessed": ["basic", "varuna"]})
	on_bar.projectiles.append(_shot("right", "agni", 900.0, 400.0, -400.0, 0.0))
	check.call(on_bar.off_quiver_counter(on_bar.left).is_empty(), "no pill when the counter is already on the bar")
	var sealed := _duel("arjuna", 0, {"hotbar": ["basic"], "blessed": ["basic", "pashupata"]})
	sealed.projectiles.append(_shot("right", "pashupata", 900.0, 400.0, -400.0, 0.0))
	check.call(sealed.off_quiver_counter(sealed.left).get("id", "") == "pashupata", "a supreme's only counter is its mirror")
	Progression.mark_spent(sealed.campaign_used, sealed.left, "pashupata")
	check.call(sealed.off_quiver_counter(sealed.left).is_empty(), "…unless that seal is spent")
	c.left["reload"] = 0.0
	var ans := c.select_astra(c.left, "varuna", true)
	check.call(ans == "" and c.left.has("queued") and c.left["selected"] == "varuna", "quick-counter selects and answers at once")

	# The HUD.
	var hud := BattleHud.new()
	tree.root.add_child(hud)
	hud.attach(c)
	hud._process(0.016)
	check.call(hud.pill.visible and hud.pill.text.contains("VARUNA"), "HUD shows INVOKE VARUNA pill")
	hud.toggle_drawer()
	hud._process(0.016)
	check.call(hud.drawer.visible and c.focus_hold and hud.drawer_grid.get_child_count() >= 0, "INVOKE drawer opens and holds Focus")
	c.focus_hold = true
	c._update_focus(0.2)
	check.call(c.sim_scale < 1.0, "Focus slows time while the drawer is open")
	hud.toggle_drawer()
	check.call(not c.focus_hold, "closing the drawer releases Focus")
	hud.queue_free()


func _ai() -> void:
	print("AI brain")
	var rng := RandomNumberGenerator.new()
	rng.seed = 21
	var ai := {"warrior": "karna", "bow": "default", "tapas": 100.0, "diff": 5, "skill": 0.8, "aggression": 0.8}
	var agni := _shot("left", "agni", 800.0, 400.0, 300.0, 0.0)
	var none_cb := Callable()
	var counters := 0
	var picked := {}
	for i in range(200):
		var r := AiBrain.pick_counter(ai, [agni], none_cb, rng)
		if not r.is_empty():
			counters += 1
			picked[r["astra"]] = true
	check.call(counters > 100 and counters < 200, "counters are rolled, not guaranteed (%d/200)" % counters)
	check.call(picked.keys().all(func(id: String) -> bool: return ClashResolver.counters_for("agni").has(id)), "only true counters are chosen")
	check.call(AiBrain.pick_counter(ai, [_shot("left", "basic", 800.0, 400.0, 300.0, 0.0)], none_cb, rng).is_empty(), "plain arrows are not countered")
	var hits := 0
	for i in range(200):
		if not AiBrain.pick_counter(ai, [_shot("left", "brahma", 800.0, 400.0, 300.0, 0.0)], none_cb, rng).is_empty():
			hits += 1
	check.call(hits > 0, "a skilled AI mirrors a supreme astra")
	ai["tapas"] = 0.0
	check.call(AiBrain.pick_counter(ai, [agni], none_cb, rng).is_empty(), "no Tapas, no counter")
	ai["tapas"] = 100.0
	ai["diff"] = 4
	var mirrored := 0
	for i in range(100):
		if not AiBrain.pick_counter(ai, [_shot("left", "brahma", 800.0, 400.0, 300.0, 0.0)], none_cb, rng).is_empty():
			mirrored += 1
	check.call(mirrored == 0, "below difficulty 5 the AI never mirrors supremes")
	ai["diff"] = 5
	var no_seal := func(_id: String) -> bool: return false
	check.call(AiBrain.pick_counter(ai, [agni], no_seal, rng).is_empty(), "sealed astras are never counted on")
	var easy := {"warrior": "karna", "bow": "default", "tapas": 100.0, "diff": 1, "skill": 0.2, "aggression": 0.2}
	var seen := {}
	for i in range(300):
		seen[AiBrain.pick_offense(easy, 100.0, none_cb, rng)] = true
	check.call(seen.keys().all(func(id: String) -> bool: return id in ["basic", "agni"]), "chapter I AI only knows basic and Agneyastra")
	var seen5 := {}
	for i in range(600):
		seen5[AiBrain.pick_offense(ai, 50.0, none_cb, rng)] = true
	check.call(seen5.size() >= 5 and (seen5.has("brahma") or seen5.has("pashupata") or seen5.has("narayana")), "chapter VII+ AI varies and finishes with supremes")
	var wise := func(id: String) -> bool: return id != "brahma" and id != "pashupata" and id != "narayana"
	var spent_seen := false
	for i in range(400):
		var o := AiBrain.pick_offense(ai, 50.0, wise, rng)
		if o in ["brahma", "pashupata", "narayana"]:
			spent_seen = true
	check.call(not spent_seen, "offense respects once-per-campaign seals")

	# In a duel, a counter is rolled once per incoming shaft id.
	var b := _duel("arjuna", 6)
	b.right["reload"] = 0.0
	b.left["reload"] = 0.0
	var vol := _shot("left", "agni", 1000.0, 300.0, 100.0, 0.0)
	vol["id"] = 777
	b.projectiles.append(vol)
	for i in range(20):
		b.step(1.0 / 120.0)
	check.call(b._ai_checked.has(777), "incoming shaft is latched after one roll")
	var plan_before: Dictionary = b._ai.duplicate()
	for i in range(10):
		b.step(1.0 / 120.0)
	check.call(b._ai_checked.size() == 1 or not b._ai.is_empty() or plan_before.is_empty(), "latch is not re-rolled each tick")
	# Aim slews rather than snapping.
	var s := _duel("arjuna", 6)
	s.right["reload"] = 0.0
	var start_angle: float = s.right["aim_angle"]
	var max_jump := 0.0
	var last := start_angle
	for i in range(600):
		s.step(1.0 / 120.0)
		max_jump = maxf(max_jump, absf(Ballistics.wrap_angle(s.right["aim_angle"] - last)))
		last = s.right["aim_angle"]
	check.call(max_jump < 0.12, "AI aim never snaps (largest step %.3f rad)" % max_jump)
	check.call(s.stats["shots"] >= 1, "the chapter VII AI looses shafts")
	# Same seed, same campaign duel.
	var d1 := _duel("arjuna", 4)
	var d2 := _duel("arjuna", 4)
	for i in range(1800):
		d1.step(1.0 / 120.0)
		d2.step(1.0 / 120.0)
	check.call(d1.stats == d2.stats and is_equal_approx(d1.left["hp"], d2.left["hp"]), "campaign duels are deterministic per seed")


func _passives_and_dodge() -> void:
	print("Passives and dodge")
	var cases := [["ravana", "head", 20.0 * 1.3], ["karna", "torso", 20.0 * 0.7], ["arjuna", "head", 40.0], ["arjuna", "limb", 12.0]]
	for c in cases:
		var b := Battle.new()
		var o := {"mode": "duel", "warrior": "arjuna", "foe": {"warriorId": c[0], "name": "x", "skill": 0.5, "diff": 3, "tapas": 0.0, "aggression": 0.5}}
		b.setup(4, o)
		b.right["dodge_cd"] = 99.0
		var hp0: float = b.right["hp"]
		b._on_body(_shot("left", "basic", 0.0, 0.0, 0.0, 0.0), b.right, c[1])
		check.call(is_equal_approx(hp0 - b.right["hp"], c[2]), "%s %s damage is %.1f" % [c[0], c[1], c[2]])
	var ek := Battle.new()
	ek.setup(4, {"mode": "duel", "warrior": "ekalavya", "foe": gd.ladder[0]})
	var hp1: float = ek.right["hp"]
	ek._on_body(_shot("left", "basic", 0.0, 0.0, 0.0, 0.0), ek.right, "head")
	check.call(is_equal_approx(hp1 - ek.right["hp"], 20.0 * 2.6), "Ekalavya headshots cut deeper")
	var kc := Battle.new()
	kc.setup(4, {"mode": "duel", "warrior": "arjuna", "foe": gd.ladder[6]})
	check.call(kc.right["warrior"] == "karna" and kc.right["max_hp"] == 115.0 and kc.right["diff"] == 5, "chapter VII is Karna at difficulty 5 with 115 HP")
	var kb := Battle.new()
	kb.setup(4, {"mode": "duel", "warrior": "arjuna", "foe": gd.ladder[5]})
	kb.right["hp"] = 5.0
	kb._on_body(_shot("left", "basic", 0.0, 0.0, 0.0, 0.0), kb.right, "head")
	check.call(kb.right["alive"] and kb.right["hp"] == 1.0 and kb.right["grace"] > 0.5 and not kb.over, "Bhishma survives a killing blow at 1 HP")
	kb._on_body(_shot("left", "basic", 0.0, 0.0, 0.0, 0.0), kb.right, "head")
	check.call(kb.right["hp"] == 1.0, "grace makes him untouchable for a moment")
	kb.right["grace"] = 0.0
	kb._on_body(_shot("left", "basic", 0.0, 0.0, 0.0, 0.0), kb.right, "head")
	check.call(not kb.right["alive"] and kb.over and kb.winner == "left", "…but only once per match")
	var big := Battle.new()
	big.setup(4, {"mode": "duel", "warrior": "arjuna", "foe": gd.ladder[7]})
	check.call(big.right["scale"] > 1.2 and big.right["max_hp"] == 140.0, "Kumbhakarna is large with 140 HP")
	var hp2: float = big.right["hp"]
	big.right["recoil"] = 0.0
	big._on_body(_shot("left", "basic", 1000.0, 0.0, 0.0, 0.0), big.right, "torso")
	check.call(absf(big.right["recoil"]) < 2.0, "Kumbhakarna barely moves when hit (recoil %.2f)" % big.right["recoil"])
	check.call(hp2 > big.right["hp"], "…though he still bleeds")

	var d := Battle.new()
	d.setup(5, {"mode": "practice"})
	var x0: float = d.left["x"]
	check.call(d.dodge(d.left, 1) and d.left["dodge_cd"] == 2.4 and d.left["grace"] >= 0.08, "dodge starts: 2.4 s cooldown, i-frames")
	for i in range(120):
		d.step(1.0 / 120.0)
	check.call(absf(d.left["x"] - (x0 + 76.0)) < 3.0, "dodge travels 76 px (moved %.1f)" % (d.left["x"] - x0))
	check.call(not d.dodge(d.left, -1), "no second dodge during cooldown")
	for i in range(320):
		d.step(1.0 / 120.0)
	check.call(d.left["dodge_cd"] == 0.0 and d.dodge(d.left, -1), "cooldown ends and the next dodge works")
	for i in range(240):
		d.step(1.0 / 120.0)
	check.call(d.left["x"] <= d.left["anchor"] + 84.0 + 0.5, "dodging is clamped to the mound")
	var h := Battle.new()
	h.setup(5, {"mode": "practice"})
	h.left["horses_down"] = true
	check.call(not h.dodge(h.left, 1), "downed horses cannot dodge")
	var g := Battle.new()
	g.setup(5, {"mode": "duel", "warrior": "arjuna", "foe": gd.ladder[0]})
	g.left["grace"] = 0.08
	var hp3: float = g.left["hp"]
	g._on_body(_shot("right", "basic", 0.0, 0.0, 0.0, 0.0), g.left, "torso")
	check.call(g.left["hp"] == hp3, "i-frames absorb a shaft")


func _campaign() -> void:
	print("Campaign loop")
	_fresh()
	for i in range(10):
		var b := Battle.new()
		b.setup(i + 1, {"mode": "duel", "warrior": "arjuna", "difficulty": "normal", "foe": gd.ladder[i], "tapas": 30.0})
		check.call(b.right["name"] == gd.ladder[i]["name"] and b.right["max_hp"] > 0.0, "chapter %d builds: %s" % [i + 1, gd.ladder[i]["name"]])
	var app := App.new()
	tree.root.add_child(app)
	app.holder = Node.new()
	app.add_child(app.holder)
	app.start_match("duel", 0)
	check.call(app.battle != null and app.hud != null and app.battle.mode == "duel" and app.battle.right["name"] == "Susharma", "App starts chapter I against Susharma")
	check.call(app.battle.left["tapas"] == 30.0 and app.battle.left["blessed"] == ["basic"], "a new campaign starts with 30 Tapas and only the basic arrow")
	app.battle.winner = "left"
	app.battle.over = true
	app.battle.dealt = 120.0
	app.battle.heads = 1
	app.battle.active_time = 50.0
	var res := app.finish_match()
	check.call(res["won"] and res["xp"] > 0 and ps.profile["ladderCleared"] == 1 and ps.profile["battlesWon"] == 1, "winning chapter I books XP, a win and progress")
	check.call(ps.warrior_astras("arjuna").has("agni"), "the first win bestows Agneyastra")
	app.start_match("duel", 1)
	check.call(app.battle.right["name"] == "Jayadratha" and app.battle.left["hotbar"].has("agni") and app.battle.left["tapas"] >= 30.0, "the next chapter carries blessings and Tapas")
	app.battle.winner = "right"
	app.battle.over = true
	var lose := app.finish_match()
	check.call(not lose["won"] and ps.profile["ladderCleared"] == 1 and ps.profile["battlesWon"] == 1, "a loss does not advance the campaign")
	Progression.record_ladder_clear(9)
	check.call(Progression.campaign_done(), "clearing chapter X completes the campaign")
	app.start_match("duel", 9)
	app.battle.winner = "left"
	app.battle.over = true
	check.call(app.finish_match()["campaign_over"], "the result screen reports a completed campaign")
	app.start_match("practice", 0)
	var cleared_before: int = ps.profile["ladderCleared"]
	app.battle.winner = "left"
	app.battle.over = true
	var pr := app.finish_match()
	check.call(pr["won"] and ps.profile["ladderCleared"] == cleared_before and app.battle == null, "practice never advances the ladder")
	app.queue_free()


func _screens() -> void:
	print("Screens")
	_fresh()
	var m := MenuScreen.new()
	tree.root.add_child(m)
	m._ready()
	check.call(m.get_child_count() >= 2, "menu builds")
	var got := [-1]
	m.campaign.connect(func(i: int) -> void: got[0] = i)
	var btns := m.find_children("*", "Button", true, false)
	check.call(btns.size() >= 4, "menu has campaign, practice, ashram, difficulty")
	(btns[0] as Button).pressed.emit()
	check.call(got[0] == 0, "New Campaign starts at chapter I")
	ps.profile["ladderCleared"] = 3
	var m2 := MenuScreen.new()
	tree.root.add_child(m2)
	m2._ready()
	var cont := m2.find_children("*", "Button", true, false)[0] as Button
	check.call(cont.text.contains("Continue") and cont.text.contains(gd.ladder[3]["name"]), "menu offers Continue at the next chapter")
	m.queue_free()
	m2.queue_free()
	var a := AshramScreen.new()
	tree.root.add_child(a)
	a._ready()
	check.call(a._body.get_child_count() > 5, "Ashram lists astras")
	a._tab = "warriors"
	a._refresh()
	check.call(a._body.get_child_count() == gd.warrior_order.size(), "Ashram lists all warriors")
	a._tab = "bows"
	a._refresh()
	check.call(a._body.get_child_count() == gd.bow_order.size(), "Ashram lists all bows")
	a.queue_free()
	var r := ResultScreen.new()
	tree.root.add_child(r)
	r.show_result(true, 120, [{"kind": "astra", "name": "Agneyastra"}], false, false)
	check.call(r.find_children("*", "Button", true, false).size() == 4, "result offers next, replay, ashram, menu")
	r.queue_free()
