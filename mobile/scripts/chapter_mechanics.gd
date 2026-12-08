class_name ChapterMechanics
extends RefCounted
## Milestone 8 signature mechanics for the first three bosses, driven by BossPhase events:
##   Jayadratha - The Sunset Vow: a solar dial counts down; headshots and perfect blocks delay the
##                sunset, and in the last seconds Krishna's eclipse exposes him (1.5x damage).
##   Karna      - The Wheel of Fate: below half HP the chariot wheel sinks (no dodging) and the
##                player makes the Dharma-Sankata choice.
##   Indrajit   - Nikumbhila Yajna: unseen after each astra (Shabdavedhi / Suryastra / Vayavyastra
##                reveal him); at 35% HP he retreats behind an 80 HP altar charging a Brahmastra.

const SUN_TOTAL := 80.0
const ECLIPSE_AT := 15.0
const HEADSHOT_DELAY := 4.0
const INTERCEPT_DELAY := 5.0
const SINK_PX := 45.0
const SINK_SECONDS := 8.0
const ALTAR_HP := 80.0
const ALTAR_CHARGE := 18.0
const REVEALERS := ["shabdavedhi", "surya", "vayu"]

var kind := ""
var battle: Battle
# Jayadratha
var sun_t := SUN_TOTAL
var eclipse := false
# Karna
var wheel := ""  # "", "sunk", "restored"
var wheel_t := 0.0
# Indrajit
var altar: Dictionary = {}
var altar_broken := false


func setup(b: Battle, chapter_name: String) -> void:
	battle = b
	kind = chapter_name.to_lower()
	sun_t = SUN_TOTAL
	eclipse = false
	wheel = ""
	altar = {}
	altar_broken = false


func active() -> bool:
	return kind in ["jayadratha", "karna", "indrajit"]


func on_phase(phase: BossPhase) -> void:
	match phase.special_ability_id:
		"wheel_sink":
			_sink_wheel()
		"altar":
			_raise_altar()


func update(dt: float) -> void:
	if not active() or battle.over:
		return
	match kind:
		"jayadratha":
			_update_sun(dt)
		"karna":
			_update_wheel(dt)
		"indrajit":
			_update_altar(dt)


# --- Jayadratha ---------------------------------------------------------------------------------

func _update_sun(dt: float) -> void:
	sun_t = maxf(0.0, sun_t - dt)
	var frac := sun_t / SUN_TOTAL
	if battle.atmosphere != null and battle.atmosphere.modulate_node != null:
		var day := Color(1.04, 0.95, 0.82)
		var dusk := Color(0.92, 0.5, 0.42)
		battle.atmosphere.modulate_node.color = dusk.lerp(day, frac)
	if not eclipse and sun_t <= ECLIPSE_AT:
		eclipse = true
		battle.right["dmg_taken_mul"] = 1.5
		battle.say("SUDARSHANA ECLIPSE  -  HIS GUARD FALLS", 2.4)
	if sun_t <= 0.0 and battle.left["alive"]:
		battle.say("THE SUN HAS SET", 2.0)
		battle._defeat(battle.left, "right")


# --- Karna --------------------------------------------------------------------------------------

func _sink_wheel() -> void:
	wheel = "sunk"
	wheel_t = SINK_SECONDS
	battle.right["sink_goal"] = SINK_PX
	battle.right["dodge_cd"] = 999.0
	battle.say("THE EARTH SWALLOWS THE WHEEL", 2.2)
	battle.choice = {
		"id": "dharma_sankata", "title": "DHARMA-SANKATA",
		"text": "Karna's wheel is sunk in the earth. A warrior defenceless - strike, or hold to Kshatriya dharma?",
		"options": [
			{"id": "strike", "label": "Strike while sunken\nfree critical shot  ·  his wrath +20%"},
			{"id": "hold", "label": "Hold fire\n+35 Tapas  ·  your next astra costs half"},
		],
	}


func resolve_choice(option_id: String) -> void:
	var left := battle.left
	var foe := battle.right
	if option_id == "strike":
		left["free_crit"] = true
		foe["dmg_dealt_mul"] = 1.2
		foe["aggression"] = clampf(float(foe["aggression"]) + 0.1, 0.0, 1.0)
		battle.say("THE WRATH OF THE SUN-SON", 1.8)
	else:
		left["tapas"] = clampf(float(left["tapas"]) + 35.0, 0.0, Progression.TAPAS_MAX)
		left["counter_discount"] = true
		wheel_t = minf(wheel_t, 5.0)  # he is allowed to right his chariot sooner
		battle.say("DHARMA HONOURED", 1.8)


func _update_wheel(dt: float) -> void:
	var foe := battle.right
	if wheel == "sunk":
		foe["dodge_cd"] = 999.0
		if battle.choice.is_empty():
			wheel_t -= dt
		if wheel_t <= 0.0:
			wheel = "restored"
			foe["sink_goal"] = 0.0
			foe["dodge_cd"] = 0.0
			battle.say("THE WHEEL IS FREE", 1.4)


# --- Indrajit -----------------------------------------------------------------------------------

func _raise_altar() -> void:
	var foe := battle.right
	altar = {"x": float(foe["x"]) + 150.0, "y": float(foe["y"]) + 20.0, "hp": ALTAR_HP, "max": ALTAR_HP, "t": ALTAR_CHARGE, "hit": 0.0}
	foe["veil"] = 3600.0
	battle.say("NIKUMBHILA YAJNA  -  BREAK THE ALTAR", 2.4)


func _update_altar(dt: float) -> void:
	if altar.is_empty():
		return
	altar["hit"] = maxf(0.0, float(altar["hit"]) - dt * 3.0)
	altar["t"] -= dt
	if altar["t"] <= 0.0:
		_complete_yajna()


func _complete_yajna() -> void:
	var foe := battle.right
	altar = {}
	foe["veil"] = 0.0
	if not battle.left["alive"]:
		return
	var solved := Ballistics.solve_aim({
		"origin": Structures.bow_pos(foe, Ballistics.rest_angle(foe["facing"])), "facing": foe["facing"],
		"target": Vector2(battle.left["x"], battle.left["y"] - 62.0), "wind": battle.wind, "astra": "brahma",
		"skill": 0.9, "surface": battle._surface_callable(),
	}, battle.rng)
	battle.say("THE YAJNA IS COMPLETE  -  BRAHMASTRA", 2.0)
	battle._spawn(foe, "brahma", solved["angle"], solved["power"])


## Shafts that would strike Indrajit while the altar stands break the altar instead.
func absorb(p: Dictionary, foe: Dictionary) -> bool:
	if altar.is_empty() or p["owner"] != "left" or foe["warrior"] != "indrajit":
		return false
	altar["hp"] -= float(p["damage"]) * (2.0 if p["astra"] in BattleArt.SUPREMES else 1.0)
	altar["hit"] = 1.0
	p["alive"] = false
	battle.add_floater(float(altar["x"]), float(altar["y"]), "%d" % int(p["damage"]), false)
	if altar["hp"] <= 0.0:
		altar = {}
		altar_broken = true
		foe["veil"] = 0.0
		foe["stun"] = maxf(foe["stun"], 2.2)
		battle.say("THE ALTAR SHATTERS", 2.0)
	return true


## Called for every body or ground impact by `p` near `foe`.
func on_impact(p: Dictionary, foe: Dictionary, kind_hit: String, ground_dist := 0.0) -> void:
	if kind == "jayadratha" and p["owner"] == "left" and kind_hit == "head":
		sun_t = minf(SUN_TOTAL, sun_t + HEADSHOT_DELAY)
		battle.add_floater(float(foe["x"]), float(foe["y"]) - 30.0, "+%ds SUN" % int(HEADSHOT_DELAY), true)
	if kind == "indrajit" and p["astra"] in REVEALERS and foe["veil"] > 0.0 and altar.is_empty():
		if kind_hit != "ground" or ground_dist < 240.0:
			foe["veil"] = 0.0
			battle.say("MAYA UNVEILED", 1.2)


func on_intercept() -> void:
	if kind == "jayadratha":
		sun_t = minf(SUN_TOTAL, sun_t + INTERCEPT_DELAY)
		battle.add_floater(float(battle.left["x"]), float(battle.left["y"]) - 30.0, "+%ds SUN" % int(INTERCEPT_DELAY), true)


# --- Presentation -------------------------------------------------------------------------------

## HUD bars: [{text, frac, color}].
func hud_lines() -> Array:
	var out: Array = []
	if kind == "jayadratha" and not battle.over:
		out.append({"text": "SUNSET  %d:%02d" % [int(sun_t) / 60, int(sun_t) % 60], "frac": sun_t / SUN_TOTAL, "color": Color(1.0, 0.62, 0.3) if not eclipse else Color(0.7, 0.6, 1.0)})
	if kind == "indrajit" and not altar.is_empty():
		out.append({"text": "BRAHMASTRA  %ds" % ceili(float(altar["t"])), "frac": 1.0 - float(altar["t"]) / ALTAR_CHARGE, "color": Color(1.0, 0.85, 0.4)})
		out.append({"text": "ALTAR", "frac": float(altar["hp"]) / float(altar["max"]), "color": Color(0.9, 0.35, 0.3)})
	return out


func draw(ci: CanvasItem, time: float) -> void:
	if altar.is_empty():
		return
	var c := Vector2(altar["x"], altar["y"])
	var charge := 1.0 - float(altar["t"]) / ALTAR_CHARGE
	var flick := 0.85 + 0.15 * sin(time * 14.0)
	ci.draw_circle(c + Vector2(0, -34), (34.0 + 40.0 * charge) * flick, Color(1.0, 0.45, 0.12, 0.28))
	ci.draw_circle(c + Vector2(0, -36), 16.0 * flick, Color(1.0, 0.85, 0.4, 0.8))
	var tint := Color(0.45, 0.3, 0.28).lightened(float(altar["hit"]) * 0.6)
	ci.draw_colored_polygon(PackedVector2Array([c + Vector2(-34, 0), c + Vector2(34, 0), c + Vector2(24, -22), c + Vector2(-24, -22)]), tint)
	ci.draw_arc(c + Vector2(0, -34), 44.0, 0.0, TAU * charge, 32, Color(1, 0.9, 0.5, 0.9), 3.0)
	ci.draw_rect(Rect2(c.x - 34, c.y + 8, 68, 6), Color(0, 0, 0, 0.6))
	ci.draw_rect(Rect2(c.x - 34, c.y + 8, 68.0 * float(altar["hp"]) / float(altar["max"]), 6), Color(0.9, 0.35, 0.3))
