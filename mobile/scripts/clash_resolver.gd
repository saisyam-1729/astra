class_name ClashResolver
extends RefCounted
## Astra-vs-astra head-to-head resolver, ported from src/astras/clash.ts (4 tiers).
## Outcome dictionary: killA, killB, text, sub, kind ("sparks"|"steam"|"cosmic"|"feather"|"gust"),
## purify, and optional keepA / keepB (fraction of capability a surviving shaft keeps).

const OVERPOWER := 1.6
const SUPREME := ["vajra", "brahma", "narayana", "pashupata", "vasavi", "vaishnava", "brahmashira"]


static func _counters() -> Dictionary:
	var gd: Node = (Engine.get_main_loop() as SceneTree).root.get_node("GameData")
	return gd.hard_counters


static func is_supreme(id: String) -> bool:
	return SUPREME.has(id)


## True if `response` cleanly negates `incoming` (mirror match or lore counter).
static func is_hard_counter(incoming: String, response: String) -> bool:
	if incoming == response and incoming != "basic":
		return true
	if is_supreme(incoming):
		return false
	var list: Array = _counters().get(incoming, [])
	return list.has(response)


## Astras that negate `incoming` (used by AI counter selection and HUD hints).
static func counters_for(incoming: String) -> Array:
	if incoming == "basic":
		return []
	if is_supreme(incoming):
		return [incoming]
	var list: Array = _counters().get(incoming, []).duplicate()
	if not list.has(incoming):
		list.append(incoming)
	return list


static func _pair(a: String, b: String, x: String, y: String) -> bool:
	return (a == x and b == y) or (a == y and b == x)


## How much a shaft weighs in a clash: what it would hit with, and how fast it comes.
static func clash_mass(damage: float, radius: float, speed_mul: float) -> float:
	return damage * radius * speed_mul


static func _attenuated_keep(stronger: float, weaker: float) -> float:
	var ratio := minf(1.0, weaker / stronger) if stronger > 0.0 else 0.5
	return clampf(1.0 - ratio * 0.55, 0.35, 0.85)


static func _out(kill_a: bool, kill_b: bool, text: String, sub: String, kind: String, purify := false, keep_a := -1.0, keep_b := -1.0) -> Dictionary:
	var o := {"killA": kill_a, "killB": kill_b, "text": text, "sub": sub, "kind": kind, "purify": purify}
	if keep_a >= 0.0:
		o["keepA"] = keep_a
	if keep_b >= 0.0:
		o["keepB"] = keep_b
	return o


static func resolve(a: String, b: String, mass_a := 1.0, mass_b := 1.0) -> Dictionary:
	var counters := _counters()
	# 1. Mirror matches always negate each other.
	if a == b:
		match a:
			"brahma":
				return _out(true, true, "COSMIC CLASH", "Two Brahmastras unmake each other", "cosmic", true)
			"brahmashira":
				return _out(true, true, "COSMIC CLASH", "Two Brahmashirshas unmake each other", "cosmic", true)
			"pashupata":
				return _out(true, true, "RUDRA EQUILIBRIUM", "Two Pashupatastras annul in cosmic fire", "cosmic", true)
			"vaishnava":
				return _out(true, true, "VAISHNAVA EQUILIBRIUM", "Mirror Vaishnavastras dissolve in radiance", "cosmic", true)
			"vasavi":
				return _out(true, true, "SHAKTI CLASH", "Two Vasavi Shaktis shatter in golden thunder", "cosmic")
			"narayana":
				return _out(true, true, "DIVINE STALEMATE", "Mirror Narayanastras quiet the sky", "cosmic")
			"vajra":
				return _out(true, true, "THUNDERCLAP", "Two Vajrastras cancel in lightning", "cosmic")
		return _out(true, true, "ASTRA CLASH", "Equal astras break on each other", "gust" if a == "vayu" else "sparks")

	# 2. Supreme astras cannot be negated except by their exact mirror.
	var sup_a := is_supreme(a)
	var sup_b := is_supreme(b)
	if sup_a and sup_b:
		return _out(false, false, "SUPREME CLASH", "Neither supreme astra yields", "cosmic", false, 0.75, 0.75)
	if sup_a or sup_b:
		var label := (a if sup_a else b).to_upper() + "STRA"
		return _out(not sup_a, not sup_b, label, "Only its mirror can negate a supreme astra", "cosmic", false, 1.0 if sup_a else -1.0, 1.0 if sup_b else -1.0)

	# 3. True elemental / lore counters.
	if _pair(a, b, "agni", "varuna") or _pair(a, b, "agni", "parjanya") or _pair(a, b, "agni", "somastra"):
		var sub := "Lunar frost quenches the flame" if _pair(a, b, "agni", "somastra") else "Fire dies in the torrent"
		return _out(true, true, "NEGATED", sub, "steam")
	if a == "garuda" and (b == "naga" or b == "nagapasha"):
		return _out(false, true, "GARUDA STRIKES", "The serpent is torn from the sky", "feather", false, 0.55)
	if b == "garuda" and (a == "naga" or a == "nagapasha"):
		return _out(true, false, "GARUDA STRIKES", "The serpent is torn from the sky", "feather", false, -1.0, 0.55)
	var b_counters_a: bool = (counters.get(a, []) as Array).has(b)
	var a_counters_b: bool = (counters.get(b, []) as Array).has(a)
	if b_counters_a and a_counters_b:
		var steam := _pair(a, b, "surya", "varuna") or _pair(a, b, "surya", "parjanya")
		return _out(true, true, "NEGATED", "Opposing astras cancel cleanly", "steam" if steam else "sparks")
	if a_counters_b:
		var wind := a == "vayu"
		return _out(not wind, true, "GUST NEGATES" if wind else "NEGATED",
			"Vayavyastra disperses the incoming astra" if wind else "The counter-astra neutralizes the threat",
			"gust" if wind else "sparks", false, 0.45 if wind else -1.0)
	if b_counters_a:
		var wind := b == "vayu"
		return _out(true, not wind, "GUST NEGATES" if wind else "NEGATED",
			"Vayavyastra disperses the incoming astra" if wind else "The counter-astra neutralizes the threat",
			"gust" if wind else "sparks", false, -1.0, 0.45 if wind else -1.0)

	# 4. Non-counter mismatch: the stronger astra continues at reduced capability.
	if a == "basic" and b == "basic":
		return _out(true, true, "ASTRA CLASH", "The shafts break on each other", "sparks")
	if mass_a >= mass_b:
		var keep := _attenuated_keep(mass_a, mass_b)
		return _out(false, true, "WEAKENED", "Not a true counter - breaks through at %d%% power" % roundi(keep * 100.0), "sparks", false, keep)
	var keep_b := _attenuated_keep(mass_b, mass_a)
	return _out(true, false, "WEAKENED", "Not a true counter - breaks through at %d%% power" % roundi(keep_b * 100.0), "sparks", false, -1.0, keep_b)
