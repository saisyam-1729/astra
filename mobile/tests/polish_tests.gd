class_name PolishTests
extends RefCounted
## Milestone 5 checks: mantra cut-in timing and flow, the cast hold in Battle, procedural SFX,
## settings, pause, and the cosmic camera framing.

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


func _duel(extra := {}) -> Battle:
	var o := {"mode": "duel", "warrior": "arjuna", "tapas": 200.0, "hotbar": ["basic", "agni", "brahma"],
		"blessed": ["basic", "agni", "varuna", "brahma"], "used": {}, "foe": gd.ladder[0]}
	o.merge(extra, true)
	var b := Battle.new()
	b.setup(3, o)
	b.left["reload"] = 0.0
	b.cutin_enabled = true
	return b


func run() -> void:
	ps.profile = ps.starter_profile()
	ps.settings = ps.starter_settings()
	_cutin()
	_cast_hold()
	_sfx_and_settings()
	_camera()
	_hud_and_app()


func _cutin() -> void:
	print("Mantra cut-in")
	check.call(is_equal_approx(MantraCutIn.duration_for("agni"), 6.72) and is_equal_approx(MantraCutIn.cut_for("agni"), 3.36), "agni runs 6.72 s and cuts to front at 3.36 s")
	check.call(MantraCutIn.cut_for("brahma") > 0.5 and MantraCutIn.duration_for("brahma") > MantraCutIn.cut_for("brahma"), "every clip cuts before it ends")
	for id in gd.mantras.keys():
		var d := MantraCutIn.duration_for(id)
		var c := MantraCutIn.cut_for(id)
		if not (c > 0.3 and c < d):
			check.call(false, "bad cut timing for " + str(id))
	check.call(MantraCutIn.portrait_path("arjuna", "side") == "", "no dedicated portrait falls back to the rig head")
	var archer := {"warrior": "arjuna", "rig": "arjuna", "name": "Arjuna"}
	var cut := MantraCutIn.new()
	tree.root.add_child(cut)
	var done := [0]
	cut.finished.connect(func() -> void: done[0] += 1)
	cut.setup(archer, "agni", false)
	check.call(not cut.front and cut.layer == 20, "starts in side view")
	cut.advance(3.0)
	check.call(not cut.front and not cut.done, "still side view before cutMs")
	cut.advance(0.4)
	check.call(cut.front, "flips to front view at cutMs (3.36 s)")
	check.call(cut._portrait.region_enabled and cut._portrait.region_rect.size.x > 100.0, "portrait is the cropped rig head")
	cut.advance(10.0)
	check.call(cut.done and done[0] == 1 and not cut.skipped, "ends with the clip, once")
	cut.advance(1.0)
	cut.skip()
	check.call(done[0] == 1, "finished is never emitted twice")
	cut.queue_free()
	var cut2 := MantraCutIn.new()
	tree.root.add_child(cut2)
	var d2 := [0]
	cut2.finished.connect(func() -> void: d2[0] += 1)
	cut2.setup(archer, "brahma", false)
	cut2.advance(0.5)
	cut2.skip()
	check.call(cut2.done and cut2.skipped and d2[0] == 1, "tapping skips the cut-in")
	cut2.queue_free()
	var texts := MantraCutIn.new()
	tree.root.add_child(texts)
	texts.setup(archer, "brahma", false)
	check.call(texts._title.text == "BRAHMASTRA" or texts._title.text.length() > 3, "shows the astra callout")
	check.call(texts._deva_label.text.length() > 3 and texts._mantra_label.text.length() > 3, "shows the Devanagari mantra and transliteration")
	check.call(texts._name_label.text == "ARJUNA", "shows the warrior name")
	texts.queue_free()


func _cast_hold() -> void:
	print("Cast hold")
	ps.settings["skipMantras"] = false
	var b := _duel()
	var got := []
	b.cast_started.connect(func(side: String, astra: String) -> void: got.append([side, astra]))
	var t0: float = b.left["tapas"]
	var r := b.shoot(b.left, -0.5, 0.8, "agni")
	check.call(r.is_empty() and got == [["left", "agni"]] and not b.pending_cast.is_empty(), "a divine astra holds for its cut-in")
	check.call(b.left["tapas"] == t0 and b.projectiles.is_empty(), "nothing is spent or fired yet")
	check.call(not b.can_shoot(b.left), "the caster cannot shoot twice")
	var tm := b.time
	b.step(0.5)
	check.call(b.time == tm, "the duel is frozen during the cut-in")
	var p := b.finish_cast()
	check.call(p["astra"] == "agni" and b.left["tapas"] < t0 and b.pending_cast.is_empty() and b.projectiles.size() == 1, "finishing the cut-in looses the astra and pays for it")
	check.call(b.finish_cast().is_empty(), "finish_cast with nothing pending is a no-op")
	b.left["reload"] = 0.0
	check.call(not b.shoot(b.left, -0.5, 0.8, "basic").is_empty() and b.pending_cast.is_empty(), "the plain arrow has no cut-in")
	var sealed := _duel()
	Progression.mark_spent(sealed.campaign_used, sealed.left, "brahma")
	sealed.shoot(sealed.left, -0.5, 0.8, "brahma")
	check.call(sealed.pending_cast.is_empty(), "a spent seal falls back to the arrow, no cut-in")
	var poor := _duel({"tapas": 3.0})
	check.call(not poor.shoot(poor.left, -0.5, 0.8, "agni").is_empty() and poor.pending_cast.is_empty(), "too little Tapas: plain arrow, no cut-in")
	var assist := _duel()
	assist.left["assist_fire"] = true
	var q := assist.shoot(assist.left, -0.5, 0.8, "agni")
	check.call(not q.is_empty() and assist.pending_cast.is_empty(), "a quick-counter shot skips the cut-in")
	assist.left["reload"] = 0.0
	assist.shoot(assist.left, -0.5, 0.8, "brahma")
	check.call(not assist.pending_cast.is_empty(), "…except for a Supreme astra")
	ps.settings["skipMantras"] = true
	var sk := _duel()
	check.call(not sk.shoot(sk.left, -0.5, 0.8, "agni").is_empty() and sk.pending_cast.is_empty(), "Skip Mantras fires at once")
	ps.settings["skipMantras"] = false
	var off := _duel()
	off.cutin_enabled = false
	check.call(not off.shoot(off.left, -0.5, 0.8, "agni").is_empty(), "no cut-in unless the app enables it")
	var pz := _duel()
	pz.paused = true
	var pt := pz.time
	pz.step(1.0)
	check.call(pz.time == pt, "pause freezes the duel")


func _sfx_and_settings() -> void:
	print("SFX and settings")
	var am: Node = tree.root.get_node("AudioManager")
	for n in am.SFX_NAMES:
		var w: AudioStreamWAV = am.sfx_stream(n)
		check.call(w != null and w.data.size() > 1000, "sfx '%s' is synthesised (%d bytes)" % [n, w.data.size() if w != null else 0])
	check.call(am.sfx_stream("nope") == null, "unknown sfx is refused")
	var a1: AudioStreamWAV = am.make_tone([440.0], 0.1, 10.0, 0.5, 0.0, 9)
	var a2: AudioStreamWAV = am.make_tone([440.0], 0.1, 10.0, 0.5, 0.0, 9)
	check.call(a1.data == a2.data, "synthesis is deterministic")
	check.call(am.sfx_stream("bell") == am.sfx_stream("bell"), "streams are cached")
	am.play_sfx("bell")
	check.call(SettingsScreen.toggle("skipMantras") and ps.settings["skipMantras"], "settings toggle skip mantras on")
	check.call(not SettingsScreen.toggle("skipMantras"), "…and off")
	var v1 := SettingsScreen.cycle_volume()
	var v2 := SettingsScreen.cycle_volume()
	check.call(v1 != v2 and SettingsScreen.VOLUMES.has(v2), "volume steps through presets")
	ps.settings["volume"] = 1.0
	check.call(SettingsScreen.cycle_volume() == 0.2, "volume wraps around")
	ps.settings["volume"] = 0.8
	var s := SettingsScreen.new()
	tree.root.add_child(s)
	s._ready()
	check.call(s.find_children("*", "Button", true, false).size() >= 6, "settings screen lists its options and Back")
	s.queue_free()


func _camera() -> void:
	print("Cosmic camera")
	var b := _duel()
	b.cutin_enabled = false
	if b.fx == null:
		b._build_presentation()
	var mine := {"id": 1, "owner": "left", "astra": "brahma", "x": 700.0, "y": 300.0, "vx": 500.0, "vy": 0.0, "radius": 14.0, "damage": 60.0, "gravityScale": 0.0, "windScale": 0.0, "alive": true, "age": 0.0, "assist": false}
	var theirs := mine.duplicate()
	theirs["id"] = 2
	theirs["owner"] = "right"
	theirs["x"] = 1100.0
	theirs["y"] = 400.0
	check.call(BattleFx.supreme_rival([mine, theirs], mine) == theirs, "finds the opposing supreme shaft")
	check.call(BattleFx.supreme_rival([mine], mine) == null, "no rival when only one supreme flies")
	for i in range(120):
		b.fx.update(1.0 / 60.0, [mine, theirs])
	check.call(b.fx.camera.zoom.x > 1.4 and absf(b.fx.camera.position.x - 900.0) < 40.0 and absf(b.fx.camera.position.y - 350.0) < 40.0, "camera frames the midpoint of two converging Supremes")
	for i in range(240):
		b.fx.update(1.0 / 60.0, [])
	check.call(b.fx.camera.zoom.x < 1.02 and b.fx.cosmic_alpha < 0.05, "camera and backdrop relax once they are gone")
	for id in gd.supreme_astras:
		var w := {"id": 3, "owner": "left", "astra": id, "x": 600.0, "y": 300.0, "vx": 0.0, "vy": 0.0, "radius": 10.0, "damage": 10.0, "gravityScale": 0.0, "windScale": 0.0, "alive": true, "age": 0.0, "assist": false}
		if BattleFx.supreme_shaft([w]) == null:
			check.call(false, "cosmic flight triggers for " + str(id))
	check.call(gd.supreme_astras.size() == 7, "all 7 supreme astras trigger cosmic flight")


func _hud_and_app() -> void:
	print("Pause and app flow")
	ps.profile = ps.starter_profile()
	ps.settings["skipMantras"] = false
	var app := App.new()
	tree.root.add_child(app)
	app.holder = Node.new()
	app.add_child(app.holder)
	ps.grant_astra("arjuna", "agni")
	app.start_match("duel", 0)
	check.call(app.battle.cutin_enabled, "the app enables cut-ins")
	check.call(app.hud.pause_panel != null and not app.battle.paused, "HUD has a pause panel")
	app.hud.toggle_pause()
	check.call(app.battle.paused and app.hud.pause_panel.visible, "pause opens the panel and freezes the duel")
	check.call(app.hud.skip_toggle.text.contains("off"), "pause menu shows Skip Mantras off")
	app.hud.toggle_skip_mantras()
	check.call(ps.settings["skipMantras"] and app.hud.skip_toggle.text.contains("ON"), "Skip Mantras toggles from the pause menu")
	app.hud.toggle_skip_mantras()
	app.hud.toggle_pause()
	check.call(not app.battle.paused, "resume unfreezes")
	app.battle.left["reload"] = 0.0
	app.battle.left["tapas"] = 100.0
	app.battle.shoot(app.battle.left, -0.5, 0.8, "agni")
	check.call(app.cut_in != null and not app.cut_in.done and not app.battle.pending_cast.is_empty(), "casting agni raises the mantra cut-in")
	check.call(app.battle.projectiles.is_empty(), "the shaft waits for the cut-in")
	app.cut_in.skip()
	check.call(app.battle.projectiles.size() == 1 and app.battle.pending_cast.is_empty(), "skipping releases the shaft")
	app.queue_free()
