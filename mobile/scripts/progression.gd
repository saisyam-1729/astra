class_name Progression
extends RefCounted
## Warrior blessings, unlock rules, bows, Tapas costs, campaign seals and match records
## (port of src/progression/{profile,warriors,bows}.ts and the ladder helpers in ai/roster.ts).
## Everything reads and writes ProfileStore.profile, so it can be tested with a scratch profile.

const TAPAS_MAX := 999.0
const TAPAS_CARRY_CAP := 40.0
## [wins, minutes, xp] to attain each astra (profile.ts astraRule).
const ASTRA_RULES := {
	"basic": [0, 0, 0], "agni": [1, 4, 250], "varuna": [3, 10, 450], "vayu": [5, 16, 700],
	"parjanya": [7, 0, 950], "naga": [9, 22, 1200], "garuda": [11, 0, 1450], "parvata": [13, 30, 1750],
	"sammohana": [12, 0, 1600], "twashtra": [15, 35, 1950], "indra": [17, 0, 2300], "vajra": [20, 45, 2800],
	"surya": [23, 0, 3300], "bhargava": [26, 60, 3900], "brahma": [30, 75, 4800], "narayana": [35, 95, 5800],
	"pashupata": [40, 120, 6800], "somastra": [6, 18, 850], "shabdavedhi": [10, 24, 1300],
	"nagapasha": [14, 32, 1850], "vasavi": [28, 70, 4400], "vaishnava": [38, 110, 6200], "brahmashira": [45, 135, 7600],
}


static func _gd() -> Node:
	return (Engine.get_main_loop() as SceneTree).root.get_node("GameData")


static func _ps() -> Node:
	return (Engine.get_main_loop() as SceneTree).root.get_node("ProfileStore")


static func profile() -> Dictionary:
	return _ps().profile


# --- Costs and bows -------------------------------------------------------------------------------

static func bow_tapas_multiplier(bow_id: String, astra: String) -> float:
	var b: Dictionary = _gd().bows.get(bow_id, {})
	var list: Array = b.get("discountAstras", [])
	if list.has(astra) and b.has("discountMul"):
		return float(b["discountMul"])
	return 1.0


static func tapas_cost(warrior: String, astra: String, bow: String = "default") -> int:
	var cost: float = float(_gd().astras[astra]["cost"])
	if warrior == "drona":
		cost *= 0.85
	if warrior == "karna" and (astra == "surya" or astra == "bhargava" or astra == "vasavi"):
		cost *= 0.8
	if warrior == "bhagadatta" and (astra == "narayana" or astra == "vaishnava"):
		cost *= 0.67
	if warrior == "ravana" and (astra == "brahma" or astra == "brahmashira"):
		cost *= 0.75
	cost *= bow_tapas_multiplier(bow, astra)
	cost *= Challenges.cost_mul(warrior, astra)
	return int(roundf(cost))


static func bow_unlocked(id: String, battles_won: int, sandbox: bool) -> bool:
	if id == "default" or sandbox:
		return true
	return battles_won >= int(_gd().bows[id]["wins"])


static func unlocked_bows() -> Array:
	var p := profile()
	return _gd().bow_order.filter(func(id: String) -> bool: return bow_unlocked(id, int(p["battlesWon"]), bool(p["sandbox"])))


static func set_bow(id: String) -> bool:
	var p := profile()
	if not _gd().bows.has(id) or not bow_unlocked(id, int(p["battlesWon"]), bool(p["sandbox"])):
		return false
	p["selectedBow"] = id
	return true


# --- Unlock rules ---------------------------------------------------------------------------------

## A rule is {id, name, wins, minutes, xp, kind}.
static func astra_rule(id: String) -> Dictionary:
	var r: Array = ASTRA_RULES[id]
	return {"id": id, "name": _gd().astras[id]["name"], "wins": r[0], "minutes": r[1], "xp": Challenges.unlock_xp(id, int(r[2])), "kind": "astra"}


static func warrior_rule(id: String) -> Dictionary:
	var w: Dictionary = _gd().warriors[id]
	return {"id": id, "name": w["name"], "wins": int(w["wins"]), "minutes": int(w["minutes"]), "xp": int(w["xp"]), "kind": "warrior"}


static func rule_met(rule: Dictionary, wid: String = "") -> bool:
	if int(rule["wins"]) <= 0 and int(rule["minutes"]) <= 0:
		return true
	var p := profile()
	var active: String = wid if wid != "" else p["selectedWarrior"]
	var is_astra: bool = rule["kind"] == "astra"
	var wins: int = int(p["warriorWins"].get(active, 0)) if is_astra else int(p["battlesWon"])
	var secs: float = float(p["warriorPlaytime"].get(active, 0.0)) if is_astra else float(p["totalPlaytimeSeconds"])
	if int(rule["wins"]) > 0 and wins >= int(rule["wins"]):
		return true
	if int(rule["minutes"]) > 0 and secs >= float(rule["minutes"]) * 60.0:
		return true
	return false


static func sealed_hint(rule: Dictionary) -> String:
	var wins := int(rule["wins"])
	var mins := int(rule["minutes"])
	var duels := "1 duel" if wins == 1 else "%d duels" % wins
	if wins > 0 and mins > 0:
		return "Win %s, or endure %d active minutes" % [duels, mins]
	if wins > 0:
		return "Win %s to awaken" % duels
	if mins > 0:
		return "Endure %d active minutes in the field" % mins
	return "Bestowed at the first bow"


## Grants every warrior / astra whose rule is now met. Returns the boons newly granted.
static func apply_milestones() -> Array:
	var gd := _gd()
	var p := profile()
	var boons: Array = []
	for id in gd.warrior_order:
		if not p["unlockedWarriors"].has(id) and rule_met(warrior_rule(id)):
			p["unlockedWarriors"].append(id)
			boons.append({"kind": "warrior", "id": id, "name": gd.warriors[id]["name"]})
	var active: String = p["selectedWarrior"]
	for id in gd.astra_order:
		if not _ps().warrior_astras(active).has(id) and rule_met(astra_rule(id), active):
			_ps().grant_astra(active, id)
			seat_astra(id)
			boons.append({"kind": "astra", "id": id, "name": gd.astras[id]["name"]})
	return boons


static func seat_astra(id: String) -> void:
	var loadout: Array = profile()["equippedLoadout"]
	if id == "basic" or loadout.has(id):
		return
	var slot := loadout.find(null)
	if slot >= 0:
		loadout[slot] = id


## Spends Tapasya on a sealed rule (astra for the active warrior, or a warrior).
static func spend_unlock(rule: Dictionary) -> bool:
	var p := profile()
	if p["sandbox"] or int(rule["xp"]) <= 0 or int(p["tapasyaXP"]) < int(rule["xp"]):
		return false
	if rule["kind"] == "astra":
		if _ps().warrior_astras(p["selectedWarrior"]).has(rule["id"]):
			return false
		_ps().grant_astra(p["selectedWarrior"], rule["id"])
		seat_astra(rule["id"])
	else:
		if p["unlockedWarriors"].has(rule["id"]):
			return false
		p["unlockedWarriors"].append(rule["id"])
	p["tapasyaXP"] = int(p["tapasyaXP"]) - int(rule["xp"])
	return true


static func warrior_unlocked(id: String) -> bool:
	var p := profile()
	return p["sandbox"] or p["unlockedWarriors"].has(id)


static func set_warrior(id: String) -> bool:
	if not warrior_unlocked(id):
		return false
	profile()["selectedWarrior"] = id
	sync_loadout()
	return true


static func astra_available(id: String, wid: String = "") -> bool:
	var p := profile()
	return p["sandbox"] or _ps().warrior_astras(wid if wid != "" else p["selectedWarrior"]).has(id)


## Drops loadout slots the active warrior has not attained.
static func sync_loadout() -> void:
	var loadout: Array = profile()["equippedLoadout"]
	for i in range(loadout.size()):
		if loadout[i] != null and not astra_available(loadout[i]):
			loadout[i] = null


## Every astra blessed upon `wid`, whether or not it sits in the 5-slot quiver.
static func blessed_astras(wid: String = "") -> Array:
	var p := profile()
	if p["sandbox"]:
		return _gd().astra_order.duplicate()
	return _ps().warrior_astras(wid if wid != "" else p["selectedWarrior"]).duplicate()


## Quiver bar: the basic arrow followed by equipped, still-blessed astras.
static func hotbar() -> Array:
	var out: Array = ["basic"]
	for id in profile()["equippedLoadout"]:
		if id != null and astra_available(id):
			out.append(id)
	return out


static func set_loadout_slot(index: int, id: Variant) -> bool:
	var loadout: Array = profile()["equippedLoadout"]
	if index < 0 or index > 4:
		return false
	if id != null and (id == "basic" or not astra_available(id)):
		return false
	if id != null and loadout.has(id):
		var existing := loadout.find(id)
		if existing != index:
			loadout[existing] = null
	loadout[index] = id
	return true


# --- Campaign: ladder, difficulty, once-per-campaign seals -----------------------------------------

static func tune_opponent(foe: Dictionary, difficulty: String) -> Dictionary:
	var d: Dictionary = _gd().difficulties[difficulty]
	return {
		"skill": clampf(float(foe["skill"]) + float(d["skill"]), 0.1, 0.99),
		"tapas": clampf(float(foe["tapas"]) + float(d["tapas"]), 0.0, 100.0),
	}


static func next_ladder_index() -> int:
	return mini(int(profile()["ladderCleared"]), _gd().ladder.size() - 1)


static func campaign_done() -> bool:
	return int(profile()["ladderCleared"]) >= _gd().ladder.size()


static func record_ladder_clear(index: int) -> void:
	var p := profile()
	if not p["sandbox"]:
		p["ladderCleared"] = maxi(int(p["ladderCleared"]), index + 1)


## Starts a fresh campaign run: seals are renewed and progress rewinds to chapter I.
static func reset_campaign() -> void:
	var p := profile()
	p["ladderCleared"] = 0
	p["campaignUsed"] = {}


## The six Supreme Seals: each may be loosed once per campaign.
const SEALS := ["brahma", "narayana", "pashupata", "vasavi", "vaishnava", "brahmashira"]
## Tapasya the Maha-Tapasya shrine asks to re-forge one shattered seal.
const SHRINE_COST := 700


static func player_key(warrior_id: String) -> String:
	return "left:%s" % warrior_id


static func seal_spent(used: Dictionary, warrior_id: String, astra: String) -> bool:
	return used.get(player_key(warrior_id), []).has(astra)


static func seals_preserved(used: Dictionary, warrior_id: String) -> int:
	var n := 0
	for id in SEALS:
		if not seal_spent(used, warrior_id, id):
			n += 1
	return n


## Re-forges the first shattered seal for a price. Returns the astra restored, or "".
static func reforge_seal(warrior_id: String) -> String:
	var p := profile()
	var list: Array = p["campaignUsed"].get(player_key(warrior_id), [])
	if list.is_empty() or int(p["tapasyaXP"]) < SHRINE_COST or campaign_done():
		return ""
	var restored := ""
	for id in SEALS:
		if list.has(id):
			restored = id
			break
	if restored == "":
		return ""
	list.erase(restored)
	p["campaignUsed"][player_key(warrior_id)] = list
	p["tapasyaXP"] = int(p["tapasyaXP"]) - SHRINE_COST
	return restored


static func is_limited(astra: String) -> bool:
	return bool(_gd().astras[astra].get("campaignLimit", false))


static func campaign_key(a: Dictionary) -> String:
	return "%s:%s" % [a["side"], a["warrior"] if a["warrior"] != "none" else a["name"]]


static func is_spent(used: Dictionary, a: Dictionary, astra: String) -> bool:
	return is_limited(astra) and used.get(campaign_key(a), []).has(astra)


static func mark_spent(used: Dictionary, a: Dictionary, astra: String) -> void:
	if not is_limited(astra):
		return
	var key := campaign_key(a)
	var list: Array = used.get(key, [])
	if not list.has(astra):
		list.append(astra)
	used[key] = list


# --- Match records ---------------------------------------------------------------------------------

## Tapasya for a finished duel: time, damage, headshots and clashes, doubled for a win.
static func match_xp(active_seconds: float, dealt: float, heads: int, clashes: int, won: bool, mode: String, difficulty: String) -> float:
	var scale := 1.0 if mode == "duel" else 0.35
	var bonus: float = float(_gd().difficulties[difficulty]["xp"]) if mode == "duel" else 1.0
	return (active_seconds * 2.0 + dealt * 0.35 + heads * 28.0 + clashes * 45.0) * (2.0 if won else 1.0) * scale * bonus


## Books a finished match into the profile and returns {xp, boons}. Sandbox earns nothing.
static func record_match(won: bool, xp: float, clashes: int, seconds: float) -> Dictionary:
	var p := profile()
	if p["sandbox"]:
		return {"xp": 0, "boons": []}
	var active: String = p["selectedWarrior"]
	p["totalMatches"] = int(p["totalMatches"]) + 1
	if won:
		_ps().add_win(active)
	_ps().add_playtime(active, seconds)
	p["tapasyaXP"] = int(p["tapasyaXP"]) + maxi(0, roundi(xp))
	p["astraClashes"] = int(p["astraClashes"]) + maxi(0, clashes)
	return {"xp": maxi(0, roundi(xp)), "boons": apply_milestones()}
