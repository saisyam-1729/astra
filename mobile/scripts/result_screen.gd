class_name ResultScreen
extends Control
## Shown after a duel: result, Tapasya earned, boons granted and where to go next.

signal next_chapter
signal retry
signal ashram
signal menu


var _page: VBoxContainer


## The Supreme Seals row, with any seal this duel spent crumbling to ash.
func show_seals(used: Dictionary, warrior_id: String, newly_spent: Array) -> void:
	var row := SealRow.new()
	var kept := row.show_seals(used, warrior_id, newly_spent)
	_page.add_child(UiKit.label("Supreme Seals Preserved: %d / 6" % kept, 22))
	_page.add_child(row)
	if is_inside_tree():
		row.play_dissolves()
	else:
		row.tree_entered.connect(row.play_dissolves, CONNECT_ONE_SHOT)


## A feat earned this duel, with the Tapasya it paid.
func add_feat(f: Dictionary) -> void:
	_page.add_child(UiKit.label("Feat: %s  (+%d Tapasya)" % [f["name"], int(f["xp"])], 22, Color(1.0, 0.9, 0.5)))


func show_result(won: bool, xp: int, boons: Array, practice_mode: bool, campaign_over: bool) -> void:
	UiKit.backdrop(self)
	var v := UiKit.page(self, 80)
	_page = v
	v.add_child(UiKit.label("VICTORY" if won else "DEFEAT", 64, UiKit.GOLD if won else Color(0.85, 0.4, 0.35)))
	v.add_child(UiKit.label("+%d Tapasya" % xp, 28))
	for b in boons:
		v.add_child(UiKit.label("%s attained: %s" % ["Warrior" if b["kind"] == "warrior" else "Astra", b["name"]], 24, Color(0.8, 0.9, 1.0)))
	if won and not practice_mode and not campaign_over:
		v.add_child(UiKit.button("Next Chapter", func() -> void: next_chapter.emit(), 26, Vector2(0, 88)))
	if campaign_over:
		v.add_child(UiKit.label("The campaign is complete. Every seal may be renewed with a new campaign.", 24))
	v.add_child(UiKit.button("Fight Again" if not won or practice_mode else "Replay Chapter", func() -> void: retry.emit(), 24, Vector2(0, 80)))
	v.add_child(UiKit.button("Ashram", func() -> void: ashram.emit(), 24, Vector2(0, 80)))
	v.add_child(UiKit.button("Main Menu", func() -> void: menu.emit(), 24, Vector2(0, 80)))
