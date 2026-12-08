class_name ChariotRig
extends Node2D
## Chariot with a sprung chassis, inertial wheels and a wind-driven flag (port of rigs.ts).
## Chassis height and pitch are damped springs kicked by hits and by loosing a shaft.

const FRAME_W := 2752.0
const FRAME_H := 1536.0
const WIDTH := 340.0
const HEIGHT := WIDTH / 2.0
const WHEELS := [{"cx": 1110.0, "cy": 1207.0, "r": 268.0}, {"cx": 1907.0, "cy": 1241.0, "r": 227.0}]
const FLAG := {"x0": 430.0, "y0": 150.0, "x1": 1042.0, "y1": 470.0}
const CRACKS := [
	[[-0.3, 0.3], [-0.22, 0.42], [-0.28, 0.5], [-0.2, 0.62]],
	[[0.2, 0.28], [0.12, 0.4], [0.18, 0.52], [0.08, 0.6]],
	[[-0.05, 0.22], [0.02, 0.34], [-0.06, 0.45]],
	[[0.34, 0.4], [0.26, 0.5], [0.3, 0.6]],
	[[-0.38, 0.45], [-0.3, 0.55], [-0.36, 0.66]],
]

var bounce := 0.0
var bounce_v := 0.0
var tilt := 0.0
var tilt_v := 0.0
var spin := 0.0
var spin_v := 0.0
var cracks_shown := 0
var ready_ok := false

var _chassis: Node2D
var _body: Sprite2D
var _flag: Sprite2D
var _wheels: Array = []
var _last_hp := -1.0
var _last_recoil := 0.0
var _last_x := 0.0
var _hit_mat: ShaderMaterial
var _flag_mat: ShaderMaterial
var _crack_node: Node2D
var _crack_frac := 2.0
var _t := 0.0
var _pivot := Vector2.ZERO
var _top := 0.0


func _load_lit_texture(base_name: String) -> Texture2D:
	var diff_path := "res://assets/sprites/%s.webp" % base_name
	var diff: Texture2D = load(diff_path)
	var norm_path := "res://assets/sprites/%s-normal.webp" % base_name
	var spec_path := "res://assets/sprites/%s-spec.webp" % base_name
	if not ResourceLoader.exists(norm_path):
		return diff
	var ct := CanvasTexture.new()
	ct.diffuse_texture = diff
	ct.normal_texture = load(norm_path)
	if ResourceLoader.exists(spec_path):
		ct.specular_texture = load(spec_path)
		ct.specular_shininess = 0.6
		ct.specular_color = Color(1.0, 0.88, 0.62, 1.0)
	return ct


func setup() -> bool:
	if not ResourceLoader.exists("res://assets/sprites/chariot-body.webp"):
		return false
	var k := WIDTH / FRAME_W
	var ky := HEIGHT / FRAME_H
	_top = -HEIGHT * 0.4  # relative to the archer's y
	_pivot = Vector2(0.0, _top + 1200.0 * ky)
	_chassis = Node2D.new()
	_chassis.name = "Chassis"
	add_child(_chassis)
	_hit_mat = ShaderMaterial.new()
	_hit_mat.shader = load("res://shaders/hit_flash.gdshader")
	_body = Sprite2D.new()
	_body.name = "Body"
	_body.texture = _load_lit_texture("chariot-body")
	_body.centered = false
	_body.position = Vector2(-WIDTH / 2.0, _top) - _pivot
	_body.scale = Vector2(WIDTH / _body.texture.get_width(), HEIGHT / _body.texture.get_height())
	_body.material = _hit_mat
	_chassis.add_child(_body)
	_crack_node = Node2D.new()
	_crack_node.name = "Cracks"
	_crack_node.position = -_pivot
	_crack_node.draw.connect(_draw_cracks)
	_chassis.add_child(_crack_node)
	var names := ["chariot-wheel-l", "chariot-wheel-r"]
	for i in range(2):
		var w: Dictionary = WHEELS[i]
		var s := Sprite2D.new()
		s.name = "Wheel%d" % i
		s.texture = _load_lit_texture(names[i])
		var r: float = w["r"] * k
		s.position = Vector2(w["cx"] * k - WIDTH / 2.0, _top + w["cy"] * ky) - _pivot
		s.scale = Vector2.ONE * (r * 2.0 / s.texture.get_width())
		_chassis.add_child(s)
		_wheels.append(s)
	_flag_mat = ShaderMaterial.new()
	_flag_mat.shader = load("res://shaders/flag_wind.gdshader")
	_flag_mat.set_shader_parameter("pinned_x", 0.0)  # pinned at the pole: the texture's right edge
	_flag = Sprite2D.new()
	_flag.name = "Flag"
	_flag.texture = _load_lit_texture("chariot-flag")
	_flag.centered = false
	var fw: float = (FLAG["x1"] - FLAG["x0"]) * k
	var fh: float = (FLAG["y1"] - FLAG["y0"]) * ky
	_flag.position = Vector2(FLAG["x1"] * k - WIDTH / 2.0 - fw, _top + FLAG["y0"] * ky) - _pivot
	_flag.scale = Vector2(fw / _flag.texture.get_width(), fh / _flag.texture.get_height())
	_flag.material = _flag_mat
	_chassis.add_child(_flag)
	ready_ok = true
	return true


## Advances the springs and applies the pose. `a` is a Battle archer; `wind` is the world wind.
func update_rig(a: Dictionary, wind: float, delta: float) -> void:
	if not ready_ok:
		return
	delta = minf(delta, 0.05)
	_t += delta
	var f: float = a["facing"]
	var hp: float = a["hp"]
	if _last_hp >= 0.0 and hp < _last_hp:
		var hit := minf(1.0, (_last_hp - hp) / 40.0)
		bounce_v += 70.0 * hit
		tilt_v += -0.9 * f * hit
		spin_v += 5.0 * hit * f
	_last_hp = hp
	var recoil := absf(float(a.get("recoil", 0.0)))
	if recoil > _last_recoil + 0.5:
		tilt_v += 0.55 * f * minf(1.0, recoil / 6.0 + 0.25)
		bounce_v += 14.0 * minf(1.4, recoil / 6.0 + 0.4)
	_last_recoil = recoil
	var hurt: float = a["chariot_hit"]
	if hurt > 0.95:
		bounce_v += 40.0
	var sub := maxi(1, ceili(delta / (1.0 / 120.0)))
	var h := delta / sub
	for i in range(sub):
		bounce_v += (-210.0 * bounce - 9.0 * bounce_v) * h
		bounce += bounce_v * h
		tilt_v += (-160.0 * tilt - 7.0 * tilt_v) * h
		tilt += tilt_v * h
	bounce = clampf(bounce, -14.0, 14.0)
	tilt = clampf(tilt, -0.08, 0.08)
	# Wheels carry on turning after a jolt.
	var roll := (float(a["x"]) - _last_x) / 40.0 if _last_x != 0.0 else 0.0
	_last_x = a["x"]
	spin_v += -2.2 * spin_v * delta
	spin += roll + spin_v * delta
	var wreck := 1.0 if a["wrecked"] else 0.0
	position = Vector2(float(a["x"]) + sin(_t * 70.0) * 4.0 * hurt, a["y"])
	scale = Vector2(f, 1.0)
	_chassis.position = _pivot + Vector2(0.0, bounce + wreck * 9.0)
	_chassis.rotation = tilt * f + wreck * 0.085
	for i in range(_wheels.size()):
		_wheels[i].rotation = spin * (1.0 if i == 0 else 1.18)
	_wheels[0].visible = wreck < 0.5
	_hit_mat.set_shader_parameter("amount", clampf(hurt * 0.55, 0.0, 1.0))
	_flag_mat.set_shader_parameter("time_s", _t)
	_flag_mat.set_shader_parameter("wind", wind * f)
	var frac := 0.0 if a["wrecked"] else maxf(0.0, a["chariot_hp"] / 90.0)
	cracks_shown = CRACKS.size() if a["wrecked"] else int(floor((1.0 - frac) * CRACKS.size() * 1.15))
	if absf(frac - _crack_frac) > 0.001:
		_crack_frac = frac
		_crack_node.queue_redraw()


func _draw_cracks() -> void:
	for i in range(mini(cracks_shown, CRACKS.size())):
		var pts := PackedVector2Array()
		for p in CRACKS[i]:
			pts.append(Vector2(p[0] * WIDTH, _top + p[1] * HEIGHT))
		_crack_node.draw_polyline(pts, Color(0.04, 0.016, 0.03, 0.85), 2.0)
