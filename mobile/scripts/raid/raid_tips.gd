class_name RaidTips
extends RefCounted
## First-meeting tips: the first time a player scouts a durg with ground they have not met before
## (banked slopes, a spiked Kantaka gate, a moat), a one-off panel explains it and points at it.
## Features are read from the fortress itself, not from durg numbers. Mirrors src/raid/tips.ts.

## The order tips come in when one durg brings several at once.
const ORDER := ["slope", "kantaka", "moat", "garuda", "mantrika", "kavacha", "trigger_peetha", "duel_offer"]

const TIPS := {
	"slope": {
		"title": "Banked earth",
		"text": "The walls stand on earthen banks. Troops climb them at half speed, so they stay longer under the archers. Vanara scramble up at full speed.",
	},
	"kantaka": {
		"title": "Kantaka Dwar",
		"text": "An iron-spiked gate. War elephants that ram it are wounded by its spikes. Let Vanara or Mahagaja break it, or send Gaja another way.",
	},
	"moat": {
		"title": "The moat",
		"text": "No troop can land in the water, and wading is slow. Gaja and Mahagaja wade at full pace, riders are slowest. Setu-Vanara lay timber bridges across, but fire burns them.",
	},
	"garuda": {
		"title": "Garudas (Air Unit)",
		"text": "Garudas glide over walls, moats and ground cannons to hunt archer towers and Astra Turrets. Only arrow towers, Vayu-Stambha and Astra Turrets can hit them.",
	},
	"mantrika": {
		"title": "Mantrikas",
		"text": "Battle mystics fire hex bolts from range that strip Tapa-Stambha wards, silence healing Mandirs, and slow defending towers.",
	},
	"kavacha": {
		"title": "Kavacha Dome",
		"text": "Cast Kavacha Dome over your front line during heavy fire rain or turret strikes: it cuts incoming damage by 65% and cleanses stuns and binds.",
	},
	"trigger_peetha": {
		"title": "Sankalpa Peetha",
		"text": "This glowing courtyard shrine powers the fortress's map-wide Divya-Astra Turret. Stand troops inside its ring for 3 seconds (or destroy it) to silence the turret!",
	},
	"duel_offer": {
		"title": "Confront the Commander",
		"text": "Breaching a durg with at least 1 star unlocks a direct 1v1 archery duel against its commander, carrying Siege Momentum into the fight.",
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
	var mid := float(RaidModel.GRID) * 0.5
	for bd in b.buildings:
		if bd["kind"] == "kantaka":
			_consider(out, best, "kantaka", float(bd["x"]) + 0.5, float(bd["y"]) + 0.5)
		elif bd["kind"] == "trigger_peetha":
			_consider(out, best, "trigger_peetha", float(bd["x"]) + float(bd["size"]) * 0.5, float(bd["y"]) + float(bd["size"]) * 0.5)
		elif bd["kind"] == "tapa_stambha" and int(b.army.get("mantrika", 0)) > 0:
			_consider(out, best, "mantrika", float(bd["x"]) + float(bd["size"]) * 0.5, float(bd["y"]) + float(bd["size"]) * 0.5)
	if int(b.army.get("garuda", 0)) > 0:
		out["garuda"] = Vector2(mid, mid)
	if int(b.spells.get("kavacha", 0)) > 0:
		out["kavacha"] = Vector2(mid, mid)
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
