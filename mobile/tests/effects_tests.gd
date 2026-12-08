class_name EffectsTests
extends RefCounted
## Astra effects: burn, poison, sleep, blind, veil, homing, Garuda, Indra, Bhargava, Narayana,
## fire zones, extinguishing, Vayu, piercing shafts, and Ashwatthama / Indrajit passives.

var check: Callable
var gd: Node


func _init(check_fn: Callable, scene_tree: SceneTree) -> void:
	check = check_fn
	gd = scene_tree.root.get_node("GameData")
	scene_tree.root.get_node("ProfileStore").save_enabled = false


func _duel(foe_id := "karna", warrior := "arjuna") -> Battle:
	var b := Battle.new()
	var foe: Dictionary = gd.ladder[0].duplicate()
	foe["warriorId"] = foe_id
	b.setup(11, {"mode": "duel", "warrior": warrior, "foe": foe})
	b.right["dodge_cd"] = 99.0
	b.left["dodge_cd"] = 99.0
	b.right["reload"] = 99.0  # keep the AI quiet
	return b


func _shot(owner: String, astra: String, x: float, y: float, vx := 0.0, vy := 0.0, dmg := 20.0) -> Dictionary:
	return {"id": randi() % 100000 + 1000, "owner": owner, "astra": astra, "x": x, "y": y, "vx": vx, "vy": vy, "radius": 7.0,
		"damage": dmg, "gravityScale": 0.0, "windScale": 0.0, "alive": true, "age": 0.0, "assist": false}


func run() -> void:
	print("Astra effects")
	_status()
	_flight()
	_fields()
	_narayana()


func _status() -> void:
	var b := _duel()
	var hp0: float = b.right["hp"]
	b._on_body(_shot("left", "agni", 0, 0), b.right, "torso")
	check.call(b.right["burn"] > 3.0 and b.right["burn_dps"] > 0.0, "Agni sets the foe alight")
	var after_hit: float = b.right["hp"]
	for i in range(240):
		b._update(1.0 / 120.0)
	check.call(after_hit - b.right["hp"] > 12.0, "burn keeps wounding (%.1f over 2 s)" % (after_hit - b.right["hp"]))
	check.call(b.right["hp"] < hp0, "burning HP is lost")

	var p := _duel()
	p._on_body(_shot("left", "naga", 0, 0), p.right, "torso")
	check.call(p.right["poison"] > 4.0, "Naga poisons")

	var s := _duel()
	s._on_body(_shot("left", "sammohana", 0, 0, 0, 0, 8.0), s.right, "torso")
	check.call(s.right["stun"] > 2.9, "Sammohana lulls the foe to sleep")
	check.call(not s.can_shoot(s.right), "a sleeping archer cannot shoot")
	var dr := _duel("drona")
	dr._on_body(_shot("left", "sammohana", 0, 0, 0, 0, 8.0), dr.right, "torso")
	check.call(dr.right["stun"] == 0.0, "Drona is immune to sleep")

	var bl := _duel()
	bl._on_body(_shot("left", "surya", 0, 0), bl.right, "torso")
	check.call(bl.right["blind"] > 2.0, "Surya blinds")
	bl._update(1.0 / 120.0)
	check.call(bl.right["aim_wobble"] > 0.1, "a blinded archer's aim wobbles")

	var so := _duel()
	so.right["burn"] = 3.0
	so.add_zone(so.right["x"], "left")
	so._on_body(_shot("left", "somastra", so.right["x"], 700), so.right, "torso")
	check.call(so.right["burn"] == 0.0 and so.right["shot_lock"] > 1.0 and so.zones.is_empty(), "Somastra quenches flame and chills the draw")

	var np := _duel()
	np._on_body(_shot("left", "nagapasha", 0, 0), np.right, "torso")
	check.call(np.right["dodge_cd"] >= 5.4, "Nagapasha pins the chariot (no dodge)")

	var aw := _duel("ashwatthama")
	aw._on_body(_shot("left", "agni", 0, 0), aw.right, "torso")
	check.call(aw.right["burn"] == 0.0, "Ashwatthama cannot be set alight")
	aw.right["hp"] -= 30.0
	var h0: float = aw.right["hp"]
	for i in range(620):
		aw._update(1.0 / 120.0)
	check.call(aw.right["hp"] > h0, "Ashwatthama slowly recovers")

	var ij := _duel("karna", "indrajit")
	ij.left["reload"] = 0.0
	ij.left["tapas"] = 100.0
	ij.shoot(ij.left, -0.6, 0.8, "agni")
	check.call(ij.left["veil"] > 2.0, "Indrajit vanishes behind Maya after an astra")

	var kill := _duel()
	kill.right["hp"] = 2.0
	kill.right["burn"] = 3.0
	kill.right["burn_dps"] = 20.0
	for i in range(60):
		kill._update(1.0 / 120.0)
	check.call(kill.over and kill.winner == "left", "burn can finish a foe")

	var pr := _duel()
	pr.shoot(pr.left, -0.5, 0.9, "basic")
	var pv := _duel("karna")
	pv.left["reload"] = 0.0
	pv.left["tapas"] = 100.0
	var n0: int = pv.projectiles.size()
	pv.shoot(pv.left, -0.5, 0.8, "twashtra")
	check.call(pv.projectiles.size() == n0 + 4, "Twashtra looses three phantoms with the real shaft")
	var phantoms := pv.projectiles.filter(func(q: Dictionary) -> bool: return q["phantom"])
	check.call(phantoms.size() == 3 and phantoms[0]["damage"] == 0.0, "phantoms carry no damage")
	var hpv: float = pv.right["hp"]
	pv._on_body(phantoms[0], pv.right, "torso")
	check.call(pv.right["hp"] == hpv and not phantoms[0]["alive"], "a phantom melts without harm")
	var kk := _duel("kumbhakarna")
	kk.left["reload"] = 0.0
	kk.left["tapas"] = 100.0
	kk.shoot(kk.left, -0.5, 0.8, "twashtra")
	check.call(kk.projectiles.size() == 1, "Kumbhakarna sees through illusions (no phantoms)")


func _flight() -> void:
	# Homing: a Naga shaft aimed wide bends toward the foe.
	var b := _duel()
	b.right["x"] = 1200.0
	var p := _shot("left", "naga", 400.0, 560.0, 700.0, -120.0)
	p["gravityScale"] = 0.72
	b.projectiles.append(p)
	var end := Vector2.ZERO
	for i in range(600):
		b._update(1.0 / 120.0)
		if not p["alive"]:
			break
	check.call(b.stats["hits"] >= 1 or p["x"] > 900.0, "Naga homes toward the foe")
	var v := _duel()
	v.right["x"] = 1200.0
	v.right["veil"] = 5.0
	var q := _shot("left", "naga", 400.0, 560.0, 700.0, -120.0)
	v.projectiles.append(q)
	var vy0: float = q["vy"]
	for i in range(30):
		v._update(1.0 / 120.0)
	check.call(absf(q["vy"] - vy0) < 5.0, "a veiled foe cannot be homed on")
	var sb := _duel()
	sb.right["x"] = 1200.0
	sb.right["veil"] = 5.0
	var sh := _shot("left", "shabdavedhi", 400.0, 560.0, 700.0, -120.0)
	sb.projectiles.append(sh)
	for i in range(80):
		sb._update(1.0 / 120.0)
	check.call(absf(sh["vy"]) > 0.0 and sh["vy"] != -120.0, "Shabdavedhi follows sound through the veil")

	# Garuda climbs then dives.
	var g := _duel()
	g.left["reload"] = 0.0
	g.left["tapas"] = 100.0
	var gp := g.shoot(g.left, -0.4, 0.9, "garuda")
	check.call(gp["vy"] < -500.0, "Garuda launches steeply upward")
	var dived := false
	for i in range(240):
		g._update(1.0 / 120.0)
		if gp["alive"] and gp["diving"]:
			dived = true
			break
	check.call(dived and gp["vy"] > 100.0, "Garuda dives at its apex")

	# Indra splits into ten.
	var ind := _duel()
	var ip := _shot("left", "indra", 600.0, 400.0, 300.0, -40.0)
	ip["gravityScale"] = 1.0
	ind.projectiles.append(ip)
	for i in range(120):
		ind._update(1.0 / 120.0)
		if not ip["alive"]:
			break
	var kids := ind.projectiles.filter(func(c: Dictionary) -> bool: return c.get("child", false) and c["astra"] == "indra")
	check.call(not ip["alive"] and kids.size() == 10, "Indra splits into ten arrows at the apex (%d)" % kids.size())

	# Bhargava: five shafts.
	var bh := _duel()
	bh.left["reload"] = 0.0
	bh.left["tapas"] = 100.0
	bh.shoot(bh.left, -0.5, 0.8, "bhargava")
	var seen := bh.projectiles.size()
	for i in range(130):
		bh._update(1.0 / 120.0)
		seen = maxi(seen, bh.projectiles.size())
	check.call(bh.stats["shots"] == 1 and seen >= 5, "Bhargava looses a five-shaft volley (peak %d)" % seen)

	# Piercing shafts drive through.
	var pa := _duel()
	var pj := _shot("left", "vajra", pa.right["x"] - 50.0, pa.right["y"] - 62.0, 900.0, 0.0, 32.0)
	pj["pierce"] = true
	pa.projectiles.append(pj)
	var php: float = pa.right["hp"]
	for i in range(60):
		pa._update(1.0 / 120.0)
	check.call(pj["alive"] or pj["pierced"], "a vajra shaft drives through")
	check.call(php - pa.right["hp"] < 32.0 * 2.2, "…wounding only once (%.1f)" % (php - pa.right["hp"]))

	# Vayu pushes opposing shafts away.
	var vy := _duel()
	var enemy := _shot("right", "basic", 800.0, 400.0, -100.0, 0.0)
	var wind_shot := _shot("left", "vayu", 700.0, 400.0, 300.0, 0.0)
	vy.projectiles.append(enemy)
	vy.projectiles.append(wind_shot)
	for i in range(20):
		vy._update(1.0 / 120.0)
	check.call(enemy["vx"] > -100.0 + 50.0 or enemy["vy"] < -50.0, "Vayu shoves opposing shafts aside")


func _fields() -> void:
	var b := _duel()
	b.right["x"] = 1200.0
	b._on_ground(_shot("left", "agni", 1200.0, 720.0), Vector2.ZERO)
	check.call(b.zones.size() == 1, "Agni leaves a fire zone")
	b.right["burn"] = 0.0
	for i in range(30):
		b._update(1.0 / 120.0)
	check.call(b.right["burn"] > 0.0, "standing in the flames sets the foe alight")
	b._on_ground(_shot("left", "varuna", 1200.0, 720.0), Vector2.ZERO)
	check.call(b.zones.is_empty(), "Varuna's rain puts the zone out")
	var z := _duel()
	z.add_zone(900.0, "left", 12.0, 115.0, 11.0)
	for i in range(1300):
		z._update(1.0 / 120.0)
	check.call(z.zones.size() == 1, "Brahmashira's scorched earth lasts twelve seconds")
	for i in range(240):
		z._update(1.0 / 120.0)
	check.call(z.zones.is_empty(), "…and then fades")
	var h := _duel()
	h.right["x"] = 1200.0
	var shape := Structures.horse_shape(h.right)
	var hp: float = h.right["horse_hp"]
	h._on_ground(_shot("left", "parvata", shape["x"], 700.0), Vector2.ZERO)
	check.call(h.right["horse_hp"] < hp, "area blasts hurt the horses")


func _narayana() -> void:
	var b := _duel()
	b.left["reload"] = 0.0
	b.left["tapas"] = 100.0
	var p := b.shoot(b.left, -0.6, 0.9, "narayana")
	for i in range(80):
		b._update(1.0 / 120.0)
	var discs := b.projectiles.filter(func(d: Dictionary) -> bool: return d.get("disc", false))
	check.call(not p["alive"] and discs.size() == 14, "Narayanastra bursts into fourteen discs (%d)" % discs.size())
	check.call(b.right["narayana"] > 4.0, "the foe is marked for five seconds")

	var bow := _duel()
	bow.right["narayana"] = 5.0
	bow.bow_to_narayana(bow.right)
	var hp: float = bow.right["hp"]
	var d := _shot("left", "narayana", 0, 0, 0, 0, 11.0)
	d["disc"] = true
	bow._on_body(d, bow.right, "torso")
	check.call(bow.right["bowed"] and bow.right["hp"] == hp, "the bowed are passed over")
	check.call(not bow.can_shoot(bow.right), "…but cannot loose while bowed")
	var bh := _duel("bhagadatta")
	bh.right["narayana"] = 5.0
	var hb: float = bh.right["hp"]
	bh._on_body(d.duplicate(), bh.right, "torso")
	check.call(bh.right["hp"] == hb, "Bhagadatta is immune to the Narayanastra")

	var en := _duel()
	en.left["narayana"] = 5.0
	en.left["reload"] = 0.0
	en.shoot(en.left, -0.5, 0.7, "basic")
	check.call(en.left["enraged"], "defying it enrages the Narayanastra")
	var dm: float = en.left["hp"]
	var d2 := _shot("right", "narayana", 0, 0, 0, 0, 11.0)
	en._on_body(d2, en.left, "torso")
	check.call(is_equal_approx(dm - en.left["hp"], 22.0), "an enraged foe takes double")
	en.left["narayana"] = 0.001
	for i in range(3):
		en._update(1.0 / 120.0)
	check.call(not en.left["enraged"] and not en.left["bowed"], "the window closes and the state clears")


func run_polish() -> void:
	print("Visual polish")
	var b := _duel()
	b.left["reload"] = 0.0
	b.left["tapas"] = 100.0
	b.shoot(b.left, -0.8, 0.6, "indra")
	check.call(b.can_split_indra(b.left), "a live Indrastra can be split by hand")
	check.call(b.split_own_indra(b.left), "the player splits their own Indrastra")
	var kids := b.projectiles.filter(func(c: Dictionary) -> bool: return c.get("child", false))
	check.call(kids.size() == 10 and not b.can_split_indra(b.left), "…into ten arrows, once")
	check.call(BattleArt.medallion("agni") != null and BattleArt.medallion("brahma") == null, "painted medallions exist for the astras that have one")
	check.call(BattleArt.tex("scene-sky") != null and BattleArt.tex("horses") != null and BattleArt.tex("astras2") != null, "painted sheets load")
	check.call(BattleArt.arrow_row("naga") == 3 and BattleArt.effect_row("vayu") == 2 and BattleArt.effect_row("basic") == -1, "sheet rows match the web mapping")
	check.call(UiKit.display_font() != null, "Cinzel display font bundled")


func run_atmosphere(tree: SceneTree) -> void:
	print("Atmosphere")
	for k in ["susharma", "jayadratha", "dronacharya", "bhishma", "karna", "kumbhakarna", "indrajit", "ravana"]:
		check.call(BattleAtmosphere.MOODS.has(k), "%s has its own palette" % k)
	check.call(BattleAtmosphere.key_for("Ashvatthama") == "ashvatthama" and BattleAtmosphere.key_for("") == "default", "mood lookup by chapter name")
	var bright: float = BattleAtmosphere.MOODS["karna"]["tint"].v
	var night: float = BattleAtmosphere.MOODS["indrajit"]["tint"].v
	check.call(bright > 0.95 and night < 0.85, "solar noon is bright and Indrajit's night is dark")
	var b: Battle = load("res://scenes/Battle.tscn").instantiate()
	tree.root.add_child(b)
	var foe: Dictionary = gd.ladder[8].duplicate()  # Indrajit
	if b.rigs.is_empty():
		b.mode = "duel"
		b.foe_def = foe
		b._build_presentation()
	b.setup(7, {"mode": "duel", "warrior": "arjuna", "foe": foe})
	var at: BattleAtmosphere = b.atmosphere
	check.call(at != null and at.modulate_node != null, "atmosphere built with a CanvasModulate")
	at.set_mood("indrajit")
	check.call(at.modulate_node.color.is_equal_approx(BattleAtmosphere.MOODS["indrajit"]["tint"]), "chapter tint applied")
	check.call(at._rain.emitting and at._embers.emitting, "Indrajit rains and drifts embers")
	b.wind = 80.0
	at.update(0.05)
	check.call((at._rain.process_material as ParticleProcessMaterial).gravity.x > 50.0, "rain follows the wind")
	at.flash(0.8)
	check.call(at.thunder_flash > 0.7, "thunder flashes")
	at.update(0.2)
	check.call(at.thunder_flash < 0.7, "…and fades")
	b.add_zone(900.0, "left")
	at.update(0.05)
	check.call(at._zone_lights[0].visible and at._zone_lights[0].energy > 0.2, "burning ground casts light")
	b.left["drawing"] = true
	b.left["aim_power"] = 0.9
	at.update(0.05)
	check.call(at._bow_lights[0].visible, "a drawn bowstring glows")
	check.call(BattleArt.lit_tex("ground") is CanvasTexture, "ground tile carries a normal map")
	b.queue_free()
