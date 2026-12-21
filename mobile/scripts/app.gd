class_name App
extends Node
## Application shell: menu -> (Ashram) -> duel -> result, driving the 10-chapter campaign.
## Screens are swapped under `holder`; one Battle (plus its BattleHud) lives while a duel runs.

const RESULT_DELAY := 2.4

var holder: Node
var battle: Battle
var hud: BattleHud
var mode := "duel"
var chapter := 0
var keep_tapas := Progression.TAPAS_CARRY_CAP
var last_result: Dictionary = {}
var cut_in: MantraCutIn
var session: Dictionary = {}  # a running Milestone 9 challenge ({} for the campaign and practice)
var run: Dictionary = {}  # the Rajasuya Gauntlet in progress
var cscreen: ChallengesScreen
var governor := Quality.Governor.new()  # Auto quality: steps down when frames run long
var last_feats: Array = []
var _trail_t := 0.0
var _raid_momentum_stars := 0
var _raid_duel := false  # the next match is a raid's commander duel
var _match_is_raid_duel := false  # the match being played is one


func _gd() -> Node:
	return UiKit.autoload("GameData")


func _ps() -> Node:
	return UiKit.autoload("ProfileStore")


func _ready() -> void:
	UiKit.install_font_fallbacks()
	get_tree().quit_on_go_back = false  # the Android back button is handled in _notification
	holder = Node.new()
	holder.name = "Screen"
	add_child(holder)
	show_menu()


func _process(delta: float) -> void:
	if battle == null or battle.fx == null:
		return
	_trail_t += delta
	if _trail_t >= 1.0:
		_trail_t = 0.0
		Trail.mark("battle:t=%d" % int(battle.time))
	if governor.feed(delta) != "":
		Quality.apply(get_tree())
		if battle.atmosphere != null:
			battle.atmosphere.set_mood(battle.atmosphere.mood_key)


## Android back: pauses (or resumes) a duel, steps back to the menu elsewhere, leaves from the menu.
## The app going to the background pauses a running duel and saves the profile.
func _notification(what: int) -> void:
	match what:
		NOTIFICATION_WM_GO_BACK_REQUEST:
			go_back()
		NOTIFICATION_APPLICATION_PAUSED, NOTIFICATION_APPLICATION_FOCUS_OUT:
			if hud != null and battle != null and not battle.paused and not battle.over:
				hud.toggle_pause()
			if _ps() != null:
				_ps().save()


func _unhandled_key_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo and (event as InputEventKey).keycode == KEY_ESCAPE:
		go_back()


func go_back() -> void:
	if hud != null and battle != null and not battle.over:
		hud.toggle_pause()
	elif holder.get_child_count() > 0 and holder.get_child(0) is MenuScreen:
		if OS.has_feature("android"):
			get_tree().quit()  # Android back leaves from the menu; Esc on desktop and the web does nothing here
	else:
		show_menu()


func _clear() -> void:
	if OS.has_feature("mobile"):
		Engine.max_fps = 30  # menus need no more; the duel restores the quality preset's rate
	battle = null
	governor = Quality.Governor.new()
	hud = null
	for c in holder.get_children():
		c.queue_free()
		holder.remove_child(c)


func show_menu() -> void:
	Trail.mark("menu")
	_clear()
	var m := MenuScreen.new()
	m.set_anchors_preset(Control.PRESET_FULL_RECT)
	m.campaign.connect(func(i: int) -> void: begin_chapter(i))
	m.practice.connect(func() -> void: _with_loading(func() -> void: start_match("practice", 0)))
	m.raid.connect(show_raid)
	m.ashram.connect(show_ashram)
	m.challenges.connect(show_challenges)
	m.settings.connect(show_settings)
	holder.add_child(m)


func show_settings() -> void:
	_clear()
	var s := SettingsScreen.new()
	s.set_anchors_preset(Control.PRESET_FULL_RECT)
	s.back.connect(show_menu)
	holder.add_child(s)


func show_raid() -> void:
	Trail.mark("raid")
	_clear()
	if OS.has_feature("mobile"):
		Engine.max_fps = 60
	var r: RaidScene = load("res://scenes/Raid.tscn").instantiate()
	r.set_anchors_preset(Control.PRESET_FULL_RECT)
	r.exit_to_menu.connect(show_menu)
	r.confront_commander.connect(_on_raid_confront)
	holder.add_child(r)


func _on_raid_confront(chapter_idx: int, raid_stars: int) -> void:
	_raid_momentum_stars = raid_stars
	_raid_duel = true
	begin_chapter(chapter_idx)


func show_ashram() -> void:
	_clear()
	var a := AshramScreen.new()
	a.set_anchors_preset(Control.PRESET_FULL_RECT)
	a.back.connect(show_menu)
	holder.add_child(a)


## Everything a Battle needs from the profile: warrior, bow, quiver and blessings.
func match_options(match_mode: String, chapter_index: int) -> Dictionary:
	var p: Dictionary = _ps().profile
	var wid: String = p["selectedWarrior"]
	var raid_bonus := 25.0 if _raid_momentum_stars >= 3 else (15.0 if _raid_momentum_stars >= 2 else 0.0)
	_raid_momentum_stars = 0
	_match_is_raid_duel = _raid_duel
	_raid_duel = false
	var base_tapas := 100.0 if match_mode == "practice" else (30.0 if chapter_index == 0 else clampf(minf(keep_tapas, Progression.TAPAS_CARRY_CAP) + 10.0, 30.0, 100.0))
	var opts := {
		"mode": match_mode, "warrior": wid, "bow": p["selectedBow"], "difficulty": p["difficulty"],
		"hotbar": Progression.hotbar(), "blessed": Progression.blessed_astras(wid),
		"policy": bool(_ps().settings.get("learnedAi", false)),
		"speed": str(_ps().settings.get("gameSpeed", "normal")),
		"used": p["campaignUsed"].duplicate(true),  # a snapshot, committed only when the duel is won
		"tapas": clampf(base_tapas + raid_bonus, 30.0, 100.0),
	}
	if match_mode == "duel":
		opts["foe"] = _gd().ladder[chapter_index]
	return opts


## Plays the chapter's two-line exchange (skippable), then starts the duel.
func begin_chapter(chapter_index: int) -> void:
	Trail.mark("dialogue:chapter%d" % chapter_index)
	var foe: Dictionary = _gd().ladder[chapter_index]
	var lines := StoryBanter.lines_for(str(foe["name"]))
	if lines.is_empty():
		_with_loading(func() -> void: start_match("duel", chapter_index))
		return
	_clear()
	var d := DialogueScreen.new()
	d.set_anchors_preset(Control.PRESET_FULL_RECT)
	holder.add_child(d)
	d.show_lines(lines, "%s  ·  %s" % [str(foe["arc"]).replace("  ", " "), foe["name"]])
	d.finished.connect(func() -> void: _with_loading(func() -> void: start_match("duel", chapter_index)))


func start_match(match_mode: String, chapter_index: int) -> void:
	_clear()
	session = {}
	mode = match_mode
	chapter = chapter_index
	if match_mode == "duel" and chapter_index == 0:
		_ps().profile["campaignUsed"] = {}
		keep_tapas = 30.0
	Trail.mark("match:load")
	var b: Battle = load("res://scenes/Battle.tscn").instantiate()
	Trail.mark("match:setup")
	b.setup(0, match_options(match_mode, chapter_index))  # before _ready, so the rigs match the warriors
	Trail.mark("match:add")
	holder.add_child(b)
	Trail.mark("match:added")
	if b.rigs.is_empty():
		b._build_presentation()
	battle = b
	Trail.mark("match:hud")
	hud = BattleHud.new()
	holder.add_child(hud)
	hud.attach(b)
	Trail.mark("match:hud-ready")
	hud.quit_requested.connect(show_menu)
	b.cutin_enabled = true
	b.cast_started.connect(_on_cast)
	b.perfect_block.connect(_on_perfect_block)
	if match_mode == "duel":
		var foe: Dictionary = _gd().ladder[chapter_index]
		b.say("%s  ·  %s" % [foe["arc"].replace("  ", " "), foe["name"]], 2.4)
	b.ended.connect(_on_ended)


## Shows a loading card for two frames, then runs `start`. Building a duel takes a moment on phones;
## this keeps the screen responsive to the tap that asked for it.
func _with_loading(start: Callable) -> void:
	_clear()
	var page := Control.new()
	page.set_anchors_preset(Control.PRESET_FULL_RECT)
	UiKit.backdrop(page)
	var l := UiKit.label("Preparing the battlefield...", 30)
	l.set_anchors_preset(Control.PRESET_CENTER)
	l.custom_minimum_size = Vector2(700, 0)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.position -= Vector2(350, 20)
	page.add_child(l)
	holder.add_child(page)
	await get_tree().process_frame
	await get_tree().process_frame
	start.call()
	# Keep the card over the new duel for a few frames: the first draws compile its shaders, which
	# is the long hitch on phones. The duel is held paused underneath meanwhile.
	if battle == null:
		return
	var cover := CanvasLayer.new()
	cover.layer = 90
	var card := Control.new()
	card.set_anchors_preset(Control.PRESET_FULL_RECT)
	UiKit.backdrop(card)
	var l2 := UiKit.label("Preparing the battlefield...", 30)
	l2.set_anchors_preset(Control.PRESET_CENTER)
	l2.custom_minimum_size = Vector2(700, 0)
	l2.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l2.position -= Vector2(350, 20)
	card.add_child(l2)
	cover.add_child(card)
	add_child(cover)
	var b := battle
	b.paused = true
	for i in range(3):
		await get_tree().process_frame
	if is_instance_valid(b):
		b.paused = false
	cover.queue_free()


## Plays the mantra cut-in for a divine astra; the duel is frozen until it ends or is skipped.
func _on_cast(side: String, astra: String) -> void:
	var b := battle
	var cut := MantraCutIn.new()
	holder.add_child(cut)
	cut.setup(b.left if side == "left" else b.right, astra)
	cut.finished.connect(func() -> void:
		cut.queue_free()
		if is_instance_valid(b) and b == battle:
			b.finish_cast())
	cut_in = cut


func _on_ended(_winner: String) -> void:
	await get_tree().create_timer(RESULT_DELAY).timeout
	if battle != null:
		if session.is_empty():
			finish_match()
		else:
			finish_challenge()


## A perfect block with an astra builds its mastery; the fifth leaves a Guru Scroll behind.
func _on_perfect_block(astra: String) -> void:
	var wid: String = _ps().profile["selectedWarrior"]
	if Challenges.record_block(wid, astra) == "mastered" and battle != null:
		var nm: String = _gd().astras[astra]["name"]
		battle.say("%s MASTERED  ·  A GURU SCROLL IS LEFT BEHIND" % nm.to_upper(), 3.0)
		_ps().save()


## Books the finished duel into the profile and shows the result screen. Returns the result.
func finish_match() -> Dictionary:
	var b := battle
	var won: bool = b.winner == "left"
	# A raid's commander duel stands apart from the duel run: it clears no ladder rung and spends no campaign seals.
	var counted := won and mode == "duel" and not _match_is_raid_duel
	var wid: String = _ps().profile["selectedWarrior"]
	var first_clear := counted and chapter >= int(_ps().profile["ladderCleared"])
	var before: Dictionary = _ps().profile["campaignUsed"].duplicate(true)
	if first_clear:
		_ps().profile["campaignUsed"] = b.campaign_used.duplicate(true)  # commit the seals this duel spent
	var newly_spent: Array = []
	for id in Progression.SEALS:
		if Progression.seal_spent(_ps().profile["campaignUsed"], wid, id) and not Progression.seal_spent(before, wid, id):
			newly_spent.append(id)
	var match_stats := {"mode": mode, "won": won, "ladder": chapter, "difficulty": b.difficulty, "damageTaken": b.taken,
		"astraShots": int(b.stats.get("astra_shots", 0)), "seconds": b.active_time}
	var xp := Progression.match_xp(b.active_time, b.dealt, b.heads, int(b.stats["clashes"]), won, mode, b.difficulty)
	var rec := Progression.record_match(counted, xp, int(b.stats["clashes"]), b.active_time)
	if counted:
		Progression.record_ladder_clear(chapter)
	last_feats = Feats.award(_ps().profile, match_stats)
	keep_tapas = float(b.left["tapas"])
	_ps().save()
	var over := mode == "duel" and Progression.campaign_done()
	last_result = {"won": won, "xp": rec["xp"], "boons": rec["boons"], "campaign_over": over, "newly_spent": newly_spent}
	_clear()
	var r := ResultScreen.new()
	r.set_anchors_preset(Control.PRESET_FULL_RECT)
	holder.add_child(r)
	r.show_result(won, int(rec["xp"]), rec["boons"], mode == "practice", over)
	for f in last_feats:
		r.add_feat(f)
	if mode == "duel":
		r.show_seals(_ps().profile["campaignUsed"], wid, newly_spent)
	r.next_chapter.connect(func() -> void: begin_chapter(mini(chapter + 1, _gd().ladder.size() - 1)))
	r.retry.connect(func() -> void: _with_loading(func() -> void: start_match(mode, chapter)))
	r.ashram.connect(show_ashram)
	r.menu.connect(show_menu)
	return last_result


# --- Milestone 9: challenges ---------------------------------------------------------------------

func show_challenges() -> void:
	_clear()
	session = {}
	cscreen = ChallengesScreen.new()
	cscreen.set_anchors_preset(Control.PRESET_FULL_RECT)
	holder.add_child(cscreen)
	cscreen.back.connect(show_menu)
	cscreen.menu.connect(show_menu)
	cscreen.trial.connect(func(id: String) -> void: _with_loading(func() -> void: start_trial(id)))
	cscreen.gauntlet.connect(func() -> void: _with_loading(start_gauntlet))
	cscreen.puzzle.connect(func() -> void: _with_loading(start_puzzle))
	cscreen.dharma.connect(func(ids: Array) -> void: _with_loading(func() -> void: start_dharma(ids)))
	cscreen.show_hub()


func _launch(opts: Dictionary, sess: Dictionary) -> void:
	_clear()
	session = sess
	mode = str(opts["mode"])
	var b: Battle = load("res://scenes/Battle.tscn").instantiate()
	b.setup(0, opts)
	holder.add_child(b)
	if b.rigs.is_empty():
		b._build_presentation()
	battle = b
	hud = BattleHud.new()
	holder.add_child(hud)
	hud.attach(b)
	hud.quit_requested.connect(show_challenges)
	b.cutin_enabled = true
	b.cast_started.connect(_on_cast)
	b.perfect_block.connect(_on_perfect_block)
	if sess.has("trial"):
		var tc := TrialController.new()
		tc.setup(b, sess["trial"])
		b.trial = tc
		b.say(str(sess["trial"].title), 2.4)
	elif sess.has("title"):
		b.say(str(sess["title"]), 2.4)
	b.ended.connect(_on_ended)


func _base_opts(match_mode: String) -> Dictionary:
	var opts := match_options(match_mode, 0)
	opts["used"] = {}  # challenges never spend or restore the campaign seals
	opts["tapas"] = 100.0
	return opts


func start_trial(id: String) -> void:
	var t := TapasyaTrial.by_id(id)
	_launch(_base_opts("practice"), {"kind": "trial", "trial": t})


func start_dharma(rule_ids: Array) -> void:
	var opts := _base_opts("duel")
	opts["foe"] = _gd().ladder[mini(Progression.next_ladder_index(), _gd().ladder.size() - 1)]
	opts["rules"] = Challenges.dharma_rules_dict(rule_ids)
	_launch(opts, {"kind": "dharma", "rule_ids": rule_ids, "title": "DHARMA YUDDHA"})


func start_gauntlet() -> void:
	run = Challenges.new_run()
	_gauntlet_bout()


func _gauntlet_bout() -> void:
	var opts := _base_opts("duel")
	var ladder: Array = _gd().ladder
	opts["foe"] = ladder[mini(int(run["bout"]) * 2, ladder.size() - 1)]
	opts["tapas"] = Challenges.GAUNTLET_TAPAS
	opts["boons"] = run["boons"]
	opts["player_hp_frac"] = float(run["hp_frac"])
	_launch(opts, {"kind": "gauntlet", "title": "RAJASUYA  ·  BOUT %d / %d" % [int(run["bout"]) + 1, Challenges.GAUNTLET_LEN]})


func start_puzzle() -> void:
	var pz := Challenges.daily_puzzle(Challenges.day_key())
	var opts := _base_opts("duel")
	var foe: Dictionary = _gd().ladder[0]
	for f in _gd().ladder:
		if f["warriorId"] == pz["foe"]:
			foe = f
			break
	opts["foe"] = foe
	opts["foe_hp"] = pz["foe_hp"]
	opts["player_hp"] = pz["player_hp"]
	opts["tapas"] = pz["tapas"]
	opts["hotbar"] = pz["hotbar"]
	opts["blessed"] = pz["hotbar"]
	opts["foe_hotbar"] = ["basic"]
	opts["shafts"] = pz["shafts"]
	_launch(opts, {"kind": "puzzle", "puzzle": pz, "title": "ASTRA PARIKSHA  ·  " + str(pz["day"])})


func finish_challenge() -> void:
	var b := battle
	var won: bool = b.winner == "left"
	var sess := session
	var heading := "VICTORY" if won else "DEFEAT"
	var lines: Array = []
	var repeat := true
	match str(sess["kind"]):
		"trial":
			var t: TapasyaTrial = sess["trial"]
			heading = "TRIAL PASSED" if won else "TRIAL FAILED"
			if won:
				var granted := Challenges.complete_trial(t)
				for a in granted:
					lines.append("Boon attained: %s" % _gd().astras[a]["name"])
				if granted.is_empty():
					lines.append("The boons were already yours.")
				lines.append(t.story)
			else:
				lines.append("Return when your heart is steadier.")
		"dharma":
			var score := Challenges.sattva(b.violations)
			var reward := Challenges.dharma_reward(won, b.violations, sess["rule_ids"])
			lines.append("Sattva  %d / 100" % score)
			for v in b.violations:
				lines.append("  Adharma: %s" % v)
			if reward != "":
				lines.append("Cosmetic earned: %s" % reward)
		"puzzle":
			var pz: Dictionary = sess["puzzle"]
			var shots := int(b.stats.get("player_shots", 0))
			var stars := Challenges.puzzle_stars(won, b.tapas_spent, shots, pz)
			Challenges.record_stars(str(pz["day"]), stars)
			heading = "★".repeat(stars) + "☆".repeat(3 - stars)
			lines.append("Tapas spent  %d   ·   shots  %d" % [int(b.tapas_spent), shots])
			lines.append("Par  %d Tapas  ·  %d shots" % [int(pz["par_tapas"]), int(pz["par_shots"])])
		"gauntlet":
			repeat = false
			if won:
				run["bout"] = int(run["bout"]) + 1
				run["hp_frac"] = Challenges.heal_frac(float(b.left["hp"]) / float(b.left["max_hp"]))
				if int(run["bout"]) >= Challenges.GAUNTLET_LEN:
					Challenges.record_gauntlet(int(run["bout"]))
					_ps().save()
					_show_summary("GAUNTLET COMPLETE", ["All %d kings are bested." % Challenges.GAUNTLET_LEN], false)
					return
				_ps().save()
				_clear()
				cscreen = ChallengesScreen.new()
				cscreen.set_anchors_preset(Control.PRESET_FULL_RECT)
				holder.add_child(cscreen)
				cscreen.show_boons(Challenges.offer_boons(run, RandomNumberGenerator.new()), int(run["bout"]))
				cscreen.boon_chosen.connect(func(id: String) -> void:
					run["boons"].append(id)
					_gauntlet_bout())
				return
			var new_best := Challenges.record_gauntlet(int(run["bout"]))
			heading = "THE RUN ENDS"
			lines.append("Bouts won  %d / %d%s" % [int(run["bout"]), Challenges.GAUNTLET_LEN, "   ·   NEW BEST" if new_best else ""])
	_ps().save()
	_show_summary(heading, lines, repeat)


func _show_summary(heading: String, lines: Array, repeat: bool) -> void:
	var sess := session
	_clear()
	session = sess
	cscreen = ChallengesScreen.new()
	cscreen.set_anchors_preset(Control.PRESET_FULL_RECT)
	holder.add_child(cscreen)
	cscreen.back.connect(show_challenges)
	cscreen.menu.connect(show_menu)
	cscreen.again.connect(func() -> void: _repeat(sess))
	cscreen.show_summary(heading, lines, repeat)


func _repeat(sess: Dictionary) -> void:
	match str(sess["kind"]):
		"trial":
			start_trial(sess["trial"].trial_id)
		"dharma":
			start_dharma(sess["rule_ids"])
		"puzzle":
			start_puzzle()
		_:
			start_gauntlet()
