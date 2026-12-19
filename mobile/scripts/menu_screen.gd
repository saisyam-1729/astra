class_name MenuScreen
extends Control
## Title screen: continue or restart the 10-chapter campaign, practice, the Ashram, difficulty.

signal campaign(index: int)
signal practice
signal raid
signal ashram
signal challenges
signal settings


func _ready() -> void:
	UiKit.backdrop(self)
	var v := UiKit.page(self, 60)
	var gd: Node = UiKit.autoload("GameData")
	var ps: Node = UiKit.autoload("ProfileStore")
	var p: Dictionary = ps.profile
	v.add_child(UiKit.label("ASTRA", 64))
	v.add_child(UiKit.label("Kurukshetra  ·  Lanka  —  celestial archery", 22, UiKit.DIM))
	var seal_row := SealRow.new()
	var kept := seal_row.show_seals(p["campaignUsed"], p["selectedWarrior"])
	v.add_child(UiKit.label("Supreme Seals Preserved: %d / 6" % kept, 20, UiKit.DIM))
	v.add_child(seal_row)
	var cleared: int = int(p["ladderCleared"])
	var done := Progression.campaign_done()
	if cleared > 0 and not done:
		var foe: Dictionary = gd.ladder[cleared]
		v.add_child(UiKit.button("Continue  ·  %s  ·  %s" % [foe["arc"], foe["name"]], func() -> void: campaign.emit(cleared), 24, Vector2(0, 88)))
	if done:
		v.add_child(UiKit.label("The campaign is complete. Begin again to renew the seals.", 22, UiKit.DIM))
	v.add_child(UiKit.button("New Campaign" if cleared == 0 or done else "Restart Campaign (renews seals)", func() -> void:
		Progression.reset_campaign()
		ps.save()
		campaign.emit(0), 24, Vector2(0, 88)))
	v.add_child(UiKit.button("Practice  ·  free Tapas, no seals", func() -> void: practice.emit(), 24, Vector2(0, 88)))
	v.add_child(UiKit.button("Vyuha War  ·  Fortress Raid", func() -> void: raid.emit(), 24, Vector2(0, 88)))
	v.add_child(UiKit.button("Ashram  ·  warriors, astras, bows, quiver", func() -> void: ashram.emit(), 24, Vector2(0, 88)))
	v.add_child(UiKit.button("Challenges  ·  trials, gauntlet, daily puzzle", func() -> void: challenges.emit(), 24, Vector2(0, 88)))
	v.add_child(UiKit.button("Settings  ·  sound, mantras, motion", func() -> void: settings.emit(), 22))
	var diff_btn := UiKit.button("", func() -> void: pass, 22)
	diff_btn.text = "Difficulty: %s" % gd.difficulties[p["difficulty"]]["label"]
	diff_btn.pressed.connect(func() -> void:
		var order: Array = gd.difficulty_order
		p["difficulty"] = order[(order.find(p["difficulty"]) + 1) % order.size()]
		ps.save()
		diff_btn.text = "Difficulty: %s" % gd.difficulties[p["difficulty"]]["label"])
	v.add_child(diff_btn)
	v.add_child(UiKit.label("Tapasya  %d    ·    Duels won  %d" % [int(p["tapasyaXP"]), int(p["battlesWon"])], 20, UiKit.DIM))
	v.add_child(UiKit.label(BuildInfo.text(), 16, UiKit.DIM))
