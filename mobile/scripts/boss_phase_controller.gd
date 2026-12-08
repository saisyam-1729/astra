class_name BossPhaseController
extends RefCounted
## Watches the foe's HP and walks it through its chapter's BossPhase list, without living inside
## battle.gd. Transitions are held back while a mantra cut-in or an active interception is under
## way (the safe-transition rule), then taken the moment things calm down.

signal phase_entered(phase: BossPhase)

const INTERCEPT_QUIET := 0.7  # seconds after a perfect block before a phase may begin

var phases: Array = []  # BossPhase, ascending by index in the order they trigger (descending threshold)
var index := -1
var current: BossPhase
var _battle: Battle
var _base_aggression := 0.5
var _base_hotbar: Array = []
var _quiet := 0.0


static func phases_for(chapter_name: String) -> Array:
	match chapter_name:
		"Jayadratha":
			return [BossPhase.make("The Vow", 1.0), BossPhase.make("Cornered", 0.5, 1.3, "", "dusk")]
		"Karna":
			return [BossPhase.make("Radiant Charioteer", 1.0), BossPhase.make("The Wheel of Fate", 0.5, 1.0, "wheel_sink", "wheel_sunk")]
		"Indrajit":
			return [BossPhase.make("Maya", 1.0), BossPhase.make("Nikumbhila Yajna", 0.35, 1.2, "altar", "altar")]
	return []


func setup(battle: Battle, chapter_name: String) -> void:
	_battle = battle
	phases = phases_for(chapter_name)
	index = -1
	current = null
	_base_aggression = float(battle.right["aggression"])
	_base_hotbar = battle.right["hotbar"].duplicate()


## True while it would be rude to change the scene: a cut-in is playing or a block just happened.
func is_busy() -> bool:
	if not _battle.pending_cast.is_empty() or not _battle.choice.is_empty():
		return true
	return _quiet > 0.0


func note_intercept() -> void:
	_quiet = INTERCEPT_QUIET


func update(dt: float) -> void:
	if phases.is_empty() or not _battle.right["alive"]:
		return
	_quiet = maxf(0.0, _quiet - dt)
	var frac := float(_battle.right["hp"]) / float(_battle.right["max_hp"])
	var next := index + 1
	if next >= phases.size():
		return
	var ph: BossPhase = phases[next]
	if frac > ph.hp_threshold or is_busy():
		return
	_enter(next)


func _enter(i: int) -> void:
	index = i
	current = phases[i]
	var foe := _battle.right
	foe["aggression"] = clampf(_base_aggression * current.aggression_multiplier, 0.0, 1.0)
	if not current.enabled_astras.is_empty():
		var hb: Array = []
		for id in current.enabled_astras:
			hb.append(id)
		foe["hotbar"] = hb
	if i > 0:
		_battle.say(current.phase_name.to_upper(), 1.8)
	phase_entered.emit(current)
