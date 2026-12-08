class_name BattleFx
extends Node
## Screen-level effects for a Battle: HDR glow environment, cosmic backdrop cross-fade and zoom
## camera for Supreme Astras, shockwave refraction on clashes and heat shimmer over scorched
## ground. Purely cosmetic; it only reads Battle state.

const WORLD := Vector2(1680.0, 720.0)
const ZOOM_SUPREME := 1.6
const SCORCH_SECONDS := 12.0
const SCORCH_ASTRAS := ["agni", "brahmashira"]
const LIGHT_POOL := 4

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
var _sun_light: DirectionalLight2D
var _astra_lights: Array = []
var _clash_light: PointLight2D
var _clash_flash := 0.0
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

	_build_lights(host)


func _build_lights(host: Node2D) -> void:
	# Subtle golden battlefield sunlight that catches normal-mapped warrior armor & crowns.
	_sun_light = DirectionalLight2D.new()
	_sun_light.name = "BattleSunLight"
	_sun_light.color = Color(1.0, 0.88, 0.68, 1.0)
	_sun_light.energy = 0.24
	_sun_light.height = 0.45
	_sun_light.rotation_degrees = -35.0
	host.add_child(_sun_light)

	var grad := Gradient.new()
	grad.colors = PackedColorArray([Color(1, 1, 1, 1), Color(1, 1, 1, 0.35), Color(1, 1, 1, 0)])
	grad.offsets = PackedFloat32Array([0.0, 0.45, 1.0])
	var rad := GradientTexture2D.new()
	rad.gradient = grad
	rad.fill = GradientTexture2D.FILL_RADIAL
	rad.fill_from = Vector2(0.5, 0.5)
	rad.fill_to = Vector2(0.5, 0.0)
	rad.width = 128
	rad.height = 128

	_astra_lights.clear()
	for i in range(LIGHT_POOL):
		var pl := PointLight2D.new()
		pl.name = "AstraLight%d" % i
		pl.texture = rad
		pl.texture_scale = 3.2
		pl.height = 55.0
		pl.energy = 0.0
		pl.visible = false
		host.add_child(pl)
		_astra_lights.append(pl)

	_clash_light = PointLight2D.new()
	_clash_light.name = "ClashLight"
	_clash_light.texture = rad
	_clash_light.texture_scale = 5.5
	_clash_light.height = 70.0
	_clash_light.color = Color(1.0, 0.92, 0.72, 1.0)
	_clash_light.energy = 0.0
	_clash_light.visible = false
	host.add_child(_clash_light)


static func _astra_light_color(astra_id: String) -> Color:
	match astra_id:
		"agni", "surya", "bhargava":
			return Color(1.0, 0.56, 0.18, 1.0)
		"vajra", "indra", "vasavi":
			return Color(0.52, 0.88, 1.0, 1.0)
		"varuna", "parjanya", "somastra":
			return Color(0.38, 0.82, 0.96, 1.0)
		"vayu", "garuda", "shabdavedhi":
			return Color(0.75, 0.95, 1.0, 1.0)
		"naga", "nagapasha", "sammohana", "twashtra":
			return Color(0.62, 0.95, 0.42, 1.0)
		"brahma", "brahmashira", "narayana", "vaishnava", "pashupata":
			return Color(1.0, 0.78, 0.35, 1.0)
		_:
			return Color(1.0, 0.86, 0.62, 1.0)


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


## Starts the refraction ring and a dynamic clash light burst at a world position.
func shockwave(pos: Vector2) -> void:
	shock_t = 0.0
	_shock_mat.set_shader_parameter("center", pos / WORLD)
	_shock.visible = true
	if _clash_light != null:
		_clash_light.position = pos
		_clash_flash = 1.0
		_clash_light.visible = true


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

	_update_lights(delta, projectiles)


func _update_lights(delta: float, projectiles: Array) -> void:
	var gd := (Engine.get_main_loop() as SceneTree).root.get_node_or_null("GameData")
	var used := 0
	for p in projectiles:
		if used >= _astra_lights.size():
			break
		if not p.get("alive", false) or p.get("astra", "basic") == "basic":
			continue
		var pl: PointLight2D = _astra_lights[used]
		pl.position = Vector2(float(p["x"]), float(p["y"]))
		var aid: String = p["astra"]
		pl.color = _astra_light_color(aid)
		var is_sup := gd != null and gd.is_supreme(aid)
		pl.texture_scale = 4.6 if is_sup else 3.0
		pl.energy = (1.65 if is_sup else 1.05) + sin(_t * 16.0 + float(used)) * 0.12
		pl.visible = true
		used += 1
	for i in range(used, _astra_lights.size()):
		var pl: PointLight2D = _astra_lights[i]
		pl.visible = false
		pl.energy = 0.0

	if _clash_light != null:
		if _clash_flash > 0.01:
			_clash_flash = maxf(0.0, _clash_flash - delta * 2.4)
			_clash_light.energy = _clash_flash * 2.4
			_clash_light.visible = true
		else:
			_clash_light.visible = false
			_clash_light.energy = 0.0
