class_name RaidMap
extends RefCounted
## The Durg map: the ten fortresses of the campaign laid along a winding road across a parchment map.
## Layout and per-durg facts live here (pure, testable); RaidScene draws them. Mirrors src/raid/map.ts.

## Node positions on the map, as fractions of the map area, in campaign order (a road snaking east).
const NODES := [
	Vector2(0.07, 0.8),
	Vector2(0.2, 0.56),
	Vector2(0.13, 0.24),
	Vector2(0.31, 0.16),
	Vector2(0.4, 0.46),
	Vector2(0.52, 0.78),
	Vector2(0.64, 0.5),
	Vector2(0.63, 0.17),
	Vector2(0.8, 0.28),
	Vector2(0.93, 0.62),
]

## The six kinds of fort (durg) in the old texts on statecraft, as the map card names them.
const FORT_TYPES := {
	"mahi": {"name": "Mahi durg", "gloss": "earth fort", "color": "#9a6a3c"},
	"dhanva": {"name": "Dhanva durg", "gloss": "desert fort", "color": "#c9962e"},
	"giri": {"name": "Giri durg", "gloss": "hill fort", "color": "#6f7f8c"},
	"vana": {"name": "Vana durg", "gloss": "forest fort", "color": "#4f8a3e"},
	"nara": {"name": "Nara durg", "gloss": "fort held by men", "color": "#b0452e"},
	"jala": {"name": "Jala durg", "gloss": "water fort", "color": "#3a7fb0"},
}

## Each durg's kind of fort and a few words on what makes it its own, in campaign order.
const DURG_KINDS := [
	["mahi", "Camp of the oath-sworn"],
	["dhanva", "Walls in the Sindhu sands"],
	["giri", "Heights of Pragjyotisha"],
	["vana", "The night camp"],
	["nara", "The Chakravyuha"],
	["jala", "Island in the Ganga"],
	["nara", "Sun fort of Anga"],
	["mahi", "The giant's walls"],
	["vana", "Fort of illusions"],
	["jala", "Lanka across the sea"],
]

static var _info_cache: Dictionary = {}


## {short, area: Rect2, nodes: Array[Vector2], r, card: Rect2}
static func layout(w: float, h: float) -> Dictionary:
	var short := h < 640.0
	var head := 46.0 if short else 78.0
	var card_h := 74.0 if short else 118.0
	var cw := minf(640.0 if short else 600.0, w - 24.0)
	var card := Rect2((w - cw) * 0.5, h - card_h - (6.0 if short else 14.0), cw, card_h)
	var r := maxf(15.0, minf(30.0, minf(w, h) * 0.05))
	# Leave room for the name and stars under each durg, and the icon above its centre.
	var area := Rect2(20.0 + r, head + r * 1.2, w - 40.0 - 2.0 * r, card.position.y - head - r * 1.2 - r * 1.6 - 18.0)
	var nodes: Array = []
	for f in NODES:
		var fv: Vector2 = f
		nodes.append(Vector2(area.position.x + fv.x * area.size.x, area.position.y + fv.y * area.size.y))
	return {"short": short, "area": area, "nodes": nodes, "r": r, "card": card}


## The durg under a tap, or -1.
static func node_at(lay: Dictionary, x: float, y: float) -> int:
	var r := float(lay["r"])
	var best := -1
	var best_d := (r * 1.5) * (r * 1.5)
	var nodes: Array = lay["nodes"]
	for i in range(nodes.size()):
		var n: Vector2 = nodes[i]
		var d := (n.x - x) * (n.x - x) + (n.y - y + r * 0.3) * (n.y - y + r * 0.3)
		if d < best_d:
			best_d = d
			best = i
	return best


## {name, foe, ability, color, trim, gold, grain, defenses, fort_type, epithet}: loot is all a full raid can carry off, bounty included.
static func durg_info(chapter: int) -> Dictionary:
	var c := clampi(chapter, 0, RaidModel.FORTRESS_COUNT - 1)
	if _info_cache.has(c):
		return _info_cache[c]
	var battle := RaidBattle.new(c)
	var plan: Dictionary = battle.plan
	var cmd := RaidModel.commander_for(c)
	var loot := battle.loot_total()
	var gold := int(loot["gold"]) + RaidModel.commander_bounty(c)
	var grain := int(loot["grain"]) + RaidModel.commander_bounty(c)
	var defenses := 0
	for b in plan["buildings"]:
		if str(RaidModel.BUILDINGS[b["kind"]]["role"]) == "defense":
			defenses += 1
	var info := {
		"name": str(plan["name"]), "foe": str(plan["foe"]), "ability": str(cmd["abilityName"]),
		"color": Color(str(cmd["color"])), "trim": Color(str(cmd["trim"])),
		"gold": gold, "grain": grain, "defenses": defenses,
		"fort_type": str(DURG_KINDS[c][0]), "epithet": str(DURG_KINDS[c][1]),
	}
	_info_cache[c] = info
	return info
