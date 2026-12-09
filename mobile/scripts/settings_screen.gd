class_name SettingsScreen
extends Control
## Sound, motion, mantra cut-in and answer-assist options, saved to the profile file.

signal back

const VOLUMES := [0.2, 0.4, 0.6, 0.8, 1.0]

var _rows: VBoxContainer


func _ready() -> void:
	UiKit.backdrop(self)
	var v := UiKit.page(self, 60)
	v.add_child(UiKit.label("Settings", 48))
	_rows = VBoxContainer.new()
	_rows.add_theme_constant_override("separation", 12)
	v.add_child(_rows)
	v.add_child(UiKit.button("‹ Back", func() -> void: back.emit(), 24, Vector2(0, 80)))
	_refresh()


static func settings() -> Dictionary:
	return UiKit.autoload("ProfileStore").settings


## Flips a boolean option and applies it. Returns the new value.
static func toggle(key: String) -> bool:
	var s := settings()
	s[key] = not bool(s.get(key, false))
	_apply()
	return s[key]


## Steps the master volume to the next preset (wrapping). Returns the new volume.
static func cycle_volume() -> float:
	var s := settings()
	var cur := float(s.get("volume", 0.8))
	var idx := 0
	for i in range(VOLUMES.size()):
		if absf(VOLUMES[i] - cur) < 0.05:
			idx = i
			break
	s["volume"] = VOLUMES[(idx + 1) % VOLUMES.size()]
	_apply()
	return s["volume"]


static func _apply() -> void:
	UiKit.autoload("AudioManager").apply_settings()
	UiKit.autoload("ProfileStore").save()


func _quality_label() -> String:
	var s := Quality.setting()
	return "Auto (%s)" % Quality.PRESETS[Quality.auto_level]["label"] if s == "auto" else str(Quality.PRESETS[s]["label"])


func _refresh() -> void:
	for c in _rows.get_children():
		_rows.remove_child(c)
		c.queue_free()
	var s := settings()
	_rows.add_child(UiKit.button("Sound: %s" % ("muted" if s["muted"] else "on"), func() -> void:
		toggle("muted")
		_refresh(), 24, Vector2(0, 76)))
	_rows.add_child(UiKit.button("Volume: %d%%" % roundi(float(s["volume"]) * 100.0), func() -> void:
		cycle_volume()
		_refresh(), 24, Vector2(0, 76)))
	_rows.add_child(UiKit.button("Skip mantra cut-ins: %s" % ("on" if s["skipMantras"] else "off"), func() -> void:
		toggle("skipMantras")
		_refresh(), 24, Vector2(0, 76)))
	_rows.add_child(UiKit.button("Reduced motion & haptics: %s" % ("on" if s["reducedMotion"] else "off"), func() -> void:
		toggle("reducedMotion")
		_refresh(), 24, Vector2(0, 76)))
	_rows.add_child(UiKit.button("Graphics: %s" % _quality_label(), func() -> void:
		Quality.cycle_setting(get_tree())
		UiKit.autoload("ProfileStore").save()
		_refresh(), 24, Vector2(0, 76)))
	_rows.add_child(UiKit.button("Game speed: %s" % str(s.get("gameSpeed", "normal")), func() -> void:
		var order := ["slow", "normal", "fast"]
		s["gameSpeed"] = order[(order.find(str(s.get("gameSpeed", "normal"))) + 1) % order.size()]
		UiKit.autoload("ProfileStore").save()
		_refresh(), 24, Vector2(0, 76)))
	_rows.add_child(UiKit.button("Opponent AI: %s" % ("learned" if s["learnedAi"] else "classic"), func() -> void:
		toggle("learnedAi")
		_refresh(), 24, Vector2(0, 76)))
	_rows.add_child(UiKit.button("Auto-answer when choosing a counter: %s" % ("on" if s["autoAnswer"] else "off"), func() -> void:
		toggle("autoAnswer")
		_refresh(), 24, Vector2(0, 76)))
