class_name Ballistics
extends RefCounted
## Fixed-step flight maths, ported from src/engine/math.ts, physics.ts and intercept.ts.
## Every function steps in SIM_STEP (1/120 s) so previews, the AI, the intercept solver and live
## flight agree. Constants come from astra_data.json (GameData.constants).

const GRAVITY := 1180.0
const SIM_STEP := 1.0 / 120.0
const WORLD_W := 1680.0
const GROUND_Y := 720.0
const GARUDA_MIN_POWER := 0.62
const GARUDA_CLIMB_MUL := 1.15
const GARUDA_DIVE_SPEED := 1080.0
const INTERCEPT_MAX_T := 2.6


static func astra_def(id: String) -> Dictionary:
	var gd: Node = (Engine.get_main_loop() as SceneTree).root.get_node("GameData")
	return gd.astras[id]


static func launch_speed(power: float, speed_mul: float) -> float:
	return (580.0 + clampf(power, 0.0, 1.0) * 700.0) * speed_mul


static func rest_angle(facing: int) -> float:
	var right := -0.58
	return right if facing > 0 else -PI - right


static func wrap_angle(a: float) -> float:
	while a > PI:
		a -= TAU
	while a < -PI:
		a += TAU
	return a


static func garuda_launch_angle(facing: int) -> float:
	return -1.28 if facing > 0 else -PI + 1.28


static func garuda_dive_x(origin_x: float, angle: float, power: float, facing: int) -> float:
	var c := cos(angle)
	var forward := c if c * facing > 0.12 else facing * 0.22
	return origin_x + forward * (340.0 + clampf(power, 0.0, 1.0) * 700.0)


## Terrain height at x for two archers standing on mounds (Game.ts surfaceAt).
## `mounds` is an array of {anchor, y}.
static func surface_at(x: float, mounds: Array) -> float:
	var y := GROUND_Y
	for m in mounds:
		var dx := absf(x - float(m["anchor"]))
		var sy := GROUND_Y
		if dx < 100.0:
			sy = float(m["y"])
		elif dx < 186.0:
			sy = float(m["y"]) + ((GROUND_Y - float(m["y"])) * (dx - 100.0)) / 86.0
		if sy < y:
			y = sy
	return y


## Flight of a shaft from the bow. opts: origin, angle, power, astra, wind, surface (Callable x -> y),
## optional max_time, homing {x,y,rate,delay}, garuda {dive_x,dive_y,after}. Returns PackedVector2Array.
static func predict(opts: Dictionary) -> PackedVector2Array:
	var def := astra_def(opts["astra"])
	var pts := PackedVector2Array()
	var origin: Vector2 = opts["origin"]
	var x := origin.x
	var y := origin.y
	var angle: float = opts["angle"]
	var speed := launch_speed(opts["power"], def["speedMul"])
	if opts["astra"] == "garuda":
		angle = garuda_launch_angle(1 if cos(opts["angle"]) >= 0.0 else -1)
		speed = launch_speed(maxf(opts["power"], GARUDA_MIN_POWER), GARUDA_CLIMB_MUL)
	var vx := cos(angle) * speed
	var vy := sin(angle) * speed
	var max_t: float = opts.get("max_time", 2.4)
	var age := 0.0
	var diving := false
	var surface: Callable = opts["surface"]
	var homing: Variant = opts.get("homing")
	var garuda: Variant = opts.get("garuda")
	var t := 0.0
	while t < max_t:
		t += SIM_STEP
		age += SIM_STEP
		if garuda != null and not diving and age > garuda["after"]:
			diving = true
			var ang := atan2(garuda["dive_y"] - y, garuda["dive_x"] - x)
			vx = cos(ang) * GARUDA_DIVE_SPEED
			vy = sin(ang) * GARUDA_DIVE_SPEED
		if homing != null and age > homing["delay"]:
			var desired := atan2(homing["y"] - y, homing["x"] - x)
			var current := atan2(vy, vx)
			var step := clampf(wrap_angle(desired - current), -homing["rate"] * SIM_STEP, homing["rate"] * SIM_STEP)
			var sp := Vector2(vx, vy).length()
			vx = cos(current + step) * sp
			vy = sin(current + step) * sp
		vx += opts["wind"] * def["windScale"] * SIM_STEP
		vy += GRAVITY * def["gravityScale"] * SIM_STEP
		x += vx * SIM_STEP
		y += vy * SIM_STEP
		pts.append(Vector2(x, y))
		if y >= surface.call(x):
			break
	return pts


## Predicted positions of an incoming shaft, one per SIM_STEP, stopping at the ground if `surface` is valid.
## `shaft`: {x, y, vx, vy, gravityScale, windScale, radius}.
static func project_path(shaft: Dictionary, wind: float, seconds: float, surface: Callable = Callable()) -> PackedVector2Array:
	var x: float = shaft["x"]
	var y: float = shaft["y"]
	var vx: float = shaft["vx"]
	var vy: float = shaft["vy"]
	var pts := PackedVector2Array()
	var time := 0.0
	while time < seconds:
		time += SIM_STEP
		vx += wind * shaft["windScale"] * SIM_STEP
		vy += GRAVITY * shaft["gravityScale"] * SIM_STEP
		x += vx * SIM_STEP
		y += vy * SIM_STEP
		pts.append(Vector2(x, y))
		if surface.is_valid() and y >= surface.call(x):
			break
	return pts


static func _target_path(shaft: Dictionary, wind: float, lead: float) -> PackedVector2Array:
	var x: float = shaft["x"]
	var y: float = shaft["y"]
	var vx: float = shaft["vx"]
	var vy: float = shaft["vy"]
	var pts := PackedVector2Array()
	var total := lead + INTERCEPT_MAX_T
	var time := 0.0
	while time < total:
		vx += wind * shaft["windScale"] * SIM_STEP
		vy += GRAVITY * shaft["gravityScale"] * SIM_STEP
		x += vx * SIM_STEP
		y += vy * SIM_STEP
		if time + SIM_STEP >= lead:
			pts.append(Vector2(x, y))
		time += SIM_STEP
	return pts


## Launch angle and power that put our shaft on an incoming one at the same moment, or {} if none.
## opts: origin, facing, astra, wind, surface, target (shaft dict), optional wind_factor, lead,
## extra_reach, near (Vector2). Returns {angle, power, time, miss} or an empty Dictionary.
static func solve_intercept(opts: Dictionary) -> Dictionary:
	if opts.has("near"):
		var at: Vector2 = opts["near"]
		var focused := _solve_from(opts, func(pt: Vector2) -> bool: return pt.distance_to(at) < 90.0)
		if not focused.is_empty():
			return focused
	return _solve_from(opts, func(_pt: Vector2) -> bool: return true)


static func _solve_from(opts: Dictionary, allow: Callable) -> Dictionary:
	var def := astra_def(opts["astra"])
	var lead: float = opts.get("lead", 0.0)
	var wind: float = opts["wind"]
	var target: Dictionary = opts["target"]
	var path := _target_path(target, wind, lead)
	var reach: float = float(def["radius"]) + float(target["radius"]) + float(opts.get("extra_reach", 0.0))
	var wind_scale: float = float(def["windScale"]) * float(opts.get("wind_factor", 1.0))
	var g_scale: float = def["gravityScale"]
	var origin: Vector2 = opts["origin"]
	var facing: int = opts["facing"]
	var surface: Callable = opts["surface"]
	var offset: float = opts.get("launch_offset", 24.0)
	var best := {}
	var best_miss := INF
	var best_time := INF
	var angles := 70
	var powers := 15
	for pi in range(powers):
		var power := 0.3 + (float(pi) / (powers - 1)) * 0.7
		var speed := launch_speed(power, def["speedMul"])
		for ai in range(angles + 1):
			var a := -1.5 + (float(ai) / angles) * 2.0
			var angle := a if facing > 0 else -PI - a
			var x := origin.x + cos(angle) * offset
			var y := origin.y + sin(angle) * offset
			var vx := cos(angle) * speed
			var vy := sin(angle) * speed
			var age := 0.0
			for i in range(path.size()):
				vx += wind * wind_scale * SIM_STEP
				vy += GRAVITY * g_scale * SIM_STEP
				x += vx * SIM_STEP
				y += vy * SIM_STEP
				age += SIM_STEP
				if age > 0.07 and y >= surface.call(x):
					break
				var d := Vector2(x - path[i].x, y - path[i].y).length()
				if d < reach * 1.1 and allow.call(path[i]):
					if best.is_empty() or d < best_miss - 1e-6 or (absf(d - best_miss) < 1.0 and age < best_time):
						best = {"angle": angle, "power": power, "time": age, "miss": d}
						best_miss = d
						best_time = age
				if d > 900.0:
					break
	return best


## Pure aim solver for the AI and tests: scans angle and power for the shot that lands closest to the target.
static func score_shot(opts: Dictionary) -> float:
	var def := astra_def(opts["astra"])
	var origin: Vector2 = opts["origin"]
	var target: Vector2 = opts["target"]
	var speed := launch_speed(opts["power"], def["speedMul"])
	var angle: float = opts["angle"]
	var x := origin.x
	var y := origin.y
	var vx := cos(angle) * speed
	var vy := sin(angle) * speed
	var best := INF
	var surface: Callable = opts["surface"]
	var t := 0.0
	while t < 2.6:
		t += SIM_STEP
		vx += opts["wind"] * def["windScale"] * SIM_STEP
		vy += GRAVITY * def["gravityScale"] * SIM_STEP
		x += vx * SIM_STEP
		y += vy * SIM_STEP
		best = minf(best, Vector2(x - target.x, y - target.y).length())
		if y >= surface.call(x):
			break
	return best


## Best {angle, power} for a plain ballistic astra, with `skill` (0..1) adding aim error as in brain.ts.
static func solve_aim(opts: Dictionary, rng: RandomNumberGenerator) -> Dictionary:
	var facing: int = opts["facing"]
	var best := INF
	var best_angle := -0.7 if facing > 0 else -PI + 0.7
	var best_power := 0.78
	var skill: float = opts["skill"]
	var wind: float = float(opts["wind"]) * (0.25 + skill * 0.75)
	for pi in range(7):
		var power := 0.42 + pi * 0.09
		for ai in range(27):
			var t := float(ai) / 26.0
			var angle := 0.28 - t * 1.5
			if facing < 0:
				angle = -PI - angle
			var score := score_shot({
				"origin": opts["origin"], "angle": angle, "power": power, "astra": opts["astra"],
				"wind": wind, "surface": opts["surface"], "target": opts["target"],
			})
			if score < best:
				best = score
				best_angle = angle
				best_power = power
	var err := (1.0 - skill) * 0.28 + 0.015
	best_angle += rng.randf_range(-err, err)
	best_power = clampf(best_power + rng.randf_range(-err, err) * 0.45, 0.35, 1.0)
	return {"angle": best_angle, "power": best_power}
