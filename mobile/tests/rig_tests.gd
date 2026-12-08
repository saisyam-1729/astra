class_name RigTests
extends RefCounted
## Milestone 3 checks: IK solver, warrior state blending, chariot springs, bow geometry, shaders
## and the assembled Battle presentation. `check` is Callable(cond: bool, label: String).

var check: Callable
var tree: SceneTree


func _init(check_fn: Callable, scene_tree: SceneTree) -> void:
	check = check_fn
	tree = scene_tree


func _archer(f: int, x := 400.0) -> Dictionary:
	return {"side": "left", "x": x, "y": 600.0, "facing": f, "aim_angle": Ballistics.rest_angle(f), "aim_power": 0.0,
		"drawing": false, "recoil": 0.0, "stun": 0.0, "hp": 100.0, "alive": true, "wrecked": false,
		"chariot_hit": 0.0, "chariot_hp": 90.0, "horses_down": false, "bowed": false}


func run() -> void:
	print("IK")
	var l1 := 40.0
	var l2 := 45.0
	var sol := WarriorRig.solve_elbow(Vector2.ZERO, Vector2(60, 30), l1, l2, 1.0)
	check.call(is_equal_approx(sol["elbow"].length(), l1), "upper arm keeps its length")
	check.call(absf((sol["hand"] - sol["elbow"]).length() - l2) < 0.01, "forearm keeps its length")
	check.call(sol["hand"].is_equal_approx(Vector2(60, 30)), "reachable target is hit exactly")
	var far := WarriorRig.solve_elbow(Vector2.ZERO, Vector2(500, 0), l1, l2, 1.0)
	check.call(far["hand"].length() <= (l1 + l2) * 1.12 + 0.01, "far target is clamped to 112% reach")
	var down := WarriorRig.solve_elbow(Vector2.ZERO, Vector2(70, 0), l1, l2, 1.0)
	var up := WarriorRig.solve_elbow(Vector2.ZERO, Vector2(70, 0), l1, l2, -1.0)
	check.call(down["elbow"].y > 0.0 and up["elbow"].y < 0.0, "bend side picks the elbow above or below")

	print("WarriorRig")
	var gd: Node = tree.root.get_node("GameData")
	check.call(WarriorRig.has_rig("arjuna") and WarriorRig.has_rig("bhishma") and WarriorRig.has_rig("ashwatthama"), "rig aliases resolve")
	check.call(not WarriorRig.has_rig("nobody"), "unknown warrior has no rig")
	for id in gd.warrior_order:
		var r := WarriorRig.new()
		check.call(r.setup(id) or not WarriorRig.has_rig(id), "rig builds for " + str(id))
		r.free()
	var rig := WarriorRig.new()
	check.call(rig.setup("arjuna"), "Arjuna rig sets up")
	check.call(rig.get_child_count() == 3 and rig.get_node("Upper").get_child_count() == 7, "9 painted parts")
	check.call(rig.get_node("skirt") is ClothMesh and rig.get_node("Upper/sash") is ClothMesh, "skirt and sash use Verlet ClothMesh")
	var sash_mesh: ClothMesh = rig.get_node("Upper/sash")
	var sash_rest_tip: Vector2 = sash_mesh.polygon[sash_mesh.polygon.size() - 1]
	rig.impulse_shockwave(Vector2(1.0, 0.0), 260.0)
	var a := _archer(1)
	a["drawing"] = true
	a["aim_power"] = 1.0
	a["aim_angle"] = -0.4
	for i in range(120):
		rig.update_rig(a, 45.0, 1.0 / 60.0)
	check.call(sash_mesh.polygon[sash_mesh.polygon.size() - 1].distance_to(sash_rest_tip) > 0.5, "Verlet cloth deforms under wind and shockwaves")
	check.call(rig.blend["draw"] > 0.95 and rig.blend["idle"] < 0.05, "draw state fully blended in")
	var pts := WarriorRig.pose_points(a)
	var lean_rot := Transform2D(rig.get_node("Upper").rotation, rig.get_node("Upper").position)
	var local_hand: Vector2 = lean_rot * rig.hand_front
	var world_grip: Vector2 = Vector2(a["x"], a["y"] + WarriorRig.FEET_DY) + Vector2(local_hand.x * a["facing"], local_hand.y)
	check.call(world_grip.distance_to(pts["bow"]) < 40.0, "front hand lands near the bow grip")
	a["drawing"] = false
	a["aim_power"] = 0.0
	for i in range(120):
		rig.update_rig(a, 0.0, 1.0 / 60.0)
	check.call(rig.blend["idle"] > 0.95, "returns to idle")
	a["stun"] = 1.0
	for i in range(60):
		rig.update_rig(a, 0.0, 1.0 / 60.0)
	check.call(rig.blend["stun"] > 0.95 and rig.lean > 0.05, "stun slumps the upper body")
	a["stun"] = 0.0
	a["bowed"] = true
	for i in range(90):
		rig.update_rig(a, 0.0, 1.0 / 60.0)
	check.call(rig.blend["pranam_bow"] > 0.95 and rig.lean > 0.4, "pranam bow leans deeply")
	a["bowed"] = false
	for i in range(90):
		rig.update_rig(a, 0.0, 1.0 / 60.0)
	a["hp"] = 60.0
	rig.update_rig(a, 0.0, 1.0 / 60.0)
	check.call(rig.flash > 0.5 and rig.blend["hit_flinch"] > 0.0, "damage triggers flinch and hit flash")
	var mirrored := _archer(-1, 1280.0)
	var rig2 := WarriorRig.new()
	rig2.setup("karna")
	rig2.update_rig(mirrored, 0.0, 1.0 / 60.0)
	check.call(rig2.scale.x == -1.0 and rig.scale.x == 1.0, "facing mirrors the figure")
	rig.free()
	rig2.free()
	var big := WarriorRig.new()
	big.setup("kumbhakarna")
	check.call(big.body_scale > 1.2, "Kumbhakarna is drawn larger")
	big.free()

	print("BowRig")
	var t := BowRig.tips(Vector2(100, 100), 0.0)
	check.call(is_equal_approx(t[0].distance_to(t[1]), BowRig.HALF * 2.0), "limb tips span the bow")
	var limb := BowRig.limb_points(Vector2(100, 100), 0.0, 0.0)
	check.call(limb.size() == BowRig.SEGMENTS + 1 and limb[BowRig.SEGMENTS / 2].x > limb[0].x, "limb bellies forward")
	var bow := BowRig.new()
	var ba := _archer(1)
	ba["drawing"] = true
	ba["aim_power"] = 1.0
	for i in range(60):
		bow.update_bow(ba, 1.0 / 60.0)
	check.call(bow.draw_amount > 0.95, "bow draws to full")
	ba["drawing"] = false
	bow.update_bow(ba, 1.0 / 60.0)
	check.call(absf(bow.pluck) > 1.0, "release plucks the string")
	for i in range(300):
		bow.update_bow(ba, 1.0 / 60.0)
	check.call(absf(bow.pluck) < 0.1, "string ring dies away")
	bow.free()

	print("ChariotRig")
	var ch := ChariotRig.new()
	check.call(ch.setup(), "chariot sets up")
	var ca := _archer(1)
	ch.update_rig(ca, 0.0, 1.0 / 60.0)
	ca["hp"] = 50.0
	var peak := 0.0
	for i in range(30):
		ch.update_rig(ca, 0.0, 1.0 / 60.0)
		peak = maxf(peak, absf(ch.bounce))
	check.call(peak > 1.0, "a hit thumps the chassis")
	for i in range(600):
		ch.update_rig(ca, 0.0, 1.0 / 60.0)
	check.call(absf(ch.bounce) < 0.2 and absf(ch.tilt) < 0.005, "springs settle")
	ca["wrecked"] = true
	ch.update_rig(ca, 0.0, 1.0 / 60.0)
	check.call(ch.cracks_shown == ChariotRig.CRACKS.size() and not ch.get_node("Chassis/Wheel0").visible, "wreck shows all cracks and loses a wheel")
	ch.free()

	print("Shaders")
	for n in ["cosmic_backdrop", "shockwave_ring", "heat_distortion", "flag_wind", "hit_flash"]:
		var sh: Shader = load("res://shaders/%s.gdshader" % n)
		check.call(sh != null and sh.code.length() > 100, n + " shader loads")

	print("Battle presentation")
	var b: Battle = load("res://scenes/Battle.tscn").instantiate()
	tree.root.add_child(b)
	if b.rigs.is_empty():
		b._build_presentation()  # _ready() has not run yet inside a --script _initialize()
	b.setup(7)
	check.call(b.rigs.size() == 2 and b.rigs["left"]["warrior"] != null and b.rigs["right"]["chariot"] != null, "rigs built for both sides")
	check.call(b.fx != null and b.fx.environment.glow_enabled, "HDR glow environment on")
	for i in range(240):
		b.step(1.0 / 60.0)
		b._update_presentation(1.0 / 60.0)
	b.shoot(b.left, -0.5, 0.8, "brahma")
	for i in range(30):
		b.step(1.0 / 60.0)
		b._update_presentation(1.0 / 60.0)
	check.call(BattleFx.supreme_shaft(b.projectiles) != null and b.fx.cosmic_alpha > 0.3, "supreme shaft fades in the cosmic backdrop")
	check.call(b.fx.camera.zoom.x > 1.05, "camera zooms toward the supreme shaft")
	b.fx.shockwave(Vector2(800, 300))
	b.fx.update(0.1, b.projectiles)
	check.call(b.fx.shock_t > 0.0 and b.fx.shock_t < 1.0, "shockwave ring animates")
	b.fx.scorch(900.0)
	b.fx.update(0.1, [])
	check.call(b.fx.scorch_left > 11.0, "scorch shimmer starts for 12 s")
	b.hitstop = 0.2
	var t0 := b.time
	b.step(0.1)
	check.call(b.time == t0, "hit-stop freezes the simulation")
	b.queue_free()
