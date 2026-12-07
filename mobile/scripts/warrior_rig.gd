class_name WarriorRig
extends Node2D
## Painted-part warrior (port of src/render/partsrig.ts). Parts are Sprite2D regions of one atlas
## placed from the exported joint offsets. Each arm is a two-bone chain solved analytically from
## the shoulder to the bow grip (front) or the string hand (back), so arms follow aim and draw.
## Body states (idle, draw, recoil, hit_flinch, stun, pranam_bow) are blended weights that ease
## toward their targets, which gives the same smooth transitions an AnimationTree would, but is
## fully deterministic and testable without a scene tree.

const BASE_S := 0.21
const FEET_DY := 4.0
const STATES := ["idle", "draw", "recoil", "hit_flinch", "stun", "pranam_bow"]
## Warrior ids that differ from their rig / atlas name.
const RIG_ALIAS := {"bhishma": "bheeshma", "ashwatthama": "ashwathama"}

var warrior_id := ""
var rig_key := ""
var body_scale := 1.0
var blend := {"idle": 1.0, "draw": 0.0, "recoil": 0.0, "hit_flinch": 0.0, "stun": 0.0, "pranam_bow": 0.0}
var flash := 0.0
var lean := 0.0
var elbow_front := Vector2.ZERO
var elbow_back := Vector2.ZERO
var hand_front := Vector2.ZERO
var hand_back := Vector2.ZERO
var grip_target := Vector2.ZERO
var string_target := Vector2.ZERO
var ready_ok := false

var _parts: Dictionary = {}
var _s := BASE_S
var _spr: Dictionary = {}
var _upper: Node2D
var _last_hp := -1.0
var _t := 0.0
var _flinch := 0.0
var _mat: ShaderMaterial


static func rig_key_of(id: String) -> String:
	return RIG_ALIAS.get(id, id)


static func has_rig(id: String) -> bool:
	var gd := _game_data()
	return gd != null and gd.rig_parts.has(rig_key_of(id))


static func _game_data() -> Node:
	return (Engine.get_main_loop() as SceneTree).root.get_node_or_null("GameData")


## Builds the sprites for a warrior. Returns false if the warrior has no rig or the atlas is missing.
func setup(id: String) -> bool:
	warrior_id = id
	rig_key = rig_key_of(id)
	var gd := _game_data()
	if gd == null or not gd.rig_parts.has(rig_key):
		return false
	_parts = gd.rig_parts[rig_key]
	body_scale = float(gd.body_scale.get(id, 1.0))
	_s = BASE_S * body_scale
	var path := "res://assets/sprites/%s-rig.webp" % rig_key
	if not ResourceLoader.exists(path):
		return false
	var tex: Texture2D = load(path)
	_mat = ShaderMaterial.new()
	_mat.shader = load("res://shaders/hit_flash.gdshader")
	for child in get_children():
		child.queue_free()
	_spr.clear()
	_upper = Node2D.new()
	_upper.name = "Upper"
	for n in ["skirt", "pants"]:
		_make(tex, n, self)
	add_child(_upper)
	# Upper body, back to front: sash, back arm (upper), torso, head, back forearm, front arm.
	for n in ["sash", "armBUp", "torso", "head", "armBFore", "armFUp", "armFFore"]:
		_make(tex, n, _upper)
	ready_ok = true
	_apply(_default_archer())
	return true


func _make(tex: Texture2D, part_name: String, parent: Node) -> void:
	var p: Dictionary = _parts[part_name]
	var s := Sprite2D.new()
	s.name = part_name
	s.texture = tex
	s.centered = false
	s.region_enabled = true
	s.region_rect = Rect2(p["x"], p["y"], p["w"], p["h"])
	s.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	s.material = _mat
	parent.add_child(s)
	_spr[part_name] = s


func _default_archer() -> Dictionary:
	return {"x": 0.0, "y": 0.0, "facing": 1, "aim_angle": 0.0, "aim_power": 0.0, "drawing": false,
		"recoil": 0.0, "stun": 0.0, "hp": 100.0, "bowed": false}


func joint(part_name: String, key: String) -> Vector2:
	var j: Array = _parts[part_name]["joints"][key]
	return Vector2(j[0], j[1])


func _bone(part_name: String, j0: String, j1: String) -> float:
	return (joint(part_name, j1) - joint(part_name, j0)).length() * _s


## Two-bone IK in the plane. Returns {elbow, hand}; the hand is clamped to 112% of full reach.
## `bend_down` > 0 puts the elbow on the lower side of the shoulder-hand line.
static func solve_elbow(s0: Vector2, t: Vector2, l1: float, l2: float, bend_down: float) -> Dictionary:
	var dv := t - s0
	var d := maxf(dv.length(), 1e-3)
	var reach := l1 + l2
	var hand := t
	var max_d := reach * 1.12
	if d > max_d:
		hand = s0 + dv / d * max_d
		d = max_d
	var dd := minf(d, reach * 0.999)
	var a := (l1 * l1 - l2 * l2 + dd * dd) / (2.0 * dd)
	var h := sqrt(maxf(0.0, l1 * l1 - a * a))
	var u := dv / maxf(dv.length(), 1e-3)
	var mid := s0 + u * a
	var perp := Vector2(-u.y, u.x)
	if perp.y * bend_down < 0.0:
		perp = -perp
	return {"elbow": mid + perp * h, "hand": hand}


## Grip (bow) and string-hand world points for an archer, as pose.ts does: the grip sits a bow reach
## from the shoulder along the aim, and the string hand is drawn back along it.
static func pose_points(a: Dictionary) -> Dictionary:
	var ang: float = a["aim_angle"]
	var dir := Vector2(cos(ang), sin(ang))
	var pull: float = float(a.get("aim_power", 0.0)) if a.get("drawing", false) else 0.0
	var sh := Structures.shoulder(a)
	var bow := Structures.bow_pos(a, ang)
	return {"bow": bow, "hand": sh + dir * (30.0 - pull * 34.0), "shoulder": sh}


func _targets(a: Dictionary) -> Dictionary:
	return {
		"idle": 0.0,
		"draw": 1.0 if a.get("drawing", false) or a.has("queued") else 0.0,
		"recoil": clampf(absf(float(a.get("recoil", 0.0))) / 6.0, 0.0, 1.0),
		"hit_flinch": _flinch,
		"stun": 1.0 if float(a.get("stun", 0.0)) > 0.0 else 0.0,
		"pranam_bow": 1.0 if a.get("bowed", false) else 0.0,
	}


## Advances blend weights and re-poses every part. `a` is a Battle archer Dictionary.
func update_rig(a: Dictionary, wind: float, delta: float) -> void:
	if not ready_ok:
		return
	_t += delta
	var hp: float = a.get("hp", 100.0)
	if _last_hp >= 0.0 and hp < _last_hp - 0.01:
		_flinch = minf(1.0, _flinch + (_last_hp - hp) / 30.0)
		flash = minf(1.0, flash + 0.6 + (_last_hp - hp) / 40.0)
	_last_hp = hp
	_flinch = move_toward(_flinch, 0.0, delta * 3.0)
	flash = move_toward(flash, 0.0, delta * 3.5)
	var tg := _targets(a)
	var total := 0.0
	for k in STATES:
		if k == "idle":
			continue
		blend[k] = move_toward(blend[k], tg[k], delta * (9.0 if k == "recoil" or k == "hit_flinch" else 5.0))
		total = maxf(total, blend[k])
	blend["idle"] = 1.0 - clampf(total, 0.0, 1.0)
	_mat.set_shader_parameter("amount", clampf(flash, 0.0, 1.0) * 0.8)
	_apply(a, wind)


func _apply(a: Dictionary, wind := 0.0) -> void:
	var f: float = a["facing"]
	position = Vector2(a["x"], a["y"] + FEET_DY)
	scale = Vector2(f, 1.0)
	var calm := 1.0
	var pants: Dictionary = _parts["pants"]
	var waist := joint("pants", "waist")
	var bob: float = sin(_t * 2.2 + float(a["x"])) * 1.2 * calm * (0.4 + 0.6 * blend["idle"])
	var bow_drop: float = 14.0 * float(blend["pranam_bow"])
	var waist_pt := Vector2(0.0, -(float(pants["h"]) - waist.y) * _s + bob * 0.5 + bow_drop * 0.6)

	var sway := (sin(_t * 2.1 + float(a["x"]) * 0.02) * 0.05 + wind * f * 0.00035) * calm
	_place(_spr["skirt"], "skirt", "waist", waist_pt, sway * 0.6)
	_place(_spr["pants"], "pants", "waist", waist_pt, 0.0)

	# Upper body: lean with aim, deep bow for Pranam, slump when stunned, kick on release / hit.
	var delta_aim := clampf(float(a["aim_angle"]) - Ballistics.rest_angle(int(f)), -0.4, 0.45)
	var aim_lean := (-delta_aim if f < 0.0 else delta_aim) * 0.5
	var stun_lean: float = blend["stun"] * (0.14 + sin(_t * 8.0) * 0.06 * calm)
	var recoil_lean: float = float(a.get("recoil", 0.0)) * 0.006 * f - blend["recoil"] * 0.1
	lean = aim_lean * blend["draw"] + stun_lean + blend["pranam_bow"] * 0.52 + recoil_lean * calm - blend["hit_flinch"] * 0.18
	lean += aim_lean * (1.0 - blend["draw"]) * 0.4
	_upper.position = waist_pt
	_upper.rotation = lean

	var torso: Dictionary = _parts["torso"]
	var hip := joint("torso", "hip")
	var torso_at := Vector2(-hip.x * _s, -hip.y * _s + bob)  # relative to waist (the Upper origin)
	var shoulder_b := torso_at + joint("torso", "shoulderB") * _s
	var shoulder_f := torso_at + joint("torso", "shoulderF") * _s
	var neck := torso_at + joint("torso", "neck") * _s

	_place(_spr["sash"], "sash", "knot", Vector2(0, 4), sway)
	_spr["torso"].position = torso_at
	_spr["torso"].scale = Vector2(_s, _s)
	_spr["torso"].offset = Vector2.ZERO
	_spr["torso"].rotation = 0.0
	var head_rot: float = blend["pranam_bow"] * 0.35 - lean * 0.4 * (1.0 - blend["pranam_bow"]) + sin(_t * 9.0) * 0.12 * blend["stun"] + sin(_t * 1.3 + float(a["x"])) * 0.015 * blend["idle"]
	_place(_spr["head"], "head", "neck", neck, head_rot)

	# Targets live in world space; bring them into the figure's local frame, then into Upper's.
	var pts := pose_points(a)
	var to_local := func(p: Vector2) -> Vector2:
		var l := Vector2((p.x - float(a["x"])) * f, p.y - (float(a["y"]) + FEET_DY))
		return (l - waist_pt).rotated(-lean)
	grip_target = to_local.call(pts["bow"])
	string_target = to_local.call(pts["hand"])
	# While bowing for Pranam the arms drop to the sides instead of holding the bow.
	if blend["pranam_bow"] > 0.01:
		var rest_f := shoulder_f + Vector2(8.0, 38.0)
		var rest_b := shoulder_b + Vector2(-2.0, 40.0)
		grip_target = grip_target.lerp(rest_f, blend["pranam_bow"])
		string_target = string_target.lerp(rest_b, blend["pranam_bow"])
	var back := solve_elbow(shoulder_b, string_target, _bone("armBUp", "top", "bottom"), _bone("armBFore", "elbow", "hand"), -1.0)
	var front := solve_elbow(shoulder_f, grip_target, _bone("armFUp", "top", "bottom"), _bone("armFFore", "elbow", "hand"), 1.0)
	elbow_back = back["elbow"]
	hand_back = back["hand"]
	elbow_front = front["elbow"]
	hand_front = front["hand"]
	_bone_place(_spr["armBUp"], "armBUp", "top", "bottom", shoulder_b, elbow_back)
	_bone_place(_spr["armBFore"], "armBFore", "elbow", "hand", elbow_back, hand_back)
	_bone_place(_spr["armFUp"], "armFUp", "top", "bottom", shoulder_f, elbow_front)
	_bone_place(_spr["armFFore"], "armFFore", "elbow", "hand", elbow_front, hand_front)


## Anchors a part by joint `anchor` at `at` with a rotation.
func _place(s: Sprite2D, part_name: String, anchor: String, at: Vector2, angle: float) -> void:
	s.position = at
	s.rotation = angle
	s.scale = Vector2(_s, _s)
	s.offset = -joint(part_name, anchor)


## Stretches and rotates a part so joint `a` lands on A and joint `b` on B.
func _bone_place(s: Sprite2D, part_name: String, a: String, b: String, pa: Vector2, pb: Vector2) -> void:
	var ja := joint(part_name, a)
	var jb := joint(part_name, b)
	var rest := (jb - ja).angle()
	var rest_len := (jb - ja).length() * _s
	var v := pb - pa
	s.position = pa
	s.rotation = v.angle() - rest
	s.scale = Vector2(v.length() / rest_len * _s, _s)
	s.offset = -ja
