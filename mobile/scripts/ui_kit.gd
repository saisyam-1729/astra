class_name UiKit
extends RefCounted
## Small helpers so the code-built screens share one look: dark backdrop, gold labels, thumb-sized buttons.

const GOLD := Color(0.96, 0.84, 0.5)
const DIM := Color(0.72, 0.68, 0.6)


static var _display: Font


## Cinzel, the display face for headings and astra names (Latin only; Devanagari falls back to the
## system's Noto face through the default font's fallback chain).
## Bundled Noto fonts behind every UI font, for the HUD symbols and the Devanagari mantras. Phones
## usually have system fonts for these; browsers give the engine none.
const FALLBACK_FONTS := ["res://assets/fonts/NotoSansSymbols2-Regular.ttf", "res://assets/fonts/NotoSansDevanagari-Regular.ttf"]
const UI_FONTS := [
	"res://assets/fonts/inter-latin-500-normal.woff2", "res://assets/fonts/inter-latin-600-normal.woff2",
	"res://assets/fonts/cinzel-latin-600-normal.woff2", "res://assets/fonts/cinzel-latin-700-normal.woff2",
]


static func install_font_fallbacks() -> void:
	var extra: Array[Font] = []
	for path in FALLBACK_FONTS:
		var f := load(path) as Font
		if f != null:
			extra.append(f)
	var targets: Array = [ThemeDB.fallback_font]
	for path in UI_FONTS:
		targets.append(load(path))
	for t in targets:
		var font := t as Font
		if font == null:
			continue
		var list: Array[Font] = font.fallbacks.duplicate()
		for f in extra:
			if not list.has(f):
				list.append(f)
		font.fallbacks = list


static func display_font() -> Font:
	if _display == null:
		_display = load("res://assets/fonts/cinzel-latin-700-normal.woff2")
	return _display


## An autoload by name (works before the screen is inside the tree, e.g. in headless tests).
static func autoload(autoload_name: String) -> Node:
	return (Engine.get_main_loop() as SceneTree).root.get_node(autoload_name)


static func backdrop(parent: Control) -> void:
	var bg := ColorRect.new()
	bg.color = Color(0.07, 0.04, 0.1)
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(bg)


static func label(text: String, size := 22, color := GOLD) -> Label:
	var l := Label.new()
	l.text = text
	if DisplayServer.is_touchscreen_available():
		size = maxi(size, 20)
	l.add_theme_font_size_override("font_size", size)
	if size >= 26:
		l.add_theme_font_override("font", display_font())
	l.add_theme_color_override("font_color", color)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return l


static func button(text: String, callback: Callable, size := 22, min_size := Vector2(0, 72)) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = min_size
	b.add_theme_font_size_override("font_size", size)
	b.focus_mode = Control.FOCUS_NONE
	b.pressed.connect(callback)
	return b


## A full-rect margin + vbox to lay a screen out in.
static func page(parent: Control, margin := 40) -> VBoxContainer:
	var m := MarginContainer.new()
	m.set_anchors_preset(Control.PRESET_FULL_RECT)
	for side in ["left", "right", "top", "bottom"]:
		m.add_theme_constant_override("margin_" + side, margin)
	parent.add_child(m)
	var v := VBoxContainer.new()
	v.add_theme_constant_override("separation", 14)
	m.add_child(v)
	return v
