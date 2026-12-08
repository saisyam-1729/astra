class_name TapasyaTrial
extends Resource
## A skill trial that earns an iconic astra instead of plain win grinding. One configurable
## data class; TrialController runs the rules for each `kind`.

@export var trial_id := ""
@export var title := ""
@export var story := ""
## "kirata" (survive the negating hunter), "matsya" (aim by reflection and sound) or
## "khandava" (intercept Indra's falling bolts).
@export var kind := ""
@export var reward_astras: PackedStringArray = PackedStringArray()
@export var target_hits := 0
@export var max_misses := 0
@export var required_counters := 0
@export var max_duration := 90.0
@export var minimum_tapas := 0
## Chapters of the campaign that must be cleared first.
@export var requires_chapters := 0
@export var turns := 0


static func make(id: String, name: String, tale: String, k: String, rewards: PackedStringArray, hits: int, misses: int, counters: int, duration: float, min_tapas: int, needs: int, turn_count := 0) -> TapasyaTrial:
	var t := TapasyaTrial.new()
	t.trial_id = id
	t.title = name
	t.story = tale
	t.kind = k
	t.reward_astras = rewards
	t.target_hits = hits
	t.max_misses = misses
	t.required_counters = counters
	t.max_duration = duration
	t.minimum_tapas = min_tapas
	t.requires_chapters = needs
	t.turns = turn_count
	return t


static func all() -> Array:
	return [
		make("kirata", "Indrakila  ·  Kirata's Test", "Shiva, disguised as a Kirata hunter, turns aside every astra you loose. Survive six volleys with plain arrows and wound him twice.", "kirata", PackedStringArray(["pashupata"]), 2, 0, 0, 120.0, 40, 3, 6),
		make("matsya", "The Blindfolded Sabha  ·  Matsya-Yantra", "The hall is dark. Only the pool shows the fish turning overhead, and a chime swells as your aim draws true. Pierce it three times.", "matsya", PackedStringArray(["shabdavedhi"]), 3, 8, 0, 100.0, 0, 1),
		make("khandava", "Khandava  ·  Agni's Canopy", "Indra hurls lightning to save the forest. Block five bolts mid-air before they strike.", "khandava", PackedStringArray(["varuna", "parjanya"]), 0, 0, 5, 90.0, 20, 1),
	]


static func by_id(id: String) -> TapasyaTrial:
	for t in all():
		if t.trial_id == id:
			return t
	return null
