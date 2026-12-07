class_name Battle
extends Node2D
## Milestone 2 duel loop: relative touch slingshot aim, 120 Hz fixed-step flight, wind and gusts,
## mid-air clashes through ClashResolver, shootable horses and chariot, Focus slow-motion and
## tap-to-intercept. Warriors, bows and chariots are skeletal rigs (WarriorRig, BowRig, ChariotRig)
## with BattleFx screen effects; horses and the HUD are still placeholder drawing. All simulation lives in
## step(), which needs no scene tree, so headless tests drive it directly.

signal ended(winner: String)

const BODY_HEAD_MULT := 2.0
const BODY_LIMB_MULT := 0.6
const RELOAD := 1.0
const MAX_PULL := 180.0
const DEAD_ZONE := 22.0
const FOCUS_SCALE := 0.45
const QUICK_DRAW := 0.07
const QUIVER := ["basic", "agni", "varuna", "vayu", "parvata"]

var rng := RandomNumberGenerator.new()
var left: Dictionary
var right: Dictionary
var projectiles: Array = []
var wind := 0.0
var wind_base := 0.0
var wind_target := 20.0
var gust := 0.0
var gust_next := 0.0
var gust_warn := 0.0
var gust_t := 8.0
var wind_shots := 0
var time := 0.0
var sim_scale := 1.0
var _acc := 0.0
var over := false
var winner := ""
var next_id := 1
var stats := {"shots": 0, "hits": 0, "clashes": 0, "intercepts": 0, "horses_down": 0, "wrecks": 0}
var banner := ""
var banner_t := 0.0
var ai_skill := 0.5
var _ai_timer := 1.5
var _ai_checked := {}
var _ai_pending: Dictionary = {}
# Touch aiming.
var _touch_index := -1
var _touch_start := Vector2.ZERO
var _touch_pos := Vector2.ZERO
var _touch_moved := false
# Presentation (built in _ready; absent in headless simulation).
var hitstop := 0.0
var fx: BattleFx
var rigs: Dictionary = {}
var _sky: DrawProxy
var _ground: DrawProxy


func _init() -> void:
	setup(0)


## Resets to a fresh duel. A non-zero seed makes the whole match reproducible.
func setup(seed_value: int) -> void:
	if seed_value != 0:
		rng.seed = seed_value
	else:
		rng.randomize()
	left = _make_archer("left", 380.0, 1)
	right = _make_archer("right", 1280.0, -1)
	projectiles = []
	stats = {"shots": 0, "hits": 0, "clashes": 0, "intercepts": 0, "horses_down": 0, "wrecks": 0}
	over = false
	winner = ""
	time = 0.0
	_acc = 0.0
	sim_scale = 1.0
	wind_target = rng.randf_range(-50.0, 50.0)
	wind_base = wind_target * 0.4
	wind = wind_base
	gust = 0.0
	gust_warn = 0.0
	gust_t = rng.randf_range(7.0, 12.0)
	wind_shots = 0
	_ai_timer = 1.5
	_ai_checked = {}
	_ai_pending = {}


func _make_archer(side: String, x: float, facing: int) -> Dictionary:
	return {
		"side": side, "x": x, "y": 600.0, "anchor": x, "facing": facing,
		"warrior": "arjuna" if side == "left" else "karna",
		"hp": 100.0, "max_hp": 100.0, "alive": true, "recoil": 0.0,
		"selected": "basic", "aim_angle": Ballistics.rest_angle(facing), "aim_power": 0.0,
		"drawing": false, "reload": 0.6, "stun": 0.0,
		"horses_down": false, "wrecked": false,
		"horse_hp": Structures.HORSE_HP, "chariot_hp": Structures.CHARIOT_HP,
		"horse_hit": 0.0, "chariot_hit": 0.0, "aim_wobble": 0.0,
	}


func foe_of(a: Dictionary) -> Dictionary:
	return right if a["side"] == "left" else left


func surface(x: float) -> float:
	return Ballistics.surface_at(x, [{"anchor": left["anchor"], "y": left["y"]}, {"anchor": right["anchor"], "y": right["y"]}])


func _surface_callable() -> Callable:
	return Callable(self, "surface")


func scale_of(a: Dictionary) -> float:
	return float(a.get("scale", 1.0))


# --- Shooting -----------------------------------------------------------------------------------

func can_shoot(a: Dictionary) -> bool:
	return a["alive"] and not over and a["reload"] <= 0.0 and a["stun"] <= 0.0 and not a.has("queued")


## Looses a shot from `a` at the given aim. Returns the projectile or an empty Dictionary.
func shoot(a: Dictionary, angle: float, power: float, astra: String = "") -> Dictionary:
	if not can_shoot(a):
		return {}
	var id: String = astra if astra != "" else a["selected"]
	var def := Ballistics.astra_def(id)
	var wobble: float = a["aim_wobble"]
	var ang := angle + (rng.randf_range(-wobble, wobble) if wobble > 0.0 else 0.0)
	var pw := clampf(power, 0.1, 1.0)
	var origin := Structures.bow_pos(a, ang)
	var speed := Ballistics.launch_speed(pw, def["speedMul"])
	var p := {
		"id": next_id, "owner": a["side"], "astra": id,
		"x": origin.x + cos(ang) * 24.0, "y": origin.y + sin(ang) * 24.0,
		"vx": cos(ang) * speed, "vy": sin(ang) * speed,
		"radius": float(def["radius"]), "damage": float(def["damage"]),
		"gravityScale": float(def["gravityScale"]), "windScale": float(def["windScale"]),
		"alive": true, "age": 0.0, "assist": false,
	}
	next_id += 1
	projectiles.append(p)
	a["recoil"] = -a["facing"] * 6.0
	a["reload"] = RELOAD
	a["drawing"] = false
	stats["shots"] += 1
	wind_shots += 1
	if wind_shots % 2 == 0:
		var span := 80.0 + 3.0 * 14.0
		wind_target = rng.randf_range(-span, span)
	return p


## Answers an incoming shaft by solving a launch that meets it. `near` prefers a spot on its path.
func intercept(a: Dictionary, shaft: Dictionary, near: Variant = null) -> bool:
	if not can_shoot(a):
		return false
	var opts := {
		"origin": Structures.shoulder(a), "launch_offset": 60.0, "facing": a["facing"], "astra": a["selected"],
		"wind": wind, "surface": _surface_callable(), "target": _incoming_dict(shaft), "lead": QUICK_DRAW,
	}
	if near != null:
		opts["near"] = near
	var sol := Ballistics.solve_intercept(opts)
	if sol.is_empty():
		return false
	# The quick draw takes a beat; the shot is released when it ends, exactly as the solver assumed.
	a["aim_angle"] = sol["angle"]
	a["queued"] = {"t": QUICK_DRAW, "angle": sol["angle"], "power": sol["power"]}
	a["reload"] = maxf(a["reload"], QUICK_DRAW + 0.01)
	return true


func _incoming_dict(p: Dictionary) -> Dictionary:
	return {"x": p["x"], "y": p["y"], "vx": p["vx"], "vy": p["vy"], "gravityScale": p["gravityScale"], "windScale": p["windScale"], "radius": p["radius"]}


## Enemy shafts still flying toward `a` (candidates for interception).
func incoming_for(a: Dictionary) -> Array:
	return projectiles.filter(func(p: Dictionary) -> bool: return p["alive"] and p["owner"] != a["side"])


# --- Simulation ---------------------------------------------------------------------------------

## Advances by `delta` real seconds; runs fixed SIM_STEP updates scaled by Focus slow-motion.
func step(delta: float) -> void:
	if hitstop > 0.0:
		hitstop = maxf(0.0, hitstop - delta)
		banner_t = maxf(0.0, banner_t - delta)
		return
	_acc += delta * sim_scale
	while _acc >= Ballistics.SIM_STEP:
		_acc -= Ballistics.SIM_STEP
		_update(Ballistics.SIM_STEP)
	banner_t = maxf(0.0, banner_t - delta)


func _update(dt: float) -> void:
	if over:
		return
	time += dt
	wind_base = lerpf(wind_base, wind_target, minf(1.0, dt * 1.6))
	_update_gust(dt)
	wind = wind_base + gust
	for a in [left, right]:
		a["reload"] = maxf(0.0, a["reload"] - dt)
		_release_queued(a, dt)
		a["stun"] = maxf(0.0, a["stun"] - dt)
		a["recoil"] *= exp(-dt * 7.0)
		a["horse_hit"] = maxf(0.0, a["horse_hit"] - dt * 3.0)
		a["chariot_hit"] = maxf(0.0, a["chariot_hit"] - dt * 3.0)
		if a["wrecked"]:
			a["aim_wobble"] = 0.05
	_update_ai(dt)
	_update_focus(dt)
	for p in projectiles:
		if p["alive"]:
			_step_projectile(p, dt)
	_resolve_clashes()
	projectiles = projectiles.filter(func(p: Dictionary) -> bool: return p["alive"])


func _release_queued(a: Dictionary, dt: float) -> void:
	if not a.has("queued"):
		return
	var q: Dictionary = a["queued"]
	q["t"] -= dt
	if q["t"] > 0.0:
		return
	a.erase("queued")
	a["reload"] = 0.0
	var p := shoot(a, q["angle"], q["power"])
	if not p.is_empty():
		p["assist"] = true


func _update_gust(dt: float) -> void:
	if gust_warn > 0.0:
		gust_warn -= dt
		if gust_warn <= 0.0:
			gust = gust_next
		return
	if absf(gust) > 0.5:
		gust *= exp(-dt * 0.9)
		return
	gust = 0.0
	gust_t -= dt
	if gust_t <= 0.0:
		gust_t = rng.randf_range(7.0, 12.0)
		gust_next = (-1.0 if rng.randf() < 0.5 else 1.0) * rng.randf_range(32.0, 62.0)
		gust_warn = 0.9
		say(">>> GUST" if gust_next > 0.0 else "GUST <<<", 1.1)


## Slows time while a shaft that will wound the player is in flight, so there is room to answer it.
func _update_focus(dt: float) -> void:
	var target := 1.0
	if not left["alive"] or over:
		sim_scale = 1.0
		return
	for p in incoming_for(left):
		if p["owner"] == "right" and _threatens(left, p):
			target = FOCUS_SCALE
			break
	sim_scale = lerpf(sim_scale, target, minf(1.0, dt * 6.0))


func _threatens(a: Dictionary, p: Dictionary) -> bool:
	var path := Ballistics.project_path(_incoming_dict(p), wind, 1.5, _surface_callable())
	var hits := Structures.body_hits(a, scale_of(a))
	var i := 0
	while i < path.size():
		for h in hits:
			if path[i].distance_to(Vector2(h["x"], h["y"])) < float(h["r"]) + float(p["radius"]):
				return true
		i += 4
	return false


func _step_projectile(p: Dictionary, dt: float) -> void:
	var prev := Vector2(p["x"], p["y"])
	p["age"] += dt
	p["vx"] += wind * p["windScale"] * dt
	p["vy"] += Ballistics.GRAVITY * p["gravityScale"] * dt
	p["x"] += p["vx"] * dt
	p["y"] += p["vy"] * dt
	var foe: Dictionary = left if p["owner"] == "right" else right
	var pos := Vector2(p["x"], p["y"])
	if foe["alive"]:
		for h in Structures.body_hits(foe, scale_of(foe)):
			if pos.distance_to(Vector2(h["x"], h["y"])) <= float(h["r"]) + float(p["radius"]):
				_on_body(p, foe, h["kind"])
				return
		var part := Structures.structure_at(foe, pos.x, pos.y, float(p["radius"]))
		if part != "":
			_on_structure(p, foe, part)
			return
	if pos.y >= surface(pos.x) or pos.x < -200.0 or pos.x > Ballistics.WORLD_W + 200.0:
		p["alive"] = false
		_on_ground(p, prev)


func _on_body(p: Dictionary, foe: Dictionary, kind: String) -> void:
	var def := Ballistics.astra_def(p["astra"])
	var mult := BODY_HEAD_MULT if kind == "head" else (BODY_LIMB_MULT if kind == "limb" else 1.0)
	var dmg: float = p["damage"] * mult
	foe["hp"] -= dmg
	var dir: float = signf(foe["x"] - p["x"])
	foe["recoil"] = clampf(foe["recoil"] + dir * float(def["knockback"]) / 42.0, -30.0, 30.0)
	p["alive"] = false
	stats["hits"] += 1
	if foe["hp"] <= 0.0:
		foe["hp"] = 0.0
		foe["alive"] = false
		over = true
		winner = p["owner"]
		say("%s WINS" % winner.to_upper(), 3.0)
		ended.emit(winner)


func _on_structure(p: Dictionary, foe: Dictionary, part: String) -> void:
	var dmg: float = p["damage"] * 0.5
	p["alive"] = false
	if part == "horse":
		foe["horse_hp"] -= dmg
		foe["horse_hit"] = 1.0
		if foe["horse_hp"] <= 0.0 and not foe["horses_down"]:
			foe["horses_down"] = true
			foe["stun"] = maxf(foe["stun"], 1.2)
			stats["horses_down"] += 1
			say("HORSES DOWN", 1.2)
	else:
		foe["chariot_hp"] -= dmg
		foe["chariot_hit"] = 1.0
		if foe["chariot_hp"] <= 0.0 and not foe["wrecked"]:
			foe["wrecked"] = true
			foe["hp"] = maxf(1.0, foe["hp"] - 8.0)
			foe["stun"] = maxf(foe["stun"], 0.5)
			stats["wrecks"] += 1
			say("CHARIOT WRECKED", 1.2)


func _on_ground(p: Dictionary, _prev: Vector2) -> void:
	var def := Ballistics.astra_def(p["astra"])
	var aoe := float(def.get("aoe", 0.0))
	if aoe <= 0.0:
		return
	if fx != null and p["astra"] in BattleFx.SCORCH_ASTRAS:
		fx.scorch(p["x"])
	var foe: Dictionary = left if p["owner"] == "right" else right
	if not foe["alive"]:
		return
	var chest := Vector2(foe["x"], foe["y"] - 62.0)
	var d := chest.distance_to(Vector2(p["x"], p["y"]))
	if d < aoe:
		foe["hp"] -= float(def.get("aoeDamage", 0.0)) * (1.0 - (d / aoe) * 0.45)
		if foe["hp"] <= 0.0:
			foe["hp"] = 0.0
			foe["alive"] = false
			over = true
			winner = p["owner"]
			ended.emit(winner)


## Mid-air meetings of opposing shafts, resolved head-to-head.
func _resolve_clashes() -> void:
	for i in range(projectiles.size()):
		var a: Dictionary = projectiles[i]
		if not a["alive"]:
			continue
		for j in range(i + 1, projectiles.size()):
			var b: Dictionary = projectiles[j]
			if not b["alive"] or a["owner"] == b["owner"]:
				continue
			if Vector2(a["x"] - b["x"], a["y"] - b["y"]).length() < float(a["radius"]) + float(b["radius"]) + 4.0:
				_on_clash(a, b)
				if not a["alive"]:
					break


func _on_clash(a: Dictionary, b: Dictionary) -> void:
	var da := Ballistics.astra_def(a["astra"])
	var db := Ballistics.astra_def(b["astra"])
	var ma := ClashResolver.clash_mass(a["damage"], a["radius"], da["speedMul"])
	var mb := ClashResolver.clash_mass(b["damage"], b["radius"], db["speedMul"])
	var out := ClashResolver.resolve(a["astra"], b["astra"], ma, mb)
	if out["killA"]:
		a["alive"] = false
	if out["killB"]:
		b["alive"] = false
	for pair in [[a, "keepA"], [b, "keepB"]]:
		var q: Dictionary = pair[0]
		if q["alive"] and out.has(pair[1]):
			q["damage"] *= out[pair[1]]
			q["vx"] *= 0.82
			q["vy"] *= 0.82
	stats["clashes"] += 1
	if a["assist"] or b["assist"]:
		stats["intercepts"] += 1
		say("PERFECT BLOCK", 1.0)
	else:
		say(out["text"], 0.9)
	var mid := Vector2((a["x"] + b["x"]) / 2.0, (a["y"] + b["y"]) / 2.0)
	_flashes.append({"x": mid.x, "y": mid.y, "life": 0.5, "kind": out["kind"]})
	if fx != null:
		fx.shockwave(mid)
		var gd: Node = get_node_or_null("/root/GameData")
		if gd != null and (gd.is_supreme(a["astra"]) or gd.is_supreme(b["astra"])):
			hitstop = 0.2


# --- Opponent (full brain arrives in Milestone 4) -----------------------------------------------

func _update_ai(dt: float) -> void:
	var ai := right
	if not ai["alive"] or not can_shoot(ai):
		return
	# Roll a counter once per incoming shaft (never every tick).
	for p in incoming_for(ai):
		if not _ai_checked.has(p["id"]):
			_ai_checked[p["id"]] = true
			if rng.randf() < 0.22 * (0.5 + ai_skill):
				intercept(ai, p)
				return
	_ai_timer -= dt
	if _ai_timer > 0.0:
		return
	_ai_timer = rng.randf_range(1.6, 2.8)
	var target := Vector2(left["x"], left["y"] - 62.0)
	ai["selected"] = QUIVER[rng.randi() % 2]
	var aim := Ballistics.solve_aim({
		"origin": Structures.bow_pos(ai, ai["aim_angle"]), "facing": ai["facing"], "target": target,
		"wind": wind, "astra": ai["selected"], "skill": ai_skill, "surface": _surface_callable(),
	}, rng)
	ai["aim_angle"] = aim["angle"]
	shoot(ai, aim["angle"], aim["power"])


# --- Messages and effects -----------------------------------------------------------------------

var _flashes: Array = []


func say(text: String, seconds: float) -> void:
	banner = text
	banner_t = seconds


# --- Scene: input, loop, drawing ------------------------------------------------------------------

func _ready() -> void:
	set_physics_process(true)
	_build_presentation()


## Sky / ground backdrops, WarriorRig + BowRig + ChariotRig per side, and BattleFx.
func _build_presentation() -> void:
	_sky = DrawProxy.new()
	_sky.name = "Sky"
	_sky.z_index = -20
	_sky.painter = Callable(self, "_paint_sky")
	add_child(_sky)
	_ground = DrawProxy.new()
	_ground.name = "Ground"
	_ground.z_index = -10
	_ground.painter = Callable(self, "_paint_ground")
	add_child(_ground)
	for a in [left, right]:
		var side: String = a["side"]
		var chariot := ChariotRig.new()
		chariot.name = "Chariot_" + side
		chariot.z_index = -2
		var warrior := WarriorRig.new()
		warrior.name = "Warrior_" + side
		warrior.z_index = -1
		var bow := BowRig.new()
		bow.name = "Bow_" + side
		bow.z_index = -1
		add_child(chariot)
		add_child(warrior)
		add_child(bow)
		var ok_c := chariot.setup()
		var ok_w := warrior.setup(a["warrior"])
		rigs[side] = {"chariot": chariot if ok_c else null, "warrior": warrior if ok_w else null, "bow": bow}
		if not ok_c:
			chariot.queue_free()
		if not ok_w:
			warrior.queue_free()
	fx = BattleFx.new()
	fx.name = "Fx"
	add_child(fx)
	fx.build(self)


func _update_presentation(delta: float) -> void:
	for a in [left, right]:
		var r: Dictionary = rigs.get(a["side"], {})
		if r.is_empty():
			continue
		if r["chariot"] != null:
			r["chariot"].update_rig(a, wind, delta)
		if r["warrior"] != null:
			r["warrior"].visible = a["alive"]
			r["warrior"].update_rig(a, wind, delta)
		r["bow"].update_bow(a, delta)
	if fx != null:
		fx.update(delta, projectiles)
		_sky.modulate.a = fx.sky_alpha()


func _physics_process(delta: float) -> void:
	step(delta)
	_update_presentation(delta)
	for f in _flashes:
		f["life"] -= delta
	_flashes = _flashes.filter(func(f: Dictionary) -> bool: return f["life"] > 0.0)
	queue_redraw()


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		var k: int = event.keycode - KEY_1
		if k >= 0 and k < QUIVER.size():
			left["selected"] = QUIVER[k]
		elif event.keycode == KEY_E:
			_intercept_nearest(null)
		elif event.keycode == KEY_R and over:
			setup(0)
	elif event is InputEventScreenTouch:
		if event.pressed and _touch_index < 0:
			_touch_index = event.index
			_touch_start = event.position
			_touch_pos = event.position
			_touch_moved = false
			left["drawing"] = true
		elif not event.pressed and event.index == _touch_index:
			_release_touch(event.position)
	elif event is InputEventScreenDrag and event.index == _touch_index:
		_touch_pos = event.position
		if _touch_pos.distance_to(_touch_start) > DEAD_ZONE:
			_touch_moved = true
		_update_pull()


func _pull() -> Vector2:
	return _touch_start - _touch_pos


func _update_pull() -> void:
	var pull := _pull()
	if pull.length() <= DEAD_ZONE:
		return
	left["aim_angle"] = pull.angle()
	left["aim_power"] = clampf(pull.length() / MAX_PULL, 0.0, 1.0)


func _release_touch(pos: Vector2) -> void:
	_touch_pos = pos
	var pull := _pull()
	left["drawing"] = false
	_touch_index = -1
	if pull.length() > DEAD_ZONE and _touch_moved:
		shoot(left, pull.angle(), clampf(pull.length() / MAX_PULL, 0.0, 1.0))
		left["aim_power"] = 0.0
	elif not _touch_moved:
		# Taps arrive in screen space; the camera may be zoomed on a Supreme Astra.
		_intercept_nearest(get_canvas_transform().affine_inverse() * pos if is_inside_tree() else pos)


## A tap answers the enemy shaft under the finger, or whose predicted path passes through it.
func _intercept_nearest(at: Variant) -> void:
	var best: Dictionary = {}
	var near: Variant = null
	var best_d := 54.0
	for p in incoming_for(left):
		if at == null:
			best = p
			break
		var d: float = Vector2(p["x"], p["y"]).distance_to(at)
		if d < best_d:
			best_d = d
			best = p
	if best.is_empty() and at != null:
		best_d = 40.0
		for p in incoming_for(left):
			for pt in Ballistics.project_path(_incoming_dict(p), wind, 1.8, _surface_callable()):
				if pt.distance_to(at) < best_d:
					best_d = pt.distance_to(at)
					best = p
					near = pt
	if not best.is_empty():
		intercept(left, best, near)


func _paint_sky(ci: CanvasItem) -> void:
	ci.draw_rect(Rect2(0, 0, Ballistics.WORLD_W, 720), Color(0.12, 0.07, 0.16))


func _paint_ground(ci: CanvasItem) -> void:
	var w := Ballistics.WORLD_W
	var pts := PackedVector2Array([Vector2(0, 760)])
	var x := 0.0
	while x <= w:
		pts.append(Vector2(x, surface(x)))
		x += 20.0
	pts.append(Vector2(w, 760))
	ci.draw_colored_polygon(pts, Color(0.22, 0.14, 0.12))


func _draw() -> void:
	for a in [left, right]:
		_draw_archer(a)
	for p in projectiles:
		draw_circle(Vector2(p["x"], p["y"]), p["radius"] + 3.0, Color(1, 0.9, 0.6, 0.35))
		draw_circle(Vector2(p["x"], p["y"]), p["radius"], Color(1, 0.95, 0.8))
	for f in _flashes:
		draw_arc(Vector2(f["x"], f["y"]), 60.0 * (1.0 - f["life"]) + 10.0, 0.0, TAU, 32, Color(1, 0.95, 0.7, f["life"] * 2.0), 3.0)
	if left["drawing"] and left["aim_power"] > 0.0 and not over:
		var tr := Ballistics.predict({
			"origin": Structures.bow_pos(left, left["aim_angle"]), "angle": left["aim_angle"], "power": left["aim_power"],
			"astra": left["selected"], "wind": wind, "surface": _surface_callable(),
		})
		var i := 0
		while i < tr.size():
			draw_circle(tr[i], 2.0, Color(1, 1, 1, 0.5))
			i += 6
	_draw_hud()


func _draw_archer(a: Dictionary) -> void:
	var f: float = a["facing"]
	var tint := Color(0.85, 0.7, 0.4) if a["side"] == "left" else Color(0.6, 0.7, 0.95)
	var r: Dictionary = rigs.get(a["side"], {})
	var has_chariot: bool = not r.is_empty() and r["chariot"] != null
	var has_warrior: bool = not r.is_empty() and r["warrior"] != null
	if not has_chariot:
		var cb := Structures.chariot_box(a)
		var ccol := Color(0.35, 0.22, 0.12) if not a["wrecked"] else Color(0.2, 0.15, 0.12)
		draw_rect(Rect2(cb["x0"], cb["y0"], cb["x1"] - cb["x0"], cb["y1"] - cb["y0"]), ccol.lightened(a["chariot_hit"] * 0.5))
	var h := Structures.horse_shape(a)
	if not a["horses_down"]:
		draw_set_transform(Vector2(h["x"], h["y"]), 0.0, Vector2(h["rx"], h["ry"]))
		draw_circle(Vector2.ZERO, 1.0, Color(0.3, 0.22, 0.2).lightened(a["horse_hit"] * 0.5))
		draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
	if not a["alive"] or has_warrior:
		return
	var shoulder := Structures.shoulder(a)
	var hip := Vector2(a["x"], a["y"] - 30.0)
	draw_line(hip, shoulder, tint, 8.0)
	draw_circle(shoulder + Vector2(f, -24.0), 12.0, tint)
	var bow := Structures.bow_pos(a, a["aim_angle"])
	draw_line(shoulder, bow, tint.darkened(0.2), 5.0)
	draw_arc(bow, 26.0, a["aim_angle"] - 1.2, a["aim_angle"] + 1.2, 12, Color(0.9, 0.8, 0.5), 3.0)


func _draw_hud() -> void:
	var font := ThemeDB.fallback_font
	for a in [left, right]:
		var bx := 40.0 if a["side"] == "left" else Ballistics.WORLD_W - 440.0
		draw_rect(Rect2(bx, 28, 400, 14), Color(0, 0, 0, 0.5))
		draw_rect(Rect2(bx, 28, 400.0 * a["hp"] / a["max_hp"], 14), Color(0.85, 0.3, 0.25))
	draw_string(font, Vector2(40, 64), "%s   [1-5] astra   [E] intercept" % str(left["selected"]).to_upper(), HORIZONTAL_ALIGNMENT_LEFT, -1, 16)
	var cx := Ballistics.WORLD_W / 2.0
	draw_string(font, Vector2(cx - 60, 40), "WIND %+d" % roundi(wind), HORIZONTAL_ALIGNMENT_CENTER, 120, 18)
	draw_line(Vector2(cx, 54), Vector2(cx + wind * 1.2, 54), Color(0.9, 0.85, 0.7), 4.0)
	if gust_warn > 0.0:
		draw_string(font, Vector2(cx - 80, 90), ">>> GUST COMING <<<" if gust_next > 0.0 else "<<< GUST COMING >>>", HORIZONTAL_ALIGNMENT_CENTER, 160, 16)
	if banner_t > 0.0:
		draw_string(font, Vector2(cx - 200, 150), banner, HORIZONTAL_ALIGNMENT_CENTER, 400, 28)
	if sim_scale < 0.9:
		draw_string(font, Vector2(cx - 100, 190), "F O C U S", HORIZONTAL_ALIGNMENT_CENTER, 200, 16, Color(0.8, 0.9, 1.0))
	if over:
		draw_string(font, Vector2(cx - 200, 360), "Tap or press R to fight again", HORIZONTAL_ALIGNMENT_CENTER, 400, 20)
