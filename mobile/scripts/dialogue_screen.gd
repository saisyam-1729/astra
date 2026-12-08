class_name DialogueScreen
extends Control
## Skippable two-line exchange before a boss fight. Tap anywhere to advance; "Skip" ends it at once.

signal finished

var lines: Array = []
var index := 0
var _name_label: Label
var _text_label: Label
var _portrait: TextureRect
var done := false


func show_lines(chapter_lines: Array, chapter_title: String) -> void:
	lines = chapter_lines
	index = 0
	UiKit.backdrop(self)
	_portrait = TextureRect.new()
	_portrait.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_portrait.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	_portrait.position = Vector2(60, 120)
	_portrait.size = Vector2(380, 480)
	_portrait.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_portrait)
	var title := UiKit.label(chapter_title, 28, UiKit.DIM)
	title.position = Vector2(60, 40)
	title.custom_minimum_size = Vector2(900, 0)  # without a width, word-wrap stacks the text one letter per line
	add_child(title)
	_name_label = UiKit.label("", 36)
	_name_label.position = Vector2(480, 200)
	_name_label.custom_minimum_size = Vector2(1100, 0)
	add_child(_name_label)
	_text_label = UiKit.label("", 30, Color(0.96, 0.93, 0.85))
	_text_label.position = Vector2(480, 270)
	_text_label.custom_minimum_size = Vector2(1100, 0)
	add_child(_text_label)
	var hint := UiKit.label("tap to continue", 20, UiKit.DIM)
	hint.position = Vector2(480, 560)
	hint.custom_minimum_size = Vector2(400, 0)
	add_child(hint)
	var skip := UiKit.button("Skip", skip_all, 22, Vector2(160, 64))
	skip.position = Vector2(1480, 40)
	add_child(skip)
	_show()


func _show() -> void:
	if index >= lines.size():
		skip_all()
		return
	var l: Array = lines[index]
	_name_label.text = str(l[1]).to_upper()
	_text_label.text = str(l[2])
	var path := "res://assets/portraits/%s_front.webp" % l[0]
	_portrait.texture = load(path) if ResourceLoader.exists(path) else null


func advance() -> void:
	index += 1
	_show()


func skip_all() -> void:
	if done:
		return
	done = true
	finished.emit()


func _gui_input(event: InputEvent) -> void:
	if (event is InputEventMouseButton and event.pressed) or (event is InputEventScreenTouch and event.pressed):
		advance()
