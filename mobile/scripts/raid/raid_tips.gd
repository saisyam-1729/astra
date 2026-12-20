class_name RaidTips
extends RefCounted
## First-meeting tips: the first time a player scouts a durg with ground they have not met before
## (banked slopes, a spiked Kantaka gate, a moat), a one-off panel explains it and points at it.
## Features are read from the fortress itself, not from durg numbers. Mirrors src/raid/tips.ts.

## The order tips come in when one durg brings several at once.
const ORDER := ["slope", "kantaka", "moat"]

const TIPS := {
	"slope": {
		"title": "Banked earth",
		"text": "The walls stand on earthen banks. Troops climb them at half speed, so they stay longer under the archers. Vanara scramble up at full speed.",
	},
	"kantaka": {
		"title": "Kantaka Dwar",
		"text": "An iron-spiked gate. War elephants that ram it are wounded by its spikes. Let Vanara or Padati break it, or send the Gaja another way.",
	},
	"moat": {
		"title": "The moat",
		"text": "No troop can land in the water, and wading is slow. Gaja wade at full pace, riders are slowest. The causeway to the gate stays dry.",
	},
}


static func _score(x: float, y: float) -> float:
	return x - y - absf(x + y - float(RaidModel.GRID)) * 0.3


## Tile to point at for each feature the durg has, toward the right corner of the view (clear of HUD and tray).
static func anchors(b: RaidBattle) -> Dictionary:
	var out := {}
	var best := {}
	for y in range(RaidModel.GRID):
		for x in range(RaidModel.GRID):
			var t := b.terrain_at(float(x) + 0.5, float(y) + 0.5)
			var id := ""
			if t == RaidModel.TERRAIN_SLOPE:
				id = "slope"
			elif t == RaidModel.TERRAIN_MOAT:
				id = "moat"
			if id != "":
				_consider(out, best, id, float(x) + 0.5, float(y) + 0.5)
	for bd in b.buildings:
		if bd["kind"] == "kantaka":
			_consider(out, best, "kantaka", float(bd["x"]) + 0.5, float(bd["y"]) + 0.5)
	return out


static func _consider(out: Dictionary, best: Dictionary, id: String, x: float, y: float) -> void:
	var s := _score(x, y)
	if not best.has(id) or s > float(best[id]):
		best[id] = s
		out[id] = Vector2(x, y)


## The first tip this durg has that the player has not seen yet, or "".
static func pending(b: RaidBattle, seen: Array) -> String:
	var here := anchors(b)
	for id in ORDER:
		if here.has(id) and not seen.has(id):
			return id
	return ""
