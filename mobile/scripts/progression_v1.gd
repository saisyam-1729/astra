class_name ProgressionV1
extends RefCounted
## ASTRA v1 — Campaign Renown, Siege Consequences, and Treasury Cosmetics.
## Mirrors src/progression/renown.ts, src/progression/cosmetics.ts, and shared/v1/economy_rules.json.

const RENOWN_RANKS := [
	{"rank": 1, "title": "Padati Recruit", "minPoints": 0},
	{"rank": 2, "title": "Rathi Initiate", "minPoints": 150},
	{"rank": 3, "title": "Maharathi", "minPoints": 400},
	{"rank": 4, "title": "Atirathi", "minPoints": 750},
	{"rank": 5, "title": "Vyuha Commander", "minPoints": 1200},
	{"rank": 6, "title": "Kurukshetra Veteran", "minPoints": 1800},
	{"rank": 7, "title": "Divya Astra Master", "minPoints": 2500},
	{"rank": 8, "title": "Sovereign of Dharma", "minPoints": 3400},
]

const RENOWN_AWARDS := {
	"duelWinFirst": 100,
	"duelWinRepeat": 25,
	"raidStarFirst": 60,
	"raidReplayFlat": 15,
	"commanderDuelFirst": 140,
	"commanderDuelRepeat": 25,
	"bonusObjective": 40,
	"dailyDurg": 75,
}

const SIEGE_RULES := {
	"star2TapasBonus": 15,
	"star3TapasBonus": 25,
	"star3ChariotDamagePct": 0.15,
	"shivirDestroyedChariotPct": 0.10,
	"astraTurretOrPeethaTapasDrain": 15,
	"bonusObjectiveTapasBonus": 10,
	"maxPlayerTapasBonus": 40,
	"maxEnemyChariotDamagePct": 0.30,
}

const COSMETICS := [
	{"id": "banner_saffron_lotus", "slot": "banner", "name": "Saffron Lotus Banner", "gold": 1200, "grain": 800, "minRenownRank": 2},
	{"id": "banner_garuda_crest", "slot": "banner", "name": "Garuda Dhwaja", "gold": 2200, "grain": 1500, "minRenownRank": 4},
	{"id": "chariot_indraprastha_gold", "slot": "chariot", "name": "Indraprastha Gilded Ratha", "gold": 1800, "grain": 1200, "minRenownRank": 3},
	{"id": "chariot_lanka_obsidian", "slot": "chariot", "name": "Lanka Obsidian Ratha", "gold": 3200, "grain": 2400, "minRenownRank": 6},
	{"id": "trail_solar_ember", "slot": "trail", "name": "Surya Ember Trail", "gold": 1500, "grain": 1000, "minRenownRank": 3},
	{"id": "trail_celestial_cyan", "slot": "trail", "name": "Akasha Starlight Trail", "gold": 2800, "grain": 2000, "minRenownRank": 5},
	{"id": "title_durg_breaker", "slot": "title", "name": "Durg-Bhedi", "gold": 2000, "grain": 1600, "minRenownRank": 4},
	{"id": "title_chakravartin", "slot": "title", "name": "Chakravartin", "gold": 4500, "grain": 3500, "minRenownRank": 7},
]


static func renown_rank_for(points: int) -> Dictionary:
	var pts := maxi(0, points)
	var idx := 0
	for i in range(RENOWN_RANKS.size()):
		if pts >= int(RENOWN_RANKS[i]["minPoints"]):
			idx = i
	var cur: Dictionary = RENOWN_RANKS[idx]
	var has_next := idx + 1 < RENOWN_RANKS.size()
	var next_min: Variant = int(RENOWN_RANKS[idx + 1]["minPoints"]) if has_next else null
	var progress := 1.0
	if has_next:
		progress = clampf(float(pts - int(cur["minPoints"])) / float(maxi(1, int(next_min) - int(cur["minPoints"]))), 0.0, 1.0)
	return {
		"rank": int(cur["rank"]),
		"title": str(cur["title"]),
		"points": pts,
		"minPoints": int(cur["minPoints"]),
		"nextMinPoints": next_min,
		"progress": progress,
	}


static func calculate_renown_award(source: String, first_time: bool = true, new_stars: int = 0) -> int:
	match source:
		"duel_win":
			return int(RENOWN_AWARDS["duelWinFirst"]) if first_time else int(RENOWN_AWARDS["duelWinRepeat"])
		"raid_stars":
			var gained := clampi(new_stars, 0, 3)
			return gained * int(RENOWN_AWARDS["raidStarFirst"]) if gained > 0 else int(RENOWN_AWARDS["raidReplayFlat"])
		"commander_duel":
			return int(RENOWN_AWARDS["commanderDuelFirst"]) if first_time else int(RENOWN_AWARDS["commanderDuelRepeat"])
		"bonus_objective":
			return int(RENOWN_AWARDS["bonusObjective"]) if first_time else 0
		"daily_durg":
			return int(RENOWN_AWARDS["dailyDurg"]) if first_time else 0
	return 0


static func compute_siege_consequences(
	stars: int,
	shivir_destroyed: bool = false,
	peetha_or_turret_neutralized: bool = false,
	bonus_objective_completed: bool = false,
) -> Dictionary:
	var st := clampi(stars, 0, 3)
	var player_tapas := 0
	var chariot_pct := 0.0
	var enemy_drain := 0
	var lines: Array[String] = []
	if st >= 3:
		player_tapas += int(SIEGE_RULES["star3TapasBonus"])
		chariot_pct += float(SIEGE_RULES["star3ChariotDamagePct"])
		lines.append("3★ Total Rout: +25 starting Tapas & -15% enemy chariot HP")
	elif st == 2:
		player_tapas += int(SIEGE_RULES["star2TapasBonus"])
		lines.append("2★ Siege Momentum: +15 starting Tapas")
	elif st == 1:
		lines.append("1★ Breach: Direct 1v1 showdown on standard terms")
	if shivir_destroyed:
		chariot_pct += float(SIEGE_RULES["shivirDestroyedChariotPct"])
		lines.append("Sena Shivir razed: -10% enemy chariot HP")
	if peetha_or_turret_neutralized:
		enemy_drain += int(SIEGE_RULES["astraTurretOrPeethaTapasDrain"])
		lines.append("Astra Turret silenced: -15 enemy starting Tapas")
	if bonus_objective_completed:
		player_tapas += int(SIEGE_RULES["bonusObjectiveTapasBonus"])
		lines.append("Bonus Objective met: +10 starting Tapas")
	return {
		"playerTapasBonus": mini(int(SIEGE_RULES["maxPlayerTapasBonus"]), player_tapas),
		"enemyChariotDamagePct": minf(float(SIEGE_RULES["maxEnemyChariotDamagePct"]), chariot_pct),
		"enemyTapasDrain": enemy_drain,
		"summaryLines": lines,
	}
