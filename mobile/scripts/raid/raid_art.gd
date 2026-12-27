class_name RaidArt
extends RefCounted
## ASTRA — Vyuha War: Fortress Raid. Isometric 2:1 camera and procedural cartoon drawing.
## Port of src/raid/art.ts using pure Godot CanvasItem _draw() primitives (no image assets).

## Colours parsed once, not on every draw call.
const HX_ff7a4a := Color("#ff7a4a")
const HX_2f7fb3 := Color("#2f7fb3")
const HX_3588bb := Color("#3588bb")
const HX_a9814f := Color("#a9814f")
const HX_8d6a3f := Color("#8d6a3f")
const HX_b4a862 := Color("#b4a862")
const HX_ab9f5a := Color("#ab9f5a")
const HX_4f9e4a := Color("#4f9e4a")
const HX_f4a6c4 := Color("#f4a6c4")
const HX_c8ab7c := Color("#c8ab7c")
const HX_6e4325 := Color("#6e4325")
const HX_ffe2b8 := Color("#ffe2b8")
const HX_c9ced6 := Color("#c9ced6")
const HX_3b3a3f := Color("#3b3a3f")
const HX_d4a440 := Color("#d4a440")
const HX_e0b040 := Color("#e0b040")
const HX_eef4fa := Color("#eef4fa")
const HX_e8b070 := Color("#e8b070")
const HX_3a2214 := Color("#3a2214")
const HX_2a160c := Color("#2a160c")
const HX_3a2210 := Color("#3a2210")
const HX_3aa59a := Color("#3aa59a")
const HX_3f7fd6 := Color("#3f7fd6")
const HX_4a2a16 := Color("#4a2a16")
const HX_4a2e1c := Color("#4a2e1c")
const HX_4f9a38 := Color("#4f9a38")
const HX_4fb07a := Color("#4fb07a")
const HX_58c8ff := Color("#58c8ff")
const HX_5a3a10 := Color("#5a3a10")
const HX_5a3a1a := Color("#5a3a1a")
const HX_6b3a1f := Color("#6b3a1f")
const HX_6d4421 := Color("#6d4421")
const HX_6ee05a := Color("#6ee05a")
const HX_74b649 := Color("#74b649")
const HX_7a4a22 := Color("#7a4a22")
const HX_7a4b25 := Color("#7a4b25")
const HX_7cbf4f := Color("#7cbf4f")
const HX_85829a := Color("#85829a")
const HX_8a5a2e := Color("#8a5a2e")
const HX_8c6c52 := Color("#8c6c52")
const HX_8d8a99 := Color("#8d8a99")
const HX_8f8d86 := Color("#8f8d86")
const HX_9a5b2e := Color("#9a5b2e")
const HX_9a6332 := Color("#9a6332")
const HX_9a97a6 := Color("#9a97a6")
const HX_9b8a74 := Color("#9b8a74")
const HX_9c9a92 := Color("#9c9a92")
const HX_a8662a := Color("#a8662a")
const HX_a8876a := Color("#a8876a")
const HX_b5651d := Color("#b5651d")
const HX_b8452a := Color("#b8452a")
const HX_b89466 := Color("#b89466")
const HX_c0392b := Color("#c0392b")
const HX_c23a2a := Color("#c23a2a")
const HX_c29c62 := Color("#c29c62")
const HX_c2c0b8 := Color("#c2c0b8")
const HX_c3a77c := Color("#c3a77c")
const HX_c88a2c := Color("#c88a2c")
const HX_c98b52 := Color("#c98b52")
const HX_c99f62 := Color("#c99f62")
const HX_c9a46a := Color("#c9a46a")
const HX_d4b98c := Color("#d4b98c")
const HX_d8ffcf := Color("#d8ffcf")
const HX_d9452b := Color("#d9452b")
const HX_d9a35a := Color("#d9a35a")
const HX_d9b47a := Color("#d9b47a")
const HX_dfe8f0 := Color("#dfe8f0")
const HX_e07a3a := Color("#e07a3a")
const HX_e0873e := Color("#e0873e")
const HX_e2c99c := Color("#e2c99c")
const HX_e6c48a := Color("#e6c48a")
const HX_e6eef5 := Color("#e6eef5")
const HX_e8812f := Color("#e8812f")
const HX_e8c45c := Color("#e8c45c")
const HX_e9dcb4 := Color("#e9dcb4")
const HX_f0533a := Color("#f0533a")
const HX_f0c060 := Color("#f0c060")
const HX_f0c07a := Color("#f0c07a")
const HX_f0dcc0 := Color("#f0dcc0")
const HX_f2a63a := Color("#f2a63a")
const HX_f2c23a := Color("#f2c23a")
const HX_f2c79a := Color("#f2c79a")
const HX_f2eee0 := Color("#f2eee0")
const HX_f3dfb8 := Color("#f3dfb8")
const HX_ff6a1f := Color("#ff6a1f")
const HX_ff8a1f := Color("#ff8a1f")
const HX_ff9d2e := Color("#ff9d2e")
const HX_ffb12e := Color("#ffb12e")
const HX_ffcf3a := Color("#ffcf3a")
const HX_ffd24a := Color("#ffd24a")
const HX_ffd34d := Color("#ffd34d")
const HX_ffd38a := Color("#ffd38a")
const HX_ffd98a := Color("#ffd98a")
const HX_fff0d0 := Color("#fff0d0")
const HX_fff3d6 := Color("#fff3d6")
const HX_fff3dc := Color("#fff3dc")
const HX_fff6e0 := Color("#fff6e0")
const HX_fff6e6 := Color("#fff6e6")
const HX_fffaf0 := Color("#fffaf0")
const HX_fff8e8 := Color("#fff8e8")
const HX_e5cda0 := Color("#e5cda0")
const HX_5a361e := Color("#5a361e")
const HX_5a2818 := Color("#5a2818")
const HX_c95a32 := Color("#c95a32")
const HX_ffe882 := Color("#ffe882")
const HX_d9be8e := Color("#d9be8e")
const HX_d8ae4e := Color("#d8ae4e")
const HX_b58932 := Color("#b58932")
const HX_cfa974 := Color("#cfa974")
const HX_e4c592 := Color("#e4c592")
const HX_663b1e := Color("#663b1e")
const HX_d4dae2 := Color("#d4dae2")
const HX_f2dcb4 := Color("#f2dcb4")
const HX_4f2214 := Color("#4f2214")
const HX_c94326 := Color("#c94326")
const HX_d9b072 := Color("#d9b072")
const HX_5e2b18 := Color("#5e2b18")
const HX_f7e7c6 := Color("#f7e7c6")
const HX_e6732c := Color("#e6732c")
const HX_d99b38 := Color("#d99b38")
const HX_d6af74 := Color("#d6af74")
const HX_3a2012 := Color("#3a2012")
const HX_c79c5e := Color("#c79c5e")
const HX_d8b47c := Color("#d8b47c")
const HX_f2c249 := Color("#f2c249")
const HX_c93b26 := Color("#c93b26")
const HX_c49c66 := Color("#c49c66")
const HX_7d5b34 := Color("#7d5b34")
const HX_d4b078 := Color("#d4b078")
const HX_a88252 := Color("#a88252")
const HX_7a4c24 := Color("#7a4c24")
const HX_5c3718 := Color("#5c3718")
const HX_5a340c := Color("#5a340c")
const HX_4d2f0c := Color("#4d2f0c")
const HX_9e7b5e := Color("#9e7b5e")
const HX_866348 := Color("#866348")
const HX_6e4e38 := Color("#6e4e38")
const HX_ffb830 := Color("#ffb830")
const HX_3b1a0c := Color("#3b1a0c")
const HX_d9a252 := Color("#d9a252")
const HX_4a2210 := Color("#4a2210")
const HX_2f9c92 := Color("#2f9c92")
const HX_6e3f1d := Color("#6e3f1d")
const HX_c9894c := Color("#c9894c")
const HX_ebd06c := Color("#ebd06c")
const HX_b57a2e := Color("#b57a2e")
const HX_ffccb8 := Color("#ffccb8")
const HX_b85d38 := Color("#b85d38")
const HX_dfe6ee := Color("#dfe6ee")
const HX_f2dfc0 := Color("#f2dfc0")
const HX_e2833c := Color("#e2833c")
const HX_d97230 := Color("#d97230")
const HX_cf6326 := Color("#cf6326")
const HX_e8a048 := Color("#e8a048")
const HX_3f8f33 := Color("#3f8f33")
const HX_52a640 := Color("#52a640")
const HX_5fb84a := Color("#5fb84a")
const HX_d4dce8 := Color("#d4dce8")
const HX_dce4ee := Color("#dce4ee")
const HX_ffd452 := Color("#ffd452")
const HX_fff4c0 := Color("#fff4c0")
const HX_e0b43a := Color("#e0b43a")
const HX_c5ceda := Color("#c5ceda")
const HX_3a2458 := Color("#3a2458")
const HX_7a3db8 := Color("#7a3db8")
const HX_8b4dcc := Color("#8b4dcc")
const HX_6b3e1f := Color("#6b3e1f")
const HX_fff4ff := Color("#fff4ff")
const HX_1a3358 := Color("#1a3358")
const HX_ffd84d := Color("#ffd84d")
const HX_1f5aa6 := Color("#1f5aa6")
const HX_d99b26 := Color("#d99b26")
const HX_fff0a8 := Color("#fff0a8")
const HX_e0a830 := Color("#e0a830")
const HX_f2c14e := Color("#f2c14e")
const HX_5a3519 := Color("#5a3519")
const HX_b98548 := Color("#b98548")
const HX_a87439 := Color("#a87439")
const HX_c49256 := Color("#c49256")
const HX_b5733a := Color("#b5733a")
const HX_8a5a2b := Color("#8a5a2b")
const HX_e2bd84 := Color("#e2bd84")
const HX_e87b28 := Color("#e87b28")
const HX_ffe0a0 := Color("#ffe0a0")
const HX_c79a5c := Color("#c79a5c")
const HX_ffb84a := Color("#ffb84a")

const HUD_TOP := 58.0
const AIR_LIFT := 2.4
const SPRITE_CACHE_CAP := 6000
const INK := Color(42.0 / 255.0, 24.0 / 255.0, 14.0 / 255.0, 0.92)


static func tray_h(h: float) -> float:
	return 88.0 if h < 640.0 else 112.0


static func make_iso_cam(w: float, h: float) -> Dictionary:
	var short := h < 640.0
	var top := 26.0 if short else HUD_TOP
	var avail_h := h - top - tray_h(h) - 6.0
	var span := 35.0 if short else float(RaidModel.GRID) / 0.56
	var tw := minf((w * 1.08) / float(RaidModel.GRID), (4.0 * avail_h) / span)
	var th := tw * 0.5
	return {
		"w": w,
		"h": h,
		"tw": tw,
		"th": th,
		"ox": w * 0.5,
		"oy": top + avail_h * 0.5 - (float(RaidModel.GRID) * 0.5) * th + 2.0,
		"k": tw / 44.0,
	}


static func iso(cam: Dictionary, x: float, y: float, z: float = 0.0) -> Vector2:
	return Vector2(
		float(cam["ox"]) + ((x - y) * float(cam["tw"])) * 0.5,
		float(cam["oy"]) + ((x + y) * float(cam["th"])) * 0.5 - z * float(cam["th"])
	)


static func screen_to_tile(cam: Dictionary, sx: float, sy: float) -> Vector2:
	var a := (sx - float(cam["ox"])) / (float(cam["tw"]) * 0.5)
	var b := (sy - float(cam["oy"])) / (float(cam["th"]) * 0.5)
	return Vector2((a + b) * 0.5, (b - a) * 0.5)


static func shade(c: Color, f: float) -> Color:
	if f >= 0.0:
		return Color(
			c.r + (1.0 - c.r) * f,
			c.g + (1.0 - c.g) * f,
			c.b + (1.0 - c.b) * f,
			c.a
		)
	var m := 1.0 + f
	return Color(c.r * m, c.g * m, c.b * m, c.a)


static func mix_c(a: Color, b: Color, f: float) -> Color:
	if f <= 0.0:
		return a
	return a.lerp(b, clampf(f, 0.0, 1.0))


static func _outline_w(k: float, w: float = 2.0) -> float:
	return maxf(1.0, w * k)


static func draw_poly(canvas: Object, pts: PackedVector2Array, fill: Color, k: float = 1.0, ow: float = 0.0) -> void:
	if pts.size() < 3:
		return
	canvas.draw_colored_polygon(pts, fill)
	if ow > 0.0:
		var loop := PackedVector2Array(pts)
		loop.append(pts[0])
		canvas.draw_polyline(loop, INK, _outline_w(k, ow))


static func ellipse_pts(cx: float, cy: float, rx: float, ry: float, segs: int = 18) -> PackedVector2Array:
	var pts := PackedVector2Array()
	pts.resize(segs)
	for i in range(segs):
		var a := (float(i) / float(segs)) * TAU
		pts[i] = Vector2(cx + cos(a) * rx, cy + sin(a) * ry)
	return pts


static func draw_ellipse(canvas: Object, cx: float, cy: float, rx: float, ry: float, fill: Color, k: float = 1.0, ow: float = 0.0, segs: int = 18) -> void:
	draw_poly(canvas, ellipse_pts(cx, cy, rx, ry, segs), fill, k, ow)


static func draw_ellipse_stroke(canvas: Object, cx: float, cy: float, rx: float, ry: float, col: Color, width: float, segs: int = 24) -> void:
	var pts := ellipse_pts(cx, cy, rx, ry, segs)
	pts.append(pts[0])
	canvas.draw_polyline(pts, col, width)


static func round_rect_pts(x: float, y: float, w: float, h: float, r: float) -> PackedVector2Array:
	var rad := minf(r, minf(w * 0.5, h * 0.5))
	if rad <= 0.5:
		return PackedVector2Array([Vector2(x, y), Vector2(x + w, y), Vector2(x + w, y + h), Vector2(x, y + h)])
	var pts := PackedVector2Array()
	var corners := [
		[x + w - rad, y + rad, -PI * 0.5, 0.0],
		[x + w - rad, y + h - rad, 0.0, PI * 0.5],
		[x + rad, y + h - rad, PI * 0.5, PI],
		[x + rad, y + rad, PI, PI * 1.5],
	]
	for c in corners:
		for i in range(4):
			var a := lerpf(float(c[2]), float(c[3]), float(i) / 3.0)
			pts.append(Vector2(float(c[0]) + cos(a) * rad, float(c[1]) + sin(a) * rad))
	return pts


static func draw_round_rect(canvas: Object, x: float, y: float, w: float, h: float, r: float, fill: Color, k: float = 1.0, ow: float = 0.0) -> void:
	draw_poly(canvas, round_rect_pts(x, y, w, h, r), fill, k, ow)


static func draw_quad_curve(canvas: Object, p0: Vector2, p1: Vector2, p2: Vector2, col: Color, width: float, segs: int = 8) -> void:
	var pts := PackedVector2Array()
	pts.resize(segs + 1)
	for i in range(segs + 1):
		var t := float(i) / float(segs)
		var omt := 1.0 - t
		pts[i] = omt * omt * p0 + 2.0 * omt * t * p1 + t * t * p2
	canvas.draw_polyline(pts, col, width)


static func iso_box(canvas: Object, cam: Dictionary, x: float, y: float, sx: float, sy: float, h: float, base: Color, z0: float = 0.0) -> void:
	var n := iso(cam, x, y, z0)
	var e := iso(cam, x + sx, y, z0)
	var s := iso(cam, x + sx, y + sy, z0)
	var w := iso(cam, x, y + sy, z0)
	var lift := h * float(cam["th"])
	var k := float(cam["k"])
	# Left-front face (+y)
	draw_poly(canvas, PackedVector2Array([
		w, s, Vector2(s.x, s.y - lift), Vector2(w.x, w.y - lift)
	]), shade(base, -0.18), k, 1.6)
	# Right-front face (+x)
	draw_poly(canvas, PackedVector2Array([
		s, e, Vector2(e.x, e.y - lift), Vector2(s.x, s.y - lift)
	]), shade(base, -0.34), k, 1.6)
	# Top face
	draw_poly(canvas, PackedVector2Array([
		Vector2(n.x, n.y - lift), Vector2(e.x, e.y - lift), Vector2(s.x, s.y - lift), Vector2(w.x, w.y - lift)
	]), shade(base, 0.08), k, 1.6)


## Appends a box to a batch: faces as coloured triangles, outline as line segments. Draw the
## batch with flush_batch: two draw calls however many boxes it holds.
static func iso_box_batch(
	tris: PackedVector2Array, cols: PackedColorArray, lines: PackedVector2Array,
	cam: Dictionary, x: float, y: float, sx: float, sy: float, h: float, base: Color, z0: float = 0.0
) -> void:
	var n := iso(cam, x, y, z0)
	var e := iso(cam, x + sx, y, z0)
	var s := iso(cam, x + sx, y + sy, z0)
	var w := iso(cam, x, y + sy, z0)
	var up := Vector2(0.0, -h * float(cam["th"]))
	_quad_batch(tris, cols, lines, w, s, s + up, w + up, shade(base, -0.18))
	_quad_batch(tris, cols, lines, s, e, e + up, s + up, shade(base, -0.34))
	_quad_batch(tris, cols, lines, n + up, e + up, s + up, w + up, shade(base, 0.08))


## Appends a battered/sloping box (top tapered inward by `taper` tiles) to a batch.
static func iso_tapered_box_batch(
	tris: PackedVector2Array, cols: PackedColorArray, lines: PackedVector2Array,
	cam: Dictionary, x: float, y: float, sx: float, sy: float, h: float, base: Color, z0: float = 0.0, taper: float = 0.06
) -> void:
	var e0 := iso(cam, x + sx, y, z0)
	var s0 := iso(cam, x + sx, y + sy, z0)
	var w0 := iso(cam, x, y + sy, z0)
	var tx := minf(taper, sx * 0.35)
	var ty := minf(taper, sy * 0.35)
	var n1 := iso(cam, x + tx, y + ty, z0 + h)
	var e1 := iso(cam, x + sx - tx, y + ty, z0 + h)
	var s1 := iso(cam, x + sx - tx, y + sy - ty, z0 + h)
	var w1 := iso(cam, x + tx, y + sy - ty, z0 + h)
	_quad_batch(tris, cols, lines, w0, s0, s1, w1, shade(base, -0.18))
	_quad_batch(tris, cols, lines, s0, e0, e1, s1, shade(base, -0.34))
	_quad_batch(tris, cols, lines, n1, e1, s1, w1, shade(base, 0.08))


## Rounded, notched Indian fort kangura battlement merlon.
static func draw_kangura(canvas: Object, k: float, sx: float, sy: float, w: float, h: float, color: Color) -> void:
	var hw := w * 0.5
	draw_poly(canvas, PackedVector2Array([
		Vector2(sx - hw, sy),
		Vector2(sx - hw, sy - h * 0.52),
		Vector2(sx - hw * 0.65, sy - h * 0.92),
		Vector2(sx, sy - h * 1.12),
		Vector2(sx + hw * 0.65, sy - h * 0.92),
		Vector2(sx + hw, sy - h * 0.52),
		Vector2(sx + hw, sy),
	]), color, k, 1.2)
	canvas.draw_circle(Vector2(sx, sy - h * 0.45), maxf(1.0, w * 0.14), HX_5a361e)


## Cusped Indian arch doorway/window niche.
static func draw_arch_niche(canvas: Object, k: float, sx: float, sy: float, w: float, h: float, fill: Color = HX_5a2818, trim: Color = Color(0, 0, 0, 0)) -> void:
	var hw := w * 0.5
	var pts := PackedVector2Array([
		Vector2(sx - hw, sy),
		Vector2(sx - hw, sy - h * 0.62),
		Vector2(sx - hw * 0.65, sy - h * 0.88),
		Vector2(sx, sy - h),
		Vector2(sx + hw * 0.65, sy - h * 0.88),
		Vector2(sx + hw, sy - h * 0.62),
		Vector2(sx + hw, sy),
	])
	canvas.draw_colored_polygon(pts, fill)
	if trim.a > 0.0:
		var loop := PackedVector2Array(pts)
		loop.append(pts[0])
		canvas.draw_polyline(loop, trim, maxf(1.0, 1.4 * k))


## Small pillared Rajput chhatri kiosk with chhajja eaves and onion dome.
static func draw_chhatri(canvas: Object, k: float, sx: float, sy: float, r: float, dome_col: Color, pillar_col: Color = HX_f3dfb8) -> void:
	var ph := r * 1.15
	canvas.draw_rect(Rect2(sx - r * 0.85, sy - 2.0 * k, r * 1.7, 2.5 * k), shade(pillar_col, -0.15), true)
	for dx in [-r * 0.62, r * 0.62]:
		var pr := Rect2(sx + float(dx) - 1.3 * k, sy - ph, 2.6 * k, ph)
		canvas.draw_rect(pr, pillar_col, true)
		canvas.draw_rect(pr, INK, false, maxf(0.9, 1.1 * k))
	draw_poly(canvas, PackedVector2Array([
		Vector2(sx - r * 1.12, sy - ph + 1.5 * k),
		Vector2(sx - r * 0.82, sy - ph - 2.2 * k),
		Vector2(sx + r * 0.82, sy - ph - 2.2 * k),
		Vector2(sx + r * 1.12, sy - ph + 1.5 * k),
	]), HX_c95a32, k, 1.1)
	draw_dome(canvas, k, sx, sy - ph - 1.8 * k, r * 0.88, dome_col)


## Golden kalasha finial (sacred pot + spire).
static func draw_kalasha(canvas: Object, k: float, sx: float, sy: float, s: float) -> void:
	canvas.draw_circle(Vector2(sx, sy - 2.8 * s), 2.6 * s, HX_ffd34d)
	canvas.draw_arc(Vector2(sx, sy - 2.8 * s), 2.6 * s, 0.0, TAU, 10, INK, _outline_w(k, 1.1))
	draw_poly(canvas, PackedVector2Array([
		Vector2(sx - 1.4 * s, sy - 4.8 * s),
		Vector2(sx, sy - 9.5 * s),
		Vector2(sx + 1.4 * s, sy - 4.8 * s),
	]), HX_ffe882, k, 1.0)


static func _quad_batch(
	tris: PackedVector2Array, cols: PackedColorArray, lines: PackedVector2Array,
	a: Vector2, b: Vector2, c: Vector2, d: Vector2, col: Color, with_lines: bool = true
) -> void:
	tris.append_array(PackedVector2Array([a, b, c, a, c, d]))
	for i in range(6):
		cols.append(col)
	if with_lines:
		lines.append_array(PackedVector2Array([a, b, b, c, c, d, d, a]))


static func flush_batch(canvas: Object, tris: PackedVector2Array, cols: PackedColorArray, lines: PackedVector2Array, k: float, ow: float = 1.6) -> void:
	if canvas is RaidPen:
		var pen: RaidPen = canvas
		pen.add_triangles(tris, cols)
		if lines.size() >= 2:
			pen.draw_multiline(lines, INK, _outline_w(k, ow))
		return
	if tris.size() >= 3:
		var idx := PackedInt32Array()
		idx.resize(tris.size())
		for i in range(tris.size()):
			idx[i] = i
		RenderingServer.canvas_item_add_triangle_array((canvas as CanvasItem).get_canvas_item(), idx, tris, cols)
	if lines.size() >= 2:
		(canvas as CanvasItem).draw_multiline(lines, INK, _outline_w(k, ow))


static func iso_cylinder(canvas: Object, cam: Dictionary, cx: float, cy: float, r: float, h: float, base: Color, z0: float = 0.0) -> void:
	var c := iso(cam, cx, cy, z0)
	var rx := r * float(cam["tw"]) * 0.707
	var ry := r * float(cam["th"]) * 0.707
	var lift := h * float(cam["th"])
	var k := float(cam["k"])
	var body := PackedVector2Array()
	var segs := 12
	for i in range(segs + 1):
		var a := PI * float(i) / float(segs)
		body.append(Vector2(c.x + cos(a) * rx, c.y + sin(a) * ry))
	for i in range(segs, -1, -1):
		var a := PI * float(i) / float(segs)
		body.append(Vector2(c.x + cos(a) * rx, c.y - lift + sin(a) * ry))
	draw_poly(canvas, body, shade(base, -0.14), k, 1.6)
	# Subtle darker right side shade strip
	var rside := PackedVector2Array([
		Vector2(c.x, c.y + ry),
		Vector2(c.x + rx, c.y),
		Vector2(c.x + rx, c.y - lift),
		Vector2(c.x, c.y - lift + ry),
	])
	canvas.draw_colored_polygon(rside, Color(0.0, 0.0, 0.0, 0.16))
	draw_ellipse(canvas, c.x, c.y - lift, rx, ry, shade(base, 0.12), k, 1.6, 16)


static func draw_dome(canvas: Object, k: float, sx: float, sy: float, r: float, color: Color) -> void:
	var pts := PackedVector2Array([
		Vector2(sx - r, sy),
		Vector2(sx - r * 1.05, sy - r * 0.65),
		Vector2(sx - r * 0.65, sy - r * 1.15),
		Vector2(sx - r * 0.18, sy - r * 1.45),
		Vector2(sx, sy - r * 1.75),
		Vector2(sx + r * 0.18, sy - r * 1.45),
		Vector2(sx + r * 0.65, sy - r * 1.15),
		Vector2(sx + r * 1.05, sy - r * 0.65),
		Vector2(sx + r, sy),
	])
	draw_poly(canvas, pts, color, k, 1.8)
	var hi := PackedVector2Array([
		Vector2(sx - r * 0.65, sy - r * 0.15),
		Vector2(sx - r * 0.72, sy - r * 0.65),
		Vector2(sx - r * 0.25, sy - r * 1.15),
		Vector2(sx - r * 0.15, sy - r * 0.2),
	])
	canvas.draw_colored_polygon(hi, Color(1.0, 1.0, 1.0, 0.18))
	var fr := maxf(1.5, r * 0.14)
	canvas.draw_circle(Vector2(sx, sy - r * 1.85), fr, HX_ffd34d)
	canvas.draw_arc(Vector2(sx, sy - r * 1.85), fr, 0.0, TAU, 12, INK, _outline_w(k, 1.2))


static func draw_flag(canvas: Object, k: float, sx: float, sy: float, length: float, time: float, color: Color = HX_ff8a1f) -> void:
	canvas.draw_line(Vector2(sx, sy), Vector2(sx, sy - length), INK, _outline_w(k, 2.0))
	var wv := sin(time * 5.0) * 2.5 * k
	var pts := PackedVector2Array([
		Vector2(sx, sy - length),
		Vector2(sx + 9.0 * k, sy - length + 2.0 * k + wv),
		Vector2(sx + 17.0 * k, sy - length + 5.0 * k),
		Vector2(sx + 9.0 * k, sy - length + 7.0 * k - wv),
		Vector2(sx, sy - length + 11.0 * k),
	])
	draw_poly(canvas, pts, color, k, 1.3)


static func draw_hp_bar(canvas: Object, k: float, sx: float, sy: float, frac: float, wide: float, color: Color = HX_6ee05a) -> void:
	var w := wide * k
	var h := 6.0 * k
	draw_round_rect(canvas, sx - w * 0.5 - 1.5 * k, sy - 1.5 * k, w + 3.0 * k, h + 3.0 * k, 3.0 * k, INK)
	canvas.draw_rect(Rect2(sx - w * 0.5, sy, w, h), Color(1.0, 1.0, 1.0, 0.18), true)
	var fc := color if frac > 0.5 else (HX_f2c23a if frac > 0.25 else HX_f0533a)
	var fw := w * clampf(frac, 0.0, 1.0)
	if fw > 0.0:
		canvas.draw_rect(Rect2(sx - w * 0.5, sy, fw, h), fc, true)
		canvas.draw_rect(Rect2(sx - w * 0.5, sy, fw, h * 0.4), Color(1.0, 1.0, 1.0, 0.35), true)


# --- Ground & Rim Props -------------------------------------------------------------------------

## Drawn into the cached ground layer, so it is static: one triangle array and two line batches.
static func draw_ground(canvas: Object, cam: Dictionary, _time: float, fortress_apron: Dictionary, terrain: Array = [], lanka: bool = false) -> void:
	var g := RaidModel.GRID
	var col_apron_a := Color("#d6a85c") if lanka else HX_c9a46a
	var col_apron_b := Color("#cc9d50") if lanka else HX_c29c62
	var col_grass_a := Color("#3f7d4d") if lanka else HX_7cbf4f
	var col_grass_b := Color("#377045") if lanka else HX_74b649
	var tris := PackedVector2Array()
	var cols := PackedColorArray()
	var none := PackedVector2Array()
	for x in range(g):
		for y in range(g):
			var apron := fortress_apron.has(y * g + x)
			var even := (x + y) % 2 == 0
			var col := (col_apron_a if even else col_apron_b) if apron else (col_grass_a if even else col_grass_b)
			_quad_batch(tris, cols, none, iso(cam, float(x), float(y)), iso(cam, float(x + 1), float(y)),
				iso(cam, float(x + 1), float(y + 1)), iso(cam, float(x), float(y + 1)), col, false)
	flush_batch(canvas, tris, cols, PackedVector2Array(), 1.0)
	if not terrain.is_empty():
		draw_terrain(canvas, cam, terrain)
	var top := iso(cam, 0.0, 0.0)
	var right := iso(cam, float(g), 0.0)
	var bottom := iso(cam, float(g), float(g))
	var left := iso(cam, 0.0, float(g))
	var k := float(cam["k"])
	canvas.draw_polyline(PackedVector2Array([top, right, bottom, left, top]), Color(40.0 / 255.0, 70.0 / 255.0, 25.0 / 255.0, 0.55), 4.0 * k)
	var tufts := PackedVector2Array()
	for i in range(90):
		var tx := float((i * 7919) % 997) / 997.0 * float(g)
		var ty := float((i * 104729) % 991) / 991.0 * float(g)
		if fortress_apron.has(int(floor(ty)) * g + int(floor(tx))):
			continue
		var p := iso(cam, tx, ty)
		tufts.append_array(PackedVector2Array([
			Vector2(p.x - 3.0 * k, p.y), Vector2(p.x - 4.0 * k, p.y - 5.0 * k),
			p, Vector2(p.x, p.y - 7.0 * k),
			Vector2(p.x + 3.0 * k, p.y), Vector2(p.x + 4.0 * k, p.y - 5.0 * k),
		]))
	canvas.draw_multiline(tufts, Color(60.0 / 255.0, 120.0 / 255.0, 40.0 / 255.0, 0.8), maxf(1.0, 1.4 * k))


## Height of the banked slope, in tile-heights.
const SLOPE_LIFT := 0.55
## How high a timber causeway's deck stands over the water, in tile-heights.
const BRIDGE_LIFT := 0.12


static func _terrain_at(terrain: Array, x: int, y: int) -> int:
	var g := RaidModel.GRID
	if x < 0 or y < 0 or x >= g or y >= g:
		return 0
	return int(terrain[y * g + x])


## Banked earthen slopes (dhalan), the moat (parikha), and timber causeways (setu). Slope tiles are a
## raised bank whose outer faces show bare earth; moat tiles are sunken water with a dark lip where the
## bank drops into it; bridge tiles sit as timber planks over moat water.
static func draw_terrain(canvas: Object, cam: Dictionary, terrain: Array) -> void:
	var g := RaidModel.GRID
	var k := float(cam["k"])
	var water_tris := PackedVector2Array()
	var water_cols := PackedColorArray()
	var none := PackedVector2Array()
	var lips := PackedVector2Array()
	var shimmer := PackedVector2Array()
	var pads: Array = []
	var bridges: Array = []
	for y in range(g):
		for x in range(g):
			var tk := _terrain_at(terrain, x, y)
			var is_bridge := tk == RaidModel.TERRAIN_BRIDGE
			if tk != RaidModel.TERRAIN_MOAT and not is_bridge:
				continue
			var n := iso(cam, float(x), float(y))
			var e := iso(cam, float(x + 1), float(y))
			var s := iso(cam, float(x + 1), float(y + 1))
			var w := iso(cam, float(x), float(y + 1))
			_quad_batch(water_tris, water_cols, none, n, e, s, w, HX_2f7fb3 if (x + y) % 2 == 0 else HX_3588bb, false)
			if is_bridge:
				bridges.append(Vector2i(x, y))
				continue
			if _terrain_at(terrain, x, y - 1) != RaidModel.TERRAIN_MOAT:
				lips.append_array(PackedVector2Array([n, e]))
			if _terrain_at(terrain, x - 1, y) != RaidModel.TERRAIN_MOAT:
				lips.append_array(PackedVector2Array([w, n]))
			var c := iso(cam, float(x) + 0.5, float(y) + 0.5)
			var off := sin(float(x) * 0.9 + float(y) * 1.3) * 2.0 * k
			shimmer.append_array(PackedVector2Array([Vector2(c.x - 7.0 * k + off, c.y), Vector2(c.x + 3.0 * k + off, c.y)]))
			if (x * 7 + y * 13) % 9 == 0:
				pads.append(c)
	flush_batch(canvas, water_tris, water_cols, PackedVector2Array(), 1.0)
	if lips.size() >= 2:
		canvas.draw_multiline(lips, Color(30.0 / 255.0, 40.0 / 255.0, 35.0 / 255.0, 0.55), maxf(1.0, 3.0 * k))
	if shimmer.size() >= 2:
		canvas.draw_multiline(shimmer, Color(220.0 / 255.0, 245.0 / 255.0, 1.0, 0.35), maxf(1.0, 1.4 * k))
	for c in pads:
		var pc: Vector2 = c
		draw_ellipse(canvas, pc.x + 6.0 * k, pc.y + 2.0 * k, 4.0 * k, 2.0 * k, HX_4f9e4a)
		canvas.draw_circle(Vector2(pc.x + 6.0 * k, pc.y + 1.0 * k), 1.6 * k, HX_f4a6c4)
	for br in bridges:
		var bp: Vector2i = br
		draw_bridge_tile(canvas, cam, bp.x, bp.y)
	var tris := PackedVector2Array()
	var cols := PackedColorArray()
	var lift := SLOPE_LIFT
	var slope_lines := PackedVector2Array()
	for d in range(g * 2 - 1):
		for x in range(g):
			var y := d - x
			if y < 0 or y >= g or _terrain_at(terrain, x, y) != RaidModel.TERRAIN_SLOPE:
				continue
			var n := iso(cam, float(x), float(y), lift)
			var e := iso(cam, float(x + 1), float(y), lift)
			var s := iso(cam, float(x + 1), float(y + 1), lift)
			var w := iso(cam, float(x), float(y + 1), lift)
			var s0 := iso(cam, float(x + 1), float(y + 1))
			var e0 := iso(cam, float(x + 1), float(y))
			var w0 := iso(cam, float(x), float(y + 1))
			if _terrain_at(terrain, x, y + 1) != RaidModel.TERRAIN_SLOPE:
				_quad_batch(tris, cols, none, w, s, s0, w0, HX_a9814f, false)
			if _terrain_at(terrain, x + 1, y) != RaidModel.TERRAIN_SLOPE:
				_quad_batch(tris, cols, none, s, e, e0, s0, HX_8d6a3f, false)
			_quad_batch(tris, cols, none, n, e, s, w, HX_b4a862 if (x + y) % 2 == 0 else HX_ab9f5a, false)
			for i in range(1, 3):
				var f := float(i) / 3.0
				slope_lines.append_array(PackedVector2Array([n.lerp(w, f), e.lerp(s, f)]))
	flush_batch(canvas, tris, cols, PackedVector2Array(), 1.0)
	if slope_lines.size() >= 2:
		canvas.draw_multiline(slope_lines, Color(95.0 / 255.0, 80.0 / 255.0, 35.0 / 255.0, 0.4), maxf(1.0, 1.1 * k))


## One tile of timber causeway: two beams under a deck of four planks.
static func draw_bridge_tile(canvas: Object, cam: Dictionary, x: int, y: int) -> void:
	var k := float(cam["k"])
	var fx := float(x)
	var fy := float(y)
	var ow := maxf(0.8, 1.1 * k)
	var stroke_col := Color(52.0 / 255.0, 30.0 / 255.0, 14.0 / 255.0, 0.8)
	var strip := func(x0: float, y0: float, x1: float, y1: float, z: float, fill: Color) -> void:
		var pts := PackedVector2Array([
			iso(cam, x0, y0, z),
			iso(cam, x1, y0, z),
			iso(cam, x1, y1, z),
			iso(cam, x0, y1, z),
		])
		canvas.draw_colored_polygon(pts, fill)
		var loop := PackedVector2Array(pts)
		loop.append(pts[0])
		canvas.draw_polyline(loop, stroke_col, ow)
	strip.call(fx, fy + 0.12, fx + 1.0, fy + 0.26, 0.0, HX_5a3519)
	strip.call(fx, fy + 0.74, fx + 1.0, fy + 0.88, 0.0, HX_5a3519)
	for i in range(4):
		var tone := (i + x + y * 2) % 3
		var col := HX_b98548 if tone == 0 else (HX_a87439 if tone == 1 else HX_c49256)
		strip.call(fx + float(i) * 0.25 + 0.015, fy + 0.02, fx + float(i) * 0.25 + 0.235, fy + 0.98, BRIDGE_LIFT, col)


## Aqua sheen and border over a causeway tile that Setu-Varuna has made fireproof.
static func draw_bridge_blessing(canvas: Object, cam: Dictionary, x: int, y: int, time: float) -> void:
	var k := float(cam["k"])
	var fx := float(x)
	var fy := float(y)
	var a := 0.05
	var pts := PackedVector2Array([
		iso(cam, fx + a, fy + a, BRIDGE_LIFT),
		iso(cam, fx + 1.0 - a, fy + a, BRIDGE_LIFT),
		iso(cam, fx + 1.0 - a, fy + 1.0 - a, BRIDGE_LIFT),
		iso(cam, fx + a, fy + 1.0 - a, BRIDGE_LIFT),
	])
	canvas.draw_colored_polygon(pts, Color(92.0 / 255.0, 214.0 / 255.0, 210.0 / 255.0, 0.16))
	var loop := PackedVector2Array(pts)
	loop.append(pts[0])
	var stroke_a := 0.5 + 0.12 * sin(time * 2.2 + fx * 0.9 + fy * 1.3)
	canvas.draw_polyline(loop, Color(130.0 / 255.0, 235.0 / 255.0, 235.0 / 255.0, stroke_a), maxf(1.0, 1.5 * k))


## Flickering flames over a burning causeway tile; `left` is its share of burn time remaining (1 = just lit).
static func draw_bridge_flames(canvas: Object, cam: Dictionary, x: int, y: int, time: float, left: float) -> void:
	var k := float(cam["k"])
	var fx := float(x)
	var fy := float(y)
	var n := iso(cam, fx, fy, BRIDGE_LIFT)
	var e := iso(cam, fx + 1.0, fy, BRIDGE_LIFT)
	var s := iso(cam, fx + 1.0, fy + 1.0, BRIDGE_LIFT)
	var w := iso(cam, fx, fy + 1.0, BRIDGE_LIFT)
	# The timber chars as its time runs out.
	canvas.draw_colored_polygon(
		PackedVector2Array([n, e, s, w]),
		Color(30.0 / 255.0, 12.0 / 255.0, 6.0 / 255.0, 0.15 + 0.5 * (1.0 - clampf(left, 0.0, 1.0)))
	)
	var spots := [[0.3, 0.3], [0.72, 0.4], [0.45, 0.75]]
	var outer_col := Color(1.0, 106.0 / 255.0, 28.0 / 255.0, 0.85)
	var inner_col := Color(1.0, 214.0 / 255.0, 92.0 / 255.0, 0.95)
	for i in range(spots.size()):
		var sp: Array = spots[i]
		var p := iso(cam, fx + float(sp[0]), fy + float(sp[1]), BRIDGE_LIFT)
		var ph := time * 11.0 + fx * 2.3 + fy * 3.7 + float(i) * 2.1
		var tall := (11.0 + 3.5 * sin(ph)) * k
		var lean := sin(ph * 0.7) * 2.2 * k
		for layer in [[1.0, outer_col], [0.55, inner_col]]:
			var sz := float(layer[0])
			var fill: Color = layer[1]
			var r := 4.0 * k * sz
			var tip := Vector2(p.x + lean * sz, p.y - tall * sz)
			var pts := PackedVector2Array([
				Vector2(p.x - r, p.y),
				Vector2(p.x - r * 0.85, p.y - tall * sz * 0.45),
				tip,
				Vector2(p.x + r * 0.85, p.y - tall * sz * 0.45),
				Vector2(p.x + r, p.y),
				Vector2(p.x, p.y + r * 0.6),
			])
			canvas.draw_colored_polygon(pts, fill)


## Trees, rocks and thatched village huts round the rim of the field; drawn with depth-sorted entities.
static func rim_props() -> Array:
	var out: Array = []
	var g := float(RaidModel.GRID)
	for i in range(30):
		var side := i % 4
		var t := float((i * 37) % 23) + 0.5
		var d := float((i * 13) % 2) * 0.9 + 0.5
		var x := t if side == 0 else (g - d if side == 1 else (t if side == 2 else d))
		var y := d if side == 0 else (t if side == 1 else (g - d if side == 2 else t))
		var kind := "hut" if i % 7 == 1 else ("rock" if i % 5 == 0 else ("palm" if i % 3 == 0 else "tree"))
		out.append({"x": x, "y": y, "kind": kind, "s": 0.85 + float((i * 17) % 10) / 25.0})
	return out


static func draw_prop(canvas: Object, cam: Dictionary, p: Dictionary, time: float) -> void:
	var g := iso(cam, float(p["x"]), float(p["y"]))
	var k := float(cam["k"]) * float(p["s"])
	draw_ellipse(canvas, g.x, g.y, 14.0 * k, 6.0 * k, Color(20.0 / 255.0, 40.0 / 255.0, 10.0 / 255.0, 0.28), k, 0.0, 14)
	if p["kind"] == "hut":
		var rx := 11.0 * k
		var ry := 5.0 * k
		var wall_h := 11.0 * k
		var body := PackedVector2Array([
			Vector2(g.x - rx, g.y),
			Vector2(g.x - rx * 0.6, g.y + ry * 0.8),
			Vector2(g.x, g.y + ry),
			Vector2(g.x + rx * 0.6, g.y + ry * 0.8),
			Vector2(g.x + rx, g.y),
			Vector2(g.x + rx, g.y - wall_h),
			Vector2(g.x - rx, g.y - wall_h),
		])
		draw_poly(canvas, body, HX_d9be8e, k, 1.5)
		canvas.draw_rect(Rect2(g.x, g.y - wall_h, rx, wall_h + ry * 0.5), Color(70.0 / 255.0, 45.0 / 255.0, 20.0 / 255.0, 0.18), true)
		draw_arch_niche(canvas, k, g.x - 2.0 * k, g.y + 1.5 * k, 5.5 * k, 8.0 * k, HX_4a2a16)
		draw_poly(canvas, PackedVector2Array([
			Vector2(g.x - 15.0 * k, g.y - wall_h + 2.0 * k),
			Vector2(g.x - 8.0 * k, g.y - wall_h - 8.0 * k),
			Vector2(g.x, g.y - wall_h - 16.0 * k),
			Vector2(g.x + 8.0 * k, g.y - wall_h - 8.0 * k),
			Vector2(g.x + 15.0 * k, g.y - wall_h + 2.0 * k),
			Vector2(g.x, g.y - wall_h + 5.5 * k),
		]), HX_d8ae4e, k, 1.7)
		var ribs := PackedVector2Array()
		for i in range(-2, 3):
			ribs.append(Vector2(g.x + float(i) * 5.0 * k, g.y - wall_h + 3.0 * k))
			ribs.append(Vector2(g.x + float(i) * 1.1 * k, g.y - wall_h - 13.0 * k))
		canvas.draw_multiline(ribs, Color(130.0 / 255.0, 88.0 / 255.0, 25.0 / 255.0, 0.55), maxf(1.0, 1.1 * k))
		canvas.draw_circle(Vector2(g.x, g.y - wall_h - 16.0 * k), 2.2 * k, HX_b58932)
		canvas.draw_arc(Vector2(g.x, g.y - wall_h - 16.0 * k), 2.2 * k, 0.0, TAU, 10, INK, _outline_w(k, 1.1))
		return
	if p["kind"] == "rock":
		draw_poly(canvas, PackedVector2Array([
			Vector2(g.x - 12.0 * k, g.y),
			Vector2(g.x - 9.0 * k, g.y - 9.0 * k),
			Vector2(g.x + 2.0 * k, g.y - 13.0 * k),
			Vector2(g.x + 11.0 * k, g.y - 6.0 * k),
			Vector2(g.x + 12.0 * k, g.y),
		]), HX_9c9a92, k, 1.8)
		draw_poly(canvas, PackedVector2Array([
			Vector2(g.x - 7.0 * k, g.y - 8.0 * k),
			Vector2(g.x + 2.0 * k, g.y - 11.0 * k),
			Vector2(g.x + 1.0 * k, g.y - 5.0 * k),
		]), HX_c2c0b8)
		return
	var sway := sin(time * 1.3 + float(p["x"])) * 1.5 * k
	draw_round_rect(canvas, g.x - 3.0 * k, g.y - 16.0 * k, 6.0 * k, 16.0 * k, 2.0 * k, HX_7a4b25, k, 1.6)
	if p["kind"] == "palm":
		for i in range(5):
			var a := -PI * 0.5 + float(i - 2) * 0.62
			var p0 := Vector2(g.x + sway, g.y - 18.0 * k)
			var p1 := Vector2(g.x + sway + cos(a) * 14.0 * k, g.y - 26.0 * k + sin(a) * 6.0 * k)
			var p2 := Vector2(g.x + sway + cos(a) * 22.0 * k, g.y - 14.0 * k + sin(a) * 8.0 * k)
			draw_quad_curve(canvas, p0, p1, p2, INK, _outline_w(k, 5.0), 7)
			draw_quad_curve(canvas, p0, p1, p2, HX_4f9a38, _outline_w(k, 3.0), 7)
		return
	for clump in [[-7.0, -22.0, 10.0, HX_3f8f33], [7.0, -23.0, 10.0, HX_3f8f33], [0.0, -31.0, 11.0, HX_52a640], [-2.0, -24.0, 8.0, HX_5fb84a]]:
		var pos := Vector2(g.x + float(clump[0]) * k + sway, g.y + float(clump[1]) * k)
		var rad := float(clump[2]) * k
		canvas.draw_circle(pos, rad, clump[3])
		canvas.draw_arc(pos, rad, 0.0, TAU, 16, INK, _outline_w(k, 1.6))
	canvas.draw_circle(Vector2(g.x - 3.0 * k + sway, g.y - 34.0 * k), 4.0 * k, Color(1.0, 1.0, 1.0, 0.25))


# --- Buildings ----------------------------------------------------------------------------------

static func draw_wall(canvas: Object, cam: Dictionary, b: Dictionary, join_e: bool, join_s: bool) -> void:
	var flash := float(b["hitFlash"]) > 0.3
	var stone := HX_fff3d6 if flash else HX_d4b98c
	var cap := HX_fff8e8 if flash else HX_e5cda0
	var inset := 0.18
	var bx := float(b["x"])
	var by := float(b["y"])
	var k := float(cam["k"])
	var tris := PackedVector2Array()
	var cols := PackedColorArray()
	var lines := PackedVector2Array()
	if join_e:
		iso_tapered_box_batch(tris, cols, lines, cam, bx + 0.48, by + inset, 1.04, 1.0 - inset * 2.0, 0.84, stone, 0.0, 0.05)
	if join_s:
		iso_tapered_box_batch(tris, cols, lines, cam, bx + inset, by + 0.48, 1.0 - inset * 2.0, 1.04, 0.84, stone, 0.0, 0.05)
	flush_batch(canvas, tris, cols, lines, k, 1.5)
	tris.clear()
	cols.clear()
	lines.clear()
	iso_tapered_box_batch(tris, cols, lines, cam, bx + 0.12, by + 0.12, 0.76, 0.76, 1.0, stone, 0.0, 0.07)
	flush_batch(canvas, tris, cols, lines, k, 1.5)
	var m1 := iso(cam, bx + 0.36, by + 0.66, 1.0)
	var m2 := iso(cam, bx + 0.66, by + 0.36, 1.0)
	draw_kangura(canvas, k, m1.x, m1.y, 7.5 * k, 7.5 * k, cap)
	draw_kangura(canvas, k, m2.x, m2.y, 7.5 * k, 7.5 * k, cap)
	var hp := float(b["hp"])
	var max_hp := float(b["maxHp"])
	if hp < max_hp * 0.66:
		var cw := (2.1 if hp < max_hp * 0.33 else 1.4) * k
		var crack_col := Color("#3a2414")
		var c_top := iso(cam, bx + 0.42, by + 0.86, 0.88)
		var c_mid := iso(cam, bx + 0.56, by + 0.86, 0.52)
		var c_bot := iso(cam, bx + 0.46, by + 0.86, 0.16)
		canvas.draw_polyline(PackedVector2Array([c_top, c_mid, c_bot]), crack_col, maxf(1.0, cw))
		if hp < max_hp * 0.33:
			var r_top := iso(cam, bx + 0.86, by + 0.38, 0.84)
			var r_mid := iso(cam, bx + 0.86, by + 0.56, 0.45)
			var r_bot := iso(cam, bx + 0.86, by + 0.46, 0.14)
			canvas.draw_polyline(PackedVector2Array([r_top, r_mid, r_bot]), crack_col, maxf(1.0, cw))


## Kantaka Dwar: an arched sandstone gateway between two piers, with a spiked teak door.
static func draw_kantaka(canvas: Object, cam: Dictionary, b: Dictionary, join_e: bool, join_s: bool) -> void:
	var flash := float(b["hitFlash"]) > 0.3
	var stone := HX_fff3d6 if flash else HX_cfa974
	var cap := HX_fff8e8 if flash else HX_e4c592
	var wood := HX_ffe2b8 if flash else HX_663b1e
	var inset := 0.18
	var bx := float(b["x"])
	var by := float(b["y"])
	var k := float(cam["k"])
	var tris := PackedVector2Array()
	var cols := PackedColorArray()
	var lines := PackedVector2Array()
	if join_e:
		iso_tapered_box_batch(tris, cols, lines, cam, bx + 0.48, by + inset, 1.04, 1.0 - inset * 2.0, 0.84, stone, 0.0, 0.05)
	if join_s:
		iso_tapered_box_batch(tris, cols, lines, cam, bx + inset, by + 0.48, 1.0 - inset * 2.0, 1.04, 0.84, stone, 0.0, 0.05)
	flush_batch(canvas, tris, cols, lines, k, 1.5)
	tris.clear()
	cols.clear()
	lines.clear()
	# Flanking stone gate piers + recessed teak door
	iso_tapered_box_batch(tris, cols, lines, cam, bx + 0.04, by + 0.06, 0.3, 0.34, 1.32, stone, 0.0, 0.03)
	iso_tapered_box_batch(tris, cols, lines, cam, bx + 0.66, by + 0.6, 0.3, 0.34, 1.32, stone, 0.0, 0.03)
	iso_box_batch(tris, cols, lines, cam, bx + 0.18, by + 0.18, 0.64, 0.64, 1.08, wood)
	flush_batch(canvas, tris, cols, lines, k, 1.5)
	# Iron bands and spikes on both visible door faces
	var bands := PackedVector2Array()
	var faces := [[bx + 0.18, by + 0.82, bx + 0.82, by + 0.82], [bx + 0.82, by + 0.82, bx + 0.82, by + 0.18]]
	for f in faces:
		for z in [0.32, 0.78]:
			var p := iso(cam, float(f[0]), float(f[1]), float(z))
			var q := iso(cam, float(f[2]), float(f[3]), float(z))
			bands.append_array(PackedVector2Array([p, q]))
			for i in range(1, 4):
				var sp := p.lerp(q, float(i) / 4.0)
				draw_poly(canvas, PackedVector2Array([
					Vector2(sp.x - 1.6 * k, sp.y), Vector2(sp.x, sp.y + 4.5 * k), Vector2(sp.x + 1.6 * k, sp.y)
				]), HX_d4dae2, k, 0.8)
	canvas.draw_multiline(bands, HX_3b3a3f, maxf(1.0, 1.6 * k))
	# Arched sandstone lintel header bridging the piers
	tris.clear()
	cols.clear()
	lines.clear()
	iso_box_batch(tris, cols, lines, cam, bx + 0.06, by + 0.06, 0.88, 0.88, 0.24, cap, 1.08)
	flush_batch(canvas, tris, cols, lines, k, 1.5)
	for ap in [iso(cam, bx + 0.5, by + 0.82, 0.96), iso(cam, bx + 0.82, by + 0.5, 0.96)]:
		draw_quad_curve(canvas, Vector2(ap.x - 6.0 * k, ap.y + 2.0 * k), Vector2(ap.x, ap.y - 5.0 * k), Vector2(ap.x + 6.0 * k, ap.y + 2.0 * k), HX_d4a440, maxf(1.2, 2.0 * k), 6)
	var p1 := iso(cam, bx + 0.19, by + 0.23, 1.32)
	var p2 := iso(cam, bx + 0.81, by + 0.77, 1.32)
	draw_kangura(canvas, k, p1.x, p1.y, 6.2 * k, 6.0 * k, cap)
	draw_kangura(canvas, k, p2.x, p2.y, 6.2 * k, 6.0 * k, cap)
	var top := iso(cam, bx + 0.5, by + 0.5, 1.32)
	draw_kalasha(canvas, k, top.x, top.y, 0.85 * k)


static func draw_rubble(canvas: Object, cam: Dictionary, b: Dictionary) -> void:
	var bx := float(b["x"])
	var by := float(b["y"])
	var sz := float(b["size"])
	var c := iso(cam, bx + sz * 0.5, by + sz * 0.5)
	draw_ellipse(canvas, c.x, c.y, sz * float(cam["tw"]) * 0.36, sz * float(cam["th"]) * 0.36, Color(50.0 / 255.0, 35.0 / 255.0, 25.0 / 255.0, 0.38))
	var bid := int(b["id"])
	var n := 2 if b["def"]["role"] == "wall" else 3 + int(b["size"]) * 2
	for i in range(n):
		var a := float((bid * 31 + i * 97) % 360) * (PI / 180.0)
		var r := float((bid * 13 + i * 53) % 100) / 100.0 * sz * 0.32
		var s := 0.16 + float((bid + i * 7) % 5) * 0.05
		iso_box(canvas, cam, bx + sz * 0.5 + cos(a) * r - s * 0.5, by + sz * 0.5 + sin(a) * r - s * 0.5, s, s, s * 1.4, HX_9b8a74 if i % 3 == 0 else HX_c3a77c)


static func draw_building(canvas: Object, cam: Dictionary, b: Dictionary, time: float, base_xf: Transform2D) -> void:
	if b["destroyed"]:
		draw_rubble(canvas, cam, b)
		return
	var k := float(cam["k"])
	var bx := float(b["x"])
	var by := float(b["y"])
	var sz := float(b["size"])
	var cx := bx + sz * 0.5
	var cy := by + sz * 0.5
	var base := iso(cam, cx, cy)
	var hf := float(b["hitFlash"])
	var wob := 1.0 - sin(hf * PI) * 0.05 if hf > 0.0 else 1.0
	var b_xf := base_xf * Transform2D(0.0, base) * Transform2D(0.0, Vector2(1.0 + (1.0 - wob) * 0.6, wob), 0.0, Vector2.ZERO) * Transform2D(0.0, -base)
	canvas.draw_set_transform_matrix(b_xf)

	# Ground shadow
	draw_ellipse(canvas, base.x + 4.0 * k, base.y + 2.0 * k, sz * float(cam["tw"]) * 0.42, sz * float(cam["th"]) * 0.42, Color(30.0 / 255.0, 20.0 / 255.0, 10.0 / 255.0, 0.25))

	var flash := hf > 0.4
	var sand := HX_fff0d0 if flash else HX_e6c48a
	var kind: String = b["kind"]
	match kind:
		"rajmahal":
			var tris := PackedVector2Array()
			var cols := PackedColorArray()
			var lines := PackedVector2Array()
			iso_box_batch(tris, cols, lines, cam, bx + 0.12, by + 0.12, sz - 0.24, sz - 0.24, 0.4, sand)
			iso_box_batch(tris, cols, lines, cam, bx + 0.35, by + 0.35, sz - 0.7, sz - 0.7, 1.25, HX_fff6e6 if flash else HX_f2dcb4, 0.4)
			flush_batch(canvas, tris, cols, lines, k)
			# Arched Torana entrance
			var ent := iso(cam, bx + sz * 0.5, by + sz - 0.35, 0.42)
			draw_arch_niche(canvas, k, ent.x, ent.y, 13.0 * k, 16.0 * k, HX_4f2214, HX_ffd24a)
			draw_quad_curve(canvas, Vector2(ent.x - 9.0 * k, ent.y - 14.0 * k), Vector2(ent.x, ent.y - 22.0 * k), Vector2(ent.x + 9.0 * k, ent.y - 14.0 * k), HX_c94326, _outline_w(k, 2.8), 6)
			# Jharokha projecting balconies
			for jp in [
				iso(cam, bx + 1.0, by + sz - 0.32, 1.05),
				iso(cam, bx + sz - 1.0, by + sz - 0.32, 1.05),
				iso(cam, bx + sz - 0.32, by + 1.2, 1.05),
				iso(cam, bx + sz - 0.32, by + sz - 1.2, 1.05),
			]:
				var jr := Rect2(jp.x - 5.5 * k, jp.y + 1.0 * k, 11.0 * k, 3.5 * k)
				canvas.draw_rect(jr, HX_d9b072, true)
				canvas.draw_rect(jr, INK, false, _outline_w(k, 1.1))
				draw_arch_niche(canvas, k, jp.x, jp.y + 1.0 * k, 7.5 * k, 8.5 * k, HX_5e2b18)
				draw_poly(canvas, PackedVector2Array([
					Vector2(jp.x - 6.5 * k, jp.y - 7.0 * k),
					Vector2(jp.x, jp.y - 10.5 * k),
					Vector2(jp.x + 6.5 * k, jp.y - 7.0 * k),
				]), HX_c95a32, k, 1.0)
			# Storey 2 (setback upper pavilion)
			tris.clear()
			cols.clear()
			lines.clear()
			iso_box_batch(tris, cols, lines, cam, bx + 0.95, by + 0.95, sz - 1.9, sz - 1.9, 1.0, HX_fffaf0 if flash else HX_f7e7c6, 1.65)
			flush_batch(canvas, tris, cols, lines, k)
			for i in range(3):
				var f := 0.24 + float(i) * 0.26
				var u_l := iso(cam, bx + 0.95 + (sz - 1.9) * f, by + sz - 0.95, 1.85)
				var u_r := iso(cam, bx + sz - 0.95, by + 0.95 + (sz - 1.9) * f, 1.85)
				draw_arch_niche(canvas, k, u_l.x, u_l.y, 4.8 * k, 7.0 * k, HX_5e2b18)
				draw_arch_niche(canvas, k, u_r.x, u_r.y, 4.8 * k, 7.0 * k, HX_5e2b18)
			# Corner chhatri kiosks + central dome + kalasha + flag
			var c_nw := iso(cam, bx + 0.55, by + 0.55, 1.65)
			var c_ne := iso(cam, bx + sz - 0.55, by + 0.55, 1.65)
			var c_sw := iso(cam, bx + 0.55, by + sz - 0.55, 1.65)
			var c_se := iso(cam, bx + sz - 0.55, by + sz - 0.55, 1.65)
			draw_chhatri(canvas, k, c_nw.x, c_nw.y, 6.2 * k, HX_e6732c)
			var top := iso(cam, cx, cy, 2.65)
			draw_ellipse(canvas, top.x, top.y + 1.0 * k, 18.0 * k, 7.0 * k, HX_d99b38, k, 1.4, 16)
			draw_dome(canvas, k, top.x, top.y, 18.0 * k, HX_f2a63a)
			draw_kalasha(canvas, k, top.x, top.y - 31.0 * k, 1.15 * k)
			draw_flag(canvas, k, top.x, top.y - 41.0 * k, 15.0 * k, time)
			draw_chhatri(canvas, k, c_ne.x, c_ne.y, 6.2 * k, HX_e6732c)
			draw_chhatri(canvas, k, c_sw.x, c_sw.y, 6.2 * k, HX_e6732c)
			draw_chhatri(canvas, k, c_se.x, c_se.y, 6.8 * k, HX_e6732c)

		"dhanush_burj", "sahasra_burj":
			iso_box(canvas, cam, bx + 0.3, by + 0.3, sz - 0.6, sz - 0.6, 0.35, sand)
			iso_cylinder(canvas, cam, cx, cy, 0.86, 2.55, HX_fff0d0 if flash else HX_d6af74, 0.35)
			# Arrow slits on the round bastion
			var rx_s := 0.84 * float(cam["tw"]) * 0.707
			var ry_s := 0.84 * float(cam["th"]) * 0.707
			var mid_b := iso(cam, cx, cy, 1.65)
			for a in [0.55, 1.57, 2.58]:
				var sx := mid_b.x + cos(float(a)) * rx_s
				var sy := mid_b.y + sin(float(a)) * ry_s
				canvas.draw_rect(Rect2(sx - 1.5 * k, sy - 7.0 * k, 3.0 * k, 13.0 * k), HX_3a2012, true)
				canvas.draw_rect(Rect2(sx - 3.2 * k, sy - 2.0 * k, 6.4 * k, 2.4 * k), HX_3a2012, true)
			# Flared parapet + kangura merlons
			iso_cylinder(canvas, cam, cx, cy, 1.02, 0.4, HX_fff0d0 if flash else HX_c79c5e, 2.9)
			var top := iso(cam, cx, cy, 3.3)
			for i in range(6):
				var a := (float(i) / 6.0) * TAU + 0.25
				if sin(a) < -0.15:
					continue
				var px := top.x + cos(a) * 0.96 * float(cam["tw"]) * 0.7
				var py := top.y + sin(a) * 0.96 * float(cam["th"]) * 0.7
				draw_kangura(canvas, k, px, py, 6.5 * k, 6.5 * k, HX_d8b47c)
			# Chhatri pillars behind the archer
			var can := iso(cam, cx, cy, 4.95)
			for dx in [-13.0, 13.0]:
				var pr := Rect2(top.x + float(dx) * k - 1.8 * k, can.y + 7.0 * k, 3.6 * k, top.y - (can.y + 7.0 * k) - 2.0 * k)
				canvas.draw_rect(pr, HX_e6c48a, true)
				canvas.draw_rect(pr, INK, false, _outline_w(k, 1.2))
			var aim := float(b["aim"])
			var face := 1 if (cos(aim) - sin(aim)) >= 0.0 else -1
			draw_archer(canvas, k * 0.95, top.x, top.y - 1.0 * k, face, minf(1.0, float(b["sinceShot"]) / 0.25), HX_c0392b, HX_ffd38a, false, 0.0, b_xf)
			canvas.draw_set_transform_matrix(b_xf)
			# Chhatri eaves + crimson dome + flag
			draw_poly(canvas, PackedVector2Array([
				Vector2(can.x - 19.0 * k, can.y + 10.0 * k),
				Vector2(can.x - 13.0 * k, can.y + 4.0 * k),
				Vector2(can.x + 13.0 * k, can.y + 4.0 * k),
				Vector2(can.x + 19.0 * k, can.y + 10.0 * k),
				Vector2(can.x, can.y + 13.5 * k),
			]), HX_f2c249, k, 1.4)
			draw_dome(canvas, k, can.x, can.y + 6.0 * k, 13.5 * k, HX_c93b26)
			draw_flag(canvas, k, can.x, can.y - 19.0 * k, 12.0 * k, time, HX_ffcf3a)

		"shataghni", "jwala_yantra":
			var tris := PackedVector2Array()
			var cols := PackedColorArray()
			var lines := PackedVector2Array()
			iso_box_batch(tris, cols, lines, cam, bx + 0.14, by + 0.14, sz - 0.28, sz - 0.28, 0.38, sand)
			iso_box_batch(tris, cols, lines, cam, bx + 0.34, by + 0.34, sz - 0.68, sz - 0.68, 0.44, HX_fff0d0 if flash else HX_c49c66, 0.38)
			for corner in [[0.34, 0.34], [sz - 0.72, 0.34], [0.34, sz - 0.72]]:
				iso_box_batch(tris, cols, lines, cam, bx + float(corner[0]), by + float(corner[1]), 0.38, 0.38, 0.34, HX_d4b078, 0.82)
			flush_batch(canvas, tris, cols, lines, k)
			for f in [0.32, 0.68]:
				var r_l := iso(cam, bx + 0.34 + (sz - 0.68) * float(f), by + sz - 0.34, 0.44)
				var r_r := iso(cam, bx + sz - 0.34, by + 0.34 + (sz - 0.68) * float(f), 0.44)
				draw_arch_niche(canvas, k, r_l.x, r_l.y, 5.0 * k, 5.5 * k, HX_7d5b34)
				draw_arch_niche(canvas, k, r_r.x, r_r.y, 5.0 * k, 5.5 * k, HX_7d5b34)
			iso_cylinder(canvas, cam, cx, cy, 0.84, 0.18, HX_fff0d0 if flash else HX_a88252, 0.82)
			var pivot := iso(cam, cx, cy, 1.05)
			var aim := float(b["aim"])
			var sdx := cos(aim) - sin(aim)
			var sdy := (cos(aim) + sin(aim)) * 0.5
			var ang := atan2(sdy, sdx)
			var ss := float(b["sinceShot"])
			var recoil := (1.0 - ss / 0.25) * 6.0 * k if ss < 0.25 else 0.0
			draw_round_rect(canvas, pivot.x - 12.0 * k, pivot.y - 4.0 * k, 24.0 * k, 9.0 * k, 3.0 * k, HX_7a4c24, k, 1.6)
			for wx in [-9.0, 9.0]:
				var wpos := Vector2(pivot.x + float(wx) * k, pivot.y + 5.0 * k)
				canvas.draw_circle(wpos, 5.2 * k, HX_5c3718)
				canvas.draw_arc(wpos, 5.2 * k, 0.0, TAU, 14, INK, _outline_w(k, 1.4))
				canvas.draw_circle(wpos, 1.8 * k, HX_c88a2c)
			var c_xf := b_xf * Transform2D(ang, Vector2(pivot.x, pivot.y - 4.0 * k)) * Transform2D(0.0, Vector2(-recoil, 0.0))
			canvas.draw_set_transform_matrix(c_xf)
			draw_round_rect(canvas, -9.0 * k, -5.8 * k, 31.0 * k, 11.6 * k, 5.0 * k, HX_c88a2c, k, 1.8)
			canvas.draw_rect(Rect2(-5.0 * k, -4.2 * k, 23.0 * k, 2.6 * k), HX_f0c060, true)
			var rings := PackedVector2Array([
				Vector2(-1.0 * k, -5.5 * k), Vector2(-1.0 * k, 5.5 * k),
				Vector2(8.0 * k, -5.5 * k), Vector2(8.0 * k, 5.5 * k),
				Vector2(16.0 * k, -5.5 * k), Vector2(16.0 * k, 5.5 * k),
			])
			canvas.draw_multiline(rings, HX_5a340c, _outline_w(k, 1.6))
			draw_ellipse(canvas, 22.0 * k, 0.0, 2.8 * k, 6.8 * k, HX_4d2f0c, k, 1.4, 12)
			if ss < 0.1:
				canvas.draw_circle(Vector2(29.0 * k, 0.0), 9.5 * k * (1.0 - ss * 6.0), Color(1.0, 220.0 / 255.0, 120.0 / 255.0, 0.92))
			canvas.draw_set_transform_matrix(b_xf)

		"agni_kund":
			var tris := PackedVector2Array()
			var cols := PackedColorArray()
			var lines := PackedVector2Array()
			iso_box_batch(tris, cols, lines, cam, bx + 0.14, by + 0.14, sz - 0.28, sz - 0.28, 0.34, HX_fff0d0 if flash else HX_9e7b5e)
			iso_box_batch(tris, cols, lines, cam, bx + 0.44, by + 0.44, sz - 0.88, sz - 0.88, 0.34, HX_fff0d0 if flash else HX_866348, 0.34)
			iso_box_batch(tris, cols, lines, cam, bx + 0.74, by + 0.74, sz - 1.48, sz - 1.48, 0.32, HX_fff0d0 if flash else HX_6e4e38, 0.68)
			flush_batch(canvas, tris, cols, lines, k)
			for corner in [[0.52, 0.52], [sz - 0.52, 0.52], [0.52, sz - 0.52], [sz - 0.52, sz - 0.52]]:
				var dp := iso(cam, bx + float(corner[0]), by + float(corner[1]), 0.68)
				canvas.draw_rect(Rect2(dp.x - 2.0 * k, dp.y - 5.0 * k, 4.0 * k, 5.0 * k), HX_c88a2c, true)
				canvas.draw_circle(Vector2(dp.x, dp.y - 6.0 * k), 2.3 * k, HX_ffb830)
			var f := iso(cam, cx, cy, 1.0)
			draw_ellipse(canvas, f.x, f.y, 14.0 * k, 6.5 * k, HX_3b1a0c, k, 1.3, 14)
			var ss := float(b["sinceShot"])
			var surge := 1.6 - ss if ss < 0.5 else 1.0
			for i in range(5):
				var ox := float(i - 2) * 5.6 * k
				var hgt := (15.0 + sin(time * 9.0 + float(i) * 1.7) * 4.0) * k * surge * (1.35 if i == 2 else 1.0)
				var tip_x := f.x + ox + sin(time * 7.0 + float(i)) * 2.0 * k
				draw_poly(canvas, PackedVector2Array([
					Vector2(f.x + ox - 5.0 * k, f.y),
					Vector2(f.x + ox - 3.5 * k, f.y - hgt * 0.55),
					Vector2(tip_x, f.y - hgt),
					Vector2(f.x + ox + 3.5 * k, f.y - hgt * 0.55),
					Vector2(f.x + ox + 5.0 * k, f.y),
				]), HX_ffb12e if i % 2 == 1 else HX_ff6a1f)
			draw_ellipse(canvas, f.x, f.y - 2.5 * k, 10.0 * k, 4.0 * k, Color(1.0, 245.0 / 255.0, 170.0 / 255.0, 0.92), k, 0.0, 12)

		"kosha":
			var tris := PackedVector2Array()
			var cols := PackedColorArray()
			var lines := PackedVector2Array()
			iso_box_batch(tris, cols, lines, cam, bx + 0.2, by + 0.2, sz - 0.4, sz - 0.4, 0.26, sand)
			iso_box_batch(tris, cols, lines, cam, bx + 0.38, by + 0.38, sz - 0.76, sz - 0.76, 1.15, HX_fff3dc if flash else HX_d9a252, 0.26)
			flush_batch(canvas, tris, cols, lines, k)
			var door := iso(cam, bx + sz * 0.5, by + sz - 0.38, 0.28)
			draw_arch_niche(canvas, k, door.x, door.y, 11.0 * k, 14.0 * k, HX_4a2210, HX_ffd24a)
			var top := iso(cam, cx, cy, 1.41)
			draw_dome(canvas, k, top.x, top.y + 3.0 * k, 15.5 * k, HX_2f9c92)
			var left := float(b["goldLeft"]) / maxf(1.0, float(b.get("goldMax", 1.0)))
			var coins := int(ceil(left * 5.0))
			for cp in [iso(cam, bx + sz - 0.28, by + sz * 0.35, 0.14), iso(cam, bx + sz - 0.28, by + sz * 0.76, 0.14)]:
				draw_round_rect(canvas, cp.x - 7.0 * k, cp.y - 5.0 * k, 14.0 * k, 8.0 * k, 2.0 * k, HX_6e3f1d, k, 1.2)
				canvas.draw_rect(Rect2(cp.x - 1.5 * k, cp.y - 5.0 * k, 3.0 * k, 8.0 * k), HX_d4a440, true)
				for i in range(coins):
					var cxo := (float(i) - float(coins - 1) * 0.5) * 2.6 * k
					var cyo := -5.5 * k - float(i % 2) * 2.2 * k
					draw_ellipse(canvas, cp.x + cxo, cp.y + cyo, 3.2 * k, 2.0 * k, HX_ffd24a, k, 0.9, 10)

		"anna":
			iso_box(canvas, cam, bx + 0.18, by + 0.18, sz - 0.36, sz - 0.36, 0.26, sand)
			for bin in [[cx - 0.2, cy - 0.2, 0.62, 1.28], [cx + 0.58, cy - 0.36, 0.44, 0.94], [cx - 0.48, cy + 0.54, 0.44, 0.94]]:
				var bxp := float(bin[0])
				var byp := float(bin[1])
				var br := float(bin[2])
				var bh := float(bin[3])
				iso_cylinder(canvas, cam, bxp, byp, br, bh, HX_fff3dc if flash else HX_c9894c, 0.26)
				var btop := iso(cam, bxp, byp, 0.26 + bh)
				var rx := br * float(cam["tw"]) * 0.707 * 1.12
				var dh := 18.0 * br * k
				draw_poly(canvas, PackedVector2Array([
					Vector2(btop.x - rx, btop.y),
					Vector2(btop.x - rx * 0.75, btop.y - dh * 0.65),
					Vector2(btop.x, btop.y - dh * 1.15),
					Vector2(btop.x + rx * 0.75, btop.y - dh * 0.65),
					Vector2(btop.x + rx, btop.y),
					Vector2(btop.x, btop.y + 4.5 * k),
				]), HX_ebd06c, k, 1.6)
				canvas.draw_circle(Vector2(btop.x, btop.y - dh * 1.2), 2.2 * k, HX_b57a2e)
				canvas.draw_arc(Vector2(btop.x, btop.y - dh * 1.2), 2.2 * k, 0.0, TAU, 10, INK, _outline_w(k, 1.0))
			var sack := iso(cam, bx + sz - 0.38, by + sz - 0.55, 0.26)
			var left := float(b["grainLeft"]) / maxf(1.0, float(b.get("grainMax", 1.0)))
			for i in range(int(ceil(left * 3.0))):
				draw_ellipse(canvas, sack.x - float(i) * 7.5 * k, sack.y - 3.5 * k, 4.8 * k, 5.6 * k, HX_e9dcb4, k, 1.2, 12)

		"shivir":
			for tent in [[0.72, 0.75, HX_d9452b], [2.05, 0.82, HX_f2eee0]]:
				var p := iso(cam, bx + float(tent[0]), by + float(tent[1]))
				draw_poly(canvas, PackedVector2Array([
					Vector2(p.x - 14.0 * k, p.y),
					Vector2(p.x, p.y - 21.0 * k),
					Vector2(p.x + 14.0 * k, p.y),
				]), Color.WHITE if flash else tent[2], k, 1.6)
				draw_poly(canvas, PackedVector2Array([
					Vector2(p.x - 3.5 * k, p.y),
					Vector2(p.x, p.y - 9.0 * k),
					Vector2(p.x + 3.5 * k, p.y),
				]), HX_4a2a16)
			# Fenced Akhara wrestling pit
			var ax0 := bx + 0.72
			var ay0 := by + 1.38
			var asz := 1.25
			var an := iso(cam, ax0, ay0)
			var ae := iso(cam, ax0 + asz, ay0)
			var as_pt := iso(cam, ax0 + asz, ay0 + asz)
			var aw := iso(cam, ax0, ay0 + asz)
			draw_poly(canvas, PackedVector2Array([an, ae, as_pt, aw]), HX_ffccb8 if flash else HX_b85d38, k, 1.5)
			var rail_off := Vector2(0.0, -5.0 * k)
			canvas.draw_polyline(PackedVector2Array([an + rail_off, ae + rail_off, as_pt + rail_off, aw + rail_off, an + rail_off]), HX_6e4325, _outline_w(k, 2.0))
			var post_lines := PackedVector2Array([
				an, an + Vector2(0.0, -7.0 * k),
				ae, ae + Vector2(0.0, -7.0 * k),
				as_pt, as_pt + Vector2(0.0, -7.0 * k),
				aw, aw + Vector2(0.0, -7.0 * k),
			])
			canvas.draw_multiline(post_lines, HX_4a2a16, _outline_w(k, 2.4))
			# Weapon rack (spears, bow, shields)
			var r_a := iso(cam, bx + 2.35, by + 1.55)
			var r_b := iso(cam, bx + 2.35, by + 2.55)
			canvas.draw_multiline(PackedVector2Array([
				r_a, r_a + Vector2(0.0, -12.0 * k),
				r_b, r_b + Vector2(0.0, -12.0 * k),
				r_a + Vector2(0.0, -9.0 * k), r_b + Vector2(0.0, -9.0 * k),
			]), HX_5c3718, _outline_w(k, 2.4))
			var shafts := PackedVector2Array()
			for f in [0.22, 0.5, 0.78]:
				var sp := r_a.lerp(r_b, float(f))
				shafts.append(sp)
				shafts.append(sp + Vector2(0.0, -17.0 * k))
				canvas.draw_colored_polygon(PackedVector2Array([
					Vector2(sp.x - 1.8 * k, sp.y - 16.0 * k),
					Vector2(sp.x, sp.y - 21.0 * k),
					Vector2(sp.x + 1.8 * k, sp.y - 16.0 * k),
				]), HX_dfe6ee)
			canvas.draw_multiline(shafts, HX_8a5a2e, _outline_w(k, 1.6))
			canvas.draw_arc(Vector2(r_a.x - 4.0 * k, r_a.y - 7.0 * k), 6.0 * k, -1.2, 1.2, 10, HX_a8662a, _outline_w(k, 1.8))
			for f in [0.35, 0.72]:
				var sh := r_a.lerp(r_b, float(f)) + Vector2(3.0 * k, -2.0 * k)
				canvas.draw_circle(sh, 4.2 * k, HX_ffd98a)
				canvas.draw_arc(sh, 4.2 * k, 0.0, TAU, 12, INK, _outline_w(k, 1.1))
				canvas.draw_circle(sh, 1.4 * k, HX_b5651d)
			var fp := iso(cam, bx + 0.55, by + 2.45)
			draw_flag(canvas, k, fp.x, fp.y, 24.0 * k, time)

		"mandir":
			var tris := PackedVector2Array()
			var cols := PackedColorArray()
			var lines := PackedVector2Array()
			iso_box_batch(tris, cols, lines, cam, bx + 0.12, by + 0.12, sz - 0.24, sz - 0.24, 0.3, sand)
			iso_box_batch(tris, cols, lines, cam, bx + 0.34, by + 0.34, sz - 0.68, sz - 0.68, 0.72, HX_fff3dc if flash else HX_f2dfc0, 0.3)
			iso_box_batch(tris, cols, lines, cam, bx + 0.42, by + 0.42, sz - 0.84, sz - 0.84, 0.46, HX_fff0d0 if flash else HX_e2833c, 1.02)
			iso_box_batch(tris, cols, lines, cam, bx + 0.58, by + 0.58, sz - 1.16, sz - 1.16, 0.44, HX_fff0d0 if flash else HX_d97230, 1.48)
			iso_box_batch(tris, cols, lines, cam, bx + 0.74, by + 0.74, sz - 1.48, sz - 1.48, 0.42, HX_fff0d0 if flash else HX_cf6326, 1.92)
			flush_batch(canvas, tris, cols, lines, k)
			var door := iso(cam, bx + sz * 0.5, by + sz - 0.34, 0.32)
			draw_arch_niche(canvas, k, door.x, door.y, 7.5 * k, 10.0 * k, HX_4a2210, HX_e07a3a)
			var top := iso(cam, cx, cy, 2.34)
			draw_ellipse(canvas, top.x, top.y, 7.5 * k, 3.6 * k, HX_e8a048, k, 1.3, 14)
			draw_kalasha(canvas, k, top.x, top.y - 2.0 * k, 1.1 * k)
			draw_flag(canvas, k, top.x + 2.0 * k, top.y - 11.0 * k, 11.0 * k, time)

		"tapa_stambha", "vayu_stambha", "astra_turret":
			var tris := PackedVector2Array()
			var cols := PackedColorArray()
			var lines := PackedVector2Array()
			iso_box_batch(tris, cols, lines, cam, bx + 0.14, by + 0.14, sz - 0.28, sz - 0.28, 0.32, Color("#fff0ff") if flash else Color("#8b729a"))
			iso_box_batch(tris, cols, lines, cam, bx + 0.42, by + 0.42, sz - 0.84, sz - 0.84, 1.05, Color("#fff0ff") if flash else Color("#5e4675"), 0.32)
			flush_batch(canvas, tris, cols, lines, k)
			var bob := sin(time * 4.5 + float(int(b["id"]))) * 4.0 * k
			var top := iso(cam, cx, cy, 1.85)
			canvas.draw_circle(Vector2(top.x, top.y - bob), (11.0 + sin(time * 6.0) * 2.0) * k, Color(0.76, 0.51, 1.0, 0.32))
			draw_poly(canvas, PackedVector2Array([
				Vector2(top.x, top.y - 13.0 * k - bob),
				Vector2(top.x + 7.0 * k, top.y - bob),
				Vector2(top.x, top.y + 10.0 * k - bob),
				Vector2(top.x - 7.0 * k, top.y - bob),
			]), Color.WHITE if flash else Color("#e2b2ff"), k, 1.5)

	canvas.draw_set_transform_matrix(base_xf)

	if float(b["hp"]) < float(b["maxHp"]) and b["def"]["role"] != "wall":
		var tall := 6.6 if kind == "dhanush_burj" else (5.4 if kind == "rajmahal" else (3.4 if kind == "mandir" else 2.8))
		var htop := iso(cam, cx, cy, tall)
		draw_hp_bar(canvas, k, htop.x, htop.y - 4.0 * k, float(b["hp"]) / float(b["maxHp"]), 14.0 + sz * 8.0)


# --- Troops -------------------------------------------------------------------------------------

static func _ease_out_back(t: float) -> float:
	var c1 := 1.70158
	var c3 := c1 + 1.0
	return 1.0 + c3 * pow(t - 1.0, 3.0) + c1 * pow(t - 1.0, 2.0)


static func _draw_head(canvas: Object, k: float, x: float, y: float, r: float, skin: Color, hat: Color, trim: Color) -> void:
	canvas.draw_circle(Vector2(x, y), r, skin)
	canvas.draw_arc(Vector2(x, y), r, 0.0, TAU, 16, INK, _outline_w(k, 1.8))
	# Turban
	draw_poly(canvas, PackedVector2Array([
		Vector2(x - r * 1.0, y - r * 0.35),
		Vector2(x - r * 0.85, y - r * 1.05),
		Vector2(x, y - r * 1.45),
		Vector2(x + r * 0.85, y - r * 1.05),
		Vector2(x + r * 1.0, y - r * 0.35),
	]), hat, k, 1.6)
	canvas.draw_circle(Vector2(x + r * 0.15, y - r * 0.95), r * 0.28, trim)
	canvas.draw_arc(Vector2(x + r * 0.15, y - r * 0.95), r * 0.28, 0.0, TAU, 10, INK, _outline_w(k, 1.1))
	canvas.draw_circle(Vector2(x + r * 0.35, y + r * 0.05), r * 0.14, HX_2a160c)
	canvas.draw_circle(Vector2(x + r * 0.75, y + r * 0.05), r * 0.12, HX_2a160c)


static func draw_archer(canvas: Object, k: float, x: float, y: float, face: int, draw_f: float, tunic: Color, trim: Color, legs: bool, phase: float, base_xf: Transform2D) -> void:
	var xf := base_xf * Transform2D(0.0, Vector2(float(face), 1.0), 0.0, Vector2(x, y))
	canvas.draw_set_transform_matrix(xf)
	if legs:
		for s in [-1.0, 1.0]:
			var sf := float(s)
			draw_round_rect(canvas, -3.0 * k + sf * 3.0 * k + sin(phase) * sf * 2.0 * k, -7.0 * k, 4.0 * k, 8.0 * k, 2.0 * k, HX_4a2e1c, k, 1.2)
	draw_round_rect(canvas, -9.0 * k, -20.0 * k, 5.0 * k, 12.0 * k, 2.0 * k, HX_8a5a2e, k, 1.2)
	draw_round_rect(canvas, -7.0 * k, -19.0 * k, 14.0 * k, 14.0 * k, 5.0 * k, tunic, k, 1.8)
	_draw_head(canvas, k, 0.0, -24.0 * k, 6.5 * k, HX_f0c07a, tunic, trim)
	var pull := 3.0 + draw_f * 7.0
	canvas.draw_arc(Vector2(9.0 * k, -15.0 * k), 10.0 * k, -1.25, 1.25, 12, INK, _outline_w(k, 2.6))
	canvas.draw_arc(Vector2(9.0 * k, -15.0 * k), 10.0 * k, -1.25, 1.25, 12, HX_a8662a, _outline_w(k, 1.6))
	var tip_a := Vector2(9.0 * k + cos(-1.25) * 10.0 * k, -15.0 * k + sin(-1.25) * 10.0 * k)
	var tip_b := Vector2(9.0 * k + cos(1.25) * 10.0 * k, -15.0 * k + sin(1.25) * 10.0 * k)
	var nock := Vector2((9.0 - pull) * k, -15.0 * k)
	canvas.draw_polyline(PackedVector2Array([tip_a, nock, tip_b]), HX_fff6e0, maxf(1.0, 0.9 * k))
	if draw_f > 0.35:
		canvas.draw_line(nock, Vector2(20.0 * k, -15.0 * k), HX_5a3a1a, _outline_w(k, 1.4))
	canvas.draw_line(Vector2(2.0 * k, -15.0 * k), nock, INK, _outline_w(k, 3.4))
	canvas.draw_line(Vector2(2.0 * k, -15.0 * k), nock, HX_f0c07a, _outline_w(k, 2.0))
	canvas.draw_set_transform_matrix(base_xf)


## Draw height in pixels: motion bob and offsetX are fractions of this.
static func troop_draw_h(id: String, k: float) -> float:
	if id == "mahagaja" or id == "gaja":
		return 50.0 * k
	if id == "ashvarohi":
		return 40.0 * k
	if id == "setu_vanara":
		return 34.0 * k
	return 32.0 * k


static func _corpse_troop_id(ghost: Dictionary) -> String:
	var tid: String = str(ghost.get("troopId", ""))
	if tid != "":
		return tid
	var style: String = str(ghost.get("style", ""))
	if style == "bow":
		return "dhanurdhara"
	if style == "giant" and str(ghost.get("kind", "")) != "commander":
		return "gaja"
	return "padati"


## Bakes an untransformed sprite once into `pen.sprites[key]` (bounded by SPRITE_CACHE_CAP) and stamps it
## at `stamp_xf`, applying `alpha` and warm `impact_tint` without adding whole-body channels to the cache key.
static func _stamp_cached(
	pen: RaidPen,
	key: String,
	build: Callable,
	stamp_xf: Transform2D,
	alpha: float = 1.0,
	impact_tint: float = 0.0
) -> void:
	var hit: Array = pen.sprites.get(key, [])
	if hit.is_empty():
		if pen.sprites.size() >= SPRITE_CACHE_CAP:
			pen.sprites.clear()
		var baker := RaidPen.new()
		baker.reset(Transform2D.IDENTITY)
		build.call(baker)
		hit = [baker._pts, baker._cols]
		pen.sprites[key] = hit
	var pts: PackedVector2Array = hit[0]
	var cols: PackedColorArray = hit[1]
	pen.draw_set_transform_matrix(stamp_xf)
	var a := clampf(alpha, 0.0, 1.0)
	var tf := clampf(impact_tint, 0.0, 1.0)
	if a >= 0.999 and tf <= 0.001:
		pen.add_triangles(pts, cols)
		return
	var mod := PackedColorArray()
	mod.resize(cols.size())
	for i in range(cols.size()):
		var c := cols[i]
		mod[i] = Color(
			c.r + (1.0 - c.r) * tf,
			c.g + (0.96 - c.g) * tf,
			c.b + (0.86 - c.b) * tf,
			c.a * a
		)
	pen.add_triangles(pts, mod)


static func _draw_narayani_banner(canvas: Object, k: float, sway: float, alpha: float) -> void:
	var pole_col := Color(INK.r, INK.g, INK.b, INK.a * alpha)
	canvas.draw_line(Vector2(-2.0 * k, -28.0 * k), Vector2(-2.0 * k, -46.0 * k), pole_col, _outline_w(k, 1.8))
	var pts := PackedVector2Array([
		Vector2(-2.0 * k, -46.0 * k),
		Vector2((-14.0 + sway * 6.0) * k, -42.0 * k),
		Vector2((-12.0 + sway * 5.0) * k, -36.0 * k),
		Vector2(-2.0 * k, -38.0 * k),
	])
	canvas.draw_colored_polygon(pts, Color(HX_ffd84d.r, HX_ffd84d.g, HX_ffd84d.b, alpha))
	var loop := PackedVector2Array(pts)
	loop.append(pts[0])
	canvas.draw_polyline(loop, pole_col, _outline_w(k, 1.2))


static func _draw_troop_status(canvas: Object, k: float, ground: Vector2, g: Vector2, t: Dictionary) -> void:
	if float(t.get("rootT", 0.0)) > 0.0:
		draw_ellipse_stroke(canvas, ground.x, ground.y, 14.0 * k, 6.0 * k, Color(40.0 / 255.0, 190.0 / 255.0, 110.0 / 255.0, 0.9), _outline_w(k, 2.4), 18)
	if float(t.get("slowT", 0.0)) > 0.0:
		draw_ellipse_stroke(canvas, g.x, g.y, 16.0 * k, 7.0 * k, Color(170.0 / 255.0, 230.0 / 255.0, 1.0, 0.9), _outline_w(k, 2.2), 18)
	if float(t.get("stunT", 0.0)) > 0.0:
		canvas.draw_polyline(PackedVector2Array([
			Vector2(g.x - 6.0 * k, g.y - 28.0 * k),
			Vector2(g.x + 2.0 * k, g.y - 20.0 * k),
			Vector2(g.x - 3.0 * k, g.y - 20.0 * k),
			Vector2(g.x + 6.0 * k, g.y - 12.0 * k),
		]), Color("#fff4a0"), _outline_w(k, 1.8))


static func draw_troop(canvas: Object, cam: Dictionary, t: Dictionary, base_xf: Transform2D, z_lift: float = 0.0, pose: Dictionary = {}) -> void:
	var k := float(cam["k"])
	var def: Dictionary = t["def"]
	var tid: String = str(def["id"])
	var flying := bool(def.get("flying", false))
	var ground := iso(cam, float(t["x"]), float(t["y"]), 0.0 if flying else z_lift)
	var hover := AIR_LIFT + z_lift * 0.15 if flying else z_lift
	var g := iso(cam, float(t["x"]), float(t["y"]), hover)
	var use_motion := RaidUnitMotion.is_enabled() and not pose.is_empty()

	if not use_motion:
		# Exact pre-motion baseline path for clean A/B comparison.
		if flying:
			canvas.draw_set_transform_matrix(base_xf)
			draw_ellipse(canvas, ground.x, ground.y, 9.0 * k, 3.6 * k, Color(25.0 / 255.0, 18.0 / 255.0, 8.0 / 255.0, 0.16), k, 0.0, 14)
		var draw_p := {
			"phase": float(t["walkPhase"]),
			"walking": flying or (not bool(t["attacking"]) and not bool(t.get("bridgeBuilding", false)) and float(t["spawnT"]) > 0.35),
			"blow": float(t["sinceBlow"]),
			"interval": float(def["interval"]),
			"cd": float(t["cd"]),
			"face": int(t["facing"]),
			"flash": float(t["hitFlash"]),
			"spawn": float(t["spawnT"]),
			"boosted": bool(t["boosted"]),
			"flying": flying,
			"bannerBoosted": bool(t.get("bannerBoosted", false)),
		}
		if canvas is RaidPen and float(draw_p["spawn"]) >= 0.5:
			# Settled troops: snap the pose to one of a limited set of frames, draw each frame once and
			# replay it, like generated sprites. Landing troops (drop and squash) draw live.
			var pen: RaidPen = canvas
			var pb := int(round(fposmod(float(draw_p["phase"]), TAU) / (TAU / 12.0))) % 12
			draw_p["phase"] = float(pb) * TAU / 12.0
			var blow := float(draw_p["blow"])
			var bb := -1
			if blow < 0.6:
				bb = int(blow / 0.04)
				draw_p["blow"] = (float(bb) + 0.5) * 0.04
			else:
				draw_p["blow"] = 9.0
			var cb := 0
			if tid == "dhanurdhara":
				cb = int(round(float(draw_p["cd"]) / 0.08))
				draw_p["cd"] = float(cb) * 0.08
			var fb := int(ceil(minf(1.0, float(draw_p["flash"])) * 3.0))
			draw_p["flash"] = float(fb) / 3.0
			draw_p["spawn"] = 1.0
			var key := "%s%d%d%d|%d|%d|%d%d%d" % [tid, int(draw_p["face"]), int(draw_p["walking"]), pb, bb, cb, fb, int(draw_p["boosted"]), int(draw_p["bannerBoosted"])]
			if not pen.sprites.has(key) and pen.sprites.size() >= SPRITE_CACHE_CAP:
				pen.sprites.clear()
			pen.cached(pen.sprites, key, func() -> void: draw_troop_at(pen, k, 0.0, 0.0, tid, draw_p, Transform2D.IDENTITY), g)
		else:
			draw_troop_at(canvas, k, g.x, g.y, tid, draw_p, base_xf)
		canvas.draw_set_transform_matrix(base_xf)
		_draw_troop_status(canvas, k, ground, g, t)
		if float(t["hp"]) < float(t["maxHp"]):
			var yoff := 60.0 if tid == "mahagaja" else (52.0 if tid == "gaja" else (36.0 if flying else 40.0))
			var wide := 28.0 if (tid == "gaja" or tid == "mahagaja") else 16.0
			draw_hp_bar(canvas, k, g.x, g.y - yoff * k, float(t["hp"]) / float(t["maxHp"]), wide, HX_58c8ff)
		return

	# Motion-enabled path: 8 whole-body channels applied at stamp time; only articulated buckets in cache key.
	var big := 1.18 if tid == "mahagaja" else (1.0 if tid == "gaja" else (0.8 if tid == "ashvarohi" else (0.78 if tid == "garuda" else 0.62)))
	var spawn := float(t["spawnT"])
	var land := minf(1.0, spawn / 0.35)
	var drop := (1.0 - land) * (1.0 - land) * 46.0 * k
	var face := int(t["facing"])
	if face == 0:
		face = 1
	var walking := flying or (not bool(t["attacking"]) and not bool(t.get("bridgeBuilding", false)) and spawn > 0.35)
	var unit_h := troop_draw_h(tid, k)

	var bob_n := float(pose.get("bob", 0.0))
	var lean := float(pose.get("lean", 0.0))
	var roll := float(pose.get("roll", 0.0))
	var offset_x := float(pose.get("offsetX", 0.0)) * unit_h * float(face)
	var squash_x := float(pose.get("squashX", 1.0))
	var squash_y := float(pose.get("squashY", 1.0))
	var alpha := clampf(float(pose.get("alpha", 1.0)), 0.0, 1.0)
	var impact := clampf(float(pose.get("impact", 0.0)), 0.0, 1.0)

	# Ground shadow (stays anchored under true ground position, scales & softens with bob height) and aura rings.
	canvas.draw_set_transform_matrix(base_xf)
	if flying:
		var lift := maxf(-0.35, bob_n)
		var shrink := 1.0 / (1.0 + lift * 1.8)
		var sa := 0.16 * (1.0 - minf(0.55, maxf(0.0, lift) * 1.2)) * alpha
		draw_ellipse(canvas, ground.x, ground.y, 9.0 * k * shrink, 3.6 * k * shrink, Color(25.0 / 255.0, 18.0 / 255.0, 8.0 / 255.0, sa), k, 0.0, 14)
	else:
		var lift := maxf(0.0, bob_n) + (1.0 - land) * 0.8
		var shrink := 1.0 / (1.0 + lift * 2.2)
		var sa := 0.32 * (1.0 - minf(0.55, lift * 1.15)) * alpha
		draw_ellipse(canvas, ground.x, ground.y, 13.0 * k * big * shrink * (1.0 + 0.6 * (1.0 - land)), 5.5 * k * big * shrink, Color(25.0 / 255.0, 18.0 / 255.0, 8.0 / 255.0, sa), k, 0.0, 14)
	if bool(t.get("boosted", false)):
		draw_ellipse_stroke(canvas, g.x, g.y, 16.0 * k * big, 7.0 * k * big, Color(200.0 / 255.0, 125.0 / 255.0, 1.0, 0.85 * alpha), _outline_w(k, 2.2), 18)
	if bool(t.get("bannerBoosted", false)):
		draw_ellipse_stroke(canvas, g.x, g.y, 18.0 * k * big, 8.0 * k * big, Color(1.0, 216.0 / 255.0, 77.0 / 255.0, 0.92 * alpha), _outline_w(k, 2.4), 18)

	# Quantize articulated pose channels into bounded sprite cache buckets (Section 7).
	var stride := float(pose.get("stride", float(t["walkPhase"])))
	var pb := int(round(fposmod(stride, TAU) / (TAU / 12.0))) % 12 if walking else 0
	var q_stride := float(pb) * TAU / 12.0
	var sb := RaidUnitMotion.strike_bucket(float(pose.get("strike", 0.0)))
	var q_strike := float(sb) * 0.25
	var q_swing := q_strike * (1.7 if q_strike < 0.0 else 0.9)
	var db := RaidUnitMotion.draw_bucket(float(pose.get("draw", 0.0)), tid)
	var q_draw := float(db) / 5.0
	var raw_hero_def: Variant = t.get("heroDef")
	var hero_style := str((raw_hero_def as Dictionary).get("style", "")) if raw_hero_def is Dictionary else ""
	var br := RaidUnitMotion.brace_bucket(float(pose.get("shieldBrace", 0.0)), tid, hero_style)
	var q_brace := 0.85 if br == 1 else 0.0
	var wb := RaidUnitMotion.wing_bucket(float(pose.get("wing", 0.0)), tid)
	var q_wing := float(wb) / 3.0
	var fb := int(ceil(minf(1.0, float(t["hitFlash"])) * 3.0))
	var q_flash := float(fb) / 3.0

	var stamp_xf := base_xf * Transform2D(
		lean * float(face) + roll,
		Vector2(squash_x, squash_y),
		0.0,
		Vector2(g.x + offset_x, g.y - bob_n * unit_h - drop)
	)
	var sprite_p := {
		"phase": q_stride,
		"stride": q_stride,
		"walking": walking,
		"blow": 9.0,
		"interval": float(def["interval"]),
		"cd": float(t["cd"]),
		"face": face,
		"flash": q_flash,
		"spawn": 1.0,
		"boosted": false,
		"flying": flying,
		"motion": true,
		"body_only": true,
		"strike": q_strike,
		"swing": q_swing,
		"draw": q_draw,
		"shieldBrace": q_brace,
		"wing": q_wing,
	}
	# Lightweight secondary banner drawn behind Narayani (excluded from cache key, matching art.ts z-order).
	if tid == "narayani":
		var sway := sin(float(pose.get("secondary", 0.0))) * float(pose.get("swayAmp", 0.0))
		canvas.draw_set_transform_matrix(stamp_xf * Transform2D(0.0, Vector2(float(face), 1.0), 0.0, Vector2.ZERO))
		_draw_narayani_banner(canvas, k, sway, alpha)
	if canvas is RaidPen:
		var pen: RaidPen = canvas
		var key := "m|%s|%d|%d|%d|%d|%d|%d|%d|%d" % [tid, face, int(walking), pb, sb, db, br, wb, fb]
		_stamp_cached(
			pen,
			key,
			func(b: RaidPen) -> void: draw_troop_at(b, k, 0.0, 0.0, tid, sprite_p, Transform2D.IDENTITY),
			stamp_xf,
			alpha,
			impact * 0.22
		)
	else:
		draw_troop_at(canvas, k, 0.0, 0.0, tid, sprite_p, stamp_xf)

	# Lightweight post-blit contact glint (excluded from cache key).
	if tid == "dhanurdhara" and impact > 0.45:
		canvas.draw_set_transform_matrix(stamp_xf * Transform2D(0.0, Vector2(float(face), 1.0), 0.0, Vector2.ZERO))
		canvas.draw_circle(Vector2(9.0 * k, -15.0 * k), 3.2 * k * impact, Color(1.0, 246.0 / 255.0, 210.0 / 255.0, 0.55 * impact * alpha))

	canvas.draw_set_transform_matrix(base_xf)
	_draw_troop_status(canvas, k, ground, g, t)
	if float(t["hp"]) < float(t["maxHp"]):
		var yoff := 60.0 if tid == "mahagaja" else (52.0 if tid == "gaja" else (36.0 if flying else 40.0))
		var wide := 28.0 if (tid == "gaja" or tid == "mahagaja") else 16.0
		draw_hp_bar(canvas, k, g.x, g.y - yoff * k, float(t["hp"]) / float(t["maxHp"]), wide, HX_58c8ff)


## Fallen body: stamps the unit's rest sprite with topple rotation, backward slide, sky drop (flyers), sink and fade.
static func draw_corpse(canvas: Object, cam: Dictionary, ghost: Dictionary, world_xf: Transform2D, slope_lift: float = 0.0) -> void:
	var fall := RaidUnitMotion.corpse_pose(ghost)
	var alpha := clampf(float(fall["alpha"]), 0.0, 1.0)
	if alpha <= 0.001:
		return
	var tid := _corpse_troop_id(ghost)
	var k := float(cam["k"])
	var kind: String = str(ghost.get("kind", ""))
	var style: String = str(ghost.get("style", ""))
	var scale := (1.55 if style == "giant" else 1.28) if kind == "commander" else 1.0
	var flying := bool(ghost.get("flying", false))
	var flying_lift := slope_lift + AIR_LIFT * (1.0 - float(fall["drop"])) if flying else slope_lift
	var face := int(ghost.get("facing", 1))
	if face == 0:
		face = 1
	var x := float(ghost.get("x", 0.0)) - float(face) * float(fall["slide"])
	var y := float(ghost.get("y", 0.0))
	var ground := iso(cam, x, y, slope_lift)
	var at := iso(cam, x, y, flying_lift)

	canvas.draw_set_transform_matrix(world_xf)
	draw_ellipse(canvas, ground.x, ground.y, 12.0 * k * scale, 4.5 * k * scale, Color(25.0 / 255.0, 18.0 / 255.0, 8.0 / 255.0, 0.22 * alpha), k, 0.0, 14)

	var pos := Vector2(at.x, at.y + float(fall["sink"]) * 10.0 * k)
	var stamp_xf := world_xf * Transform2D(-float(face) * float(fall["topple"]), Vector2(scale, scale), 0.0, pos)
	var rest_p := {
		"phase": 0.0,
		"stride": 0.0,
		"walking": false,
		"blow": 9.0,
		"interval": 1.0,
		"cd": 1.0,
		"face": face,
		"flash": 0.0,
		"spawn": 1.0,
		"boosted": false,
		"flying": flying,
		"motion": true,
		"body_only": true,
		"strike": 0.0,
		"swing": 0.0,
		"draw": 0.0,
		"shieldBrace": 0.0,
		"wing": 0.0,
	}
	if canvas is RaidPen:
		var pen: RaidPen = canvas
		var key := "m|%s|%d|0|0|0|0|0|0|0" % [tid, face]
		_stamp_cached(
			pen,
			key,
			func(b: RaidPen) -> void: draw_troop_at(b, k, 0.0, 0.0, tid, rest_p, Transform2D.IDENTITY),
			stamp_xf,
			alpha,
			0.0
		)
	else:
		draw_troop_at(canvas, k, 0.0, 0.0, tid, rest_p, stamp_xf)
	canvas.draw_set_transform_matrix(world_xf)


## The fortress commander: a larger, crowned hero in his own colours with a gold ring at his feet.
static func draw_commander(canvas: Object, cam: Dictionary, c: Dictionary, time: float, base_xf: Transform2D, z_lift: float = 0.0, pose: Dictionary = {}) -> void:
	var g := iso(cam, float(c["x"]), float(c["y"]), z_lift)
	var k := float(cam["k"])
	var d: Dictionary = c["def"]
	var style: String = d["style"]
	var giant := style == "giant"
	var kk := k * (1.85 if giant else 1.45)
	var fl := minf(1.0, float(c["hitFlash"]))
	var walking := not bool(c["attacking"]) and (absf(float(c["x"]) - float(c["homeX"])) > 0.12 or absf(float(c["y"]) - float(c["homeY"])) > 0.12)
	var use_motion := RaidUnitMotion.is_enabled() and not pose.is_empty()
	var impact := clampf(float(pose.get("impact", 0.0)), 0.0, 1.0) if use_motion else 0.0
	var body := mix_c(Color(str(d["color"])), Color.WHITE, fl)
	if use_motion and impact > 0.001:
		body = mix_c(body, Color(1.0, 0.96, 0.86), impact * 0.22)
	var trim := Color(str(d["trim"]))
	var cape := mix_c(Color(str(d["color"])), Color.BLACK, 0.35)
	var phase := float(c["walkPhase"])
	var blow := float(c["sinceBlow"])
	var face := float(int(c["facing"]))
	if face == 0.0:
		face = 1.0
	var unit_h := (50.0 if giant else 40.0) * k
	canvas.draw_set_transform_matrix(base_xf)
	if use_motion:
		var lift := maxf(0.0, float(pose.get("bob", 0.0)))
		var shrink := 1.0 / (1.0 + lift * 2.2)
		var sa := 0.35 * (1.0 - minf(0.5, lift * 1.1))
		draw_ellipse(canvas, g.x, g.y, 14.0 * kk * shrink, 6.0 * kk * shrink, Color(25.0 / 255.0, 18.0 / 255.0, 8.0 / 255.0, sa), k, 0.0, 16)
	else:
		draw_ellipse(canvas, g.x, g.y, 14.0 * kk, 6.0 * kk, Color(25.0 / 255.0, 18.0 / 255.0, 8.0 / 255.0, 0.35), k, 0.0, 16)
	draw_ellipse_stroke(canvas, g.x, g.y, 15.0 * kk, 6.5 * kk, Color(1.0, 210.0 / 255.0, 74.0 / 255.0, 0.9), _outline_w(k, 2.2), 20)
	if float(c["rageT"]) > 0.0:
		var pulse := 1.0 + sin(time * 14.0) * 0.08
		draw_ellipse(canvas, g.x, g.y - 18.0 * kk, 20.0 * kk * pulse, 26.0 * kk * pulse, Color(1.0, 70.0 / 255.0, 40.0 / 255.0, 0.22), k, 0.0, 20)

	var bob := float(pose.get("bob", 0.0)) * unit_h if use_motion else (absf(sin(phase)) * 2.5 * kk if walking else 0.0)
	var sq := float(pose.get("squashY", 1.0)) if use_motion else (1.0 + 0.06 * cos(phase * 2.0) if walking else 1.0)
	var swing := float(pose.get("swing", 0.0)) if use_motion else ((-1.7 + 2.6 * _ease_out_back(blow / 0.22)) if blow < 0.22 else (0.9 - minf(1.0, (blow - 0.22) / 0.35) * 0.9))
	var stride := float(pose.get("stride", phase)) if use_motion else phase
	var t_xf: Transform2D
	if use_motion:
		var lean := float(pose.get("lean", 0.0))
		var roll := float(pose.get("roll", 0.0))
		var offset_x := float(pose.get("offsetX", 0.0)) * unit_h * face
		var sx := float(pose.get("squashX", 1.0))
		t_xf = base_xf * Transform2D(lean * face + roll, Vector2(sx, sq), 0.0, Vector2(g.x + offset_x, g.y - bob))
	else:
		t_xf = base_xf * Transform2D(0.0, Vector2(2.0 - sq, sq), 0.0, Vector2(g.x, g.y - bob))
	var f_xf := t_xf * Transform2D(0.0, Vector2(face, 1.0), 0.0, Vector2.ZERO)
	canvas.draw_set_transform_matrix(f_xf)
	# Cape, blowing behind (uses secondary sway when motion is active).
	var flap := sin(float(pose.get("secondary", 0.0))) * float(pose.get("swayAmp", 0.0)) * 5.0 * kk if use_motion else sin(time * 5.0 + phase) * 2.0 * kk
	draw_poly(canvas, PackedVector2Array([
		Vector2(-5.0 * kk, -20.0 * kk), Vector2(5.0 * kk, -20.0 * kk), Vector2(2.0 * kk, -2.0 * kk), Vector2(-13.0 * kk - flap, 0.0),
	]), cape, kk, 1.4)
	if style == "bow":
		var interval := float(d["interval"])
		var draw_f := 0.0 if blow < 0.12 else minf(1.0, (interval - float(c["cd"])) / maxf(0.2, interval * 0.8))
		var bow_draw := float(pose.get("draw", draw_f)) if use_motion else (0.2 if walking else draw_f)
		var leg_phase := (stride if walking else 0.0) if use_motion else phase
		draw_archer(canvas, kk, 0.0, 0.0, 1, bow_draw, body, trim, true, leg_phase, f_xf)
		canvas.draw_set_transform_matrix(f_xf)
	else:
		for sd in [-1.0, 1.0]:
			var walk_dx := sin(stride) * float(sd) * 2.5 * kk if walking else 0.0
			draw_round_rect(canvas, -3.0 * kk + float(sd) * 3.0 * kk + walk_dx, -7.0 * kk, 4.5 * kk, 8.0 * kk, 2.0 * kk, HX_3a2214, kk, 1.2)
		var brace := float(pose.get("shieldBrace", 0.0)) if use_motion else 0.0
		var braced := use_motion and RaidUnitMotion.brace_bucket(brace, "commander", style) == 1
		if style == "blade" and not braced:
			canvas.draw_circle(Vector2(-7.0 * kk, -13.0 * kk), 6.5 * kk, mix_c(trim, Color.WHITE, fl))
			canvas.draw_arc(Vector2(-7.0 * kk, -13.0 * kk), 6.5 * kk, 0.0, TAU, 14, INK, _outline_w(kk, 1.6))
			canvas.draw_circle(Vector2(-7.0 * kk, -13.0 * kk), 2.4 * kk, cape)
		draw_round_rect(canvas, -7.5 * kk, -20.0 * kk, 15.0 * kk, 14.5 * kk, 5.0 * kk, body, kk, 1.8)
		canvas.draw_rect(Rect2(-7.5 * kk, -10.0 * kk, 15.0 * kk, 2.4 * kk), trim, true)
		if style == "blade" and braced:
			var sh_x := (2.0 + brace * 5.0) * kk
			canvas.draw_circle(Vector2(sh_x, -13.0 * kk), 6.5 * kk, mix_c(trim, Color.WHITE, fl))
			canvas.draw_arc(Vector2(sh_x, -13.0 * kk), 6.5 * kk, 0.0, TAU, 14, INK, _outline_w(kk, 1.6))
			canvas.draw_circle(Vector2(sh_x, -13.0 * kk), 2.4 * kk, cape)
		_draw_head(canvas, kk, 0.0, -25.0 * kk, 6.8 * kk, mix_c(HX_e8b070, Color.WHITE, fl), cape, trim)
		var arm_rot := float(pose.get("strike", 0.0)) * 1.15 if (giant and use_motion) else swing
		canvas.draw_set_transform_matrix(f_xf * Transform2D(arm_rot, Vector2(5.0 * kk, -15.0 * kk)))
		var reach := (-14.0 if giant else -17.0) * kk
		canvas.draw_line(Vector2.ZERO, Vector2(0.0, reach), INK, _outline_w(kk, 3.6 if giant else 4.0))
		canvas.draw_line(Vector2.ZERO, Vector2(0.0, reach), HX_7a4a22 if giant else HX_eef4fa, _outline_w(kk, 2.2 if giant else 2.4))
		if giant:
			canvas.draw_circle(Vector2(0.0, -16.0 * kk), 4.6 * kk, HX_e0b040)
			canvas.draw_arc(Vector2(0.0, -16.0 * kk), 4.6 * kk, 0.0, TAU, 12, INK, _outline_w(kk, 1.4))
		else:
			canvas.draw_line(Vector2(-3.5 * kk, -2.0 * kk), Vector2(3.5 * kk, -2.0 * kk), trim, _outline_w(kk, 2.6))
		canvas.draw_set_transform_matrix(f_xf)
	# Crown.
	var cy := -24.0 * kk - 6.5 * kk * 1.25
	draw_poly(canvas, PackedVector2Array([
		Vector2(-5.0 * kk, cy + 3.0 * kk), Vector2(-5.0 * kk, cy - 2.0 * kk), Vector2(-2.5 * kk, cy + 0.5 * kk), Vector2(0.0, cy - 4.0 * kk),
		Vector2(2.5 * kk, cy + 0.5 * kk), Vector2(5.0 * kk, cy - 2.0 * kk), Vector2(5.0 * kk, cy + 3.0 * kk),
	]), HX_ffd24a, kk, 1.1)
	canvas.draw_set_transform_matrix(base_xf)
	draw_hp_bar(canvas, k, g.x, g.y - 46.0 * kk, float(c["hp"]) / maxf(1.0, float(c["maxHp"])), 34.0, HX_ff7a4a)


static func _draw_padati_shield(canvas: Object, k: float, sx: float, fl: float) -> void:
	canvas.draw_circle(Vector2(sx * k, -13.0 * k), 6.5 * k, mix_c(HX_ffd98a, Color.WHITE, fl))
	canvas.draw_arc(Vector2(sx * k, -13.0 * k), 6.5 * k, 0.0, TAU, 14, INK, _outline_w(k, 1.6))
	canvas.draw_circle(Vector2(sx * k, -13.0 * k), 2.2 * k, HX_b5651d)


static func _draw_narayani_shield(canvas: Object, k: float, dx: float, fl: float) -> void:
	draw_poly(canvas, PackedVector2Array([
		Vector2((-8.0 + dx) * k, -18.0 * k),
		Vector2((-14.0 + dx) * k, -12.0 * k),
		Vector2((-8.0 + dx) * k, -4.0 * k),
		Vector2((-2.0 + dx) * k, -12.0 * k),
	]), mix_c(HX_ffd84d, Color.WHITE, fl), k, 1.5)
	canvas.draw_colored_polygon(PackedVector2Array([
		Vector2((-8.0 + dx) * k, -16.0 * k),
		Vector2((-12.0 + dx) * k, -12.0 * k),
		Vector2((-8.0 + dx) * k, -7.0 * k),
		Vector2((-4.0 + dx) * k, -12.0 * k),
	]), HX_1f5aa6)


static func draw_troop_at(canvas: Object, k: float, sx: float, sy: float, id: String, p: Dictionary, base_xf: Transform2D) -> void:
	var big := 1.18 if id == "mahagaja" else (1.0 if id == "gaja" else (0.8 if id == "ashvarohi" else (0.78 if id == "garuda" else 0.62)))
	var is_motion := bool(p.get("motion", false))
	var body_only := bool(p.get("body_only", false))
	var flying := bool(p.get("flying", id == "garuda"))
	var spawn := float(p["spawn"])
	var land := minf(1.0, spawn / 0.35)
	var drop := (1.0 - land) * (1.0 - land) * 46.0 * k
	var squash_land := 1.0 if land < 1.0 else (1.0 - sin(((spawn - 0.35) / 0.15) * PI) * 0.18 if spawn < 0.5 else 1.0)
	if not body_only:
		canvas.draw_set_transform_matrix(base_xf)
		if not flying:
			draw_ellipse(canvas, sx, sy, 13.0 * k * big * (1.0 + 0.6 * (1.0 - land)), 5.5 * k * big, Color(25.0 / 255.0, 18.0 / 255.0, 8.0 / 255.0, 0.32), k, 0.0, 14)
		if bool(p["boosted"]):
			draw_ellipse_stroke(canvas, sx, sy, 16.0 * k * big, 7.0 * k * big, Color(200.0 / 255.0, 125.0 / 255.0, 1.0, 0.85), _outline_w(k, 2.2), 18)
		if bool(p.get("bannerBoosted", false)):
			draw_ellipse_stroke(canvas, sx, sy, 18.0 * k * big, 8.0 * k * big, Color(1.0, 216.0 / 255.0, 77.0 / 255.0, 0.92), _outline_w(k, 2.4), 18)

	var phase := float(p["phase"])
	var stride := float(p.get("stride", phase)) if is_motion else phase
	var walking := bool(p["walking"])
	var bob := absf(sin(phase)) * (7.0 if id == "vanara" else 3.0) * k if walking else 0.0
	var sq := (1.0 + 0.07 * cos(phase * 2.0) if walking else 1.0) * squash_land
	var fl := minf(1.0, float(p["flash"]))
	var blow := float(p["blow"])
	var strike := float(p.get("strike", 0.0))
	var swing := float(p.get("swing", 0.0)) if is_motion else ((-1.7 + 2.6 * _ease_out_back(blow / 0.22)) if blow < 0.22 else (0.9 - minf(1.0, (blow - 0.22) / 0.35) * 0.9))
	var face := int(p["face"])
	if face == 0:
		face = 1

	var t_xf := base_xf if body_only else base_xf * Transform2D(0.0, Vector2(2.0 - sq, sq), 0.0, Vector2(sx, sy - bob - drop))
	if id == "dhanurdhara":
		var interval := float(p["interval"])
		var cd := float(p["cd"])
		var draw_f := float(p.get("draw", 0.0)) if is_motion else (0.0 if blow < 0.12 else minf(1.0, (interval - cd) / maxf(0.2, interval * 0.8)))
		var bow_draw := draw_f if is_motion else (0.2 if walking else draw_f)
		var leg_phase := (stride if walking else 0.0) if is_motion else phase
		draw_archer(canvas, k, 0.0, 0.0, face, bow_draw, mix_c(HX_4fb07a, Color.WHITE, fl), HX_d8ffcf, true, leg_phase, t_xf)
		canvas.draw_set_transform_matrix(base_xf)
		return

	var f_xf := t_xf * Transform2D(0.0, Vector2(float(face), 1.0), 0.0, Vector2.ZERO)
	canvas.draw_set_transform_matrix(f_xf)

	match id:
		"padati":
			for s in [-1.0, 1.0]:
				var sf := float(s)
				var walk_dx := sin(stride) * sf * 2.5 * k if walking else 0.0
				draw_round_rect(canvas, -3.0 * k + sf * 3.0 * k + walk_dx, -7.0 * k, 4.5 * k, 8.0 * k, 2.0 * k, HX_4a2e1c, k, 1.2)
			# Shield: rests behind torso while marching/icons; braces forward in front of torso during combat.
			var brace := float(p.get("shieldBrace", 0.0)) if is_motion else 0.0
			if brace <= 0.15:
				_draw_padati_shield(canvas, k, -7.0, fl)
			# Body
			draw_round_rect(canvas, -7.0 * k, -20.0 * k, 14.0 * k, 14.0 * k, 5.0 * k, mix_c(HX_e0873e, Color.WHITE, fl), k, 1.8)
			canvas.draw_rect(Rect2(-7.0 * k, -10.0 * k, 14.0 * k, 2.4 * k), HX_ffd98a, true)
			if brace > 0.15:
				_draw_padati_shield(canvas, k, 2.5 + brace * 4.5, fl)
			_draw_head(canvas, k, 0.0, -25.0 * k, 6.8 * k, mix_c(HX_f0c07a, Color.WHITE, fl), HX_c23a2a, HX_ffd34d)
			# Sword arm
			canvas.draw_set_transform_matrix(f_xf * Transform2D(swing, Vector2(5.0 * k, -15.0 * k)))
			canvas.draw_line(Vector2.ZERO, Vector2(0.0, -16.0 * k), INK, _outline_w(k, 4.0))
			canvas.draw_line(Vector2.ZERO, Vector2(0.0, -16.0 * k), HX_e6eef5, _outline_w(k, 2.4))
			canvas.draw_line(Vector2(-3.5 * k, -2.0 * k), Vector2(3.5 * k, -2.0 * k), HX_ffd34d, _outline_w(k, 2.6))

		"ashvarohi":
			var gal := sin(stride * 1.4) if walking else 0.0
			for leg in [[-10.0, 0.0], [-6.0, 2.0], [8.0, 1.0], [12.0, 3.0]]:
				var sw := sin(stride * 1.4 + float(leg[1])) * 3.5 * k if walking else 0.0
				var lx := float(leg[0]) * k
				canvas.draw_line(Vector2(lx, -10.0 * k), Vector2(lx + sw, 0.0), INK, _outline_w(k, 4.0))
				canvas.draw_line(Vector2(lx, -10.0 * k), Vector2(lx + sw, 0.0), HX_7a4a22, _outline_w(k, 2.4))
			var h_xf := f_xf * Transform2D(gal * 0.06, Vector2.ZERO)
			canvas.draw_set_transform_matrix(h_xf)
			var horse_col := mix_c(HX_9a6332, Color.WHITE, fl)
			draw_ellipse(canvas, 0.0, -14.0 * k, 16.0 * k, 7.5 * k, horse_col, k, 1.8, 16)
			draw_poly(canvas, PackedVector2Array([
				Vector2(11.0 * k, -17.0 * k),
				Vector2(17.0 * k, -28.0 * k),
				Vector2(23.0 * k, -24.0 * k),
				Vector2(24.0 * k, -19.0 * k),
				Vector2(16.0 * k, -12.0 * k),
			]), horse_col, k, 1.6)
			draw_quad_curve(canvas, Vector2(10.0 * k, -20.0 * k), Vector2(14.0 * k, -29.0 * k), Vector2(19.0 * k, -28.0 * k), HX_3a2210, _outline_w(k, 3.0), 6)
			draw_round_rect(canvas, -7.0 * k, -21.0 * k, 13.0 * k, 9.0 * k, 2.0 * k, HX_3f7fd6, k, 1.4)
			draw_round_rect(canvas, -5.0 * k, -34.0 * k, 11.0 * k, 13.0 * k, 4.0 * k, mix_c(HX_3f7fd6, Color.WHITE, fl), k, 1.6)
			_draw_head(canvas, k, 1.0 * k, -39.0 * k, 5.8 * k, HX_f0c07a, HX_f2eee0, HX_3f7fd6)
			var lance_rot := (0.45 + strike * 0.95) if is_motion else (swing * 0.8 + 0.4)
			canvas.draw_set_transform_matrix(h_xf * Transform2D(lance_rot, Vector2(5.0 * k, -29.0 * k)))
			canvas.draw_line(Vector2.ZERO, Vector2(0.0, -18.0 * k), INK, _outline_w(k, 3.4))
			canvas.draw_line(Vector2.ZERO, Vector2(0.0, -18.0 * k), HX_dfe8f0, _outline_w(k, 2.0))

		"gaja":
			var body_col := mix_c(HX_9a97a6, Color.WHITE, fl)
			var leg_col := mix_c(HX_8d8a99, Color.WHITE, fl)
			for leg in [[-14.0, 0.0], [-6.0, 2.0], [8.0, 1.0], [15.0, 3.0]]:
				var st := maxf(0.0, sin(stride + float(leg[1]))) * 3.0 * k if walking else 0.0
				draw_round_rect(canvas, float(leg[0]) * k - 4.0 * k, -14.0 * k - st, 8.5 * k, 14.0 * k, 3.0 * k, leg_col, k, 1.6)
			draw_ellipse(canvas, 0.0, -24.0 * k, 22.0 * k, 15.0 * k, body_col, k, 2.0, 18)
			# Caparison
			draw_poly(canvas, PackedVector2Array([
				Vector2(-14.0 * k, -34.0 * k),
				Vector2(10.0 * k, -34.0 * k),
				Vector2(12.0 * k, -18.0 * k),
				Vector2(-1.0 * k, -15.5 * k),
				Vector2(-16.0 * k, -18.0 * k),
			]), HX_ff9d2e, k, 1.6)
			canvas.draw_rect(Rect2(-15.0 * k, -21.0 * k, 27.0 * k, 2.5 * k), HX_ffd34d, true)
			# Howdah
			draw_round_rect(canvas, -9.0 * k, -46.0 * k, 16.0 * k, 10.0 * k, 2.0 * k, HX_b8452a, k, 1.6)
			draw_poly(canvas, PackedVector2Array([
				Vector2(-11.0 * k, -46.0 * k),
				Vector2(-1.0 * k, -55.0 * k),
				Vector2(9.0 * k, -46.0 * k),
			]), HX_ffd34d, k, 1.4)
			# Head, ear, trunk, tusk (pivots on strike when motion is active)
			var head_xf := f_xf
			if is_motion and absf(strike) > 0.001:
				head_xf = f_xf * Transform2D(0.0, Vector2(18.0 * k, -28.0 * k)) * Transform2D(strike * 0.28, Vector2.ZERO) * Transform2D(0.0, Vector2(-18.0 * k, 28.0 * k))
				canvas.draw_set_transform_matrix(head_xf)
			canvas.draw_circle(Vector2(19.0 * k, -28.0 * k), 11.0 * k, body_col)
			canvas.draw_arc(Vector2(19.0 * k, -28.0 * k), 11.0 * k, 0.0, TAU, 16, INK, _outline_w(k, 1.8))
			var ear := sin(phase * 0.7) * 0.15
			canvas.draw_set_transform_matrix(head_xf * Transform2D(ear + 0.2, Vector2(15.0 * k, -29.0 * k)))
			draw_ellipse(canvas, -3.0 * k, 0.0, 7.0 * k, 10.0 * k, mix_c(HX_85829a, Color.WHITE, fl), k, 1.5, 14)
			canvas.draw_set_transform_matrix(head_xf)
			var thrust := strike if is_motion else (sin((blow / 0.3) * PI) if blow < 0.3 else 0.0)
			var tr0 := Vector2(26.0 * k, -26.0 * k)
			var tr1 := Vector2((32.0 + thrust * 8.0) * k, (-14.0 + thrust * 2.0) * k)
			var tr2 := Vector2((28.0 + thrust * 10.0) * k, (-4.0 - thrust * 8.0) * k)
			draw_quad_curve(canvas, tr0, tr1, tr2, INK, _outline_w(k, 7.0), 8)
			draw_quad_curve(canvas, tr0, tr1, tr2, body_col, _outline_w(k, 5.0), 8)
			var tu0 := Vector2(24.0 * k, -21.0 * k)
			var tu1 := Vector2((31.0 + thrust * 5.0) * k, -19.0 * k)
			var tu2 := Vector2((33.0 + thrust * 6.0) * k, -25.0 * k)
			draw_quad_curve(canvas, tu0, tu1, tu2, INK, _outline_w(k, 3.4), 6)
			draw_quad_curve(canvas, tu0, tu1, tu2, HX_fffaf0, _outline_w(k, 2.2), 6)
			canvas.draw_circle(Vector2(22.0 * k, -31.0 * k), 1.6 * k, HX_2a160c)

		"vanara":
			var fur := mix_c(HX_9a5b2e, Color.WHITE, fl)
			draw_quad_curve(canvas, Vector2(-5.0 * k, -8.0 * k), Vector2(-16.0 * k, -10.0 * k), Vector2(-14.0 * k, -22.0 * k + sin(phase) * 2.0 * k), INK, _outline_w(k, 3.4), 6)
			draw_quad_curve(canvas, Vector2(-5.0 * k, -8.0 * k), Vector2(-16.0 * k, -10.0 * k), Vector2(-14.0 * k, -22.0 * k + sin(phase) * 2.0 * k), HX_9a5b2e, _outline_w(k, 2.0), 6)
			draw_ellipse(canvas, 0.0, -11.0 * k, 7.0 * k, 8.0 * k, fur, k, 1.8, 14)
			canvas.draw_circle(Vector2(0.0, -22.0 * k), 6.5 * k, fur)
			canvas.draw_arc(Vector2(0.0, -22.0 * k), 6.5 * k, 0.0, TAU, 14, INK, _outline_w(k, 1.8))
			draw_ellipse(canvas, 2.0 * k, -21.0 * k, 4.5 * k, 3.8 * k, HX_f2c79a, k, 0.0, 12)
			canvas.draw_circle(Vector2(1.0 * k, -22.5 * k), 1.1 * k, HX_2a160c)
			canvas.draw_circle(Vector2(4.0 * k, -22.5 * k), 1.1 * k, HX_2a160c)
			# Overhead rock; with motion it drops through the leap-slam.
			var slam := maxf(0.0, strike) if is_motion else 0.0
			var crouch := maxf(0.0, -strike) if is_motion else 0.0
			draw_poly(canvas, PackedVector2Array([
				Vector2(-8.0 * k, (-32.0 + slam * 10.0 - crouch * 4.0) * k),
				Vector2(-4.0 * k, (-41.0 + slam * 14.0 - crouch * 3.0) * k),
				Vector2(6.0 * k, (-42.0 + slam * 14.0 - crouch * 3.0) * k),
				Vector2(10.0 * k, (-34.0 + slam * 12.0 - crouch * 4.0) * k),
				Vector2(4.0 * k, (-29.0 + slam * 10.0 - crouch * 4.0) * k),
			]), HX_8f8d86, k, 1.8)
			canvas.draw_line(Vector2(-5.0 * k, -16.0 * k), Vector2(-6.0 * k, (-31.0 + slam * 12.0) * k), INK, _outline_w(k, 3.0))
			canvas.draw_line(Vector2(5.0 * k, -16.0 * k), Vector2(7.0 * k, (-31.0 + slam * 12.0) * k), INK, _outline_w(k, 3.0))

		"setu_vanara":
			var fur := mix_c(HX_b5733a, Color.WHITE, fl)
			# Tail
			var tail_y := -17.0 * k + sin(phase) * 2.0 * k
			draw_quad_curve(canvas, Vector2(-5.0 * k, -8.0 * k), Vector2(-15.0 * k, -7.0 * k), Vector2(-14.0 * k, tail_y), INK, _outline_w(k, 3.4), 6)
			draw_quad_curve(canvas, Vector2(-5.0 * k, -8.0 * k), Vector2(-15.0 * k, -7.0 * k), Vector2(-14.0 * k, tail_y), HX_b5733a, _outline_w(k, 2.0), 6)
			# Legs
			for s in [-1.0, 1.0]:
				var sf := float(s)
				var walk_dx := sin(stride) * sf * 2.5 * k if walking else 0.0
				draw_round_rect(canvas, -2.2 * k + sf * 3.0 * k + walk_dx, -7.0 * k, 4.4 * k, 8.0 * k, 2.0 * k, fur, k, 1.2)
			# Timber beam slung across the back, with a pale sawn end.
			var beam_xf := f_xf * Transform2D(-0.35, Vector2(-1.0 * k, -18.0 * k))
			canvas.draw_set_transform_matrix(beam_xf)
			draw_round_rect(canvas, -17.0 * k, -3.0 * k, 34.0 * k, 6.0 * k, 1.5 * k, HX_8a5a2b, k, 1.6)
			draw_ellipse(canvas, 16.0 * k, 0.0, 1.8 * k, 3.0 * k, HX_e2bd84, k, 1.1, 10)
			canvas.draw_set_transform_matrix(f_xf)
			# Body with a saffron waistcloth
			draw_ellipse(canvas, 0.0, -12.5 * k, 6.6 * k, 8.0 * k, fur, k, 1.8, 14)
			draw_round_rect(canvas, -6.8 * k, -10.0 * k, 13.6 * k, 5.0 * k, 2.0 * k, HX_e87b28, k, 1.2)
			# Head, face and headband
			canvas.draw_circle(Vector2(0.0, -24.0 * k), 6.3 * k, fur)
			canvas.draw_arc(Vector2(0.0, -24.0 * k), 6.3 * k, 0.0, TAU, 14, INK, _outline_w(k, 1.8))
			draw_ellipse(canvas, 2.0 * k, -22.6 * k, 4.3 * k, 3.6 * k, HX_ffe0a0, k, 0.0, 12)
			canvas.draw_rect(Rect2(-6.0 * k, -28.4 * k, 12.0 * k, 2.4 * k), HX_e87b28, true)
			canvas.draw_circle(Vector2(1.0 * k, -23.8 * k), 1.0 * k, HX_2a160c)
			canvas.draw_circle(Vector2(4.0 * k, -23.8 * k), 1.0 * k, HX_2a160c)
			# Mallet arm
			canvas.draw_set_transform_matrix(f_xf * Transform2D(swing, Vector2(5.0 * k, -16.0 * k)))
			canvas.draw_line(Vector2.ZERO, Vector2(0.0, -14.0 * k), INK, _outline_w(k, 3.8))
			canvas.draw_line(Vector2.ZERO, Vector2(0.0, -14.0 * k), HX_c79a5c, _outline_w(k, 2.2))
			draw_round_rect(canvas, -5.5 * k, -18.5 * k, 11.0 * k, 6.5 * k, 1.5 * k, HX_7a4a22, k, 1.5)

		"mahagaja":
			var body_col := mix_c(HX_dce4ee, Color.WHITE, fl)
			var leg_col := mix_c(HX_d4dce8, Color.WHITE, fl)
			for leg in [[-16.0, 0.0], [-7.0, 2.0], [9.0, 1.0], [17.0, 3.0]]:
				var st := maxf(0.0, sin(stride + float(leg[1]))) * 3.0 * k if walking else 0.0
				draw_round_rect(canvas, float(leg[0]) * k - 4.4 * k, -15.0 * k - st, 9.2 * k, 15.0 * k, 3.0 * k, leg_col, k, 1.6)
			draw_ellipse(canvas, 0.0, -26.0 * k, 25.0 * k, 16.5 * k, body_col, k, 2.0, 18)
			draw_poly(canvas, PackedVector2Array([
				Vector2(-16.0 * k, -38.0 * k),
				Vector2(12.0 * k, -38.0 * k),
				Vector2(14.0 * k, -20.0 * k),
				Vector2(-1.0 * k, -16.5 * k),
				Vector2(-18.0 * k, -20.0 * k),
			]), HX_ffd452, k, 1.6)
			canvas.draw_rect(Rect2(-17.0 * k, -23.0 * k, 30.0 * k, 2.6 * k), HX_fff4c0, true)
			draw_round_rect(canvas, -10.0 * k, -52.0 * k, 18.0 * k, 11.0 * k, 2.0 * k, HX_e0b43a, k, 1.6)
			draw_poly(canvas, PackedVector2Array([
				Vector2(-12.0 * k, -52.0 * k),
				Vector2(-1.0 * k, -62.0 * k),
				Vector2(10.0 * k, -52.0 * k),
			]), HX_ffd452, k, 1.4)
			var head_xf := f_xf
			if is_motion and absf(strike) > 0.001:
				head_xf = f_xf * Transform2D(0.0, Vector2(20.0 * k, -31.0 * k)) * Transform2D(strike * 0.3, Vector2.ZERO) * Transform2D(0.0, Vector2(-20.0 * k, 31.0 * k))
				canvas.draw_set_transform_matrix(head_xf)
			canvas.draw_circle(Vector2(21.0 * k, -31.0 * k), 12.0 * k, leg_col)
			canvas.draw_arc(Vector2(21.0 * k, -31.0 * k), 12.0 * k, 0.0, TAU, 16, INK, _outline_w(k, 1.8))
			var ear := sin(phase * 0.7) * 0.15
			canvas.draw_set_transform_matrix(head_xf * Transform2D(ear + 0.2, Vector2(16.0 * k, -32.0 * k)))
			draw_ellipse(canvas, -3.0 * k, 0.0, 8.0 * k, 11.0 * k, mix_c(HX_c5ceda, Color.WHITE, fl), k, 1.5, 14)
			canvas.draw_set_transform_matrix(head_xf)
			var thrust := strike if is_motion else (sin((blow / 0.3) * PI) if blow < 0.3 else 0.0)
			var tr0 := Vector2(28.0 * k, -28.0 * k)
			var tr1 := Vector2((35.0 + thrust * 8.0) * k, (-15.0 + thrust * 2.0) * k)
			var tr2 := Vector2((30.0 + thrust * 10.0) * k, (-4.0 - thrust * 8.0) * k)
			draw_quad_curve(canvas, tr0, tr1, tr2, INK, _outline_w(k, 7.4), 8)
			draw_quad_curve(canvas, tr0, tr1, tr2, leg_col, _outline_w(k, 5.2), 8)
			for tusk in [[26.0, -24.0], [28.0, -20.0], [25.0, -18.0], [29.0, -16.0]]:
				var tx := float(tusk[0])
				var ty := float(tusk[1])
				var u0 := Vector2(tx * k, ty * k)
				var u1 := Vector2((tx + 8.0 + thrust * 5.0) * k, (ty + 2.0) * k)
				var u2 := Vector2((tx + 10.0 + thrust * 6.0) * k, (ty - 4.0) * k)
				draw_quad_curve(canvas, u0, u1, u2, INK, _outline_w(k, 2.6), 6)
				draw_quad_curve(canvas, u0, u1, u2, HX_fffaf0, _outline_w(k, 1.6), 6)
			canvas.draw_circle(Vector2(24.0 * k, -34.0 * k), 1.7 * k, HX_2a160c)

		"mantrika":
			for s in [-1.0, 1.0]:
				var sf := float(s)
				var walk_dx := sin(stride) * sf * 2.2 * k if walking else 0.0
				draw_round_rect(canvas, -3.0 * k + sf * 3.0 * k + walk_dx, -7.0 * k, 4.4 * k, 8.0 * k, 2.0 * k, HX_3a2458, k, 1.2)
			draw_poly(canvas, PackedVector2Array([
				Vector2(-8.0 * k, -20.0 * k),
				Vector2(8.0 * k, -20.0 * k),
				Vector2(10.0 * k, -6.0 * k),
				Vector2(-10.0 * k, -6.0 * k),
			]), mix_c(HX_7a3db8, Color.WHITE, fl), k, 1.7)
			canvas.draw_rect(Rect2(-8.0 * k, -12.0 * k, 16.0 * k, 2.2 * k), HX_ffd452, true)
			draw_round_rect(canvas, -7.0 * k, -22.0 * k, 14.0 * k, 12.0 * k, 4.0 * k, mix_c(HX_8b4dcc, Color.WHITE, fl), k, 1.6)
			_draw_head(canvas, k, 0.0, -27.0 * k, 6.4 * k, mix_c(HX_f0c07a, Color.WHITE, fl), HX_7a3db8, Color("#e5a8ff"))
			var q_draw := float(p.get("draw", 0.0)) if is_motion else 0.0
			var glow := clampf(0.45 + q_draw * 0.55, 0.0, 1.0) if is_motion else (0.65 + sin(phase * 2.0) * 0.25)
			var staff_rot := (-0.3 * q_draw + strike * 0.55) if is_motion else (swing * 0.35)
			canvas.draw_set_transform_matrix(f_xf * Transform2D(staff_rot, Vector2(8.0 * k, -16.0 * k)))
			canvas.draw_line(Vector2(0.0, 8.0 * k), Vector2(0.0, -22.0 * k), INK, _outline_w(k, 3.2))
			canvas.draw_line(Vector2(0.0, 8.0 * k), Vector2(0.0, -22.0 * k), HX_6b3e1f, _outline_w(k, 1.8))
			canvas.draw_circle(Vector2(0.0, -24.0 * k), 4.4 * k, Color(229.0 / 255.0, 168.0 / 255.0, 1.0, glow))
			canvas.draw_circle(Vector2(0.0, -24.0 * k), 2.2 * k, HX_fff4ff)

		"narayani":
			for s in [-1.0, 1.0]:
				var sf := float(s)
				var walk_dx := sin(stride) * sf * 2.5 * k if walking else 0.0
				draw_round_rect(canvas, -3.0 * k + sf * 3.0 * k + walk_dx, -7.0 * k, 4.5 * k, 8.0 * k, 2.0 * k, HX_1a3358, k, 1.2)
			var n_brace := float(p.get("shieldBrace", 0.0)) if is_motion else 0.0
			if n_brace <= 0.15:
				_draw_narayani_shield(canvas, k, 0.0, fl)
			draw_round_rect(canvas, -7.0 * k, -21.0 * k, 14.0 * k, 15.0 * k, 4.0 * k, mix_c(HX_1f5aa6, Color.WHITE, fl), k, 1.8)
			canvas.draw_rect(Rect2(-7.0 * k, -11.0 * k, 14.0 * k, 2.4 * k), HX_ffd84d, true)
			if n_brace > 0.15:
				_draw_narayani_shield(canvas, k, 10.5 + n_brace * 4.5, fl)
			_draw_head(canvas, k, 0.0, -26.0 * k, 6.6 * k, mix_c(HX_f0c07a, Color.WHITE, fl), HX_1f5aa6, HX_ffd84d)
			var spear_rot := (0.35 + strike * 0.85) if is_motion else (swing * 0.55)
			var spear_push := strike * 6.0 * k if is_motion else 0.0
			canvas.draw_set_transform_matrix(f_xf * Transform2D(spear_rot, Vector2(6.0 * k, -16.0 * k)))
			canvas.draw_line(Vector2(0.0, 10.0 * k - spear_push), Vector2(0.0, -22.0 * k - spear_push), INK, _outline_w(k, 3.4))
			canvas.draw_line(Vector2(0.0, 10.0 * k - spear_push), Vector2(0.0, -22.0 * k - spear_push), HX_dfe8f0, _outline_w(k, 1.8))
			canvas.draw_colored_polygon(PackedVector2Array([
				Vector2(0.0, -26.0 * k - spear_push),
				Vector2(-3.0 * k, -20.0 * k - spear_push),
				Vector2(3.0 * k, -20.0 * k - spear_push),
			]), HX_e6eef5)

		"garuda":
			var wing_v := float(p.get("wing", 0.0))
			var flap := wing_v * 0.55 if is_motion else sin(phase) * (0.55 if walking else 0.22)
			var bank := 0.0 if is_motion else (sin(phase * 0.5) * 0.12 if walking else 0.0)
			var g_xf := f_xf * Transform2D(bank, Vector2.ZERO)
			var body_col := mix_c(HX_d99b26, Color.WHITE, fl)
			for side in [-1.0, 1.0]:
				var sf := float(side)
				canvas.draw_set_transform_matrix(g_xf * Transform2D(sf * (0.35 + flap), Vector2(sf * 4.0 * k, -16.0 * k)))
				draw_poly(canvas, PackedVector2Array([
					Vector2.ZERO,
					Vector2(sf * 12.0 * k, -6.0 * k),
					Vector2(sf * 26.0 * k, 2.0 * k),
					Vector2(sf * 13.0 * k, 4.0 * k),
					Vector2(0.0, 3.0 * k),
				]), body_col, k, 1.5)
			canvas.draw_set_transform_matrix(g_xf)
			draw_ellipse(canvas, 0.0, -14.0 * k, 9.0 * k, 7.0 * k, body_col, k, 1.7, 16)
			draw_ellipse(canvas, 1.0 * k, -13.0 * k, 5.5 * k, 4.2 * k, mix_c(HX_fff0a8, Color.WHITE, fl), k, 0.0, 14)
			canvas.draw_circle(Vector2(7.0 * k, -18.0 * k), 5.2 * k, mix_c(HX_e0a830, Color.WHITE, fl))
			canvas.draw_arc(Vector2(7.0 * k, -18.0 * k), 5.2 * k, 0.0, TAU, 14, INK, _outline_w(k, 1.5))
			draw_poly(canvas, PackedVector2Array([
				Vector2(11.0 * k, -18.0 * k),
				Vector2(17.0 * k, -16.5 * k),
				Vector2(11.0 * k, -15.0 * k),
			]), HX_f2c14e, k, 1.1)
			canvas.draw_circle(Vector2(8.2 * k, -19.0 * k), 1.1 * k, HX_2a160c)
			if is_motion:
				var talon := maxf(0.0, strike)
				canvas.draw_line(Vector2(2.0 * k, -8.0 * k), Vector2((6.0 + talon * 8.0) * k, (-4.0 + talon * 6.0) * k), INK, _outline_w(k, 2.2))
				canvas.draw_line(Vector2(-1.0 * k, -8.0 * k), Vector2((3.0 + talon * 8.0) * k, (-3.0 + talon * 6.0) * k), INK, _outline_w(k, 2.2))
				canvas.draw_line(Vector2(2.0 * k, -8.0 * k), Vector2((6.0 + talon * 8.0) * k, (-4.0 + talon * 6.0) * k), HX_f2c14e, _outline_w(k, 1.2))
				canvas.draw_line(Vector2(-1.0 * k, -8.0 * k), Vector2((3.0 + talon * 8.0) * k, (-3.0 + talon * 6.0) * k), HX_f2c14e, _outline_w(k, 1.2))

	canvas.draw_set_transform_matrix(base_xf)


# --- Spell Emblems ------------------------------------------------------------------------------

static func draw_spell_emblem(canvas: Object, k: float, x: float, y: float, id: String, color: Color) -> void:
	var r := 17.0 * k
	canvas.draw_circle(Vector2(x, y), r, color)
	canvas.draw_circle(Vector2(x - r * 0.22, y - r * 0.22), r * 0.55, shade(color, 0.35))
	canvas.draw_arc(Vector2(x, y), r, 0.0, TAU, 20, INK, _outline_w(k, 2.0))
	var icon_col := HX_fffaf0
	match id:
		"agneya":
			draw_poly(canvas, PackedVector2Array([
				Vector2(x, y - 10.0 * k),
				Vector2(x + 6.5 * k, y + 1.0 * k),
				Vector2(x + 4.0 * k, y + 8.0 * k),
				Vector2(x, y + 10.0 * k),
				Vector2(x - 4.0 * k, y + 8.0 * k),
				Vector2(x - 6.5 * k, y + 1.0 * k),
			]), icon_col, k, 1.4)
		"indra":
			draw_poly(canvas, PackedVector2Array([
				Vector2(x + 3.0 * k, y - 11.0 * k),
				Vector2(x - 6.0 * k, y + 1.0 * k),
				Vector2(x, y + 1.0 * k),
				Vector2(x - 3.0 * k, y + 11.0 * k),
				Vector2(x + 7.0 * k, y - 2.0 * k),
				Vector2(x + 1.0 * k, y - 2.0 * k),
			]), icon_col, k, 1.4)
		"vayavya":
			canvas.draw_arc(Vector2(x, y), 7.5 * k, 0.3, PI * 1.7, 16, INK, _outline_w(k, 4.5))
			canvas.draw_arc(Vector2(x, y), 7.5 * k, 0.3, PI * 1.7, 16, icon_col, _outline_w(k, 2.6))
		"parvata":
			draw_poly(canvas, PackedVector2Array([
				Vector2(x, y - 10.0 * k),
				Vector2(x + 10.0 * k, y + 8.0 * k),
				Vector2(x - 10.0 * k, y + 8.0 * k),
			]), icon_col, k, 1.4)
		"sammohana":
			canvas.draw_arc(Vector2(x + 1.0 * k, y), 8.0 * k, 0.5, PI * 1.85, 16, INK, _outline_w(k, 4.2))
			canvas.draw_arc(Vector2(x + 1.0 * k, y), 8.0 * k, 0.5, PI * 1.85, 16, icon_col, _outline_w(k, 2.5))
		"pratibimba":
			# Twin crystals either side of a mirror line: the reflection in glassy cyan, the original in white.
			draw_poly(canvas, PackedVector2Array([
				Vector2(x + 6.0 * k, y - 10.0 * k),
				Vector2(x + 10.5 * k, y),
				Vector2(x + 6.0 * k, y + 10.0 * k),
				Vector2(x + 1.5 * k, y),
			]), Color("#a8f6ff"), k, 1.4)
			canvas.draw_line(Vector2(x, y - 12.0 * k), Vector2(x, y + 12.0 * k), INK, _outline_w(k, 1.6))
			draw_poly(canvas, PackedVector2Array([
				Vector2(x - 6.0 * k, y - 10.0 * k),
				Vector2(x - 10.5 * k, y),
				Vector2(x - 6.0 * k, y + 10.0 * k),
				Vector2(x - 1.5 * k, y),
			]), icon_col, k, 1.4)
		_:
			draw_poly(canvas, PackedVector2Array([
				Vector2(x, y - 11.0 * k),
				Vector2(x + 6.5 * k, y + 1.5 * k),
				Vector2(x + 6.0 * k, y + 6.5 * k),
				Vector2(x, y + 10.5 * k),
				Vector2(x - 6.0 * k, y + 6.5 * k),
				Vector2(x - 6.5 * k, y + 1.5 * k),
			]), icon_col, k, 1.4)
