class_name RaidGuide
extends RefCounted
## ASTRA — Vyuha War: the first-raid guide. Port of src/raid/guide.ts.
##
## A short walk through the first durg: what to destroy, how to land troops, archers, astras, the
## commander and the stars. Each step moves on by itself once the player has done what it asks
## (read straight off the battle), so it never blocks play; it can be skipped at any time.

const ORDER: Array[String] = ["palace", "land", "archers", "land_archers", "astra", "commander", "stars", "results"]
## Footmen to land before the guide moves on to archers, and archers before astras.
const GUIDE_LAND := 4
## Seconds a timed step waits before moving on by itself.
const ASTRA_WAIT := 20.0
const COMMANDER_WAIT := 7.0
const STARS_WAIT := 8.0

var step := "done"
## Seconds spent on the current step.
var t := 0.0
## The guide was shown on this raid (so finishing it is worth saving).
var started := false


func _init(active: bool = false) -> void:
	step = "palace" if active else "done"
	started = active


func is_active() -> bool:
	return step != "done"


## The walk is over (finished, skipped, or the raid has ended): time to remember it.
func is_finished() -> bool:
	return step == "done" or step == "results"


func skip() -> void:
	step = "done"


## The "Got it" button.
func next() -> void:
	match step:
		"palace":
			_go("land")
		"commander":
			_go("stars")
		"stars":
			_go("results")
		"results":
			_go("done")


func _go(s: String) -> void:
	step = s
	t = 0.0


static func _landed(b: RaidBattle, id: String) -> int:
	return int(b.plan["army"][id]) - int(b.army[id])


## Moves on whenever the battle shows the current step is done.
func update(b: RaidBattle, dt: float) -> void:
	if not is_active():
		return
	t += dt
	if b.stage == "over":
		if step != "results":
			_go("results")
		return
	match step:
		"palace":
			if b.troops.size() > 0 or b.stage == "battle":
				_go("land")
		"land":
			if _landed(b, "padati") >= GUIDE_LAND or int(b.army["padati"]) == 0:
				_go("archers")
		"archers":
			if (b.selected["kind"] == "troop" and b.selected["id"] == "dhanurdhara") or _landed(b, "dhanurdhara") > 0:
				_go("land_archers")
		"land_archers":
			if _landed(b, "dhanurdhara") >= GUIDE_LAND or int(b.army["dhanurdhara"]) == 0:
				_go("astra")
		"astra":
			var cast := false
			for k in b.plan["spells"]:
				if int(b.spells[k]) < int(b.plan["spells"][k]):
					cast = true
			if cast or t > ASTRA_WAIT:
				_go("commander")
		"commander":
			if b.commander["dead"] or t > COMMANDER_WAIT:
				_go("stars")
		"stars":
			if t > STARS_WAIT:
				_go("results")


## What to show now, or {} when the guide is quiet (done, or waiting for the results screen).
## Anchor: {"kind": "tile", "x", "y"} | {"kind": "tray", "id"} | {"kind": "none"}.
func view(b: RaidBattle) -> Dictionary:
	if not is_active():
		return {}
	if step == "results" and b.stage != "over":
		return {}
	var core: Dictionary = {}
	for bd in b.buildings:
		if bd["def"]["role"] == "core":
			core = bd
	var cmd: Dictionary = b.commander
	var v := {"step": step, "index": ORDER.find(step), "count": ORDER.size(), "button": "", "anchor": {"kind": "none"}}
	match step:
		"palace":
			v["title"] = "Raid %s" % b.plan["name"]
			v["text"] = "Bring down the Rajmahal, the palace at the heart of the fort, and wreck as much of the rest as you can."
			if not core.is_empty():
				var half := float(core["size"]) * 0.5
				v["anchor"] = {"kind": "tile", "x": float(core["x"]) + half, "y": float(core["y"]) + half}
			v["button"] = "Got it"
		"land":
			v["title"] = "Land your Padati"
			v["text"] = "Tap the grass outside the dashed line to land footmen. Hold to land many. Land %d." % GUIDE_LAND
			var spot := landing_spot(b)
			v["anchor"] = {"kind": "tile", "x": spot.x, "y": spot.y} if spot.x >= 0.0 else {"kind": "tray", "id": "raid-troop-padati"}
		"archers":
			v["title"] = "Bring archers"
			v["text"] = "Dhanurdhara shoot over walls from range. Pick them in the tray."
			v["anchor"] = {"kind": "tray", "id": "raid-troop-dhanurdhara"}
		"land_archers":
			v["title"] = "Land the archers"
			v["text"] = "Land them behind the footmen, who take the arrows while the archers shoot."
			var spot2 := landing_spot(b)
			if spot2.x >= 0.0:
				v["anchor"] = {"kind": "tile", "x": spot2.x, "y": spot2.y}
		"astra":
			v["title"] = "Loose an astra"
			v["text"] = "Pick Agneyastra and tap a cluster of buildings to rain fire on them."
			for s in ["agneya", "indra", "vayavya", "varuna"]:
				if int(b.spells.get(s, 0)) > 0:
					v["anchor"] = {"kind": "tray", "id": "raid-spell-%s" % s}
					break
		"commander":
			v["title"] = "%s guards the palace" % cmd["def"]["name"]
			v["text"] = "The durg's commander fights anyone who comes near. Bring him down for a bounty of gold and grain."
			if not cmd["dead"]:
				v["anchor"] = {"kind": "tile", "x": float(cmd["x"]), "y": float(cmd["y"])}
			v["button"] = "Got it"
		"stars":
			v["title"] = "Three stars"
			v["text"] = "One star for half the fort, one for the Rajmahal and one for every last building. Land the rest of your army!"
			v["button"] = "Got it"
		"results":
			v["title"] = "Loot is banked"
			v["text"] = "Gold and grain from every raid are kept. Spend them in the Armoury to raise your troops' levels."
			v["button"] = "Done"
		_:
			return {}
	return v


## A good open tile to land troops: the one nearest the palace on the side facing the camera, but
## outside the commander's guard ring. Returns (-1, -1) if there is none.
static func landing_spot(b: RaidBattle) -> Vector2:
	var g := RaidModel.GRID
	var cx := float(g) * 0.5
	var cy := float(g) * 0.5
	for bd in b.buildings:
		if bd["def"]["role"] == "core":
			cx = float(bd["x"]) + float(bd["size"]) * 0.5
			cy = float(bd["y"]) + float(bd["size"]) * 0.5
	var hx := float(b.commander["homeX"])
	var hy := float(b.commander["homeY"])
	var best := Vector2(-1.0, -1.0)
	var best_d := INF
	for j in range(g):
		for i in range(g):
			var x := float(i) + 0.5
			var y := float(j) + 0.5
			if x + y < float(g + 4) or i < 1 or j < 1 or i > g - 2 or j > g - 2:
				continue
			if not b.can_deploy(x, y):
				continue
			if Vector2(x - hx, y - hy).length() < RaidModel.COMMANDER_GUARD + 1.5:
				continue
			var d := Vector2(x - cx, y - cy).length() + absf(x - y) * 0.35
			if d < best_d:
				best_d = d
				best = Vector2(x, y)
	return best
