class_name RaidScene
extends Control
## ASTRA — Vyuha War: Fortress Raid. Playable Godot 4 scene (pure _draw() isometric view, HUD, tray & touch).

## Colours parsed once, not on every draw call.
const HX_ffd84a := Color("#ffd84a")
const HX_c9b08a := Color("#c9b08a")
const HX_3e9b4f := Color("#3e9b4f")
const HX_7a5a3e := Color("#7a5a3e")
const HX_7a3fc0 := Color("#7a3fc0")
const HX_e8d8bc := Color("#e8d8bc")
const HX_c77dff := Color("#c77dff")
const HX_f2e2c0 := Color("#f2e2c0")
const HX_ff7a4a := Color("#ff7a4a")
const HX_ffb08a := Color("#ffb08a")
const HX_1d3a1c := Color("#1d3a1c")
const HX_2a160c := Color("#2a160c")
const HX_2f5a2a := Color("#2f5a2a")
const HX_3a2414 := Color("#3a2414")
const HX_3a3530 := Color("#3a3530")
const HX_3f8fd6 := Color("#3f8fd6")
const HX_4caf50 := Color("#4caf50")
const HX_5a3a22 := Color("#5a3a22")
const HX_6d5a4a := Color("#6d5a4a")
const HX_8a6a4a := Color("#8a6a4a")
const HX_8c7452 := Color("#8c7452")
const HX_8f8d86 := Color("#8f8d86")
const HX_9fe6ff := Color("#9fe6ff")
const HX_a08a70 := Color("#a08a70")
const HX_b6b4ac := Color("#b6b4ac")
const HX_b89a6c := Color("#b89a6c")
const HX_b8a2d4 := Color("#b8a2d4")
const HX_bfe8ff := Color("#bfe8ff")
const HX_cca0f0 := Color("#cca0f0")
const HX_d7ffd0 := Color("#d7ffd0")
const HX_d8bb8c := Color("#d8bb8c")
const HX_d9452b := Color("#d9452b")
const HX_dbc49a := Color("#dbc49a")
const HX_dfe6ee := Color("#dfe6ee")
const HX_e0b0ff := Color("#e0b0ff")
const HX_e6c48a := Color("#e6c48a")
const HX_e8dcae := Color("#e8dcae")
const HX_f0c878 := Color("#f0c878")
const HX_f3e6c8 := Color("#f3e6c8")
const HX_f8ecd4 := Color("#f8ecd4")
const HX_ff5a45 := Color("#ff5a45")
const HX_ff8a2e := Color("#ff8a2e")
const HX_ff8a7a := Color("#ff8a7a")
const HX_ffb12e := Color("#ffb12e")
const HX_ffc928 := Color("#ffc928")
const HX_ffcf5a := Color("#ffcf5a")
const HX_ffcf6a := Color("#ffcf6a")
const HX_ffd24a := Color("#ffd24a")
const HX_ffd27a := Color("#ffd27a")
const HX_ffdf5a := Color("#ffdf5a")
const HX_ffe39a := Color("#ffe39a")
const HX_ffe9a0 := Color("#ffe9a0")
const HX_fff2c0 := Color("#fff2c0")
const HX_fff3b0 := Color("#fff3b0")
const HX_fff7a0 := Color("#fff7a0")
const HX_fff8e8 := Color("#fff8e8")
const HX_fffaf0 := Color("#fffaf0")
const HX_7ef0ff := Color("#7ef0ff")
const HX_a8f6ff := Color("#a8f6ff")
const HX_c8faff := Color("#c8faff")
const HX_e8fdff := Color("#e8fdff")
const HX_5cd8ee := Color("#5cd8ee")
const HX_ffb02e := Color("#ffb02e")

## Pratibimba phantoms: their size next to the tower they mirror, and each kind's height in tile heights.
const PHANTOM_SCALE := 0.62
const PHANTOM_TALL := {
	"sahasra_burj": 7.2,
	"dhanush_burj": 6.6,
	"vayu_stambha": 4.4,
	"astra_turret": 3.6,
	"jwala_yantra": 2.6,
}

signal exit_to_menu
signal confront_commander(chapter_idx: int, raid_stars: int)

const HOLD_INTERVAL := 0.11
const MIN_ZOOM := 1.0
const MAX_ZOOM := 1.8
const INK := Color(42.0 / 255.0, 24.0 / 255.0, 14.0 / 255.0, 0.95)

var battle: RaidBattle
var best_stars: Array = []
## Saved treasury, troop levels and best stars (best_stars is its "stars" array).
var progress: Dictionary = {}
## The first-raid guide (inactive unless started for this raid).
var guide := RaidGuide.new(false)
## A first-meeting tip showing while scouting, or "".
var tip := ""
## The Armoury panel (troop upgrades) is open over the scouting view.
var armoury := false
## The Hero picker menu is open over the scouting panel.
var hero_pick := false
## The Durg map is showing (over the scouted fortress it will launch), and the durg picked on it.
var map := false
var map_sel := 0
var _map_note := ""
var _map_note_t := 0.0
var _up_flash_id := ""
var _up_flash_t := 0.0
## The latest Named Synergy Pair, shown as a pill near the top until `t` runs out.
var synergy_banner: Dictionary = {}
var particles: Array = []
var floaters: Array = []
var bolts: Array = []
var scorches: Array = []
var shake := 0.0
var flash := 0.0
var deny_t := 0.0
var over_t := 0.0
var shown_gold := 0.0
var shown_grain := 0.0
var hint_t := 0.0
var view_zoom := 1.0
var view_pan := Vector2.ZERO
var speed_mul := 1.0
var _sim_acc := 0.0

var _time := 0.0
var _props: Array = []
var _apron: Dictionary = {}
var _apron_for: RaidBattle = null
var _spots: Array = []
var _hover := Vector2(-999.0, -999.0)
var _holding := false
var _hold_pos := Vector2.ZERO
var _hold_cd := 0.0
var _touch_id := -1
var _touches: Dictionary = {}
var _two_finger_active := false
var _two_finger_down_t := 0.0
var _two_finger_moved := false
var _two_finger_tap_t := -9.0
var _saved_this_raid := false
var _sfx: RaidSfx
var _sfx_cd: Dictionary = {}
var _rng := RandomNumberGenerator.new()
var _font_ui: Font
var _font_display: Font
## The ground, the backdrop and the dashed deploy line change rarely, so they live on their own
## layer and are redrawn only when the state they show changes (see _ground_state).
var _ground_layer: Node2D
## Props, walls, buildings and troops are drawn into this and sent as one draw call.
var _pen := RaidPen.new()
## Visual-only unit motion layer (read-only view over `battle`).
var _motion := RaidUnitMotion.Tracker.new()
## Geometry of walls and rim props, which only change look when struck; cleared with the camera.
var _geo_cache: Dictionary = {}
var _geo_cam := ""
var _ground_key := ""


func _ready() -> void:
	_rng.randomize()
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	_props = RaidArt.rim_props()
	_ground_layer = Node2D.new()
	_ground_layer.show_behind_parent = true
	add_child(_ground_layer)
	_ground_layer.draw.connect(_draw_ground_layer)
	_sfx = RaidSfx.new()
	add_child(_sfx)
	_font_ui = ThemeDB.fallback_font
	_font_display = UiKit.display_font()
	if _font_display == null:
		_font_display = _font_ui
	progress = RaidBattle.load_progress()
	best_stars = progress["stars"]
	if battle == null:
		# Raids start at the Durg map, with the next fortress to take picked.
		var next := mini(RaidBattle.unlocked_fortress(best_stars), RaidModel.FORTRESS_COUNT - 1)
		start_chapter(next)
		open_map(next)
	var am := get_node_or_null("/root/AudioManager")
	if am != null:
		am.music_start()


func _exit_tree() -> void:
	var am := get_node_or_null("/root/AudioManager")
	if am != null:
		am.music_stop()


func start_chapter(chapter_idx: int) -> void:
	var c := clampi(chapter_idx, 0, RaidModel.FORTRESS_COUNT - 1)
	if progress.is_empty():
		progress = RaidBattle.fresh_progress()
		best_stars = progress["stars"]
	var prev_hero := battle.hero_id if battle != null else "arjuna"
	battle = RaidBattle.new(c, progress["levels"], prev_hero)
	armoury = false
	hero_pick = false
	map = false
	if _ground_layer:
		_ground_layer.visible = true
	# The first durg walks a new player through the raid, once.
	guide = RaidGuide.new(c == 0 and not bool(progress.get("guided", false)))
	# Ground the player has not met before gets a one-off tip while scouting (never during the guide).
	if not progress.has("tips"):
		progress["tips"] = []
	tip = "" if guide.is_active() else RaidTips.pending(battle, progress["tips"])
	_reset_fx()
	queue_redraw()


## Opens the Durg map with a durg picked.
func open_map(sel: int) -> void:
	map = true
	armoury = false
	hero_pick = false
	map_sel = sel
	_map_note = ""
	_map_note_t = 0.0
	_holding = false
	# The fortress is hidden behind the map; skip redrawing its ground.
	if _ground_layer:
		_ground_layer.visible = false
	queue_redraw()


func _reset_fx() -> void:
	particles.clear()
	floaters.clear()
	bolts.clear()
	shake = 0.0
	flash = 0.0
	deny_t = 0.0
	over_t = 0.0
	shown_gold = 0.0
	shown_grain = 0.0
	hint_t = 0.0
	_holding = false
	_hold_cd = 0.0
	_touch_id = -1
	_touches.clear()
	_two_finger_active = false
	_saved_this_raid = false
	_apron_for = null
	scorches.clear()
	_sim_acc = 0.0
	speed_mul = 1.0
	_motion.reset()
	_pen.sprites.clear()
	synergy_banner = {}
	reset_view()


func _process(delta: float) -> void:
	var dt := minf(delta, 0.05)
	_time += dt
	if battle == null:
		return
	if map:
		# Nothing moves behind the map.
		_map_note_t = maxf(0.0, _map_note_t - dt)
		_up_flash_t = maxf(0.0, _up_flash_t - dt)
		queue_redraw()
		return

	# Hold-to-deploy: keep landing troops every ~0.11 s while finger/button is held on the field.
	# Spots where troops can't land are skipped silently while holding.
	if _holding and not _two_finger_active and battle.stage != "over":
		_hold_cd -= dt
		if _hold_cd <= 0.0:
			_hold_cd = HOLD_INTERVAL
			if battle.selected["kind"] == "troop" and _is_field_pos(_hold_pos):
				_act_at_screen(_hold_pos, true)

	_sim_acc += dt * (speed_mul if battle.stage == "battle" else 1.0)
	const FIXED := 1.0 / 60.0
	while _sim_acc >= FIXED:
		battle.step(FIXED)
		_sim_acc -= FIXED
	_update_fx(dt)
	guide.update(battle, dt)
	_save_guide_if_done()
	# A tip still up when the raid begins counts as seen.
	if tip != "" and battle.stage != "scout":
		_see_tip(false)

	# Bank the loot and best stars to user:// once the raid is over.
	if battle.stage == "over" and not _saved_this_raid:
		_saved_this_raid = true
		RaidBattle.bank_raid(progress, battle.chapter(), battle.stars, battle.gold, battle.grain)
		RaidBattle.save_progress(progress)

	queue_redraw()


# --- Camera view (zoom & pan) -------------------------------------------------------------------

func reset_view() -> void:
	view_zoom = MIN_ZOOM
	view_pan = Vector2.ZERO


func set_view(zoom: float, pan: Vector2, view_size: Vector2 = size) -> void:
	view_zoom = clampf(zoom, MIN_ZOOM, MAX_ZOOM)
	view_pan = _clamp_pan_for(pan, view_zoom, view_size)


func _clamp_pan_for(pan: Vector2, zoom: float, view_size: Vector2) -> Vector2:
	if zoom <= MIN_ZOOM or view_size.x <= 1.0 or view_size.y <= 1.0:
		return Vector2.ZERO
	var min_x := view_size.x * (1.0 - zoom)
	var min_y := view_size.y * (1.0 - zoom)
	return Vector2(clampf(pan.x, min_x, 0.0), clampf(pan.y, min_y, 0.0))


func screen_to_tile(screen_pos: Vector2, view_size: Vector2 = size) -> Vector2:
	var cam := RaidArt.make_iso_cam(view_size.x, view_size.y)
	var world_pos := (screen_pos - view_pan) / view_zoom
	return RaidArt.screen_to_tile(cam, world_pos.x, world_pos.y)


func tile_to_screen(tile_pos: Vector2, view_size: Vector2 = size) -> Vector2:
	var cam := RaidArt.make_iso_cam(view_size.x, view_size.y)
	return RaidArt.iso(cam, tile_pos.x, tile_pos.y) * view_zoom + view_pan


func _is_field_pos(pos: Vector2) -> bool:
	var h := size.y
	return pos.y >= RaidArt.HUD_TOP and pos.y < h - RaidArt.tray_h(h)


# --- Input (Touch & Mouse) ----------------------------------------------------------------------

func _gui_input(event: InputEvent) -> void:
	if battle == null:
		return

	if event is InputEventScreenTouch:
		var te := event as InputEventScreenTouch
		if te.pressed:
			_touches[te.index] = te.position
			if _touches.size() == 1:
				_touch_id = te.index
				_hover = te.position
				_on_pointer_down(te.position)
			elif _touches.size() == 2:
				# Entering two-finger pinch/pan: cancel single-finger deploy hold.
				_holding = false
				_touch_id = -1
				_two_finger_active = true
				_two_finger_down_t = _time
				_two_finger_moved = false
		else:
			_touches.erase(te.index)
			if te.index == _touch_id:
				_touch_id = -1
				_holding = false
				_hover = Vector2(-999.0, -999.0)
			if _touches.is_empty():
				if _two_finger_active:
					if not _two_finger_moved and (_time - _two_finger_down_t) <= 0.30:
						if (_time - _two_finger_tap_t) <= 0.40:
							reset_view()
							_two_finger_tap_t = -9.0
						else:
							_two_finger_tap_t = _time
					_two_finger_active = false
				_holding = false
		accept_event()
		return

	if event is InputEventScreenDrag:
		var de := event as InputEventScreenDrag
		if _touches.size() >= 2 and _touches.has(de.index):
			var keys := _touches.keys()
			var p0_old: Vector2 = _touches[keys[0]]
			var p1_old: Vector2 = _touches[keys[1]]
			_touches[de.index] = de.position
			var p0_new: Vector2 = _touches[keys[0]]
			var p1_new: Vector2 = _touches[keys[1]]
			var old_mid := (p0_old + p1_old) * 0.5
			var new_mid := (p0_new + p1_new) * 0.5
			var old_dist := p0_old.distance_to(p1_old)
			var new_dist := p0_new.distance_to(p1_new)
			if (new_mid - old_mid).length() > 2.0 or absf(new_dist - old_dist) > 2.0:
				_two_finger_moved = true
			var world_mid := (old_mid - view_pan) / view_zoom
			var new_zoom := view_zoom
			if old_dist > 10.0 and new_dist > 10.0:
				new_zoom = clampf(view_zoom * (new_dist / old_dist), MIN_ZOOM, MAX_ZOOM)
			var new_pan := new_mid - world_mid * new_zoom
			set_view(new_zoom, new_pan)
		elif de.index == _touch_id:
			_touches[de.index] = de.position
			_hover = de.position
			_hold_pos = de.position
		accept_event()
		return

	if event is InputEventMouseButton:
		var me := event as InputEventMouseButton
		if me.button_index == MOUSE_BUTTON_LEFT:
			if me.pressed:
				_hover = me.position
				_on_pointer_down(me.position)
			else:
				_holding = false
			accept_event()
		elif me.button_index == MOUSE_BUTTON_WHEEL_UP and me.pressed:
			var w_pt := (me.position - view_pan) / view_zoom
			var nz := clampf(view_zoom * 1.12, MIN_ZOOM, MAX_ZOOM)
			set_view(nz, me.position - w_pt * nz)
			accept_event()
		elif me.button_index == MOUSE_BUTTON_WHEEL_DOWN and me.pressed:
			var w_pt := (me.position - view_pan) / view_zoom
			var nz := clampf(view_zoom / 1.12, MIN_ZOOM, MAX_ZOOM)
			set_view(nz, me.position - w_pt * nz)
			accept_event()
		return

	if event is InputEventMouseMotion:
		var mm := event as InputEventMouseMotion
		_hover = mm.position
		if _holding:
			_hold_pos = mm.position


func _on_pointer_down(pos: Vector2) -> void:
	# Check UI hotspots in reverse order (topmost overlays first)
	for i in range(_spots.size() - 1, -1, -1):
		var sp: Dictionary = _spots[i]
		var r: Rect2 = sp["rect"]
		if r.has_point(pos):
			_on_hotspot(str(sp["id"]))
			return

	if battle.stage == "over" or map or armoury:
		return
	if hero_pick:
		hero_pick = false
		return
	if not _is_field_pos(pos):
		return

	_act_at_screen(pos, false)
	if battle.selected["kind"] == "troop":
		_holding = true
		_hold_pos = pos
		_hold_cd = HOLD_INTERVAL


func _act_at_screen(pos: Vector2, silent_invalid: bool = false) -> void:
	var tile := screen_to_tile(pos)
	if silent_invalid and battle.selected["kind"] == "troop" and not battle.can_deploy(tile.x, tile.y):
		return
	battle.act(tile.x, tile.y)


## Marks the showing tip as seen and saves; with `next`, shows this durg's next new tip, if any.
func _see_tip(next: bool) -> void:
	if tip == "":
		return
	var seen: Array = progress["tips"]
	if not seen.has(tip):
		seen.append(tip)
	RaidBattle.save_progress(progress)
	tip = RaidTips.pending(battle, seen) if next else ""


## Remembers that the first-raid guide was finished or skipped, so it shows only once.
func _save_guide_if_done() -> void:
	if guide.started and guide.is_finished() and not bool(progress.get("guided", false)):
		progress["guided"] = true
		RaidBattle.save_progress(progress)


func _on_hotspot(id: String) -> void:
	_holding = false
	if id == "raid-guide-next":
		guide.next()
		_save_guide_if_done()
	elif id == "raid-guide-skip":
		guide.skip()
		_save_guide_if_done()
	elif id == "raid-tip-ok":
		_see_tip(true)
	elif id == "raid-tip-panel":
		pass  # a tap on the tip's panel is not a tap on the field
	elif id == "raid-guide-panel":
		pass  # a tap on the guide's panel is not a tap on the field
	elif id == "raid-menu" or id == "raid-map-back":
		exit_to_menu.emit()
	elif id == "raid-map":
		if battle.stage == "battle":
			return
		# After a win the map points at the durg it opened; otherwise at this one.
		var open := mini(RaidBattle.unlocked_fortress(best_stars), RaidModel.FORTRESS_COUNT - 1)
		var sel := maxi(battle.chapter(), open) if battle.stage == "over" and battle.stars > 0 else battle.chapter()
		start_chapter(sel)
		open_map(sel)
	elif id.begins_with("raid-map-node-"):
		var i := int(id.substr(14))
		var unl := RaidBattle.unlocked_fortress(best_stars)
		if i <= unl:
			map_sel = i
		else:
			_map_note = "Win a star at Durg %d to open the road to Durg %d" % [unl + 1, i + 1]
			_map_note_t = 2.2
	elif id == "raid-map-go":
		start_chapter(map_sel)
	elif id == "raid-map-armoury":
		armoury = true
	elif id == "raid-map-bg" or id == "raid-map-card":
		pass  # taps on the map's paper or card do nothing
	elif id == "raid-end":
		battle.surrender()
	elif id == "raid-prev":
		if battle.chapter() > 0:
			start_chapter(battle.chapter() - 1)
	elif id == "raid-next":
		var unl := RaidBattle.unlocked_fortress(best_stars)
		if battle.chapter() < unl and battle.chapter() < RaidModel.FORTRESS_COUNT - 1:
			start_chapter(battle.chapter() + 1)
	elif id == "raid-again":
		start_chapter(battle.chapter())
	elif id == "raid-next-durg":
		start_chapter(mini(battle.chapter() + 1, RaidModel.FORTRESS_COUNT - 1))
	elif id == "raid-duel":
		if battle.stars > 0:
			confront_commander.emit(battle.chapter(), battle.stars)
	elif id == "raid-armoury":
		if battle.stage == "scout":
			armoury = true
			hero_pick = false
	elif id == "raid-hero-pick":
		if battle.stage == "scout":
			hero_pick = not hero_pick
	elif id.begins_with("raid-hero-set-"):
		var hid := id.substr(14)
		if battle.set_hero(hid):
			_play_sfx("deploy", 0.06)
		hero_pick = false
	elif id == "raid-armoury-close":
		armoury = false
	elif id == "raid-armoury-panel":
		pass
	elif id.begins_with("raid-up-"):
		var uid := id.substr(8)
		if RaidBattle.buy_upgrade(progress, uid):
			RaidBattle.save_progress(progress)
			# Nothing has landed yet while scouting, so the new level applies to this raid too.
			if battle.stage == "scout":
				battle.levels[uid] = int(progress["levels"][uid])
			_up_flash_id = uid
			_up_flash_t = 0.7
			_play_sfx("star", 0.1)
	elif id == "raid-hero":
		if battle.hero_deployed:
			battle.trigger_hero_ability()
		else:
			battle.selected = {"kind": "hero", "id": battle.hero_id}
			_play_sfx("deploy", 0.06)
	elif id.begins_with("raid-troop-"):
		var tid := id.substr(11)
		battle.selected = {"kind": "troop", "id": tid}
		_play_sfx("deploy", 0.06)
	elif id.begins_with("raid-spell-"):
		var sid := id.substr(11)
		battle.selected = {"kind": "spell", "id": sid}
		_play_sfx("spell", 0.08)


# --- Sound & FX ---------------------------------------------------------------------------------

func _play_sfx(sfx_name: String, gap: float) -> void:
	if float(_sfx_cd.get(sfx_name, 0.0)) > 0.0:
		return
	_sfx_cd[sfx_name] = gap
	if _sfx != null:
		_sfx.play(sfx_name)


func _add_p(p: Dictionary) -> void:
	particles.append(p)
	if particles.size() > 700:
		particles.remove_at(0)


func _dust(x: float, y: float, n: int, k: float, color: Color = Color(225.0 / 255.0, 205.0 / 255.0, 170.0 / 255.0, 0.85), spread: float = 1.0) -> void:
	for _i in range(n):
		var a := _rng.randf() * TAU
		var s := (20.0 + _rng.randf() * 55.0) * k * spread
		var life := 0.5 + _rng.randf() * 0.5
		_add_p({
			"kind": "dust", "x": x, "y": y,
			"vx": cos(a) * s, "vy": sin(a) * s * 0.5 - 12.0 * k,
			"life": life, "max": life,
			"size": (5.0 + _rng.randf() * 7.0) * k * spread,
			"color": color, "rot": 0.0, "vr": 0.0, "ground": y,
		})


func _debris(x: float, y: float, n: int, k: float, colors: Array) -> void:
	for i in range(n):
		var a := -PI * 0.5 + (_rng.randf() - 0.5) * 2.4
		var s := (90.0 + _rng.randf() * 150.0) * k
		var life := 0.9 + _rng.randf() * 0.5
		_add_p({
			"kind": "debris", "x": x, "y": y - 10.0 * k,
			"vx": cos(a) * s, "vy": sin(a) * s,
			"life": life, "max": life,
			"size": (3.0 + _rng.randf() * 5.0) * k,
			"color": colors[i % colors.size()],
			"rot": _rng.randf() * TAU, "vr": (_rng.randf() - 0.5) * 14.0,
			"ground": y + (_rng.randf() - 0.3) * 14.0 * k,
		})


func _sparks(x: float, y: float, n: int, k: float, color: Color = HX_ffe9a0) -> void:
	for _i in range(n):
		var a := _rng.randf() * TAU
		var s := (60.0 + _rng.randf() * 90.0) * k
		_add_p({
			"kind": "spark", "x": x, "y": y,
			"vx": cos(a) * s, "vy": sin(a) * s - 30.0 * k,
			"life": 0.25, "max": 0.25, "size": 2.2 * k,
			"color": color, "rot": 0.0, "vr": 0.0, "ground": y,
		})


func _float_text(x: float, y: float, text: String, color: Color, fsize: float, life: float = 1.1) -> void:
	floaters.append({"x": x, "y": y, "text": text, "color": color, "life": life, "max": life, "size": fsize})


func _is_reduced_motion() -> bool:
	if RaidUnitMotion.reduced_motion:
		return true
	if not is_inside_tree():
		return false
	var ps := get_node_or_null("/root/ProfileStore")
	if ps != null and ps.get("settings") is Dictionary:
		return bool((ps.get("settings") as Dictionary).get("reducedMotion", false))
	return false


func _update_fx(dt: float) -> void:
	var w := maxf(1.0, size.x)
	var h := maxf(1.0, size.y)
	var cam := RaidArt.make_iso_cam(w, h)
	var k := float(cam["k"])

	for key in _sfx_cd.keys():
		_sfx_cd[key] = float(_sfx_cd[key]) - dt
	if not synergy_banner.is_empty():
		synergy_banner["t"] = float(synergy_banner["t"]) - dt
		if float(synergy_banner["t"]) <= 0.0:
			synergy_banner = {}

	var frame_events: Array = battle.consume_events()
	for ev in frame_events:
		_on_event(ev, cam)
	var view_dt := dt * (speed_mul if battle.stage == "battle" else 1.0)
	_motion.update(view_dt, battle, frame_events, _is_reduced_motion())
	_up_flash_t = maxf(0.0, _up_flash_t - dt)
	if battle.stage != "scout":
		armoury = false
		hero_pick = false

	# Ongoing astra zones
	for z in battle.zones:
		var c := RaidArt.iso(cam, float(z["x"]), float(z["y"]))
		var rx := float(z["radius"]) * float(cam["tw"]) * 0.707
		var ry := float(z["radius"]) * float(cam["th"]) * 0.707
		if z["spell"] == "agneya" and _rng.randf() < dt * 22.0:
			var a := _rng.randf() * TAU
			var r := sqrt(_rng.randf())
			var gx := c.x + cos(a) * rx * r
			var gy := c.y + sin(a) * ry * r
			_add_p({
				"kind": "fire", "x": gx - 60.0 * k, "y": gy - 260.0 * k,
				"vx": 60.0 * k / 0.45, "vy": 260.0 * k / 0.45,
				"life": 0.45, "max": 0.45, "size": 7.0 * k,
				"color": HX_ff8a2e, "rot": 0.0, "vr": 0.0, "ground": gy,
			})
		elif z["spell"] == "varuna" and _rng.randf() < dt * 30.0:
			var a := _rng.randf() * TAU
			var r := sqrt(_rng.randf())
			var gy := c.y + sin(a) * ry * r
			_add_p({
				"kind": "drop", "x": c.x + cos(a) * rx * r, "y": gy - 120.0 * k,
				"vx": 0.0, "vy": 420.0 * k,
				"life": 0.29, "max": 0.29, "size": 2.0 * k,
				"color": HX_9fe6ff, "rot": 0.0, "vr": 0.0, "ground": gy,
			})
		elif z["spell"] == "vayavya" and _rng.randf() < dt * 14.0:
			var a := _rng.randf() * TAU
			_add_p({
				"kind": "spark", "x": c.x + cos(a) * rx, "y": c.y + sin(a) * ry,
				"vx": -sin(a) * 80.0 * k, "vy": cos(a) * 40.0 * k - 20.0 * k,
				"life": 0.6, "max": 0.6, "size": 2.6 * k,
				"color": HX_e0b0ff, "rot": 0.0, "vr": 0.0, "ground": c.y,
			})

	# Smoke from damaged buildings
	for bd in battle.buildings:
		if bd["destroyed"] or bd["def"]["role"] == "wall" or float(bd["hp"]) > float(bd["maxHp"]) * 0.5:
			continue
		var rate := 6.0 if float(bd["hp"]) < float(bd["maxHp"]) * 0.25 else 3.0
		if _rng.randf() < dt * rate:
			var p := RaidArt.iso(cam, float(bd["x"]) + float(bd["size"]) * 0.5 + (_rng.randf() - 0.5), float(bd["y"]) + float(bd["size"]) * 0.5 + (_rng.randf() - 0.5), 1.6)
			_add_p({
				"kind": "smoke", "x": p.x, "y": p.y,
				"vx": (_rng.randf() - 0.3) * 10.0 * k, "vy": -28.0 * k,
				"life": 1.6, "max": 1.6, "size": 6.0 * k,
				"color": Color(70.0 / 255.0, 60.0 / 255.0, 55.0 / 255.0, 0.5),
				"rot": 0.0, "vr": 0.0, "ground": p.y,
			})

	# Advance particles
	for i in range(particles.size() - 1, -1, -1):
		var p: Dictionary = particles[i]
		p["life"] = float(p["life"]) - dt
		if float(p["life"]) <= 0.0:
			if p["kind"] == "fire":
				_dust(float(p["x"]), float(p["ground"]), 3, k, Color(1.0, 160.0 / 255.0, 70.0 / 255.0, 0.7), 0.6)
				_sparks(float(p["x"]), float(p["ground"]), 3, k, HX_ffcf6a)
			particles.remove_at(i)
			continue
		var kind: String = p["kind"]
		if kind == "debris":
			p["vy"] = float(p["vy"]) + 520.0 * k * dt
			p["x"] = float(p["x"]) + float(p["vx"]) * dt
			p["y"] = float(p["y"]) + float(p["vy"]) * dt
			p["rot"] = float(p["rot"]) + float(p["vr"]) * dt
			if float(p["y"]) > float(p["ground"]) and float(p["vy"]) > 0.0:
				p["y"] = float(p["ground"])
				p["vy"] = float(p["vy"]) * -0.35
				p["vx"] = float(p["vx"]) * 0.6
				p["vr"] = float(p["vr"]) * 0.5
		elif kind == "coin":
			var f := 1.0 - float(p["life"]) / float(p["max"])
			if f < 0.35:
				p["vy"] = float(p["vy"]) + 600.0 * k * dt
				p["x"] = float(p["x"]) + float(p["vx"]) * dt
				p["y"] = float(p["y"]) + float(p["vy"]) * dt
			else:
				var lerp_t := minf(1.0, dt * 7.0)
				p["x"] = lerpf(float(p["x"]), 70.0, lerp_t)
				p["y"] = lerpf(float(p["y"]), 44.0, lerp_t)
			p["rot"] = float(p["rot"]) + dt * 12.0
		else:
			p["x"] = float(p["x"]) + float(p["vx"]) * dt
			p["y"] = float(p["y"]) + float(p["vy"]) * dt
			if kind == "dust" or kind == "smoke":
				p["vx"] = float(p["vx"]) * (1.0 - dt * 2.5)
				p["vy"] = float(p["vy"]) * (1.0 - dt * 2.5)

	for i in range(floaters.size() - 1, -1, -1):
		var fl: Dictionary = floaters[i]
		fl["life"] = float(fl["life"]) - dt
		fl["y"] = float(fl["y"]) - 26.0 * dt
		if float(fl["life"]) <= 0.0:
			floaters.remove_at(i)

	for i in range(bolts.size() - 1, -1, -1):
		bolts[i]["t"] = float(bolts[i]["t"]) + dt
		if float(bolts[i]["t"]) > 0.35:
			bolts.remove_at(i)

	shake = maxf(0.0, shake - dt * 30.0)
	flash = maxf(0.0, flash - dt * 3.0)
	deny_t = maxf(0.0, deny_t - dt)
	if battle.stage == "over":
		over_t += dt
	if battle.stage != "scout":
		hint_t += dt
	shown_gold += (battle.gold - shown_gold) * minf(1.0, dt * 6.0)
	shown_grain += (battle.grain - shown_grain) * minf(1.0, dt * 6.0)


func _on_event(ev: Dictionary, cam: Dictionary) -> void:
	var k := float(cam["k"])
	var g := RaidArt.iso(cam, float(ev["x"]), float(ev["y"]))
	var ev_type: String = ev["type"]
	match ev_type:
		"deploy":
			_add_p({"kind": "ring", "x": g.x, "y": g.y, "vx": 0.0, "vy": 0.0, "life": 0.4, "max": 0.4, "size": 16.0 * k, "color": Color(1.0, 245.0 / 255.0, 200.0 / 255.0, 0.9), "rot": 0.0, "vr": 0.0, "ground": g.y})
			_dust(g.x, g.y, 5, k, Color(235.0 / 255.0, 225.0 / 255.0, 190.0 / 255.0, 0.8), 0.7)
			_play_sfx("deploy", 0.07)
		"spikes":
			_sparks(g.x, g.y - 16.0 * k, 6, k, Color("#e8eef5"))
			_float_text(g.x, g.y - 34.0 * k, "Spikes!", Color("#ff8a6a"), 13.0, 0.9)
			_play_sfx("hit", 0.09)
		"blow":
			var is_gaja: bool = str(ev.get("kind", "")) == "gaja"
			_sparks(g.x + (_rng.randf() - 0.5) * 10.0 * k, g.y - 14.0 * k, 8 if is_gaja else 3, k)
			if is_gaja:
				shake = maxf(shake, 2.5)
			_play_sfx("hit", 0.09)
		"shot":
			var kind: String = str(ev.get("kind", ""))
			if kind == "shataghni":
				var m := RaidArt.iso(cam, float(ev["x"]), float(ev["y"]), 1.0)
				_dust(m.x, m.y - 6.0 * k, 6, k, Color(240.0 / 255.0, 240.0 / 255.0, 235.0 / 255.0, 0.75), 0.8)
				_play_sfx("boom", 0.12)
			elif kind == "agni_kund":
				var m := RaidArt.iso(cam, float(ev["x"]), float(ev["y"]), 1.0)
				_sparks(m.x, m.y - 10.0 * k, 10, k, HX_ffb12e)
				_play_sfx("boom", 0.12)
			elif kind == "jwala_yantra":
				var m := RaidArt.iso(cam, float(ev["x"]), float(ev["y"]), 1.0)
				var is_allied_j: bool = bool(ev.get("allied", false))
				_sparks(m.x, m.y - 8.0 * k, 12, k, HX_7ef0ff if is_allied_j else Color("#ff9b28"))
				_dust(m.x, m.y, 6, k, Color(170.0 / 255.0, 240.0 / 255.0, 1.0, 0.75) if is_allied_j else Color(1.0, 140.0 / 255.0, 50.0 / 255.0, 0.75), 0.9)
				_play_sfx("boom", 0.12)
			else:
				_play_sfx("release", 0.1)
		"volley10":
			var is_allied_v10: bool = bool(ev.get("allied", false))
			var v10_col: Color = HX_7ef0ff if is_allied_v10 else Color("#ffe7a8")
			for i_v10 in range(10):
				var a_v10: float = (float(i_v10) / 10.0) * TAU
				_add_p({
					"kind": "spark",
					"x": g.x + cos(a_v10) * 10.0 * k,
					"y": g.y - 18.0 * k,
					"vx": cos(a_v10) * 70.0 * k,
					"vy": sin(a_v10) * 28.0 * k - 20.0 * k,
					"life": 0.28,
					"max": 0.28,
					"size": 2.2 * k,
					"color": v10_col,
					"rot": 0.0,
					"vr": 0.0,
					"ground": g.y,
				})
			_play_sfx("release", 0.08)
		"vayu_gust":
			var is_allied_vg: bool = bool(ev.get("allied", false))
			var vg_ring: Color = Color(126.0 / 255.0, 240.0 / 255.0, 1.0, 0.92) if is_allied_vg else Color(160.0 / 255.0, 240.0 / 255.0, 235.0 / 255.0, 0.92)
			_add_p({"kind": "ring", "x": g.x, "y": g.y, "vx": 0.0, "vy": 0.0, "life": 0.4, "max": 0.4, "size": 42.0 * k, "color": vg_ring, "rot": 0.0, "vr": 0.0, "ground": g.y})
			_sparks(g.x, g.y - 8.0 * k, 12, k, HX_7ef0ff if is_allied_vg else Color("#7ee8e0"))
			_dust(g.x, g.y, 10, k, Color(170.0 / 255.0, 240.0 / 255.0, 1.0, 0.78) if is_allied_vg else Color(210.0 / 255.0, 245.0 / 255.0, 242.0 / 255.0, 0.8), 1.15)
			shake = maxf(shake, 2.5)
			_play_sfx("release", 0.08)
		"turret_astra":
			var ta_kind: String = str(ev.get("kind", "agni"))
			var is_allied_ta: bool = bool(ev.get("allied", false))
			var ta_ring: Color = Color(126.0 / 255.0, 240.0 / 255.0, 1.0, 0.92) if is_allied_ta else (Color(1.0, 244.0 / 255.0, 160.0 / 255.0, 0.95) if ta_kind == "vajra" else Color(1.0, 120.0 / 255.0, 40.0 / 255.0, 0.92))
			_add_p({"kind": "ring", "x": g.x, "y": g.y, "vx": 0.0, "vy": 0.0, "life": 0.4, "max": 0.4, "size": 36.0 * k, "color": ta_ring, "rot": 0.0, "vr": 0.0, "ground": g.y})
			_sparks(g.x, g.y - 10.0 * k, 12, k, HX_7ef0ff if is_allied_ta else HX_ffb12e)
			shake = maxf(shake, 3.5)
			_play_sfx("boom", 0.12)
		"hit":
			var kind: String = str(ev.get("kind", ""))
			if kind == "ball" or kind == "fireball" or kind == "jwala_ball":
				var big := kind == "fireball" or kind == "jwala_ball"
				var is_allied: bool = bool(ev.get("allied", false))
				var ring_col: Color = Color(126.0 / 255.0, 240.0 / 255.0, 1.0, 0.9) if is_allied else (Color(1.0, 140.0 / 255.0, 50.0 / 255.0, 0.9) if big else Color(1.0, 240.0 / 255.0, 200.0 / 255.0, 0.85))
				var dust_col: Color = Color(170.0 / 255.0, 240.0 / 255.0, 1.0, 0.7) if is_allied else (Color(1.0, 150.0 / 255.0, 70.0 / 255.0, 0.75) if big else Color(225.0 / 255.0, 205.0 / 255.0, 170.0 / 255.0, 0.85))
				_add_p({"kind": "ring", "x": g.x, "y": g.y, "vx": 0.0, "vy": 0.0, "life": 0.35, "max": 0.35, "size": (34.0 if big else 20.0) * k, "color": ring_col, "rot": 0.0, "vr": 0.0, "ground": g.y})
				_dust(g.x, g.y, 10 if big else 6, k, dust_col, 1.2 if big else 0.8)
				_sparks(g.x, g.y - 4.0 * k, 10 if big else 5, k, HX_c8faff if is_allied else HX_ffd27a)
				shake = maxf(shake, 4.0 if big else 2.0)
		"destroy":
			var sz := int(ev.get("value", 1))
			var kind: String = str(ev.get("kind", ""))
			var is_wall := kind == "wall"
			var top := RaidArt.iso(cam, float(ev["x"]), float(ev["y"]), 0.5 if is_wall else 1.2)
			_dust(top.x, g.y, 6 if is_wall else 14 + sz * 4, k, Color(225.0 / 255.0, 205.0 / 255.0, 170.0 / 255.0, 0.9), 0.8 if is_wall else 1.4)
			_debris(top.x, g.y, 5 if is_wall else 8 + sz * 4, k, [HX_d8bb8c, HX_b89a6c, HX_8c7452, HX_e6c48a])
			if not is_wall:
				_add_p({"kind": "ring", "x": g.x, "y": g.y, "vx": 0.0, "vy": 0.0, "life": 0.5, "max": 0.5, "size": float(sz) * 22.0 * k, "color": Color(1.0, 240.0 / 255.0, 210.0 / 255.0, 0.9), "rot": 0.0, "vr": 0.0, "ground": g.y})
				shake = maxf(shake, 3.0 + float(sz) * 2.0)
				_play_sfx("crumble", 0.15)
			else:
				_play_sfx("hit", 0.08)
			if kind == "kosha" or kind == "rajmahal":
				for _i in range(14):
					var a := -PI * 0.5 + (_rng.randf() - 0.5) * 1.8
					var s := (120.0 + _rng.randf() * 120.0) * k
					_add_p({"kind": "coin", "x": top.x, "y": top.y, "vx": cos(a) * s, "vy": sin(a) * s, "life": 1.4, "max": 1.4, "size": 4.5 * k, "color": HX_ffd24a, "rot": 0.0, "vr": 0.0, "ground": g.y})
			if kind == "rajmahal":
				flash = 0.8
				_float_text(float(cam["w"]) * 0.5, float(cam["h"]) * 0.36, "Rajmahal falls!", HX_ffd24a, 34.0, 1.8)
		"cmd_blow":
			var giant := str(ev.get("kind", "")) == "giant"
			_sparks(g.x, g.y - 12.0 * k, 10 if giant else 5, k)
			if giant:
				shake = maxf(shake, 3.0)
				_dust(g.x, g.y, 5, k, Color(225.0 / 255.0, 205.0 / 255.0, 170.0 / 255.0, 0.85), 0.8)
			_play_sfx("hit", 0.09)
		"cmd_ability":
			var cm: Dictionary = battle.commander
			var at := RaidArt.iso(cam, float(cm["x"]), float(cm["y"])) * view_zoom + view_pan
			_float_text(at.x, at.y - 80.0 * k, str(cm["def"]["abilityName"]), HX_ffb08a, 17.0, 1.5)
			var ab: String = str(ev.get("kind", ""))
			if ab == "quake":
				_add_p({"kind": "ring", "x": g.x, "y": g.y, "vx": 0.0, "vy": 0.0, "life": 0.5, "max": 0.5, "size": 60.0 * k, "color": Color(1.0, 210.0 / 255.0, 150.0 / 255.0, 0.95), "rot": 0.0, "vr": 0.0, "ground": g.y})
				_dust(g.x, g.y, 18, k, Color(200.0 / 255.0, 170.0 / 255.0, 120.0 / 255.0, 0.85), 1.5)
				_debris(g.x, g.y, 8, k, [HX_8c7452, HX_b89a6c])
				shake = maxf(shake, 8.0)
				_play_sfx("boom", 0.1)
			elif ab == "rage":
				_add_p({"kind": "ring", "x": g.x, "y": g.y, "vx": 0.0, "vy": 0.0, "life": 0.6, "max": 0.6, "size": 46.0 * k, "color": Color(1.0, 80.0 / 255.0, 50.0 / 255.0, 0.95), "rot": 0.0, "vr": 0.0, "ground": g.y})
				_sparks(g.x, g.y - 20.0 * k, 16, k, HX_ff7a4a)
				shake = maxf(shake, 4.0)
				_play_sfx("spell", 0.1)
			else:
				_play_sfx("release", 0.05)
		"volley_land":
			_dust(g.x, g.y, 10, k, Color(235.0 / 255.0, 220.0 / 255.0, 190.0 / 255.0, 0.8), 1.1)
			_sparks(g.x, g.y, 8, k)
			shake = maxf(shake, 3.0)
			_play_sfx("hit", 0.05)
		"cmd_fall":
			flash = 0.6
			shake = maxf(shake, 6.0)
			_dust(g.x, g.y, 16, k, Color(1.0, 245.0 / 255.0, 220.0 / 255.0, 0.9), 1.2)
			_add_p({"kind": "soul", "x": g.x, "y": g.y - 24.0 * k, "vx": 0.0, "vy": -60.0 * k, "life": 1.4, "max": 1.4, "size": 9.0 * k, "color": HX_ffe39a, "rot": 0.0, "vr": 0.0, "ground": g.y})
			for _i in range(16):
				var a := -PI * 0.5 + (_rng.randf() - 0.5) * 1.8
				var s := (120.0 + _rng.randf() * 120.0) * k
				_add_p({"kind": "coin", "x": g.x, "y": g.y - 20.0 * k, "vx": cos(a) * s, "vy": sin(a) * s, "life": 1.4, "max": 1.4, "size": 4.5 * k, "color": HX_ffd24a, "rot": 0.0, "vr": 0.0, "ground": g.y})
			_float_text(float(cam["w"]) * 0.5, float(cam["h"]) * 0.3, "%s falls!" % str(battle.commander["def"]["name"]), HX_ffd24a, 30.0, 1.8)
			_float_text(float(cam["w"]) * 0.5, float(cam["h"]) * 0.3 + 34.0, "+%d gold and grain" % int(ev.get("value", 0)), HX_fff2c0, 16.0, 1.8)
			_play_sfx("crumble", 0.1)
			_play_sfx("star", 0.1)
		"death":
			_dust(g.x, g.y - 10.0 * k, 6, k, Color(1.0, 1.0, 1.0, 0.85), 0.6)
			_add_p({"kind": "soul", "x": g.x, "y": g.y - 16.0 * k, "vx": 0.0, "vy": -50.0 * k, "life": 0.9, "max": 0.9, "size": 5.0 * k, "color": HX_bfe8ff, "rot": 0.0, "vr": 0.0, "ground": g.y})
		"burst":
			_debris(g.x, g.y, 8, k, [HX_8f8d86, HX_b6b4ac, HX_d8bb8c])
			_dust(g.x, g.y, 10, k, Color(225.0 / 255.0, 205.0 / 255.0, 170.0 / 255.0, 0.85), 1.1)
			_add_p({"kind": "ring", "x": g.x, "y": g.y, "vx": 0.0, "vy": 0.0, "life": 0.35, "max": 0.35, "size": 28.0 * k, "color": Color(1.0, 230.0 / 255.0, 180.0 / 255.0, 0.9), "rot": 0.0, "vr": 0.0, "ground": g.y})
			shake = maxf(shake, 4.0)
			_play_sfx("crumble", 0.12)
		"spell":
			var sid: String = str(ev.get("kind", "agneya"))
			var def: Dictionary = RaidModel.SPELLS[sid]
			var col := Color(str(def["color"]))
			if sid == "indra":
				bolts.append({"x": g.x, "y": g.y, "t": 0.0, "seed": _rng.randf() * 1000.0})
				flash = 1.0
				shake = maxf(shake, 9.0)
				_dust(g.x, g.y, 18, k, Color(1.0, 250.0 / 255.0, 220.0 / 255.0, 0.9), 1.4)
				_sparks(g.x, g.y, 20, k, HX_fff7a0)
				_play_sfx("thunder", 0.2)
			else:
				_add_p({"kind": "ring", "x": g.x, "y": g.y, "vx": 0.0, "vy": 0.0, "life": 0.5, "max": 0.5, "size": float(def["radius"]) * float(cam["tw"]) * 0.707, "color": col, "rot": 0.0, "vr": 0.0, "ground": g.y})
				_play_sfx("spell", 0.2)
			var sp := g * view_zoom + view_pan
			_float_text(sp.x, sp.y - 40.0 * k, str(def["name"]) + "!", col, 20.0)
		"star":
			var n := int(ev.get("value", 1))
			_float_text(float(cam["w"]) * 0.5, float(cam["h"]) * 0.42, "★".repeat(n), HX_ffd24a, 52.0, 1.6)
			_play_sfx("star", 0.3)
		"pratibimba_spawn":
			var kind_p: String = str(ev.get("kind", "dhanush_burj"))
			var bdef_p: Dictionary = RaidModel.BUILDINGS.get(kind_p, {})
			var bname: String = str(bdef_p.get("name", kind_p)).to_upper()
			_add_p({"kind": "ring", "x": g.x, "y": g.y, "vx": 0.0, "vy": 0.0, "life": 0.6, "max": 0.6, "size": 46.0 * k, "color": Color(126.0 / 255.0, 240.0 / 255.0, 1.0, 0.95), "rot": 0.0, "vr": 0.0, "ground": g.y})
			_sparks(g.x, g.y - 20.0 * k, 20, k, HX_7ef0ff)
			_sparks(g.x, g.y - 36.0 * k, 8, k, HX_e8fdff)
			var sp_ps := g * view_zoom + view_pan
			_float_text(sp_ps.x, sp_ps.y - 64.0 * k, "%s MIRRORED!" % bname, HX_a8f6ff, 16.0, 1.5)
		"pratibimba_expire":
			_add_p({"kind": "ring", "x": g.x, "y": g.y, "vx": 0.0, "vy": 0.0, "life": 0.45, "max": 0.45, "size": 32.0 * k, "color": Color(126.0 / 255.0, 240.0 / 255.0, 1.0, 0.8), "rot": 0.0, "vr": 0.0, "ground": g.y})
			_sparks(g.x, g.y - 18.0 * k, 16, k, HX_7ef0ff)
			var sp_pe := g * view_zoom + view_pan
			_float_text(sp_pe.x, sp_pe.y - 44.0 * k, "PHANTOM FADES", HX_a8f6ff, 13.0, 1.0)
		"denied":
			var sp := g * view_zoom + view_pan
			var dkind: String = str(ev.get("kind", ""))
			if dkind == "pratibimba":
				_float_text(sp.x, sp.y - 20.0 * k, "No defense here to mirror!", HX_ff8a7a, 15.0, 0.9)
				_play_sfx("deny", 0.4)
			else:
				deny_t = 0.8
				var msg := "Can't land in the moat!" if dkind == "moat" else "Too close to the fortress!"
				_float_text(sp.x, sp.y - 20.0 * k, msg, HX_ff8a7a, 15.0, 0.9)
				_play_sfx("deny", 0.4)
		"hero_deploy":
			var sp := g * view_zoom + view_pan
			_sparks(g.x, g.y - 16.0 * k, 18, k, HX_ffd24a)
			_float_text(sp.x, sp.y - 54.0 * k, "★ %s ENTERS!" % str(battle.hero_def.get("name", "HERO")).to_upper(), HX_ffd24a, 18.0, 1.5)
			_play_sfx("shankha", 0.2)
		"hero_ability":
			var sp := g * view_zoom + view_pan
			_sparks(g.x, g.y - 18.0 * k, 22, k, HX_fff7a0)
			_float_text(sp.x, sp.y - 68.0 * k, "★ %s" % str(ev.get("kind", "ABILITY")), HX_fff7a0, 19.0, 1.6)
			shake = maxf(shake, 6.0)
			_play_sfx("dundubhi", 0.15)
		"stambha_block":
			var sp := g * view_zoom + view_pan
			_sparks(g.x, g.y - 20.0 * k, 18, k, Color(0.88, 0.7, 1.0))
			_float_text(sp.x, sp.y - 56.0 * k, "TAPA-STAMBHA WARDED!", Color(0.9, 0.72, 1.0), 16.0, 1.5)
			shake = maxf(shake, 4.0)
			_play_sfx("hit", 0.1)
		"chain_blast":
			scorches.append({"x": float(ev["x"]), "y": float(ev["y"]), "r": 2.2})
			var sp := g * view_zoom + view_pan
			_sparks(g.x, g.y - 14.0 * k, 20, k, Color(1.0, 0.62, 0.25))
			_float_text(sp.x, sp.y - 52.0 * k, "AGNI KUND ERUPTS!", Color(1.0, 0.68, 0.36), 16.0, 1.4)
			shake = maxf(shake, 7.0)
			_play_sfx("boom", 0.1)
		"terrain_bridge":
			var sp := g * view_zoom + view_pan
			if str(ev.get("kind", "")) == "setu":
				# Laid many times a raid, so quieter than Parvatastra's stone.
				_add_p({"kind": "ring", "x": g.x, "y": g.y, "vx": 0.0, "vy": 0.0, "life": 0.45, "max": 0.45, "size": 34.0 * k, "color": Color(214.0 / 255.0, 160.0 / 255.0, 90.0 / 255.0, 0.9), "rot": 0.0, "vr": 0.0, "ground": g.y})
				_dust(g.x, g.y, 7, k, Color(205.0 / 255.0, 170.0 / 255.0, 120.0 / 255.0, 0.85), 0.8)
				_float_text(sp.x, sp.y - 40.0 * k, "SETU BUILT!", HX_ffe39a, 13.0, 1.1)
				_play_sfx("hit", 0.09)
			else:
				_dust(g.x, g.y, 16, k, Color(0.85, 0.72, 0.52, 0.9), 1.3)
				_float_text(sp.x, sp.y - 50.0 * k, "PARVATA · CAUSEWAY FORMED!", HX_ffe39a, 15.0, 1.5)
				shake = maxf(shake, 5.0)
				_play_sfx("boom", 0.1)
		"quench":
			var sp := g * view_zoom + view_pan
			_dust(g.x, g.y - 10.0 * k, 12, k, Color(0.82, 0.96, 1.0, 0.85), 1.1)
			_float_text(sp.x, sp.y - 52.0 * k, "AGNI KUND QUENCHED!", Color(0.62, 0.9, 1.0), 15.0, 1.4)
			_play_sfx("hit", 0.1)
		"tapas_boon":
			var sp := g * view_zoom + view_pan
			_sparks(g.x, g.y - 18.0 * k, 16, k, HX_ffd24a)
			_float_text(float(cam["w"]) * 0.5, float(cam["h"]) * 0.22, "✦ TAPAS BOON · +1 ASTRA!", HX_ffd24a, 18.0, 1.6)
			_play_sfx("star", 0.1)
		"synergy":
			var syn_id: String = str(ev.get("synergy", ""))
			if syn_id == "" or not RaidModel.SYNERGIES.has(syn_id):
				return
			var syn: Dictionary = RaidModel.SYNERGIES[syn_id]
			var syn_col := Color(str(syn["color"]))
			_sparks(g.x, g.y - 20.0 * k, 14, k, syn_col)
			var sp := g * view_zoom + view_pan
			_float_text(sp.x, sp.y - 62.0 * k, str(syn["name"]), syn_col, 17.0, 1.5)
			synergy_banner = {"id": syn_id, "t": 2.2, "max": 2.2}


# --- Drawing ------------------------------------------------------------------------------------

func _draw() -> void:
	if battle == null:
		return
	_spots.clear()
	var w := size.x
	var h := size.y
	if w <= 1.0 or h <= 1.0:
		return
	if map:
		_draw_map(w, h)
		if armoury:
			_draw_armoury(w, h)
		return
	var cam := RaidArt.make_iso_cam(w, h)
	var k := float(cam["k"])

	_ensure_apron()
	view_pan = _clamp_pan_for(view_pan, view_zoom, size)
	var shake_off := Vector2.ZERO
	if shake > 0.0:
		shake_off = Vector2((_rng.randf() - 0.5) * shake, (_rng.randf() - 0.5) * shake)
	var world_xf := Transform2D(0.0, Vector2(view_zoom, view_zoom), 0.0, view_pan + shake_off)
	if _ground_layer != null:
		_ground_layer.position = view_pan + shake_off
		_ground_layer.scale = Vector2(view_zoom, view_zoom)
		var key := _ground_state(w, h)
		if key != _ground_key:
			_ground_key = key
			_ground_layer.queue_redraw()
	draw_set_transform_matrix(world_xf)

	# Aqua sheen on fireproofed causeways & flickering flames on burning timber causeways
	for idx in range(battle.bridge_burn.size()):
		if int(battle.terrain[idx]) == RaidModel.TERRAIN_BRIDGE and battle.bridge_saved[idx] == 1:
			RaidArt.draw_bridge_blessing(self, cam, idx % RaidModel.GRID, idx / RaidModel.GRID, _time)
		var rem := battle.bridge_burn[idx]
		if rem > 0.0:
			RaidArt.draw_bridge_flames(self, cam, idx % RaidModel.GRID, idx / RaidModel.GRID, _time, rem / RaidModel.BRIDGE_BURN_DUR)

	# Persistent ground scorch marks
	for sc in scorches:
		var sp := RaidArt.iso(cam, float(sc["x"]), float(sc["y"]))
		RaidArt.draw_ellipse(self, sp.x, sp.y, float(sc["r"]) * float(cam["tw"]) * 0.44, float(sc["r"]) * float(cam["th"]) * 0.44, Color(0.13, 0.07, 0.05, 0.34), k, 0.0, 18)

	# Astra zones on the ground
	for z in battle.zones:
		var c := RaidArt.iso(cam, float(z["x"]), float(z["y"]))
		var def: Dictionary = RaidModel.SPELLS[z["spell"]]
		var col := Color(str(def["color"]))
		var pulse := 1.0 + sin(_time * 8.0) * 0.03
		var rx := float(z["radius"]) * float(cam["tw"]) * 0.707 * pulse
		var ry := float(z["radius"]) * float(cam["th"]) * 0.707 * pulse
		RaidArt.draw_ellipse(self, c.x, c.y, rx, ry, Color(col.r, col.g, col.b, 0.2), k, 0.0, 24)
		RaidArt.draw_ellipse_stroke(self, c.x, c.y, rx, ry, col, maxf(1.5, 3.0 * k), 24)

	_draw_breach_sprints(cam)

	# Depth-sorted entities: rim props, buildings/walls, troops
	var ents: Array = []
	var wall_at: Dictionary = {}
	for bd in battle.buildings:
		if bd["def"]["role"] == "wall" and not bd["destroyed"]:
			wall_at[int(bd["y"]) * RaidModel.GRID + int(bd["x"])] = true
	for p in _props:
		ents.append({"key": float(p["x"]) + float(p["y"]), "kind": "prop", "data": p})
	for bd in battle.buildings:
		if bd["def"]["role"] == "wall" and not bd["destroyed"]:
			var bx := int(bd["x"])
			var by := int(bd["y"])
			ents.append({
				"key": float(bx + by + 1),
				"kind": "wall",
				"data": bd,
				"e": wall_at.has(by * RaidModel.GRID + bx + 1),
				"s": wall_at.has((by + 1) * RaidModel.GRID + bx),
			})
		else:
			ents.append({
				"key": float(bd["x"]) + float(bd["y"]) + float(bd["size"]) - (2.0 if bd["destroyed"] else 0.0),
				"kind": "building",
				"data": bd,
			})
	# Phantoms sort a little forward, so the tower they stand beside never hides them.
	for at_var in battle.allied_turrets:
		var at_e: Dictionary = at_var
		ents.append({"key": float(at_e["x"]) + float(at_e["y"]) + 2.0, "kind": "allied_turret", "data": at_e})
	var use_motion := RaidUnitMotion.is_enabled()
	if use_motion:
		for g: Dictionary in _motion.corpses():
			ents.append({"key": float(g["x"]) + float(g["y"]) - 0.2, "kind": "corpse", "data": g})
	for t in battle.troops:
		ents.append({"key": float(t["x"]) + float(t["y"]) + (10.0 if t["def"].get("flying", false) else 0.0), "kind": "troop", "data": t})
	var cmd: Dictionary = battle.commander
	if not cmd["dead"]:
		ents.append({"key": float(cmd["x"]) + float(cmd["y"]), "kind": "commander", "data": cmd})

	ents.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a["key"]) < float(b["key"]))
	var cam_key := "%d|%d" % [int(w), int(h)]
	if cam_key != _geo_cam:
		_geo_cam = cam_key
		_geo_cache.clear()
		_pen.sprites.clear()
	draw_set_transform_matrix(Transform2D.IDENTITY)
	_pen.reset(world_xf)
	for ent in ents:
		match ent["kind"]:
			"prop":
				var pd: Dictionary = ent["data"]
				_pen.cached(_geo_cache, "p%d_%d" % [int(float(pd["x"]) * 10.0), int(float(pd["y"]) * 10.0)],
					func() -> void: RaidArt.draw_prop(_pen, cam, pd, 0.0))
			"wall":
				var wd: Dictionary = ent["data"]
				var we := bool(ent["e"])
				var ws := bool(ent["s"])
				var dmg_tier := 2 if float(wd["hp"]) < float(wd["maxHp"]) * 0.33 else (1 if float(wd["hp"]) < float(wd["maxHp"]) * 0.66 else 0)
				var wkey := "w%d_%d_%d%d%d_%d" % [int(wd["x"]), int(wd["y"]), int(we), int(ws), int(float(wd["hitFlash"]) > 0.3), dmg_tier]
				if wd["kind"] == "kantaka":
					_pen.cached(_geo_cache, "k" + wkey, func() -> void: RaidArt.draw_kantaka(_pen, cam, wd, we, ws))
				else:
					_pen.cached(_geo_cache, wkey, func() -> void: RaidArt.draw_wall(_pen, cam, wd, we, ws))
			"building":
				RaidArt.draw_building(_pen, cam, ent["data"], _time, world_xf)
			"allied_turret":
				_draw_allied_turret(cam, ent["data"], world_xf)
			"corpse":
				var gd: Dictionary = ent["data"]
				var gl := RaidArt.SLOPE_LIFT if battle.terrain_at(float(gd["x"]), float(gd["y"])) == RaidModel.TERRAIN_SLOPE else 0.0
				RaidArt.draw_corpse(_pen, cam, gd, world_xf, gl)
			"troop":
				var td: Dictionary = ent["data"]
				var tl := RaidArt.SLOPE_LIFT if battle.terrain_at(float(td["x"]), float(td["y"])) == RaidModel.TERRAIN_SLOPE else 0.0
				var tp: Dictionary = _motion.troop_pose(td) if use_motion else {}
				RaidArt.draw_troop(_pen, cam, td, world_xf, tl, tp)
			"commander":
				var cd: Dictionary = ent["data"]
				var cl := RaidArt.SLOPE_LIFT if battle.terrain_at(float(cd["x"]), float(cd["y"])) == RaidModel.TERRAIN_SLOPE else 0.0
				var cp: Dictionary = _motion.commander_pose(cd) if use_motion else {}
				RaidArt.draw_commander(_pen, cam, cd, _time, world_xf, cl, cp)
	_pen.flush(self)
	draw_set_transform_matrix(world_xf)

	# Persistent status visuals: Mandir golden heal beams, Sammohana sleep rings & Varuna quench rings.
	for bd in battle.buildings:
		if bd["destroyed"]:
			continue
		var bx := float(bd["x"]) + float(bd["size"]) * 0.5
		var by := float(bd["y"]) + float(bd["size"]) * 0.5
		var p := RaidArt.iso(cam, bx, by, 1.4)
		if float(bd.get("sleepT", 0.0)) > 0.0:
			RaidArt.draw_ellipse_stroke(self, p.x, p.y + 14.0 * k, float(bd["size"]) * float(cam["tw"]) * 0.34, float(bd["size"]) * float(cam["th"]) * 0.34, Color(0.85, 0.7, 1.0, 0.85), maxf(1.2, 2.2 * k), 18)
		if float(bd.get("quenchT", 0.0)) > 0.0:
			RaidArt.draw_ellipse_stroke(self, p.x, p.y + 12.0 * k, float(bd["size"]) * float(cam["tw"]) * 0.35, float(bd["size"]) * float(cam["th"]) * 0.35, Color(0.47, 0.88, 1.0, 0.85), maxf(1.2, 2.2 * k), 18)
		if bd["kind"] == "mandir" and battle.stage == "battle":
			var from := RaidArt.iso(cam, bx, by, 2.2)
			var beam_col := Color(1.0, 0.88, 0.46, 0.55 + sin(_time * 6.0 + float(int(bd["id"]))) * 0.25)
			for t in battle.buildings:
				if t["destroyed"] or t["def"]["role"] != "defense" or float(t["hp"]) >= float(t["maxHp"]):
					continue
				var tx := float(t["x"]) + float(t["size"]) * 0.5
				var ty := float(t["y"]) + float(t["size"]) * 0.5
				if Vector2(tx - bx, ty - by).length() <= RaidModel.MANDIR_HEAL_RADIUS:
					draw_line(from, RaidArt.iso(cam, tx, ty, 1.1), beam_col, maxf(1.2, 2.2 * k))
			if not cmd["dead"] and float(cmd["hp"]) < float(cmd["maxHp"]) and Vector2(float(cmd["x"]) - bx, float(cmd["y"]) - by).length() <= RaidModel.MANDIR_HEAL_RADIUS:
				var cl := RaidArt.SLOPE_LIFT if battle.terrain_at(float(cmd["x"]), float(cmd["y"])) == RaidModel.TERRAIN_SLOPE else 0.0
				draw_line(from, RaidArt.iso(cam, float(cmd["x"]), float(cmd["y"]), 1.0 + cl), beam_col, maxf(1.2, 2.2 * k))

	_draw_bridge_progress(cam)
	_draw_shots(cam, world_xf)
	_draw_particles(k, world_xf)
	_draw_bolts(cam)
	_draw_strikes(cam)
	var sel_kind: String = str(battle.selected.get("kind", ""))
	var sel_id: String = str(battle.selected.get("id", ""))
	if battle.stage == "scout" or (battle.stage == "battle" and sel_kind == "spell" and (sel_id == "agneya" or sel_id == "indra" or sel_id == "pratibimba")):
		_draw_ward_rings(cam)
	if battle.stage == "scout" and not cmd["dead"]:
		_draw_guard_ring(cam)
	_draw_preview(cam)

	draw_set_transform_matrix(Transform2D.IDENTITY)
	if not cmd["dead"]:
		var big := 1.85 if cmd["def"]["style"] == "giant" else 1.45
		var na := RaidArt.iso(cam, float(cmd["x"]), float(cmd["y"])) * view_zoom + view_pan + shake_off
		_chunky_text(str(cmd["def"]["name"]), na.x, na.y - 55.0 * k * big * view_zoom, maxf(10.0, 12.0 * k), HX_ffd24a)

	if flash > 0.0:
		draw_rect(Rect2(0, 0, w, h), Color(1.0, 252.0 / 255.0, 230.0 / 255.0, flash * 0.5), true)

	for fl in floaters:
		var life := float(fl["life"])
		var max_l := float(fl["max"])
		var a := minf(1.0, life / (max_l * 0.4))
		var pop := 1.0 + maxf(0.0, (life - max_l * 0.8) / (max_l * 0.2)) * 0.4
		var c: Color = fl["color"]
		_chunky_text(str(fl["text"]), float(fl["x"]), float(fl["y"]), float(fl["size"]) * pop, Color(c.r, c.g, c.b, a), HORIZONTAL_ALIGNMENT_CENTER, _font_ui)

	_draw_top_hud(w)
	if battle.stage == "battle":
		_draw_synergy_banner(w)
	_draw_tray(w, h)
	if battle.stage == "scout" and not armoury:
		_draw_scout(w, h)
	if battle.stage == "scout" and armoury:
		_draw_armoury(w, h)
	if battle.stage == "over":
		_draw_results(w, h)
	if not armoury:
		var gv := guide.view(battle)
		if not gv.is_empty():
			_draw_guide(w, h, gv)
		elif tip != "" and battle.stage == "scout":
			# A first-meeting tip uses the guide's panel and arrow, with its own button and no skip.
			var at: Dictionary = RaidTips.anchors(battle)
			var anchor := {"kind": "none"}
			if at.has(tip):
				var v: Vector2 = at[tip]
				anchor = {"kind": "tile", "x": v.x, "y": v.y}
			var td: Dictionary = RaidTips.TIPS[tip]
			_draw_guide(w, h, {"step": "palace", "title": td["title"], "text": td["text"], "anchor": anchor, "button": "Got it", "index": 0, "count": 1}, true)


## The first-raid guide: a speech panel under the HUD and a bobbing arrow at what it means.
func _draw_guide(w: float, h: float, g: Dictionary, is_tip: bool = false) -> void:
	draw_set_transform_matrix(Transform2D.IDENTITY)
	var short := h < 640.0
	var anchor: Dictionary = g["anchor"]
	var has_target := false
	var target := Vector2.ZERO
	if anchor["kind"] == "tile":
		var p := tile_to_screen(Vector2(float(anchor["x"]), float(anchor["y"])))
		var cam := RaidArt.make_iso_cam(w, h)
		var kz := float(cam["k"]) * view_zoom
		target = Vector2(p.x, p.y - 6.0 * kz)
		has_target = true
		var pulse := fmod(_time * 1.4, 1.0)
		RaidArt.draw_ellipse_stroke(self, p.x, p.y, (10.0 + pulse * 26.0) * kz, (5.0 + pulse * 13.0) * kz,
			Color(1.0, 228.0 / 255.0, 92.0 / 255.0, 0.9 * (1.0 - pulse)), 3.0 * kz)
	elif anchor["kind"] == "tray":
		for sp in _spots:
			if sp["id"] == anchor["id"]:
				var r: Rect2 = sp["rect"]
				target = Vector2(r.position.x + r.size.x * 0.5, r.position.y - 4.0)
				has_target = true
				var glow := Color(1.0, 228.0 / 255.0, 92.0 / 255.0, 0.55 + 0.45 * sin(_time * 7.0))
				var pts := RaidArt.round_rect_pts(r.position.x - 4.0, r.position.y - 4.0, r.size.x + 8.0, r.size.y + 8.0, 13.0)
				pts.append(pts[0])
				draw_polyline(pts, glow, 4.0)
				break
	if has_target:
		var bob := absf(sin(_time * 4.5)) * 10.0
		var ax := target.x
		var ay := target.y - 8.0 - bob
		RaidArt.draw_poly(self, PackedVector2Array([
			Vector2(ax, ay), Vector2(ax - 14.0, ay - 16.0), Vector2(ax - 6.0, ay - 16.0), Vector2(ax - 6.0, ay - 34.0),
			Vector2(ax + 6.0, ay - 34.0), Vector2(ax + 6.0, ay - 16.0), Vector2(ax + 14.0, ay - 16.0),
		]), HX_ffd84a, 1.0, 2.5)

	# Panel: wraps the text to fit, under the HUD (over it on short screens, between the corners).
	var pw := minf(470.0, w - (330.0 if short else 40.0))
	var px := (w - pw) * 0.5
	var py := 6.0 if short else 66.0
	var tsize := 12.0 if short else 13.5
	var tsz := int(round(tsize))
	var lines: Array[String] = []
	var line := ""
	for word in str(g["text"]).split(" "):
		var nxt := word if line == "" else line + " " + word
		if _font_ui.get_string_size(nxt, HORIZONTAL_ALIGNMENT_LEFT, -1, tsz).x > pw - 28.0 and line != "":
			lines.append(line)
			line = word
		else:
			line = nxt
	if line != "":
		lines.append(line)
	var lh := tsize + 4.0
	var btn_h := 26.0 if short else 30.0
	var ph := 34.0 + float(lines.size()) * lh + btn_h + 14.0
	_spots.append({"id": "raid-tip-panel" if is_tip else "raid-guide-panel", "rect": Rect2(px, py, pw, ph)})
	_draw_panel(px, py, pw, ph, 14.0, Color(32.0 / 255.0, 18.0 / 255.0, 10.0 / 255.0, 0.9))
	var rim := RaidArt.round_rect_pts(px + 3.0, py + 3.0, pw - 6.0, ph - 6.0, 11.0)
	rim.append(rim[0])
	draw_polyline(rim, Color(1.0, 216.0 / 255.0, 120.0 / 255.0, 0.55), 1.5)
	_chunky_text(str(g["title"]), px + 14.0, py + 18.0, 15.0 if short else 17.0, HX_ffe39a, HORIZONTAL_ALIGNMENT_LEFT, _font_display)
	_chunky_text("New ground" if is_tip else "%d / %d" % [int(g["index"]) + 1, int(g["count"])], px + pw - 14.0, py + 18.0, 11.0, HX_c9b08a, HORIZONTAL_ALIGNMENT_RIGHT, _font_ui)
	for i in range(lines.size()):
		_chunky_text(lines[i], px + 14.0, py + 40.0 + float(i) * lh, tsize, HX_f8ecd4, HORIZONTAL_ALIGNMENT_LEFT, _font_ui)
	var by := py + ph - btn_h - 10.0
	if str(g["button"]) != "":
		_draw_button("raid-tip-ok" if is_tip else "raid-guide-next", px + pw - 104.0, by, 92.0, btn_h, str(g["button"]), HX_3e9b4f, 13.0 if short else 15.0)
	if not is_tip and g["step"] != "results":
		_draw_button("raid-guide-skip", px + 12.0, by, 104.0, btn_h, "Skip guide", HX_7a5a3e, 12.0 if short else 13.0)


## The commander's guard ring while scouting: troops inside it draw him out.
func _draw_guard_ring(cam: Dictionary) -> void:
	var c: Dictionary = battle.commander
	var k := float(cam["k"])
	var g := RaidArt.iso(cam, float(c["homeX"]), float(c["homeY"]))
	var rx := RaidModel.COMMANDER_GUARD * float(cam["tw"]) * 0.707
	var ry := RaidModel.COMMANDER_GUARD * float(cam["th"]) * 0.707
	RaidArt.draw_ellipse(self, g.x, g.y, rx, ry, Color(1.0, 120.0 / 255.0, 70.0 / 255.0, 0.06), k, 0.0, 40)
	var pts := RaidArt.ellipse_pts(g.x, g.y, rx, ry, 48)
	var dashes := PackedVector2Array()
	for i in range(pts.size()):
		_dashes(dashes, pts[i], pts[(i + 1) % pts.size()], 8.0 * k, 6.0 * k)
	draw_multiline(dashes, Color(1.0, 170.0 / 255.0, 110.0 / 255.0, 0.85), maxf(1.0, 2.0 * k))


## Tapa-Stambha anti-Astra ward rings while scouting or aiming warded spells.
func _draw_ward_rings(cam: Dictionary) -> void:
	var k := float(cam["k"])
	var rx := RaidModel.STAMBHA_RADIUS * float(cam["tw"]) * 0.707
	var ry := RaidModel.STAMBHA_RADIUS * float(cam["th"]) * 0.707
	for st_var in battle.buildings:
		var st: Dictionary = st_var
		if bool(st["destroyed"]) or str(st["kind"]) != "tapa_stambha":
			continue
		var hexed: bool = float(st.get("hexT", 0.0)) > 0.0
		var g := RaidArt.iso(cam, float(st["x"]) + float(st["size"]) * 0.5, float(st["y"]) + float(st["size"]) * 0.5)
		var fill_col := Color(0.76, 0.51, 1.0, 0.04 if hexed else 0.08)
		var stroke_col := Color(0.84, 0.65, 1.0, 0.25 if hexed else 0.72)
		RaidArt.draw_ellipse(self, g.x, g.y, rx, ry, fill_col, k, 0.0, 40)
		var pts := RaidArt.ellipse_pts(g.x, g.y, rx, ry, 48)
		var dashes := PackedVector2Array()
		for i in range(pts.size()):
			_dashes(dashes, pts[i], pts[(i + 1) % pts.size()], 7.0 * k, 5.0 * k)
		draw_multiline(dashes, stroke_col, maxf(1.0, 1.8 * k))


## A Pratibimba phantom: a small see-through cyan copy of its tower in a column of light, ringed by the time it has left.
func _draw_allied_turret(cam: Dictionary, at: Dictionary, world_xf: Transform2D) -> void:
	var k: float = float(cam["k"])
	var ax: float = float(at["x"])
	var ay: float = float(at["y"])
	var sz: float = float(at["size"])
	var g: Vector2 = RaidArt.iso(cam, ax, ay)
	var left: float = maxf(0.0, 1.0 - float(at["t"]) / maxf(0.001, float(at["dur"])))
	var pulse: float = 0.5 + 0.5 * sin(_time * 6.0 + float(int(at["id"])))
	var rx: float = sz * float(cam["tw"]) * 0.32
	var ry: float = sz * float(cam["th"]) * 0.32

	_pen.draw_set_transform_matrix(world_xf)
	RaidArt.draw_ellipse(_pen, g.x, g.y, rx, ry, Color(126.0 / 255.0, 240.0 / 255.0, 1.0, 0.16 + pulse * 0.12), k, 0.0, 24)
	RaidArt.draw_ellipse_stroke(_pen, g.x, g.y, rx, ry, Color(126.0 / 255.0, 240.0 / 255.0, 1.0, 0.35), maxf(1.2, 1.6 * k), 24)
	if left > 0.01:
		var segs: int = maxi(4, int(ceil(left * 28.0)))
		var arc_pts := PackedVector2Array()
		arc_pts.resize(segs + 1)
		for i in range(segs + 1):
			var a: float = -PI * 0.5 + (float(i) / float(segs)) * left * TAU
			arc_pts[i] = Vector2(g.x + cos(a) * rx, g.y + sin(a) * ry)
		_pen.draw_polyline(arc_pts, HX_7ef0ff, maxf(1.8, 3.4 * k))

	var bdef: Dictionary = at["def"]
	var ghost: Dictionary = {
		"id": int(at["id"]),
		"kind": str(at["kind"]),
		"def": bdef,
		"x": ax - sz * 0.5,
		"y": ay - sz * 0.5,
		"size": int(at["size"]),
		"hp": float(at["max_hp"]),
		"maxHp": float(at["max_hp"]),
		"destroyed": false,
		"cd": float(at["cd"]),
		"aim": float(at["aim"]),
		"sinceShot": float(at["since_shot"]),
		"hitFlash": float(at["hit_flash"]),
		"goldLeft": 0.0,
		"grainLeft": 0.0,
		"goldMax": 0.0,
		"grainMax": 0.0,
		"turretAstra": str(at.get("turret_astra", "")),
	}
	var ghost_xf: Transform2D = world_xf * Transform2D(0.0, g) * Transform2D(0.0, Vector2(PHANTOM_SCALE, PHANTOM_SCALE), 0.0, Vector2.ZERO) * Transform2D(0.0, -g)
	var from_v: int = _pen.vertex_count()
	RaidArt.draw_building(_pen, cam, ghost, _time, ghost_xf)
	_pen.tint_since(from_v, HX_7ef0ff, 0.45, 0.5 + pulse * 0.12)

	# Cyan light column and climbing scan ring
	_pen.draw_set_transform_matrix(world_xf)
	var tall_h: float = float(PHANTOM_TALL.get(str(at["kind"]), 2.8))
	var top_pt: Vector2 = RaidArt.iso(cam, ax, ay, tall_h)
	var height: float = (g.y - top_pt.y) * PHANTOM_SCALE
	var glow_col := Color(126.0 / 255.0, 240.0 / 255.0, 1.0, (0.16 + pulse * 0.08))
	_pen.draw_rect(Rect2(g.x - rx * 0.7, g.y - height, rx * 1.4, height), glow_col, true)
	var climb: float = fmod(_time * 0.7 + float(int(at["id"])) * 0.37, 1.0)
	RaidArt.draw_ellipse_stroke(_pen, g.x, g.y - height * climb, rx * 0.7, ry * 0.7, Color(220.0 / 255.0, 252.0 / 255.0, 1.0, 0.75 * (1.0 - climb)), maxf(1.0, 1.4 * k), 18)
	RaidArt.draw_hp_bar(_pen, k, g.x, g.y - height - 8.0 * k, float(at["hp"]) / maxf(1.0, float(at["max_hp"])), 24.0, HX_7ef0ff)
	_pen.draw_set_transform_matrix(world_xf)


## Commander arrow volleys: a red target on the ground and a shower of arrows coming down on it.
func _draw_strikes(cam: Dictionary) -> void:
	var k := float(cam["k"])
	for s in battle.strikes:
		var f := minf(1.0, float(s["t"]) / float(s["delay"]))
		var c := RaidArt.iso(cam, float(s["x"]), float(s["y"]))
		var rx := float(s["radius"]) * float(cam["tw"]) * 0.707
		var ry := float(s["radius"]) * float(cam["th"]) * 0.707
		RaidArt.draw_ellipse(self, c.x, c.y, rx, ry, Color(1.0, 60.0 / 255.0, 40.0 / 255.0, 0.1 + f * 0.18), k, 0.0, 28)
		RaidArt.draw_ellipse_stroke(self, c.x, c.y, rx, ry, Color(1.0, 90.0 / 255.0, 60.0 / 255.0, 0.5 + sin(_time * 20.0) * 0.3), maxf(1.0, 2.4 * k), 28)
		var seed_v := float(int(s["id"]) * 97)
		var outer := PackedVector2Array()
		var inner := PackedVector2Array()
		for i in range(16):
			seed_v = fmod(seed_v * 9301.0 + 49297.0, 233280.0)
			var a := seed_v / 233280.0 * TAU
			seed_v = fmod(seed_v * 9301.0 + 49297.0, 233280.0)
			var r := sqrt(seed_v / 233280.0)
			seed_v = fmod(seed_v * 9301.0 + 49297.0, 233280.0)
			var lag := seed_v / 233280.0 * 0.25
			var ff := clampf((f - lag) / (1.0 - lag), 0.0, 1.0)
			if ff <= 0.0:
				continue
			var gx := c.x + cos(a) * rx * r
			var gy := c.y + sin(a) * ry * r
			var ay := gy - (1.0 - ff) * 260.0 * k
			var ax := gx - (1.0 - ff) * 70.0 * k
			outer.append(Vector2(ax - 4.0 * k, ay - 14.0 * k))
			outer.append(Vector2(ax, ay))
		if outer.size() > 0:
			inner = outer
			draw_multiline(outer, INK, maxf(1.0, 2.6 * k))
			draw_multiline(inner, HX_f2e2c0, maxf(1.0, 1.4 * k))


## Spend banked loot on troop levels. Taps outside the panel close it.
func _draw_armoury(w: float, h: float) -> void:
	draw_rect(Rect2(0, 0, w, h), Color(15.0 / 255.0, 8.0 / 255.0, 4.0 / 255.0, 0.6), true)
	_spots.append({"id": "raid-armoury-close", "rect": Rect2(0, 0, w, h)})
	var pw := minf(600.0, w - 24.0)
	var ph := minf(430.0, h - 20.0)
	var x := (w - pw) * 0.5
	var y := (h - ph) * 0.5
	_draw_panel(x, y, pw, ph, 16.0, Color(52.0 / 255.0, 32.0 / 255.0, 20.0 / 255.0, 0.97))
	_spots.append({"id": "raid-armoury-panel", "rect": Rect2(x, y, pw, ph)})
	var head := 50.0
	_chunky_text("Armoury", x + 18.0, y + head * 0.5 + 2.0, minf(24.0, pw / 18.0), HX_ffe39a, HORIZONTAL_ALIGNMENT_LEFT, _font_display)
	var tx := x + pw - 64.0 - minf(250.0, pw * 0.42)
	var ty := y + head * 0.5 + 2.0
	draw_circle(Vector2(tx, ty), 7.0, HX_ffd24a)
	draw_arc(Vector2(tx, ty), 7.0, 0.0, TAU, 14, INK, 2.0)
	_chunky_text(str(int(progress["gold"])), tx + 12.0, ty, 15.0, HX_fff2c0, HORIZONTAL_ALIGNMENT_LEFT)
	draw_circle(Vector2(tx + 92.0, ty), 7.0, HX_e8dcae)
	draw_arc(Vector2(tx + 92.0, ty), 7.0, 0.0, TAU, 14, INK, 2.0)
	_chunky_text(str(int(progress["grain"])), tx + 104.0, ty, 15.0, HX_fff8e8, HORIZONTAL_ALIGNMENT_LEFT)
	_draw_button("raid-armoury-close", x + pw - 48.0, y + 10.0, 36.0, 32.0, "x", HX_6d5a4a, 16.0)
	var row_h := (ph - head - 10.0) / float(RaidModel.TROOP_ORDER.size())
	for i in range(RaidModel.TROOP_ORDER.size()):
		var id: String = RaidModel.TROOP_ORDER[i]
		var def: Dictionary = RaidModel.TROOPS[id]
		var lvl := int(progress["levels"].get(id, 1))
		var ry := y + head + float(i) * row_h
		var glow := _up_flash_t / 0.7 if _up_flash_id == id else 0.0
		var row_col := Color(199.0 / 255.0, 125.0 / 255.0, 1.0, 0.15 + glow * 0.45) if glow > 0.0 else Color(1.0, 1.0, 1.0, 0.05 if i % 2 == 1 else 0.09)
		RaidArt.draw_round_rect(self, x + 10.0, ry + 2.0, pw - 20.0, row_h - 4.0, 10.0, row_col)
		var port := minf(1.0, row_h / 64.0)
		var kk := (0.62 if id == "gaja" else (0.8 if id == "ashvarohi" else 1.05)) * port
		_pen.reset(Transform2D.IDENTITY)
		RaidArt.draw_troop_at(_pen, kk, x + 42.0, ry + row_h * 0.78, id, {
			"phase": _time * 6.0, "walking": glow > 0.0, "blow": 9.0, "interval": 1.0,
			"cd": 0.4, "face": 1, "flash": 0.0, "spawn": 1.0, "boosted": false,
		}, Transform2D.IDENTITY)
		_pen.flush(self)
		var nx := x + 80.0
		_chunky_text(str(def["name"]), nx, ry + row_h * 0.3, minf(16.0, row_h * 0.3), HX_fffaf0, HORIZONTAL_ALIGNMENT_LEFT)
		for l in range(RaidModel.MAX_TROOP_LEVEL):
			var pc := Vector2(nx + 6.0 + float(l) * 14.0, ry + row_h * 0.62)
			draw_circle(pc, 5.0, HX_c77dff if l < lvl else Color(1.0, 1.0, 1.0, 0.15))
			draw_arc(pc, 5.0, 0.0, TAU, 12, INK, 1.5)
		var hp := int(round(float(def["hp"]) * RaidModel.level_mul(lvl)))
		var dmg := int(round(float(def["damage"]) * RaidModel.level_mul(lvl)))
		var cost := RaidModel.upgrade_cost(id, lvl)
		var stat := "HP %d  ·  Dmg %d" % [hp, dmg]
		if not cost.is_empty():
			stat += "   ->  %d / %d" % [int(round(float(def["hp"]) * RaidModel.level_mul(lvl + 1))), int(round(float(def["damage"]) * RaidModel.level_mul(lvl + 1)))]
		var sx := nx + float(RaidModel.MAX_TROOP_LEVEL) * 14.0 + 10.0
		if pw > 420.0:
			_chunky_text(stat, sx, ry + row_h * 0.62, 12.0, HX_e8d8bc, HORIZONTAL_ALIGNMENT_LEFT)
		else:
			_chunky_text("HP %d · Dmg %d" % [hp, dmg], nx, ry + row_h * 0.88, 11.0, HX_e8d8bc, HORIZONTAL_ALIGNMENT_LEFT)
		var bw := minf(130.0, pw * 0.26)
		var bh := minf(38.0, row_h - 12.0)
		var bx := x + pw - 20.0 - bw
		var by := ry + (row_h - bh) * 0.5
		if cost.is_empty():
			_chunky_text("MAX", bx + bw * 0.5, ry + row_h * 0.5, 16.0, HX_c77dff, HORIZONTAL_ALIGNMENT_CENTER, _font_display)
			continue
		var afford := int(progress["gold"]) >= int(cost["gold"]) and int(progress["grain"]) >= int(cost["grain"])
		_draw_button("raid-up-%s" % id, bx, by, bw, bh, "%dg  %dgr" % [int(cost["gold"]), int(cost["grain"])], HX_4caf50 if afford else HX_6d5a4a, 13.0)


func _ensure_apron() -> void:
	if _apron_for == battle:
		return
	_apron.clear()
	for bd in battle.buildings:
		var bx := int(bd["x"])
		var by := int(bd["y"])
		var sz := int(bd["size"])
		for i in range(bx - 1, bx + sz + 1):
			for j in range(by - 1, by + sz + 1):
				if i >= 0 and j >= 0 and i < RaidModel.GRID and j < RaidModel.GRID:
					_apron[j * RaidModel.GRID + i] = true
	_apron_for = battle


## Golden ground glow and speed streaks behind each rider on a Breach-Charge.
func _draw_breach_sprints(cam: Dictionary) -> void:
	var k := float(cam["k"])
	for t in battle.troops:
		var left := float(t.get("breachSprintT", 0.0))
		if left <= 0.0 or float(t["hp"]) <= 0.0:
			continue
		var tx := float(t["x"])
		var ty := float(t["y"])
		var lift := RaidArt.SLOPE_LIFT if battle.terrain_at(tx, ty) == RaidModel.TERRAIN_SLOPE else 0.0
		var p := RaidArt.iso(cam, tx, ty, lift)
		var fade := minf(1.0, left / (RaidModel.SYNERGY_BREACH_SPRINT_DUR * 0.25))
		RaidArt.draw_ellipse(self, p.x, p.y + 1.0 * k, 13.0 * k, 6.5 * k, Color(1.0, 196.0 / 255.0, 84.0 / 255.0, 0.24 * fade), k, 0.0, 18)
		var facing := float(int(t.get("facing", 1)))
		var tid := float(int(t["id"]))
		var col := Color(1.0, 209.0 / 255.0, 102.0 / 255.0, 0.6 * fade)
		var lw := maxf(1.0, 1.8 * k)
		for i in range(3):
			var sy := p.y - (3.0 + float(i) * 6.0) * k
			var sx := p.x - facing * (11.0 + 2.0 * sin(_time * 14.0 + tid + float(i) * 2.1)) * k
			var seg_len := (15.0 if i == 1 else 10.0) * k
			draw_line(Vector2(sx, sy), Vector2(sx - facing * seg_len, sy), col, lw)


## Compact pill naming the latest synergy, below the top HUD.
func _draw_synergy_banner(w: float) -> void:
	if synergy_banner.is_empty():
		return
	var sid: String = str(synergy_banner.get("id", ""))
	if not RaidModel.SYNERGIES.has(sid):
		return
	var syn: Dictionary = RaidModel.SYNERGIES[sid]
	var t_rem := float(synergy_banner["t"])
	var t_max := float(synergy_banner["max"])
	var alpha := clampf(minf((t_max - t_rem) / 0.15, t_rem / 0.6), 0.0, 1.0)
	if alpha <= 0.001:
		return
	var pw := 226.0
	var x := (w - pw) * 0.5
	var y := 124.0 if w < 740.0 else 76.0
	RaidArt.draw_round_rect(self, x, y, pw, 40.0, 20.0, Color(30.0 / 255.0, 18.0 / 255.0, 12.0 / 255.0, 0.8 * alpha))
	var outer_pts := RaidArt.round_rect_pts(x, y, pw, 40.0, 20.0)
	outer_pts.append(outer_pts[0])
	draw_polyline(outer_pts, Color(INK.r, INK.g, INK.b, INK.a * alpha), 2.5)
	var border_pts := RaidArt.round_rect_pts(x + 3.0, y + 3.0, pw - 6.0, 34.0, 17.0)
	border_pts.append(border_pts[0])
	var col := Color(str(syn["color"]))
	draw_polyline(border_pts, Color(col.r, col.g, col.b, alpha), 1.5)
	_chunky_text(str(syn["name"]), w * 0.5, y + 14.0, 13.0, Color(col.r, col.g, col.b, alpha), HORIZONTAL_ALIGNMENT_CENTER, _font_display)
	var sub_col := Color("#fff4d8")
	_chunky_text(str(syn["subtitle"]), w * 0.5, y + 28.0, 10.5, Color(sub_col.r, sub_col.g, sub_col.b, alpha), HORIZONTAL_ALIGNMENT_CENTER, _font_ui)


## Compact amber channeling bar over each Setu-Vanara building a causeway.
func _draw_bridge_progress(cam: Dictionary) -> void:
	var k := float(cam["k"])
	var bw := 20.0 * k
	var bh := 4.0 * k
	for t in battle.troops:
		if not bool(t.get("bridgeBuilding", false)):
			continue
		var p := RaidArt.iso(cam, float(t["x"]), float(t["y"]), 2.3)
		draw_rect(Rect2(p.x - bw * 0.5 - k, p.y - k, bw + 2.0 * k, bh + 2.0 * k), INK, true)
		var frac := minf(1.0, float(t.get("bridgeChannelT", 0.0)) / RaidModel.SETU_CHANNEL_DUR)
		draw_rect(Rect2(p.x - bw * 0.5, p.y, bw * frac, bh), RaidArt.HX_ffb84a, true)


## Everything the ground layer shows: screen size, which fortress, what still stands (the deploy
## line follows it), whether the raid is over, terrain updates, and the refusal flash.
func _ground_state(w: float, h: float) -> String:
	var down := 0
	for bd in battle.buildings:
		if bd["destroyed"]:
			down += 1
	return "%d|%d|%d|%d|%d|%d|%d" % [int(w), int(h), battle.get_instance_id(), down, int(battle.stage == "over"), int(ceil(deny_t * 10.0)), battle.terrain_ver]


func _draw_ground_layer() -> void:
	if battle == null:
		return
	var w := size.x
	var h := size.y
	if w <= 1.0 or h <= 1.0:
		return
	_ensure_apron()
	var cam := RaidArt.make_iso_cam(w, h)
	var lanka := battle.chapter() >= 7
	var bg_top := Color("#3e1d2a") if lanka else HX_2f5a2a
	var bg_bot := Color("#191024") if lanka else HX_1d3a1c
	# Backdrop overhangs the edges so a screen shake never shows a gap.
	_ground_layer.draw_polygon(
		PackedVector2Array([Vector2(-24, -24), Vector2(w + 24, -24), Vector2(w + 24, h + 24), Vector2(-24, h + 24)]),
		PackedColorArray([bg_top, bg_top, bg_bot, bg_bot])
	)
	RaidArt.draw_ground(_ground_layer, cam, 0.0, _apron, battle.terrain, lanka)
	if battle.stage != "over":
		_draw_deploy_edge(cam)


func _dashes(out: PackedVector2Array, a: Vector2, b: Vector2, dash: float, gap: float) -> void:
	var diff := b - a
	var length := diff.length()
	if length < 0.5:
		return
	var dir := diff / length
	var d := 0.0
	while d < length:
		out.append(a + dir * d)
		out.append(a + dir * minf(length, d + dash))
		d += dash + gap


func _draw_deploy_edge(cam: Dictionary) -> void:
	var g := RaidModel.GRID
	var k := float(cam["k"])
	var deny := deny_t > 0.0
	var lw := (3.0 if deny else 1.6) * k
	var col := Color(1.0, 70.0 / 255.0, 50.0 / 255.0, minf(1.0, 0.5 + deny_t * 0.6)) if deny else Color(1.0, 1.0, 1.0, 0.45)
	var dash := 6.0 * k
	var gap := 5.0 * k
	var segs := PackedVector2Array()
	var blocked := func(x: int, y: int) -> bool:
		return x >= 0 and y >= 0 and x < g and y < g and not battle.can_deploy(float(x) + 0.5, float(y) + 0.5)
	for x in range(g):
		for y in range(g):
			if not blocked.call(x, y):
				continue
			if not blocked.call(x, y - 1):
				_dashes(segs, RaidArt.iso(cam, float(x), float(y)), RaidArt.iso(cam, float(x + 1), float(y)), dash, gap)
			if not blocked.call(x, y + 1):
				_dashes(segs, RaidArt.iso(cam, float(x), float(y + 1)), RaidArt.iso(cam, float(x + 1), float(y + 1)), dash, gap)
			if not blocked.call(x - 1, y):
				_dashes(segs, RaidArt.iso(cam, float(x), float(y)), RaidArt.iso(cam, float(x), float(y + 1)), dash, gap)
			if not blocked.call(x + 1, y):
				_dashes(segs, RaidArt.iso(cam, float(x + 1), float(y)), RaidArt.iso(cam, float(x + 1), float(y + 1)), dash, gap)
	if segs.size() >= 2:
		_ground_layer.draw_multiline(segs, col, lw)


func _draw_shots(cam: Dictionary, world_xf: Transform2D) -> void:
	var k := float(cam["k"])
	for s in battle.shots:
		var f := minf(1.0, float(s["t"]) / maxf(0.001, float(s["dur"])))
		var kind: String = s["kind"]
		var z0 := 3.6 if kind == "arrow" else (1.0 if (kind == "ball" or kind == "fireball") else 0.9)
		var x0 := float(s["x0"])
		var y0 := float(s["y0"])
		var x1 := float(s["x1"])
		var y1 := float(s["y1"])
		var arc := float(s["arc"])
		var pos_at := func(q: float) -> Dictionary:
			var x := lerpf(x0, x1, q)
			var y := lerpf(y0, y1, q)
			var z := z0 + (0.4 - z0) * q + arc * 4.0 * q * (1.0 - q) * 1.6
			return {"g": RaidArt.iso(cam, x, y), "p": RaidArt.iso(cam, x, y, z)}
		var cur: Dictionary = pos_at.call(f)
		var nxt: Dictionary = pos_at.call(minf(1.0, f + 0.03))
		var gp: Vector2 = cur["g"]
		var pp: Vector2 = cur["p"]
		var np: Vector2 = nxt["p"]
		var allied: bool = bool(s.get("allied", false))
		RaidArt.draw_ellipse(self, gp.x, gp.y, 4.0 * k, 2.0 * k, Color(20.0 / 255.0, 15.0 / 255.0, 5.0 / 255.0, 0.25), k, 0.0, 10)
		if kind == "arrow" or kind == "troop_arrow":
			if allied:
				var trail_pt: Vector2 = pos_at.call(maxf(0.0, f - 0.14))["p"]
				draw_line(trail_pt, pp, Color(126.0 / 255.0, 240.0 / 255.0, 1.0, 0.92), maxf(1.2, 2.2 * k))
			var ang := atan2(np.y - pp.y, np.x - pp.x)
			draw_set_transform_matrix(world_xf * Transform2D(ang, pp))
			draw_line(Vector2(-10.0 * k, 0.0), Vector2(6.0 * k, 0.0), INK, maxf(1.2, 2.6 * k))
			var shaft_col: Color = HX_c8faff if allied else (HX_f3e6c8 if kind == "arrow" else HX_d7ffd0)
			draw_line(Vector2(-10.0 * k, 0.0), Vector2(6.0 * k, 0.0), shaft_col, maxf(1.0, 1.4 * k))
			draw_colored_polygon(PackedVector2Array([Vector2(8.0 * k, 0.0), Vector2(3.0 * k, -2.5 * k), Vector2(3.0 * k, 2.5 * k)]), HX_e8fdff if allied else HX_dfe6ee)
			draw_set_transform_matrix(world_xf)
		else:
			var fire := kind == "fireball" or kind == "jwala_ball"
			var r := (7.0 if fire else 4.5) * k
			for i in range(1, 5):
				var tr: Vector2 = pos_at.call(maxf(0.0, f - float(i) * 0.04))["p"]
				var tr_col := Color(126.0 / 255.0, 240.0 / 255.0, 1.0, 0.55 - float(i) * 0.07) if allied else (Color(1.0, (150.0 - float(i) * 20.0) / 255.0, 40.0 / 255.0, 0.5 - float(i) * 0.1) if fire else Color(230.0 / 255.0, 230.0 / 255.0, 230.0 / 255.0, 0.4 - float(i) * 0.08))
				draw_circle(tr, r * (1.0 - float(i) * 0.18), tr_col)
			draw_circle(pp, r, HX_5cd8ee if allied else (HX_ffb12e if fire else HX_3a3530))
			draw_arc(pp, r, 0.0, TAU, 14, INK, maxf(1.0, 1.6 * k))
			if fire:
				draw_circle(pp - Vector2(r * 0.3, r * 0.3), r * 0.45, HX_e8fdff if allied else HX_fff3b0)


func _draw_particles(k: float, world_xf: Transform2D) -> void:
	for p in particles:
		var f := clampf(float(p["life"]) / maxf(0.001, float(p["max"])), 0.0, 1.0)
		var px := float(p["x"])
		var py := float(p["y"])
		var sz := float(p["size"])
		var col: Color = p["color"]
		match p["kind"]:
			"dust", "smoke":
				draw_circle(Vector2(px, py), sz * (1.6 - f * 0.6), Color(col.r, col.g, col.b, col.a * minf(1.0, f * 1.4)))
			"debris":
				var a := minf(1.0, f * 3.0)
				draw_set_transform_matrix(world_xf * Transform2D(float(p["rot"]), Vector2(px, py)))
				var rr := Rect2(-sz, -sz * 0.7, sz * 2.0, sz * 1.4)
				draw_rect(rr, Color(col.r, col.g, col.b, a), true)
				draw_rect(rr, Color(INK.r, INK.g, INK.b, INK.a * a), false, maxf(1.0, 1.2 * k))
				draw_set_transform_matrix(world_xf)
			"spark":
				draw_line(Vector2(px, py), Vector2(px - float(p["vx"]) * 0.04, py - float(p["vy"]) * 0.04), Color(col.r, col.g, col.b, f), maxf(1.0, sz))
			"ring":
				var rr := sz * (1.6 - f * 0.9)
				RaidArt.draw_ellipse_stroke(self, px, py, rr, rr * 0.5, Color(col.r, col.g, col.b, col.a * f), 3.0 * k * f + 1.0, 20)
			"fire":
				draw_line(Vector2(px, py), Vector2(px - float(p["vx"]) * 0.06, py - float(p["vy"]) * 0.06), Color(1.0, 120.0 / 255.0, 40.0 / 255.0, 0.5), sz * 1.2)
				draw_circle(Vector2(px, py), sz, HX_ffcf5a)
			"drop":
				draw_line(Vector2(px, py), Vector2(px, py - 8.0 * k), Color(col.r, col.g, col.b, 0.85), maxf(1.0, sz))
			"coin":
				RaidArt.draw_ellipse(self, px, py, sz * absf(cos(float(p["rot"]))) + 1.0, sz, col, k, 1.2, 10)
			"soul":
				draw_circle(Vector2(px + sin(f * 12.0) * 3.0 * k, py), sz, Color(col.r, col.g, col.b, f * 0.9))


func _draw_bolts(cam: Dictionary) -> void:
	var k := float(cam["k"])
	for bolt in bolts:
		var a := 1.0 - float(bolt["t"]) / 0.35
		var seed_v := float(bolt["seed"])
		var pts := PackedVector2Array()
		var steps := 12
		for i in range(steps + 1):
			seed_v = fmod(seed_v * 9301.0 + 49297.0, 233280.0)
			var rnd := seed_v / 233280.0
			var f := float(i) / float(steps)
			pts.append(Vector2(float(bolt["x"]) + (rnd - 0.5) * 40.0 * k * (1.0 - f * 0.6), -20.0 + (float(bolt["y"]) + 20.0) * f))
		draw_polyline(pts, Color(1.0, 240.0 / 255.0, 140.0 / 255.0, a * 0.35), 14.0 * k)
		draw_polyline(pts, Color(1.0, 250.0 / 255.0, 200.0 / 255.0, a), 6.0 * k)
		draw_polyline(pts, Color(1.0, 1.0, 1.0, a), 2.5 * k)


func _draw_preview(cam: Dictionary) -> void:
	if battle.stage == "over" or _hover.x < 0.0 or not _is_field_pos(_hover):
		return
	var t := screen_to_tile(_hover)
	if t.x < 0.0 or t.y < 0.0 or t.x >= float(RaidModel.GRID) or t.y >= float(RaidModel.GRID):
		return
	var g := RaidArt.iso(cam, t.x, t.y)
	var k := float(cam["k"])
	if battle.selected["kind"] == "spell":
		var sid: String = str(battle.selected["id"])
		if int(battle.spells.get(sid, 0)) <= 0:
			return
		if sid == "pratibimba":
			_draw_mirror_aim(cam, t)
			return
		var def: Dictionary = RaidModel.SPELLS[sid]
		var col := Color(str(def["color"]))
		var rx := float(def["radius"]) * float(cam["tw"]) * 0.707
		var ry := float(def["radius"]) * float(cam["th"]) * 0.707
		RaidArt.draw_ellipse(self, g.x, g.y, rx, ry, Color(col.r, col.g, col.b, 0.14), k, 0.0, 24)
		RaidArt.draw_ellipse_stroke(self, g.x, g.y, rx, ry, col, maxf(1.5, 2.0 * k), 24)
		return
	var tid: String = str(battle.selected["id"])
	if int(battle.army.get(tid, 0)) <= 0:
		return
	var ok := battle.can_deploy(t.x, t.y)
	if not ok:
		draw_line(Vector2(g.x - 7.0 * k, g.y - 7.0 * k), Vector2(g.x + 7.0 * k, g.y + 7.0 * k), HX_ff5a45, 3.0 * k)
		draw_line(Vector2(g.x + 7.0 * k, g.y - 7.0 * k), Vector2(g.x - 7.0 * k, g.y + 7.0 * k), HX_ff5a45, 3.0 * k)
	else:
		RaidArt.draw_ellipse_stroke(self, g.x, g.y, 12.0 * k, 6.0 * k, Color(1.0, 1.0, 1.0, 0.7), 2.0 * k, 16)


## Pratibimba Astra's aim: a cyan lock on the defence it would mirror, amber and crossed if warded, red if there is none.
func _draw_mirror_aim(cam: Dictionary, t: Vector2) -> void:
	var k: float = float(cam["k"])
	var mirror: Dictionary = battle.pratibimba_target(t.x, t.y)
	var target: Dictionary = mirror["target"]
	var ward: Dictionary = mirror["ward"]
	var col: Color = HX_ff5a45 if target.is_empty() else (HX_ffb02e if not ward.is_empty() else HX_7ef0ff)
	var cur: Vector2 = RaidArt.iso(cam, t.x, t.y)
	var reach: float = float(RaidModel.SPELLS["pratibimba"]["radius"])
	var rx_r: float = reach * float(cam["tw"]) * 0.707
	var ry_r: float = reach * float(cam["th"]) * 0.707
	RaidArt.draw_ellipse(self, cur.x, cur.y, rx_r, ry_r, Color(col.r, col.g, col.b, 0.14), k, 0.0, 24)
	RaidArt.draw_ellipse_stroke(self, cur.x, cur.y, rx_r, ry_r, col, maxf(1.2, 1.6 * k), 24)

	var mark: Vector2 = cur
	if not target.is_empty():
		var tsz: float = float(target["size"])
		mark = RaidArt.iso(cam, float(target["x"]) + tsz * 0.5, float(target["y"]) + tsz * 0.5)
		var rx: float = tsz * float(cam["tw"]) * 0.5
		var ry: float = tsz * float(cam["th"]) * 0.5
		var lw: float = maxf(1.8, 3.0 * k)
		RaidArt.draw_ellipse_stroke(self, mark.x, mark.y, rx, ry, col, lw, 24)
		for dir in [Vector2(1.0, 0.0), Vector2(-1.0, 0.0), Vector2(0.0, 1.0), Vector2(0.0, -1.0)]:
			var dv: Vector2 = dir
			draw_line(
				Vector2(mark.x + dv.x * rx * 0.8, mark.y + dv.y * ry * 0.8),
				Vector2(mark.x + dv.x * rx * 1.2, mark.y + dv.y * ry * 1.2),
				col, lw
			)
	if not ward.is_empty():
		var wpt: Vector2 = RaidArt.iso(cam, float(ward["x"]) + float(ward["size"]) * 0.5, float(ward["y"]) + float(ward["size"]) * 0.5)
		var segs := PackedVector2Array()
		_dashes(segs, wpt, mark, 6.0 * k, 5.0 * k)
		if segs.size() >= 2:
			draw_multiline(segs, col, maxf(1.5, 2.5 * k))
	if target.is_empty() or not ward.is_empty():
		var xr: float = 9.0 * k
		var xw: float = maxf(1.8, 3.0 * k)
		draw_line(Vector2(mark.x - xr, mark.y - xr), Vector2(mark.x + xr, mark.y + xr), col, xw)
		draw_line(Vector2(mark.x + xr, mark.y - xr), Vector2(mark.x - xr, mark.y + xr), col, xw)
	var label: String = "No defense in range" if target.is_empty() else ("Warded by Tapa-Stambha" if not ward.is_empty() else "Mirror %s" % str(target["def"]["name"]))
	var y_off: float = (float(target["size"]) * float(cam["th"]) * 0.5 if not target.is_empty() else 0.0) + 18.0 * k
	_chunky_text(label, mark.x, mark.y + y_off, maxf(10.0, 11.5 * k), col)


# --- UI Primitives ------------------------------------------------------------------------------

func _chunky_text(text: String, x: float, y: float, fsize: float, fill: Color, align: HorizontalAlignment = HORIZONTAL_ALIGNMENT_CENTER, font: Font = null) -> void:
	var f: Font = font if font != null else _font_ui
	var sz_i := maxi(6, int(round(fsize)))
	var str_sz := f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, sz_i)
	var dx := x
	if align == HORIZONTAL_ALIGNMENT_CENTER:
		dx = x - str_sz.x * 0.5
	elif align == HORIZONTAL_ALIGNMENT_RIGHT:
		dx = x - str_sz.x
	var dy := y + f.get_ascent(sz_i) * 0.35
	var out_sz := maxi(3, int(round(fsize * 0.24)))
	draw_string_outline(f, Vector2(dx, dy), text, HORIZONTAL_ALIGNMENT_LEFT, -1, sz_i, out_sz, Color(INK.r, INK.g, INK.b, INK.a * fill.a))
	draw_string(f, Vector2(dx, dy), text, HORIZONTAL_ALIGNMENT_LEFT, -1, sz_i, fill)


func _draw_star(x: float, y: float, r: float, filled: bool) -> void:
	var pts := PackedVector2Array()
	pts.resize(10)
	for i in range(10):
		var a := -PI * 0.5 + float(i) * PI / 5.0
		var rr := r * 0.45 if i % 2 == 1 else r
		pts[i] = Vector2(x + cos(a) * rr, y + sin(a) * rr)
	var col := HX_ffc928 if filled else Color(30.0 / 255.0, 20.0 / 255.0, 15.0 / 255.0, 0.55)
	RaidArt.draw_poly(self, pts, col, 1.0, maxf(2.0, r * 0.14))


func _draw_panel(x: float, y: float, w: float, h: float, r: float, fill: Color) -> void:
	RaidArt.draw_round_rect(self, x, y, w, h, r, fill, 1.0, 2.5)


func _draw_button(id: String, x: float, y: float, w: float, h: float, label: String, color: Color, fsize: float = 17.0) -> void:
	var rect := Rect2(x, y, w, h)
	_spots.append({"id": id, "rect": rect})
	var hot := rect.has_point(_hover)
	var dy := -1.0 if hot else 0.0
	RaidArt.draw_round_rect(self, x, y + 4.0, w, h, 12.0, Color(0.0, 0.0, 0.0, 0.35))
	RaidArt.draw_round_rect(self, x, y + dy, w, h, 12.0, color, 1.0, 2.5)
	RaidArt.draw_round_rect(self, x + 5.0, y + 4.0 + dy, w - 10.0, h * 0.38, 8.0, Color(1.0, 1.0, 1.0, 0.28))
	_chunky_text(label, x + w * 0.5, y + h * 0.5 + 1.0 + dy, fsize, HX_fffaf0, HORIZONTAL_ALIGNMENT_CENTER, _font_ui)


# --- HUD, Tray, Scout & Results -----------------------------------------------------------------

func _draw_top_hud(w: float) -> void:
	# Left: fortress name and loot
	_draw_panel(10.0, 8.0, 232.0, 78.0, 12.0, Color(30.0 / 255.0, 18.0 / 255.0, 12.0 / 255.0, 0.72))
	_chunky_text(str(battle.plan["name"]), 22.0, 24.0, 15.0, HX_ffe39a, HORIZONTAL_ALIGNMENT_LEFT, _font_display)
	var total := battle.loot_total()
	draw_circle(Vector2(30.0, 46.0), 7.0, HX_ffd24a)
	draw_arc(Vector2(30.0, 46.0), 7.0, 0.0, TAU, 14, INK, 2.0)
	_chunky_text("%d / %d" % [int(round(shown_gold)), int(round(float(total["gold"])))], 44.0, 46.0, 14.0, HX_fff2c0, HORIZONTAL_ALIGNMENT_LEFT)
	draw_circle(Vector2(30.0, 68.0), 7.0, HX_e8dcae)
	draw_arc(Vector2(30.0, 68.0), 7.0, 0.0, TAU, 14, INK, 2.0)
	_chunky_text("%d / %d" % [int(round(shown_grain)), int(round(float(total["grain"])))], 44.0, 68.0, 14.0, HX_fff8e8, HORIZONTAL_ALIGNMENT_LEFT)

	# Right: stars, destruction %, timer, action button
	var rx := w - 220.0
	_draw_panel(rx, 8.0, 210.0, 78.0, 12.0, Color(30.0 / 255.0, 18.0 / 255.0, 12.0 / 255.0, 0.72))
	for i in range(3):
		_draw_star(rx + 30.0 + float(i) * 34.0, 30.0, 13.0, battle.stars > i)
	_chunky_text("%d%%" % battle.percent, w - 22.0, 30.0, 22.0, Color.WHITE, HORIZONTAL_ALIGNMENT_RIGHT)
	var sec := int(ceil(battle.time_left))
	var timer_str := "Scouting" if battle.stage == "scout" else "%d:%02d" % [sec / 60, sec % 60]
	var timer_col := HX_ff8a7a if (sec <= 30 and battle.stage == "battle") else HX_ffe39a
	_chunky_text(timer_str, rx + 14.0, 66.0, 16.0, timer_col, HORIZONTAL_ALIGNMENT_LEFT)
	if battle.stage == "battle":
		_draw_button("raid-end", w - 104.0, 54.0, 88.0, 26.0, "End Raid", HX_d9452b, 13.0)
	elif battle.stage == "scout":
		_draw_button("raid-map", w - 104.0, 54.0, 88.0, 26.0, "Map", HX_6d5a4a, 13.0)


func _draw_tray(w: float, h: float) -> void:
	var th := RaidArt.tray_h(h)
	var y0 := h - th
	draw_polygon(
		PackedVector2Array([Vector2(0, y0), Vector2(w, y0), Vector2(w, h), Vector2(0, h)]),
		PackedColorArray([HX_5a3a22, HX_5a3a22, HX_3a2414, HX_3a2414])
	)
	draw_rect(Rect2(0, y0, w, 4.0), HX_2a160c, true)

	var items: Array = [{"kind": "hero", "id": battle.hero_id}]
	for id in RaidModel.TROOP_ORDER:
		items.append({"kind": "troop", "id": id})
	for id in RaidModel.SPELL_ORDER:
		if int(battle.plan["spells"].get(id, 0)) > 0 or int(battle.spells.get(id, 0)) > 0:
			items.append({"kind": "spell", "id": id})

	var gap := 6.0
	var sep := 12.0
	var cw := minf(80.0, (w - 28.0 - sep * 2.0 - gap * float(items.size())) / maxf(1.0, float(items.size())))
	var ch := th - 22.0
	var total_w := float(items.size()) * (cw + gap) - gap + sep * 2.0
	var x := (w - total_w) * 0.5
	for i in range(items.size()):
		var it: Dictionary = items[i]
		if i > 0 and ((it["kind"] == "spell" and items[i - 1]["kind"] == "troop") or (it["kind"] == "troop" and items[i - 1]["kind"] == "hero")):
			x += sep
		var it_kind: String = it["kind"]
		var it_id: String = it["id"]
		var hero_alive: bool = battle.hero != null and float(battle.hero["hp"]) > 0.0
		var hero_can_ab: bool = battle.hero_deployed and hero_alive and not battle.hero_ability_used and battle.stage == "battle"
		var count: int = (1 if (not battle.hero_deployed or hero_can_ab) else 0) if it_kind == "hero" else (int(battle.army.get(it_id, 0)) if it_kind == "troop" else int(battle.spells.get(it_id, 0)))
		var sel: bool = (battle.selected["kind"] == "hero" or hero_can_ab) if it_kind == "hero" else (battle.selected["kind"] == it_kind and battle.selected["id"] == it_id)
		var y := y0 + 12.0 - (6.0 if sel else 0.0)
		_spots.append({"id": "raid-hero" if it_kind == "hero" else "raid-%s-%s" % [it_kind, it_id], "rect": Rect2(x, y, cw, ch)})
		var alpha := 1.0 if (count > 0 or (it_kind == "hero" and hero_alive)) else 0.45
		RaidArt.draw_round_rect(self, x, y + 3.0, cw, ch, 10.0, Color(0.0, 0.0, 0.0, 0.4 * alpha))
		var card_col := (Color("#ffe078") if sel else Color("#e6be60")) if it_kind == "hero" else ((HX_f0c878 if sel else HX_dbc49a) if it_kind == "troop" else (HX_cca0f0 if sel else HX_b8a2d4))
		card_col.a = alpha
		RaidArt.draw_round_rect(self, x, y, cw, ch, 10.0, card_col)
		var border := RaidArt.round_rect_pts(x, y, cw, ch, 10.0)
		border.append(border[0])
		draw_polyline(border, HX_ffdf5a if sel else Color(INK.r, INK.g, INK.b, INK.a * alpha), 3.5 if sel else 2.5)
		var s := cw / 84.0
		if it_kind == "hero":
			var icon_id := "dhanurdhara" if battle.hero_def.get("style", "bow") == "bow" else ("gaja" if battle.hero_def.get("style", "") == "giant" else "padati")
			_pen.reset(Transform2D.IDENTITY)
			RaidArt.draw_troop_at(_pen, 1.15 * s, x + cw * 0.5, y + ch - 22.0 * s, icon_id, {
				"phase": _time * 6.0, "walking": sel, "blow": 9.0, "interval": 1.0,
				"cd": 0.4, "face": 1, "flash": 0.0, "spawn": 1.0, "boosted": true,
			}, Transform2D.IDENTITY)
			_pen.flush(self)
		elif it_kind == "troop":
			var kk := (0.75 if it_id == "gaja" else (0.95 if it_id == "ashvarohi" else 1.25)) * s
			var bounce := absf(sin(_time * 6.0)) * 3.0 if sel else 0.0
			_pen.reset(Transform2D.IDENTITY)
			RaidArt.draw_troop_at(_pen, kk, x + cw * 0.5 - (6.0 if it_id == "gaja" else 0.0) * s, y + ch - 22.0 * s - bounce, it_id, {
				"phase": _time * 6.0, "walking": sel, "blow": 9.0, "interval": 1.0,
				"cd": 0.4, "face": 1, "flash": 0.0, "spawn": 1.0, "boosted": false,
			}, Transform2D.IDENTITY)
			_pen.flush(self)
		else:
			RaidArt.draw_spell_emblem(self, 1.15 * s, x + cw * 0.5, y + ch * 0.42, it_id, Color(str(RaidModel.SPELLS[it_id]["color"])))
		var label_name: String = ("★ " + str(battle.hero_def.get("name", "Hero"))) if it_kind == "hero" else (str(RaidModel.TROOPS[it_id]["name"]) if it_kind == "troop" else str(RaidModel.SPELLS[it_id]["name"]))
		# A full late-game tray has narrow cards: shrink a long name until it fits its own card.
		var name_size: float = maxf(9.0, 11.0 * s)
		var name_w: float = _font_ui.get_string_size(label_name, HORIZONTAL_ALIGNMENT_LEFT, -1, int(round(name_size))).x
		if name_w > cw - 4.0 and name_w > 0.0:
			name_size = maxf(6.0, (name_size * maxf(10.0, cw - 4.0)) / name_w)
		_chunky_text(label_name, x + cw * 0.5, y + ch - 10.0, name_size, Color(1.0, 250.0 / 255.0, 240.0 / 255.0, alpha), HORIZONTAL_ALIGNMENT_CENTER)
		RaidArt.draw_round_rect(self, x + 4.0, y + 4.0, minf(cw - 8.0, 30.0 * s + 6.0), 18.0, 6.0, Color(42.0 / 255.0, 22.0 / 255.0, 12.0 / 255.0, alpha))
		var badge := ("POWER" if hero_can_ab else ("★" if not battle.hero_deployed else "✓")) if it_kind == "hero" else ("x%d" % count)
		_chunky_text(badge, x + 8.0, y + 13.0, 11.0 if it_kind == "hero" else 12.0, HX_ffe39a if count > 0 else HX_a08a70, HORIZONTAL_ALIGNMENT_LEFT)
		var lvl := int(battle.levels.get(it_id, 1)) if it_kind == "troop" else 1
		if lvl > 1:
			RaidArt.draw_round_rect(self, x + cw - 30.0, y + 4.0, 26.0, 18.0, 6.0, Color(HX_7a3fc0.r, HX_7a3fc0.g, HX_7a3fc0.b, alpha))
			_chunky_text("L%d" % lvl, x + cw - 17.0, y + 13.0, 11.0, Color(1.0, 1.0, 1.0, alpha), HORIZONTAL_ALIGNMENT_CENTER)
		x += cw + gap


func _wrap_text(text: String, fsize: float, max_w: float) -> Array[String]:
	var f: Font = _font_ui if _font_ui != null else ThemeDB.fallback_font
	var tsz := maxi(8, int(round(fsize)))
	var lines: Array[String] = []
	var line := ""
	for word in text.split(" "):
		var nxt := word if line == "" else line + " " + word
		if f.get_string_size(nxt, HORIZONTAL_ALIGNMENT_LEFT, -1, tsz).x > max_w and line != "":
			lines.append(line)
			line = word
		else:
			line = nxt
	if line != "":
		lines.append(line)
	return lines


func _draw_scout(w: float, h: float) -> void:
	var bw := minf(520.0, w - 40.0)
	var x := (w - bw) * 0.5
	# The Command Trait strip under the durg's details; measure all blurbs so hover previews never overflow or jump.
	var trait_lines := 1 if bw >= 480.0 else 2
	for hid in RaidModel.HERO_ORDER:
		var h_blurb := _wrap_text(str(RaidModel.hero_for(str(hid)).get("trait_blurb", "")), 11.5, bw - 28.0)
		trait_lines = maxi(trait_lines, h_blurb.size())
	var trait_h := 26.0 + float(trait_lines) * 15.0
	var y := h - RaidArt.tray_h(h) - 104.0 - trait_h
	_draw_panel(x, y, bw, 92.0 + trait_h, 14.0, Color(30.0 / 255.0, 18.0 / 255.0, 12.0 / 255.0, 0.8))
	var arch: Dictionary = RaidModel.ARCHETYPES.get(str(battle.plan.get("archetype", "sthala")), RaidModel.ARCHETYPES["sthala"])
	_chunky_text("Durg %d of %d  ·  %s (%s)" % [battle.chapter() + 1, RaidModel.FORTRESS_COUNT, battle.plan["name"], arch["name"]], w * 0.5, y + 22.0, 18.0, HX_ffe39a, HORIZONTAL_ALIGNMENT_CENTER, _font_display)
	var bs: int = int(best_stars[battle.chapter()]) if battle.chapter() < best_stars.size() else 0
	for i in range(3):
		_draw_star(w * 0.5 - 34.0 + float(i) * 34.0, y + 48.0, 11.0, bs > i)
	_chunky_text(str(arch["rule"]), w * 0.5, y + 76.0, 11.5, HX_f8ecd4, HORIZONTAL_ALIGNMENT_CENTER)
	var unl := RaidBattle.unlocked_fortress(best_stars)
	if battle.chapter() > 0:
		_draw_button("raid-prev", x + 10.0, y + 34.0, 40.0, 34.0, "<", HX_8a6a4a, 18.0)
	if battle.chapter() < unl and battle.chapter() < RaidModel.FORTRESS_COUNT - 1:
		_draw_button("raid-next", x + bw - 50.0, y + 34.0, 40.0, 34.0, ">", HX_8a6a4a, 18.0)
	var half_row := (bw - 12.0) * 0.5
	var arm_w := minf(124.0, half_row)
	var hero_w := minf(132.0, half_row)
	_draw_button("raid-armoury", x + bw - arm_w, y - 42.0, arm_w, 32.0, "Armoury", HX_7a3fc0, 15.0)
	_draw_button("raid-hero-pick", x, y - 42.0, hero_w, 32.0, "★ %s" % str(battle.hero_def.get("name", "Hero")), HX_8a6a4a, 13.0)
	# Trait of the hero under the pointer while the picker is open, else of the chosen one.
	var trait_hero: Dictionary = battle.hero_def
	if hero_pick:
		var list: Array = RaidModel.HERO_ORDER
		var cols := 2 if (y - 48.0 - 150.0 >= 90.0) else 5
		var rows := int(ceil(float(list.size()) / float(cols)))
		var col_w := 124.0 if cols == 2 else minf(104.0, (bw - float(cols - 1) * 6.0) / float(cols))
		for i in range(list.size()):
			var hid: String = str(list[i])
			var hdef: Dictionary = RaidModel.hero_for(hid)
			var col := i % cols
			var row := i / cols
			var bx := x + float(col) * (col_w + 6.0)
			var by := y - 48.0 - float(rows - row) * 30.0
			_draw_button("raid-hero-set-%s" % hid, bx, by, col_w, 28.0, str(hdef.get("name", hid)), HX_4caf50 if hid == battle.hero_id else HX_6d5a4a, 12.0)
			if Rect2(bx, by, col_w, 28.0).has_point(_hover):
				trait_hero = hdef

	var ty := y + 92.0
	draw_line(Vector2(x + 14.0, ty), Vector2(x + bw - 14.0, ty), Color(1.0, 216.0 / 255.0, 120.0 / 255.0, 0.35), 1.5)
	_chunky_text("★ Command Trait  ·  %s" % str(trait_hero.get("trait_name", "")), w * 0.5, ty + 14.0, 13.0, HX_ffd24a, HORIZONTAL_ALIGNMENT_CENTER, _font_ui)
	var blurb := _wrap_text(str(trait_hero.get("trait_blurb", "")), 11.5, bw - 28.0)
	for i in range(blurb.size()):
		_chunky_text(blurb[i], w * 0.5, ty + 31.0 + float(i) * 15.0, 11.5, HX_f8ecd4, HORIZONTAL_ALIGNMENT_CENTER, _font_ui)


func _draw_results(w: float, h: float) -> void:
	var a := minf(1.0, over_t / 0.4)
	draw_rect(Rect2(0, 0, w, h), Color(15.0 / 255.0, 8.0 / 255.0, 4.0 / 255.0, 0.62 * a), true)
	if over_t < 0.25:
		return
	var pw := minf(540.0, w - 32.0)
	var won := battle.stars > 0
	var ph := 340.0 if won else 300.0
	var x := (w - pw) * 0.5
	var y := maxf(16.0, (h - ph) * 0.5 - 14.0)
	_draw_panel(x, y, pw, ph, 18.0, Color(52.0 / 255.0, 32.0 / 255.0, 20.0 / 255.0, 0.95))
	_chunky_text("Fortress Breached!" if won else "Defeat", w * 0.5, y + 40.0, 34.0, HX_ffd24a if won else HX_ff8a7a, HORIZONTAL_ALIGNMENT_CENTER, _font_display)
	for i in range(3):
		var t := over_t - 0.5 - float(i) * 0.4
		var got := battle.stars > i and t > 0.0
		var pop := 1.0 + maxf(0.0, 0.5 - t) * 1.4 if got else 1.0
		_draw_star(w * 0.5 - 70.0 + float(i) * 70.0, y + 104.0 - (10.0 if i == 1 else 0.0), 26.0 * pop, got)
	_chunky_text("Damage %d%%" % battle.percent, w * 0.5, y + 154.0, 20.0, Color.WHITE, HORIZONTAL_ALIGNMENT_CENTER)
	_chunky_text("Loot  %d gold  ·  %d grain" % [int(round(battle.gold)), int(round(battle.grain))], w * 0.5, y + 182.0, 15.0, HX_ffe39a, HORIZONTAL_ALIGNMENT_CENTER)
	_chunky_text("Treasury  %d gold  ·  %d grain  ·  spend it in the Armoury" % [int(progress.get("gold", 0)), int(progress.get("grain", 0))], w * 0.5, y + 204.0, 12.0, HX_e8d8bc, HORIZONTAL_ALIGNMENT_CENTER)
	if won:
		var bonus := "3★ Total Rout · +25 Tapas in 1v1 Duel" if battle.stars >= 3 else ("2★ Siege Momentum · +15 Tapas in 1v1 Duel" if battle.stars >= 2 else "1★ Breach · %s rides out for a 1v1 Duel!" % battle.plan["foe"])
		_chunky_text(bonus, w * 0.5, y + 228.0, 12.5, HX_ffd84a, HORIZONTAL_ALIGNMENT_CENTER)
		var dw := minf(330.0, pw - 40.0)
		_draw_button("raid-duel", w * 0.5 - dw * 0.5, y + 244.0, dw, 42.0, "⚔ Confront %s (1v1)" % battle.plan["foe"], Color("#d9532b"), 15.0)
		var by := y + ph - 46.0
		var nb := 3 if battle.chapter() < RaidModel.FORTRESS_COUNT - 1 else 2
		var bw := minf(150.0, (pw - 40.0 - float(nb - 1) * 10.0) / float(nb))
		var bx := w * 0.5 - (float(nb) * bw + float(nb - 1) * 10.0) * 0.5
		_draw_button("raid-map", bx, by, bw, 34.0, "Map", HX_6d5a4a, 13.0)
		bx += bw + 10.0
		_draw_button("raid-again", bx, by, bw, 34.0, "Raid Again", HX_3f8fd6, 13.0)
		bx += bw + 10.0
		if nb == 3:
			_draw_button("raid-next-durg", bx, by, bw, 34.0, "Next Durg", HX_4caf50, 13.0)
	else:
		var by := y + ph - 62.0
		var bw := minf(150.0, (pw - 52.0) * 0.5)
		var bx := w * 0.5 - (2.0 * bw + 12.0) * 0.5
		_draw_button("raid-map", bx, by, bw, 44.0, "Map", HX_6d5a4a)
		_draw_button("raid-again", bx + bw + 12.0, by, bw, 44.0, "Raid Again", HX_3f8fd6)



# --- Durg map -----------------------------------------------------------------------------------

## Points along a quadratic curve.
static func _quad_pts(a: Vector2, c: Vector2, b: Vector2, segs: int) -> PackedVector2Array:
	var pts := PackedVector2Array()
	for i in range(segs + 1):
		var t := float(i) / float(segs)
		pts.append(a.lerp(c, t).lerp(c.lerp(b, t), t))
	return pts


## Points along a cubic curve.
static func _cubic_pts(a: Vector2, c1: Vector2, c2: Vector2, b: Vector2, segs: int) -> PackedVector2Array:
	var pts := PackedVector2Array()
	for i in range(segs + 1):
		var t := float(i) / float(segs)
		var u := 1.0 - t
		pts.append(a * u * u * u + c1 * 3.0 * u * u * t + c2 * 3.0 * u * t * t + b * t * t * t)
	return pts


## Draws a polyline as dashes, the pattern shifted by `offset`.
func _dash_line(pts: PackedVector2Array, dash: float, gap: float, col: Color, width: float, offset: float = 0.0) -> void:
	var segs := PackedVector2Array()
	var period := dash + gap
	var along := fposmod(offset, period)
	for i in range(pts.size() - 1):
		var a := pts[i]
		var b := pts[i + 1]
		var length := a.distance_to(b)
		if length < 0.01:
			continue
		var d := 0.0
		while d < length:
			var phase := fposmod(along + d, period)
			if phase < dash:
				var run := minf(dash - phase, length - d)
				segs.append(a.lerp(b, d / length))
				segs.append(a.lerp(b, (d + run) / length))
				d += run
			else:
				d += period - phase
		along += length
	if segs.size() >= 2:
		draw_multiline(segs, col, width)


## The Durg map: ten fortresses along a road across a parchment Bharatavarsha; pick one and raid it.
func _draw_map(w: float, h: float) -> void:
	var lay := RaidMap.layout(w, h)
	var area: Rect2 = lay["area"]
	var nodes: Array = lay["nodes"]
	var r := float(lay["r"])
	var short := bool(lay["short"])
	var unlocked := RaidBattle.unlocked_fortress(best_stars)
	var t := _time
	var ap := func(fx: float, fy: float) -> Vector2: return Vector2(area.position.x + fx * area.size.x, area.position.y + fy * area.size.y)
	# Taps that miss everything else land here, not on the hidden fortress.
	_spots.append({"id": "raid-map-bg", "rect": Rect2(0, 0, w, h)})

	# Parchment, darkened at the edges, inside a double ruled frame.
	draw_polygon(PackedVector2Array([Vector2(0, 0), Vector2(w, 0), Vector2(w, h), Vector2(0, h)]),
		PackedColorArray([Color("#ecd9ab"), Color("#ecd9ab"), Color("#d8ba80"), Color("#d8ba80")]))
	for ring in range(6):
		var inset := float(ring) * minf(w, h) * 0.035
		var a := 0.07 * (1.0 - float(ring) / 6.0)
		draw_rect(Rect2(inset, inset, w - inset * 2.0, h - inset * 2.0), Color(110.0 / 255.0, 62.0 / 255.0, 22.0 / 255.0, a), false, minf(w, h) * 0.035)
	for i in range(70):
		var sx := float((i * 7919) % 1000) / 1000.0 * w
		var sy := float((i * 4513 + 300) % 1000) / 1000.0 * h
		var col := Color(120.0 / 255.0, 80.0 / 255.0, 40.0 / 255.0, 0.08) if i % 3 != 0 else Color(1.0, 250.0 / 255.0, 230.0 / 255.0, 0.18)
		draw_circle(Vector2(sx, sy), 2.0 + float(i % 5) * 2.5, col)
	var frame := Color(92.0 / 255.0, 54.0 / 255.0, 24.0 / 255.0, 0.75)
	draw_rect(Rect2(7, 7, w - 14, h - 14), frame, false, 3.0)
	draw_rect(Rect2(12, 12, w - 24, h - 24), frame, false, 1.2)

	# The river, from the hills in the north down through the plain.
	var river := _cubic_pts(Vector2(ap.call(0.5, 0.0).x, 12.0), ap.call(0.3, 0.3), ap.call(0.62, 0.55), Vector2(ap.call(0.45, 0.0).x, h - 12.0), 40)
	draw_polyline(river, Color(70.0 / 255.0, 110.0 / 255.0, 120.0 / 255.0, 0.5), r * 0.75)
	draw_polyline(river, Color("#86bfcc"), r * 0.55)
	_dash_line(river, r * 0.5, r * 0.7, Color(220.0 / 255.0, 245.0 / 255.0, 250.0 / 255.0, 0.55), r * 0.12, -t * 14.0)

	# Hills and groves, set where no durg stands.
	for hl in [[0.03, 0.45, 1.0], [0.9, 0.02, 1.2], [0.98, 0.18, 0.9], [0.74, 0.86, 1.0], [0.27, 0.92, 0.8]]:
		var base: Vector2 = ap.call(float(hl[0]), float(hl[1]))
		var sc := float(hl[2])
		for j in range(3):
			var hx := base.x + float(j - 1) * r * 0.9 * sc
			var hy := base.y + (0.0 if j == 1 else r * 0.25)
			var hh := r * (1.25 if j == 1 else 0.9) * sc
			var tri := PackedVector2Array([Vector2(hx - hh * 0.8, hy), Vector2(hx, hy - hh), Vector2(hx + hh * 0.8, hy)])
			draw_colored_polygon(tri, Color("#b99a68"))
			draw_colored_polygon(PackedVector2Array([Vector2(hx, hy - hh), Vector2(hx + hh * 0.8, hy), Vector2(hx + hh * 0.15, hy)]), Color(90.0 / 255.0, 60.0 / 255.0, 30.0 / 255.0, 0.25))
			draw_polyline(tri, Color(80.0 / 255.0, 50.0 / 255.0, 22.0 / 255.0, 0.7), 1.5)
	for gv in [[0.3, 0.7], [0.55, 0.3], [0.05, 0.1], [0.83, 0.6], [0.72, 0.38], [0.44, 0.07]]:
		var g0: Vector2 = ap.call(float(gv[0]), float(gv[1]))
		for j in range(4):
			var tp := g0 + Vector2(float((j * 37) % 5 - 2) * r * 0.32, float((j * 23) % 3 - 1) * r * 0.25)
			draw_circle(tp, r * 0.26, Color("#7f9a52") if j % 2 == 1 else Color("#6f8c48"))
			draw_arc(tp, r * 0.26, 0.0, TAU, 14, Color(60.0 / 255.0, 45.0 / 255.0, 20.0 / 255.0, 0.6), 1.2)

	# The road: faded where it is not yet open, red-brown up to the next durg.
	for i in range(nodes.size() - 1):
		var a: Vector2 = nodes[i]
		var b: Vector2 = nodes[i + 1]
		var mid := (a + b) * 0.5
		var dvec := b - a
		var bend := 0.16 if i % 2 == 1 else -0.16
		var ctrl := Vector2(mid.x - dvec.y * bend, mid.y + dvec.x * bend)
		var pts := _quad_pts(a, ctrl, b, 18)
		var open := i + 1 <= unlocked
		draw_polyline(pts, Color(120.0 / 255.0, 70.0 / 255.0, 30.0 / 255.0, 0.35) if open else Color(120.0 / 255.0, 80.0 / 255.0, 40.0 / 255.0, 0.18), r * 0.42)
		if open:
			_dash_line(pts, 9.0, 6.0, Color("#a3412a"), 3.2)
		else:
			_dash_line(pts, 4.0, 7.0, Color(110.0 / 255.0, 72.0 / 255.0, 36.0 / 255.0, 0.55), 2.2)

	# The durgs.
	for i in range(nodes.size()):
		var n: Vector2 = nodes[i]
		var info := RaidMap.durg_info(i)
		var locked := i > unlocked
		var stars := int(best_stars[i]) if i < best_stars.size() else 0
		_spots.append({"id": "raid-map-node-%d" % i, "rect": Rect2(n.x - r * 1.4, n.y - r * 1.7, r * 2.8, r * 3.1)})
		if i == map_sel:
			var pulse := 0.5 + 0.5 * sin(t * 4.0)
			RaidArt.draw_ellipse(self, n.x, n.y + r * 0.3, r * 1.55, r * 0.62, Color(1.0, 214.0 / 255.0, 74.0 / 255.0, 0.3 + pulse * 0.25), 1.0, 0.0, 28)
			RaidArt.draw_ellipse_stroke(self, n.x, n.y + r * 0.3, r * 1.55, r * 0.62, HX_ffd24a, 3.0, 28)
		var dome_c: Color = Color("#a39c90") if locked else info["color"]
		var trim_c: Color = Color("#cfc8bb") if locked else info["trim"]
		_draw_map_fort(n.x, n.y, r, dome_c, trim_c, locked, stars > 0, t + float(i))
		# Number badge.
		var badge := Vector2(n.x - r * 1.05, n.y - r * 1.15)
		var bcol := Color("#7d746a") if locked else (Color("#3e9b4f") if stars > 0 else Color("#c9542a"))
		draw_circle(badge, r * 0.38, bcol)
		draw_arc(badge, r * 0.38, 0.0, TAU, 18, INK, 2.0)
		_chunky_text(str(i + 1), badge.x, badge.y + 1.0, maxf(10.0, r * 0.44), HX_fffaf0)
		# Name and stars under the durg.
		var ny := n.y + r * 0.72
		_chunky_text(str(info["foe"]), n.x, ny, maxf(10.0, minf(14.0, r * 0.5)), Color("#d8d0c4") if locked else Color("#fff2c8"))
		var sr := maxf(6.0, r * 0.27)
		RaidArt.draw_round_rect(self, n.x - sr * 3.6, ny + r * 0.6 - sr * 1.2, sr * 7.2, sr * 2.4, sr * 1.2, Color(40.0 / 255.0, 24.0 / 255.0, 12.0 / 255.0, 0.55))
		for s_i in range(3):
			_draw_star(n.x + float(s_i - 1) * sr * 2.3, ny + r * 0.6, sr, stars > s_i)
		if locked:
			# A padlock over a durg that is not yet open.
			var lp := Vector2(n.x, n.y - r * 0.35)
			draw_arc(Vector2(lp.x, lp.y - r * 0.18), r * 0.2, PI, TAU, 10, Color("#4a4038"), r * 0.09)
			RaidArt.draw_round_rect(self, lp.x - r * 0.3, lp.y - r * 0.18, r * 0.6, r * 0.45, 3.0, Color("#c9a54a"), 1.0, 1.5)
		if i == unlocked and stars == 0:
			# The next durg to take: a bobbing arrow.
			var bob := absf(sin(t * 4.5)) * 7.0
			var tx := n.x
			var ty := n.y - r * 1.75 - bob
			RaidArt.draw_poly(self, PackedVector2Array([
				Vector2(tx, ty), Vector2(tx - 10.0, ty - 12.0), Vector2(tx - 4.0, ty - 12.0), Vector2(tx - 4.0, ty - 24.0),
				Vector2(tx + 4.0, ty - 24.0), Vector2(tx + 4.0, ty - 12.0), Vector2(tx + 10.0, ty - 12.0),
			]), HX_ffd84a, 1.0, 2.2)

	# Header: back, title, star count, treasury and the Armoury.
	_draw_button("raid-map-back", 20.0, 8.0 if short else 16.0, 70.0 if short else 84.0, 30.0 if short else 34.0, "Back", HX_6d5a4a, 13.0 if short else 15.0)
	var ty0 := 23.0 if short else 32.0
	_chunky_text("The Ten Durgs", w * 0.5, ty0, 20.0 if short else 30.0, HX_ffe39a, HORIZONTAL_ALIGNMENT_CENTER, _font_display)
	if not short:
		_chunky_text("Bharatavarsha", w * 0.5, ty0 + 28.0, 13.0, Color("#f3e2bd"), HORIZONTAL_ALIGNMENT_CENTER, _font_display)
	var ab := 104.0 if short else 124.0
	_draw_button("raid-map-armoury", w - 20.0 - ab, 8.0 if short else 16.0, ab, 30.0 if short else 34.0, "Armoury", HX_7a3fc0, 13.0 if short else 15.0)
	var total := 0
	for sv in best_stars:
		total += int(sv)
	var ry := 23.0 if short else 33.0
	var rx := w - 20.0 - ab - 12.0
	var grain_s := str(int(progress["grain"]))
	var gold_s := str(int(progress["gold"]))
	var star_s := "%d/%d" % [total, RaidModel.FORTRESS_COUNT * 3]
	_chunky_text(grain_s, rx, ry, 14.0, HX_fff8e8, HORIZONTAL_ALIGNMENT_RIGHT)
	rx -= _font_ui.get_string_size(grain_s, HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x + 12.0
	draw_circle(Vector2(rx, ry), 7.0, HX_e8dcae)
	draw_arc(Vector2(rx, ry), 7.0, 0.0, TAU, 14, INK, 2.0)
	rx -= 16.0
	_chunky_text(gold_s, rx, ry, 14.0, HX_fff2c0, HORIZONTAL_ALIGNMENT_RIGHT)
	rx -= _font_ui.get_string_size(gold_s, HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x + 12.0
	draw_circle(Vector2(rx, ry), 7.0, HX_ffd24a)
	draw_arc(Vector2(rx, ry), 7.0, 0.0, TAU, 14, INK, 2.0)
	rx -= 22.0
	_chunky_text(star_s, rx, ry, 14.0, HX_ffe39a, HORIZONTAL_ALIGNMENT_RIGHT)
	rx -= _font_ui.get_string_size(star_s, HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x + 12.0
	_draw_star(rx, ry, 8.0, true)
	var card: Rect2 = lay["card"]
	if _map_note_t > 0.0:
		var na := minf(1.0, _map_note_t / 0.4)
		_chunky_text(_map_note, w * 0.5, card.position.y - (12.0 if short else 16.0), 13.0 if short else 15.0, Color(1.0, 179.0 / 255.0, 138.0 / 255.0, na))

	_draw_map_card(card, short)


## A little fort for the map: walls with rounded merlons, a domed keep, and a saffron flag once taken.
func _draw_map_fort(x: float, y: float, r: float, dome_c: Color, trim_c: Color, locked: bool, taken: bool, t: float) -> void:
	var stone := Color("#b8b0a2") if locked else Color("#e2c28a")
	var shade := Color("#958d80") if locked else Color("#b8925a")
	RaidArt.draw_ellipse(self, x, y + r * 0.3, r * 1.2, r * 0.42, Color(70.0 / 255.0, 40.0 / 255.0, 15.0 / 255.0, 0.3), 1.0, 0.0, 22)
	# Keep behind the curtain wall, with its dome and finial.
	RaidArt.draw_poly(self, PackedVector2Array([Vector2(x - r * 0.42, y - r), Vector2(x + r * 0.42, y - r), Vector2(x + r * 0.42, y - r * 0.3), Vector2(x - r * 0.42, y - r * 0.3)]), stone, 1.0, 2.0)
	var dome := PackedVector2Array()
	for j in range(13):
		var a := PI + PI * float(j) / 12.0
		dome.append(Vector2(x + cos(a) * r * 0.42, y - r + sin(a) * r * 0.42))
	RaidArt.draw_poly(self, dome, dome_c, 1.0, 2.0)
	draw_circle(Vector2(x, y - r * 1.48), r * 0.09, trim_c)
	draw_arc(Vector2(x, y - r * 1.48), r * 0.09, 0.0, TAU, 10, INK, 1.5)
	# Curtain wall: two faces and rounded kangura merlons.
	RaidArt.draw_poly(self, PackedVector2Array([Vector2(x - r, y - r * 0.45), Vector2(x, y - r * 0.45), Vector2(x, y + r * 0.3), Vector2(x - r, y + r * 0.3)]), stone, 1.0, 2.0)
	RaidArt.draw_poly(self, PackedVector2Array([Vector2(x, y - r * 0.45), Vector2(x + r, y - r * 0.45), Vector2(x + r, y + r * 0.3), Vector2(x, y + r * 0.3)]), shade, 1.0, 2.0)
	for m in range(5):
		var mx := x - r * 0.8 + float(m) * r * 0.4
		var merlon := PackedVector2Array()
		for j in range(9):
			var a := PI + PI * float(j) / 8.0
			merlon.append(Vector2(mx + cos(a) * r * 0.13, y - r * 0.52 + sin(a) * r * 0.13))
		merlon.append(Vector2(mx + r * 0.13, y - r * 0.45))
		merlon.append(Vector2(mx - r * 0.13, y - r * 0.45))
		RaidArt.draw_poly(self, merlon, stone if m < 3 else shade, 1.0, 1.5)
	# Gate.
	var gate := PackedVector2Array([Vector2(x - r * 0.2, y + r * 0.3)])
	for j in range(9):
		var a := PI + PI * float(j) / 8.0
		gate.append(Vector2(x + cos(a) * r * 0.2, y - r * 0.05 + sin(a) * r * 0.2))
	gate.append(Vector2(x + r * 0.2, y + r * 0.3))
	RaidArt.draw_poly(self, gate, Color("#4f2a18"), 1.0, 1.5)
	if taken:
		var px := x + r * 0.62
		var py := y - r * 0.5
		draw_line(Vector2(px, py), Vector2(px, py - r * 1.05), Color("#3a2414"), 2.0)
		var wave := sin(t * 5.0) * r * 0.06
		RaidArt.draw_poly(self, PackedVector2Array([Vector2(px, py - r * 1.05), Vector2(px + r * 0.5, py - r * 0.92 + wave), Vector2(px, py - r * 0.72)]), Color("#ff9a1f"), 1.0, 1.5)


## The card for the picked durg: its commander, the loot inside, best stars, and the Raid button.
func _draw_map_card(card: Rect2, short: bool) -> void:
	var i := map_sel
	var info := RaidMap.durg_info(i)
	var best := int(best_stars[i]) if i < best_stars.size() else 0
	_draw_panel(card.position.x, card.position.y, card.size.x, card.size.y, 14.0, Color(52.0 / 255.0, 32.0 / 255.0, 20.0 / 255.0, 0.95))
	_spots.append({"id": "raid-map-card", "rect": card})
	var bw := 110.0 if short else 140.0
	var bh := 40.0 if short else 50.0
	_draw_button("raid-map-go", card.end.x - bw - 12.0, card.position.y + (card.size.y - bh) * 0.5, bw, bh, "Raid Again" if best > 0 else "Raid!", HX_4caf50, 15.0 if short else 18.0)
	var tx := card.position.x + 16.0
	var max_w := card.size.x - bw - 40.0
	var title := "%d. %s" % [i + 1, str(info["name"])]
	var ts := 16.0 if short else 21.0
	var ty := card.position.y + (16.0 if short else 24.0)
	_chunky_text(title, tx, ty, ts, HX_ffe39a, HORIZONTAL_ALIGNMENT_LEFT, _font_display)
	var sx := tx + _font_display.get_string_size(title, HORIZONTAL_ALIGNMENT_LEFT, -1, int(round(ts))).x + 18.0
	if sx + 60.0 < card.end.x - bw - 20.0:
		for s_i in range(3):
			_draw_star(sx + float(s_i) * 22.0, ty, 8.0 if short else 10.0, best > s_i)
	# The durg's archetype as a tinted tag (as the scout panel names it), then what makes this durg its own and the archetype's rule.
	var ft: Dictionary = RaidModel.ARCHETYPES[info["archetype"]]
	var tag_y := card.position.y + (37.0 if short else 50.0)
	var tag_s := 10.0 if short else 12.0
	var tag_label := str(ft["name"]).to_upper()
	var tag_w := _font_ui.get_string_size(tag_label, HORIZONTAL_ALIGNMENT_LEFT, -1, int(tag_s)).x + 16.0
	var tag_h := tag_s + 9.0
	RaidArt.draw_round_rect(self, tx, tag_y - tag_h * 0.5, tag_w, tag_h, tag_h * 0.5, Color(str(ft["color"])), 1.0, 1.5)
	_chunky_text(tag_label, tx + 8.0, tag_y + 1.0, tag_s, Color("#2a160c"), HORIZONTAL_ALIGNMENT_LEFT)
	var full := "%s  ·  %s" % [info["epithet"], ft["rule"]]
	var room := max_w - tag_w - 10.0
	var gs := 11.0 if short else 13.0
	var gloss := full
	while gloss.length() > 8 and _font_ui.get_string_size(gloss, HORIZONTAL_ALIGNMENT_LEFT, -1, int(gs)).x > room:
		gloss = gloss.substr(0, gloss.length() - 2)
	if gloss != full:
		gloss = gloss.strip_edges() + "…"
	_chunky_text(gloss, tx + tag_w + 10.0, tag_y + 1.0, gs, Color("#f3d9a8"), HORIZONTAL_ALIGNMENT_LEFT)
	var lines: Array = []
	if short:
		lines = ["%s: %s  ·  Loot up to %d gold, %d grain" % [info["foe"], info["ability"], info["gold"], info["grain"]]]
	else:
		lines = ["Commander %s  ·  %s" % [info["foe"], info["ability"]], "Loot up to %d gold  ·  %d grain  ·  %d defences" % [info["gold"], info["grain"], info["defenses"]]]
	var fs := 11.0 if short else 13.0
	for li in range(lines.size()):
		var line: String = lines[li]
		var text := line
		while text.length() > 8 and _font_ui.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, int(fs)).x > max_w:
			text = text.substr(0, text.length() - 2)
		if text != line:
			text = text.strip_edges() + "…"
		var ly := card.position.y + (58.0 if short else 76.0 + float(li) * 22.0)
		_chunky_text(text, tx, ly, fs, Color("#e8d8bc") if li > 0 else Color("#f8ecd4"), HORIZONTAL_ALIGNMENT_LEFT)
