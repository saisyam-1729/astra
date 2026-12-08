class_name BattleAtmosphere
extends Node
## Milestone 7: per-chapter time of day (CanvasModulate + sun), wind-driven weather (dust, embers,
## rain on GPUParticles2D), thunder flashes, and real-time lights on burning ground and on the
## bowstring of an archer at full draw. Purely cosmetic; it only reads Battle state.

const WORLD := Vector2(1680.0, 720.0)
const ZONE_LIGHTS := 3
const BOW_LIGHTS := 2

## tint: CanvasModulate. sun / sun_energy / sun_deg: the directional light that rakes normal maps.
## dust, embers, rain: 0..1 weather density. thunder: seconds between flashes (0 = none).
const MOODS := {
	"default": {"title": "Dusk", "tint": Color(0.96, 0.9, 0.86), "sun": Color(1.0, 0.88, 0.68), "sun_energy": 0.24, "sun_deg": -35.0, "dust": 0.4, "embers": 0.25, "rain": 0.0, "thunder": 0.0},
	"susharma": {"title": "Golden dawn", "tint": Color(1.05, 0.96, 0.82), "sun": Color(1.0, 0.86, 0.55), "sun_energy": 0.34, "sun_deg": -20.0, "dust": 0.55, "embers": 0.0, "rain": 0.0, "thunder": 0.0},
	"jayadratha": {"title": "Crimson pre-sunset", "tint": Color(1.0, 0.74, 0.68), "sun": Color(1.0, 0.5, 0.3), "sun_energy": 0.38, "sun_deg": -12.0, "dust": 0.5, "embers": 0.3, "rain": 0.0, "thunder": 0.0},
	"bhagadatta": {"title": "Amber haze", "tint": Color(1.0, 0.86, 0.68), "sun": Color(1.0, 0.8, 0.5), "sun_energy": 0.3, "sun_deg": -40.0, "dust": 0.9, "embers": 0.1, "rain": 0.0, "thunder": 0.0},
	"ashvatthama": {"title": "Smouldering", "tint": Color(0.82, 0.7, 0.66), "sun": Color(1.0, 0.55, 0.3), "sun_energy": 0.2, "sun_deg": -55.0, "dust": 0.3, "embers": 0.9, "rain": 0.0, "thunder": 0.0},
	"dronacharya": {"title": "Storm-lit twilight", "tint": Color(0.76, 0.8, 0.98), "sun": Color(0.7, 0.8, 1.0), "sun_energy": 0.3, "sun_deg": -60.0, "dust": 0.2, "embers": 0.0, "rain": 0.85, "thunder": 7.0},
	"bhishma": {"title": "Ash-silver dusk", "tint": Color(0.84, 0.86, 0.94), "sun": Color(0.85, 0.88, 1.0), "sun_energy": 0.22, "sun_deg": -30.0, "dust": 0.6, "embers": 0.35, "rain": 0.0, "thunder": 0.0},
	"karna": {"title": "Blazing noon", "tint": Color(1.08, 1.02, 0.9), "sun": Color(1.0, 0.95, 0.75), "sun_energy": 0.42, "sun_deg": -80.0, "dust": 0.7, "embers": 0.1, "rain": 0.0, "thunder": 0.0},
	"kumbhakarna": {"title": "Obsidian night", "tint": Color(0.6, 0.6, 0.8), "sun": Color(0.5, 0.55, 0.9), "sun_energy": 0.16, "sun_deg": -50.0, "dust": 0.4, "embers": 0.7, "rain": 0.0, "thunder": 0.0},
	"indrajit": {"title": "Obsidian storm", "tint": Color(0.56, 0.58, 0.78), "sun": Color(0.55, 0.6, 1.0), "sun_energy": 0.16, "sun_deg": -50.0, "dust": 0.2, "embers": 0.2, "rain": 0.7, "thunder": 5.0},
	"kirata": {"title": "Forest twilight", "tint": Color(0.82, 0.9, 0.8), "sun": Color(0.8, 0.95, 0.7), "sun_energy": 0.22, "sun_deg": -50.0, "dust": 0.3, "embers": 0.0, "rain": 0.0, "thunder": 0.0},
	"matsya": {"title": "Blindfolded dark", "tint": Color(0.45, 0.5, 0.7), "sun": Color(0.5, 0.6, 1.0), "sun_energy": 0.1, "sun_deg": -50.0, "dust": 0.1, "embers": 0.0, "rain": 0.0, "thunder": 0.0},
	"khandava": {"title": "Burning canopy", "tint": Color(0.9, 0.72, 0.62), "sun": Color(1.0, 0.5, 0.3), "sun_energy": 0.3, "sun_deg": -45.0, "dust": 0.3, "embers": 1.0, "rain": 0.4, "thunder": 6.0},
	"ravana": {"title": "Volcanic night", "tint": Color(0.66, 0.54, 0.62), "sun": Color(1.0, 0.45, 0.25), "sun_energy": 0.26, "sun_deg": -45.0, "dust": 0.3, "embers": 1.0, "rain": 0.0, "thunder": 0.0},
}

var mood_key := "default"
var mood: Dictionary = MOODS["default"]
var modulate_node: CanvasModulate
var thunder_flash := 0.0

var _battle: Node2D
var _fx: BattleFx
var _dust: GPUParticles2D
var _embers: GPUParticles2D
var _rain: GPUParticles2D
var _flash_layer: CanvasLayer
var _flash_rect: ColorRect
var _zone_lights: Array = []
var _bow_lights: Array = []
var _thunder_in := 6.0
var _t := 0.0
var _rng := RandomNumberGenerator.new()


static func key_for(foe_name: String) -> String:
	var k := foe_name.to_lower().strip_edges()
	return k if MOODS.has(k) else "default"


## `foe_name` is the chapter's opponent ("" for practice).
func build(host: Node2D, battle: Node2D, fx: BattleFx, foe_name: String) -> void:
	_battle = battle
	_fx = fx
	_rng.seed = 7
	modulate_node = CanvasModulate.new()
	modulate_node.name = "ChapterTint"
	host.add_child(modulate_node)

	Trail.mark("atm:particles")
	_dust = _make_particles("Dust", _dust_material(), _soft_dot(), 60, 7.0, false)
	_embers = _make_particles("Embers", _ember_material(), _soft_dot(), 70, 5.0, true)
	_rain = _make_particles("Rain", _rain_material(), _streak(), 260, 0.8, false)
	_rain.z_index = 14
	_dust.position = Vector2(WORLD.x / 2.0, 480.0)
	_embers.position = Vector2(WORLD.x / 2.0, 715.0)
	_rain.position = Vector2(WORLD.x / 2.0, -30.0)
	for n in [_dust, _embers, _rain]:
		host.add_child(n)

	_flash_layer = CanvasLayer.new()
	_flash_layer.name = "Thunder"
	_flash_layer.layer = 4
	host.add_child(_flash_layer)
	_flash_rect = ColorRect.new()
	_flash_rect.color = Color(0.82, 0.88, 1.0, 1.0)
	_flash_rect.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_flash_rect.set_anchors_preset(Control.PRESET_FULL_RECT)
	_flash_rect.modulate.a = 0.0
	_flash_layer.add_child(_flash_rect)

	Trail.mark("atm:lights")
	var glow := _glow_texture()
	for i in range(ZONE_LIGHTS):
		_zone_lights.append(_make_light(host, "ZoneLight%d" % i, glow, Color(1.0, 0.5, 0.16), 2.6))
	for i in range(BOW_LIGHTS):
		_bow_lights.append(_make_light(host, "BowLight%d" % i, glow, Color(1.0, 0.85, 0.5), 1.2))
	set_mood(key_for(foe_name))


func set_mood(key: String) -> void:
	mood_key = key if MOODS.has(key) else "default"
	mood = MOODS[mood_key]
	modulate_node.color = mood["tint"]
	var q := Quality.particle_mul()
	_dust.amount_ratio = clampf(float(mood["dust"]) * q, 0.01, 1.0)
	_dust.emitting = float(mood["dust"]) > 0.0
	_embers.amount_ratio = clampf(float(mood["embers"]) * q, 0.01, 1.0)
	_embers.emitting = float(mood["embers"]) > 0.0
	_rain.amount_ratio = clampf(float(mood["rain"]) * q, 0.01, 1.0)
	_rain.emitting = float(mood["rain"]) > 0.0
	_thunder_in = float(mood["thunder"]) * 0.5 if float(mood["thunder"]) > 0.0 else 1e9
	if _fx != null:
		_fx.set_sun(mood["sun"], float(mood["sun_energy"]), float(mood["sun_deg"]))


## A white-blue lightning flash of the given strength (0..1); also used by Parjanyastra.
func flash(strength := 0.5) -> void:
	thunder_flash = maxf(thunder_flash, clampf(strength, 0.0, 1.0))


func update(delta: float) -> void:
	_t += delta
	var wind: float = _battle.wind
	for n in [_dust, _embers, _rain]:
		var m: ParticleProcessMaterial = n.process_material
		m.gravity = _gravity_for(n, wind)
	# Rain slants with the wind.
	var rm: ParticleProcessMaterial = _rain.process_material
	rm.direction = Vector3(clampf(wind / 160.0, -0.6, 0.6), 1.0, 0.0)
	_rain.rotation = -clampf(wind / 160.0, -0.6, 0.6)

	_thunder_in -= delta
	if _thunder_in <= 0.0 and float(mood["thunder"]) > 0.0:
		flash(_rng.randf_range(0.3, 0.6))
		_thunder_in = float(mood["thunder"]) * _rng.randf_range(0.7, 1.4)
		var root := (Engine.get_main_loop() as SceneTree).root
		if root.has_node("AudioManager") and _battle.fx != null:
			root.get_node("AudioManager").play_sfx("crack", -3.0)
	thunder_flash = maxf(0.0, thunder_flash - delta * 2.6)
	_flash_rect.modulate.a = thunder_flash * 0.55 * (0.7 + 0.3 * sin(_t * 90.0))
	_update_lights(delta)


func _gravity_for(n: GPUParticles2D, wind: float) -> Vector3:
	if n == _rain:
		return Vector3(wind * 1.2, 900.0, 0.0)
	if n == _embers:
		return Vector3(wind * 0.9, -28.0, 0.0)
	return Vector3(wind * 0.8, -3.0, 0.0)


func _update_lights(_delta: float) -> void:
	var zones: Array = _battle.zones
	for i in range(ZONE_LIGHTS):
		var l: PointLight2D = _zone_lights[i]
		if i < zones.size():
			var z: Dictionary = zones[i]
			l.position = Vector2(z["x"], z["y"] - 24.0)
			var fade := clampf(float(z["life"]) / 0.8, 0.0, 1.0)
			l.energy = fade * (1.0 + 0.25 * sin(_t * 19.0 + float(i) * 2.0) + 0.1 * sin(_t * 41.0))
			l.texture_scale = float(z["r"]) / 22.0
			l.visible = true
		else:
			l.visible = false
			l.energy = 0.0
	var n := 0
	for a in [_battle.left, _battle.right]:
		var l: PointLight2D = _bow_lights[n]
		n += 1
		if a["alive"] and a["drawing"] and float(a["aim_power"]) > 0.2:
			var bow := Structures.bow_pos(a, a["aim_angle"])
			l.position = bow
			l.energy = float(a["aim_power"]) * 0.9 * (0.9 + 0.1 * sin(_t * 24.0))
			l.visible = true
		else:
			l.visible = false
			l.energy = 0.0


# --- Builders -----------------------------------------------------------------------------------

func _make_light(host: Node2D, light_name: String, tex: Texture2D, color: Color, scale: float) -> PointLight2D:
	var l := PointLight2D.new()
	l.name = light_name
	l.texture = tex
	l.texture_scale = scale
	l.color = color
	l.height = 40.0
	l.energy = 0.0
	l.visible = false
	host.add_child(l)
	return l


func _make_particles(node_name: String, mat: ParticleProcessMaterial, tex: Texture2D, amount: int, life: float, additive: bool) -> GPUParticles2D:
	var p := GPUParticles2D.new()
	p.name = node_name
	p.process_material = mat
	p.texture = tex
	p.amount = amount
	p.lifetime = life
	p.preprocess = life
	p.local_coords = false
	p.visibility_rect = Rect2(-1000, -800, 2000, 1800)
	p.z_index = 13
	if additive:
		p.material = BattleArt.additive()
	return p


func _dust_material() -> ParticleProcessMaterial:
	var m := ParticleProcessMaterial.new()
	m.particle_flag_disable_z = true
	m.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	m.emission_box_extents = Vector3(WORLD.x / 2.0 + 100.0, 200.0, 0.0)
	m.direction = Vector3(1, -0.1, 0)
	m.spread = 40.0
	m.initial_velocity_min = 12.0
	m.initial_velocity_max = 40.0
	m.scale_min = 0.25
	m.scale_max = 0.8
	m.color = Color(0.9, 0.78, 0.6, 0.22)
	return m


func _ember_material() -> ParticleProcessMaterial:
	var m := ParticleProcessMaterial.new()
	m.particle_flag_disable_z = true
	m.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	m.emission_box_extents = Vector3(WORLD.x / 2.0 + 100.0, 6.0, 0.0)
	m.direction = Vector3(0, -1, 0)
	m.spread = 28.0
	m.initial_velocity_min = 30.0
	m.initial_velocity_max = 110.0
	m.scale_min = 0.12
	m.scale_max = 0.38
	var g := Gradient.new()
	g.colors = PackedColorArray([Color(1.0, 0.85, 0.4, 0.0), Color(1.0, 0.55, 0.18, 0.9), Color(0.9, 0.25, 0.1, 0.0)])
	g.offsets = PackedFloat32Array([0.0, 0.25, 1.0])
	var gt := GradientTexture1D.new()
	gt.gradient = g
	m.color_ramp = gt
	return m


func _rain_material() -> ParticleProcessMaterial:
	var m := ParticleProcessMaterial.new()
	m.particle_flag_disable_z = true
	m.emission_shape = ParticleProcessMaterial.EMISSION_SHAPE_BOX
	m.emission_box_extents = Vector3(WORLD.x / 2.0 + 500.0, 4.0, 0.0)
	m.direction = Vector3(0, 1, 0)
	m.spread = 2.0
	m.initial_velocity_min = 700.0
	m.initial_velocity_max = 950.0
	m.scale_min = 0.8
	m.scale_max = 1.3
	m.color = Color(0.7, 0.8, 1.0, 0.38)
	return m


static func _soft_dot() -> Texture2D:
	var g := Gradient.new()
	g.colors = PackedColorArray([Color(1, 1, 1, 1), Color(1, 1, 1, 0)])
	var t := GradientTexture2D.new()
	t.gradient = g
	t.fill = GradientTexture2D.FILL_RADIAL
	t.fill_from = Vector2(0.5, 0.5)
	t.fill_to = Vector2(0.5, 0.0)
	t.width = 16
	t.height = 16
	return t


static func _streak() -> Texture2D:
	var img := Image.create(2, 22, false, Image.FORMAT_RGBA8)
	for y in range(22):
		var a := 1.0 - absf(float(y) - 11.0) / 11.0
		img.set_pixel(0, y, Color(1, 1, 1, a))
		img.set_pixel(1, y, Color(1, 1, 1, a))
	return ImageTexture.create_from_image(img)


static func _glow_texture() -> Texture2D:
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
	return rad
