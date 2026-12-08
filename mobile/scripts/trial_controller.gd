class_name TrialController
extends RefCounted
## Runs one TapasyaTrial inside a Battle: the Kirata's Test (Pashupatastra), the Blindfolded Sabha
## (Shabdavedhi) and Khandava's Canopy (Varunastra + Parjanyastra). It reads the battle through a
## few hooks (update, filter_shaft, on_ground, on_clash) and ends the battle itself.

const POOL_Y := 664.0
const TARGET_R := 30.0
const BOLT_EVERY := 3.2

var trial: TapasyaTrial
var battle: Battle
var state := "running"  # "running" | "won" | "lost"
var hits := 0
var misses := 0
var counters := 0
var elapsed := 0.0
var target := Vector2(840, 250)  # Matsya-Yantra fish
var negated := 0

var _bolt_t := 1.5
var _chime_t := 0.0
var _last_foe_hp := 0.0


func setup(b: Battle, t: TapasyaTrial) -> void:
	battle = b
	trial = t
	state = "running"
	hits = 0
	misses = 0
	counters = 0
	elapsed = 0.0
	negated = 0
	var foe := b.right
	foe["hotbar"] = ["basic"]
	foe["blessed"] = ["basic"]
	foe["dodge_cd"] = 999.0
	_last_foe_hp = float(foe["hp"])
	if t.kind == "matsya" or t.kind == "khandava":
		foe["reload"] = 9999.0
	if b.atmosphere != null:
		b.atmosphere.set_mood(t.kind)


func turns() -> int:
	return int(battle.stats["shots"]) - int(battle.stats.get("player_shots", 0))


func update(dt: float) -> void:
	if state != "running" or battle.over:
		return
	elapsed += dt
	var foe := battle.right
	match trial.kind:
		"kirata":
			# The Kirata cannot be felled: wounds are counted, then forgotten.
			if float(foe["hp"]) < _last_foe_hp - 0.01:
				hits += 1
				battle.add_floater(foe["x"], foe["y"] - 40.0, "WOUNDED", true)
			foe["hp"] = foe["max_hp"]
			_last_foe_hp = float(foe["hp"])
			if turns() >= trial.turns and hits >= trial.target_hits:
				_finish("won", "THE KIRATA IS REVEALED")
		"matsya":
			foe["reload"] = 99.0
			var t := elapsed
			target = Vector2(840.0 + sin(t * 0.55) * 430.0, 250.0 + sin(t * 0.9) * 60.0)
			_chime(dt)
			if hits >= trial.target_hits:
				_finish("won", "THE FISH IS PIERCED")
			elif misses > trial.max_misses:
				_finish("lost", "THE ARROWS ARE SPENT")
		"khandava":
			foe["reload"] = 99.0
			_bolt_t -= dt
			if _bolt_t <= 0.0:
				_bolt_t = BOLT_EVERY
				_spawn_bolt()
			if counters >= trial.required_counters:
				_finish("won", "THE FOREST IS SPARED")
	if state == "running" and elapsed >= trial.max_duration:
		_finish("lost", "THE TRIAL ENDS")


func _finish(result: String, text: String) -> void:
	if state != "running":
		return
	state = result
	battle.say(text, 2.6)
	if not battle.over:
		battle.over = true
		battle.winner = "left" if result == "won" else "right"
		battle.ended.emit(battle.winner)


func _spawn_bolt() -> void:
	var x: float = float(battle.left["x"]) + battle.rng.randf_range(60.0, 300.0)
	var p := {
		"id": battle.next_id, "owner": "right", "astra": "indra", "x": x, "y": -20.0, "vx": 0.0, "vy": 360.0,
		"radius": 10.0, "damage": 12.0, "knock_mul": 1.0, "gravityScale": 0.0, "windScale": 0.0,
		"alive": true, "age": 0.0, "assist": false, "child": true, "bolt": true,
	}
	battle.next_id += 1
	battle.projectiles.append(p)


## Called for every shaft each step. Returns true when the trial consumed it.
func filter_shaft(p: Dictionary) -> bool:
	if state != "running":
		return false
	match trial.kind:
		"kirata":
			if p["owner"] == "left" and p["astra"] != "basic":
				var chest := Vector2(battle.right["x"], battle.right["y"] - 62.0)
				if Vector2(p["x"], p["y"]).distance_to(chest) < 240.0:
					p["alive"] = false
					negated += 1
					battle.say("THE KIRATA NEGATES YOUR ASTRA", 1.2)
					return true
		"matsya":
			if p["owner"] == "left" and Vector2(p["x"], p["y"]).distance_to(target) < TARGET_R + float(p["radius"]):
				p["alive"] = false
				hits += 1
				battle.say("MATSYA-YANTRA  %d / %d" % [hits, trial.target_hits], 1.0)
				battle.add_floater(target.x, target.y, "HIT", true)
				return true
	return false


func on_ground(p: Dictionary) -> void:
	if state == "running" and trial.kind == "matsya" and p["owner"] == "left":
		misses += 1


func on_clash(a: Dictionary, b: Dictionary) -> void:
	if state != "running" or trial.kind != "khandava":
		return
	for q in [a, b]:
		if q.get("bolt", false):
			q["alive"] = false  # a block always shatters the bolt
			counters += 1
			battle.say("BOLT BLOCKED  %d / %d" % [counters, trial.required_counters], 0.9)
			return


## Spatial chime that swells as the player's aim line approaches the unseen fish.
func _chime(dt: float) -> void:
	_chime_t -= dt
	var a := battle.left
	if not a["drawing"] or battle.fx == null or _chime_t > 0.0:
		return
	var bow := Structures.bow_pos(a, a["aim_angle"])
	var want := atan2(target.y - bow.y, target.x - bow.x)
	var err := absf(Ballistics.wrap_angle(float(a["aim_angle"]) - want))
	_chime_t = 0.18 + minf(err, 1.0) * 1.2
	var root := (Engine.get_main_loop() as SceneTree).root
	if root.has_node("AudioManager"):
		root.get_node("AudioManager").play_sfx("ting", -26.0 + (1.0 - minf(err * 2.0, 1.0)) * 20.0)


func hud_lines() -> Array:
	var out: Array = []
	var left_s := maxf(0.0, trial.max_duration - elapsed)
	var clock := "%d:%02d" % [int(left_s) / 60, int(left_s) % 60]
	match trial.kind:
		"kirata":
			out.append({"text": "VOLLEYS SURVIVED  %d / %d" % [mini(turns(), trial.turns), trial.turns], "frac": float(mini(turns(), trial.turns)) / float(trial.turns), "color": Color(0.8, 0.9, 1.0)})
			out.append({"text": "WOUNDS  %d / %d    %s" % [hits, trial.target_hits, clock], "frac": float(hits) / float(maxi(1, trial.target_hits)), "color": Color(1.0, 0.8, 0.4)})
		"matsya":
			out.append({"text": "HITS  %d / %d    MISSES  %d / %d" % [hits, trial.target_hits, misses, trial.max_misses], "frac": float(hits) / float(trial.target_hits), "color": Color(0.5, 0.85, 1.0)})
		"khandava":
			out.append({"text": "BOLTS BLOCKED  %d / %d    %s" % [counters, trial.required_counters, clock], "frac": float(counters) / float(trial.required_counters), "color": Color(0.9, 0.95, 1.0)})
	return out


func draw(ci: CanvasItem, time: float) -> void:
	if trial.kind != "matsya" or state != "running":
		return
	# The pool: a dark mirror along the foot of the arena, showing the fish only as a reflection.
	ci.draw_rect(Rect2(-100, POOL_Y, 1880, 120), Color(0.04, 0.08, 0.16, 0.92))
	var ry := POOL_Y + 16.0 + (target.y - 190.0) * 0.18
	for i in range(3):
		var r := 18.0 + float(i) * 12.0 + 3.0 * sin(time * 3.0 + float(i))
		ci.draw_arc(Vector2(target.x, ry), r, 0.0, TAU, 32, Color(0.6, 0.85, 1.0, 0.35 - float(i) * 0.1), 2.0)
	ci.draw_circle(Vector2(target.x, ry), 9.0, Color(1.0, 0.9, 0.55, 0.95))
