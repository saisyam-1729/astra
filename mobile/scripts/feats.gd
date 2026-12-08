class_name Feats
extends RefCounted
## Port of src/progression/feats.ts. Feats are judged against the profile and the stats of the match
## that just ended; each maps to a Google Play Games achievement (ids live in data/play_games.json).

const FEATS := [
	{"id": "first-blood", "name": "First Blood", "hint": "Win your first duel.", "xp": 100},
	{"id": "veteran", "name": "Veteran of the Field", "hint": "Win 10 duels.", "xp": 250},
	{"id": "kurukshetra", "name": "Kurukshetra", "hint": "Defeat every warrior in the campaign.", "xp": 600},
	{"id": "unbroken", "name": "Unbroken", "hint": "Win a duel without taking a single hit.", "xp": 300},
	{"id": "plain-bow", "name": "Sadharan", "hint": "Beat the third duel or later using only plain arrows.", "xp": 400},
	{"id": "swift", "name": "Swift Shaft", "hint": "Win a duel in 40 seconds of active play or less.", "xp": 250},
	{"id": "headhunter", "name": "Headhunter", "hint": "Land 25 headshots in total.", "xp": 300},
	{"id": "clasher", "name": "Meeting in the Air", "hint": "Collide shafts in mid-air 10 times.", "xp": 300},
	{"id": "hard-win", "name": "Tested by Fire", "hint": "Win a duel on Hard.", "xp": 350},
	{"id": "hard-campaign", "name": "Dharma Yoddha", "hint": "Defeat the final warrior on Hard.", "xp": 1000},
	{"id": "all-warriors", "name": "The Gathered Host", "hint": "Awaken every warrior.", "xp": 500},
	{"id": "all-astras", "name": "Master of Astras", "hint": "Receive every astra.", "xp": 500},
	{"id": "learner", "name": "Student of the Bow", "hint": "Complete the tutorial.", "xp": 50},
]


static func _gd() -> Node:
	return (Engine.get_main_loop() as SceneTree).root.get_node("GameData")


static func _duel_win(m: Dictionary) -> bool:
	return not m.is_empty() and m["mode"] == "duel" and bool(m["won"])


static func _owned_astras(p: Dictionary) -> Array:
	var all := {}
	for list in p["warriorAstras"].values():
		for a in list:
			all[a] = true
	return all.keys()


## `m` is {} outside a match, else {mode, won, ladder, difficulty, damageTaken, astraShots, seconds}.
static func earned(id: String, p: Dictionary, m: Dictionary = {}) -> bool:
	match id:
		"first-blood":
			return int(p["battlesWon"]) >= 1
		"veteran":
			return int(p["battlesWon"]) >= 10
		"kurukshetra":
			return int(p["ladderCleared"]) >= _gd().ladder.size()
		"unbroken":
			return _duel_win(m) and float(m["damageTaken"]) <= 0.0
		"plain-bow":
			return _duel_win(m) and int(m["ladder"]) >= 2 and int(m["astraShots"]) == 0
		"swift":
			return _duel_win(m) and float(m["seconds"]) <= 40.0
		"headhunter":
			return int(p["totalHeadshots"]) >= 25
		"clasher":
			return int(p["astraClashes"]) >= 10
		"hard-win":
			return _duel_win(m) and m["difficulty"] == "hard"
		"hard-campaign":
			return _duel_win(m) and m["difficulty"] == "hard" and int(m["ladder"]) >= _gd().ladder.size() - 1
		"all-warriors":
			return _gd().warrior_order.all(func(w: String) -> bool: return p["unlockedWarriors"].has(w))
		"all-astras":
			var owned := _owned_astras(p)
			return _gd().astra_order.all(func(a: String) -> bool: return owned.has(a))
		"learner":
			return bool(p["tutorialDone"])
	return false


static func newly_earned(p: Dictionary, m: Dictionary = {}) -> Array:
	return FEATS.filter(func(f: Dictionary) -> bool: return not p["feats"].has(f["id"]) and earned(f["id"], p, m))


## Records every newly earned feat, pays its Tapasya, and reports it to Play Games. Returns the feats.
static func award(p: Dictionary, m: Dictionary = {}) -> Array:
	var got := newly_earned(p, m)
	for f in got:
		p["feats"].append(f["id"])
		p["tapasyaXP"] = int(p["tapasyaXP"]) + int(f["xp"])
		PlayGames.unlock(str(f["id"]))
	return got
