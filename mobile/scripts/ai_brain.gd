class_name AiBrain
extends RefCounted
## Opponent decisions (port of src/ai/brain.ts). The archer Dictionary needs: warrior, bow,
## tapas, diff (1..5), skill and aggression. `can_use` is an optional Callable(id) -> bool, used
## to honour once-per-campaign seals. Counters must be latched per incoming shaft by the caller
## (see Battle._update_ai) so they are rolled once per volley, never every tick.


static func _gd() -> Node:
	return (Engine.get_main_loop() as SceneTree).root.get_node("GameData")


static func _allowed(a: Dictionary, id: String, can_use: Callable) -> bool:
	return float(a["tapas"]) >= Progression.tapas_cost(a["warrior"], id, a.get("bow", "default")) and (not can_use.is_valid() or can_use.call(id))


## The shaft to answer first: Supreme threats, then the hardest hitting.
static func top_threat(shafts: Array) -> Dictionary:
	var gd := _gd()
	var best: Dictionary = {}
	for p in shafts:
		if best.is_empty():
			best = p
			continue
		var sp: int = 1 if gd.is_supreme(p["astra"]) else 0
		var sb: int = 1 if gd.is_supreme(best["astra"]) else 0
		if sp > sb or (sp == sb and float(p["damage"]) > float(best["damage"])):
			best = p
	return best


## Counter-astra against `incoming` shafts, or {} to answer with nothing special.
## Returns {astra, target}.
static func pick_counter(a: Dictionary, incoming: Array, can_use: Callable, rng: RandomNumberGenerator) -> Dictionary:
	if incoming.is_empty():
		return {}
	var gd := _gd()
	var diff: int = a["diff"]
	var agg: float = a.get("aggression", 0.5)
	var sorted := incoming.duplicate()
	# Supreme threats first, then the hardest-hitting shafts.
	sorted.sort_custom(func(x: Dictionary, y: Dictionary) -> bool:
		var sx := 1 if gd.is_supreme(x["astra"]) else 0
		var sy := 1 if gd.is_supreme(y["astra"]) else 0
		if sx != sy:
			return sx > sy
		return float(x["damage"]) > float(y["damage"]))
	for threat in sorted:
		if threat["astra"] == "basic":
			continue
		if gd.is_supreme(threat["astra"]):
			# A Supreme astra is negated only by its exact mirror.
			if diff >= 5 and _allowed(a, threat["astra"], can_use) and rng.randf() < 0.55 + agg * 0.35:
				return {"astra": threat["astra"], "target": threat}
			continue
		var candidates: Array = ClashResolver.counters_for(threat["astra"]).filter(func(id: String) -> bool:
			if not _allowed(a, id, can_use):
				return false
			var cost: float = gd.astras[id]["cost"]
			if diff < 2 and cost >= 25.0:
				return false
			if diff < 3 and cost >= 35.0:
				return false
			if diff < 4 and cost >= 55.0:
				return false
			return true)
		if not candidates.is_empty():
			var chance := minf(0.88, 0.22 + diff * 0.1 + agg * 0.22)
			if rng.randf() < chance:
				return {"astra": candidates[0], "target": threat}
	return {}


## The astra the opponent opens with. Aggression governs how eagerly it spends Tapas.
static func pick_offense(a: Dictionary, enemy_hp: float, can_use: Callable, rng: RandomNumberGenerator) -> String:
	var d: int = a["diff"]
	var agg: float = a.get("aggression", 0.5)
	var skill: float = a.get("skill", 0.5)
	var bias := 0.7 + agg * 0.6
	if d >= 5 and (enemy_hp < 72.0 or rng.randf() < 0.16 * bias):
		var supremes: Array = ["pashupata", "brahma", "narayana"].filter(func(id: String) -> bool: return _allowed(a, id, can_use))
		if not supremes.is_empty() and rng.randf() < 0.55:
			return supremes[rng.randi() % supremes.size()]
	if d >= 5 and _allowed(a, "bhargava", can_use) and rng.randf() < 0.2 * bias:
		return "bhargava"
	if d >= 4 and _allowed(a, "surya", can_use) and rng.randf() < 0.18 * bias:
		return "surya"
	if d >= 4 and _allowed(a, "vajra", can_use) and rng.randf() < 0.22 * bias:
		return "vajra"
	if d >= 4 and _allowed(a, "garuda", can_use) and enemy_hp < 52.0 and rng.randf() < 0.4:
		return "garuda"
	if d >= 4 and _allowed(a, "brahma", can_use) and (enemy_hp < 75.0 or rng.randf() < 0.18 * bias):
		return "brahma"
	if d >= 3:
		if _allowed(a, "indra", can_use) and rng.randf() < (0.22 + skill * 0.12) * bias:
			return "indra"
		if _allowed(a, "sammohana", can_use) and rng.randf() < 0.15 * bias:
			return "sammohana"
		if _allowed(a, "twashtra", can_use) and rng.randf() < 0.15 * bias:
			return "twashtra"
		if _allowed(a, "parvata", can_use) and rng.randf() < 0.2 * bias:
			return "parvata"
		if _allowed(a, "naga", can_use) and rng.randf() < 0.28 * bias:
			return "naga"
	if d >= 2:
		if _allowed(a, "parjanya", can_use) and rng.randf() < 0.22 * bias:
			return "parjanya"
		if _allowed(a, "vayu", can_use) and rng.randf() < 0.24 * bias:
			return "vayu"
		if _allowed(a, "agni", can_use) and rng.randf() < 0.28 * bias:
			return "agni"
		if _allowed(a, "varuna", can_use) and rng.randf() < 0.22 * bias:
			return "varuna"
	if d == 1 and _allowed(a, "agni", can_use) and rng.randf() < 0.2 * bias:
		return "agni"
	return "basic"
