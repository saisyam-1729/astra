extends SceneTree
## Headless checks. Run from the repo root:
##   godot --headless --path mobile --script res://tests/run_tests.gd

var _fails := 0


func _check(cond: bool, label: String) -> void:
	if cond:
		print("  ok   ", label)
	else:
		_fails += 1
		print("  FAIL ", label)


func _initialize() -> void:
	var gd: Node = root.get_node("GameData")
	var ps: Node = root.get_node("ProfileStore")
	# Autoload _ready() has not run yet when _initialize() fires, so load explicitly.
	gd.load_data()
	ps.load_save()
	print("GameData")
	_check(gd.loaded, "astra_data.json loads")
	_check(gd.astras.size() == 23, "23 astras")
	_check(gd.warriors.size() == 10, "10 warriors")
	_check(gd.bows.size() == 6, "6 bows")
	_check(gd.ladder.size() == 10, "10 ladder chapters")
	_check(gd.mantras.size() == 22, "22 mantra timings")
	_check(gd.const_f("GRAVITY") == 1180.0, "GRAVITY 1180")
	_check(is_equal_approx(gd.const_f("SIM_STEP"), 1.0 / 120.0), "SIM_STEP is 1/120")
	_check(float(ProjectSettings.get_setting("physics/common/physics_ticks_per_second")) == 120.0, "physics tick 120 Hz")
	_check(gd.is_supreme("brahma") and not gd.is_supreme("agni"), "supreme astras")
	_check(gd.is_hard_counter("agni", "varuna"), "varuna counters agni")

	print("ProfileStore")
	var p: Dictionary = ps.starter_profile()
	_check(p["selectedWarrior"] == "arjuna", "starter warrior is Arjuna")
	ps.profile = p
	ps.grant_astra("arjuna", "agni")
	_check(ps.warrior_astras("arjuna").has("agni"), "astra granted to Arjuna")
	_check(not ps.warrior_astras("karna").has("agni"), "Karna does not inherit it")
	ps.profile["unlockedWarriors"] = ["arjuna", "rama"]
	ps.profile["selectedWarrior"] = "rama"
	ps._migrate()
	_check(ps.profile["selectedWarrior"] == "ravana", "rama migrates to ravana")

	print("AudioManager")
	var am: Node = root.get_node("AudioManager")
	_check(am.mantra_path("agni", "karna").ends_with("default_male/agni.mp3"), "falls back to default_male")
	_check(am.cut_ms("agni") == 3360, "agni cut at 3360 ms")

	var combat := CombatTests.new(Callable(self, "_check"))
	combat.run()
	combat.run_battle()
	RigTests.new(Callable(self, "_check"), self).run()
	CampaignTests.new(Callable(self, "_check"), self).run()
	PolishTests.new(Callable(self, "_check"), self).run()
	var fx_tests := EffectsTests.new(Callable(self, "_check"), self)
	fx_tests.run()
	fx_tests.run_polish()
	fx_tests.run_atmosphere(self)
	BossTests.new(Callable(self, "_check"), self).run()
	ChallengeTests.new(Callable(self, "_check"), self).run()
	ReleaseTests.new(Callable(self, "_check"), self).run()
	AiPolicyTests.new(Callable(self, "_check"), self).run()
	RaidTests.new(Callable(self, "_check")).run()
	RaidUnitMotionTests.new(Callable(self, "_check")).run()

	print("%d failure(s)" % _fails)
	quit(1 if _fails > 0 else 0)
