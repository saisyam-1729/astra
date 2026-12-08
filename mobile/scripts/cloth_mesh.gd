class_name ClothMesh
extends Polygon2D
## Real-time 2D Verlet cloth mesh mapped to a sub-region of a warrior's sprite atlas.
## Replaces a rigid Sprite2D for flowing parts (`skirt`, `sash`) while preserving exact atlas UVs,
## CanvasTexture normal-map lighting, and hit-flash shaders.

const COLS := 4
const ROWS := 5
const DAMPING := 0.90
const ITERATIONS := 2

var _rest := PackedVector2Array()
var _pos := PackedVector2Array()
var _prev := PackedVector2Array()
var _seg_x := 1.0
var _seg_y := 1.0
var _t := 0.0
var _stiffness := 18.0
var _wind_scale := 1.0
var _flutter := 28.0
var _gravity := 110.0
var _impulse := Vector2.ZERO
var _last_anchor := Vector2.ZERO
var _has_anchor := false


## Initializes the subdivided grid from atlas pixel rect `region`, joint `anchor`, and world scale `s`.
func setup_part(
	tex: Texture2D,
	mat: Material,
	region: Rect2,
	anchor: Vector2,
	s: float,
	stiffness := 18.0,
	wind_scale := 1.0,
	flutter := 28.0
) -> void:
	texture = tex
	material = mat
	texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	_stiffness = stiffness
	_wind_scale = wind_scale
	_flutter = flutter

	var w := region.size.x * s
	var h := region.size.y * s
	_seg_x = maxf(w / float(COLS), 1.0)
	_seg_y = maxf(h / float(ROWS), 1.0)

	var count := (COLS + 1) * (ROWS + 1)
	_rest.resize(count)
	_pos.resize(count)
	_prev.resize(count)
	var uvs := PackedVector2Array()
	uvs.resize(count)

	for iy in range(ROWS + 1):
		var vf := float(iy) / float(ROWS)
		for ix in range(COLS + 1):
			var uf := float(ix) / float(COLS)
			var idx := iy * (COLS + 1) + ix
			var p := Vector2((uf * region.size.x - anchor.x) * s, (vf * region.size.y - anchor.y) * s)
			_rest[idx] = p
			_pos[idx] = p
			_prev[idx] = p
			uvs[idx] = Vector2(region.position.x + uf * region.size.x, region.position.y + vf * region.size.y)

	var tris: Array = []
	for iy in range(ROWS):
		for ix in range(COLS):
			var i0 := iy * (COLS + 1) + ix
			var i1 := i0 + 1
			var i2 := i0 + (COLS + 1)
			var i3 := i2 + 1
			tris.append(PackedInt32Array([i0, i1, i3]))
			tris.append(PackedInt32Array([i0, i3, i2]))

	uv = uvs
	polygon = _pos
	polygons = tris


## Injects an external wind/shockwave velocity burst in local coordinates.
func add_impulse(vec: Vector2) -> void:
	_impulse += vec


## Advances the Verlet cloth solver. `local_wind` is horizontal wind in the warrior's facing frame.
func step_cloth(
	anchor_world: Vector2,
	local_wind: float,
	delta: float,
	phase_offset := 0.0
) -> void:
	if _pos.is_empty():
		return
	var dt := clampf(delta, 0.001, 0.033)
	_t += dt

	# Inertial drag from warrior movement / recoil / lean.
	var drag := Vector2.ZERO
	if _has_anchor:
		var vel := (anchor_world - _last_anchor) / dt
		drag = -vel.limit_length(420.0) * 0.45
	_last_anchor = anchor_world
	_has_anchor = true

	var wind_x := clampf(local_wind, -90.0, 90.0) * 1.4 * _wind_scale
	var dt2 := dt * dt

	for iy in range(ROWS + 1):
		var vf := float(iy) / float(ROWS)
		for ix in range(COLS + 1):
			var idx := iy * (COLS + 1) + ix
			if iy == 0:
				_pos[idx] = _rest[idx]
				_prev[idx] = _rest[idx]
				continue
			var cur := _pos[idx]
			var vel := (cur - _prev[idx]) * DAMPING
			_prev[idx] = cur

			# Traveling ripple wave along the length of the sash / dhoti.
			var wave := sin(_t * (5.2 + absf(local_wind) * 0.04) - vf * 4.2 + float(ix) * 0.65 + phase_offset)
			var lift := -absf(wind_x) * 0.18 * vf + cos(_t * 3.8 - vf * 3.1 + phase_offset) * _flutter * 0.25 * vf
			var force := Vector2(
				wind_x * (0.35 + 0.65 * vf) + wave * _flutter * vf,
				_gravity * 0.35 * vf + lift
			)
			# Soft restorative spring keeps the silhouette legible while letting the tail whip freely.
			force += (_rest[idx] - cur) * (_stiffness * (1.15 - 0.65 * vf))
			force += (drag + _impulse) * vf

			_pos[idx] = cur + vel + force * dt2

	_impulse = _impulse.lerp(Vector2.ZERO, minf(1.0, dt * 10.0))

	# Structural distance constraints (2 iterations is plenty for a 4x5 mobile cloth grid).
	for _it in range(ITERATIONS):
		for iy in range(ROWS + 1):
			for ix in range(COLS + 1):
				var idx := iy * (COLS + 1) + ix
				if iy < ROWS:
					_constrain(idx, idx + (COLS + 1), _seg_y, iy == 0)
				if ix < COLS and iy > 0:
					_constrain(idx, idx + 1, _seg_x, false)

	polygon = _pos


func _constrain(a: int, b: int, rest_len: float, pin_a: bool) -> void:
	var pa := _pos[a]
	var pb := _pos[b]
	var d := pb - pa
	var dist := d.length()
	if dist < 1e-4:
		return
	var diff := (dist - rest_len) / dist
	if pin_a:
		_pos[b] = pb - d * diff
	else:
		var half := d * (diff * 0.5)
		_pos[a] = pa + half
		_pos[b] = pb - half
