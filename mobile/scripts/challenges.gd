class_name Challenges
extends RefCounted
## Milestone 9 meta layer: astra mastery + Guru-Shishya scrolls, Dharma Yuddha constraint duels,
## the Rajasuya Gauntlet with Rishi Boons, and the daily Astra Pariksha puzzle. Pure functions over
## the profile (plus plain dictionaries) so everything is testable headless.

const MASTERY_BLOCKS := 5
const MASTERY_COST_MUL := 0.9  # modest: never applied to Supreme astras
const SCROLL_XP_MUL := 0.5
const GAUNTLET_LEN := 5
const GAUNTLET_TAPAS := 70.0  # bouts start lean so boons matter

const DHARMA_RULES := {
	"no_supreme": {"name": "No Supremes", "text": "No Supreme astra may be loosed."},
	"no_dodge": {"name": "No Dodging", "text": "Stand your ground: dodging is adharma."},
	"plain_only": {"name": "Plain Arrows Only", "text": "Only the ordinary arrow."},
	"spare_horses": {"name": "Never Harm Horses", "text": "Strike the warrior, never the steeds."},
	"true_counters": {"name": "True Counters Only", "text": "Answer an astra only with its listed counter."},
}
const DHARMA_COSMETICS := ["Sattva Aura", "Lotus Quiver", "Dharma Banner", "Saffron Fletching", "Conch Charm"]

const BOONS := {
	"tapas": {"name": "Tapas Reserve", "text": "Begin every bout with +10 Tapas (stacks)."},
	"spark": {"name": "Agneyastra Spark", "text": "A perfect block sears the foe for 8."},
	"armor": {"name": "Living Chariot", "text": "The chariot slowly mends itself."},
	"window": {"name": "Eye of the Rishi", "text": "A wider intercept window."},
}


static func _p() -> Dictionary:
	return (Engine.get_main_loop() as SceneTree).root.get_node("ProfileStore").profile


static func _gd() -> Node:
	return (Engine.get_main_loop() as SceneTree).root.get_node("GameData")


# --- Mastery & Guru-Shishya scrolls ---------------------------------------------------------------

static func mastery_key(warrior: String, astra: String) -> String:
	return "%s:%s" % [warrior, astra]


static func blocks(warrior: String, astra: String) -> int:
	return int(_p()["mastery"].get(mastery_key(warrior, astra), 0))


static func is_mastered(warrior: String, astra: String) -> bool:
	return blocks(warrior, astra) >= MASTERY_BLOCKS


## Records a perfect block made with `astra`. Returns "" normally, "mastered" on reaching the
## threshold (which also grants a Guru Scroll). Plain arrows and a mastered astra don't count.
static func record_block(warrior: String, astra: String) -> String:
	if astra == "basic" or is_mastered(warrior, astra):
		return ""
	var p := _p()
	var m: Dictionary = p["mastery"]
	var k := mastery_key(warrior, astra)
	m[k] = int(m.get(k, 0)) + 1
	if int(m[k]) >= MASTERY_BLOCKS:
		if not p["guruScrolls"].has(astra):
			p["guruScrolls"].append(astra)
		return "mastered"
	return ""


static func has_scroll(astra: String) -> bool:
	return _p()["guruScrolls"].has(astra)


## Tapasya XP price of an astra: halved once any warrior has mastered it and left a Guru Scroll.
static func unlock_xp(astra: String, base_xp: int) -> int:
	return int(roundf(float(base_xp) * SCROLL_XP_MUL)) if has_scroll(astra) else base_xp


## Tapas price multiplier for a warrior who has mastered `astra`. Supremes are excluded so the
## mirror-only rule and their cost curve stay intact.
static func cost_mul(warrior: String, astra: String) -> float:
	if astra == "basic" or _gd().is_supreme(astra):
		return 1.0
	return MASTERY_COST_MUL if is_mastered(warrior, astra) else 1.0


# --- Dharma Yuddha ----------------------------------------------------------------------------------

static func dharma_rules_dict(ids: Array) -> Dictionary:
	var out := {}
	for id in ids:
		if DHARMA_RULES.has(id):
			out[id] = true
	return out


## Sattva score 0..100 from the violations a duel recorded. Each breach costs 25.
static func sattva(violations: Array) -> int:
	return clampi(100 - 25 * violations.size(), 0, 100)


## Evaluates a finished Dharma Yuddha. A win with Sattva >= 75 earns a cosmetic; returns its name
## ("" when none) and records it in the profile.
static func dharma_reward(won: bool, violations: Array, rule_ids: Array) -> String:
	if not won or sattva(violations) < 75 or rule_ids.is_empty():
		return ""
	var p := _p()
	var owned: Array = p["dharmaRewards"]
	for c in DHARMA_COSMETICS:
		if not owned.has(c):
			owned.append(c)
			return c
	return ""


# --- Rajasuya Gauntlet ------------------------------------------------------------------------------

static func new_run() -> Dictionary:
	return {"bout": 0, "boons": [], "hp_frac": 1.0, "over": false}


static func apply_boons(boons: Array, archer: Dictionary) -> void:
	for b in boons:
		match b:
			"tapas":
				archer["tapas"] = minf(float(archer["tapas"]) + 10.0, Progression.TAPAS_MAX)
			"window":
				archer["window_mul"] = 1.5
			"armor", "spark":
				pass  # battle-level flags, see boon_flags


static func boon_flags(boons: Array) -> Dictionary:
	return {"spark_boon": boons.has("spark"), "armor_regen": boons.has("armor")}


static func offer_boons(run: Dictionary, rng: RandomNumberGenerator) -> Array:
	var pool: Array = BOONS.keys().filter(func(k: String) -> bool: return not run["boons"].has(k) or k == "tapas")
	var out: Array = []
	while out.size() < 3 and not pool.is_empty():
		out.append(pool.pop_at(rng.randi() % pool.size()))
	return out


static func record_gauntlet(bouts_won: int) -> bool:
	var p := _p()
	if bouts_won > int(p["gauntletBest"]):
		p["gauntletBest"] = bouts_won
		return true
	return false


## Heal between bouts: recover 35% of max, so a long run still wears the player down.
static func heal_frac(hp_frac: float) -> float:
	return minf(1.0, hp_frac + 0.35)


# --- Astra Pariksha (daily puzzle) ------------------------------------------------------------------

static func day_key(unix: int = -1) -> String:
	var t := Time.get_datetime_dict_from_unix_time(unix if unix >= 0 else int(Time.get_unix_time_from_system()))
	return "%04d-%02d-%02d" % [t["year"], t["month"], t["day"]]


static func seed_for(day: String) -> int:
	return hash(day) & 0x7fffffff


## Deterministic puzzle description for a day: same key, same puzzle on every device.
static func daily_puzzle(day: String) -> Dictionary:
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_for(day)
	var ladder: Array = _gd().ladder
	var foe: Dictionary = ladder[rng.randi() % ladder.size()]
	var pool: Array = ["agni", "varuna", "vayu", "parjanya", "naga", "garuda", "somastra", "indra", "twashtra"]
	var hotbar: Array = ["basic"]
	while hotbar.size() < 4:
		var a: String = pool[rng.randi() % pool.size()]
		if not hotbar.has(a):
			hotbar.append(a)
	var shafts: Array = []
	for i in range(rng.randi_range(1, 2)):
		var a: String = hotbar[rng.randi_range(1, hotbar.size() - 1)]
		var counters: Array = _gd().astras[a].get("counters", [])
		var inbound: String = String(counters[0]) if not counters.is_empty() else "agni"
		shafts.append({"astra": inbound, "x": 520.0 + float(i) * 160.0 + rng.randf_range(-40.0, 40.0), "y": 180.0 + rng.randf_range(0.0, 80.0)})
	return {
		"day": day, "foe": foe["warriorId"], "foe_hp": 18.0 + float(rng.randi_range(0, 10)),
		"player_hp": 40.0 + float(rng.randi_range(0, 20)), "tapas": 55.0 + float(rng.randi_range(0, 25)),
		"hotbar": hotbar, "shafts": shafts, "par_tapas": 40.0 + float(rng.randi_range(0, 20)), "par_shots": rng.randi_range(3, 5),
	}


## 3 stars: won within par tapas and shots; 2: won within double par; 1: any win; 0: lost.
static func puzzle_stars(won: bool, tapas_spent: float, shots: int, puzzle: Dictionary) -> int:
	if not won:
		return 0
	if tapas_spent <= float(puzzle["par_tapas"]) and shots <= int(puzzle["par_shots"]):
		return 3
	if tapas_spent <= float(puzzle["par_tapas"]) * 2.0 and shots <= int(puzzle["par_shots"]) * 2:
		return 2
	return 1


static func record_stars(day: String, stars: int) -> bool:
	var m: Dictionary = _p()["kutaStars"]
	if stars > int(m.get(day, 0)):
		m[day] = stars
		return true
	return false


# --- Penance trials ---------------------------------------------------------------------------------

static func trial_available(t: TapasyaTrial) -> bool:
	return int(_p()["ladderCleared"]) >= t.requires_chapters


static func trial_done(id: String) -> bool:
	return _p()["trialsDone"].has(id)


## Marks the trial done and grants its reward astras to the selected warrior. Returns the granted ids.
static func complete_trial(t: TapasyaTrial) -> Array:
	var p := _p()
	var granted: Array = []
	if not p["trialsDone"].has(t.trial_id):
		p["trialsDone"].append(t.trial_id)
	var ps: Node = (Engine.get_main_loop() as SceneTree).root.get_node("ProfileStore")
	for a in t.reward_astras:
		if not ps.warrior_astras(p["selectedWarrior"]).has(a):
			ps.grant_astra(p["selectedWarrior"], a)
			granted.append(a)
	return granted
