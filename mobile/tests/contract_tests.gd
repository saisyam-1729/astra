extends SceneTree
## Headless Godot v1 contract tests mirroring tests/contract.test.ts and shared/v1/*.json.
## Run: godot --headless --path mobile -s res://tests/contract_tests.gd

var _failed := 0


func _expect(cond: bool, msg: String) -> void:
	if not cond:
		push_error("CONTRACT FAIL: " + msg)
		_failed += 1


func _init() -> void:
	# 1. Renown ranks & diminishing returns
	var r1 := ProgressionV1.renown_rank_for(0)
	_expect(int(r1["rank"]) == 1 and str(r1["title"]) == "Padati Recruit", "rank 1 at 0 renown")
	var r3 := ProgressionV1.renown_rank_for(400)
	_expect(int(r3["rank"]) == 3 and str(r3["title"]) == "Maharathi", "rank 3 at 400 renown")
	_expect(ProgressionV1.calculate_renown_award("duel_win", true) == 100, "first duel win = 100 renown")
	_expect(ProgressionV1.calculate_renown_award("duel_win", false) == 25, "repeat duel win = 25 renown")
	_expect(ProgressionV1.calculate_renown_award("raid_stars", true, 2) == 120, "2 new stars = 120 renown")
	_expect(ProgressionV1.calculate_renown_award("raid_stars", false, 0) == 15, "replay raid = 15 renown")

	# 2. Siege Consequences bounds
	var sc := ProgressionV1.compute_siege_consequences(3, true, true, true)
	_expect(int(sc["playerTapasBonus"]) == 35, "3★ + bonus = 35 tapas")
	_expect(absf(float(sc["enemyChariotDamagePct"]) - 0.25) < 0.001, "3★ + shivir = 25% chariot dmg")
	_expect(int(sc["enemyTapasDrain"]) == 15, "silenced turret = 15 enemy tapas drain")

	# 3. Clash matrix golden parity
	var c1 := ClashResolver.resolve_clash("agni", "varuna")
	_expect(bool(c1["kill_a"]) and bool(c1["kill_b"]), "agni vs varuna cancels both")
	var c2 := ClashResolver.resolve_clash("brahma", "brahma")
	_expect(bool(c2["kill_a"]) and bool(c2["kill_b"]), "brahma mirror cancels both")
	var c3 := ClashResolver.resolve_clash("brahma", "agni")
	_expect(not bool(c3["kill_a"]) and bool(c3["kill_b"]), "brahma refuses non-mirror agni")

	# 4. Stage 3 FTUE & progressive disclosure parity
	var first_step := FtueV1.next_step([], false)
	_expect(str(first_step.get("id", "")) == "first_duel_aim", "FTUE starts at first_duel_aim")
	_expect(bool(FtueV1.ftue_assists([], false)["active"]), "FTUE assists active initially")
	_expect(not bool(FtueV1.ftue_assists(["first_duel_counter"], false)["active"]), "FTUE assists turn off after step 2")
	var ch4 := FtueV1.newly_unlocked_at_chapter(4)
	_expect((ch4["troops"] as Array).has("garuda") and (ch4["spells"] as Array).has("kavacha"), "Durg 5 unlocks Garuda & Kavacha")
	var obj := FtueV1.next_campaign_objective([], true, 0, [1, 0], false)
	_expect(str(obj["kind"]) == "duel" and int(obj["targetChapter"]) == 0, "breached Durg 1 directs to Commander Duel 1")

	if _failed == 0:
		print("contract_tests.gd: ALL PASSED")
		quit(0)
	else:
		print("contract_tests.gd: %d FAILED" % _failed)
		quit(1)
