extends Node
## Loads res://data/astra_data.json (exported by tools/export_godot_data.mjs) into typed dictionaries.
## Never edit the JSON by hand: change the TypeScript source and re-export.

const DATA_PATH := "res://data/astra_data.json"

var constants: Dictionary = {}
var astras: Dictionary = {}
var astra_order: Array = []
var supreme_astras: Array = []
var hard_counters: Dictionary = {}
var mantras: Dictionary = {}
var warriors: Dictionary = {}
var warrior_order: Array = []
var bows: Dictionary = {}
var bow_order: Array = []
var ladder: Array = []
var difficulties: Dictionary = {}
var difficulty_order: Array = []
var body_scale: Dictionary = {}
var rig_parts: Dictionary = {}
var bow_geometry: Array = []
var loaded := false


func _ready() -> void:
	load_data()


func load_data() -> bool:
	if not FileAccess.file_exists(DATA_PATH):
		push_error("GameData: %s is missing. Run `node tools/export_godot_data.mjs`." % DATA_PATH)
		return false
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA_PATH))
	if typeof(parsed) != TYPE_DICTIONARY:
		push_error("GameData: could not parse %s" % DATA_PATH)
		return false
	var d: Dictionary = parsed
	constants = d.get("constants", {})
	astras = d.get("astras", {})
	astra_order = d.get("astraOrder", [])
	supreme_astras = d.get("supremeAstras", [])
	hard_counters = d.get("hardCounters", {})
	mantras = d.get("mantras", {})
	warriors = d.get("warriors", {})
	warrior_order = d.get("warriorOrder", [])
	bows = d.get("bows", {})
	bow_order = d.get("bowOrder", [])
	ladder = d.get("ladder", [])
	difficulties = d.get("difficulties", {})
	difficulty_order = d.get("difficultyOrder", [])
	body_scale = d.get("bodyScale", {})
	rig_parts = d.get("rigParts", {})
	bow_geometry = d.get("bowGeometry", [])
	loaded = true
	return true


func const_f(name: String) -> float:
	return float(constants.get(name, 0.0))


func is_supreme(astra_id: String) -> bool:
	return supreme_astras.has(astra_id)


## True when `response` is a hard counter of `incoming` (clash.ts: isHardCounter).
func is_hard_counter(incoming: String, response: String) -> bool:
	var list: Array = hard_counters.get(incoming, [])
	return list.has(response)
