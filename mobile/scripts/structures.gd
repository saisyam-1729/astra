class_name Structures
extends RefCounted
## Horse team and chariot hit shapes and archer body circles, ported from src/engine/structures.ts
## and src/entities/pose.ts. An "archer" here is a Dictionary with x, y, facing, horses_down, wrecked.

const HORSE_HP := 70.0
const CHARIOT_HP := 90.0


## Ellipse ahead of the chariot: {x, y, rx, ry}.
static func horse_shape(a: Dictionary) -> Dictionary:
	return {"x": a["x"] + a["facing"] * 190.0, "y": a["y"] + 24.0, "rx": 104.0, "ry": 58.0}


## Box under the archer: {x0, x1, y0, y1}.
static func chariot_box(a: Dictionary) -> Dictionary:
	return {"x0": a["x"] - 150.0, "x1": a["x"] + 150.0, "y0": a["y"] + 22.0, "y1": a["y"] + 96.0}


static func chariot_centre(a: Dictionary) -> Vector2:
	var b := chariot_box(a)
	return Vector2((b["x0"] + b["x1"]) / 2.0, (b["y0"] + b["y1"]) / 2.0)


## "horse", "chariot" or "" for what a shaft of radius r at (x, y) touches.
static func structure_at(foe: Dictionary, x: float, y: float, r: float) -> String:
	if not foe.get("horses_down", false):
		var h := horse_shape(foe)
		var dx: float = (x - h["x"]) / (h["rx"] + r)
		var dy: float = (y - h["y"]) / (h["ry"] + r)
		if dx * dx + dy * dy <= 1.0:
			return "horse"
	if not foe.get("wrecked", false):
		var b := chariot_box(foe)
		if x >= b["x0"] - r and x <= b["x1"] + r and y >= b["y0"] - r and y <= b["y1"] + r:
			return "chariot"
	return ""


## Body circles [{x, y, r, kind}] with kind head | torso | limb; `scale` is BODY_SCALE for big warriors.
static func body_hits(a: Dictionary, scale := 1.0) -> Array:
	var f: float = a["facing"]
	var hip := Vector2(a["x"] + a.get("recoil", 0.0) * 0.3, a["y"] - 30.0)
	var chest := Vector2(hip.x + f + a.get("recoil", 0.0) * 0.5, hip.y - 34.0)
	var head := Vector2(chest.x + f, chest.y - 24.0)
	var foot_l := Vector2(a["x"] - 16.0, a["y"])
	var foot_r := Vector2(a["x"] + 18.0, a["y"])
	var knee_l := Vector2(a["x"] - 12.0, a["y"] - 16.0)
	var knee_r := Vector2(a["x"] + 14.0, a["y"] - 16.0)
	return [
		{"x": head.x, "y": head.y - (scale - 1.0) * 46.0, "r": 13.0 * scale, "kind": "head"},
		{"x": chest.x, "y": chest.y + 2.0 - (scale - 1.0) * 22.0, "r": 14.0 * scale, "kind": "torso"},
		{"x": hip.x, "y": hip.y, "r": 12.0 * scale, "kind": "torso"},
		{"x": knee_l.x, "y": knee_l.y, "r": 7.0, "kind": "limb"},
		{"x": knee_r.x, "y": knee_r.y, "r": 7.0, "kind": "limb"},
		{"x": (knee_l.x + foot_l.x) / 2.0, "y": (knee_l.y + foot_l.y) / 2.0, "r": 6.0, "kind": "limb"},
		{"x": (knee_r.x + foot_r.x) / 2.0, "y": (knee_r.y + foot_r.y) / 2.0, "r": 6.0, "kind": "limb"},
	]


## Shoulder and bow positions for an aim angle (pose.ts: reach 36).
static func shoulder(a: Dictionary) -> Vector2:
	var f: float = a["facing"]
	var chest_x: float = a["x"] + a.get("recoil", 0.0) * 0.3 + f + a.get("recoil", 0.0) * 0.5
	return Vector2(chest_x + f * 2.0, a["y"] - 30.0 - 34.0 - 2.0)


static func bow_pos(a: Dictionary, angle: float) -> Vector2:
	return shoulder(a) + Vector2(cos(angle), sin(angle)) * 36.0
