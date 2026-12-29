class_name FtueV1
extends RefCounted
## ASTRA v1 — Stage 3 FTUE State Machine, Progressive Disclosure & Campaign Hub Objective.
## Mirrors src/progression/ftue.ts and shared/v1/unlock_schedule.json.

const FTUE_STEPS := [
	{"step": 1, "id": "first_duel_aim", "pillar": "duel", "headline": "The Call to Kurukshetra", "cta": "Begin First Duel"},
	{"step": 2, "id": "first_duel_counter", "pillar": "duel", "headline": "Celestial Counterplay", "cta": "Invoke & Counter"},
	{"step": 3, "id": "first_raid_deploy", "pillar": "raid", "headline": "The Enemy's Fortress", "cta": "Start First Raid"},
	{"step": 4, "id": "first_raid_hero", "pillar": "raid", "headline": "Summon Your Hero", "cta": "Deploy Hero"},
	{"step": 5, "id": "first_breach_duel", "pillar": "bridge", "headline": "Breach -> Commander Duel", "cta": "Face Commander"},
]

const TROOP_UNLOCK_CHAPTER := {
	"padati": 0,
	"dhanurdhara": 0,
	"ashvarohi": 0,
	"gaja": 0,
	"vanara": 0,
	"garuda": 4,
	"mantrika": 4,
	"mahagaja": 5,
	"setu_vanara": 6,
	"narayani": 6,
}

const SPELL_UNLOCK_CHAPTER := {
	"agneya": 0,
	"indra": 0,
	"vayavya": 1,
	"parvata": 2,
	"varuna": 3,
	"kavacha": 4,
	"sammohana": 5,
	"pratibimba": 5,
}

const CONTEXTUAL_HINTS := {
	"burning_bridge": {"title": "Burning Causeway", "text": "The wooden bridge is burning. Cast Varunastra to extinguish the flames before it collapses."},
	"peetha_turret": {"title": "Astra Turret Linked", "text": "Capture the Sankalpa Peetha shrine to silence the fortress's Divya-Astra Turrets."},
	"warded_tower": {"title": "Warded Defence", "text": "A Tapa-Stambha shields nearby towers from Astras. Hex it with Mantrikas or destroy the pillar first."},
	"mandir_heal": {"title": "Sanctum Healing", "text": "The Mandir is mending nearby defences and the Commander. Cut it down to stop the recovery."},
	"focus_intercept": {"title": "Focus Interception", "text": "Slow time with Focus and loose a counter-Astra to shatter the incoming shaft mid-flight."},
	"rally_focus": {"title": "Direct the Host", "text": "Drop a Rally flag or tap a key defence to focus-fire your deployed regiments."},
}


static func is_complete(completed_steps: Array, skipped: bool = false) -> bool:
	if skipped:
		return true
	for s in FTUE_STEPS:
		if not completed_steps.has(s["id"]):
			return false
	return true


static func next_step(completed_steps: Array, skipped: bool = false) -> Dictionary:
	if skipped:
		return {}
	for s in FTUE_STEPS:
		if not completed_steps.has(s["id"]):
			return s
	return {}


static func ftue_assists(completed_steps: Array, skipped: bool = false) -> Dictionary:
	if skipped or completed_steps.has("first_duel_counter"):
		return {"active": false, "enemyAggressionScale": 1.0, "focusWindowBonus": 0.0, "extraStartTapas": 0}
	return {"active": true, "enemyAggressionScale": 0.78, "focusWindowBonus": 0.35, "extraStartTapas": 15}


static func newly_unlocked_at_chapter(chapter: int) -> Dictionary:
	var ch := maxi(0, chapter)
	var troops: Array[String] = []
	var spells: Array[String] = []
	for k in TROOP_UNLOCK_CHAPTER.keys():
		if int(TROOP_UNLOCK_CHAPTER[k]) == ch:
			troops.append(str(k))
	for k in SPELL_UNLOCK_CHAPTER.keys():
		if int(SPELL_UNLOCK_CHAPTER[k]) == ch:
			spells.append(str(k))
	return {"chapter": ch, "troops": troops, "spells": spells}


static func next_campaign_objective(
	completed_steps: Array,
	skipped: bool,
	ladder_cleared: int,
	raid_best_stars: Array,
	daily_done: bool,
	total_chapters: int = 10,
) -> Dictionary:
	var step := next_step(completed_steps, skipped)
	if not step.is_empty():
		return {
			"kind": "ftue",
			"title": "Step %d of %d: %s" % [int(step["step"]), FTUE_STEPS.size(), str(step["headline"])],
			"targetChapter": 0,
			"ftueStepId": str(step["id"]),
			"ctaLabel": str(step["cta"]),
		}
	for ch in range(total_chapters):
		var stars := int(raid_best_stars[ch]) if ch < raid_best_stars.size() else 0
		if stars < 1:
			return {
				"kind": "raid",
				"title": "Breach Durg %d" % (ch + 1),
				"targetChapter": ch,
				"ctaLabel": "Scout Durg %d" % (ch + 1),
			}
		if ladder_cleared <= ch:
			return {
				"kind": "duel",
				"title": "Confront Commander %d" % (ch + 1),
				"targetChapter": ch,
				"ctaLabel": "Duel Chapter %d" % (ch + 1),
			}
	if not daily_done:
		return {"kind": "daily", "title": "Daily Durg Challenge", "ctaLabel": "Scout Daily Durg"}
	for ch in range(total_chapters):
		var stars := int(raid_best_stars[ch]) if ch < raid_best_stars.size() else 0
		if stars < 3:
			return {
				"kind": "mastery",
				"title": "Master Durg %d (3★)" % (ch + 1),
				"targetChapter": ch,
				"ctaLabel": "Re-Raid Durg %d" % (ch + 1),
			}
	return {"kind": "mastery", "title": "Sovereign of Kurukshetra", "ctaLabel": "Open Treasury"}
