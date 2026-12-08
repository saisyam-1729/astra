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


func _gd() -> Node:
	return UiKit.autoload("GameData")


func _ps() -> Node:
	return UiKit.autoload("ProfileStore")


func _ready() -> void:
	holder = Node.new()
	holder.name = "Screen"
	add_child(holder)
	show_menu()


func _clear() -> void:
	battle = null
	hud = null
	for c in holder.get_children():
		c.queue_free()
		holder.remove_child(c)


func show_menu() -> void:
	_clear()
	var m := MenuScreen.new()
	m.set_anchors_preset(Control.PRESET_FULL_RECT)
	m.campaign.connect(func(i: int) -> void: begin_chapter(i))
	m.practice.connect(func() -> void: start_match("practice", 0))
	m.ashram.connect(show_ashram)
	m.settings.connect(show_settings)
	holder.add_child(m)


func show_settings() -> void:
	_clear()
	var s := SettingsScreen.new()
	s.set_anchors_preset(Control.PRESET_FULL_RECT)
	s.back.connect(show_menu)
	holder.add_child(s)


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
	var opts := {
		"mode": match_mode, "warrior": wid, "bow": p["selectedBow"], "difficulty": p["difficulty"],
		"hotbar": Progression.hotbar(), "blessed": Progression.blessed_astras(wid),
		"used": p["campaignUsed"].duplicate(true),  # a snapshot, committed only when the duel is won
		"tapas": 100.0 if match_mode == "practice" else (30.0 if chapter_index == 0 else clampf(minf(keep_tapas, Progression.TAPAS_CARRY_CAP) + 10.0, 30.0, 100.0)),
	}
	if match_mode == "duel":
		opts["foe"] = _gd().ladder[chapter_index]
	return opts


## Plays the chapter's two-line exchange (skippable), then starts the duel.
func begin_chapter(chapter_index: int) -> void:
	var foe: Dictionary = _gd().ladder[chapter_index]
	var lines := StoryBanter.lines_for(str(foe["name"]))
	if lines.is_empty():
		start_match("duel", chapter_index)
		return
	_clear()
	var d := DialogueScreen.new()
	d.set_anchors_preset(Control.PRESET_FULL_RECT)
	holder.add_child(d)
	d.show_lines(lines, "%s  ·  %s" % [str(foe["arc"]).replace("  ", " "), foe["name"]])
	d.finished.connect(func() -> void: start_match("duel", chapter_index))


func start_match(match_mode: String, chapter_index: int) -> void:
	_clear()
	mode = match_mode
	chapter = chapter_index
	if match_mode == "duel" and chapter_index == 0:
		_ps().profile["campaignUsed"] = {}
		keep_tapas = 30.0
	var b: Battle = load("res://scenes/Battle.tscn").instantiate()
	b.setup(0, match_options(match_mode, chapter_index))  # before _ready, so the rigs match the warriors
	holder.add_child(b)
	if b.rigs.is_empty():
		b._build_presentation()
	battle = b
	hud = BattleHud.new()
	holder.add_child(hud)
	hud.attach(b)
	hud.quit_requested.connect(show_menu)
	b.cutin_enabled = true
	b.cast_started.connect(_on_cast)
	if match_mode == "duel":
		var foe: Dictionary = _gd().ladder[chapter_index]
		b.say("%s  ·  %s" % [foe["arc"].replace("  ", " "), foe["name"]], 2.4)
	b.ended.connect(_on_ended)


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
		finish_match()


## Books the finished duel into the profile and shows the result screen. Returns the result.
func finish_match() -> Dictionary:
	var b := battle
	var won: bool = b.winner == "left"
	var counted := won and mode == "duel"
	var wid: String = _ps().profile["selectedWarrior"]
	var first_clear := counted and chapter >= int(_ps().profile["ladderCleared"])
	var before: Dictionary = _ps().profile["campaignUsed"].duplicate(true)
	if first_clear:
		_ps().profile["campaignUsed"] = b.campaign_used.duplicate(true)  # commit the seals this duel spent
	var newly_spent: Array = []
	for id in Progression.SEALS:
		if Progression.seal_spent(_ps().profile["campaignUsed"], wid, id) and not Progression.seal_spent(before, wid, id):
			newly_spent.append(id)
	var xp := Progression.match_xp(b.active_time, b.dealt, b.heads, int(b.stats["clashes"]), won, mode, b.difficulty)
	var rec := Progression.record_match(counted, xp, int(b.stats["clashes"]), b.active_time)
	if counted:
		Progression.record_ladder_clear(chapter)
	keep_tapas = float(b.left["tapas"])
	_ps().save()
	var over := mode == "duel" and Progression.campaign_done()
	last_result = {"won": won, "xp": rec["xp"], "boons": rec["boons"], "campaign_over": over, "newly_spent": newly_spent}
	_clear()
	var r := ResultScreen.new()
	r.set_anchors_preset(Control.PRESET_FULL_RECT)
	holder.add_child(r)
	r.show_result(won, int(rec["xp"]), rec["boons"], mode == "practice", over)
	if mode == "duel":
		r.show_seals(_ps().profile["campaignUsed"], wid, newly_spent)
	r.next_chapter.connect(func() -> void: begin_chapter(mini(chapter + 1, _gd().ladder.size() - 1)))
	r.retry.connect(func() -> void: start_match(mode, chapter))
	r.ashram.connect(show_ashram)
	r.menu.connect(show_menu)
	return last_result
