class_name RaidUnitMotionTests
extends RefCounted
## Mirrors tests/raidUnitMotion.test.ts for the Godot port, plus the sprite-cache buckets.

const STEP := 1.0 / 60.0
const ENV := "ASTRA_RAID_MOTION"
const TROOP_KINDS: Array[String] = [
	"padati", "dhanurdhara", "ashvarohi", "ratha", "gaja", "vanara", "mantrika", "garuda", "narayani", "mahagaja", "setu_vanara",
]
const STYLES: Array[String] = ["blade", "bow", "giant"]
const NUMBERS: Array[String] = [
	"bob", "lean", "roll", "squashX", "squashY", "offsetX", "swing", "strike", "draw", "shieldBrace", "stride", "wing",
	"secondary", "swayAmp", "impact", "alpha",
]

var _check: Callable
var _next_id := 1000


func _init(check: Callable) -> void:
	_check = check


func run() -> void:
	print("Raid unit motion")
	# The environment override would hide what set_enabled() does, so put it aside while the tests run.
	var had_env := OS.has_environment(ENV)
	var old_env := OS.get_environment(ENV)
	OS.unset_environment(ENV)
	RaidUnitMotion.set_enabled(true)
	RaidUnitMotion.reduced_motion = false

	_test_hash()
	_test_determinism()
	_test_read_only()
	_test_states()
	_test_transitions()
	_test_frame_rates()
	_test_spring()
	_test_attack_curves()
	_test_blows()
	_test_abilities()
	_test_corpse_pose()
	_test_buckets()
	_test_corpses()
	_test_switches()
	_test_reduced_motion()
	_test_stage2_rendering()
	_test_stage3_edge_cases()
	_test_setu_vanara_motion()

	RaidUnitMotion.set_enabled(true)
	RaidUnitMotion.reduced_motion = false
	if had_env:
		OS.set_environment(ENV, old_env)


# --- Helpers ------------------------------------------------------------------------------------------

func _troop(id: String = "padati", over: Dictionary = {}) -> Dictionary:
	var def: Dictionary
	if id == "ratha":
		def = (RaidModel.TROOPS["ashvarohi"] as Dictionary).duplicate()
		def["id"] = "ratha"
	else:
		def = RaidModel.TROOPS[id]
	_next_id += 1
	var t := {
		"id": _next_id, "def": def, "x": 4.0, "y": 5.0, "hp": def["hp"], "maxHp": def["hp"], "cd": def["interval"],
		"attacking": false, "sinceBlow": 9.0, "facing": 1, "walkPhase": 1.0, "hitFlash": 0.0, "boosted": false,
		"spawnT": 2.0, "stunT": 0.0, "rootT": 0.0, "slowT": 0.0,
	}
	t.merge(over, true)
	return t


func _hero(id: String, over: Dictionary = {}) -> Dictionary:
	var t := _troop("padati", {"heroId": id, "heroDef": RaidModel.hero_for(id), "heroActiveT": 0.0, "cloakedT": 0.0})
	t.merge(over, true)
	return t


## A real battle with its troops swapped for ours; the sim is not stepped unless a test does it.
func _battle(troops: Array = []) -> RaidBattle:
	var b := RaidBattle.new(0, {}, "arjuna", 7)
	b.troops = troops
	b.stage = "battle"
	return b


## Runs a troop's timers the way the engine does.
func _tick(t: Dictionary, dt: float, mode: String) -> void:
	var def: Dictionary = t["def"]
	t["spawnT"] = float(t["spawnT"]) + dt
	t["hitFlash"] = maxf(0.0, float(t["hitFlash"]) - dt * 5.0)
	t["sinceBlow"] = float(t["sinceBlow"]) + dt
	t["attacking"] = mode == "attack"
	if mode == "walk":
		t["walkPhase"] = float(t["walkPhase"]) + dt * (6.0 + float(def["speed"]) * 2.5)
	elif mode == "attack":
		t["cd"] = float(t["cd"]) - dt
		if float(t["cd"]) <= 0.0:
			t["cd"] = def["interval"]
			t["sinceBlow"] = 0.0


func _play(m: RaidUnitMotion.Tracker, b: RaidBattle, t: Dictionary, mode: String, secs: float) -> Dictionary:
	for i in range(roundi(secs * 60.0)):
		_tick(t, STEP, mode)
		m.update(STEP, b)
	return m.troop_pose(t)


func _idle_frames(m: RaidUnitMotion.Tracker, b: RaidBattle, frames: int) -> void:
	for i in range(frames):
		m.update(STEP, b)


func _bounded(p: Dictionary) -> bool:
	for k in NUMBERS:
		if not is_finite(float(p[k])):
			return false
	return (
		absf(p["bob"]) < 1.0 and absf(p["lean"]) < 1.0 and absf(p["roll"]) < 0.3 and absf(p["offsetX"]) < 0.8
		and p["squashX"] > 0.5 and p["squashX"] < 1.5 and p["squashY"] > 0.5 and p["squashY"] < 1.5
		and p["strike"] >= -1.0001 and p["strike"] <= 1.1501 and p["draw"] >= 0.0 and p["draw"] <= 1.0
		and p["shieldBrace"] >= 0.0 and p["shieldBrace"] <= 1.0 and absf(p["wing"]) <= 1.0001
		and p["impact"] >= 0.0 and p["impact"] <= 1.0 and p["alpha"] >= 0.5 and p["alpha"] <= 1.0
		and RaidUnitMotion.STATES.has(p["state"])
	)


# --- Tests --------------------------------------------------------------------------------------------

func _test_hash() -> void:
	# Worked out by hand from unitMotion.ts: the first multiply sees 0 and 1, so these pin both constants and shifts.
	_check.call(RaidUnitMotion.hash_id(0x9e3779b9) == 0.0, "hash of the xor constant is 0")
	_check.call(RaidUnitMotion.hash_id(0x9e3779b8) == 1364076727.0 / 4294967296.0, "hash matches the web formula")
	_check.call(RaidUnitMotion.hash01("7") == RaidUnitMotion.hash_id(7), "integer keys hash as their id")
	_check.call(RaidUnitMotion.hash01("t:7") == RaidUnitMotion.hash01("t:7"), "same key, same hash")
	var seen := {}
	var in_range := true
	for i in range(500):
		for key: String in [str(i), "t:%d" % i, str(-i - 1)]:
			var h := RaidUnitMotion.hash01(key)
			in_range = in_range and h >= 0.0 and h < 1.0
			seen[h] = true
	_check.call(in_range, "hashes stay in [0, 1)")
	_check.call(seen.size() == 1500, "different keys hash differently")


func _solve_run() -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var mem := RaidUnitMotion.Memory.new(42, "gaja")
	var u := RaidUnitMotion.UnitInput.new("t:42", "gaja")
	u.interval = 1.6
	u.cd = 0.4
	for i in range(200):
		u.attacking = i >= 60
		u.since_blow += STEP
		if u.attacking:
			u.cd -= STEP
			if u.cd <= 0.0:
				u.cd = u.interval
				u.since_blow = 0.0
		else:
			u.walk_phase += 0.15
		u.hit_flash = 1.0 if i == 90 else maxf(0.0, u.hit_flash - STEP * 5.0)
		out.append(RaidUnitMotion.step_unit_motion(mem, u, STEP, float(i + 1) * STEP, 1.0).duplicate())
	return out


func _test_determinism() -> void:
	_check.call(_solve_run() == _solve_run(), "repeated solver runs give identical poses")
	var squad: Array = []
	for i in range(8):
		squad.append(_troop("padati", {"id": i + 1}))
	var b := _battle(squad)
	var m := RaidUnitMotion.Tracker.new()
	_idle_frames(m, b, 90)
	var looks := {}
	var delays := {}
	var short_delay := true
	for t: Dictionary in squad:
		looks[snappedf(m.troop_pose(t)["squashY"], 0.00001)] = true
		var delay := RaidUnitMotion.Memory.new(int(t["id"]), "padati").delay
		delays[delay] = true
		short_delay = short_delay and delay >= 0.0 and delay <= 0.04
	_check.call(looks.size() > 5 and delays.size() == 8 and short_delay, "a squad does not move in lockstep")


func _raid_result(watch: bool) -> Dictionary:
	var b := RaidBattle.new(0, {}, "arjuna", 11)
	b._rng.seed = 1
	var m := RaidUnitMotion.Tracker.new()
	for i in range(9):
		for id: String in RaidModel.TROOP_ORDER:
			b.deploy(id, 0.5, 1.0 + float(i) * 3.0)
	b.deploy_hero(0.5, 14.0)
	var bounded := true
	for i in range(60 * 15):
		if i == 300:
			b.trigger_hero_ability()
		b.step(STEP)
		var events := b.consume_events()
		if watch:
			m.update(STEP, b, events)
			for t: Dictionary in b.troops:
				bounded = bounded and _bounded(m.troop_pose(t))
			bounded = bounded and _bounded(m.commander_pose(b.commander))
	var troops: Array = []
	for t: Dictionary in b.troops:
		troops.append([t["id"], t["x"], t["y"], t["hp"], t["walkPhase"]])
	var walls: Array = []
	for x: Dictionary in b.buildings:
		walls.append(x["hp"])
	return {"sim": [troops, walls, b.commander["hp"], b.gold, b.percent, b.stage], "bounded": bounded, "troops": troops.size()}


func _test_read_only() -> void:
	var t := _troop("narayani", {"attacking": true, "sinceBlow": 0.01, "hitFlash": 1.0})
	var h := _hero("arjuna", {"heroActiveT": 3.0})
	var b := _battle([t, h])
	b.events.append({"type": "hero_ability", "x": 1.0, "y": 1.0})
	var before: Array = [b.troops.duplicate(true), b.commander.duplicate(true), b.events.duplicate(true)]
	var m := RaidUnitMotion.Tracker.new()
	for i in range(20):
		m.update(STEP, b, b.events)
	_check.call([b.troops, b.commander, b.events] == before, "the tracker never writes to troops, commander or events")
	_check.call(not is_same(m.troop_pose(t), t) and m.troop_pose(t)["state"] != "idle", "and still solves a pose")

	var plain := _raid_result(false)
	var watched := _raid_result(true)
	_check.call(int(plain["troops"]) > 0 and plain["sim"] == watched["sim"], "a real raid runs the same with the tracker watching")
	_check.call(watched["bounded"], "every pose of a real raid stays in range")


func _state_input(kind: String, style: String, state: String) -> RaidUnitMotion.UnitInput:
	var u := RaidUnitMotion.UnitInput.new("t:5", kind, style)
	u.hp = 100.0
	u.cd = 0.3
	match state:
		"attack":
			u.attacking = true
		"stunned":
			u.stun = true
		"rooted":
			u.root = true
		"slowed":
			u.slow = true
		"spawn":
			u.spawn_t = 0.0
		"ability":
			u.ability_move = "slam"
			u.ability_age = 0.0
	return u


func _test_states() -> void:
	var cases: Array[PackedStringArray] = []
	for kind in TROOP_KINDS:
		cases.append(PackedStringArray([kind, ""]))
	for style in STYLES:
		cases.append(PackedStringArray(["hero", style]))
		cases.append(PackedStringArray(["commander", style]))
	for c in cases:
		var wrong := ""
		for state: String in ["spawn", "idle", "walk", "attack", "hit", "stunned", "rooted", "slowed", "ability"]:
			var mem := RaidUnitMotion.Memory.new(5, c[0])
			var u := _state_input(c[0], c[1], state)
			for i in range(20):
				u.since_blow += STEP
				if state == "walk":
					u.walk_phase += 0.15
				elif state == "attack":
					u.cd -= STEP
					if u.cd <= 0.0:
						u.cd = u.interval
						u.since_blow = 0.0
				elif state == "spawn":
					u.spawn_t += STEP
				elif state == "ability":
					u.ability_age += STEP
				elif state == "hit":
					u.hit_flash = 1.0 if i == 14 else maxf(0.0, u.hit_flash - STEP * 5.0)
				var p := RaidUnitMotion.step_unit_motion(mem, u, STEP, float(i) * STEP, 1.0)
				if not _bounded(p):
					wrong += " %s:range" % state
					break
			if mem.pose["state"] != state:
				wrong += " %s:%s" % [state, mem.pose["state"]]
		_check.call(wrong == "", "%s solves every state%s" % [" ".join(c).strip_edges(), wrong])


func _test_transitions() -> void:
	var t := _troop("padati", {"spawnT": 0.0, "cd": 0.3})
	var b := _battle([t])
	var m := RaidUnitMotion.Tracker.new()
	var states: Array[String] = []
	states.append(_play(m, b, t, "idle", 0.2)["state"])
	var landing: float = _play(m, b, t, "idle", 0.22)["squashY"]
	states.append(_play(m, b, t, "walk", 0.4)["state"])
	states.append(_play(m, b, t, "attack", 0.1)["state"])
	states.append(_play(m, b, t, "walk", 0.2)["state"])
	var rest := _play(m, b, t, "idle", 0.5)
	states.append(rest["state"])
	var wanted: Array[String] = ["spawn", "walk", "attack", "walk", "idle"]
	_check.call(states == wanted, "spawn, walk, attack, walk, idle follow each other")
	_check.call(landing < 0.9, "the landing squashes the body")
	_check.call(float(rest["stateTime"]) > 0.2, "stateTime counts up inside a state")

	var foot := _flinch_peak("padati")
	var heavy := _flinch_peak("mahagaja")
	_check.call(foot < -0.15 and heavy < -0.02 and heavy > foot * 0.5, "a hit throws foot soldiers back more than elephants")

	var fields := {"stunT": "stunned", "rootT": "rooted", "slowT": "slowed"}
	var named := true
	for field: String in fields:
		var s := _troop("padati", {field: 2.0})
		var bs := _battle([s])
		var ms := RaidUnitMotion.Tracker.new()
		named = named and _play(ms, bs, s, "walk", 0.3)["state"] == fields[field]
		named = named and _play(ms, bs, s, "attack", 0.3)["state"] == "attack"
	_check.call(named, "stunT, rootT and slowT name their states, and attacks still read as attacks")

	var g := _troop("gaja", {"cd": 0.2, "attacking": true})
	var bg := _battle([g])
	var mg := RaidUnitMotion.Tracker.new()
	_idle_frames(mg, bg, 20)
	var wound: float = mg.troop_pose(g)["strike"]
	bg.stage = "over"
	_idle_frames(mg, bg, 40)
	var p := mg.troop_pose(g)
	_check.call(wound < -0.5 and absf(p["strike"]) < 0.01 and p["state"] == "idle", "units stand down once the raid is over")

	var still := _troop("padati", {"id": 5})
	var rallied := _troop("padati", {"id": 5, "bannerBoosted": true})
	var bob_still: float = _play(RaidUnitMotion.Tracker.new(), _battle([still]), still, "idle", 1.0)["bob"]
	var bob_rallied: float = _play(RaidUnitMotion.Tracker.new(), _battle([rallied]), rallied, "idle", 1.0)["bob"]
	_check.call(bob_rallied > bob_still + 0.02, "rallied troops stand taller")
	var cloaked := _hero("indrajit", {"cloakedT": 3.0})
	_check.call(absf(float(_play(RaidUnitMotion.Tracker.new(), _battle([cloaked]), cloaked, "idle", 1.0)["alpha"]) - 0.5) < 0.01, "a cloaked hero fades to half")


func _flinch_peak(id: String) -> float:
	var t := _troop(id)
	var b := _battle([t])
	var m := RaidUnitMotion.Tracker.new()
	_play(m, b, t, "idle", 0.5)
	t["hitFlash"] = 1.0
	m.update(STEP, b)
	var back := 0.0
	for i in range(12):
		back = minf(back, _play(m, b, t, "idle", STEP)["lean"])
	var settled: float = _play(m, b, t, "idle", 0.6)["lean"]
	return back if absf(settled) < 0.01 else INF


## The sim always runs at 60 Hz; only the rendered frames differ.
func _fps_scene(fps: int, id: String) -> Dictionary:
	var t := _troop(id, {"id": 77, "cd": 0.3})
	var b := _battle([t])
	var m := RaidUnitMotion.Tracker.new()
	var strikes := 0
	var acc := 0.0
	var n := 0
	for f in range(fps * 2):
		acc += 1.0 / float(fps)
		while acc >= STEP - 1e-9:
			acc -= STEP
			_tick(t, STEP, "walk" if n < 40 else "attack")
			if n == 66:
				t["hitFlash"] = 1.0
			n += 1
		m.update(1.0 / float(fps), b)
		if m.troop_pose(t)["struck"]:
			strikes += 1
	return {"pose": m.troop_pose(t).duplicate(), "strikes": strikes}


func _test_frame_rates() -> void:
	for id in TROOP_KINDS:
		var at60 := _fps_scene(60, id)
		var same := int(at60["strikes"]) > 0
		for fps: int in [30, 120]:
			var other := _fps_scene(fps, id)
			same = same and other["strikes"] == at60["strikes"]
			for k in NUMBERS:
				same = same and absf(float(other["pose"][k]) - float(at60["pose"][k])) <= 0.03
		_check.call(same, "%s: 30, 60 and 120 fps agree" % id)


func _test_spring() -> void:
	var a := RaidUnitMotion.Spring.new()
	var c := RaidUnitMotion.Spring.new()
	a.x = 0.2
	a.v = 30.0
	c.x = 0.2
	c.v = 30.0
	RaidUnitMotion.step_spring(a, 0.1)
	for i in range(10):
		RaidUnitMotion.step_spring(c, 0.01)
	_check.call(absf(a.x - c.x) < 1e-9 and absf(a.v - c.v) < 1e-7, "the flinch spring splits exactly")
	var s := RaidUnitMotion.Spring.new()
	s.v = RaidUnitMotion._flinch_kick
	var peak := 0.0
	for i in range(1000):
		RaidUnitMotion.step_spring(s, 0.001)
		peak = maxf(peak, s.x)
	_check.call(absf(peak - 1.0) < 0.001 and absf(s.x) < 0.001, "a flinch from rest peaks at 1 and settles")


func _test_attack_curves() -> void:
	for id: String in RaidUnitMotion.CHOREO:
		var ch: Dictionary = RaidUnitMotion.CHOREO[id]
		var timing: Dictionary = ch["time"]
		var bow: bool = ch["family"] == "bow"
		var interval := 1.2
		if RaidModel.TROOPS.has(id):
			interval = RaidModel.TROOPS[id]["interval"]
		var scale := RaidUnitMotion.fit_timing(timing, interval)
		var windup: float = timing["windup"] * scale
		var held: float = (timing["hold"] + timing["strike"]) * scale
		var strike_len: float = timing["strike"] * scale
		var dt := 1.0 / 240.0
		var n := roundi(interval / dt)
		var ok := scale > 0.0 and scale <= 1.0
		var rest := INF
		var low := INF
		var last := 0.0
		# Nothing moves faster than the strike itself (top speed 4 / strike) or, for archers, the 0.05 s release.
		var fastest := dt * (20.0 if bow else 4.0 / strike_len) + 1e-9
		for i in range(n + 1):
			var since := float(i) * dt
			var to_blow := interval - since
			var v := RaidUnitMotion.draw_curve(timing, scale, to_blow, since) if bow else RaidUnitMotion.attack_curve(timing, scale, to_blow, since)
			ok = ok and v >= (0.0 if bow else -1.0) - 1e-9 and v <= (1.0 if bow else 1.15) + 1e-9
			if i > 0:
				ok = ok and absf(v - last) <= fastest
				if bow and to_blow <= held + windup and since > 0.06:
					ok = ok and v >= last - 1e-9  # the draw only ever tightens
				elif not bow and to_blow <= strike_len - dt:
					ok = ok and v >= last - 1e-9  # the strike only ever moves forward
			rest = minf(rest, absf(v))
			low = minf(low, v)
			last = v
		ok = ok and absf(last - 1.0) < 1e-5 and rest < 0.05 and (bow or low < -0.99)
		_check.call(ok, "%s: winds up, lands on the blow and recovers smoothly" % id)
	var caster: Dictionary = RaidUnitMotion.CHOREO["mantrika"]["time"]
	_check.call(RaidUnitMotion.draw_curve(caster, 1.0, 0.0, 9.0) == 1.0 and RaidUnitMotion.draw_curve(caster, 1.0, 9.0, 9.0) == 0.0, "staff charge runs from 0 to 1")


func _test_blows() -> void:
	var reach := {}
	for id in TROOP_KINDS:
		var t := _troop(id, {"cd": 0.5})
		var b := _battle([t])
		var m := RaidUnitMotion.Tracker.new()
		var blows := 0
		var strikes := 0
		var ok := true
		var peak := {"bob": 0.0, "draw": 0.0, "shieldBrace": 0.0, "wing": 0.0, "offsetX": 0.0}
		for i in range(300):
			_tick(t, STEP, "attack")
			if float(t["sinceBlow"]) == 0.0:
				blows += 1
			m.update(STEP, b)
			var p := m.troop_pose(t)
			for k: String in peak:
				peak[k] = maxf(peak[k], absf(p[k]))
			if p["struck"]:
				strikes += 1
				ok = ok and p["impact"] > 0.75 and t["sinceBlow"] < 0.06
				ok = ok and (id == "dhanurdhara" or p["strike"] > 0.85)
		reach[id] = peak
		_check.call(ok and blows > 1 and absi(strikes - blows) <= 1, "%s: one contact per blow, at the blow" % id)
	_check.call(reach["vanara"]["bob"] > 0.4 and reach["padati"]["bob"] < 0.1, "only the Vanara leaps")
	_check.call(reach["dhanurdhara"]["draw"] > 0.95 and reach["mantrika"]["draw"] > 0.95 and reach["padati"]["draw"] == 0.0, "archers and mystics draw")
	_check.call(reach["narayani"]["shieldBrace"] > 0.9 and reach["gaja"]["shieldBrace"] == 0.0, "shield bearers brace")
	_check.call(reach["garuda"]["wing"] > 0.5 and reach["gaja"]["wing"] == 0.0, "only Garuda beats wings")


func _test_abilities() -> void:
	var quiet := true
	for move: String in RaidUnitMotion.ABILITY_SECONDS:
		for age: float in [0.0, float(RaidUnitMotion.ABILITY_SECONDS[move]) - 1e-4, 9.0, -1.0]:
			var a := RaidUnitMotion.ability_curve(move, age)
			quiet = quiet and absf(a["strike"]) + float(a["draw"]) + absf(a["lift"]) < 0.05
	_check.call(quiet, "every ability move starts and ends at rest")
	_check.call(
		RaidUnitMotion.ability_move_for("quake", "giant") == "slam" and RaidUnitMotion.ability_move_for("cloak", "bow") == "volley"
		and RaidUnitMotion.ability_move_for("wrath", "giant") == "roar" and RaidUnitMotion.ability_move_for("wrath", "blade") == "slam"
		and RaidUnitMotion.ability_move_for("vow", "bow") == "raise", "hero abilities map to body moves")

	var h := _hero("kumbhakarna")
	var b := _battle([h])
	var m := RaidUnitMotion.Tracker.new()
	_idle_frames(m, b, 30)
	h["heroActiveT"] = 4.0
	var low := 0.0
	var high := 0.0
	var casting := true
	for i in range(30):
		m.update(STEP, b)
		h["heroActiveT"] = float(h["heroActiveT"]) - STEP
		var p := m.troop_pose(h)
		casting = casting and p["state"] == "ability"
		low = minf(low, p["strike"])
		high = maxf(high, p["strike"])
	_idle_frames(m, b, 60)
	_check.call(casting and low < -0.7 and high > 0.8 and m.troop_pose(h)["state"] == "idle", "a hero slams when his ability timer jumps, then lets go")

	var cued := _hero("bhishma", {"heroActiveT": 5.0})
	var bc := _battle([cued])
	var mc := RaidUnitMotion.Tracker.new()
	mc.update(STEP, bc)
	var before: String = mc.troop_pose(cued)["state"]
	mc.update(STEP, bc, [{"type": "hero_ability", "x": 4.0, "y": 5.0}])
	_check.call(before != "ability" and mc.troop_pose(cued)["state"] == "ability", "the hero_ability event also cues the move")

	before = mc.commander_pose(bc.commander)["state"]
	bc.commander["sinceAbility"] = 0.05
	mc.update(STEP, bc)
	_check.call(before == "idle" and mc.commander_pose(bc.commander)["state"] == "ability", "the commander's own timer plays his move")


func _ghost(kind: String, style: String, flying: bool) -> Dictionary:
	return {
		"kind": kind, "style": style, "flying": flying, "seed": 0.5, "age": 0.0,
		"life": RaidUnitMotion.choreo_for(kind, style)["corpseLife"],
	}


func _test_corpse_pose() -> void:
	var cases: Array[Dictionary] = []
	for kind in TROOP_KINDS:
		cases.append(_ghost(kind, "", kind == "garuda"))
	for style in STYLES:
		cases.append(_ghost("commander", style, false))
	var ok := true
	for g in cases:
		var label: String = g["kind"]
		var life: float = g["life"]
		var last := RaidUnitMotion.corpse_pose(g, 1.0)
		ok = ok and last["topple"] == 0.0 and last["slide"] == 0.0 and last["alpha"] == 1.0 and last["sink"] == 0.0
		ok = ok and last["drop"] == (0.0 if g["flying"] else 1.0)
		for i in range(1, 101):
			g["age"] = life * float(i) / 100.0
			var p := RaidUnitMotion.corpse_pose(g, 1.0)
			for k: String in ["slide", "drop", "sink"]:
				ok = ok and p[k] >= last[k] - 1e-9 and p[k] <= 1.0
			ok = ok and p["alpha"] <= last["alpha"] + 1e-9 and p["alpha"] >= 0.0
			# The fall ends in a small settling wobble of at most 0.06 radians.
			ok = ok and p["topple"] >= last["topple"] - 0.06 and p["topple"] < 4.5
			last = p
		ok = ok and absf(last["alpha"]) < 1e-9 and absf(float(last["sink"]) - 0.5) < 1e-9
		ok = ok and absf(float(last["topple"]) - float(RaidUnitMotion.choreo_for(label, g["style"])["topple"])) < 0.07
	_check.call(ok, "corpses topple, slide, drop, sink and fade within bounds")

	var vanara := _ghost("vanara", "", false)
	vanara["age"] = 0.34
	var full := RaidUnitMotion.corpse_pose(vanara, 1.0)
	var calm := RaidUnitMotion.corpse_pose(vanara, RaidUnitMotion.REDUCED_MOTION_SCALE)
	_check.call(full["topple"] > PI and absf(float(calm["topple"]) - PI / 2.0) < 1e-6, "reduced motion swaps the tumble for a plain fall")
	_check.call(absf(float(calm["slide"]) - float(full["slide"]) * 0.35) < 1e-9, "and shortens the slide")
	RaidUnitMotion.reduced_motion = true
	_check.call(RaidUnitMotion.corpse_pose(vanara) == calm, "corpse_pose follows the reduced_motion flag by default")
	RaidUnitMotion.reduced_motion = false


func _test_buckets() -> void:
	var strikes := {}
	var draws := {}
	var wings := {}
	for i in range(-150, 151):
		var v := float(i) / 100.0
		strikes[RaidUnitMotion.strike_bucket(v)] = true
		draws[RaidUnitMotion.draw_bucket(v, "dhanurdhara")] = true
		wings[RaidUnitMotion.wing_bucket(v, "garuda")] = true
	var sk := strikes.keys()
	var dk := draws.keys()
	var wk := wings.keys()
	_check.call(sk == range(-4, 5), "strike_bucket has exactly nine values, -4..4")
	_check.call(dk == range(0, 6), "draw_bucket has exactly six values, 0..5")
	_check.call(wk == range(-3, 4), "wing_bucket has exactly seven values, -3..3")
	_check.call(
		RaidUnitMotion.strike_bucket(0.0) == 0 and RaidUnitMotion.strike_bucket(0.079) == 0 and RaidUnitMotion.strike_bucket(-0.079) == 0
		and RaidUnitMotion.strike_bucket(-1.0) == -4 and RaidUnitMotion.strike_bucket(1.0) == 4 and RaidUnitMotion.strike_bucket(1.15) == 4,
		"rest, wind-up and contact get different strike buckets")
	_check.call(RaidUnitMotion.brace_bucket(0.15, "padati") == 0 and RaidUnitMotion.brace_bucket(0.16, "padati") == 1, "brace_bucket switches above 0.15")
	_check.call(RaidUnitMotion.brace_bucket(0.6, "commander", "blade") == 1 and RaidUnitMotion.brace_bucket(0.6, "commander", "giant") == 0, "only blade commanders brace")
	var draw_ok := true
	var brace_ok := true
	var wing_ok := true
	for id in TROOP_KINDS:
		draw_ok = draw_ok and RaidUnitMotion.draw_bucket(1.0, id) == (5 if id == "dhanurdhara" or id == "mantrika" else 0)
		brace_ok = brace_ok and RaidUnitMotion.brace_bucket(1.0, id) == (1 if id == "padati" or id == "narayani" else 0)
		wing_ok = wing_ok and RaidUnitMotion.wing_bucket(1.0, id) == (3 if id == "garuda" else 0)
	_check.call(draw_ok, "only Dhanurdhara and Mantrika use draw buckets")
	_check.call(brace_ok, "only shield troops use brace buckets")
	_check.call(wing_ok, "only Garuda uses wing buckets")


func _test_corpses() -> void:
	var t := _troop("gaja", {"x": 9.0, "y": 3.0, "facing": -1})
	var b := _battle([t])
	var m := RaidUnitMotion.Tracker.new()
	m.update(STEP, b)
	t["x"] = 9.5  # moved in the very step it died
	t["hp"] = 0.0
	b.troops = []
	m.update(STEP, b, [{"type": "death", "x": 9.5, "y": 3.0, "kind": "gaja"}])
	_check.call(m.corpses().size() == 1, "a death leaves one ghost")
	var g := m.corpses()[0]
	_check.call(
		g["key"] == "t:%d" % int(t["id"]) and g["kind"] == "gaja" and g["troopId"] == "gaja" and not g["hero"] and g["x"] == 9.5
		and g["y"] == 3.0 and g["facing"] == -1 and g["age"] == 0.0 and not g["flying"], "the ghost lies where the troop fell")
	_idle_frames(m, b, 40)
	_check.call(m.corpses().size() == 1 and absf(float(g["age"]) - 40.0 * STEP) < 1e-6 and RaidUnitMotion.corpse_pose(g)["topple"] > 1.0, "ghosts age and topple")
	_idle_frames(m, b, 60)
	_check.call(m.corpses().is_empty(), "ghosts expire")

	# A death the engine itself deals out, with its own event.
	var real := RaidBattle.new(0, {}, "arjuna", 7)
	real.deploy("padati", 0.5, 0.5)
	var mr := RaidUnitMotion.Tracker.new()
	real.step(STEP)
	mr.update(STEP, real, real.consume_events())
	real.troops[0]["hp"] = 0.0
	real.step(STEP)
	var events := real.consume_events()
	var died := false
	for e: Dictionary in events:
		died = died or e["type"] == "death"
	mr.update(STEP, real, events)
	_check.call(died and mr.corpses().size() == 1, "an engine death event and its ghost arrive in the same frame")

	var many: Array = []
	for i in range(60):
		many.append(_troop("padati"))
	var bm := _battle(many)
	var mm := RaidUnitMotion.Tracker.new()
	mm.update(STEP, bm)
	bm.troops = []
	mm.update(STEP, bm)
	var ghosts := mm.corpses()
	_check.call(RaidUnitMotion.MAX_CORPSES == 48 and ghosts.size() == 48, "at most 48 ghosts")
	_check.call(ghosts[0]["key"] == "t:%d" % int(many[12]["id"]) and ghosts[47]["key"] == "t:%d" % int(many[59]["id"]), "the oldest ghosts are dropped")
	mm.reset()
	_check.call(mm.corpses().is_empty() and mm.troop_pose(many[0]) == RaidUnitMotion.neutral_pose(), "reset() clears everything")

	var h := _hero("arjuna")
	var bh := _battle([h])
	var mh := RaidUnitMotion.Tracker.new()
	mh.update(STEP, bh)
	bh.troops = []
	bh.commander["dead"] = true
	_idle_frames(mh, bh, 5)
	var fallen := mh.corpses()
	_check.call(fallen.size() == 2, "hero and commander fall once each")
	_check.call(fallen[0]["hero"] and fallen[0]["heroId"] == "arjuna" and fallen[0]["style"] == "bow" and fallen[0]["troopId"] == "", "the hero's ghost keeps his id and style")
	_check.call(fallen[1]["key"] == "cmd" and fallen[1]["style"] == bh.commander["def"]["style"] and mh.commander_pose(bh.commander)["state"] == "dead", "the commander's ghost keeps his style")
	var next := _battle([])
	next.commander["dead"] = true
	mh.update(STEP, next)
	_check.call(mh.corpses().is_empty(), "a new battle starts clean")


func _test_switches() -> void:
	var t := _troop("padati", {"attacking": true, "sinceBlow": 0.02, "hitFlash": 1.0})
	var fallen := _troop("padati")
	var b := _battle([t, fallen])
	var m := RaidUnitMotion.Tracker.new()
	m.update(STEP, b)
	b.troops = [t]
	m.update(STEP, b)
	var on := m.troop_pose(t) != RaidUnitMotion.neutral_pose() and m.corpses().size() == 1
	RaidUnitMotion.set_enabled(false)
	_check.call(on and m.troop_pose(t) == RaidUnitMotion.neutral_pose() and m.corpses().is_empty(), "off takes effect at once")
	m.update(STEP, b)
	_check.call(m.troop_pose(t) == RaidUnitMotion.neutral_pose() and m.commander_pose(b.commander) == RaidUnitMotion.neutral_pose(), "off: neutral poses")
	b.troops = []
	b.commander["dead"] = true
	m.update(STEP, b)
	RaidUnitMotion.set_enabled(true)
	m.update(STEP, b)
	_check.call(m.corpses().is_empty(), "old deaths are not replayed when it comes back on")
	b.troops = [t]
	m.update(STEP, b)
	_check.call(m.troop_pose(t) != RaidUnitMotion.neutral_pose(), "on: motion is back")

	var env_ok := true
	for v: String in ["0", "false"]:
		OS.set_environment(ENV, v)
		env_ok = env_ok and not RaidUnitMotion.is_enabled()
	RaidUnitMotion.set_enabled(false)
	for v: String in ["1", "true"]:
		OS.set_environment(ENV, v)
		env_ok = env_ok and RaidUnitMotion.is_enabled()
	OS.unset_environment(ENV)
	env_ok = env_ok and not RaidUnitMotion.is_enabled()
	RaidUnitMotion.set_enabled(true)
	_check.call(env_ok and RaidUnitMotion.is_enabled(), "ASTRA_RAID_MOTION beats the setting")


func _contact_pose(by_argument: bool, by_flag: bool) -> Dictionary:
	RaidUnitMotion.reduced_motion = by_flag
	var t := _troop("padati", {"id": 9, "cd": 0.5})
	var b := _battle([t])
	var m := RaidUnitMotion.Tracker.new()
	for i in range(60):
		_tick(t, STEP, "attack")
		m.update(STEP, b, [], by_argument)
		if m.troop_pose(t)["struck"]:
			break
	RaidUnitMotion.reduced_motion = false
	return m.troop_pose(t).duplicate()


func _test_reduced_motion() -> void:
	_check.call(RaidUnitMotion.REDUCED_MOTION_SCALE == 0.35, "reduced motion scale is 0.35")
	var full := _contact_pose(false, false)
	var calm := _contact_pose(true, false)
	var scaled: bool = full["struck"] and full["offsetX"] > 0.1
	for k: String in ["bob", "lean", "roll", "offsetX", "swayAmp"]:
		scaled = scaled and absf(float(calm[k]) - float(full[k]) * 0.35) < 1e-6
	for k: String in ["squashX", "squashY"]:
		scaled = scaled and absf((float(calm[k]) - 1.0) - (float(full[k]) - 1.0) * 0.35) < 1e-6
	_check.call(scaled, "reduced motion shrinks body movement")
	var kept := true
	for k: String in ["swing", "strike", "draw", "shieldBrace", "wing", "impact"]:
		kept = kept and calm[k] == full[k]
	_check.call(kept, "but keeps the weapon readable")
	_check.call(_contact_pose(false, true) == calm, "the static flag does the same as the update argument")

	var t := _troop("padati")
	var b := _battle([t])
	var m := RaidUnitMotion.Tracker.new()
	m.update(STEP, b, [], true)
	b.troops = []
	for i in range(12):
		m.update(STEP, b, [], true)
	var g := m.corpses()[0]
	_check.call(RaidUnitMotion.corpse_pose(g) == RaidUnitMotion.corpse_pose(g, 0.35), "ghosts remember the tracker's reduced motion")


func _test_stage2_rendering() -> void:
	var cam := RaidArt.make_iso_cam(1280.0, 720.0)
	var pen := RaidPen.new()
	var kinds: Array[String] = [
		"padati", "dhanurdhara", "ashvarohi", "gaja", "vanara", "garuda", "mahagaja", "mantrika", "narayani", "setu_vanara",
	]

	# 1. All 10 troop kinds draw non-empty geometry both with motion ON and OFF (A/B parity).
	var all_on := true
	var all_off := true
	for id: String in kinds:
		var t := _troop(id, {"attacking": true, "sinceBlow": 0.05, "bannerBoosted": id == "padati"})
		var b := _battle([t])
		var tr := RaidUnitMotion.Tracker.new()
		for i in range(15):
			_tick(t, STEP, "attack")
			tr.update(STEP, b)
		RaidUnitMotion.set_enabled(true)
		pen.reset(Transform2D.IDENTITY)
		RaidArt.draw_troop(pen, cam, t, Transform2D.IDENTITY, 0.0, tr.troop_pose(t))
		all_on = all_on and pen._pts.size() >= 9

		RaidUnitMotion.set_enabled(false)
		pen.reset(Transform2D.IDENTITY)
		RaidArt.draw_troop(pen, cam, t, Transform2D.IDENTITY, 0.0, {})
		all_off = all_off and pen._pts.size() >= 9
	RaidUnitMotion.set_enabled(true)
	_check.call(all_on and all_off, "all 10 troop kinds render non-empty geometry with motion ON and OFF")

	# 2. Whole-body channels and secondary sway do not grow pen.sprites cache keys.
	pen.sprites.clear()
	var nar := _troop("narayani", {"attacking": true, "spawnT": 1.0, "hitFlash": 0.0})
	var p1 := RaidUnitMotion.neutral_pose()
	p1["strike"] = 0.5
	p1["shieldBrace"] = 0.8
	p1["bob"] = 0.0
	p1["lean"] = 0.0
	p1["offsetX"] = 0.0
	p1["alpha"] = 1.0
	p1["impact"] = 0.0
	p1["secondary"] = 0.0
	p1["swayAmp"] = 0.8
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_troop(pen, cam, nar, Transform2D.IDENTITY, 0.0, p1)
	var keys_after_first := pen.sprites.size()
	var pts1 := pen._pts.duplicate()

	var p2 := p1.duplicate()
	p2["bob"] = 0.25
	p2["lean"] = 0.35
	p2["roll"] = 0.08
	p2["offsetX"] = 0.22
	p2["squashX"] = 1.12
	p2["squashY"] = 0.88
	p2["alpha"] = 0.5
	p2["impact"] = 0.9
	p2["secondary"] = 1.7
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_troop(pen, cam, nar, Transform2D.IDENTITY, 0.0, p2)
	var keys_after_second := pen.sprites.size()
	var alpha_scaled := false
	for c: Color in pen._cols:
		if c.a < 0.75:
			alpha_scaled = true
			break
	_check.call(
		keys_after_first == 1 and keys_after_second == 1 and pen._pts != pts1 and alpha_scaled,
		"whole-body channels and secondary sway transform/fade at stamp time without adding cache keys")

	# 3. Sprite cache stays bounded when SPRITE_CACHE_CAP is reached.
	pen.sprites.clear()
	for i in range(RaidArt.SPRITE_CACHE_CAP):
		pen.sprites["dummy_%d" % i] = [PackedVector2Array(), PackedColorArray()]
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_troop(pen, cam, nar, Transform2D.IDENTITY, 0.0, p1)
	_check.call(pen.sprites.size() == 1, "sprite cache clears cleanly when SPRITE_CACHE_CAP is reached")

	# 4. Commanders (blade, bow, giant) render cleanly with motion ON and OFF.
	var cmd_ok := true
	for ch_idx: int in [0, 2, 4]:
		var cb := RaidBattle.new(ch_idx, {}, "arjuna", 7)
		cb.stage = "battle"
		cb.commander["attacking"] = true
		cb.commander["cd"] = 0.15
		var cm := RaidUnitMotion.Tracker.new()
		for i in range(10):
			cm.update(STEP, cb)
		pen.reset(Transform2D.IDENTITY)
		RaidArt.draw_commander(pen, cam, cb.commander, 1.0, Transform2D.IDENTITY, 0.0, cm.commander_pose(cb.commander))
		cmd_ok = cmd_ok and pen._pts.size() >= 12
		pen.reset(Transform2D.IDENTITY)
		RaidArt.draw_commander(pen, cam, cb.commander, 1.0, Transform2D.IDENTITY, 0.0, {})
		cmd_ok = cmd_ok and pen._pts.size() >= 12
	_check.call(cmd_ok, "blade, giant and bow commanders render with motion ON and OFF")

	# 5. Corpse rendering path: ground, flying (Garuda), giant commander, and expired fade-out.
	pen.sprites.clear()
	var g_pad := _ghost("padati", "", false)
	g_pad["troopId"] = "padati"
	g_pad["x"] = 6.0
	g_pad["y"] = 7.0
	g_pad["facing"] = 1
	g_pad["age"] = 0.25
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_corpse(pen, cam, g_pad, Transform2D.IDENTITY, 0.0)
	var pad_corpse_pts := pen._pts.size()

	var g_gar := _ghost("garuda", "", true)
	g_gar["troopId"] = "garuda"
	g_gar["x"] = 8.0
	g_gar["y"] = 8.0
	g_gar["facing"] = -1
	g_gar["age"] = 0.2
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_corpse(pen, cam, g_gar, Transform2D.IDENTITY, RaidArt.SLOPE_LIFT)
	var gar_corpse_pts := pen._pts.size()

	var g_cmd := _ghost("commander", "giant", false)
	g_cmd["troopId"] = ""
	g_cmd["x"] = 10.0
	g_cmd["y"] = 10.0
	g_cmd["facing"] = 1
	g_cmd["age"] = 0.3
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_corpse(pen, cam, g_cmd, Transform2D.IDENTITY, 0.0)
	var cmd_corpse_pts := pen._pts.size()

	g_pad["age"] = float(g_pad["life"])
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_corpse(pen, cam, g_pad, Transform2D.IDENTITY, 0.0)
	var faded_pts := pen._pts.size()
	_check.call(
		pad_corpse_pts >= 9 and gar_corpse_pts >= 9 and cmd_corpse_pts >= 9 and faded_pts == 0,
		"draw_corpse renders ground, flying and commander ghosts and skips fully faded corpses")

	# 6. RaidScene instantiates, steps with _motion, creates corpses on death, and resets cleanly.
	var scene_res := load("res://scenes/Raid.tscn") as PackedScene
	if scene_res != null:
		var inst := scene_res.instantiate()
		if inst is RaidScene:
			var rs := inst as RaidScene
			rs.set_anchors_preset(Control.PRESET_TOP_LEFT)
			rs.size = Vector2(1280.0, 720.0)
			rs.start_chapter(0)
			rs.battle.deploy("padati", 0.5, 0.5)
			var deployed: Dictionary = rs.battle.troops[0]
			for i in range(6):
				rs._process(STEP)
			var tracked_pose := rs._motion.troop_pose(deployed)
			var tracked_ok := tracked_pose != RaidUnitMotion.neutral_pose()
			deployed["hp"] = 0.0
			rs._process(STEP)
			var has_corpse := rs._motion.corpses().size() == 1
			rs._pen.sprites["probe"] = [PackedVector2Array(), PackedColorArray()]
			rs.start_chapter(0)
			var reset_ok := rs._motion.corpses().is_empty() and rs._pen.sprites.is_empty()
			_check.call(tracked_ok and has_corpse and reset_ok, "RaidScene steps _motion, tracks corpses and resets cleanly")
		inst.free()


func _test_stage3_edge_cases() -> void:
	var cam := RaidArt.make_iso_cam(1280.0, 720.0)
	var pen := RaidPen.new()

	# 1. Flying CorpseGhost full lifecycle (Garuda: drop from sky -> ground -> fade -> expire) and safe life<=0.
	var gar := _troop("garuda", {"x": 8.0, "y": 6.0, "facing": -1})
	var bg := _battle([gar])
	var mg := RaidUnitMotion.Tracker.new()
	mg.update(STEP, bg)
	bg.troops = []
	mg.update(STEP, bg)
	var fly_ok := mg.corpses().size() == 1 and bool(mg.corpses()[0]["flying"])
	var g0 := mg.corpses()[0]
	var p_start := RaidUnitMotion.corpse_pose(g0, 1.0)
	fly_ok = fly_ok and float(p_start["drop"]) == 0.0 and float(p_start["alpha"]) == 1.0
	pen.sprites.clear()
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_corpse(pen, cam, g0, Transform2D.IDENTITY, 0.0)
	var y_sky := pen._pts[0].y if pen._pts.size() > 0 else 0.0
	var max_a_start := 0.0
	for c: Color in pen._cols:
		max_a_start = maxf(max_a_start, c.a)
	_idle_frames(mg, bg, 25)  # ~0.417 s (> 0.4 s drop time)
	var p_landed := RaidUnitMotion.corpse_pose(g0, 1.0)
	fly_ok = fly_ok and float(p_landed["drop"]) >= 0.999
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_corpse(pen, cam, g0, Transform2D.IDENTITY, 0.0)
	var y_ground := pen._pts[0].y if pen._pts.size() > 0 else 0.0
	_idle_frames(mg, bg, 30)  # ~0.917 s (fading)
	var p_fade := RaidUnitMotion.corpse_pose(g0, 1.0)
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_corpse(pen, cam, g0, Transform2D.IDENTITY, 0.0)
	var max_a_fade := 0.0
	for c: Color in pen._cols:
		max_a_fade = maxf(max_a_fade, c.a)
	fly_ok = fly_ok and y_ground > y_sky and float(p_fade["alpha"]) < 0.5 and max_a_fade < max_a_start * 0.6
	_idle_frames(mg, bg, 20)  # > 1.1 s life -> expired
	fly_ok = fly_ok and mg.corpses().is_empty()
	var zero_life := _ghost("padati", "", false)
	zero_life["life"] = 0.0
	var p_zero := RaidUnitMotion.corpse_pose(zero_life, 1.0)
	fly_ok = fly_ok and is_finite(float(p_zero["alpha"])) and is_finite(float(p_zero["sink"]))
	_check.call(fly_ok, "flying Garuda corpse drops from sky, fades alpha, expires, and guards zero life")

	# 2. All 3 hero styles (bow, blade, giant) + cloaked Indrajit + null heroDef defensive safety.
	var heroes_ok := true
	for hid: String in ["arjuna", "indrajit", "ashwatthama", "kumbhakarna"]:
		var hdef: Dictionary = RaidModel.hero_for(hid)
		var icon_id := "dhanurdhara" if hdef["style"] == "bow" else ("gaja" if hdef["style"] == "giant" else "padati")
		var ht := _troop(icon_id, {
			"heroId": hid, "heroDef": hdef, "heroActiveT": 3.0,
			"cloakedT": 3.0 if hid == "indrajit" else 0.0,
			"attacking": true, "sinceBlow": 0.04,
		})
		var hb := _battle([ht])
		var hm := RaidUnitMotion.Tracker.new()
		for i in range(20):
			_tick(ht, STEP, "attack")
			hm.update(STEP, hb)
		RaidUnitMotion.set_enabled(true)
		pen.reset(Transform2D.IDENTITY)
		RaidArt.draw_troop(pen, cam, ht, Transform2D.IDENTITY, 0.0, hm.troop_pose(ht))
		heroes_ok = heroes_ok and pen._pts.size() >= 9
		if hid == "indrajit":
			var saw_cloaked := false
			for c: Color in pen._cols:
				if c.a > 0.05 and c.a < 0.65:
					saw_cloaked = true
					break
			heroes_ok = heroes_ok and saw_cloaked
		RaidUnitMotion.set_enabled(false)
		pen.reset(Transform2D.IDENTITY)
		RaidArt.draw_troop(pen, cam, ht, Transform2D.IDENTITY, 0.0, {})
		heroes_ok = heroes_ok and pen._pts.size() >= 9
	RaidUnitMotion.set_enabled(true)
	var null_hero := _troop("padati", {"heroId": "", "heroDef": null})
	var nb := _battle([null_hero])
	var nm := RaidUnitMotion.Tracker.new()
	nm.update(STEP, nb)
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_troop(pen, cam, null_hero, Transform2D.IDENTITY, 0.0, nm.troop_pose(null_hero))
	heroes_ok = heroes_ok and pen._pts.size() >= 9
	_check.call(heroes_ok, "bow, blade, giant and cloaked heroes render ON/OFF and null heroDef is safe")

	# 3. Exact A/B fallback parity: with motion OFF (flag or env), passing a live pose matches {} identically.
	var pad := _troop("padati", {"attacking": true, "sinceBlow": 0.05, "spawnT": 1.0, "bannerBoosted": true})
	var live_pose := RaidUnitMotion.neutral_pose()
	live_pose["bob"] = 0.25
	live_pose["lean"] = 0.35
	live_pose["offsetX"] = 0.2
	live_pose["strike"] = 0.9
	live_pose["swing"] = 0.81
	live_pose["shieldBrace"] = 0.8
	live_pose["impact"] = 0.9
	RaidUnitMotion.set_enabled(false)
	pen.sprites.clear()
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_troop(pen, cam, pad, Transform2D.IDENTITY, 0.0, {})
	var off_empty_pts := pen._pts.duplicate()
	var off_empty_cols := pen._cols.duplicate()
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_troop(pen, cam, pad, Transform2D.IDENTITY, 0.0, live_pose)
	var ab_troop_ok := pen._pts == off_empty_pts and pen._cols == off_empty_cols

	var cb_ab := RaidBattle.new(0, {}, "arjuna", 7)
	cb_ab.commander["attacking"] = true
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_commander(pen, cam, cb_ab.commander, 1.0, Transform2D.IDENTITY, 0.0, {})
	var cmd_off_pts := pen._pts.duplicate()
	var cmd_off_cols := pen._cols.duplicate()
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_commander(pen, cam, cb_ab.commander, 1.0, Transform2D.IDENTITY, 0.0, live_pose)
	var ab_cmd_ok := pen._pts == cmd_off_pts and pen._cols == cmd_off_cols

	RaidUnitMotion.set_enabled(true)
	OS.set_environment(ENV, "0")
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_troop(pen, cam, pad, Transform2D.IDENTITY, 0.0, live_pose)
	var env_off_ok := pen._pts == off_empty_pts and pen._cols == off_empty_cols
	OS.unset_environment(ENV)
	_check.call(ab_troop_ok and ab_cmd_ok and env_off_ok, "A/B off (flag and env) renders exact pre-motion baseline for troops and commanders")

	# 4. Baseline bannerBoosted key separation & sprite cache cap on hit vs miss (both ON and OFF).
	RaidUnitMotion.set_enabled(false)
	pen.sprites.clear()
	var pad_plain := _troop("padati", {"spawnT": 1.0, "bannerBoosted": false})
	var pad_rallied := _troop("padati", {"spawnT": 1.0, "bannerBoosted": true})
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_troop(pen, cam, pad_plain, Transform2D.IDENTITY, 0.0, {})
	var base_k1 := pen.sprites.size()
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_troop(pen, cam, pad_rallied, Transform2D.IDENTITY, 0.0, {})
	var base_k2 := pen.sprites.size()
	# Fill to exact SPRITE_CACHE_CAP: hitting existing key keeps cache; missing key clears to 1.
	for i in range(RaidArt.SPRITE_CACHE_CAP - pen.sprites.size()):
		pen.sprites["cap_%d" % i] = [PackedVector2Array(), PackedColorArray()]
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_troop(pen, cam, pad_plain, Transform2D.IDENTITY, 0.0, {})
	var hit_kept := pen.sprites.size() == RaidArt.SPRITE_CACHE_CAP
	var gaja_new := _troop("gaja", {"spawnT": 1.0})
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_troop(pen, cam, gaja_new, Transform2D.IDENTITY, 0.0, {})
	var miss_cleared := pen.sprites.size() == 1
	RaidUnitMotion.set_enabled(true)
	_check.call(base_k1 == 1 and base_k2 == 2 and hit_kept and miss_cleared, "baseline bannerBoosted keys separate and cache cap preserves hits / flushes misses")

	# 5. Secondary sway never adds cache keys for narayani, gaja, mahagaja, vanara; articulated buckets do.
	pen.sprites.clear()
	var sec_ok := true
	for id: String in ["narayani", "gaja", "mahagaja", "vanara"]:
		var ut := _troop(id, {"spawnT": 1.0, "attacking": true})
		var sp := RaidUnitMotion.neutral_pose()
		sp["strike"] = 0.5
		sp["secondary"] = 0.0
		sp["swayAmp"] = 0.8
		pen.reset(Transform2D.IDENTITY)
		RaidArt.draw_troop(pen, cam, ut, Transform2D.IDENTITY, 0.0, sp)
		var before_k := pen.sprites.size()
		sp["secondary"] = 2.4
		pen.reset(Transform2D.IDENTITY)
		RaidArt.draw_troop(pen, cam, ut, Transform2D.IDENTITY, 0.0, sp)
		sec_ok = sec_ok and pen.sprites.size() == before_k
	# Garuda wing bucket change DOES add a new cache key.
	var gar_t := _troop("garuda", {"spawnT": 1.0})
	var gp := RaidUnitMotion.neutral_pose()
	gp["wing"] = -1.0
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_troop(pen, cam, gar_t, Transform2D.IDENTITY, 0.0, gp)
	var gar_k1 := pen.sprites.size()
	gp["wing"] = 1.0
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_troop(pen, cam, gar_t, Transform2D.IDENTITY, 0.0, gp)
	var gar_k2 := pen.sprites.size()
	_check.call(sec_ok and gar_k2 == gar_k1 + 1, "secondary sway adds 0 cache keys while articulated wing buckets cache separately")

	# 6. RaidScene headless smoke: hero ability cue forwarding, mid-battle A/B toggle, reduced motion safety.
	var scene_res := load("res://scenes/Raid.tscn") as PackedScene
	if scene_res != null:
		var inst := scene_res.instantiate()
		if inst is RaidScene:
			var rs := inst as RaidScene
			rs.set_anchors_preset(Control.PRESET_TOP_LEFT)
			rs.size = Vector2(1280.0, 720.0)
			rs.start_chapter(0)
			rs.battle.deploy_hero(0.5, 0.5)
			var h_unit: Dictionary = rs.battle.hero
			h_unit["spawnT"] = 1.0
			rs._process(STEP)
			rs.battle.trigger_hero_ability()
			rs._process(STEP)
			var ability_ok: bool = rs._motion.troop_pose(h_unit)["state"] == "ability"
			# Mid-battle A/B toggle off clears corpses and stays crash-free.
			rs.battle.deploy("padati", 1.5, 0.5)
			var p_unit: Dictionary = rs.battle.troops[rs.battle.troops.size() - 1]
			rs._process(STEP)
			p_unit["hp"] = 0.0
			rs._process(STEP)
			var had_corpse := rs._motion.corpses().size() == 1
			RaidUnitMotion.set_enabled(false)
			rs._process(STEP)
			var cleared_off := rs._motion.corpses().is_empty()
			RaidUnitMotion.set_enabled(true)
			rs._process(STEP)
			var still_clean := rs._motion.corpses().is_empty()
			# Reduced motion headless helper safety (out-of-tree).
			RaidUnitMotion.reduced_motion = false
			var rm_off := not rs._is_reduced_motion()
			RaidUnitMotion.reduced_motion = true
			var rm_on := rs._is_reduced_motion()
			RaidUnitMotion.reduced_motion = false
			_check.call(
				ability_ok and had_corpse and cleared_off and still_clean and rm_off and rm_on,
				"RaidScene forwards hero ability events, handles mid-battle A/B toggle and headless reduced motion")
		inst.free()


func _test_setu_vanara_motion() -> void:
	# 1. Choreography fits its attack interval.
	var ch: Dictionary = RaidUnitMotion.CHOREO["setu_vanara"]
	var t_ch: Dictionary = ch["time"]
	var total_t := float(t_ch["windup"]) + float(t_ch["hold"]) + float(t_ch["strike"]) + float(t_ch["follow"]) + float(t_ch["recover"])
	_check.call(
		RaidUnitMotion.choreo_for("setu_vanara") == ch
		and ch["family"] == "melee"
		and total_t <= float(RaidModel.TROOPS["setu_vanara"]["interval"]),
		"setu_vanara choreography is melee and fits its 0.9s attack interval",
	)

	# 2. Hammers while building without mutating sim, produces varied finite poses, and leaves a toppling corpse.
	RaidUnitMotion.set_enabled(true)
	var b := RaidBattle.new(0)
	b.stage = "battle"
	b.commander["dead"] = true
	for d in b.buildings:
		if d["def"]["role"] == "defense":
			d["destroyed"] = true
	b.terrain.fill(RaidModel.TERRAIN_FLAT)
	for pt in [Vector2i(8, 0), Vector2i(9, 0), Vector2i(8, 1), Vector2i(9, 1)]:
		b.terrain[pt.y * RaidModel.GRID + pt.x] = RaidModel.TERRAIN_MOAT
	b.army["setu_vanara"] = 1
	b.deploy("setu_vanara", 0.5, 0.5)
	var t: Dictionary = b.troops[b.troops.size() - 1]
	t["x"] = 7.2
	t["y"] = 1.0
	t["spawnT"] = 1.0
	var d_slow: Dictionary = (t["def"] as Dictionary).duplicate()
	d_slow["speed"] = 0.0
	t["def"] = d_slow
	var m := RaidUnitMotion.Tracker.new()
	var poses: Dictionary = {}
	var finite_ok := true
	var untouched_ok := true
	for _i in range(20):
		b.step(0.05)
		var cd0 := float(t["cd"])
		var sb0 := float(t["sinceBlow"])
		var atk0 := bool(t["attacking"])
		m.update(0.05, b)
		if float(t["cd"]) != cd0 or float(t["sinceBlow"]) != sb0 or bool(t["attacking"]) != atk0:
			untouched_ok = false
		var pose := m.troop_pose(t)
		for k in NUMBERS:
			if not is_finite(float(pose[k])):
				finite_ok = false
		poses[JSON.stringify(pose)] = true
	var hammer_ok := (
		untouched_ok
		and finite_ok
		and bool(t["bridgeBuilding"])
		and float(t["bridgeChannelT"]) > RaidUnitMotion.BUILD_HAMMER_SECONDS
		and poses.size() > 5
	)

	b.shots.append({
		"id": 90001, "kind": "arrow", "x0": float(t["x"]), "y0": float(t["y"]),
		"x1": float(t["x"]), "y1": float(t["y"]), "t": 0.2, "dur": 0.2, "arc": 1.0,
		"damage": 10000.0, "splash": 0.0, "troopId": int(t["id"]), "buildingId": -1,
	})
	b.step(0.05)
	b.step(0.05)
	m.update(0.05, b)
	var corpses := m.corpses()
	var corpse_ok: bool = corpses.size() == 1 and str(corpses[0]["kind"]) == "setu_vanara" and str(corpses[0]["troopId"]) == "setu_vanara"
	for _i in range(4):
		m.update(0.1, b)
	var topple_ok: bool = corpse_ok and float(RaidUnitMotion.corpse_pose(m.corpses()[0])["topple"]) > 0.0

	# 3. RaidArt smoke: setu_vanara ON & OFF, corpse, TERRAIN_BRIDGE planks, and bridge flames.
	var cam := RaidArt.make_iso_cam(1280.0, 720.0)
	var pen := RaidPen.new()
	var sv_t := _troop("setu_vanara", {"attacking": false, "bridgeBuilding": true, "bridgeChannelT": 0.5, "spawnT": 1.0})
	RaidUnitMotion.set_enabled(true)
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_troop(pen, cam, sv_t, Transform2D.IDENTITY, 0.0, RaidUnitMotion.neutral_pose())
	var draw_on_ok := pen._pts.size() >= 9
	RaidUnitMotion.set_enabled(false)
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_troop(pen, cam, sv_t, Transform2D.IDENTITY, 0.0, {})
	var draw_off_ok := pen._pts.size() >= 9
	RaidUnitMotion.set_enabled(true)
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_corpse(pen, cam, m.corpses()[0], Transform2D.IDENTITY, 0.0)
	var draw_corpse_ok := pen._pts.size() >= 9
	var ter: Array = []
	ter.resize(RaidModel.GRID * RaidModel.GRID)
	ter.fill(RaidModel.TERRAIN_FLAT)
	ter[8 * RaidModel.GRID + 8] = RaidModel.TERRAIN_BRIDGE
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_terrain(pen, cam, ter)
	var draw_bridge_ok := pen._pts.size() >= 18
	pen.reset(Transform2D.IDENTITY)
	RaidArt.draw_bridge_flames(pen, cam, 8, 8, 1.2, 0.7)
	var draw_flames_ok := pen._pts.size() >= 18
	_check.call(
		hammer_ok and topple_ok and draw_on_ok and draw_off_ok and draw_corpse_ok and draw_bridge_ok and draw_flames_ok,
		"setu_vanara hammers while channeling, leaves a toppling corpse, and renders troop/corpse/bridge/flames cleanly",
	)

	# 4. RaidScene smoke on moated durg 6 (10 troops + setu_vanara), terrain_ver tracking, legacy buy_upgrade, and reset.
	var legacy_prog := RaidBattle.fresh_progress()
	legacy_prog["gold"] = 5000
	legacy_prog["grain"] = 5000
	(legacy_prog["levels"] as Dictionary).erase("setu_vanara")
	var legacy_up_ok := RaidBattle.buy_upgrade(legacy_prog, "setu_vanara") and int(legacy_prog["levels"]["setu_vanara"]) == 2
	var scene_script: Variant = load("res://scripts/raid/raid_scene.gd")
	var scene_ok := false
	if scene_script != null:
		var inst: Control = scene_script.new()
		inst.start_chapter(6)
		var b_sc: RaidBattle = inst.battle
		var has_sv: bool = int(b_sc.army.get("setu_vanara", 0)) > 0 and b_sc.terrain_ver == 0
		b_sc.stage = "battle"
		b_sc.commander["dead"] = true
		for bd in b_sc.buildings:
			if bd["def"]["role"] == "defense":
				bd["destroyed"] = true
		var m_idx := b_sc.terrain.find(RaidModel.TERRAIN_MOAT)
		b_sc.deploy("setu_vanara", 0.5, 0.5)
		var sv_u: Dictionary = b_sc.troops[b_sc.troops.size() - 1]
		sv_u["x"] = maxf(0.5, float(m_idx % RaidModel.GRID) - 0.5)
		sv_u["y"] = float(m_idx / RaidModel.GRID) + 0.5
		sv_u["spawnT"] = 1.0
		for _i in range(30):
			b_sc.step(0.05)
			inst._update_fx(0.05)
		var built_ver := b_sc.terrain_ver
		b_sc.ignite_bridges_in_radius(float(m_idx % RaidModel.GRID) + 0.5, float(m_idx / RaidModel.GRID) + 0.5, 2.0)
		for _i in range(70):
			b_sc.step(0.05)
			inst._update_fx(0.05)
		var burned_ver := b_sc.terrain_ver
		inst.start_chapter(6)
		var b_reset: RaidBattle = inst.battle
		var burn_clean := true
		for v in b_reset.bridge_burn:
			if v != 0.0:
				burn_clean = false
		scene_ok = has_sv and built_ver > 0 and burned_ver > built_ver and b_reset.terrain_ver == 0 and burn_clean
		inst.free()
	_check.call(legacy_up_ok and scene_ok, "RaidScene handles 10-troop moated durg 6, terrain_ver build/burn updates, legacy buy_upgrade and clean reset")
