class_name AshramScreen
extends Control
## The Ashram: choose a warrior, spend Tapasya to attain warriors and astras, pick a Divine Bow
## and arrange the 5-slot quiver. Astras are blessed per warrior.

signal back

var _body: VBoxContainer
var _note: Label
var _tab := "astras"


func _ready() -> void:
	UiKit.backdrop(self)
	var v := UiKit.page(self, 28)
	var top := HBoxContainer.new()
	top.add_theme_constant_override("separation", 10)
	top.add_child(UiKit.button("‹ Back", func() -> void: back.emit(), 22, Vector2(140, 64)))
	for t in [["warriors", "Warriors"], ["astras", "Astras"], ["bows", "Divine Bows"], ["shrine", "Maha-Tapasya"]]:
		var key: String = t[0]
		top.add_child(UiKit.button(t[1], func() -> void:
			_tab = key
			_refresh(), 22, Vector2(200, 64)))
	v.add_child(top)
	_note = UiKit.label("", 20, UiKit.DIM)
	v.add_child(_note)
	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	_body = VBoxContainer.new()
	_body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_body.add_theme_constant_override("separation", 8)
	scroll.add_child(_body)
	v.add_child(scroll)
	_refresh()


func _gd() -> Node:
	return UiKit.autoload("GameData")


func _p() -> Dictionary:
	return UiKit.autoload("ProfileStore").profile


func _save() -> void:
	UiKit.autoload("ProfileStore").save()


func _header() -> String:
	var p := _p()
	var w: Dictionary = _gd().warriors[p["selectedWarrior"]]
	return "%s  ·  %s    Tapasya %d    Duels %d" % [w["name"], w["passive"], int(p["tapasyaXP"]), int(p["battlesWon"])]


func _refresh() -> void:
	for c in _body.get_children():
		_body.remove_child(c)
		c.queue_free()
	_note.text = _header()
	match _tab:
		"warriors":
			_warriors()
		"bows":
			_bows()
		"shrine":
			_shrine()
		_:
			_astras()


func _row(text: String, callback: Callable, enabled := true, highlight := false) -> void:
	var b := UiKit.button(text, callback, 20, Vector2(0, 64))
	b.disabled = not enabled
	b.alignment = HORIZONTAL_ALIGNMENT_LEFT
	if highlight:
		b.add_theme_color_override("font_color", Color(1, 0.95, 0.6))
		b.add_theme_color_override("font_disabled_color", Color(1, 0.95, 0.6))
	_body.add_child(b)


## Optional anti-softlock valve: pay Tapasya to re-forge one shattered Supreme Seal mid-campaign.
func _shrine() -> void:
	var wid: String = _p()["selectedWarrior"]
	var row := SealRow.new()
	var kept := row.show_seals(_p()["campaignUsed"], wid)
	_body.add_child(UiKit.label("Supreme Seals Preserved: %d / 6" % kept, 24))
	_body.add_child(row)
	_body.add_child(UiKit.label("A high penance at the Maha-Tapasya shrine re-forges one shattered seal (%d Tapasya)." % Progression.SHRINE_COST, 20, UiKit.DIM))
	var spent := kept < 6
	var can: bool = spent and int(_p()["tapasyaXP"]) >= Progression.SHRINE_COST and not Progression.campaign_done()
	_row("Re-forge a seal  ·  %d Tapasya%s" % [Progression.SHRINE_COST, "" if spent else "   (no seal is shattered)"], func() -> void:
		if Progression.reforge_seal(wid) != "":
			_save()
		_refresh(), can)


func _warriors() -> void:
	var gd := _gd()
	for id in gd.warrior_order:
		var w: Dictionary = gd.warriors[id]
		var rule := Progression.warrior_rule(id)
		var sel: bool = _p()["selectedWarrior"] == id
		if Progression.warrior_unlocked(id):
			_row("%s  ·  %s  ·  %s%s" % [w["name"], w["passive"], w["blurb"], "   ◆ selected" if sel else ""], func() -> void:
				Progression.set_warrior(id)
				_save()
				_refresh(), true, sel)
		else:
			var can: bool = int(_p()["tapasyaXP"]) >= int(rule["xp"])
			_row("🔒 %s  ·  %s  ·  attain for %d Tapasya" % [w["name"], Progression.sealed_hint(rule), int(rule["xp"])], func() -> void:
				if Progression.spend_unlock(rule):
					_save()
				_refresh(), can)


func _astras() -> void:
	var gd := _gd()
	var p := _p()
	var wid: String = p["selectedWarrior"]
	var loadout: Array = p["equippedLoadout"]
	var names: Array = ["Basic"]
	for x in loadout:
		names.append("—" if x == null else str(gd.astras[x]["name"]))
	_body.add_child(UiKit.label("Quiver:  " + "  ·  ".join(PackedStringArray(names)), 20))
	for id in gd.astra_order:
		if id == "basic":
			continue
		var a: Dictionary = gd.astras[id]
		var rule := Progression.astra_rule(id)
		var cost := Progression.tapas_cost(wid, id, p["selectedBow"])
		if Progression.astra_available(id):
			var slot := loadout.find(id)
			var seal := "  ·  once per campaign" if Progression.is_limited(id) else ""
			_row("%s  ·  %d Tapas%s%s  —  %s" % [a["name"], cost, seal, "   ◆ in quiver" if slot >= 0 else "", a["blurb"]], func() -> void:
				if slot >= 0:
					Progression.set_loadout_slot(slot, null)
				else:
					var free := loadout.find(null)
					if free < 0:
						_note.text = "Quiver full: tap an equipped astra to remove it"
						return
					Progression.set_loadout_slot(free, id)
				_save()
				_refresh(), true, slot >= 0)
		else:
			var can: bool = int(p["tapasyaXP"]) >= int(rule["xp"])
			_row("🔒 %s  ·  %s  ·  attain for %d Tapasya" % [a["name"], Progression.sealed_hint(rule), int(rule["xp"])], func() -> void:
				if Progression.spend_unlock(rule):
					_save()
				_refresh(), can)


func _bows() -> void:
	var gd := _gd()
	var p := _p()
	for id in gd.bow_order:
		var b: Dictionary = gd.bows[id]
		var open := Progression.bow_unlocked(id, int(p["battlesWon"]), bool(p["sandbox"]))
		var sel: bool = p["selectedBow"] == id
		if open:
			_row("%s  ·  %s  —  %s%s" % [b["name"], b["origin"], b["blurb"], "   ◆ equipped" if sel else ""], func() -> void:
				Progression.set_bow(id)
				_save()
				_refresh(), true, sel)
		else:
			_row("🔒 %s  ·  win %d duels  —  %s" % [b["name"], int(b["wins"]), b["blurb"]], func() -> void: pass, false)
