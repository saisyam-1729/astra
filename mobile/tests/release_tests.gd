class_name ReleaseTests
extends RefCounted
## Milestone 10: quality presets and the auto governor, layered SFX and adaptive music, atomic saves,
## feats and the Play Games mapping.

var check: Callable
var tree: SceneTree
var gd: Node
var ps: Node
var am: Node


func _init(check_fn: Callable, scene_tree: SceneTree) -> void:
	check = check_fn
	tree = scene_tree
	gd = tree.root.get_node("GameData")
	ps = tree.root.get_node("ProfileStore")
	am = tree.root.get_node("AudioManager")
	ps.save_enabled = false


func run() -> void:
	print("Release")
	_quality()
	_audio()
	_saves()
	_feats()
	_trail()


func _quality() -> void:
	ps.settings = ps.starter_settings()
	Quality.auto_level = "high"
	check.call(ps.settings["quality"] == "auto" and Quality.current() == "high", "Auto starts at High")
	check.call(Quality.PRESETS["low"]["particles"] < Quality.PRESETS["medium"]["particles"] and Quality.PRESETS["medium"]["particles"] < Quality.PRESETS["high"]["particles"], "particle density rises with the preset")
	check.call(not Quality.PRESETS["low"]["lights"] and not Quality.PRESETS["low"]["hdr"] and Quality.PRESETS["high"]["lights"], "Low drops lights and HDR")
	check.call(Quality.PRESETS["low"]["fps"] == 60 and Quality.PRESETS["high"]["fps"] == 120, "budget phones cap at 60, flagships run 120")
	var g := Quality.Governor.new()
	g.warmup = 0.0
	var dropped := ""
	for i in range(130):
		dropped = g.feed(1.0 / 20.0)  # 20 FPS: far over a 120 FPS budget
		if dropped != "":
			break
	check.call(dropped == "medium" and Quality.auto_level == "medium", "slow frames step Auto down a level")
	g.warmup = 0.0
	for i in range(130):
		dropped = g.feed(1.0 / 20.0)
		if dropped != "":
			break
	check.call(dropped == "low", "...and down again")
	var steady := 0
	for i in range(400):
		if g.feed(1.0 / 20.0) != "":
			steady += 1
	check.call(steady == 0 and Quality.auto_level == "low", "it never drops below Low")
	Quality.auto_level = "high"
	var calm := Quality.Governor.new()
	calm.warmup = 0.0
	var n := 0
	for i in range(600):
		if calm.feed(1.0 / 120.0) != "":
			n += 1
	check.call(n == 0 and Quality.auto_level == "high", "a steady 120 FPS keeps High")
	var w := Quality.Governor.new()
	check.call(w.feed(0.5) == "", "load hitches during warm-up are ignored")
	ps.settings["quality"] = "low"
	var fixed := Quality.Governor.new()
	fixed.warmup = 0.0
	var moved := 0
	for i in range(200):
		if fixed.feed(1.0 / 10.0) != "":
			moved += 1
	check.call(moved == 0 and Quality.current() == "low", "a fixed setting is never overridden")
	ps.settings["quality"] = "auto"
	check.call(Quality.cycle_setting(tree) == "low" and Quality.cycle_setting(tree) == "medium", "Settings cycles auto, low, medium, high")
	Quality.cycle_setting(tree)
	Quality.cycle_setting(tree)
	check.call(Quality.setting() == "auto", "...and wraps")
	ps.settings = ps.starter_settings()
	Quality.auto_level = "high"
	Quality.apply(tree)


func _audio() -> void:
	for n in ["creak", "whoosh", "splinter", "whinny", "crack", "draw", "thud"]:
		check.call(am.sfx_stream(n) != null, "sfx exists: %s" % n)
	check.call(am.sfx_stream("creak").data.size() > 1000 and am.sfx_stream("crack").data.size() > am.sfx_stream("whoosh").data.size(), "thunder outlasts the whoosh")
	var calm: Dictionary = am.music_mix(0.0)
	var hot: Dictionary = am.music_mix(1.0)
	check.call(hot["mridangam"] > calm["mridangam"] and hot["drum"] > calm["drum"], "mridangam and war drum swell in danger")
	check.call(calm["tanpura"] > calm["mridangam"] and calm["drum"] < -50.0, "calm music is tanpura with the drum silent")
	check.call(am.danger_for(0.34) == 1.0 and am.danger_for(0.35) == 0.0 and am.danger_for(1.0) == 0.0, "danger starts below 35% health")
	check.call(am.music_mix(5.0)["drum"] == hot["drum"], "mix is clamped")
	var drum: AudioStreamWAV = am.music_stream("drum")
	check.call(drum.loop_mode == AudioStreamWAV.LOOP_FORWARD and drum.loop_end == int(1.6 * 22050), "music layers loop seamlessly")
	am.music_start()
	am.music_update(2.0, 0.2)
	am.music_update(2.0, 0.2)
	check.call(am._danger >= 0.99, "low health brings the drum in")
	am.music_update(3.0, 0.9)
	check.call(am._danger < 0.2, "and it recedes when health recovers")
	am.music_stop()
	check.call(not am._music_on, "music stops with the duel")


func _saves() -> void:
	var path := "user://release_test_profile.json"
	var saved: String = ps.save_path
	var was: bool = ps.save_enabled
	var prof: Dictionary = ps.profile.duplicate(true)
	ps.save_path = path
	ps.save_enabled = true
	ps.profile = ps.starter_profile()
	ps.profile["battlesWon"] = 7
	ps.save()
	check.call(FileAccess.file_exists(path) and not FileAccess.file_exists(path + ".tmp"), "a save leaves the real file and no temp behind")
	# A kill after the temp file was finished but before the rename: the main file is torn, the temp is whole.
	var f := FileAccess.open(path, FileAccess.WRITE)
	f.store_string("{\"profile\": {\"battles")
	f.close()
	var t := FileAccess.open(path + ".tmp", FileAccess.WRITE)
	t.store_string(JSON.stringify({"profile": {"battlesWon": 9}, "settings": {}}))
	t.close()
	ps.load_save()
	check.call(int(ps.profile["battlesWon"]) == 9, "a torn save is recovered from the finished temp file")
	DirAccess.remove_absolute(path + ".tmp")
	var g := FileAccess.open(path, FileAccess.WRITE)
	g.store_string("not json at all")
	g.close()
	ps.load_save()
	check.call(int(ps.profile["battlesWon"]) == 0, "an unreadable save falls back to a fresh profile")
	ps.profile["battlesWon"] = 3
	ps.save()
	ps.load_save()
	check.call(int(ps.profile["battlesWon"]) == 3, "save and load round-trip")
	DirAccess.remove_absolute(path)
	ps.save_path = saved
	ps.save_enabled = was
	ps.profile = prof


func _feats() -> void:
	var p: Dictionary = ps.starter_profile()
	check.call(Feats.FEATS.size() == 13, "thirteen feats, as on the web")
	check.call(Feats.newly_earned(p).is_empty(), "a new profile earns nothing")
	p["battlesWon"] = 1
	var m := {"mode": "duel", "won": true, "ladder": 3, "difficulty": "hard", "damageTaken": 0.0, "astraShots": 0, "seconds": 30.0}
	var ids := Feats.newly_earned(p, m).map(func(f: Dictionary) -> String: return f["id"])
	check.call(ids.has("first-blood") and ids.has("unbroken") and ids.has("plain-bow") and ids.has("swift") and ids.has("hard-win"), "a flawless fast plain-arrow Hard win earns five feats")
	check.call(not ids.has("hard-campaign"), "Dharma Yoddha needs the final warrior")
	var xp0: int = p["tapasyaXP"]
	var got := Feats.award(p, m)
	check.call(got.size() == ids.size() and p["feats"].has("swift") and int(p["tapasyaXP"]) > xp0, "awarding records the feats and pays Tapasya")
	check.call(Feats.award(p, m).is_empty(), "a feat is only earned once")
	var q: Dictionary = ps.starter_profile()
	check.call(Feats.earned("plain-bow", q, {"mode": "duel", "won": true, "ladder": 1, "difficulty": "normal", "damageTaken": 5.0, "astraShots": 0, "seconds": 99.0}) == false, "Sadharan needs the third duel or later")
	q["warriorAstras"] = {"arjuna": gd.astra_order.duplicate(), "karna": ["basic"]}
	check.call(Feats.earned("all-astras", q), "owning every astra earns Master of Astras")
	var ach := PlayGames.ids()
	check.call(ach.size() == 13 and Feats.FEATS.all(func(f: Dictionary) -> bool: return ach.has(f["id"])), "every feat maps to an achievement slot")
	check.call(not PlayGames.unlock("swift"), "an unconfigured achievement is skipped quietly")


func _trail() -> void:
	var ct: Node = tree.root.get_node("CrashTrail")
	Trail.mark("test:stage")
	var saved: Variant = JSON.parse_string(FileAccess.get_file_as_string(ct.PATH))
	check.call(typeof(saved) == TYPE_DICTIONARY and saved["stage"] == "test:stage" and saved["clean"] == false, "a breadcrumb is on disk the moment it is marked")
	if ct._logger == null:
		ct._ready()  # autoloads do not run _ready under --script
	push_error("trail test error")
	check.call(ct.errors.any(func(e: String) -> bool: return "trail test error" in e), "engine errors are captured for the on-screen report")
	var report: String = ct.report_text({"stage": "pres:fx", "errors": ["a.gd:1  boom"], "device": "Phone", "time": "now"})
	check.call("pres:fx" in report and "boom" in report and "Phone" in report, "the report names the last step, errors and device")
	check.call("native crash" in ct.report_text({"stage": "x", "errors": []}), "a crash with no errors is called out as native")
	var f := FileAccess.open(ct.PATH, FileAccess.WRITE)
	f.store_string(JSON.stringify({"stage": "match:setup", "clean": false, "errors": []}))
	f.close()
	ct.previous = {}
	ct._load_previous()
	check.call(ct.previous.get("stage", "") == "match:setup", "an unclean last run is reported at the next launch")
	var g := FileAccess.open(ct.PATH, FileAccess.WRITE)
	g.store_string(JSON.stringify({"stage": "menu", "clean": true, "errors": []}))
	g.close()
	ct.previous = {}
	ct._load_previous()
	check.call(ct.previous.is_empty(), "a clean exit is not reported")
	ct.errors.clear()
	ct.mark("test:done")
