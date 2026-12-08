class_name MantraCutIn
extends CanvasLayer
## Skippable mantra cut-in shown before a divine astra flies. Starts in Side View (concentration),
## then flares to Front View (eyes ablaze, divine mandala, bloom) at the clip's `cutMs`.
## Plays the mantra clip, shows warrior, astra and the mantra text, and ends with `finished`
## when the clip's duration passes or the player taps to skip. Time is advanced with
## advance(delta) so it can be driven (and tested) without a scene tree.
##
## Portraits: res://assets/portraits/<warrior>_side.webp and _front.webp are used when present
## (approach.md 10.4); otherwise the painted head from the warrior's rig atlas is cropped.

signal finished

const PORTRAIT_ROOT := "res://assets/portraits/"
const DEFAULT_DURATION := 2.4
const SUPREME_DURATION := 3.2

var astra_id := ""
var warrior := ""
var rig := ""
var duration := DEFAULT_DURATION
var cut_time := 1.2
var time := 0.0
var front := false
var done := false
var skipped := false
var accent := Color(1.0, 0.8, 0.4)
var glow := Color(1.0, 0.95, 0.7)

var _stage: Control
var _top: Control
var _portrait: Sprite2D
var _title: Label
var _name_label: Label
var _mantra_label: Label
var _deva_label: Label
var _flash := 0.0
var _front_tex: Texture2D
var _side_tex: Texture2D
var _head_rect := Rect2()
var _skip_button: Button


static func _gd() -> Node:
	return (Engine.get_main_loop() as SceneTree).root.get_node("GameData")


static func _audio() -> Node:
	return (Engine.get_main_loop() as SceneTree).root.get_node("AudioManager")


## Duration (s) of the cut-in for an astra: the clip length, else a default by rank.
static func duration_for(id: String) -> float:
	var gd := _gd()
	var m: Dictionary = gd.mantras.get(id, {})
	if m.has("durationMs"):
		return float(m["durationMs"]) / 1000.0
	return SUPREME_DURATION if gd.is_supreme(id) else DEFAULT_DURATION


## Seconds into the cut-in at which the view flips from side to front.
static func cut_for(id: String) -> float:
	var gd := _gd()
	var ms := int(gd.mantras.get(id, {}).get("cutMs", 0))
	return float(ms) / 1000.0 if ms > 0 else duration_for(id) * 0.5


## Path of a dedicated portrait for this warrior and view, or "" to use the rig head.
static func portrait_path(warrior_id: String, view: String) -> String:
	var path := "%s%s_%s.webp" % [PORTRAIT_ROOT, warrior_id, view]
	return path if ResourceLoader.exists(path) else ""


func setup(archer: Dictionary, astra: String, play_audio := true) -> void:
	var gd := _gd()
	astra_id = astra
	warrior = archer["warrior"]
	rig = archer["rig"]
	duration = duration_for(astra)
	cut_time = cut_for(astra)
	var def: Dictionary = gd.astras[astra]
	accent = Color(str(def.get("color", "#ffcc66")))
	glow = Color(str(def.get("glow", "#fff2b0")))
	layer = 20
	_stage = Control.new()
	_stage.set_anchors_preset(Control.PRESET_FULL_RECT)
	_stage.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_stage.draw.connect(_draw_stage)
	add_child(_stage)
	_load_portrait(gd)
	_portrait = Sprite2D.new()
	_portrait.position = Vector2(560.0, 360.0)
	_portrait.texture = _side_tex
	if _head_rect.size.x > 0.0:
		_portrait.region_enabled = true
		_portrait.region_rect = _head_rect
	_portrait.scale = Vector2.ONE * (340.0 / maxf(1.0, _portrait_height()))
	add_child(_portrait)
	_portrait.modulate = Color(0.7, 0.72, 0.95)
	_top = Control.new()
	_top.set_anchors_preset(Control.PRESET_FULL_RECT)
	_top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_top.draw.connect(_draw_top)
	add_child(_top)
	_name_label = _make_label(str(archer["name"]).to_upper(), 30, Vector2(860, 150), UiKit.DIM)
	_title = _make_label(str(def["callout"]), 72, Vector2(860, 200), accent)
	var mantra: Dictionary = def.get("mantra", {})
	_deva_label = _make_label(str(mantra.get("devanagari", "")), 30, Vector2(860, 320), glow)
	_mantra_label = _make_label(str(mantra.get("text", "")), 22, Vector2(860, 470), UiKit.DIM)
	_skip_button = Button.new()
	_skip_button.flat = true
	_skip_button.set_anchors_preset(Control.PRESET_FULL_RECT)
	_skip_button.focus_mode = Control.FOCUS_NONE
	_skip_button.pressed.connect(skip)
	add_child(_skip_button)
	var hint := _make_label("tap to skip", 18, Vector2(1680 - 200, 720 - 50), UiKit.DIM)
	hint.custom_minimum_size = Vector2(160, 0)
	if play_audio:
		_audio().play_mantra(astra, warrior)


func _make_label(text: String, size: int, pos: Vector2, color: Color) -> Label:
	var l := Label.new()
	l.text = text
	l.position = pos
	l.custom_minimum_size = Vector2(760, 0)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.add_theme_font_size_override("font_size", size)
	if size >= 60:
		l.add_theme_font_override("font", UiKit.display_font())
	l.add_theme_color_override("font_color", color)
	l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.85))
	l.add_theme_constant_override("outline_size", 8)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(l)
	return l


func _load_portrait(gd: Node) -> void:
	var side := portrait_path(warrior, "side")
	var fr := portrait_path(warrior, "front")
	if side != "" and fr != "":
		_side_tex = load(side)
		_front_tex = load(fr)
		return
	var key: String = WarriorRig.rig_key_of(rig)
	var atlas := "res://assets/sprites/%s-rig.webp" % key
	if gd.rig_parts.has(key) and ResourceLoader.exists(atlas):
		_side_tex = load(atlas)
		_front_tex = _side_tex
		var h: Dictionary = gd.rig_parts[key]["head"]
		_head_rect = Rect2(h["x"], h["y"], h["w"], h["h"])


func _portrait_height() -> float:
	if _head_rect.size.y > 0.0:
		return _head_rect.size.y
	return float(_side_tex.get_height()) if _side_tex != null else 340.0


func progress() -> float:
	return clampf(time / maxf(duration, 0.01), 0.0, 1.0)


## Advances the cut-in by `dt` seconds of real time.
func advance(dt: float) -> void:
	if done:
		return
	time += dt
	if not front and time >= cut_time:
		front = true
		_flash = 1.0
		if _front_tex != null:
			_portrait.texture = _front_tex
		_flare()
	_flash = move_toward(_flash, 0.0, dt * 3.0)
	if _portrait != null:
		var breathe := 1.0 + sin(time * 2.0) * 0.012
		var base := 340.0 / maxf(1.0, _portrait_height())
		var pop := (1.0 + 0.16 * (1.0 - _flash if front else 0.0)) if front else 1.0
		_portrait.scale = Vector2.ONE * base * breathe * (pop + _flash * 0.06)
		if front:
			# Values above 1 push the portrait into the glow environment's bloom.
			_portrait.modulate = Color(1.0 + 0.5 + _flash * 1.2, 1.0 + 0.35 + _flash, 1.0 + 0.2 + _flash * 0.8)
	if _stage != null:
		_stage.queue_redraw()
		_top.queue_redraw()
	if time >= duration:
		_finish()


func _flare() -> void:
	if _title != null:
		_title.add_theme_font_size_override("font_size", 84)


func skip() -> void:
	if done:
		return
	skipped = true
	_finish()


func _finish() -> void:
	if done:
		return
	done = true
	_audio().stop_mantra()
	finished.emit()


func _process(delta: float) -> void:
	advance(delta)


func _draw_stage() -> void:
	var s := _stage
	var fade := clampf(time / 0.18, 0.0, 1.0) * clampf((duration - time) / 0.2 + 0.0, 0.0, 1.0)
	s.draw_rect(Rect2(0, 0, 1680, 720), Color(0.02, 0.01, 0.04, 0.86 * fade))
	s.draw_rect(Rect2(0, 96, 1680, 3), Color(accent.r, accent.g, accent.b, 0.6 * fade))
	s.draw_rect(Rect2(0, 624, 1680, 3), Color(accent.r, accent.g, accent.b, 0.6 * fade))
	var c := Vector2(560, 360)
	if front:
		# Divine mandala: counter-rotating petal rings behind the face.
		var t := time
		for ring in range(3):
			var r := 230.0 + ring * 54.0
			var petals := 8 + ring * 4
			var spin := t * (0.35 if ring % 2 == 0 else -0.5)
			for i in range(petals):
				var a := spin + TAU * i / petals
				var tip := c + Vector2(cos(a), sin(a)) * (r + 26.0)
				var l := c + Vector2(cos(a - 0.12), sin(a - 0.12)) * r
				var rr := c + Vector2(cos(a + 0.12), sin(a + 0.12)) * r
				s.draw_colored_polygon(PackedVector2Array([l, tip, rr]), Color(accent.r * 1.4, accent.g * 1.4, accent.b * 1.4, 0.10 * fade))
			s.draw_arc(c, r, 0.0, TAU, 64, Color(glow.r, glow.g, glow.b, 0.5 * fade), 2.0)
	else:
		# Side view: a still, concentrating halo.
		s.draw_arc(c, 250.0 + sin(time * 3.0) * 4.0, 0.0, TAU, 64, Color(accent.r, accent.g, accent.b, 0.25 * fade), 3.0)
	# Progress line.
	s.draw_rect(Rect2(0, 716, 1680.0 * progress(), 4), Color(accent.r, accent.g, accent.b, 0.9))


## Drawn above the portrait: the flaring eye and the white flash of the cut to Front View.
func _draw_top() -> void:
	if not front:
		return
	var k := 340.0 / maxf(1.0, _portrait_height())
	var size := _head_rect.size if _head_rect.size.x > 0.0 else Vector2(138, 222)
	var top_left := Vector2(560, 360) - size * k * 0.5
	var eye := top_left + Vector2(size.x * 0.86, size.y * 0.46) * k
	var fade := clampf((duration - time) / 0.2, 0.0, 1.0)
	_top.draw_circle(eye, 9.0 + _flash * 26.0, Color(2.0, 1.7, 0.9, 0.9 * fade))
	_top.draw_circle(eye, 4.0, Color(3.0, 3.0, 2.5, fade))
	if _flash > 0.0:
		_top.draw_rect(Rect2(0, 0, 1680, 720), Color(1.4, 1.3, 1.1, _flash * 0.5 * fade))
