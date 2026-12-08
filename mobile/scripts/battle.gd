class_name Battle
extends Node2D
## Milestone 2 duel loop: relative touch slingshot aim, 120 Hz fixed-step flight, wind and gusts,
## mid-air clashes through ClashResolver, shootable horses and chariot, Focus slow-motion and
## tap-to-intercept. Warriors, bows and chariots are skeletal rigs (WarriorRig, BowRig, ChariotRig)
## with BattleFx screen effects; horses and the HUD are still placeholder drawing. All simulation lives in
## step(), which needs no scene tree, so headless tests drive it directly.

signal ended(winner: String)
## A divine astra is about to be loosed: the app plays the mantra cut-in, then calls finish_cast().
signal cast_started(side: String, astra: String)

const BODY_HEAD_MULT := 2.0
const BODY_LIMB_MULT := 0.6
const RELOAD := 1.0
const MAX_PULL := 180.0
const DEAD_ZONE := 22.0
const FOCUS_SCALE := 0.45
const QUICK_DRAW := 0.07
const QUIVER := ["basic", "agni", "varuna", "vayu", "parvata"]
const DODGE_REACH := 76.0
const DODGE_COOLDOWN := 2.4
const TAPAS_START := 30.0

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
var _ai: Dictionary = {}
var _ai_dodge_t := 0.0
# Match setup (see setup()): "practice" is free of Tapas costs, seals and warrior passives.
var mode := "practice"
var difficulty := "normal"
var campaign_used: Dictionary = {}
var dealt := 0.0
var heads := 0
var taken := 0.0
var active_time := 0.0
var foe_def: Dictionary = {}
# Touch aiming.
var _touch_index := -1
var _touch_start := Vector2.ZERO
var _touch_pos := Vector2.ZERO
var _touch_moved := false
# Presentation (built in _ready; absent in headless simulation).
var hitstop := 0.0
var paused := false
## Set by the app: divine astras pause the duel for a mantra cut-in before they fly.
var cutin_enabled := false
var pending_cast: Dictionary = {}
var _cast_release := false
var focus_hold := false  # the invoke drawer holds Focus slow-motion
var _flashes: Array = []
var fx: BattleFx
var rigs: Dictionary = {}
var _sky: DrawProxy
var _ground: DrawProxy


func _init() -> void:
	setup(0)


## Resets to a fresh duel. A non-zero seed makes the whole match reproducible.
##
## `opts` (all optional) configures a campaign-style duel:
##   mode "duel" | "practice", warrior, bow, hotbar, blessed, tapas, difficulty, used (campaign seals),
##   foe (a LADDER entry). Without opts the match is a free-for-all with no costs or passives.
func setup(seed_value: int, opts: Dictionary = {}) -> void:
	if seed_value != 0:
		rng.seed = seed_value
	else:
		rng.randomize()
	mode = opts.get("mode", "practice")
	difficulty = opts.get("difficulty", "normal")
	campaign_used = opts.get("used", {})
	foe_def = opts.get("foe", {})
	dealt = 0.0
	heads = 0
	taken = 0.0
	active_time = 0.0
	_ai = {}
	_ai_dodge_t = 0.0
	left = _make_archer("left", 380.0, 1, _player_cfg(opts))
	right = _make_archer("right", 1280.0, -1, _foe_cfg(opts))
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
	

func _gd() -> Node:
	return (Engine.get_main_loop() as SceneTree).root.get_node("GameData")


func _player_cfg(opts: Dictionary) -> Dictionary:
	var wid: String = opts.get("warrior", "")
	var gd := _gd()
	var c := {"warrior": wid if wid != "" else "arjuna", "rig": wid if wid != "" else "arjuna", "name": "Arjuna", "hp": 100.0, "bow": opts.get("bow", "default"),
		"tapas": float(opts.get("tapas", 100.0)), "diff": 0, "skill": 0.5, "aggression": 0.5,
		"hotbar": opts.get("hotbar", QUIVER), "blessed": opts.get("blessed", QUIVER)}
	if wid != "" and gd.warriors.has(wid):
		c["name"] = gd.warriors[wid]["name"]
		if mode == "duel":
			c["hp"] = float(gd.warriors[wid]["hp"])
	return c


func _foe_cfg(opts: Dictionary) -> Dictionary:
	var gd := _gd()
	var c := {"warrior": "karna", "rig": "karna", "name": "Karna", "hp": 100.0, "bow": "default", "tapas": 100.0,
		"diff": 3, "skill": ai_skill, "aggression": 0.5, "hotbar": QUIVER, "blessed": QUIVER}
	if foe_def.is_empty():
		return c
	var wid: String = foe_def["warriorId"]
	var tuned := Progression.tune_opponent(foe_def, difficulty)
	c["name"] = foe_def["name"]
	c["warrior"] = wid
	# Opponents without a warrior identity borrow a rig: Jayadratha has his own, Susharma an archer's.
	c["rig"] = wid if wid != "none" else ("jayadratha" if foe_def["name"] == "Jayadratha" else "ekalavya")
	c["hp"] = float(gd.warriors[wid]["hp"]) if gd.warriors.has(wid) else 100.0
	c["diff"] = int(foe_def["diff"])
	c["skill"] = float(tuned["skill"])
	c["tapas"] = float(tuned["tapas"])
	c["aggression"] = float(foe_def.get("aggression", 0.5))
	var all: Array = gd.astra_order.duplicate()
	c["hotbar"] = all
	c["blessed"] = all
	return c


func _make_archer(side: String, x: float, facing: int, cfg: Dictionary) -> Dictionary:
	var wid: String = cfg["warrior"]
	var body_scale: float = float(_gd().body_scale.get(wid, 1.0)) if mode == "duel" else 1.0
	return {
		"side": side, "x": x, "y": 600.0, "anchor": x, "facing": facing,
		"warrior": wid, "rig": cfg["rig"], "name": cfg["name"], "bow": cfg["bow"], "tapas": cfg["tapas"],
		"diff": cfg["diff"], "skill": cfg["skill"], "aggression": cfg["aggression"],
		"hotbar": cfg["hotbar"], "blessed": cfg["blessed"], "scale": body_scale,
		"dodge_cd": 0.0, "dodge_to": null, "grace": 0.0, "iccha_used": false,
		"hp": cfg["hp"], "max_hp": cfg["hp"], "alive": true, "recoil": 0.0,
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
	return a["alive"] and not over and a["reload"] <= 0.0 and a["stun"] <= 0.0 and not a.has("queued") and not a.get("casting", false)


## What `a` would actually loose for `id`, without paying: a spent seal or too little Tapas means basic.
func _effective_astra(a: Dictionary, id: String) -> String:
	if mode != "duel" or id == "basic":
		return id
	if Progression.is_spent(campaign_used, a, id):
		return "basic"
	if float(a["tapas"]) < float(Progression.tapas_cost(a["warrior"], id, a["bow"])):
		return "basic"
	return id


func _wants_cut_in(a: Dictionary, id: String) -> bool:
	if not cutin_enabled or _cast_release or id == "basic":
		return false
	var gd := _gd()
	if not gd.mantras.has(id):
		return false
	var ps: Node = (Engine.get_main_loop() as SceneTree).root.get_node("ProfileStore")
	if ps.settings.get("skipMantras", false):
		return false
	# A quick-counter (assisted) shot skips the cut-in unless it is a Supreme astra.
	return not a.get("assist_fire", false) or gd.is_supreme(id)


func _begin_cast(a: Dictionary, angle: float, power: float, id: String) -> void:
	a["drawing"] = false
	a["casting"] = true
	pending_cast = {"a": a, "angle": angle, "power": power, "astra": id}
	cast_started.emit(a["side"], id)


## Looses the astra that was held for its mantra cut-in. Returns the projectile (or {}).
func finish_cast() -> Dictionary:
	if pending_cast.is_empty():
		return {}
	var c := pending_cast
	pending_cast = {}
	var a: Dictionary = c["a"]
	a.erase("casting")
	_cast_release = true
	var p := shoot(a, c["angle"], c["power"], c["astra"])
	_cast_release = false
	return p


## Looses a shot from `a` at the given aim. Returns the projectile or an empty Dictionary.
func shoot(a: Dictionary, angle: float, power: float, astra: String = "") -> Dictionary:
	if not can_shoot(a):
		return {}
	var wanted: String = _effective_astra(a, astra if astra != "" else a["selected"])
	if _wants_cut_in(a, wanted):
		_begin_cast(a, angle, power, wanted)
		return {}
	var id: String = _pay_for(a, astra if astra != "" else a["selected"])
	var def := Ballistics.astra_def(id)
	var bow: Dictionary = _gd().bows.get(a["bow"], {})
	var wobble: float = a["aim_wobble"]
	var ang := angle + (rng.randf_range(-wobble, wobble) if wobble > 0.0 else 0.0)
	var pw := clampf(power, 0.1, 1.0)
	var origin := Structures.bow_pos(a, ang)
	var speed := Ballistics.launch_speed(pw, float(def["speedMul"]) * float(bow.get("speedMul", 1.0)))
	var p := {
		"id": next_id, "owner": a["side"], "astra": id,
		"x": origin.x + cos(ang) * 24.0, "y": origin.y + sin(ang) * 24.0,
		"vx": cos(ang) * speed, "vy": sin(ang) * speed,
		"radius": float(def["radius"]), "damage": float(def["damage"]) * float(bow.get("damageMul", 1.0)),
		"knock_mul": float(bow.get("knockMul", 1.0)),
		"gravityScale": float(def["gravityScale"]), "windScale": float(def["windScale"]),
		"alive": true, "age": 0.0, "assist": false,
	}
	next_id += 1
	projectiles.append(p)
	a["recoil"] = -a["facing"] * 6.0
	a["reload"] = RELOAD
	a["drawing"] = false
	stats["shots"] += 1
	_feedback("release", "medium" if a["side"] == "left" else "")
	wind_shots += 1
	if wind_shots % 2 == 0:
		var span := 80.0 + 3.0 * 14.0
		wind_target = rng.randf_range(-span, span)
	return p


## Charges Tapas for an astra and applies the once-per-campaign seal. Practice is free. Returns the
## astra actually loosed: a spent seal or an empty Tapas pool falls back to the plain arrow.
func _pay_for(a: Dictionary, id: String) -> String:
	if mode != "duel" or id == "basic":
		return id
	if Progression.is_spent(campaign_used, a, id):
		if a["side"] == "left":
			say("SEALED FOR CAMPAIGN", 1.4)
		a["selected"] = "basic"
		return "basic"
	var cost := float(Progression.tapas_cost(a["warrior"], id, a["bow"]))
	if float(a["tapas"]) < cost:
		if a["side"] == "left":
			say("NOT ENOUGH TAPAS", 1.2)
		a["selected"] = "basic"
		return "basic"
	a["tapas"] = clampf(float(a["tapas"]) - cost, 0.0, Progression.TAPAS_MAX)
	Progression.mark_spent(campaign_used, a, id)
	if Progression.is_spent(campaign_used, a, a["selected"]):
		a["selected"] = "basic"
	return id


## Presentation-only feedback: procedural SFX and haptics. Silent in headless simulation (fx == null).
func _feedback(sfx: String, haptic: String = "") -> void:
	if fx == null:
		return
	var root := (Engine.get_main_loop() as SceneTree).root
	if sfx != "":
		root.get_node("AudioManager").play_sfx(sfx)
	if haptic != "":
		root.get_node("Haptics").call(haptic)


func max_pull(a: Dictionary) -> float:
	return MAX_PULL * float(_gd().bows.get(a["bow"], {}).get("reachMul", 1.0))


func cost_of(a: Dictionary, id: String) -> int:
	return Progression.tapas_cost(a["warrior"], id, a["bow"]) if mode == "duel" else 0


func is_spent(a: Dictionary, id: String) -> bool:
	return mode == "duel" and Progression.is_spent(campaign_used, a, id)


## Chooses an astra from the quiver or the invoke drawer. Returns "" on success, else why not.
## With `answer`, a shaft already flying at `a` is met at once (the quick-counter).
func select_astra(a: Dictionary, id: String, answer: bool = false) -> String:
	if not a["blessed"].has(id):
		return "unattained"
	if is_spent(a, id):
		return "sealed"
	if mode == "duel" and float(a["tapas"]) < float(cost_of(a, id)):
		return "tapas"
	a["selected"] = id
	if answer and can_shoot(a):
		var foes := incoming_for(a).filter(func(p: Dictionary) -> bool: return p["vx"] * a["facing"] < 0.0)
		foes.sort_custom(func(u: Dictionary, v: Dictionary) -> bool: return absf(u["x"] - a["x"]) < absf(v["x"] - a["x"]))
		if not foes.is_empty():
			intercept(a, foes[0])
	return ""


## An affordable, unspent true counter blessed on `a` that is NOT on its quiver bar, aimed at a
## shaft now flying at it. Returns {id, cost} or {} (drives the contextual INVOKE pill).
func off_quiver_counter(a: Dictionary) -> Dictionary:
	if not a["alive"]:
		return {}
	for p in incoming_for(a):
		if p["vx"] * a["facing"] >= 0.0:
			continue
		for cid in ClashResolver.counters_for(p["astra"]):
			if a["hotbar"].has(cid) or not a["blessed"].has(cid) or is_spent(a, cid):
				continue
			var cost := cost_of(a, cid)
			if mode == "duel" and float(a["tapas"]) < float(cost):
				continue
			return {"id": cid, "cost": cost}
	return {}


## A quick sidestep along the chariot track; costs only a cooldown. Brief i-frames at the start.
func dodge(a: Dictionary, dir: int) -> bool:
	if not a["alive"] or over or a["dodge_cd"] > 0.0 or a["horses_down"] or a["stun"] > 0.0:
		return false
	var to := clampf(float(a["x"]) + dir * DODGE_REACH, a["anchor"] - 84.0, a["anchor"] + 84.0)
	if absf(to - a["x"]) < 12.0:
		return false
	a["dodge_to"] = to
	a["dodge_cd"] = DODGE_COOLDOWN
	a["grace"] = maxf(a["grace"], 0.08)
	_feedback("dodge", "light" if a["side"] == "left" else "")
	return true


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
	if paused or not pending_cast.is_empty():
		return  # paused, or frozen for a mantra cut-in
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
	if left["alive"] and right["alive"]:
		active_time += dt
	wind_base = lerpf(wind_base, wind_target, minf(1.0, dt * 1.6))
	_update_gust(dt)
	wind = wind_base + gust
	for a in [left, right]:
		a["reload"] = maxf(0.0, a["reload"] - dt)
		_release_queued(a, dt)
		a["stun"] = maxf(0.0, a["stun"] - dt)
		a["recoil"] *= exp(-dt * 7.0)
		a["dodge_cd"] = maxf(0.0, a["dodge_cd"] - dt)
		a["grace"] = maxf(0.0, a["grace"] - dt)
		_update_dodge(a, dt)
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


func _update_dodge(a: Dictionary, dt: float) -> void:
	if a["dodge_to"] == null:
		return
	var gap: float = float(a["dodge_to"]) - float(a["x"])
	if absf(gap) < 1.0 or a["horses_down"]:
		a["x"] = a["dodge_to"] if not a["horses_down"] else a["x"]
		a["dodge_to"] = null
		return
	a["x"] += gap * minf(1.0, dt * 9.0)  # ease-out burst


func _release_queued(a: Dictionary, dt: float) -> void:
	if not a.has("queued"):
		return
	var q: Dictionary = a["queued"]
	q["t"] -= dt
	if q["t"] > 0.0:
		return
	a.erase("queued")
	a["reload"] = 0.0
	a["assist_fire"] = true
	var p := shoot(a, q["angle"], q["power"])
	a.erase("assist_fire")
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
	var target := FOCUS_SCALE if focus_hold else 1.0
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
	if foe["grace"] > 0.0:
		p["alive"] = false  # i-frames: the shaft passes through harmlessly
		return
	var attacker: Dictionary = left if p["owner"] == "left" else right
	var head_mult := BODY_HEAD_MULT
	var torso_mult := 1.0
	if mode == "duel":
		if foe["warrior"] == "ravana":
			head_mult = 1.3  # ten heads
		if attacker["warrior"] == "ekalavya":
			head_mult = 2.6
		if foe["warrior"] == "karna" and not def.get("supreme", false):
			torso_mult = 0.7  # Kavacha
	var mult := head_mult if kind == "head" else (BODY_LIMB_MULT if kind == "limb" else torso_mult)
	var dmg: float = p["damage"] * mult
	foe["hp"] -= dmg
	var dir: float = signf(foe["x"] - p["x"])
	var knock: float = float(def["knockback"]) * float(p.get("knock_mul", 1.0))
	if mode == "duel" and foe["warrior"] == "kumbhakarna":
		knock *= 0.35
	foe["recoil"] = clampf(foe["recoil"] + dir * knock / 42.0, -30.0, 30.0)
	p["alive"] = false
	stats["hits"] += 1
	_feedback("wound" if kind != "limb" else "thud", ("heavy" if kind == "head" else "medium") if foe["side"] == "left" or attacker["side"] == "left" else "")
	if attacker["side"] == "left":
		dealt += dmg
		if kind == "head":
			heads += 1
	else:
		taken += dmg
	if mode == "duel":
		attacker["tapas"] = clampf(float(attacker["tapas"]) + clampf(dmg * 0.35, 3.0, 14.0), 0.0, Progression.TAPAS_MAX)
	if foe["hp"] <= 0.0:
		if mode == "duel" and foe["warrior"] == "bhishma" and not foe["iccha_used"]:
			# Iccha Mrityu: once a match a killing blow leaves him at 1 HP, with Tapas and grace.
			foe["iccha_used"] = true
			foe["hp"] = 1.0
			foe["tapas"] = clampf(float(foe["tapas"]) + 50.0, 0.0, Progression.TAPAS_MAX)
			foe["grace"] = 0.9
			if foe["side"] == "right":
				say("ICCHA MRITYU", 1.4)
			return
		foe["hp"] = 0.0
		foe["alive"] = false
		over = true
		winner = p["owner"]
		say("%s WINS" % winner.to_upper(), 3.0)
		ended.emit(winner)


func _on_structure(p: Dictionary, foe: Dictionary, part: String) -> void:
	var dmg: float = p["damage"] * 0.5
	p["alive"] = false
	_feedback("thud")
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
			_feedback("ting", "heavy")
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


func supreme_pair(a: Dictionary, b: Dictionary) -> bool:
	var gd := _gd()
	return gd.is_supreme(a["astra"]) or gd.is_supreme(b["astra"])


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
		_feedback("bell", "heavy" if supreme_pair(a, b) else "medium")
		fx.shockwave(mid)
		var gd := _gd()
		var is_sup: bool = gd.is_supreme(a["astra"]) or gd.is_supreme(b["astra"])
		fx.spawn_vfx(mid, a["astra"] if a["astra"] != "basic" else b["astra"], 1.15, is_sup)
		for side in rigs.keys():
			var w: WarriorRig = rigs[side].get("warrior")
			if w != null:
				var d := w.position - mid
				var falloff := clampf(1.0 - d.length() / 1100.0, 0.25, 1.0)
				w.impulse_shockwave(d.normalized(), (340.0 if is_sup else 170.0) * falloff)
		if is_sup:
			hitstop = 0.2


# --- Opponent (AiBrain: latched counters, solver-based interception, slewed aim) ----------------

func _can_use_for(a: Dictionary) -> Callable:
	return func(id: String) -> bool: return not is_spent(a, id)


func _update_ai(dt: float) -> void:
	var ai := right
	if not ai["alive"]:
		return
	_ai_dodge_t -= dt
	if _ai_dodge_t <= 0.0:
		_ai_dodge_t = 1.0 / 11.0
		_ai_dodge()
	if not can_shoot(ai):
		_ai = {}
		if not ai.has("queued"):
			ai["drawing"] = false
		return
	if _ai.is_empty():
		var incoming := incoming_for(ai)
		if not incoming.is_empty():
			# Roll the counter once per incoming shaft, never every tick.
			var fresh := incoming.filter(func(p: Dictionary) -> bool: return not _ai_checked.has(p["id"]))
			if fresh.is_empty():
				return
			for p in fresh:
				_ai_checked[p["id"]] = true
			var counter := AiBrain.pick_counter(ai, fresh, _can_use_for(ai), rng)
			if counter.is_empty():
				return
			_plan_ai(counter["astra"], true, counter["target"])
		else:
			_ai_checked.clear()
			_plan_ai(AiBrain.pick_offense(ai, left["hp"], _can_use_for(ai), rng), false, {})
		return
	_ai["timer"] -= dt
	var plan := _ai
	if plan["stage"] == "think":
		ai["aim_angle"] += Ballistics.wrap_angle(plan["angle"] - ai["aim_angle"]) * minf(1.0, dt * 6.0)
		if plan["timer"] <= 0.0:
			plan["stage"] = "draw"
			plan["timer"] = 0.36
			ai["drawing"] = true
			ai["selected"] = plan["astra"]
	else:
		var t := 1.0 - maxf(0.0, plan["timer"]) / 0.36
		ai["drawing"] = true
		ai["aim_angle"] += Ballistics.wrap_angle(plan["angle"] - ai["aim_angle"]) * minf(1.0, dt * 14.0)
		ai["aim_power"] = plan["power"] * minf(1.0, t)
		ai["selected"] = plan["astra"]
		if plan["timer"] <= 0.0:
			_ai = {}
			ai["drawing"] = false
			shoot(ai, plan["angle"], plan["power"])
			ai["aim_power"] = 0.0


func _plan_ai(astra: String, counter: bool, target: Dictionary) -> void:
	var ai := right
	ai["selected"] = astra
	var hurry := maxf(0.12, 0.48 - int(ai["diff"]) * 0.06) if counter else 0.55 + (1.0 - float(ai["skill"])) * 0.55
	var solved := {"angle": Ballistics.rest_angle(ai["facing"]), "power": 0.75}
	var done := false
	if counter and not target.is_empty() and target["alive"] and astra != "garuda" and astra != "narayana":
		var sol := Ballistics.solve_intercept({
			"origin": Structures.shoulder(ai), "launch_offset": 60.0, "facing": ai["facing"], "astra": astra,
			"wind": wind, "surface": _surface_callable(), "target": _incoming_dict(target), "lead": hurry + 0.36,
		})
		if not sol.is_empty():
			var err := (1.0 - float(ai["skill"])) * 0.08
			solved = {"angle": sol["angle"] + rng.randf_range(-err, err), "power": clampf(sol["power"] + rng.randf_range(-err, err) * 0.3, 0.25, 1.0)}
			done = true
	if not done:
		solved = Ballistics.solve_aim({
			"origin": Structures.bow_pos(ai, Ballistics.rest_angle(ai["facing"])), "facing": ai["facing"],
			"target": Vector2(left["x"], left["y"] - 62.0), "wind": wind, "astra": astra,
			"skill": ai["skill"], "surface": _surface_callable(),
		}, rng)
	if ai["stun"] > 0.0:
		return
	_ai = {"angle": solved["angle"], "power": solved["power"], "astra": astra, "timer": hurry + ai["stun"], "stage": "think"}


## The AI steps out of the way of a shaft that will reach its chariot's line (throttled to ~11 Hz).
func _ai_dodge() -> void:
	var ai := right
	if ai["dodge_cd"] > 0.0 or ai["horses_down"] or ai["stun"] > 0.0 or int(ai["diff"]) < 2:
		return
	for p in projectiles:
		if not p["alive"] or p["owner"] != "left":
			continue
		var pts := Ballistics.project_path(_incoming_dict(p), wind, 1.2, _surface_callable())
		var chest := Vector2(ai["x"], ai["y"] - 62.0)
		var nearest := INF
		var at := 0
		var i := 0
		while i < pts.size():
			var d := pts[i].distance_to(chest)
			if d < nearest:
				nearest = d
				at = i
			i += 4
		if nearest < 78.0 and at * Ballistics.SIM_STEP < 0.95 and rng.randf() < 0.1 * (int(ai["diff"]) + float(ai["skill"]) * 4.0):
			dodge(ai, -1 if pts[at].x > ai["x"] else 1)
			return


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
		var ok_w := warrior.setup(a["rig"])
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
		if k >= 0 and k < left["hotbar"].size():
			select_astra(left, left["hotbar"][k])
		elif event.keycode == KEY_E:
			_intercept_nearest(null)
		elif event.keycode == KEY_Q:
			var c := off_quiver_counter(left)
			if not c.is_empty():
				select_astra(left, c["id"], true)
		elif event.keycode == KEY_A:
			dodge(left, -1)
		elif event.keycode == KEY_D:
			dodge(left, 1)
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
	var before: float = left["aim_power"]
	left["aim_power"] = clampf(pull.length() / max_pull(left), 0.0, 1.0)
	# Light ticks as the draw passes half and full tension.
	if (before < 0.5 and left["aim_power"] >= 0.5) or (before < 1.0 and left["aim_power"] >= 1.0):
		_feedback("draw", "light")


func _release_touch(pos: Vector2) -> void:
	_touch_pos = pos
	var pull := _pull()
	left["drawing"] = false
	_touch_index = -1
	if pull.length() > DEAD_ZONE and _touch_moved:
		shoot(left, pull.angle(), clampf(pull.length() / max_pull(left), 0.0, 1.0))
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
		draw_string(font, Vector2(cx - 450, 330), banner, HORIZONTAL_ALIGNMENT_CENTER, 900, 28)
	if sim_scale < 0.9:
		draw_string(font, Vector2(cx - 100, 370), "F O C U S", HORIZONTAL_ALIGNMENT_CENTER, 200, 16, Color(0.8, 0.9, 1.0))
	if over:
		draw_string(font, Vector2(cx - 200, 360), "Tap or press R to fight again", HORIZONTAL_ALIGNMENT_CENTER, 400, 20)
