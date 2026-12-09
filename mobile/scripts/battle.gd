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
## The player's own shaft met an enemy shaft by quick-counter or manual shot and blocked it.
signal perfect_block(astra: String)

const GARUDA_CLIMB_MUL := 1.15
const GARUDA_DIVE_SPEED := 1080.0
const GARUDA_MIN_POWER := 0.62
const SHAFT_DEFAULTS := {"phantom": false, "child": false, "diving": false, "dive_x": 0.0, "pierce": false, "pierced": false, "disc": false}
const BODY_HEAD_MULT := 2.0
const BODY_LIMB_MULT := 0.6
const RELOAD := 1.0
## Whole-duel speed by the "Game speed" setting. Below 1 slows every shaft, draw and reload alike.
const PACES := {"slow": 0.65, "normal": 0.8, "fast": 1.0}
## The longest frame the sim will catch up on; a hitch or a return from the background never fast-forwards.
const MAX_FRAME := 0.1
## Radius around a tap within which an incoming shaft is picked for a quick intercept.
const INTERCEPT_RADIUS := 96.0
## Extra seconds the opponent waits before an opening shot, by difficulty.
const AI_PACE := {"easy": 1.2, "normal": 0.75, "hard": 0.4}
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
var zones: Array = []  # fire zones: {x, y, r, life, max, dps, owner}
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
var pace := 0.8
var _hinted := false  # the intercept hint is shown once per duel, on the first threat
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
## Learned opponent (Milestone 11): null means the rule-based AiBrain plays. player_hist is the
## player's recent astra events ([astra_index, was_counter]) that the policy's GRU reads.
var ai_policy: AiPolicy
var player_hist: Array = []
var _ai_hold := 0.0
var ai_trace: Array = []  # what the policy chose, newest last (tests and debugging read this)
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
var bursts: Array = []  # painted effect bursts: {x, y, row, sheet, size, life, max, angle, ax}
var floaters: Array = []  # floating damage numbers
var _horses: DrawProxy
var _shafts: DrawProxy
var _glow: DrawProxy
var _fore: DrawProxy
var fx: BattleFx
var atmosphere: BattleAtmosphere
var bosses: BossPhaseController
var mech: ChapterMechanics
var choice: Dictionary = {}  # a pending Dharma-Sankata style decision; the duel waits for it
var kill_cam := 0.0
var trial: TrialController  # a Tapasya trial's rules, when this battle is one
var rules: Dictionary = {}  # Dharma Yuddha constraints: no_supreme, no_dodge, plain_only, spare_horses, true_counters
var violations: Array = []  # [rule_id, text] pairs broken by the player
var tapas_spent := 0.0
var puzzle_shafts: Array = []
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
	pace = float(PACES.get(opts.get("speed", "normal"), 0.8))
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
	stats = {"shots": 0, "hits": 0, "clashes": 0, "intercepts": 0, "horses_down": 0, "wrecks": 0, "player_shots": 0}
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
	player_hist = []
	_ai_hold = 0.0
	ai_trace = []
	ai_policy = AiPolicy.default() if opts.get("policy", false) else null
	choice = {}
	kill_cam = 0.0
	trial = null
	rules = opts.get("rules", {})
	violations = []
	tapas_spent = 0.0
	bosses = null
	mech = null
	_apply_challenge_opts(opts)
	if mode == "duel" and not foe_def.is_empty():
		mech = ChapterMechanics.new()
		mech.setup(self, str(foe_def["name"]))
		bosses = BossPhaseController.new()
		bosses.setup(self, str(foe_def["name"]))
		bosses.phase_entered.connect(mech.on_phase)
	

## Milestone 9 options: Gauntlet boons, hand-set HP, and a puzzle's pre-flung shafts.
func _apply_challenge_opts(opts: Dictionary) -> void:
	if opts.has("foe_hp"):
		right["hp"] = float(opts["foe_hp"])
		right["max_hp"] = float(opts["foe_hp"])
	if opts.has("player_hp"):
		left["max_hp"] = float(opts["player_hp"])
		left["hp"] = float(opts["player_hp"])
	if opts.has("player_hp_frac"):
		left["hp"] = float(left["max_hp"]) * float(opts["player_hp_frac"])
	if opts.has("foe_hotbar"):
		right["hotbar"] = opts["foe_hotbar"]
		right["blessed"] = opts["foe_hotbar"]
	var boons: Array = opts.get("boons", [])
	if not boons.is_empty():
		Challenges.apply_boons(boons, left)
		var f := Challenges.boon_flags(boons)
		left["spark_boon"] = f["spark_boon"]
		left["armor_regen"] = f["armor_regen"]
	puzzle_shafts = opts.get("shafts", [])
	for s in puzzle_shafts:
		var ps := _spawn(right, str(s["astra"]), PI, 0.5)
		ps["x"] = float(s["x"])
		ps["y"] = float(s["y"])
		ps["vx"] = -90.0
		ps["vy"] = 0.0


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
		"burn": 0.0, "burn_dps": 0.0, "poison": 0.0, "poison_dps": 0.0, "blind": 0.0, "veil": 0.0,
		"shot_lock": 0.0, "narayana": 0.0, "bowed": false, "enraged": false, "basic_count": 0, "volley": {}, "regen_t": 0.0,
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
	return a["alive"] and not over and a["reload"] <= 0.0 and a["stun"] <= 0.0 and a["shot_lock"] <= 0.0 and not a["bowed"] and not a.has("queued") and not a.get("casting", false)


## What `a` would actually loose for `id`, without paying: a spent seal or too little Tapas means basic.
func _effective_astra(a: Dictionary, id: String) -> String:
	if id != "basic" and a["side"] == "left":
		if rules.get("plain_only", false) or (rules.get("no_supreme", false) and _gd().is_supreme(id)):
			return "basic"  # the vow forbids it
	if mode != "duel" or id == "basic":
		return id
	if Progression.is_spent(campaign_used, a, id):
		return "basic"
	if float(a["tapas"]) < float(cost_of(a, id)):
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
	if a["side"] == "left" and rules.get("true_counters", false) and id != "basic" and not _answers_inbound(a, id):
		_violate("true_counters", "Astra loosed without need")
	var bow: Dictionary = _gd().bows.get(a["bow"], {})
	var wobble: float = a["aim_wobble"]
	var ang := angle + (rng.randf_range(-wobble, wobble) if wobble > 0.0 else 0.0)
	var pw := clampf(power, 0.1, 1.0)
	var foe := foe_of(a)
	if a["narayana"] > 0.0 and not a["bowed"] and id != "narayana":
		a["enraged"] = true  # defying the Narayanastra: it doubles upon the defiant
		if a["side"] == "left":
			say("THE SKY ANSWERS", 1.4)
	if a["wrecked"]:
		ang += rng.randf_range(-0.05, 0.05)
	if a["side"] == "left":
		player_hist.append([_gd().astra_order.find(id), 1 if _answers_inbound(a, id) else 0])
		if player_hist.size() > AiPolicy.HIST_LEN:
			player_hist.pop_front()
	var p := _spawn(a, id, ang, pw)
	if id == "bhargava":
		a["volley"] = {"left": 4, "t": 0.11, "angle": ang, "power": pw}
	if id == "twashtra" and not _immune_illusion(foe):
		for off in [-0.2, -0.08, 0.16]:
			_spawn(a, "twashtra", ang + off, pw * rng.randf_range(0.92, 1.0), true)
	if id == "basic":
		a["basic_count"] += 1
		if mode == "duel" and a["warrior"] == "arjuna" and a["basic_count"] % 3 == 0:
			_spawn(a, "basic", ang + a["facing"] * 0.09, pw * 0.96)  # the Gandiva twin
	if mode == "duel" and a["warrior"] == "indrajit" and id != "basic":
		a["veil"] = 2.5  # Maya: he slips out of sight after loosing an astra
	a["recoil"] = -a["facing"] * 6.0
	a["reload"] = RELOAD
	a["drawing"] = false
	stats["shots"] += 1
	if a["side"] == "left":
		stats["player_shots"] = int(stats.get("player_shots", 0)) + 1
		if id != "basic":
			stats["astra_shots"] = int(stats.get("astra_shots", 0)) + 1
	_feedback("release", "medium" if a["side"] == "left" else "")
	if fx != null:  # the whoosh is pitched by how fast the shaft left the string
		(Engine.get_main_loop() as SceneTree).root.get_node("AudioManager").play_sfx("whoosh", -9.0, 0.7 + Vector2(float(p["vx"]), float(p["vy"])).length() / 1800.0)
	wind_shots += 1
	if wind_shots % 2 == 0:
		var span := 80.0 + 3.0 * 14.0
		wind_target = rng.randf_range(-span, span)
	return p


## True when `id` is a counter to a shaft that is currently flying at `a`.
func _answers_inbound(a: Dictionary, id: String) -> bool:
	for p in incoming_for(a):
		if ClashResolver.counters_for(p["astra"]).has(id):
			return true
	return false


func _violate(rule_id: String, text: String) -> void:
	violations.append([rule_id, text])
	say("ADHARMA  -  %s" % text.to_upper(), 1.6)


func _immune_illusion(a: Dictionary) -> bool:
	return mode == "duel" and a["warrior"] == "kumbhakarna"


func _immune_sleep(a: Dictionary) -> bool:
	return mode == "duel" and (a["warrior"] == "kumbhakarna" or a["warrior"] == "drona")


## Creates one shaft from `a`. Garuda climbs steeply first and remembers where to dive; a phantom
## (Twashtra decoy) carries no damage.
func _spawn(a: Dictionary, id: String, ang: float, pw: float, phantom: bool = false) -> Dictionary:
	var def := Ballistics.astra_def(id)
	var bow: Dictionary = _gd().bows.get(a["bow"], {})
	var launch := ang
	var mul := float(def["speedMul"]) * float(bow.get("speedMul", 1.0))
	var dive_x := 0.0
	var origin := Structures.bow_pos(a, ang)
	if id == "garuda" and not phantom:
		var facing: int = a["facing"]
		var c := cos(ang)
		var fwd := c if c * facing > 0.12 else facing * 0.22
		dive_x = origin.x + fwd * (340.0 + clampf(pw, 0.0, 1.0) * 700.0)
		launch = -1.28 if facing > 0 else -PI + 1.28
		mul = GARUDA_CLIMB_MUL
		pw = maxf(pw, GARUDA_MIN_POWER)
	var speed := Ballistics.launch_speed(pw, mul)
	var p := {
		"id": next_id, "owner": a["side"], "astra": id,
		"x": origin.x + cos(launch) * 24.0, "y": origin.y + sin(launch) * 24.0,
		"vx": cos(launch) * speed, "vy": sin(launch) * speed,
		"radius": float(def["radius"]), "damage": 0.0 if phantom else float(def["damage"]) * float(bow.get("damageMul", 1.0)),
		"knock_mul": float(bow.get("knockMul", 1.0)),
		"gravityScale": float(def["gravityScale"]), "windScale": float(def["windScale"]),
		"alive": true, "age": 0.0, "assist": false,
		"phantom": phantom, "child": false, "diving": false, "dive_x": dive_x,
		"pierce": id == "vajra" or id == "vasavi" or id == "vaishnava", "pierced": false, "disc": false,
	}
	next_id += 1
	projectiles.append(p)
	return p


## Bhargava's remaining four shafts leave the string a beat apart.
func _update_volley(a: Dictionary, dt: float) -> void:
	var v: Dictionary = a["volley"]
	if v.is_empty():
		return
	v["t"] -= dt
	if v["t"] > 0.0:
		return
	v["t"] = 0.11
	v["left"] -= 1
	var p := _spawn(a, "bhargava", float(v["angle"]) + rng.randf_range(-0.035, 0.035), float(v["power"]) * rng.randf_range(0.94, 1.0))
	p["damage"] *= 0.9
	if v["left"] <= 0:
		a["volley"] = {}


## Burn, poison, sleep, blindness, veil, Narayana's window and Ashwatthama's gift of recovery.
func _update_status(a: Dictionary, dt: float) -> void:
	if not a["alive"]:
		return
	a["blind"] = maxf(0.0, a["blind"] - dt)
	a["veil"] = maxf(0.0, a["veil"] - dt)
	a["shot_lock"] = maxf(0.0, a["shot_lock"] - dt)
	a["narayana"] = maxf(0.0, a["narayana"] - dt)
	if a["narayana"] == 0.0:
		a["bowed"] = false
		a["enraged"] = false
	if a["stun"] > 0.0:
		a["drawing"] = false
	if a["blind"] > 0.0:
		a["aim_wobble"] = maxf(a["aim_wobble"], 0.14)
	elif not a["wrecked"]:
		a["aim_wobble"] = 0.0
	if mode == "duel" and a["warrior"] == "ashwatthama":
		a["burn"] = 0.0
		a["poison"] = 0.0
		a["regen_t"] += dt
		if a["regen_t"] >= 5.0:
			a["regen_t"] = 0.0
			a["hp"] = minf(a["max_hp"], a["hp"] + a["max_hp"] * 0.03)
	var owner_side := "right" if a["side"] == "left" else "left"
	if a["burn"] > 0.0:
		a["burn"] = maxf(0.0, a["burn"] - dt)
		a["hp"] -= a["burn_dps"] * dt
	if a["poison"] > 0.0:
		a["poison"] = maxf(0.0, a["poison"] - dt)
		a["hp"] -= a["poison_dps"] * dt
	if a["hp"] <= 0.0:
		_defeat(a, owner_side)


## A killing blow on `foe` dealt by `owner_side`; Bhishma's Iccha Mrityu turns it aside once.
func _defeat(foe: Dictionary, owner_side: String) -> void:
	if not foe["alive"] or over:
		return
	if mode == "duel" and foe["warrior"] == "bhishma" and not foe["iccha_used"]:
		foe["iccha_used"] = true
		foe["hp"] = 1.0
		foe["burn"] = 0.0
		foe["poison"] = 0.0
		foe["tapas"] = clampf(float(foe["tapas"]) + 50.0, 0.0, Progression.TAPAS_MAX)
		foe["grace"] = 0.9
		if foe["side"] == "right":
			say("ICCHA MRITYU", 1.4)
		return
	foe["hp"] = 0.0
	foe["alive"] = false
	over = true
	winner = owner_side
	say("%s WINS" % winner.to_upper(), 3.0)
	ended.emit(winner)


func _update_zones(dt: float) -> void:
	for z in zones:
		z["life"] -= dt
		var owner_side: String = z["owner"]
		var foe: Dictionary = right if owner_side == "left" else left
		if not foe["alive"] or over or (foe["warrior"] == "ashwatthama" and mode == "duel"):
			continue
		var zp := Vector2(z["x"], z["y"])
		var hip := Vector2(foe["x"], foe["y"] + 20.0)
		var chest := Vector2(foe["x"], foe["y"] - 62.0)
		if hip.distance_to(zp) < float(z["r"]) or chest.distance_to(zp) < float(z["r"]) * 0.75:
			foe["burn"] = maxf(foe["burn"], 0.45)
			foe["burn_dps"] = maxf(foe["burn_dps"], float(z["dps"]))
	zones = zones.filter(func(z: Dictionary) -> bool: return z["life"] > 0.0)


func add_zone(x: float, owner_side: String, duration: float = 3.3, radius: float = 78.0, dps: float = 8.0) -> void:
	zones.append({"x": x, "y": surface(x), "r": radius, "life": duration, "max": duration, "dps": dps, "owner": owner_side})


func extinguish(x: float, y: float, radius: float) -> void:
	zones = zones.filter(func(z: Dictionary) -> bool: return Vector2(z["x"] - x, z["y"] - y).length() > radius)


## Pranam: bowing to the Narayanastra spares the bowed, but the bow is set down.
func bow_to_narayana(a: Dictionary) -> bool:
	if a["narayana"] <= 0.0 or not a["alive"] or a["bowed"]:
		return false
	a["bowed"] = true
	a["enraged"] = false
	a["drawing"] = false
	if a["side"] == "left":
		say("PRANAM", 1.4)
	return true


func _update_ai_pranam(dt: float) -> void:
	if mode != "duel":
		return
	var ai := right
	if ai["alive"] and ai["narayana"] > 0.0 and not ai["bowed"] and not ai["enraged"] and rng.randf() < dt * 0.35:
		ai["bowed"] = true
		ai["drawing"] = false
		say("PRANAM", 1.2)


func _burst_narayana(p: Dictionary) -> void:
	p["alive"] = false
	var foe: Dictionary = right if p["owner"] == "left" else left
	foe["narayana"] = 5.0
	foe["bowed"] = false
	foe["enraged"] = false
	say("NARAYANASTRA", 1.6)
	var x0 := minf(left["x"], right["x"]) - 40.0
	var x1 := maxf(left["x"], right["x"]) + 40.0
	for i in range(14):
		var d := {
			"id": next_id, "owner": p["owner"], "astra": "narayana",
			"x": x0 + (x1 - x0) * float(i) / 13.0, "y": minf(left["y"], right["y"]) - 230.0,
			"vx": rng.randf_range(-30.0, 30.0), "vy": rng.randf_range(160.0, 260.0),
			"radius": 9.0, "damage": 11.0, "knock_mul": 1.0, "gravityScale": 0.35, "windScale": 0.1,
			"alive": true, "age": 0.08, "assist": false, "phantom": false, "child": true,
			"diving": false, "dive_x": 0.0, "pierce": false, "pierced": false, "disc": true, "burst": true,
		}
		next_id += 1
		projectiles.append(d)


## The player's own Indrastra in flight, if any, that can still be split.
func _own_indra(a: Dictionary) -> Dictionary:
	for p in projectiles:
		if p["alive"] and p["owner"] == a["side"] and p["astra"] == "indra" and not p.get("child", false):
			return p
	return {}


func can_split_indra(a: Dictionary) -> bool:
	return not over and not _own_indra(a).is_empty()


## Splits the owner's Indrastra into ten arrows right now, without waiting for its apex.
func split_own_indra(a: Dictionary) -> bool:
	var p := _own_indra(a)
	if p.is_empty():
		return false
	_fill(p)
	_split_indra(p)
	return true


func _split_indra(p: Dictionary) -> void:
	p["alive"] = false
	for i in range(10):
		var t := float(i) - 4.5
		var c := p.duplicate()
		c["id"] = next_id
		next_id += 1
		c["x"] = p["x"] + t * 18.0
		c["vx"] = t * 55.0 + rng.randf_range(-24.0, 24.0)
		c["vy"] = 150.0 + absf(t) * 20.0
		c["radius"] = 6.0
		c["damage"] = 10.0
		c["windScale"] = 0.75
		c["child"] = true
		c["alive"] = true
		c["age"] = 0.0
		projectiles.append(c)


## Rotates the shaft's velocity toward (tx, ty) by at most `rate` rad/s, keeping its speed.
func _steer(p: Dictionary, tx: float, ty: float, rate: float, dt: float) -> void:
	var want := atan2(ty - p["y"], tx - p["x"])
	var cur := atan2(p["vy"], p["vx"])
	var delta := Ballistics.wrap_angle(want - cur)
	var ang := cur + clampf(delta, -rate * dt, rate * dt)
	var sp := Vector2(p["vx"], p["vy"]).length()
	p["vx"] = cos(ang) * sp
	p["vy"] = sin(ang) * sp


## Charges Tapas for an astra and applies the once-per-campaign seal. Practice is free. Returns the
## astra actually loosed: a spent seal or an empty Tapas pool falls back to the plain arrow.
func _pay_for(a: Dictionary, id: String) -> String:
	if id != "basic" and a["side"] == "left" and (rules.get("plain_only", false) or (rules.get("no_supreme", false) and _gd().is_supreme(id))):
		a["selected"] = "basic"
		return "basic"
	if mode != "duel" or id == "basic":
		return id
	if Progression.is_spent(campaign_used, a, id):
		if a["side"] == "left":
			say("SEALED FOR CAMPAIGN", 1.4)
		a["selected"] = "basic"
		return "basic"
	var cost := float(cost_of(a, id))
	if float(a["tapas"]) < cost:
		if a["side"] == "left":
			say("NOT ENOUGH TAPAS", 1.2)
		a["selected"] = "basic"
		return "basic"
	a["tapas"] = clampf(float(a["tapas"]) - cost, 0.0, Progression.TAPAS_MAX)
	a.erase("counter_discount")
	if a["side"] == "left":
		tapas_spent += cost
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
		if sfx == "draw":
			root.get_node("AudioManager").play_sfx("creak", -8.0)
	if haptic != "":
		root.get_node("Haptics").call(haptic)


func max_pull(a: Dictionary) -> float:
	return MAX_PULL * float(_gd().bows.get(a["bow"], {}).get("reachMul", 1.0))


func cost_of(a: Dictionary, id: String) -> int:
	if mode != "duel":
		return 0
	var c := Progression.tapas_cost(a["warrior"], id, a["bow"])
	return c / 2 if a.get("counter_discount", false) and id != "basic" else c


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
	if a["side"] == "left" and rules.get("no_dodge", false):
		return false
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
	if paused or not pending_cast.is_empty() or not choice.is_empty():
		return  # paused, or frozen for a mantra cut-in
	if hitstop > 0.0:
		hitstop = maxf(0.0, hitstop - delta)
		banner_t = maxf(0.0, banner_t - delta)
		return
	delta = minf(delta, MAX_FRAME)
	_acc += delta * sim_scale * pace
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
		if a.has("sink_goal") or a.has("sink"):
			a["sink"] = lerpf(float(a.get("sink", 0.0)), float(a.get("sink_goal", 0.0)), minf(1.0, dt * 3.0))
			a["y"] = 600.0 + float(a["sink"])
		a["horse_hit"] = maxf(0.0, a["horse_hit"] - dt * 3.0)
		a["chariot_hit"] = maxf(0.0, a["chariot_hit"] - dt * 3.0)
		if a["wrecked"]:
			a["aim_wobble"] = 0.05
		_update_status(a, dt)
		_update_volley(a, dt)
		if over:
			return
	_update_zones(dt)
	_update_ai_pranam(dt)
	if bosses != null:
		bosses.update(dt)
		mech.update(dt)
	if trial != null:
		trial.update(dt)
	for a in [left, right]:
		if a.get("armor_regen", false) and not a["wrecked"]:
			a["chariot_hp"] = minf(Structures.CHARIOT_HP, float(a["chariot_hp"]) + 3.0 * dt)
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
func resolve_choice(option_id: String) -> void:
	if choice.is_empty():
		return
	choice = {}
	if mech != null:
		mech.resolve_choice(option_id)


## True when a shaft is about to land the killing blow; time slows to a crawl for the last moments.
func _kill_cam_due() -> bool:
	for p in projectiles:
		if not p["alive"] or p.get("phantom", false):
			continue
		var foe: Dictionary = left if p["owner"] == "right" else right
		if not foe["alive"] or foe["grace"] > 0.0 or float(p["damage"]) < float(foe["hp"]):
			continue
		if mode == "duel" and foe["warrior"] == "bhishma" and not foe["iccha_used"]:
			continue
		var chest := Vector2(foe["x"], foe["y"] - 62.0)
		var pos := Vector2(p["x"], p["y"])
		var vel := Vector2(p["vx"], p["vy"])
		if vel.dot(chest - pos) > 0.0 and pos.distance_to(chest) < vel.length() * 0.18 + 44.0:
			return true
	return false


func _update_focus(dt: float) -> void:
	if kill_cam > 0.0:
		kill_cam -= dt
		sim_scale = lerpf(sim_scale, 0.25, minf(1.0, dt * 14.0))
		return
	if not over and _kill_cam_due():
		kill_cam = 0.45
		_feedback("bell", "heavy")
		return
	var target := FOCUS_SCALE if focus_hold else 1.0
	if not left["alive"] or over:
		sim_scale = 1.0
		return
	for p in incoming_for(left):
		if p["owner"] == "right" and _threatens(left, p):
			# Easy and normal slow further while a shaft bears down, leaving time to tap it.
			target = FOCUS_SCALE * (0.6 if difficulty == "easy" else 0.8 if difficulty == "normal" else 1.0)
			if not _hinted and mode != "puzzle":
				_hinted = true
				say("Tap the incoming shaft to intercept it", 2.6)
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


func add_burst(x: float, y: float, row: int, size: float, sheet := "effects", seconds := 0.5, angle := 0.0, ax := 0.5) -> void:
	if row < 0 or fx == null:
		return
	bursts.append({"x": x, "y": y, "row": row, "size": size, "sheet": sheet, "life": seconds, "max": seconds, "angle": angle, "ax": ax})


func add_floater(x: float, y: float, text: String, crit: bool) -> void:
	if fx == null:
		return
	floaters.append({"x": x + rng.randf_range(-10.0, 10.0), "y": y - 90.0, "text": text, "crit": crit, "life": 0.9, "max": 0.9})


func _impact_fx(p: Dictionary, kind: String, dmg: float) -> void:
	var ang := atan2(float(p["vy"]), float(p["vx"]))
	var weight := minf(1.6, 0.5 + dmg / 40.0) * (1.25 if kind == "head" else 1.0)
	add_burst(p["x"], p["y"], BattleArt.FX2["wound"], 80.0 + 70.0 * weight, "effects2", 0.45, ang, 0.22)
	var row := BattleArt.effect_row(p["astra"])
	if row >= 0:
		var aoe := float(Ballistics.astra_def(p["astra"]).get("aoe", 0.0))
		add_burst(p["x"], p["y"], row, maxf(96.0, minf(240.0, aoe * 1.3 + 70.0)), "effects", 0.6)
	add_floater(p["x"], p["y"], ("%d CRIT" % int(dmg)) if kind == "head" else "%d" % int(dmg), kind == "head")


func _fill(p: Dictionary) -> void:
	for k in SHAFT_DEFAULTS:
		if not p.has(k):
			p[k] = SHAFT_DEFAULTS[k]


func _step_projectile(p: Dictionary, dt: float) -> void:
	_fill(p)
	var prev := Vector2(p["x"], p["y"])
	var prev_vy: float = p["vy"]
	p["age"] += dt
	var foe: Dictionary = left if p["owner"] == "right" else right
	var shooter: Dictionary = right if p["owner"] == "right" else left
	var id: String = p["astra"]
	_steer_by_astra(p, foe, shooter, dt)
	p["vx"] += wind * p["windScale"] * dt
	p["vy"] += Ballistics.GRAVITY * p["gravityScale"] * dt
	p["x"] += p["vx"] * dt
	p["y"] += p["vy"] * dt
	var pos := Vector2(p["x"], p["y"])
	if fx != null:
		var tr: Array = p.get("trail", [])
		if int(p["age"] * 120.0) % 3 == 0:
			tr.append(pos)
			if tr.size() > 14:
				tr.pop_front()
		p["trail"] = tr
	if trial != null and trial.filter_shaft(p):
		return
	if id == "narayana" and not p["disc"] and p["age"] > 0.4:
		_burst_narayana(p)
		return
	if id == "indra" and not p["child"] and prev_vy < 0.0 and p["vy"] >= 0.0:
		_split_indra(p)
		return
	if id == "vayu":
		for o in projectiles:
			if o["alive"] and o["owner"] != p["owner"] and not _gd().is_supreme(o["astra"]) and Vector2(o["x"] - p["x"], o["y"] - p["y"]).length() < 108.0:
				o["vx"] += signf(o["x"] - p["x"]) * 1500.0 * dt
				o["vy"] -= 700.0 * dt
	if id == "varuna" or id == "somastra":
		extinguish(pos.x, pos.y, 40.0)
	if foe["alive"] and not p["pierced"]:
		for h in Structures.body_hits(foe, scale_of(foe)):
			if pos.distance_to(Vector2(h["x"], h["y"])) <= float(h["r"]) + float(p["radius"]):
				_on_body(p, foe, h["kind"])
				return
		var part := Structures.structure_at(foe, pos.x, pos.y, float(p["radius"]))
		if part != "" and not p["phantom"]:
			_on_structure(p, foe, part)
			return
	if pos.y >= surface(pos.x) or pos.x < -200.0 or pos.x > Ballistics.WORLD_W + 200.0:
		p["alive"] = false
		_on_ground(p, prev)


## Homing (Naga, Nagapasha, Shabdavedhi) and Garuda's dive. A veiled or blinded mark cannot be
## tracked, except by Shabdavedhi, which follows the sound.
func _steer_by_astra(p: Dictionary, foe: Dictionary, shooter: Dictionary, dt: float) -> void:
	var id: String = p["astra"]
	var chest := Vector2(foe["x"], foe["y"] - 62.0)
	var hidden: bool = (foe["veil"] > 0.0 or shooter["blind"] > 0.0 or _immune_illusion(foe)) and id != "shabdavedhi"
	if id == "garuda" and not p["phantom"]:
		if not p["diving"] and (p["age"] > 0.5 or p["vy"] > 20.0):
			p["diving"] = true
			var tgt := Vector2(p["dive_x"], surface(p["dive_x"]))
			if absf(float(p["dive_x"]) - float(foe["x"])) < 155.0:
				tgt = chest
			var ang := atan2(tgt.y - p["y"], tgt.x - p["x"])
			p["vx"] = cos(ang) * GARUDA_DIVE_SPEED
			p["vy"] = sin(ang) * GARUDA_DIVE_SPEED
			p["gravityScale"] = 0.0
			p["tgt"] = tgt
		elif p["diving"] and p.has("tgt"):
			_steer(p, p["tgt"].x, p["tgt"].y, 5.5, dt)
		return
	if hidden or not foe["alive"]:
		return
	if id == "naga" and p["age"] > 0.3:
		_steer(p, chest.x, chest.y, 2.15, dt)
	elif id == "nagapasha" and p["age"] > 0.28:
		_steer(p, chest.x, chest.y, 1.6, dt)
	elif id == "shabdavedhi" and p["age"] > 0.22:
		_steer(p, chest.x, chest.y, 2.6, dt)


func _on_body(p: Dictionary, foe: Dictionary, kind: String) -> void:
	_fill(p)
	var def := Ballistics.astra_def(p["astra"])
	var id: String = p["astra"]
	if p["phantom"]:
		p["alive"] = false  # a Twashtra decoy melts on contact
		return
	if mech != null and mech.absorb(p, foe):
		return
	if foe["grace"] > 0.0:
		p["alive"] = false  # i-frames: the shaft passes through harmlessly
		return
	var attacker: Dictionary = left if p["owner"] == "left" else right
	if id == "narayana" and (foe["bowed"] or (mode == "duel" and foe["warrior"] == "bhagadatta")):
		p["alive"] = false  # the bowed are passed over
		return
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
	if attacker.get("free_crit", false):
		mult = maxf(mult, head_mult)
		attacker.erase("free_crit")
		add_floater(foe["x"], foe["y"] - 30.0, "FREE STRIKE", true)
	var dmg: float = p["damage"] * mult * float(foe.get("dmg_taken_mul", 1.0)) * float(attacker.get("dmg_dealt_mul", 1.0))
	if id == "narayana" and foe["enraged"]:
		dmg *= 2.0
	foe["hp"] -= dmg
	var dir: float = signf(foe["x"] - p["x"])
	var knock: float = float(def["knockback"]) * float(p.get("knock_mul", 1.0))
	if mode == "duel" and foe["warrior"] == "kumbhakarna":
		knock *= 0.35
	foe["recoil"] = clampf(foe["recoil"] + dir * knock / 42.0, -30.0, 30.0)
	if p["pierce"]:
		p["pierced"] = true  # vajra, vasavi and vaishnava drive through, wounding once
	else:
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
	_apply_astra_effects(p, foe, attacker)
	_impact_fx(p, kind, dmg)
	if mech != null:
		mech.on_impact(p, foe, kind)
	if foe["hp"] <= 0.0:
		_defeat(foe, p["owner"])


## What an astra leaves behind on a body it strikes: flame, venom, sleep, blindness, chill.
func _apply_astra_effects(p: Dictionary, foe: Dictionary, attacker: Dictionary) -> void:
	var def := Ballistics.astra_def(p["astra"])
	var id: String = p["astra"]
	var ash: bool = mode == "duel" and foe["warrior"] == "ashwatthama"
	if float(def.get("burnTime", 0.0)) > 0.0 and not ash:
		foe["burn"] = maxf(foe["burn"], float(def["burnTime"]))
		foe["burn_dps"] = float(def["burn"])
	if float(def.get("poisonTime", 0.0)) > 0.0 and not ash:
		foe["poison"] = maxf(foe["poison"], float(def["poisonTime"]))
		foe["poison_dps"] = float(def["poison"])
	if id == "sammohana" and not _immune_sleep(foe):
		var bonus := 0.8 if attacker["bow"] == "pushpa" else 0.0
		foe["stun"] = maxf(foe["stun"], 3.0 + bonus)
		say("SLEEP", 1.2)
	if id == "nagapasha":
		foe["dodge_cd"] = maxf(foe["dodge_cd"], 5.5)
		foe["dodge_to"] = null
		say("NAGA-PASHA", 1.2)
	if id == "somastra":
		foe["burn"] = 0.0
		foe["shot_lock"] = maxf(foe["shot_lock"], 1.3)
		extinguish(p["x"], p["y"], 210.0)
		say("LUNAR FROST", 1.2)
	if id == "surya":
		foe["blind"] = maxf(foe["blind"], 2.4)
	if id == "parjanya" and atmosphere != null:
		atmosphere.flash(0.6)
	if id == "varuna" or id == "parjanya" or id == "somastra":
		foe["burn"] = 0.0
		extinguish(p["x"], p["y"], 210.0)
	if id == "agni":
		add_zone(p["x"], p["owner"])
	if id == "brahmashira":
		add_zone(p["x"], p["owner"], 12.0, 115.0, 11.0)
	if fx != null and id == "brahmashira":
		fx.scorch(p["x"])


func _hurt_part(foe: Dictionary, part: String, dmg: float, by := "") -> void:
	if part == "horse" and by == "left" and rules.get("spare_horses", false) and not foe["horses_down"]:
		_violate("spare_horses", "Harmed the horses")
	if part == "horse":
		if foe["horses_down"]:
			return
		foe["horse_hp"] -= dmg
		foe["horse_hit"] = 1.0
		_feedback("whinny")
		if foe["horse_hp"] <= 0.0:
			foe["horses_down"] = true
			foe["stun"] = maxf(foe["stun"], 1.2)
			stats["horses_down"] += 1
			say("HORSES DOWN", 1.2)
	else:
		if foe["wrecked"]:
			return
		foe["chariot_hp"] -= dmg
		foe["chariot_hit"] = 1.0
		_feedback("splinter")
		if foe["chariot_hp"] <= 0.0:
			foe["wrecked"] = true
			foe["hp"] = maxf(1.0, foe["hp"] - 8.0)
			foe["stun"] = maxf(foe["stun"], 0.5)
			stats["wrecks"] += 1
			_feedback("ting", "heavy")
			say("CHARIOT WRECKED", 1.2)


func _on_structure(p: Dictionary, foe: Dictionary, part: String) -> void:
	_fill(p)
	var dmg: float = p["damage"] * 0.5
	_feedback("thud")
	if p["pierce"]:
		p["pierced"] = true
	else:
		p["alive"] = false
	_hurt_part(foe, part, dmg, p["owner"])


func _on_ground(p: Dictionary, _prev: Vector2) -> void:
	_fill(p)
	if trial != null:
		trial.on_ground(p)
	var def := Ballistics.astra_def(p["astra"])
	var id: String = p["astra"]
	var aoe := float(def.get("aoe", 0.0))
	var foe: Dictionary = left if p["owner"] == "right" else right
	if p["phantom"]:
		return
	if aoe > 0.0:
		if fx != null and id in BattleFx.SCORCH_ASTRAS:
			fx.scorch(p["x"])
		var aoe_dmg := float(def.get("aoeDamage", 0.0))
		if foe["alive"] and aoe_dmg > 0.0:
			var chest := Vector2(foe["x"], foe["y"] - 62.0)
			var d := chest.distance_to(Vector2(p["x"], p["y"]))
			if d < aoe and foe["grace"] <= 0.0:
				foe["hp"] -= aoe_dmg * (1.0 - (d / aoe) * 0.45)
				if float(def.get("burnTime", 0.0)) > 0.0 and not (mode == "duel" and foe["warrior"] == "ashwatthama"):
					foe["burn"] = maxf(foe["burn"], float(def["burnTime"]) * 0.7)
					foe["burn_dps"] = float(def["burn"])
				if p["owner"] == "left":
					dealt += aoe_dmg
				else:
					taken += aoe_dmg
				if foe["hp"] <= 0.0:
					_defeat(foe, p["owner"])
			if not over:
				var h := Structures.horse_shape(foe)
				var dh := Vector2(h["x"] - p["x"], h["y"] - p["y"]).length()
				if not foe["horses_down"] and dh < aoe:
					_hurt_part(foe, "horse", aoe_dmg * 0.5 * (1.0 - minf(0.5, dh / aoe)), p["owner"])
				var cc := Structures.chariot_centre(foe)
				var dc := cc.distance_to(Vector2(p["x"], p["y"]))
				if not foe["wrecked"] and dc < aoe + 60.0:
					_hurt_part(foe, "chariot", aoe_dmg * (1.0 - minf(0.5, dc / (aoe + 60.0))))
	if id == "parjanya" and atmosphere != null:
		atmosphere.flash(0.6)
	if mech != null:
		mech.on_impact(p, foe, "ground", Vector2(foe["x"] - p["x"], foe["y"] - 40.0 - p["y"]).length())
	var grow := BattleArt.effect_row(id)
	if grow >= 0 and aoe > 0.0:
		add_burst(p["x"], p["y"], grow, maxf(96.0, minf(240.0, aoe * 1.3 + 70.0)), "effects", 0.6)
	if id == "vayu" and foe["alive"]:
		if Vector2(foe["x"] - p["x"], foe["y"] - 62.0 - p["y"]).length() < 150.0:
			var dir := signf(foe["x"] - p["x"])
			if dir == 0.0:
				dir = 1.0
			foe["recoil"] = dir * 22.0
			foe["x"] = clampf(foe["x"] + dir * 16.0, foe["anchor"] - 64.0, foe["anchor"] + 64.0)
		for o in projectiles:
			if o["alive"] and o["owner"] != p["owner"] and o["astra"] != "brahma":
				o["vx"] += signf(o["x"] - p["x"]) * 280.0
				o["vy"] -= 80.0
	if id == "varuna" or id == "somastra":
		extinguish(p["x"], p["y"], 230.0)
		if foe["alive"] and Vector2(foe["x"] - p["x"], foe["y"] - 40.0 - p["y"]).length() < 120.0:
			foe["burn"] = 0.0
	if id == "agni":
		add_zone(p["x"], p["owner"])
	if id == "brahmashira":
		add_zone(p["x"], p["owner"], 12.0, 115.0, 11.0)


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
	if trial != null:
		trial.on_clash(a, b)
	if a["assist"] or b["assist"]:
		var blocker: Dictionary = a if a["assist"] else b
		if blocker["owner"] == "left":
			perfect_block.emit(blocker["astra"])
			if left.get("spark_boon", false) and right["alive"]:
				right["hp"] -= 8.0
				add_floater(right["x"], right["y"] - 40.0, "SPARK 8", true)
				if right["hp"] <= 0.0:
					_defeat(right, "left")
		stats["intercepts"] += 1
		say("PERFECT BLOCK", 1.0)
		if mech != null:
			mech.on_intercept()
			bosses.note_intercept()
	else:
		say(out["text"], 0.9)
	var mid := Vector2((a["x"] + b["x"]) / 2.0, (a["y"] + b["y"]) / 2.0)
	_flashes.append({"x": mid.x, "y": mid.y, "life": 0.5, "kind": out["kind"]})
	if fx != null:
		_feedback("bell", "heavy" if supreme_pair(a, b) else "medium")
		add_burst(mid.x, mid.y, BattleArt.FX2["cosmic"] if supreme_pair(a, b) else (BattleArt.FX2["block"] if a["assist"] or b["assist"] else BattleArt.FX2["clash"]), 260.0 if supreme_pair(a, b) else 150.0, "effects2", 0.6)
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
	_ai_hold = maxf(0.0, _ai_hold - dt)
	if _ai_dodge_t <= 0.0:
		_ai_dodge_t = 1.0 / 11.0
		_ai_dodge()
	if not can_shoot(ai):
		_ai = {}
		if not ai.has("queued"):
			ai["drawing"] = false
		return
	if _ai.is_empty() and ai_policy != null:
		_update_ai_policy(ai)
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


## Legal moves for the AI: affordable, unsealed, within the chapter tier cost cap (as AiBrain gates them).
func _ai_legal(ai: Dictionary) -> Array:
	var gd := _gd()
	var cb := _can_use_for(ai)
	var tier := int(ai["diff"])
	var cap := 24.99 if tier < 2 else (34.99 if tier < 3 else (54.99 if tier < 4 else 1e9))
	var out: Array = []
	for id in gd.astra_order:
		var ok: bool = id == "basic" or (AiBrain._allowed(ai, id, cb) and float(gd.astras[id]["cost"]) <= cap)
		out.append(ok)
	return out


## One policy decision: react to a fresh incoming shaft, or choose an opening astra and target.
func _update_ai_policy(ai: Dictionary) -> void:
	if _ai_hold > 0.0:
		return
	var gd := _gd()
	var legal := _ai_legal(ai)
	var incoming := incoming_for(ai)
	var threat: Dictionary = {}
	if not incoming.is_empty():
		var fresh := incoming.filter(func(p: Dictionary) -> bool: return not _ai_checked.has(p["id"]))
		if fresh.is_empty():
			return
		for p in fresh:
			_ai_checked[p["id"]] = true
		threat = AiBrain.top_threat(fresh)
		if threat.is_empty() or threat["astra"] == "basic":
			return  # plain arrows are never answered
	else:
		_ai_checked.clear()
	var defending := not threat.is_empty()
	var counters: Array = []
	var any_counter := false
	for i in range(gd.astra_order.size()):
		var is_c: bool = defending and legal[i] and ClashResolver.counters_for(threat["astra"]).has(gd.astra_order[i])
		counters.append(is_c)
		any_counter = any_counter or is_c
	var intents: Array = [not defending, not defending, not defending and not left["wrecked"], not defending and not left["horses_down"], defending and any_counter, true]
	var x := AiPolicy.encode(self, ai, left, threat, int(ai["diff"]), difficulty, gd.warrior_order, gd.astra_order)
	var pick := ai_policy.decide(x, player_hist, legal, counters, intents, difficulty, rng)
	ai_trace.append(pick)
	if ai_trace.size() > 40:
		ai_trace.pop_front()
	var intent := int(pick["intent"])
	if intent == AiPolicy.I_WAIT:
		_ai_hold = 0.9 if not defending else 0.0
		return
	if defending:
		_plan_ai(pick["astra"], true, threat)
	else:
		_plan_ai(pick["astra"], false, {}, intent)


func _plan_ai(astra: String, counter: bool, target: Dictionary, intent := 1) -> void:
	var ai := right
	ai["selected"] = astra
	var hurry := maxf(0.12, 0.48 - int(ai["diff"]) * 0.06) if counter else 0.55 + (1.0 - float(ai["skill"])) * 0.55 + float(AI_PACE.get(difficulty, 0.75))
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
			"target": _ai_aim_point(intent), "wind": wind, "astra": astra,
			"skill": ai["skill"], "surface": _surface_callable(),
		}, rng)
	if ai["stun"] > 0.0:
		return
	_ai = {"angle": solved["angle"], "power": solved["power"], "astra": astra, "timer": hurry + ai["stun"], "stage": "think"}


## Where an intent points the shaft: 0 head, 1 body, 2 chariot, 3 horses (falls back to the body).
func _ai_aim_point(intent: int) -> Vector2:
	var p := Vector2(left["x"], left["y"] - 62.0)
	if intent == 0:
		for c in Structures.body_hits(left, float(left["scale"])):
			if c["kind"] == "head":
				return Vector2(c["x"], c["y"])
	elif intent == 2 and not left["wrecked"]:
		return Structures.chariot_centre(left)
	elif intent == 3 and not left["horses_down"]:
		var h := Structures.horse_shape(left)
		return Vector2(h["x"], h["y"])
	return p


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
	Trail.mark("pres:built")
	if fx != null:
		var root := (Engine.get_main_loop() as SceneTree).root
		Trail.mark("pres:music")
		root.get_node("AudioManager").music_start()
		Trail.mark("pres:quality")
		Quality.apply(get_tree())
		Trail.mark("battle:running")


func _exit_tree() -> void:
	if fx != null:
		var root := (Engine.get_main_loop() as SceneTree).root
		if root.has_node("AudioManager"):
			root.get_node("AudioManager").music_stop()


## Sky / ground backdrops, WarriorRig + BowRig + ChariotRig per side, and BattleFx.
func _build_presentation() -> void:
	Trail.mark("pres:sky")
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
	Trail.mark("pres:layers")
	_horses = DrawProxy.new()
	_horses.name = "Horses"
	_horses.z_index = -3
	_horses.painter = Callable(self, "_paint_horses")
	add_child(_horses)
	_shafts = DrawProxy.new()
	_shafts.name = "Shafts"
	_shafts.z_index = 4
	_shafts.painter = Callable(self, "_paint_shafts")
	add_child(_shafts)
	_glow = DrawProxy.new()
	_glow.name = "ShaftGlow"
	_glow.z_index = 5
	_glow.material = BattleArt.additive()
	_glow.painter = Callable(self, "_paint_glow")
	add_child(_glow)
	_fore = DrawProxy.new()
	_fore.name = "Foreground"
	_fore.z_index = 12
	_fore.painter = Callable(self, "_paint_fore")
	add_child(_fore)
	for a in [left, right]:
		var side: String = a["side"]
		Trail.mark("pres:rig:" + side)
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
	Trail.mark("pres:fx")
	fx = BattleFx.new()
	fx.name = "Fx"
	add_child(fx)
	fx.build(self)
	Trail.mark("pres:atmosphere")
	atmosphere = BattleAtmosphere.new()
	atmosphere.name = "Atmosphere"
	add_child(atmosphere)
	atmosphere.build(self, self, fx, str(foe_def.get("name", "")) if mode == "duel" else "")


func _update_presentation(delta: float) -> void:
	if fx != null:
		var frac := minf(float(left["hp"]) / float(left["max_hp"]), float(right["hp"]) / float(right["max_hp"]))
		(Engine.get_main_loop() as SceneTree).root.get_node("AudioManager").music_update(delta, frac)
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
		var tint := Color(1, 1, 1, (0.15 if a["warrior"] == "indrajit" else 0.3) if a["veil"] > 0.0 else 1.0)
		if a["burn"] > 0.0:
			tint = Color(1.0, 0.72, 0.6, tint.a)
		elif a["poison"] > 0.0:
			tint = Color(0.75, 1.0, 0.75, tint.a)
		elif a["stun"] > 0.0 or a["shot_lock"] > 0.0:
			tint = Color(0.8, 0.85, 1.0, tint.a)
		for n in ["chariot", "warrior"]:
			if r[n] != null:
				r[n].modulate = tint
	if atmosphere != null:
		atmosphere.update(delta)
	if fx != null:
		fx.update(delta, projectiles)
		_sky.modulate.a = fx.sky_alpha()
	for b in bursts:
		b["life"] -= delta
	bursts = bursts.filter(func(b: Dictionary) -> bool: return b["life"] > 0.0)
	for f in floaters:
		f["life"] -= delta
		f["y"] -= 38.0 * delta
	floaters = floaters.filter(func(f: Dictionary) -> bool: return f["life"] > 0.0)
	for n in [_sky, _horses, _shafts, _glow, _fore]:
		if n != null:
			n.queue_redraw()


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
		elif event.keycode == KEY_S or event.keycode == KEY_DOWN:
			bow_to_narayana(left)
		elif event.keycode == KEY_SPACE:
			split_own_indra(left)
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
	var best_d := INTERCEPT_RADIUS * float(left.get("window_mul", 1.0))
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


func _cam_x() -> float:
	return fx.camera.position.x if fx != null and fx.camera != null else Ballistics.WORLD_W / 2.0


func _paint_sky(ci: CanvasItem) -> void:
	BattleArt.paint_sky(ci, _cam_x(), time)


func _paint_ground(ci: CanvasItem) -> void:
	# The mounds the archers stand on rise above the painted ridge.
	var w := Ballistics.WORLD_W
	var pts := PackedVector2Array([Vector2(-200, 780)])
	var x := -200.0
	while x <= w + 200.0:
		pts.append(Vector2(x, surface(x) + 4.0))
		x += 20.0
	pts.append(Vector2(w + 200.0, 780))
	BattleArt.paint_ground(ci)
	ci.draw_colored_polygon(pts, Color(0.16, 0.09, 0.09))
	for i in range(pts.size() - 2):
		ci.draw_line(pts[i + 1], pts[i + 2], Color(0.83, 0.69, 0.22, 0.28), 1.5, true)


func _paint_horses(ci: CanvasItem) -> void:
	var reduced: bool = UiKit.autoload("ProfileStore").settings.get("reducedMotion", false)
	for a in [left, right]:
		var r: Dictionary = rigs.get(a["side"], {})
		var bounce := 0.0
		if not r.is_empty() and r["chariot"] != null:
			bounce = r["chariot"].bounce
		BattleArt.draw_horses(ci, a, time, bounce, reduced)


func _paint_shafts(ci: CanvasItem) -> void:
	for p in projectiles:
		BattleArt.draw_shaft(ci, p, time)


func _paint_glow(ci: CanvasItem) -> void:
	var gd := _gd()
	for p in projectiles:
		var def: Dictionary = gd.astras.get(p["astra"], {})
		BattleArt.draw_glow(ci, p, time, BattleArt.color_of(str(def.get("glow", "#ffe9c8")), Color(1, 0.9, 0.7)))
	for b in bursts:
		BattleArt.draw_burst(ci, b)


func _paint_fore(ci: CanvasItem) -> void:
	BattleArt.paint_fore(ci, _cam_x())


func _draw() -> void:
	for a in [left, right]:
		_draw_archer(a)
	for z in zones:
		var k: float = clampf(float(z["life"]) / 0.6, 0.0, 1.0)
		var flick := 0.8 + 0.2 * sin(time * 17.0 + float(z["x"]))
		draw_circle(Vector2(z["x"], z["y"] - 10.0), float(z["r"]) * 0.7 * flick, Color(1.0, 0.35, 0.1, 0.35 * k))
		draw_circle(Vector2(z["x"], z["y"] - 14.0), float(z["r"]) * 0.4 * flick, Color(1.0, 0.8, 0.3, 0.5 * k))
	if fx == null:
		# Headless / unbuilt: plain dots so the simulation is still visible.
		for p in projectiles:
			draw_circle(Vector2(p["x"], p["y"]), p["radius"], Color(1, 0.95, 0.8))
	if mech != null:
		mech.draw(self, time)
	if trial != null:
		trial.draw(self, time)
	_draw_cues()
	_draw_aim()
	_draw_floaters()


## Dashed predicted arcs for shafts loosed at the player: red where they would wound, amber where
## they miss, with a pulsing X at the landing point and a closing reticle around the shaft.
func _draw_cues() -> void:
	if over or not left["alive"]:
		return
	var n := 0
	for p in projectiles:
		if not p["alive"] or p["owner"] != "right" or p.get("disc", false) or p.get("phantom", false):
			continue
		n += 1
		if n > 4:
			break
		var path := Ballistics.project_path(_incoming_dict(p), wind, 1.8, _surface_callable())
		if path.size() < 2:
			continue
		var lethal := false
		var hit_at := path[path.size() - 1]
		var hits := Structures.body_hits(left, scale_of(left))
		for i in range(path.size()):
			for h in hits:
				if path[i].distance_to(Vector2(h["x"], h["y"])) < float(h["r"]) + float(p["radius"]):
					lethal = true
					hit_at = path[i]
					break
			if lethal:
				break
		var col := Color(1.0, 0.3, 0.25, 0.7) if lethal else Color(1.0, 0.75, 0.3, 0.45)
		var i := 0
		var end := path.size()
		while i < end - 1 and (not lethal or path[i].distance_to(hit_at) > 1.0):
			if (i / 6) % 2 == 0:
				draw_line(path[i], path[mini(i + 3, end - 1)], col, 2.0, true)
			i += 3
		var pulse := 1.0 + 0.2 * sin(time * 10.0)
		var c := hit_at
		var r := 11.0 * pulse
		draw_line(c + Vector2(-r, -r), c + Vector2(r, r), col, 3.0, true)
		draw_line(c + Vector2(-r, r), c + Vector2(r, -r), col, 3.0, true)
		var ring := 26.0 + 10.0 * (0.5 + 0.5 * sin(time * 8.0))
		draw_arc(Vector2(p["x"], p["y"]), ring, 0.0, TAU, 24, Color(col.r, col.g, col.b, 0.6), 2.0, true)


## Angle and power arc around the bow while the player draws, with the trajectory dots.
func _draw_aim() -> void:
	if not (left["drawing"] and left["aim_power"] > 0.0 and not over):
		return
	var tr := Ballistics.predict({
		"origin": Structures.bow_pos(left, left["aim_angle"]), "angle": left["aim_angle"], "power": left["aim_power"],
		"astra": left["selected"], "wind": wind, "surface": _surface_callable(),
	})
	var i := 0
	while i < tr.size():
		draw_circle(tr[i], 2.0, Color(1, 1, 1, 0.5))
		i += 6
	var bow := Structures.bow_pos(left, left["aim_angle"])
	var pw: float = left["aim_power"]
	draw_arc(bow, 46.0, 0.0, TAU, 40, Color(1, 1, 1, 0.12), 3.0, true)
	draw_arc(bow, 46.0, -PI / 2.0, -PI / 2.0 + TAU * pw, 40, Color(1.0, 0.85, 0.4, 0.9), 4.0, true)
	var font := ThemeDB.fallback_font
	var deg := roundi(-rad_to_deg(Ballistics.wrap_angle(left["aim_angle"] if left["facing"] > 0 else PI - left["aim_angle"])))
	var readout := "%d°  %d%%" % [deg, roundi(pw * 100.0)]
	draw_string_outline(font, bow + Vector2(-40, -58), readout, HORIZONTAL_ALIGNMENT_CENTER, 80, 16, 5, Color(0.1, 0.03, 0.02, 0.9))
	draw_string(font, bow + Vector2(-40, -58), readout, HORIZONTAL_ALIGNMENT_CENTER, 80, 16, Color(1, 0.95, 0.75))


func _draw_floaters() -> void:
	var font := ThemeDB.fallback_font
	for f in floaters:
		var k: float = clampf(float(f["life"]) / float(f["max"]), 0.0, 1.0)
		var size := 26 if f["crit"] else 20
		var pop := 1.0 + 0.4 * maxf(0.0, (k - 0.8) / 0.2)
		var col := Color(1.0, 0.88, 0.4, k) if f["crit"] else Color(1.0, 0.97, 0.93, k)
		var pos := Vector2(float(f["x"]) - 60.0, float(f["y"]))
		draw_string_outline(font, pos, f["text"], HORIZONTAL_ALIGNMENT_CENTER, 120, int(size * pop), 6, Color(0.1, 0.03, 0.02, k))
		draw_string(font, pos, f["text"], HORIZONTAL_ALIGNMENT_CENTER, 120, int(size * pop), col)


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
	if not a["horses_down"] and fx == null:
		draw_set_transform(Vector2(h["x"], h["y"]), 0.0, Vector2(h["rx"], h["ry"]))
		draw_circle(Vector2.ZERO, 1.0, Color(0.3, 0.22, 0.2).lightened(a["horse_hit"] * 0.5))
		draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
	if not a["alive"] or has_warrior:
		return
	var shoulder := Structures.shoulder(a)
	var hip := Vector2(a["x"], a["y"] - 30.0)
	draw_line(hip, shoulder, tint, 8.0, true)
	draw_circle(shoulder + Vector2(f, -24.0), 12.0, tint)
	var bow := Structures.bow_pos(a, a["aim_angle"])
	draw_line(shoulder, bow, tint.darkened(0.2), 5.0, true)
	draw_arc(bow, 26.0, a["aim_angle"] - 1.2, a["aim_angle"] + 1.2, 12, Color(0.9, 0.8, 0.5), 3.0, true)
