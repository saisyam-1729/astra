class_name BattleFx
extends Node
## Screen-level effects for a Battle: HDR glow environment, cosmic backdrop cross-fade and zoom
## camera for Supreme Astras, shockwave refraction on clashes and heat shimmer over scorched
## ground. Purely cosmetic; it only reads Battle state.

const WORLD := Vector2(1680.0, 720.0)
const ZOOM_SUPREME := 1.6
const SCORCH_SECONDS := 12.0
const SCORCH_ASTRAS := ["agni", "brahmashira"]

var camera: Camera2D
var cosmic_alpha := 0.0
var shock_t := 1.0
var scorch_left := 0.0
var scorch_x := 0.0
var environment: Environment

var _layer: CanvasLayer
var _back_layer: CanvasLayer
var _cosmic: ColorRect
var _shock: ColorRect
var _heat: ColorRect
var _cosmic_mat: ShaderMaterial
var _shock_mat: ShaderMaterial
var _heat_mat: ShaderMaterial
var _t := 0.0


func build(host: Node2D) -> void:
	var we := WorldEnvironment.new()
	we.name = "WorldEnvironment"
	environment = Environment.new()
	environment.background_mode = Environment.BG_CANVAS
	environment.glow_enabled = true
	environment.glow_hdr_threshold = 0.95
	environment.glow_intensity = 0.8
	environment.glow_bloom = 0.12
	environment.glow_blend_mode = Environment.GLOW_BLEND_MODE_ADDITIVE
	we.environment = environment
	host.add_child(we)

	camera = Camera2D.new()
	camera.name = "BattleCamera2D"
	camera.position = WORLD / 2.0
	camera.limit_left = 0
	camera.limit_top = 0
	camera.limit_right = int(WORLD.x)
	camera.limit_bottom = int(WORLD.y)
	host.add_child(camera)

	_layer = CanvasLayer.new()
	_layer.name = "Fx"
	_layer.layer = 5
	host.add_child(_layer)
	# The cosmic backdrop sits behind the world; the sky fades out over it (see sky_alpha()).
	_back_layer = CanvasLayer.new()
	_back_layer.name = "FxBack"
	_back_layer.layer = -2
	host.add_child(_back_layer)
	_cosmic = _rect("CosmicBackdrop", "res://shaders/cosmic_backdrop.gdshader", _back_layer)
	_cosmic_mat = _cosmic.material
	_cosmic.visible = false
	_shock = _rect("Shockwave", "res://shaders/shockwave_ring.gdshader")
	_shock_mat = _shock.material
	_shock_mat.set_shader_parameter("aspect", WORLD.x / WORLD.y)
	_shock.visible = false
	_heat = _rect("HeatDistortion", "res://shaders/heat_distortion.gdshader")
	_heat_mat = _heat.material
	_heat.visible = false
	_heat.set_anchors_preset(Control.PRESET_TOP_LEFT)  # positioned and sized by hand in update()


## Opacity the battle's sky should have so the cosmic backdrop shows through.
func sky_alpha() -> float:
	return 1.0 - cosmic_alpha * 0.9


func _rect(rect_name: String, shader_path: String, parent: CanvasLayer = null) -> ColorRect:
	var r := ColorRect.new()
	r.name = rect_name
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	r.set_anchors_preset(Control.PRESET_FULL_RECT)
	var m := ShaderMaterial.new()
	m.shader = load(shader_path)
	r.material = m
	(parent if parent != null else _layer).add_child(r)
	return r


## Starts the refraction ring at a world position.
func shockwave(pos: Vector2) -> void:
	shock_t = 0.0
	_shock_mat.set_shader_parameter("center", pos / WORLD)
	_shock.visible = true


## Heat shimmer over the burnt strip at world x for twelve seconds.
func scorch(x: float) -> void:
	scorch_left = SCORCH_SECONDS
	scorch_x = x


## Supreme shaft in flight (or null) that the camera should follow.
static func supreme_shaft(projectiles: Array) -> Variant:
	var gd := (Engine.get_main_loop() as SceneTree).root.get_node_or_null("GameData")
	if gd == null:
		return null
	for p in projectiles:
		if p["alive"] and gd.is_supreme(p["astra"]):
			return p
	return null


## A Supreme shaft of the opposing owner (for framing a mirror clash), or null.
static func supreme_rival(projectiles: Array, shaft: Dictionary) -> Variant:
	var gd := (Engine.get_main_loop() as SceneTree).root.get_node("GameData")
	for p in projectiles:
		if p["alive"] and p["owner"] != shaft["owner"] and gd.is_supreme(p["astra"]):
			return p
	return null


func update(delta: float, projectiles: Array) -> void:
	_t += delta
	var shaft: Variant = supreme_shaft(projectiles)
	var want_alpha := 1.0 if shaft != null else 0.0
	cosmic_alpha = move_toward(cosmic_alpha, want_alpha, delta * 1.6)
	_cosmic.visible = cosmic_alpha > 0.01
	_cosmic_mat.set_shader_parameter("time_s", _t)
	if shaft != null:
		_cosmic_mat.set_shader_parameter("focus", Vector2(shaft["x"], shaft["y"]) / WORLD)
	var zoom_goal := ZOOM_SUPREME if shaft != null else 1.0
	var z := lerpf(camera.zoom.x, zoom_goal, minf(1.0, delta * 3.0))
	camera.zoom = Vector2(z, z)
	var target := WORLD / 2.0
	if shaft != null:
		target = Vector2(shaft["x"], shaft["y"])
		# Two converging Supremes from opposite sides: frame their midpoint.
		var other: Variant = supreme_rival(projectiles, shaft)
		if other != null:
			target = (target + Vector2(other["x"], other["y"])) / 2.0
	camera.position = camera.position.lerp(target, minf(1.0, delta * 4.0))

	if shock_t < 1.0:
		shock_t += delta * 1.8
		_shock_mat.set_shader_parameter("progress", minf(shock_t, 1.0))
		if shock_t >= 1.0:
			_shock.visible = false
	if scorch_left > 0.0:
		scorch_left = maxf(0.0, scorch_left - delta)
		_heat.visible = scorch_left > 0.0
		_heat_mat.set_shader_parameter("time_s", _t)
		_heat_mat.set_shader_parameter("intensity", clampf(scorch_left / 3.0, 0.0, 1.0))
		# The rect is screen-space; place it over the burnt strip (accounting for camera zoom).
		var screen_x := (scorch_x - (camera.position.x - WORLD.x / 2.0 / camera.zoom.x)) * camera.zoom.x
		var w := 300.0 * camera.zoom.x
		_heat.position = Vector2(screen_x - w / 2.0, WORLD.y * 0.55)
		_heat.size = Vector2(w, WORLD.y * 0.45)
	else:
		_heat.visible = false
