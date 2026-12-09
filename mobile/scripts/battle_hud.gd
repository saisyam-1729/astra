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
var split_button: Button
var choice_panel: PanelContainer
var _choice_id := ""
var _paint: DrawProxy
var dodge_l: Button
var dodge_r: Button
var tapas_bar: ProgressBar
var tapas_label: Label
var drawer: PanelContainer
var drawer_grid: GridContainer
var note: Label
var objective: Label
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

	_paint = DrawProxy.new()
	_paint.name = "HudPaint"
	_paint.painter = Callable(self, "_paint_hud")
	stage.add_child(_paint)

	objective = _label("", 20)
	objective.position = Vector2(0, 100)
	objective.add_theme_color_override("font_color", Color(1.0, 0.9, 0.6))
	stage.add_child(objective)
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

	split_button = _button("SPLIT INDRA  [Space]", Vector2(340, 72), 24)
	split_button.pressed.connect(func() -> void: battle.split_own_indra(battle.left))
	split_button.position = Vector2(1680 / 2.0 - 170 - 14, 384)
	split_button.visible = false
	stage.add_child(split_button)

	choice_panel = PanelContainer.new()
	choice_panel.visible = false
	choice_panel.position = Vector2(1680 / 2.0 - 380 - 14, 150)
	choice_panel.custom_minimum_size = Vector2(760, 0)
	stage.add_child(choice_panel)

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
	_paint.queue_redraw()
	_note_t = maxf(0.0, _note_t - delta)
	note.modulate.a = clampf(_note_t, 0.0, 1.0)
	var a := battle.left
	_sync_objective()
	tapas_bar.value = clampf(float(a["tapas"]), 0.0, 100.0)
	tapas_label.text = "TAPAS  %d" % int(a["tapas"])
	dodge_l.disabled = a["dodge_cd"] > 0.0 or a["horses_down"]
	dodge_r.disabled = dodge_l.disabled
	dodge_l.text = "◀" if a["dodge_cd"] <= 0.0 else "%.1f" % a["dodge_cd"]
	dodge_r.text = "▶" if a["dodge_cd"] <= 0.0 else "%.1f" % a["dodge_cd"]
	_sync_choice()
	pranam.visible = a["narayana"] > 0.0 and not a["bowed"] and a["alive"]
	if pranam.visible:
		pranam.modulate.a = 0.7 + 0.3 * sin(Time.get_ticks_msec() / 140.0)
	split_button.visible = battle.can_split_indra(a)
	# Counter highlights change as shafts fly, so refresh the buttons when that set changes.
	var counter := battle.off_quiver_counter(a)
	pill.visible = not counter.is_empty()
	if pill.visible:
		pill.text = "✦ INVOKE %s  (%d)" % [_short(counter["id"]).to_upper(), counter["cost"]]
	# Rebuild the astra buttons only when what they show changes.
	var sig := "%s|%s|%d|%s|%s" % [str(a["hotbar"]), a["selected"], int(a["tapas"]) / 5, str(battle.campaign_used), str(a["hotbar"].map(func(i: String) -> bool: return _counters_incoming(i)))]
	if sig != _sig or drawer_open != drawer.visible:
		_sig = sig
		_rebuild(a)


## Trial progress and active Dharma Yuddha rules sit under the Tapas bar.
func _sync_objective() -> void:
	var lines: PackedStringArray = []
	if battle.trial != null:
		for l in battle.trial.hud_lines():
			lines.append(str(l["text"]))
	if not battle.rules.is_empty():
		var names: PackedStringArray = []
		for id in battle.rules:
			names.append(str(Challenges.DHARMA_RULES.get(id, {}).get("name", id)))
		lines.append("DHARMA: " + " · ".join(names) + "   Sattva %d" % Challenges.sattva(battle.violations))
	objective.text = "\n".join(lines)


## A pending decision (Dharma-Sankata) shows as a two-button panel; the duel waits for the answer.
func _sync_choice() -> void:
	var cid := str(battle.choice.get("id", ""))
	if cid == _choice_id:
		return
	_choice_id = cid
	for c in choice_panel.get_children():
		choice_panel.remove_child(c)
		c.queue_free()
	choice_panel.visible = cid != ""
	if cid == "":
		return
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 12)
	box.add_child(_label(str(battle.choice["title"]), 34))
	var story := _label(str(battle.choice["text"]), 20)
	story.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	story.custom_minimum_size = Vector2(720, 0)
	box.add_child(story)
	for o in battle.choice["options"]:
		var oid: String = o["id"]
		var b := _button(str(o["label"]), Vector2(0, 92), 22)
		b.pressed.connect(func() -> void: battle.resolve_choice(oid))
		box.add_child(b)
	choice_panel.add_child(box)


## True when `id` would meet a shaft currently flying at the player.
func _counters_incoming(id: String) -> bool:
	for p in battle.incoming_for(battle.left):
		if p["owner"] == "right" and not p.get("phantom", false) and ClashResolver.counters_for(p["astra"]).has(id):
			return true
	return false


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
	var icon := BattleArt.medallion(id)
	if icon != null:
		b.icon = icon
		b.expand_icon = true
		b.icon_alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.add_theme_constant_override("icon_max_width", int(min_size.y * 0.8))
	if _counters_incoming(id):
		var sb := StyleBoxFlat.new()
		sb.bg_color = Color(0.05, 0.16, 0.18, 0.9)
		sb.set_border_width_all(4)
		sb.border_color = Color(0.4, 1.0, 0.9)
		sb.set_corner_radius_all(8)
		b.add_theme_stylebox_override("normal", sb)
		b.add_theme_stylebox_override("hover", sb)
		b.text += "
COUNTER"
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


const HP_W := 400.0
const STAGE_W := 1652.0
const STATUS_TAGS := [["burn", "BURN"], ["poison", "POISON"], ["stun", "ASLEEP"], ["blind", "BLIND"], ["veil", "VEILED"], ["shot_lock", "CHILLED"], ["narayana", "NARAYANA"]]


## Text centred on `cx` with its baseline at `y`, on a dark rounded plate and with a dark outline, so it
## reads over the brightest sky and the busiest fight. The plate fades with the text's alpha.
func _plate_text(ci: CanvasItem, font: Font, cx: float, y: float, text: String, size: int, col: Color) -> void:
	var w := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, size).x
	var h := float(size) * 1.5
	var plate := StyleBoxFlat.new()
	plate.bg_color = Color(0.05, 0.02, 0.03, 0.62 * col.a)
	plate.set_corner_radius_all(int(h / 2.0))
	ci.draw_style_box(plate, Rect2(cx - w / 2.0 - h * 0.6, y - float(size) * 1.08, w + h * 1.2, h))
	ci.draw_string_outline(font, Vector2(cx - w / 2.0 - 4.0, y), text, HORIZONTAL_ALIGNMENT_CENTER, w + 8.0, size, maxi(4, size / 5), Color(0, 0, 0, col.a))
	ci.draw_string(font, Vector2(cx - w / 2.0 - 4.0, y), text, HORIZONTAL_ALIGNMENT_CENTER, w + 8.0, size, col)


## Screen-locked HUD art: HP bars, warrior name plates, horse / chariot / status pips, the wind
## gauge, gust warning, banners and focus text. Lives here so BattleFx's zoom never moves it.
func _paint_hud(ci: CanvasItem) -> void:
	if battle == null:
		return
	var font := ThemeDB.fallback_font
	for a in [battle.left, battle.right]:
		var mine: bool = a["side"] == "left"
		var bx := 0.0 if mine else STAGE_W - HP_W
		var frac := clampf(float(a["hp"]) / float(a["max_hp"]), 0.0, 1.0)
		ci.draw_rect(Rect2(bx - 2, 22, HP_W + 4, 20), Color(0.05, 0.02, 0.04, 0.8))
		var col := Color(0.85, 0.3, 0.25).lerp(Color(0.95, 0.75, 0.3), 1.0 - frac) if frac < 0.34 else Color(0.85, 0.3, 0.25)
		ci.draw_rect(Rect2(bx, 24, HP_W * frac, 16), col)
		ci.draw_rect(Rect2(bx - 2, 22, HP_W + 4, 20), Color(0.83, 0.69, 0.22, 0.7), false, 1.5)
		var align := HORIZONTAL_ALIGNMENT_LEFT if mine else HORIZONTAL_ALIGNMENT_RIGHT
		ci.draw_string(font, Vector2(bx, 16), str(a["name"]).to_upper(), align, HP_W, 16, GOLD)
		# Pips: horses, chariot, and any status that is running.
		var px := bx if mine else bx + HP_W
		var dir := 1.0 if mine else -1.0
		var pip := func(at: float, ok: float, c: Color) -> void:
			var r := Rect2(px + dir * at - (0.0 if mine else 14.0), 46, 14, 6)
			ci.draw_rect(r, Color(0, 0, 0, 0.6))
			ci.draw_rect(Rect2(r.position, Vector2(14.0 * clampf(ok, 0.0, 1.0), 6)), c)
		pip.call(0.0, 0.0 if a["horses_down"] else float(a["horse_hp"]) / Structures.HORSE_HP, Color(0.8, 0.6, 0.4))
		pip.call(20.0, 0.0 if a["wrecked"] else float(a["chariot_hp"]) / Structures.CHARIOT_HP, Color(0.7, 0.7, 0.8))
		var tags: Array = []
		for st in STATUS_TAGS:
			if a[st[0]] > 0.0:
				tags.append(st[1])
		if a["bowed"]:
			tags.append("BOWED")
		if not tags.is_empty():
			ci.draw_string(font, Vector2(bx, 66) if mine else Vector2(bx, 66), "  ".join(tags), align, HP_W, 14, Color(1.0, 0.85, 0.5))
	var cx := STAGE_W / 2.0
	var plate := StyleBoxFlat.new()
	plate.bg_color = Color(0.05, 0.02, 0.03, 0.55)
	plate.set_corner_radius_all(12)
	ci.draw_style_box(plate, Rect2(cx - 84, 2, 168, 42))
	ci.draw_string_outline(font, Vector2(cx - 80, 22), "WIND %+d" % roundi(battle.wind), HORIZONTAL_ALIGNMENT_CENTER, 160, 18, 4, Color(0, 0, 0, 0.9))
	ci.draw_string(font, Vector2(cx - 80, 22), "WIND %+d" % roundi(battle.wind), HORIZONTAL_ALIGNMENT_CENTER, 160, 18, GOLD)
	ci.draw_line(Vector2(cx - 60, 34), Vector2(cx + 60, 34), Color(1, 1, 1, 0.15), 3.0, true)
	ci.draw_line(Vector2(cx, 34), Vector2(cx + clampf(battle.wind * 0.6, -60.0, 60.0), 34), Color(0.9, 0.85, 0.7), 5.0, true)
	if battle.mech != null:
		var ly := 60.0
		for ln in battle.mech.hud_lines():
			ci.draw_rect(Rect2(cx - 130, ly, 260, 12), Color(0, 0, 0, 0.6))
			ci.draw_rect(Rect2(cx - 130, ly, 260.0 * clampf(float(ln["frac"]), 0.0, 1.0), 12), ln["color"])
			ci.draw_string(font, Vector2(cx - 130, ly + 30), str(ln["text"]), HORIZONTAL_ALIGNMENT_CENTER, 260, 15, GOLD)
			ly += 42.0
	if battle.gust_warn > 0.0:
		var blink := 0.6 + 0.4 * sin(Time.get_ticks_msec() / 80.0)
		_plate_text(ci, font, cx, 90, ">>> GUST COMING <<<" if battle.gust_next > 0.0 else "<<< GUST COMING >>>", 18, Color(1, 0.85, 0.5, blink))
	if battle.banner_t > 0.0:
		var k := clampf(battle.banner_t, 0.0, 1.0)
		_plate_text(ci, font, cx, 330, battle.banner, 32, Color(1, 0.93, 0.7, k))
	if battle.sim_scale < 0.9:
		_plate_text(ci, font, cx, 376, "F O C U S", 16, Color(0.8, 0.9, 1.0))
	if battle.over:
		_plate_text(ci, font, cx, 420, "Tap or press R to fight again", 20, GOLD)
