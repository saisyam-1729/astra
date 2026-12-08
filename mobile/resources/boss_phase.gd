class_name BossPhase
extends Resource
## One data-driven stage of a boss duel. The BossPhaseController switches to a phase when the
## foe's HP fraction first falls to `hp_threshold`; phases are plain Resources so they can also be
## authored as .tres files under res://resources/phases/.

@export var phase_name := ""
## Enter when foe HP / max HP <= this (1.0 = from the start of the duel).
@export_range(0.0, 1.0) var hp_threshold := 1.0
## Seconds between the foe's decisions (the AI think timer); 0 keeps the chapter's own pace.
@export var attack_interval := 0.0
## Multiplies the foe's aggression while this phase lasts.
@export var aggression_multiplier := 1.0
## Astras the foe may use in this phase (empty = leave its quiver alone).
@export var enabled_astras: PackedStringArray = PackedStringArray()
## Free-form scene tag (e.g. "wheel_sunk"); the chapter mechanics read it.
@export var environment_id := ""
## Which signature ability starts: "sunset_eclipse", "wheel_sink", "altar" ...
@export var special_ability_id := ""


static func make(name: String, threshold: float, aggression := 1.0, ability := "", env := "", astras := PackedStringArray(), interval := 0.0) -> BossPhase:
	var p := BossPhase.new()
	p.phase_name = name
	p.hp_threshold = threshold
	p.aggression_multiplier = aggression
	p.special_ability_id = ability
	p.environment_id = env
	p.enabled_astras = astras
	p.attack_interval = interval
	return p
