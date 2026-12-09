class_name BattleArt
extends RefCounted
## Painted battlefield art for Battle (port of scene.ts, horses.ts, effects.ts and the projectile
## drawing in world.ts / rigs.ts): parallax sky, mountains, camp, ground and foreground; the
## harnessed horse teams; arrow, serpent, eagle, boulder, lightning, disc and sun shafts;
## additive Supreme shafts, trails and the four-by-four effect bursts.

const WORLD_W := 1680.0
const WORLD_H := 720.0
## How far above the world's top edge the sky painting must reach.
const SKY_OVERSCAN := 160.0
const GROUND_Y := 720.0
const CORE_W := 1600.0
const GROUND_RIDGE := 49.0

# Horse atlas (tools/build_horses.py): body, hind leg, fore leg and the pawing leg.
const HORSE_BODY := Rect2(0, 0, 724, 320)
const HORSE_HIND := Rect2(0, 320, 154, 268)
const HORSE_FORE := Rect2(0, 588, 122, 254)
const HORSE_PAW := Rect2(0, 842, 172, 258)
const HIND_AT := Vector2(130, 235)
const FORE_AT := Vector2(430, 235)
const PAW_AT := Vector2(418, 235)
const HORSE_FEET := 503.0
const HORSE_SCALE := 0.3
const HORSE_AHEAD := 84.0
const HORSE_GROUND := 95.0

const FX2 := {"clash": 0, "cosmic": 1, "wound": 2, "block": 3}
const SUPREMES := ["brahma", "pashupata", "vajra", "narayana", "vasavi", "vaishnava", "brahmashira"]

static var _cache: Dictionary = {}
static var _add_mat: CanvasItemMaterial


static func tex(name: String) -> Texture2D:
	if not _cache.has(name):
		var path := "res://assets/sprites/%s.webp" % name
		_cache[name] = load(path) if ResourceLoader.exists(path) else null
	return _cache[name]


## A CanvasTexture pairing `<name>.webp` with `<name>-normal.webp` when one exists, so Light2D nodes
## rake across it; otherwise the plain texture.
static func lit_tex(name: String) -> Texture2D:
	var key := name + "#lit"
	if not _cache.has(key):
		var base := tex(name)
		var npath := "res://assets/sprites/%s-normal.webp" % name
		if base != null and ResourceLoader.exists(npath):
			var ct := CanvasTexture.new()
			ct.diffuse_texture = base
			ct.normal_texture = load(npath)
			_cache[key] = ct
		else:
			_cache[key] = base
	return _cache[key]


static func additive() -> CanvasItemMaterial:
	if _add_mat == null:
		_add_mat = CanvasItemMaterial.new()
		_add_mat.blend_mode = CanvasItemMaterial.BLEND_MODE_ADD
	return _add_mat


static func color_of(hex: String, fallback := Color.WHITE) -> Color:
	return Color(hex) if hex.begins_with("#") else fallback


# --- Scenery ------------------------------------------------------------------------------------

## A strip tiled across the world with alternate copies mirrored so the joins are seamless.
static func _tile(ci: CanvasItem, t: Texture2D, base_y: float, scale: float, shift: float, alpha := 1.0) -> void:
	var dw := t.get_width() * scale
	var dh := t.get_height() * scale
	var i := int(floor(-shift / dw)) - 1
	while float(i) * dw + shift < WORLD_W + dw:
		var x := float(i) * dw + shift
		if x <= WORLD_W and x + dw >= 0.0:
			if i % 2 == 0:
				ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
				ci.draw_texture_rect(t, Rect2(x, base_y - dh, dw + 1.0, dh), false, Color(1, 1, 1, alpha))
			else:
				ci.draw_set_transform(Vector2(x + dw, 0.0), 0.0, Vector2(-1, 1))
				ci.draw_texture_rect(t, Rect2(0, base_y - dh, dw + 1.0, dh), false, Color(1, 1, 1, alpha))
		i += 1
	ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)


## Sky, mountains and camp. `cam_x` is the camera's centre so the far layers drift with the pan.
static func paint_sky(ci: CanvasItem, cam_x: float, time: float) -> void:
	ci.draw_rect(Rect2(-400, -400, WORLD_W + 800, WORLD_H + 800), Color(0.12, 0.07, 0.16))
	var sky := tex("scene-sky")
	var mountains := tex("scene-mountains")
	var camp := tex("scene-camp")
	if sky == null or mountains == null or camp == null:
		return
	var par := cam_x - WORLD_W / 2.0
	var k := maxf(WORLD_W / CORE_W, 0.55)
	var sw := maxf(WORLD_W * 1.25, CORE_W * k)
	var sh := float(sky.get_height()) / float(sky.get_width()) * sw
	# Keep the horizon where it is but grow the painting until it reaches above the top of the screen
	# (taller phones and the camera's zoom show more than the 720-unit world); no bare band above it.
	var bottom := WORLD_H * 0.44 + sh / 2.0
	if bottom - sh > -SKY_OVERSCAN:
		var grow := (bottom + SKY_OVERSCAN) / sh
		sw *= grow
		sh *= grow
	var sx := (WORLD_W - sw) / 2.0 - par * 0.02
	ci.draw_texture_rect(sky, Rect2(sx, bottom - sh, sw, sh), false)
	var m_base := WORLD_H * 0.7
	ci.draw_rect(Rect2(-400, m_base - 1.0, WORLD_W + 800, WORLD_H - m_base + 401.0), Color("#2b1722"))
	_tile(ci, mountains, m_base, k * 1.3, -par * 0.06)
	var c_base := WORLD_H * 0.79
	ci.draw_rect(Rect2(-400, c_base - 1.0, WORLD_W + 800, WORLD_H - c_base + 401.0), Color("#150a10"))
	_tile(ci, camp, c_base, k * 1.15, -par * 0.14 + sin(time * 0.4) * 1.5)


## The painted ground tile along the ridge, with the dark earth filled below it.
static func paint_ground(ci: CanvasItem) -> void:
	var img := lit_tex("ground")
	if img == null:
		return
	var tw := float(img.get_width())
	var th := float(img.get_height())
	var top := GROUND_Y - 4.0 - GROUND_RIDGE
	ci.draw_rect(Rect2(-400, top + th - 2.0, WORLD_W + 800, 700), Color("#12080c"))
	var i := 0
	while -400.0 + float(i) * tw < WORLD_W + 400.0:
		var x := -400.0 + float(i) * tw
		if i % 2 == 0:
			ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
			ci.draw_texture_rect(img, Rect2(x, top, tw + 1.0, th), false)
		else:
			ci.draw_set_transform(Vector2(x + tw, 0.0), 0.0, Vector2(-1, 1))
			ci.draw_texture_rect(img, Rect2(0, top, tw + 1.0, th), false)
		i += 1
	ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)


## Foreground grass and wreckage along the bottom, passing faster than the action.
static func paint_fore(ci: CanvasItem, cam_x: float) -> void:
	var fore := tex("scene-fore")
	if fore == null:
		return
	var k := maxf(WORLD_W / CORE_W, 0.55)
	_tile(ci, fore, WORLD_H + 6.0, k * 0.62, -(cam_x - WORLD_W / 2.0) * 0.9, 0.92)


# --- Horses -------------------------------------------------------------------------------------

static func _piece(ci: CanvasItem, t: Texture2D, src: Rect2, at: Vector2, dy := 0.0) -> void:
	ci.draw_texture_rect_region(t, Rect2(at.x, at.y + dy, src.size.x, src.size.y), src)


## The harnessed pair ahead of the chariot; the near forefoot paws when jolted or restless.
static func draw_horses(ci: CanvasItem, a: Dictionary, time: float, bounce: float, reduced := false) -> void:
	var t := tex("horses")
	if t == null:
		return
	var facing: float = a["facing"]
	var hurt: float = a["horse_hit"]
	var down: bool = a["horses_down"]
	var paw := 0.0
	if not reduced and not down:
		var restless := fmod(time * 0.17 + (0.0 if facing > 0.0 else 0.5), 1.0) < 0.09
		if absf(bounce) > 4.0 or restless:
			paw = 0.8
	if hurt > 0.5:
		paw = maxf(paw, 0.6)
	var breathe := 0.0 if (reduced or down) else sin(time * 1.7 + (0.0 if facing > 0.0 else 2.0)) * 1.1
	var bob := 0.0 if reduced else bounce * 0.5
	var origin := Vector2(float(a["x"]) + facing * HORSE_AHEAD - facing * hurt * 7.0, float(a["y"]) + HORSE_GROUND + bob)
	var rot := 0.0
	var tint := Color(1, 1, 1, 1)
	var extra := Vector2.ZERO
	if down:
		extra = Vector2(40, 8)
		rot = 0.16
		tint.a = 0.92
	var sx := -_mirror(facing)
	ci.draw_set_transform_matrix(Transform2D(Vector2(HORSE_SCALE * sx, 0), Vector2(0, HORSE_SCALE), origin + Vector2(extra.x * facing, extra.y)).rotated_local(rot * facing))
	var off_y := -HORSE_FEET + (70.0 if down else 0.0)
	if not down:
		_piece(ci, t, HORSE_HIND, HIND_AT + Vector2(0, off_y))
		if paw > 0.0:
			_piece(ci, t, HORSE_PAW, PAW_AT + Vector2(0, off_y))
		else:
			_piece(ci, t, HORSE_FORE, FORE_AT + Vector2(0, off_y))
	_piece(ci, t, HORSE_BODY, Vector2(0, off_y), breathe / HORSE_SCALE)
	if hurt > 0.02:
		ci.draw_texture_rect_region(t, Rect2(0, off_y + breathe / HORSE_SCALE, HORSE_BODY.size.x, HORSE_BODY.size.y), HORSE_BODY, Color(1, 0.8, 0.7, hurt * 0.5))
	ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)


## Horses are painted facing right; a left-facing team mirrors.
static func _mirror(facing: float) -> float:
	return -1.0 if facing > 0.0 else 1.0


# --- Projectiles --------------------------------------------------------------------------------

static func arrow_row(id: String) -> int:
	if id in ["agni", "bhargava", "vasavi"]:
		return 1
	if id in ["varuna", "parjanya", "somastra"]:
		return 2
	if id in ["naga", "nagapasha"]:
		return 3
	if id in ["vajra", "surya", "shabdavedhi"]:
		return 4
	if id in ["brahma", "narayana", "pashupata", "vaishnava", "brahmashira"]:
		return 5
	return 0


## Row and drawn length in the extra-projectile sheet, or {} for ordinary arrows.
static func special_look(p: Dictionary) -> Dictionary:
	if p.get("disc", false) or p["astra"] == "narayana":
		return {"row": 4, "len": 84.0}
	match p["astra"]:
		"naga":
			return {"row": 0, "len": 150.0}
		"garuda":
			return {"row": 1, "len": 160.0}
		"parvata":
			return {"row": 2, "len": 140.0}
		"vajra":
			return {"row": 3, "len": 150.0}
		"surya":
			return {"row": 5, "len": 150.0}
	return {}


static func effect_row(id: String) -> int:
	match id:
		"agni", "bhargava", "vasavi":
			return 0
		"varuna", "parjanya", "somastra":
			return 1
		"vayu":
			return 2
		"surya", "brahma", "narayana", "pashupata", "vaishnava", "brahmashira", "shabdavedhi", "indra", "vajra":
			return 3
	return -1


## Cell (col, row) in the 4x2 astra-icons sheet, or null for astras without a painted medallion.
const MEDALLION := {
	"agni": [0, 0], "bhargava": [0, 0], "varuna": [1, 0], "parjanya": [1, 0], "vayu": [2, 0], "naga": [3, 0],
	"garuda": [0, 1], "parvata": [1, 1], "vajra": [2, 1], "indra": [2, 1], "surya": [3, 1],
}


## A medallion texture for an astra (an AtlasTexture cell of astra-icons.webp), or null.
static func medallion(id: String) -> Texture2D:
	var sheet := tex("astra-icons")
	if sheet == null or not MEDALLION.has(id):
		return null
	var cell := float(sheet.get_width()) / 4.0
	var at := AtlasTexture.new()
	at.atlas = sheet
	at.region = Rect2(float(MEDALLION[id][0]) * cell, float(MEDALLION[id][1]) * cell, cell, cell)
	return at


## Normal-blend pass: painted arrows and special shafts, head forward.
static func draw_shaft(ci: CanvasItem, p: Dictionary, time: float) -> void:
	var id: String = p["astra"]
	if id in SUPREMES and not p.get("disc", false):
		return  # drawn additively by draw_glow
	var ang := atan2(float(p["vy"]), float(p["vx"]))
	var alpha := 0.45 if p.get("phantom", false) else 1.0
	var col := Color(1, 1, 1, alpha)
	var look := special_look(p)
	if not look.is_empty() and not (p.get("disc", false)):
		var t := tex("astras2")
		if t != null:
			var cell_h := float(t.get_height()) / 6.0
			var len: float = look["len"]
			var h := len * cell_h / float(t.get_width())
			ci.draw_set_transform(Vector2(p["x"], p["y"]), ang, Vector2.ONE)
			ci.draw_texture_rect_region(t, Rect2(-len * 0.88, -h / 2.0, len, h), Rect2(0, int(look["row"]) * cell_h, t.get_width(), cell_h), col)
			ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
			return
	if p.get("disc", false):
		return  # discs are glow-only
	var sheet := tex("astras")
	if sheet == null:
		ci.draw_circle(Vector2(p["x"], p["y"]), p["radius"], col)
		return
	var speed := Vector2(p["vx"], p["vy"]).length()
	var paradox := exp(-float(p["age"]) * 6.5) * 2.6 * minf(1.0, speed / 700.0)
	var wob := sin(float(p["age"]) * 52.0) * paradox * 0.02
	var row_h := float(sheet.get_height()) / 6.0
	ci.draw_set_transform(Vector2(p["x"], p["y"]), ang + wob, Vector2.ONE)
	ci.draw_texture_rect_region(sheet, Rect2(-40, -12, 80, 24), Rect2(0, arrow_row(id) * row_h, sheet.get_width(), row_h), col)
	ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)


## Additive pass: trails, halos, discs and the bespoke Supreme astras (draw with `additive()`).
static func draw_glow(ci: CanvasItem, p: Dictionary, time: float, glow: Color) -> void:
	var id: String = p["astra"]
	var pos := Vector2(p["x"], p["y"])
	var trail: Array = p.get("trail", [])
	if trail.size() > 1:
		var width := 10.0 if id in ["brahma", "pashupata"] else (6.0 if id == "vajra" else (4.0 if id == "vayu" else 2.0))
		for i in range(1, trail.size()):
			var k := float(i) / float(trail.size())
			ci.draw_line(trail[i - 1], trail[i], Color(glow.r, glow.g, glow.b, 0.55 * k), maxf(1.0, width * k), true)
	var ang := atan2(float(p["vy"]), float(p["vx"]))
	var alpha := 0.45 if p.get("phantom", false) else 1.0
	if p.get("disc", false):
		ci.draw_set_transform(pos, time * 18.0 + float(p["id"]), Vector2.ONE)
		ci.draw_arc(Vector2.ZERO, 11.0, 0.0, TAU, 24, Color(0.96, 0.93, 1.0, alpha), 2.0, true)
		for i in range(8):
			var a0 := TAU * float(i) / 8.0
			var d := Vector2.from_angle(a0)
			ci.draw_colored_polygon(PackedVector2Array([d * 9.0 + d.orthogonal() * 2.0, d * 15.0, d * 9.0 - d.orthogonal() * 2.0]), Color(0.84, 0.77, 1.0, alpha))
		ci.draw_circle(Vector2.ZERO, 4.0, Color(1, 1, 1, alpha))
		ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
		return
	ci.draw_set_transform(pos, ang, Vector2.ONE)
	match id:
		"brahma", "brahmashira", "vaishnava", "pashupata":
			var core := Color(1.0, 0.95, 0.74) if id != "pashupata" else Color(0.85, 0.7, 1.0)
			ci.draw_colored_polygon(PackedVector2Array([Vector2(34, 0), Vector2(-68, -15), Vector2(-68, 15)]), Color(core.r, core.g, core.b, 0.55))
			ci.draw_colored_polygon(PackedVector2Array([Vector2(34, 0), Vector2(-40, -6), Vector2(-40, 6)]), Color(1, 1, 1, 0.9))
			for i in range(3):
				ci.draw_arc(Vector2(12, 0), 14.0 + float(i) * 9.0 + sin(time * 6.0 + float(i)) * 1.5, 0.0, TAU, 28, Color(glow.r, glow.g, glow.b, 0.5 - float(i) * 0.12), 2.0, true)
		"vajra":
			var pts := PackedVector2Array([Vector2(26, 0)])
			for i in range(1, 7):
				pts.append(Vector2(26.0 - float(i) * 12.0, sin(time * 40.0 + float(i) * 2.0) * 7.0))
			ci.draw_polyline(pts, Color(1, 1, 1, 0.95), 3.0, true)
			ci.draw_polyline(pts, Color(glow.r, glow.g, glow.b, 0.5), 8.0, true)
		"vasavi":
			ci.draw_line(Vector2(-60, 0), Vector2(26, 0), Color(glow.r, glow.g, glow.b, 0.6), 7.0, true)
			ci.draw_line(Vector2(-60, 0), Vector2(26, 0), Color(1, 1, 1, 0.95), 2.5, true)
		"narayana":
			ci.draw_arc(Vector2.ZERO, 13.0, 0.0, TAU, 24, Color(0.84, 0.77, 1.0, 0.9), 2.5, true)
			ci.draw_circle(Vector2.ZERO, 5.0, Color(1, 1, 1, 0.95))
		_:
			ci.draw_circle(Vector2.ZERO, float(p["radius"]) + 5.0, Color(glow.r, glow.g, glow.b, 0.30 * alpha))
			ci.draw_circle(Vector2.ZERO, maxf(2.5, float(p["radius"]) * 0.45), Color(1, 0.96, 0.85, 0.7 * alpha))
	ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)


# --- Effect bursts ------------------------------------------------------------------------------

## One frame-pair of a 4x4 effect sheet, cross-faded; `t` runs 0..1.
static func draw_burst(ci: CanvasItem, b: Dictionary) -> void:
	var sheet := tex("effects2" if b.get("sheet", "effects") == "effects2" else "effects")
	if sheet == null:
		return
	var row: int = b["row"]
	var t := clampf(1.0 - float(b["life"]) / float(b["max"]), 0.0, 1.0)
	var cell := float(sheet.get_width()) / 4.0
	var f := clampf(t * 3.0, 0.0, 3.0)
	var i := int(f)
	var frac := f - float(i)
	var d := float(b["size"]) * (0.85 + 0.3 * t)
	var ox := -float(b.get("ax", 0.5)) * d
	ci.draw_set_transform(Vector2(b["x"], b["y"]), float(b.get("angle", 0.0)), Vector2.ONE)
	for pair in [[i, 1.0 - frac], [mini(3, i + 1), frac]]:
		if pair[1] <= 0.01:
			continue
		ci.draw_texture_rect_region(sheet, Rect2(ox, -d / 2.0, d, d), Rect2(float(pair[0]) * cell, float(row) * cell, cell, cell), Color(1, 1, 1, pair[1]))
	ci.draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)
