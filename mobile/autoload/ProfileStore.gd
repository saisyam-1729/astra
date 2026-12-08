extends Node
## Persistent save at user://astra_profile.json. Mirrors the Profile and Settings shapes in
## src/progression/profile.ts and src/engine/settings.ts, including per-warrior blessings.

const SAVE_PATH := "user://astra_profile.json"
## Warriors replaced when the roster changed (profile.ts RENAMED).
const RENAMED := {"rama": "ravana", "abhimanyu": "bhagadatta", "lakshmana": "kumbhakarna"}

var profile: Dictionary = {}
var settings: Dictionary = {}
## Tests turn this off so they never overwrite a real save.
var save_enabled := true


func _ready() -> void:
	load_save()


static func starter_profile() -> Dictionary:
	return {
		"battlesWon": 0,
		"totalMatches": 0,
		"totalPlaytimeSeconds": 0.0,
		"tapasyaXP": 0,
		"astraClashes": 0,
		"totalHeadshots": 0,
		"totalDamage": 0.0,
		"feats": [],
		"difficulty": "normal",
		"rivalWarrior": "none",
		"tutorialDone": false,
		"ladderCleared": 0,
		"unlockedWarriors": ["arjuna"],
		"warriorAstras": {},
		"warriorWins": {},
		"warriorPlaytime": {},
		"selectedWarrior": "arjuna",
		"selectedBow": "default",
		"equippedLoadout": [null, null, null, null, null],
		"sandbox": false,
		"campaignUsed": {},
		"mastery": {},
		"guruScrolls": [],
		"gauntletBest": 0,
		"kutaStars": {},
		"dharmaRewards": [],
		"trialsDone": [],
	}


static func starter_settings() -> Dictionary:
	return {"muted": false, "volume": 0.8, "reducedMotion": false, "focus": "gentle", "autoAnswer": true, "skipMantras": false}


func load_save() -> void:
	profile = starter_profile()
	settings = starter_settings()
	if not FileAccess.file_exists(SAVE_PATH):
		return
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(SAVE_PATH))
	if typeof(parsed) != TYPE_DICTIONARY:
		return
	var d: Dictionary = parsed
	var p: Variant = d.get("profile")
	if typeof(p) == TYPE_DICTIONARY:
		for key in profile.keys():
			if p.has(key):
				profile[key] = p[key]
	var s: Variant = d.get("settings")
	if typeof(s) == TYPE_DICTIONARY:
		for key in settings.keys():
			if s.has(key):
				settings[key] = s[key]
	_migrate()


func save() -> void:
	if not save_enabled:
		return
	var f := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if f == null:
		push_error("ProfileStore: cannot write %s" % SAVE_PATH)
		return
	f.store_string(JSON.stringify({"profile": profile, "settings": settings}))


func _migrate() -> void:
	var unlocked: Array = []
	for id in profile["unlockedWarriors"]:
		var m: String = RENAMED.get(id, id)
		if not unlocked.has(m):
			unlocked.append(m)
	profile["unlockedWarriors"] = unlocked
	profile["selectedWarrior"] = RENAMED.get(profile["selectedWarrior"], profile["selectedWarrior"])
	profile["rivalWarrior"] = RENAMED.get(profile["rivalWarrior"], profile["rivalWarrior"])


## Astras attained by one warrior. An astra blessed on Arjuna is not Karna's until Karna attains it.
func warrior_astras(warrior_id: String) -> Array:
	var all: Dictionary = profile["warriorAstras"]
	return all.get(warrior_id, ["basic"])


func grant_astra(warrior_id: String, astra_id: String) -> void:
	var all: Dictionary = profile["warriorAstras"]
	var list: Array = all.get(warrior_id, ["basic"])
	if not list.has(astra_id):
		list.append(astra_id)
	all[warrior_id] = list


func add_win(warrior_id: String) -> void:
	var wins: Dictionary = profile["warriorWins"]
	wins[warrior_id] = int(wins.get(warrior_id, 0)) + 1
	profile["battlesWon"] = int(profile["battlesWon"]) + 1


func add_playtime(warrior_id: String, seconds: float) -> void:
	var t: Dictionary = profile["warriorPlaytime"]
	t[warrior_id] = float(t.get(warrior_id, 0.0)) + seconds
	profile["totalPlaytimeSeconds"] = float(profile["totalPlaytimeSeconds"]) + seconds
