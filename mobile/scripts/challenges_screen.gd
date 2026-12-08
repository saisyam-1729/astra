class_name ChallengesScreen
extends Control
## Milestone 9 hub: Tapasya trials, the Rajasuya Gauntlet, the daily Astra Pariksha, Dharma Yuddha
## rule duels, plus the Rishi Boon pick and a generic result card for those modes.

signal back
signal trial(id: String)
signal gauntlet
signal puzzle
signal dharma(rule_ids: Array)
signal boon_chosen(id: String)
signal again
signal menu

var _chosen: Array = []


func _p() -> Dictionary:
	return UiKit.autoload("ProfileStore").profile


func show_hub() -> void:
	_clear()
	UiKit.backdrop(self)
	var v := UiKit.page(self, 50)
	v.add_child(UiKit.label("CHALLENGES", 52))
	v.add_child(UiKit.label("Penance, endurance, riddles and dharma", 20, UiKit.DIM))
	var p := _p()
	v.add_child(UiKit.label("TAPASYA TRIALS", 24))
	for t in TapasyaTrial.all():
		var ok := Challenges.trial_available(t)
		var done := Challenges.trial_done(t.trial_id)
		var tag := "  ✔" if done else ("" if ok else "   (clear %d chapters)" % t.requires_chapters)
		var b := UiKit.button("%s%s" % [t.title, tag], func() -> void: trial.emit(t.trial_id), 20, Vector2(0, 64))
		b.disabled = not ok
		v.add_child(b)
	v.add_child(UiKit.label("MODES", 24))
	v.add_child(UiKit.button("Rajasuya Gauntlet  ·  best %d / %d" % [int(p["gauntletBest"]), Challenges.GAUNTLET_LEN], func() -> void: gauntlet.emit(), 20, Vector2(0, 64)))
	var day := Challenges.day_key()
	var stars := int(p["kutaStars"].get(day, 0))
	v.add_child(UiKit.button("Astra Pariksha  ·  today  %s" % ("★".repeat(stars) + "☆".repeat(3 - stars)), func() -> void: puzzle.emit(), 20, Vector2(0, 64)))
	v.add_child(UiKit.label("DHARMA YUDDHA  ·  choose constraints, then duel", 24))
	var row := HFlowContainer.new()
	row.add_theme_constant_override("h_separation", 10)
	row.add_theme_constant_override("v_separation", 10)
	v.add_child(row)
	for id in Challenges.DHARMA_RULES:
		var cb := CheckButton.new()
		cb.text = Challenges.DHARMA_RULES[id]["name"]
		cb.add_theme_font_size_override("font_size", 18)
		cb.toggled.connect(func(on: bool) -> void:
			if on and not _chosen.has(id):
				_chosen.append(id)
			elif not on:
				_chosen.erase(id))
		row.add_child(cb)
	v.add_child(UiKit.button("Begin Dharma Yuddha", func() -> void:
		if not _chosen.is_empty():
			dharma.emit(_chosen.duplicate()), 20, Vector2(0, 64)))
	v.add_child(UiKit.label("Scrolls: %s    ·    Cosmetics: %s" % [
		", ".join(p["guruScrolls"]) if not p["guruScrolls"].is_empty() else "none",
		", ".join(p["dharmaRewards"]) if not p["dharmaRewards"].is_empty() else "none"], 16, UiKit.DIM))
	v.add_child(UiKit.button("Back", func() -> void: back.emit(), 20, Vector2(0, 56)))


func show_boons(options: Array, bout: int) -> void:
	_clear()
	UiKit.backdrop(self)
	var v := UiKit.page(self, 70)
	v.add_child(UiKit.label("A RISHI OFFERS A BOON", 44))
	v.add_child(UiKit.label("Bout %d of %d cleared" % [bout, Challenges.GAUNTLET_LEN], 22, UiKit.DIM))
	for id in options:
		var d: Dictionary = Challenges.BOONS[id]
		v.add_child(UiKit.button("%s  —  %s" % [d["name"], d["text"]], func() -> void: boon_chosen.emit(id), 22, Vector2(0, 84)))


## A plain result card: heading, lines, and the usual way out.
func show_summary(heading: String, lines: Array, can_repeat: bool = true) -> void:
	_clear()
	UiKit.backdrop(self)
	var v := UiKit.page(self, 80)
	v.add_child(UiKit.label(heading, 54))
	for l in lines:
		v.add_child(UiKit.label(str(l), 24, UiKit.DIM))
	if can_repeat:
		v.add_child(UiKit.button("Try Again", func() -> void: again.emit(), 24, Vector2(0, 80)))
	v.add_child(UiKit.button("Challenges", func() -> void: back.emit(), 24, Vector2(0, 80)))
	v.add_child(UiKit.button("Main Menu", func() -> void: menu.emit(), 24, Vector2(0, 80)))


func _clear() -> void:
	for c in get_children():
		c.queue_free()
		remove_child(c)
