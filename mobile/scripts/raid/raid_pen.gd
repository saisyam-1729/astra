class_name RaidPen
extends RefCounted
## Collects the raid's procedural art into one triangle list, so a whole layer of buildings,
## troops and props costs one draw call instead of thousands.
##
## It answers the CanvasItem drawing calls the art uses (draw_colored_polygon, draw_line,
## draw_polyline, draw_multiline, draw_arc, draw_circle, draw_rect, draw_set_transform_matrix),
## so RaidArt draws into it unchanged. Shapes keep their order: later shapes cover earlier ones,
## outlines included, exactly as with direct drawing. Lines are drawn as quads with square caps
## (no anti-aliasing).

var xf := Transform2D.IDENTITY
var _scale := 1.0
var _pts := PackedVector2Array()
var _cols := PackedColorArray()
var _idx := PackedInt32Array()
## Troop animation frames drawn so far (see RaidArt.draw_troop); clear it when the scale changes.
var sprites: Dictionary = {}


func reset(base: Transform2D) -> void:
	_pts.clear()
	_cols.clear()
	draw_set_transform_matrix(base)


func vertex_count() -> int:
	return _cols.size()


func tint_since(from_idx: int, tint: Color, mix_amt: float, alpha_mul: float) -> void:
	for i in range(from_idx, _cols.size()):
		var c: Color = _cols[i]
		_cols[i] = Color(
			lerpf(c.r, tint.r, mix_amt),
			lerpf(c.g, tint.g, mix_amt),
			lerpf(c.b, tint.b, mix_amt),
			c.a * alpha_mul
		)


func draw_set_transform_matrix(m: Transform2D) -> void:
	xf = m
	_scale = sqrt(absf(m.determinant()))


## Draws everything collected so far onto `canvas` (whose own transform should be identity),
## then empties the pen.
func flush(canvas: CanvasItem) -> void:
	var n := _pts.size()
	if n >= 3:
		if _idx.size() < n:
			var from := _idx.size()
			_idx.resize(n * 2)
			for i in range(from, n * 2):
				_idx[i] = i
		RenderingServer.canvas_item_add_triangle_array(canvas.get_canvas_item(), _idx.slice(0, n), _pts, _cols)
	_pts.clear()
	_cols.clear()


func _push(tri_pts: PackedVector2Array, col: Color) -> void:
	var c := PackedColorArray()
	c.resize(tri_pts.size())
	c.fill(col)
	_pts.append_array(tri_pts)
	_cols.append_array(c)


## Draws `fn` (which draws into this pen) once and keeps its triangles, untransformed, in
## `cache` under `key`; afterwards replays them. For art whose look does not change frame to frame.
func cached(cache: Dictionary, key: Variant, fn: Callable, offset: Vector2 = Vector2.ZERO) -> void:
	var hit: Array = cache.get(key, [])
	if hit.is_empty():
		var keep := xf
		draw_set_transform_matrix(Transform2D.IDENTITY)
		var from := _pts.size()
		fn.call()
		hit = [_pts.slice(from), _cols.slice(from)]
		_pts.resize(from)
		_cols.resize(from)
		cache[key] = hit
		draw_set_transform_matrix(keep)
	if offset == Vector2.ZERO:
		add_triangles(hit[0], hit[1])
	else:
		_pts.append_array((xf * Transform2D(0.0, offset)) * (hit[0] as PackedVector2Array))
		_cols.append_array(hit[1])


## Triangles appended as they are, already in screen space, with a colour per vertex.
func add_triangles(tri_pts: PackedVector2Array, tri_cols: PackedColorArray) -> void:
	_pts.append_array(xf * tri_pts)
	_cols.append_array(tri_cols)


func _fill(p: PackedVector2Array, col: Color, convex: bool) -> void:
	var n := p.size()
	if n < 3:
		return
	if n == 3:
		_push(p, col)
		return
	var tris := PackedVector2Array()
	if not convex:
		var idx := Geometry2D.triangulate_polygon(p)
		if not idx.is_empty():
			tris.resize(idx.size())
			for i in range(idx.size()):
				tris[i] = p[idx[i]]
			_push(tris, col)
			return
	# Convex (or untriangulable): a fan from the first point.
	tris.resize((n - 2) * 3)
	for i in range(1, n - 1):
		var j := (i - 1) * 3
		tris[j] = p[0]
		tris[j + 1] = p[i]
		tris[j + 2] = p[i + 1]
	_push(tris, col)


func draw_colored_polygon(points: PackedVector2Array, color: Color, _uvs: PackedVector2Array = PackedVector2Array(), _texture: Texture2D = null) -> void:
	_fill(xf * points, color, points.size() <= 4)


## Segments (a0, b0, a1, b1, ...) in screen space as quads `w` wide, extended by half the
## width at both ends so joints between segments close up.
func _segments(p: PackedVector2Array, color: Color, w: float) -> void:
	var count := p.size() / 2
	if count <= 0:
		return
	var h := maxf(0.5, w * 0.5)
	var tris := PackedVector2Array()
	tris.resize(count * 6)
	var used := 0
	for s in range(count):
		var a := p[s * 2]
		var b := p[s * 2 + 1]
		var d := b - a
		var length := d.length()
		if length < 0.0001:
			continue
		d /= length
		var nrm := Vector2(-d.y, d.x) * h
		a -= d * h
		b += d * h
		tris[used] = a + nrm
		tris[used + 1] = b + nrm
		tris[used + 2] = b - nrm
		tris[used + 3] = a + nrm
		tris[used + 4] = b - nrm
		tris[used + 5] = a - nrm
		used += 6
	tris.resize(used)
	_push(tris, color)


func _width(width: float) -> float:
	return (1.0 if width <= 0.0 else width) * _scale


func draw_line(from: Vector2, to: Vector2, color: Color, width: float = -1.0, _antialiased: bool = false) -> void:
	_segments(PackedVector2Array([xf * from, xf * to]), color, _width(width))


func draw_multiline(points: PackedVector2Array, color: Color, width: float = -1.0, _antialiased: bool = false) -> void:
	_segments(xf * points, color, _width(width))


func draw_polyline(points: PackedVector2Array, color: Color, width: float = -1.0, _antialiased: bool = false) -> void:
	var n := points.size()
	if n < 2:
		return
	var t := xf * points
	var pairs := PackedVector2Array()
	pairs.resize((n - 1) * 2)
	for i in range(n - 1):
		pairs[i * 2] = t[i]
		pairs[i * 2 + 1] = t[i + 1]
	_segments(pairs, color, _width(width))


func draw_arc(center: Vector2, radius: float, start_angle: float, end_angle: float, point_count: int, color: Color, width: float = -1.0, _antialiased: bool = false) -> void:
	var n := maxi(2, point_count)
	var p := PackedVector2Array()
	p.resize(n)
	for i in range(n):
		var a := lerpf(start_angle, end_angle, float(i) / float(n - 1))
		p[i] = center + Vector2(cos(a), sin(a)) * radius
	draw_polyline(p, color, width)


func draw_circle(pos: Vector2, radius: float, color: Color, filled: bool = true, width: float = -1.0, _antialiased: bool = false) -> void:
	var n := clampi(int(radius * _scale * 0.6) + 8, 10, 28)
	if not filled:
		draw_arc(pos, radius, 0.0, TAU, n + 1, color, width)
		return
	var p := PackedVector2Array()
	p.resize(n)
	for i in range(n):
		var a := TAU * float(i) / float(n)
		p[i] = pos + Vector2(cos(a), sin(a)) * radius
	_fill(xf * p, color, true)


func draw_rect(rect: Rect2, color: Color, filled: bool = true, width: float = -1.0, _antialiased: bool = false) -> void:
	var a := rect.position
	var b := rect.position + Vector2(rect.size.x, 0.0)
	var c := rect.end
	var d := rect.position + Vector2(0.0, rect.size.y)
	if filled:
		_fill(xf * PackedVector2Array([a, b, c, d]), color, true)
	else:
		draw_polyline(PackedVector2Array([a, b, c, d, a]), color, width)
