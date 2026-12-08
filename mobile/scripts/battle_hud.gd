class_name BattleHud
extends CanvasLayer
## Touch HUD for a Battle: Tapas bar, quiver bar, thumb-zone dodge buttons, the contextual
## "INVOKE <COUNTER>" pill and the expandable INVOKE drawer of every blessed astra (opening it
## engages Focus slow-motion). Sized for thumbs; everything sits inside the display safe area.

const BTN_H := 84.0
const GOLD := Color(0.96, 0.84, 0.5)

var battle: Battle
var drawer_open := false
signal quit_requested
var pause_button: Button
var pause_panel: PanelContainer
var skip_toggle: Button
var quiver: HBoxContainer
var invoke_button: Button
var pill: Button
var pranam: Button
var dodge_l: Button
var dodge_r: Button
var tapas_bar: ProgressBar
var tapas_label: Label
var drawer: PanelContainer
var drawer_grid: GridContainer
var note: Label
var _root: MarginContainer
var _sig := ""
var _note_t := 0.0


func attach(b: Battle) -> void:
	battle = b
	layer = 8
	_root = MarginContainer.new()
	_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var m := _safe_margins()
	for side in ["left", "right", "top", "bottom"]:
		_root.add_theme_constant_override("margin_" + side, int(m[side]) + 14)
	add_child(_root)
	var stage := Control.new()
	stage.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(stage)

	tapas_label = _label("TAPAS", 18)
	tapas_label.position = Vector2(0, 58)
	stage.add_child(tapas_label)
	tapas_bar = ProgressBar.new()
	tapas_bar.show_percentage = false
	tapas_bar.min_value = 0.0
	tapas_bar.max_value = 100.0
	tapas_bar.custom_minimum_size = Vector2(360, 16)
	tapas_bar.position = Vector2(0, 90)
	tapas_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	stage.add_child(tapas_bar)

	quiver = HBoxContainer.new()
	quiver.add_theme_constant_override("separation", 8)
	quiver.position = Vector2(0, 114)
	stage.add_child(quiver)

	dodge_l = _button("◀", Vector2(100, BTN_H), 34)
	dodge_r = _button("▶", Vector2(100, BTN_H), 34)
	dodge_l.pressed.connect(func() -> void: battle.dodge(battle.left, -1))
	dodge_r.pressed.connect(func() -> void: battle.dodge(battle.left, 1))
	var dodges := HBoxContainer.new()
	dodges.add_theme_constant_override("separation", 10)
	dodges.add_child(dodge_l)
	dodges.add_child(dodge_r)
	stage.add_child(dodges)
	dodges.position = Vector2(0, 600)

	invoke_button = _button("✦ INVOKE", Vector2(190, BTN_H), 24)
	invoke_button.pressed.connect(toggle_drawer)
	invoke_button.position = Vector2(1680 - 28 - 190, 58)
	stage.add_child(invoke_button)

	pill = _button("", Vector2(360, 72), 24)
	pill.pressed.connect(_on_pill)
	pill.position = Vector2(1680 / 2.0 - 180 - 14, 216)
	pill.visible = false
	stage.add_child(pill)

	pranam = _button("PRANAM  [S]", Vector2(300, 72), 26)
	pranam.pressed.connect(func() -> void: battle.bow_to_narayana(battle.left))
	pranam.position = Vector2(1680 / 2.0 - 150 - 14, 300)
	pranam.visible = false
	stage.add_child(pranam)

	drawer = PanelContainer.new()
	drawer.visible = false
	drawer.position = Vector2(1680 / 2.0 - 380 - 14, 216)
	drawer.custom_minimum_size = Vector2(760, 0)
	var box := VBoxContainer.new()
	box.add_child(_label("✦  BLESSED ASTRAS  ·  tap to invoke", 22))
	drawer_grid = GridContainer.new()
	drawer_grid.columns = 4
	drawer_grid.add_theme_constant_override("h_separation", 8)
	drawer_grid.add_theme_constant_override("v_separation", 8)
	box.add_child(drawer_grid)
	drawer.add_child(box)
	stage.add_child(drawer)

	pause_button = _button("⏸", Vector2(84, BTN_H), 30)
	pause_button.pressed.connect(toggle_pause)
	pause_button.position = Vector2(1680 - 28 - 190 - 96, 58)
	stage.add_child(pause_button)
	pause_panel = PanelContainer.new()
	pause_panel.visible = false
	pause_panel.position = Vector2(1680 / 2.0 - 220 - 14, 170)
	pause_panel.custom_minimum_size = Vector2(440, 0)
	var pbox := VBoxContainer.new()
	pbox.add_theme_constant_override("separation", 10)
	pbox.add_child(_label("PAUSED", 32))
	var resume := _button("Resume", Vector2(0, 72), 24)
	resume.pressed.connect(toggle_pause)
	pbox.add_child(resume)
	skip_toggle = _button("", Vector2(0, 72), 22)
	skip_toggle.pressed.connect(func() -> void: toggle_skip_mantras())
	pbox.add_child(skip_toggle)
	var quit := _button("Quit to Menu", Vector2(0, 72), 22)
	quit.pressed.connect(func() -> void:
		battle.paused = false
		quit_requested.emit())
	pbox.add_child(quit)
	pause_panel.add_child(pbox)
	stage.add_child(pause_panel)
	_sync_skip_text()

	note = _label("", 24)
	note.position = Vector2(1680 / 2.0 - 250 - 14, 150)
	note.custom_minimum_size = Vector2(500, 0)
	note.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	stage.add_child(note)


## Margins (px) so bars and buttons clear notches and rounded corners.
func _safe_margins() -> Dictionary:
	var out := {"left": 0, "right": 0, "top": 0, "bottom": 0}
	if DisplayServer.get_name() == "headless":
		return out
	var safe := DisplayServer.get_display_safe_area()
	var screen := DisplayServer.screen_get_size()
	if safe.size.x <= 0 or screen.x <= 0:
		return out
	out["left"] = maxi(0, safe.position.x)
	out["top"] = maxi(0, safe.position.y)
	out["right"] = maxi(0, screen.x - safe.end.x)
	out["bottom"] = maxi(0, screen.y - safe.end.y)
	return out


func _label(text: String, size: int) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", GOLD)
	l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.8))
	l.add_theme_constant_override("outline_size", 6)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


func _button(text: String, min_size: Vector2, size: int) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = min_size
	b.add_theme_font_size_override("font_size", size)
	b.focus_mode = Control.FOCUS_NONE
	return b


func toggle_drawer() -> void:
	drawer_open = not drawer_open
	drawer.visible = drawer_open
	battle.focus_hold = drawer_open
	_sig = ""


func toggle_pause() -> void:
	battle.paused = not battle.paused
	pause_panel.visible = battle.paused
	_sync_skip_text()


## Pause-menu toggle for the mantra cut-ins. Returns the new "skip" value.
func toggle_skip_mantras() -> bool:
	var v := SettingsScreen.toggle("skipMantras")
	_sync_skip_text()
	return v


func _sync_skip_text() -> void:
	var skip: bool = SettingsScreen.settings().get("skipMantras", false)
	skip_toggle.text = "Skip Mantras: %s" % ("ON" if skip else "off")


func flash(text: String) -> void:
	note.text = text
	_note_t = 2.2


func _on_pill() -> void:
	var c := battle.off_quiver_counter(battle.left)
	if c.is_empty():
		return
	_report(battle.select_astra(battle.left, c["id"], true))
	drawer_open = false
	drawer.visible = false
	battle.focus_hold = false


func _invoke(id: String) -> void:
	_report(battle.select_astra(battle.left, id, battle.incoming_for(battle.left).size() > 0))
	if battle.left["selected"] == id:
		drawer_open = false
		drawer.visible = false
		battle.focus_hold = false


func _report(reason: String) -> void:
	match reason:
		"unattained":
			flash("Not yet attained")
		"sealed":
			flash("SEALED FOR CAMPAIGN  ·  once per warrior")
		"tapas":
			flash("Not enough Tapas")


func _short(id: String) -> String:
	return str(battle._gd().astras[id]["name"])


func _process(delta: float) -> void:
	if battle == null:
		return
	_note_t = maxf(0.0, _note_t - delta)
	note.modulate.a = clampf(_note_t, 0.0, 1.0)
	var a := battle.left
	tapas_bar.value = clampf(float(a["tapas"]), 0.0, 100.0)
	tapas_label.text = "TAPAS  %d" % int(a["tapas"])
	dodge_l.disabled = a["dodge_cd"] > 0.0 or a["horses_down"]
	dodge_r.disabled = dodge_l.disabled
	dodge_l.text = "◀" if a["dodge_cd"] <= 0.0 else "%.1f" % a["dodge_cd"]
	dodge_r.text = "▶" if a["dodge_cd"] <= 0.0 else "%.1f" % a["dodge_cd"]
	pranam.visible = a["narayana"] > 0.0 and not a["bowed"] and a["alive"]
	var counter := battle.off_quiver_counter(a)
	pill.visible = not counter.is_empty()
	if pill.visible:
		pill.text = "✦ INVOKE %s  (%d)" % [_short(counter["id"]).to_upper(), counter["cost"]]
	# Rebuild the astra buttons only when what they show changes.
	var sig := "%s|%s|%d|%s" % [str(a["hotbar"]), a["selected"], int(a["tapas"]) / 5, str(battle.campaign_used)]
	if sig != _sig or drawer_open != drawer.visible:
		_sig = sig
		_rebuild(a)


func _rebuild(a: Dictionary) -> void:
	for c in quiver.get_children():
		quiver.remove_child(c)
		c.queue_free()
	for id in a["hotbar"]:
		quiver.add_child(_astra_button(a, id, Vector2(128, BTN_H), 15, false))
	if drawer_open:
		for c in drawer_grid.get_children():
			drawer_grid.remove_child(c)
			c.queue_free()
		for id in a["blessed"]:
			drawer_grid.add_child(_astra_button(a, id, Vector2(176, 70), 16, true))


func _astra_button(a: Dictionary, id: String, min_size: Vector2, size: int, from_drawer: bool) -> Button:
	var cost := battle.cost_of(a, id)
	var spent := battle.is_spent(a, id)
	var short_of := battle.mode == "duel" and float(a["tapas"]) < float(cost)
	var b := _button("%s\n%s" % [_short(id), "SEALED" if spent else ("%d" % cost if cost > 0 else "free")], min_size, size)
	b.disabled = spent or short_of
	if a["selected"] == id:
		b.add_theme_color_override("font_color", Color(1, 0.95, 0.6))
		b.add_theme_color_override("font_disabled_color", Color(1, 0.95, 0.6))
		b.text = "▶ " + b.text
	b.pressed.connect(func() -> void:
		if from_drawer:
			_invoke(id)
		else:
			_report(battle.select_astra(a, id)))
	return b
