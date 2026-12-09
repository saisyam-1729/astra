extends Node
## Crash breadcrumbs and an on-screen error report, for devices where no debugger is attached.
##
## * mark(stage) records the step the game is on in user://crash_trail.json, written immediately, so
##   a native crash (which no script can catch) still leaves "it died after <stage>" behind.
## * A Logger captures every engine / script / shader error and shows the newest one as a red banner.
## * On the next launch after a crash, a report with the last stage, the captured errors and the device
##   is shown; tap Copy to put it on the clipboard, or screenshot it.

const PATH := "user://crash_trail.json"
const MAX_ERRORS := 14

var stage := "boot"
var clean := false
var errors: Array = []
var previous: Dictionary = {}  # the report from the run that died, if any
var _mutex := Mutex.new()
var _logger: TrailLogger
var _layer: CanvasLayer
var _banner: Button
var _shown_count := 0
var _last_mark_ms := 0
var _dirty := false
var _flush_t := 0.0
var _capturing := false


class TrailLogger extends Logger:
	var owner_node: Node

	func _log_error(function: String, file: String, line: int, code: String, rationale: String, _editor_notify: bool, error_type: int, _backtraces: Array[ScriptBacktrace]) -> void:
		if error_type == Logger.ERROR_TYPE_WARNING:
			return
		var msg := rationale if rationale != "" else code
		owner_node.call("_capture", "%s:%d  %s  [%s]" % [file.get_file(), line, msg.substr(0, 220), function])

	func _log_message(_message: String, _error: bool) -> void:
		pass


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_load_previous()
	_logger = TrailLogger.new()
	_logger.owner_node = self
	OS.add_logger(_logger)
	stage = "boot"
	clean = false
	_write()
	call_deferred("_build_ui")


func _load_previous() -> void:
	# A browser tab closes without telling the engine, so every visit would look like a crash.
	if OS.has_feature("web") or not FileAccess.file_exists(PATH):
		return
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(PATH))
	if typeof(parsed) == TYPE_DICTIONARY and not bool(parsed.get("clean", true)):
		previous = parsed


func device_line() -> String:
	var adapter := RenderingServer.get_video_adapter_name()
	return "%s  ·  %s  ·  %s  ·  %s  ·  Godot %s  ·  %s %s" % [BuildInfo.text(), OS.get_model_name(), adapter, RenderingServer.get_current_rendering_method(), Engine.get_version_info()["string"], OS.get_name(), OS.get_version()]


## Record the step the game has reached. Cheap enough for a handful of calls per second.
func mark(new_stage: String) -> void:
	stage = new_stage
	clean = false
	_write()


func _capture(text: String) -> void:
	if _capturing:
		return  # an error raised while recording an error: drop it rather than recurse
	_capturing = true
	_mutex.lock()
	if errors.size() < MAX_ERRORS and not errors.has(text):
		errors.append(text)
		_dirty = true
	_mutex.unlock()
	_capturing = false


func _write() -> void:
	_mutex.lock()
	var data := {"stage": stage, "clean": clean, "errors": errors.duplicate(), "device": device_line(), "time": Time.get_datetime_string_from_system()}
	_mutex.unlock()
	var f := FileAccess.open(PATH, FileAccess.WRITE)
	if f != null:
		f.store_string(JSON.stringify(data))
		f.flush()


func _notification(what: int) -> void:
	match what:
		NOTIFICATION_APPLICATION_PAUSED, NOTIFICATION_WM_CLOSE_REQUEST, NOTIFICATION_APPLICATION_FOCUS_OUT:
			clean = true
			_write()
		NOTIFICATION_APPLICATION_RESUMED, NOTIFICATION_APPLICATION_FOCUS_IN:
			clean = false
			_write()


# --- On-screen report ------------------------------------------------------------------------------------

func report_text(data: Dictionary) -> String:
	var lines: PackedStringArray = []
	lines.append("ASTRA ended unexpectedly last time.")
	lines.append("Last step reached:  %s" % str(data.get("stage", "?")))
	lines.append("Time: %s" % str(data.get("time", "?")))
	lines.append(str(data.get("device", "")))
	var errs: Array = data.get("errors", [])
	lines.append("")
	lines.append("Errors captured (%d):" % errs.size())
	for e in errs:
		lines.append("• " + str(e))
	if errs.is_empty():
		lines.append("(none - a native crash is likely; the last step above is where it stopped)")
	return "\n".join(lines)


func _build_ui() -> void:
	_layer = CanvasLayer.new()
	_layer.layer = 128
	add_child(_layer)
	if not previous.is_empty():
		_show_report(previous)
	_banner = Button.new()
	_banner.visible = false
	_banner.add_theme_font_size_override("font_size", 16)
	_banner.add_theme_color_override("font_color", Color(1, 0.85, 0.85))
	_banner.add_theme_stylebox_override("normal", _flat(Color(0.35, 0.05, 0.05, 0.92)))
	_banner.add_theme_stylebox_override("pressed", _flat(Color(0.35, 0.05, 0.05, 0.92)))
	_banner.add_theme_stylebox_override("hover", _flat(Color(0.35, 0.05, 0.05, 0.92)))
	_banner.alignment = HORIZONTAL_ALIGNMENT_LEFT
	_banner.clip_text = true
	_banner.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	_banner.offset_top = -56
	_banner.pressed.connect(func() -> void: _banner.visible = false)
	_layer.add_child(_banner)


func _flat(c: Color) -> StyleBoxFlat:
	var s := StyleBoxFlat.new()
	s.bg_color = c
	s.content_margin_left = 12
	s.content_margin_right = 12
	return s


func _process(delta: float) -> void:
	_flush_t += delta
	if _dirty and _flush_t >= 0.5:
		_flush_t = 0.0
		_dirty = false
		_write()
	if _banner == null:
		return
	_mutex.lock()
	var n := errors.size()
	var newest: String = errors[n - 1] if n > 0 else ""
	_mutex.unlock()
	if n != _shown_count:
		_shown_count = n
		_banner.text = "ERROR %d  ·  %s   (tap to hide)" % [n, newest]
		_banner.visible = true


func _show_report(data: Dictionary) -> void:
	var panel := PanelContainer.new()
	panel.set_anchors_preset(Control.PRESET_FULL_RECT)
	panel.add_theme_stylebox_override("panel", _flat(Color(0.05, 0.03, 0.08, 0.97)))
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 12)
	panel.add_child(v)
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	v.add_child(scroll)
	var label := Label.new()
	label.text = report_text(data)
	label.autowrap_mode = TextServer.AUTOWRAP_ARBITRARY
	label.custom_minimum_size = Vector2(900, 0)
	label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	label.add_theme_font_size_override("font_size", 20)
	scroll.add_child(label)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 16)
	v.add_child(row)
	var copy := Button.new()
	copy.text = "Copy report"
	copy.custom_minimum_size = Vector2(240, 64)
	copy.pressed.connect(func() -> void: DisplayServer.clipboard_set(label.text))
	row.add_child(copy)
	var close := Button.new()
	close.text = "Continue"
	close.custom_minimum_size = Vector2(240, 64)
	close.pressed.connect(func() -> void: panel.queue_free())
	row.add_child(close)
	_layer.add_child(panel)
