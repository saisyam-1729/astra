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
var _cloth: Dictionary = {}
var _upper: Node2D
var _last_hp := -1.0
var _last_drawing := false
var _t := 0.0
var _flinch := 0.0
var _mat: ShaderMaterial
var _has_normal_map := false
# 2nd-order spring biomechanics (torso lean, head snap, knee/hip stance brace).
var _lean_v := 0.0
var _head_rot := 0.0
var _head_v := 0.0
var _stance_y := 0.0
var _stance_v := 0.0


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
	var tex: Texture2D = _load_atlas_texture(path, rig_key)
	_mat = ShaderMaterial.new()
	_mat.shader = load("res://shaders/hit_flash.gdshader")
	for child in get_children():
		child.queue_free()
	_spr.clear()
	_cloth.clear()
	_lean_v = 0.0
	_head_rot = 0.0
	_head_v = 0.0
	_stance_y = 0.0
	_stance_v = 0.0
	_last_drawing = false
	_upper = Node2D.new()
	_upper.name = "Upper"
	_make_cloth(tex, "skirt", "waist", self, 24.0, 0.85, 22.0)
	_make(tex, "pants", self)
	add_child(_upper)
	# Upper body, back to front: sash, back arm (upper), torso, head, back forearm, front arm.
	_make_cloth(tex, "sash", "knot", _upper, 14.0, 1.35, 36.0)
	for n in ["armBUp", "torso", "head", "armBFore", "armFUp", "armFFore"]:
		_make(tex, n, _upper)
	ready_ok = true
	_apply(_default_archer(), 0.0, 0.0)
	return true


func _load_atlas_texture(diffuse_path: String, key: String) -> Texture2D:
	var diff: Texture2D = load(diffuse_path)
	var norm_path := "res://assets/sprites/%s-rig-normal.webp" % key
	var spec_path := "res://assets/sprites/%s-rig-spec.webp" % key
	_has_normal_map = ResourceLoader.exists(norm_path)
	if not _has_normal_map:
		return diff
	var ct := CanvasTexture.new()
	ct.diffuse_texture = diff
	ct.normal_texture = load(norm_path)
	if ResourceLoader.exists(spec_path):
		ct.specular_texture = load(spec_path)
		ct.specular_shininess = 0.65
		ct.specular_color = Color(1.0, 0.88, 0.62, 1.0)
	return ct


func _make_cloth(
	tex: Texture2D,
	part_name: String,
	anchor_key: String,
	parent: Node,
	stiffness: float,
	wind_scale: float,
	flutter: float
) -> void:
	var p: Dictionary = _parts[part_name]
	var cm := ClothMesh.new()
	cm.name = part_name
	var rect := Rect2(p["x"], p["y"], p["w"], p["h"])
	cm.setup_part(tex, _mat, rect, joint(part_name, anchor_key), _s, stiffness, wind_scale, flutter)
	parent.add_child(cm)
	_cloth[part_name] = cm


## Injects a shockwave impulse into cloth meshes and stance springs (e.g. nearby Astra clash).
func impulse_shockwave(dir: Vector2, strength := 220.0) -> void:
	if not ready_ok:
		return
	var local_dir := Vector2(dir.x * scale.x, dir.y).normalized()
	for cm in _cloth.values():
		cm.add_impulse(local_dir * strength)
	_lean_v += -local_dir.x * clampf(strength * 0.004, 0.0, 1.8)
	_head_v += -local_dir.x * clampf(strength * 0.006, 0.0, 2.4)
	_stance_v += clampf(strength * 0.08, 0.0, 24.0)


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


## Advances blend weights, 2nd-order biomechanics springs, cloth Verlet solver, and re-poses parts.
func update_rig(a: Dictionary, wind: float, delta: float) -> void:
	if not ready_ok:
		return
	_t += delta
	var hp: float = a.get("hp", 100.0)
	if _last_hp >= 0.0 and hp < _last_hp - 0.01:
		var dmg := _last_hp - hp
		_flinch = minf(1.0, _flinch + dmg / 30.0)
		flash = minf(1.0, flash + 0.6 + dmg / 40.0)
		# Crisp directional hit-stagger: head snaps back faster than torso.
		_lean_v -= clampf(dmg * 0.09, 0.8, 3.2)
		_head_v -= clampf(dmg * 0.16, 1.4, 4.8)
		_stance_v += clampf(dmg * 0.9, 10.0, 38.0)
		impulse_shockwave(Vector2(-float(a["facing"]), -0.25), clampf(dmg * 7.5, 90.0, 280.0))
	_last_hp = hp

	# Detect arrow release (draw -> loose) for follow-through recoil & cloth snap.
	var drawing: bool = a.get("drawing", false)
	if _last_drawing and not drawing:
		_lean_v -= 1.35
		_head_v += 0.55
		_stance_v -= 14.0
		impulse_shockwave(Vector2(-float(a["facing"]), -0.1), 130.0)
	_last_drawing = drawing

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
	_apply(a, wind, delta)


func _apply(a: Dictionary, wind := 0.0, delta := 0.0) -> void:
	var f: float = a["facing"]
	var dt := clampf(delta, 0.0, 0.033)
	position = Vector2(a["x"], a["y"] + FEET_DY)
	scale = Vector2(f, 1.0)
	var calm := 1.0
	var pants: Dictionary = _parts["pants"]
	var waist := joint("pants", "waist")
	var pull: float = float(a.get("aim_power", 0.0)) if a.get("drawing", false) else 0.0

	# Breathing + knee/hip brace spring (sinks subtly into braced stance at full draw).
	var breath: float = sin(_t * 2.2 + float(a["x"])) * 1.2 * calm * (0.4 + 0.6 * blend["idle"])
	var bow_drop: float = 14.0 * float(blend["pranam_bow"])
	var stance_goal: float = pull * 4.5 * float(blend["draw"]) + float(blend["hit_flinch"]) * 3.0
	if dt > 0.0:
		var sa := (stance_goal - _stance_y) * 95.0 - _stance_v * 14.0
		_stance_v += sa * dt
		_stance_y += _stance_v * dt
	else:
		_stance_y = stance_goal
	var waist_pt := Vector2(0.0, -(float(pants["h"]) - waist.y) * _s + breath * 0.5 + bow_drop * 0.6 + _stance_y)

	_place(_spr["pants"], "pants", "waist", waist_pt, 0.0)
	var skirt_cm: ClothMesh = _cloth["skirt"]
	skirt_cm.position = waist_pt
	if dt > 0.0:
		skirt_cm.step_cloth(position + Vector2(waist_pt.x * f, waist_pt.y), wind * f, dt, float(a["x"]) * 0.03)

	# Upper body: 2nd-order spring-damper lean for natural weight, recoil overshoot & settle.
	var delta_aim := clampf(float(a["aim_angle"]) - Ballistics.rest_angle(int(f)), -0.4, 0.45)
	var aim_lean := (-delta_aim if f < 0.0 else delta_aim) * 0.5
	var draw_brace := -0.08 * pull * float(blend["draw"])
	var stun_lean: float = blend["stun"] * (0.14 + sin(_t * 8.0) * 0.06 * calm)
	var recoil_lean: float = float(a.get("recoil", 0.0)) * 0.006 * f - blend["recoil"] * 0.1
	var lean_goal: float = aim_lean * blend["draw"] + draw_brace + stun_lean + blend["pranam_bow"] * 0.52 + recoil_lean * calm - blend["hit_flinch"] * 0.18
	lean_goal += aim_lean * (1.0 - blend["draw"]) * 0.4
	if dt > 0.0:
		var la: float = (lean_goal - lean) * 110.0 - _lean_v * 15.0
		_lean_v += la * dt
		lean += _lean_v * dt
	else:
		lean = lean_goal
	_upper.position = waist_pt
	_upper.rotation = lean

	var torso: Dictionary = _parts["torso"]
	var hip := joint("torso", "hip")
	var torso_at := Vector2(-hip.x * _s, -hip.y * _s + breath)  # relative to waist (the Upper origin)
	var shoulder_b := torso_at + joint("torso", "shoulderB") * _s
	var shoulder_f := torso_at + joint("torso", "shoulderF") * _s
	var neck := torso_at + joint("torso", "neck") * _s

	var sash_cm: ClothMesh = _cloth["sash"]
	sash_cm.position = Vector2(0.0, 4.0)
	if dt > 0.0:
		var sash_anchor := position + Vector2((waist_pt.x + sin(lean) * 4.0) * f, waist_pt.y + 4.0)
		sash_cm.step_cloth(sash_anchor, wind * f - _lean_v * 28.0, dt, float(a["x"]) * 0.05 + 1.4)

	_spr["torso"].position = torso_at
	_spr["torso"].scale = Vector2(_s, _s)
	_spr["torso"].offset = Vector2.ZERO
	_spr["torso"].rotation = 0.0

	# Independent head spring: sights subtly toward aim elevation and snaps crisply on hit/recoil.
	var sight_tilt := aim_lean * 0.45 * float(blend["draw"])
	var head_goal: float = blend["pranam_bow"] * 0.35 - lean * 0.4 * (1.0 - blend["pranam_bow"]) + sight_tilt + sin(_t * 9.0) * 0.12 * blend["stun"] + sin(_t * 1.3 + float(a["x"])) * 0.015 * blend["idle"]
	if dt > 0.0:
		var ha := (head_goal - _head_rot) * 150.0 - _head_v * 16.0
		_head_v += ha * dt
		_head_rot += _head_v * dt
	else:
		_head_rot = head_goal
	_place(_spr["head"], "head", "neck", neck, _head_rot)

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
