class_name SealRow
extends HBoxContainer
## The six Supreme Seals as glowing medallions. A spent seal has crumbled into bhasma (ash);
## those listed in `newly_spent` dissolve in front of the player when the row appears.

const SEAL_SIZE := 64.0

var cells: Dictionary = {}  # astra id -> ColorRect


## `used` is a campaign-used dictionary and `warrior_id` the player warrior. Returns seals left.
func show_seals(used: Dictionary, warrior_id: String, newly_spent: Array = []) -> int:
	add_theme_constant_override("separation", 12)
	for c in get_children():
		remove_child(c)
		c.queue_free()
	cells = {}
	var shader: Shader = load("res://shaders/bhasma_seal.gdshader")
	var preserved := 0
	for id in Progression.SEALS:
		var spent := Progression.seal_spent(used, warrior_id, id)
		var cell := ColorRect.new()
		cell.custom_minimum_size = Vector2(SEAL_SIZE, SEAL_SIZE)
		cell.color = Color(1, 1, 1, 1)
		var mat := ShaderMaterial.new()
		mat.shader = shader
		var fresh := newly_spent.has(id)
		mat.set_shader_parameter("progress", 1.0 if (spent and not fresh) else 0.0)
		cell.material = mat
		cell.tooltip_text = str(Ballistics.astra_def(id)["name"])
		add_child(cell)
		cells[id] = cell
		if not spent:
			preserved += 1
		elif fresh:
			cell.set_meta("dissolve", true)
	return preserved


## Starts the crumble of every freshly spent seal (call once the row is on screen).
func play_dissolves() -> void:
	for id in cells:
		var cell: ColorRect = cells[id]
		if not cell.has_meta("dissolve"):
			continue
		var mat: ShaderMaterial = cell.material
		var tw := create_tween()
		tw.tween_interval(0.6)
		tw.tween_method(func(v: float) -> void: mat.set_shader_parameter("progress", v), 0.0, 1.0, 1.6)
