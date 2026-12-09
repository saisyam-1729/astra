class_name Quality
extends RefCounted
## Adaptive quality presets (Low / Medium / High, or Auto). Each preset toggles HDR 2D + glow,
## real-time PointLight2Ds, GPUParticles2D density and the frame-rate cap, so budget Android phones
## hold 60 FPS while flagships run at 120. Auto starts High and steps down when frames run long.

const ORDER := ["low", "medium", "high"]
const PRESETS := {
	"low": {"label": "Low", "hdr": false, "glow": false, "lights": false, "particles": 0.3, "fps": 60},
	"medium": {"label": "Medium", "hdr": true, "glow": true, "lights": true, "particles": 0.6, "fps": 60},
	"high": {"label": "High", "hdr": true, "glow": true, "lights": true, "particles": 1.0, "fps": 120},
}
const SETTING_VALUES := ["auto", "low", "medium", "high"]

## The level Auto currently resolves to (the governor lowers it when frames drop).
static var auto_level := "high"


static func _settings() -> Dictionary:
	var ps: Node = (Engine.get_main_loop() as SceneTree).root.get_node_or_null("ProfileStore")
	return ps.settings if ps != null else {}


static func setting() -> String:
	var s := str(_settings().get("quality", "auto"))
	return s if SETTING_VALUES.has(s) else "auto"


## The preset actually in force.
static func current() -> String:
	var s := setting()
	return auto_level if s == "auto" else s


static func preset() -> Dictionary:
	return PRESETS[current()]


static func particle_mul() -> float:
	return float(preset()["particles"])


## Steps the Settings option to the next value (Auto, Low, Medium, High) and applies it.
static func cycle_setting(tree: SceneTree) -> String:
	var s := _settings()
	var i := SETTING_VALUES.find(setting())
	s["quality"] = SETTING_VALUES[(i + 1) % SETTING_VALUES.size()]
	apply(tree)
	return s["quality"]


## Pushes the current preset onto the viewport, lights, glow and particles in the running scene.
static func apply(tree: SceneTree) -> void:
	var p := preset()
	var root := tree.root
	# HDR 2D needs the Vulkan renderers; the OpenGL path used on Android cannot do it.
	root.use_hdr_2d = bool(p["hdr"]) and RenderingServer.get_current_rendering_method() != "gl_compatibility"
	Engine.max_fps = int(p["fps"])
	_walk(root, p)


static func _walk(n: Node, p: Dictionary) -> void:
	if n is PointLight2D:
		(n as PointLight2D).enabled = bool(p["lights"])
	elif n is WorldEnvironment and (n as WorldEnvironment).environment != null:
		(n as WorldEnvironment).environment.glow_enabled = bool(p["glow"])
	elif n is GPUParticles2D:
		var gp := n as GPUParticles2D
		gp.set_meta("base_ratio", float(gp.get_meta("base_ratio", gp.amount_ratio)))
		gp.amount_ratio = clampf(float(gp.get_meta("base_ratio")) * float(p["particles"]), 0.01, 1.0)
	for c in n.get_children():
		_walk(c, p)


## Watches frame times; when the recent average is well over the preset's budget it asks to drop a level.
class Governor extends RefCounted:
	const WINDOW := 2.0
	const SLACK := 1.35  # average frame may overrun the budget by this factor before we act
	var _t := 0.0
	var _n := 0
	var _sum := 0.0
	var warmup := 3.0  # ignore load hitches at the start of a battle

	## Feed every frame's delta. Returns the new level name when a step-down is due, else "".
	func feed(dt: float) -> String:
		if warmup > 0.0:
			warmup -= dt
			return ""
		_t += dt
		_n += 1
		_sum += dt
		if _t < WINDOW:
			return ""
		var avg := _sum / float(_n)
		_t = 0.0
		_n = 0
		_sum = 0.0
		var budget := 1.0 / float(Quality.preset()["fps"])
		if Quality.setting() != "auto" or avg <= budget * SLACK:
			return ""
		var i := Quality.ORDER.find(Quality.auto_level)
		if i <= 0:
			return ""
		Quality.auto_level = Quality.ORDER[i - 1]
		return Quality.auto_level
