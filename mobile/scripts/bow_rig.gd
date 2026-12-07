class_name BowRig
extends Node2D
## Flexing bow with a plucked string. Limbs bend with the draw; on release the string rings
## down as a damped travelling wave. Drawn in world space, so keep this node at the origin.

const HALF := 54.0
const SEGMENTS := 12

var pivot := Vector2.ZERO
var angle := 0.0
var draw_amount := 0.0
var hand := Vector2.ZERO
var pluck := 0.0
var pluck_v := 0.0
var glow := 0.0
var color := Color(0.78, 0.62, 0.32)
var string_color := Color(0.96, 0.92, 0.8)
var hidden_bow := false
var _t := 0.0
var _was_drawing := false


## Limb tip positions for a given pivot and aim: [top, bottom], perpendicular to the aim.
static func tips(p: Vector2, ang: float) -> Array:
	var perp := Vector2(-sin(ang), cos(ang))
	return [p - perp * HALF, p + perp * HALF]


## Limb polyline: a bow bent forward by `flex` extra px at the grip.
static func limb_points(p: Vector2, ang: float, flex: float) -> PackedVector2Array:
	var dir := Vector2(cos(ang), sin(ang))
	var perp := Vector2(-sin(ang), cos(ang))
	var pts := PackedVector2Array()
	for i in range(SEGMENTS + 1):
		var u := float(i) / SEGMENTS * 2.0 - 1.0
		var belly := 1.0 - u * u
		pts.append(p + perp * u * HALF + dir * belly * (10.0 + flex))
	return pts


func update_bow(a: Dictionary, delta: float) -> void:
	_t += delta
	angle = a["aim_angle"]
	pivot = Structures.bow_pos(a, angle)
	hidden_bow = not a["alive"] or bool(a.get("bowed", false))
	var drawing: bool = a.get("drawing", false) or a.has("queued")
	var want: float = float(a.get("aim_power", 0.0)) if drawing else 0.0
	draw_amount = move_toward(draw_amount, want, delta * (6.0 if drawing else 14.0))
	hand = WarriorRig.pose_points(a)["hand"]
	if _was_drawing and not drawing:
		pluck = 14.0 * maxf(0.3, draw_amount + 0.3)
		pluck_v = 0.0
	_was_drawing = drawing
	# Damped spring for the released string.
	pluck_v += (-900.0 * pluck - 14.0 * pluck_v) * delta
	pluck += pluck_v * delta
	glow = move_toward(glow, draw_amount, delta * 4.0)
	queue_redraw()


func _draw() -> void:
	if hidden_bow:
		return
	var limb := limb_points(pivot, angle, draw_amount * 9.0)
	draw_polyline(limb, color.darkened(0.45), 7.0, true)
	draw_polyline(limb, color, 4.5, true)
	var t := tips(pivot, angle)
	var dir := Vector2(cos(angle), sin(angle))
	var pts := PackedVector2Array()
	pts.append(t[0])
	if draw_amount > 0.02:
		pts.append(hand)
	elif absf(pluck) > 0.05:
		# A ringing string: standing wave that dies away with the pluck.
		for i in range(1, 8):
			var u := float(i) / 8.0
			var base: Vector2 = t[0].lerp(t[1], u)
			pts.append(base + dir * sin(u * PI * 3.0 + _t * 40.0) * pluck * sin(u * PI))
	pts.append(t[1])
	draw_polyline(pts, string_color, 1.8, true)
	if glow > 0.05:
		# Hot string; the glow environment turns values above 1 into bloom.
		draw_polyline(pts, Color(1.6, 1.2, 0.6, glow * 0.7), 3.0 * glow + 1.0, true)
