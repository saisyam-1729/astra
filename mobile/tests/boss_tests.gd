class_name BossTests
extends RefCounted
## Milestone 8: BossPhase engine, the Jayadratha / Karna / Indrajit mechanics, transactional
## Supreme Seals, the Maha-Tapasya shrine, banter and the kill cam.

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


func _chapter(index: int) -> Battle:
	var b := Battle.new()
	b.setup(5, {"mode": "duel", "warrior": "arjuna", "foe": gd.ladder[index], "tapas": 100.0})
	b.right["dodge_cd"] = 99.0
	b.right["reload"] = 99.0
	b.left["dodge_cd"] = 99.0
	b.left["reload"] = 99.0
	return b


func _shot(owner: String, astra: String, dmg := 20.0) -> Dictionary:
	return {"id": randi() % 100000 + 1000, "owner": owner, "astra": astra, "x": 0.0, "y": 0.0, "vx": 0.0, "vy": 0.0, "radius": 7.0,
		"damage": dmg, "gravityScale": 0.0, "windScale": 0.0, "alive": true, "age": 0.0, "assist": false}


func run() -> void:
	print("Boss phases")
	_engine()
	_jayadratha()
	_karna()
	_indrajit()
	_seals()
	_banter_and_cam()


func _engine() -> void:
	var ph := BossPhase.make("x", 0.5, 1.2, "altar")
	check.call(ph is Resource and ph.hp_threshold == 0.5 and ph.special_ability_id == "altar", "BossPhase is a data Resource")
	check.call(BossPhaseController.phases_for("Karna").size() == 2 and BossPhaseController.phases_for("Susharma").is_empty(), "controller knows the signature chapters")
	var b := _chapter(6)
	b.right["hp"] = b.right["max_hp"] * 0.8
	b.bosses.update(0.01)
	check.call(b.bosses.index == 0 and b.choice.is_empty(), "the opening phase is entered at once, with no event")
	b.right["hp"] = b.right["max_hp"] * 0.45
	b.pending_cast = {"a": b.left, "angle": 0.0, "power": 0.5, "astra": "agni"}
	b.bosses.update(0.01)
	check.call(b.bosses.index == 0, "no phase change during a mantra cut-in")
	b.pending_cast = {}
	b.bosses.note_intercept()
	b.bosses.update(0.01)
	check.call(b.bosses.index == 0, "...nor right after a perfect block")
	b.bosses.update(1.0)
	check.call(b.bosses.index == 1 and b.bosses.current.phase_name == "The Wheel of Fate", "the phase begins once things are calm")
	check.call(not b.choice.is_empty(), "the wheel phase opens the Dharma-Sankata")


func _jayadratha() -> void:
	var b := _chapter(1)
	var t0: float = b.mech.sun_t
	for i in range(240):
		b._update(1.0 / 120.0)
	check.call(b.mech.sun_t < t0 - 1.9, "the solar dial counts down")
	b.mech.sun_t = 40.0
	var t1: float = b.mech.sun_t
	b._on_body(_shot("left", "basic"), b.right, "head")
	check.call(b.mech.sun_t > t1 + 3.0, "a headshot delays the sunset")
	var t2: float = b.mech.sun_t
	b.mech.on_intercept()
	check.call(b.mech.sun_t > t2 + 4.0, "a perfect block delays the sunset")
	b.mech.sun_t = 14.0
	b._update(1.0 / 120.0)
	check.call(b.mech.eclipse and b.right["dmg_taken_mul"] == 1.5, "Sudarshana eclipse exposes Jayadratha")
	var hp: float = b.right["hp"]
	b._on_body(_shot("left", "basic"), b.right, "torso")
	check.call(is_equal_approx(hp - b.right["hp"], 30.0), "...and he takes 1.5x damage")
	b.mech.sun_t = 0.005
	b._update(1.0 / 60.0)
	check.call(b.over and b.winner == "right", "if the sun sets, the Sindhu king is saved")


func _karna() -> void:
	var b := _chapter(6)
	b.right["hp"] = b.right["max_hp"] * 0.4
	b.bosses.update(0.01)
	b.bosses.update(1.0)
	check.call(b.mech.wheel == "sunk" and b.right["sink_goal"] == 45.0 and not b.choice.is_empty(), "the wheel sinks and the choice is offered")
	var t := b.time
	b.step(0.5)
	check.call(b.time == t, "the duel waits for the choice")
	b.resolve_choice("strike")
	check.call(b.choice.is_empty() and b.left["free_crit"] and b.right["dmg_dealt_mul"] == 1.2, "Strike grants a free crit and +20% wrath")
	for i in range(240):
		b._update(1.0 / 120.0)
	check.call(b.right["y"] > 630.0 and b.right["dodge_cd"] > 100.0, "the chariot sinks and Karna cannot dodge")
	var hp: float = b.right["hp"]
	b._on_body(_shot("left", "basic"), b.right, "torso")
	check.call(hp - b.right["hp"] >= 19.0 and not b.left.has("free_crit"), "the free crit lands once")
	var h := _chapter(6)
	h.right["hp"] = h.right["max_hp"] * 0.4
	h.bosses.update(0.01)
	h.bosses.update(1.0)
	h.left["tapas"] = 40.0
	h.resolve_choice("hold")
	check.call(h.left["tapas"] == 75.0 and h.left["counter_discount"], "Hold fire grants +35 Tapas")
	check.call(h.cost_of(h.left, "agni") == int(Progression.tapas_cost("arjuna", "agni", h.left["bow"])) / 2, "...and halves the next astra price")
	for i in range(1200):
		h._update(1.0 / 120.0)
	check.call(h.mech.wheel == "restored" and h.right["dodge_cd"] < 100.0 and h.right["y"] < 610.0, "the wheel is righted after a while")


func _indrajit() -> void:
	var b := _chapter(8)
	b.right["hp"] = b.right["max_hp"] * 0.3
	b.bosses.update(0.01)
	b.bosses.update(1.0)
	check.call(not b.mech.altar.is_empty() and b.mech.altar["hp"] == 80.0, "Indrajit retreats behind an 80 HP altar")
	var hp: float = b.right["hp"]
	b._on_body(_shot("left", "basic", 30.0), b.right, "torso")
	check.call(b.right["hp"] == hp and b.mech.altar["hp"] == 50.0, "shafts at Indrajit break the altar instead")
	b._on_body(_shot("left", "basic", 60.0), b.right, "head")
	check.call(b.mech.altar.is_empty() and b.right["stun"] > 2.0 and b.right["veil"] == 0.0, "the shattered altar stuns him and lifts the veil")
	var c := _chapter(8)
	c.right["hp"] = c.right["max_hp"] * 0.3
	c.bosses.update(0.01)
	c.bosses.update(1.0)
	c.mech.altar["t"] = 0.01
	var n0: int = c.projectiles.size()
	c._update(1.0 / 60.0)
	check.call(c.mech.altar.is_empty() and c.projectiles.size() == n0 + 1 and c.projectiles[n0]["astra"] == "brahma", "an uncontested yajna looses a Brahmastra")
	var v := _chapter(8)
	v.right["veil"] = 2.0
	v._on_body(_shot("left", "shabdavedhi"), v.right, "torso")
	check.call(v.right["veil"] == 0.0, "Shabdavedhi reveals him")
	v.right["veil"] = 2.0
	v._on_body(_shot("left", "basic"), v.right, "torso")
	check.call(v.right["veil"] > 1.0, "an ordinary arrow does not")


func _seals() -> void:
	ps.profile["campaignUsed"] = {}
	ps.profile["ladderCleared"] = 0
	ps.profile["selectedWarrior"] = "arjuna"
	check.call(Progression.seals_preserved({}, "arjuna") == 6, "six Supreme Seals preserved at the start")
	var app := App.new()
	tree.root.add_child(app)
	app.holder = Node.new()
	app.add_child(app.holder)
	ps.grant_astra("arjuna", "brahma")
	app.start_match("duel", 0)
	Progression.mark_spent(app.battle.campaign_used, app.battle.left, "brahma")
	check.call(ps.profile["campaignUsed"].is_empty(), "a seal spent mid-duel is not yet in the profile")
	app.battle.winner = "right"
	app.battle.over = true
	app.finish_match()
	check.call(ps.profile["campaignUsed"].is_empty(), "losing the duel restores the seals")
	app.start_match("duel", 0)
	Progression.mark_spent(app.battle.campaign_used, app.battle.left, "brahma")
	app.battle.winner = "left"
	app.battle.over = true
	var res := app.finish_match()
	check.call(Progression.seal_spent(ps.profile["campaignUsed"], "arjuna", "brahma") and res["newly_spent"] == ["brahma"], "winning commits the spent seal")
	check.call(Progression.seals_preserved(ps.profile["campaignUsed"], "arjuna") == 5, "Supreme Seals Preserved: 5 / 6")
	var row := SealRow.new()
	var kept := row.show_seals(ps.profile["campaignUsed"], "arjuna")
	check.call(kept == 5 and row.cells.size() == 6 and row.cells["brahma"].material.get_shader_parameter("progress") == 1.0, "the spent seal is drawn as ash")
	row.free()
	ps.profile["tapasyaXP"] = 100
	check.call(Progression.reforge_seal("arjuna") == "", "the shrine needs enough Tapasya")
	ps.profile["tapasyaXP"] = 900
	check.call(Progression.reforge_seal("arjuna") == "brahma" and Progression.seals_preserved(ps.profile["campaignUsed"], "arjuna") == 6 and ps.profile["tapasyaXP"] == 900 - Progression.SHRINE_COST, "the shrine re-forges one seal for a price")


func _banter_and_cam() -> void:
	var all := true
	for foe in gd.ladder:
		all = all and StoryBanter.lines_for(str(foe["name"])).size() == 2
	check.call(all, "every chapter has a two-line exchange")
	var d := DialogueScreen.new()
	d.show_lines(StoryBanter.lines_for("Karna"), "Test")
	var fired := [0]
	d.finished.connect(func() -> void: fired[0] += 1)
	d.advance()
	check.call(fired[0] == 0 and d.index == 1, "a tap advances to the second line")
	d.advance()
	check.call(fired[0] == 1, "...and finishes after the last")
	d.skip_all()
	check.call(fired[0] == 1, "skipping twice does nothing more")
	d.free()
	var b := _chapter(0)
	b.right["hp"] = 10.0
	b.right["x"] = 1000.0
	var p := _shot("left", "basic", 30.0)
	p["x"] = 940.0
	p["y"] = 538.0
	p["vx"] = 900.0
	b.projectiles.append(p)
	b._update_focus(0.01)
	check.call(b.kill_cam > 0.0, "the kill cam starts just before a lethal hit")
	for i in range(10):
		b._update_focus(0.02)
	check.call(b.sim_scale < 0.6, "time slows to a crawl")
	var s := _chapter(0)
	var q := _shot("left", "basic", 30.0)
	q["x"] = 940.0
	q["y"] = 538.0
	q["vx"] = 900.0
	s.projectiles.append(q)
	s._update_focus(0.01)
	check.call(s.kill_cam == 0.0, "no kill cam for a blow that is not final")
