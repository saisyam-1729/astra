class_name RaidUnitMotion
extends RefCounted
## Raid unit motion: a visual-only animation layer for troops, the deployed hero and the fortress commander.
## Port of src/raid/unitMotion.ts with identical numbers. It reads the battle and never writes to it, draws
## nothing, and uses no randomness (variation is hashed from ids).
##
## Use one RaidUnitMotion.Tracker per raid view:
##   update(dt, battle, events, reduced)   once per rendered frame, after the sim steps, with the scaled view dt.
##   troop_pose(t) / commander_pose(c)     this frame's pose. The Dictionary is reused: read it, don't keep or edit it.
##   corpses()                             fall/fade records for units that died; place them with corpse_pose(ghost).
##   reset()                               forget everything (also happens when the battle object changes).
##
## With the layer switched off the renderer must run its existing code: NEUTRAL_POSE has no walk bob or swing.
##
## Pose keys (lengths are fractions of the unit's height; neutral is 0, or 1 for squash and alpha):
##   state, stateTime   see STATES
##   bob (up), lean (radians, toward facing), roll, squashX, squashY, offsetX (toward facing)
##   swing              weapon arm angle: -1.7 wound up, 0.9 at contact
##   strike             the same attack as a plain curve: -1 wound up, +1 contact (overshoots to 1.15)
##   draw               bow draw or staff charge, 0..1
##   shieldBrace, stride (leg phase), wing (-1 down, +1 up), secondary (sway phase), swayAmp
##   impact             1 at contact, then fades
##   struck             true for exactly one update per blow
##   flash, alpha

const MAX_CORPSES: int = 48
## Body movement is scaled by this under reduced motion.
const REDUCED_MOTION_SCALE: float = 0.35

const STATES: Array[String] = ["spawn", "idle", "walk", "attack", "hit", "stunned", "rooted", "slowed", "ability", "dead"]

const NEUTRAL_POSE := {
	"state": "idle", "stateTime": 0.0, "bob": 0.0, "lean": 0.0, "roll": 0.0, "squashX": 1.0, "squashY": 1.0,
	"offsetX": 0.0, "swing": 0.0, "strike": 0.0, "draw": 0.0, "shieldBrace": 0.0, "stride": 0.0, "wing": 0.0,
	"secondary": 0.0, "swayAmp": 0.0, "impact": 0.0, "struck": false, "flash": 0.0, "alpha": 1.0,
}

## Per-unit choreography. `time` holds the seconds of each attack phase; contact is the moment the sim deals the blow.
## leanBack/stepBack apply at full wind-up, leanFwd/stepFwd at contact. `flinch` is how far a hit throws the unit.
const CHOREO := {
	"padati": {
		"family": "melee", "time": {"windup": 0.2, "hold": 0.05, "strike": 0.07, "follow": 0.08, "recover": 0.24},
		"leanBack": 0.13, "leanFwd": 0.28, "stepBack": 0.05, "stepFwd": 0.16, "crouch": 0.05, "brace": 0.8,
		"walkBob": 0.09, "walkLean": 0.08, "walkPitch": 0.03, "walkRoll": 0.05,
		"flinch": 1.0, "impact": 0.12, "landing": 0.18, "corpseLife": 0.9, "topple": 1.5,
	},
	"dhanurdhara": {
		"family": "bow", "time": {"windup": 0.42, "hold": 0.14, "strike": 0.0, "follow": 0.06, "recover": 0.22},
		"leanBack": 0.09, "leanFwd": 0.05, "stepBack": 0.06, "stepFwd": 0.0, "crouch": 0.03, "brace": 0.0,
		"walkBob": 0.09, "walkLean": 0.08, "walkPitch": 0.03, "walkRoll": 0.05,
		"flinch": 1.1, "impact": 0.09, "landing": 0.18, "corpseLife": 0.9, "topple": 1.5,
	},
	"ashvarohi": {
		"family": "melee", "time": {"windup": 0.18, "hold": 0.03, "strike": 0.07, "follow": 0.07, "recover": 0.26},
		"leanBack": 0.24, "leanFwd": 0.2, "stepBack": 0.08, "stepFwd": 0.24, "crouch": 0.03, "brace": 0.0,
		"walkBob": 0.1, "walkLean": 0.05, "walkPitch": 0.11, "walkRoll": 0.02,
		"flinch": 0.7, "impact": 0.14, "landing": 0.22, "corpseLife": 1.0, "topple": 1.4,
	},
	# No raid troop has this id today: the mounted unit is `ashvarohi`, and `ratha` moves exactly like it.
	"ratha": {
		"family": "melee", "time": {"windup": 0.18, "hold": 0.03, "strike": 0.07, "follow": 0.07, "recover": 0.26},
		"leanBack": 0.24, "leanFwd": 0.2, "stepBack": 0.08, "stepFwd": 0.24, "crouch": 0.03, "brace": 0.0,
		"walkBob": 0.1, "walkLean": 0.05, "walkPitch": 0.11, "walkRoll": 0.02,
		"flinch": 0.7, "impact": 0.14, "landing": 0.22, "corpseLife": 1.0, "topple": 1.4,
	},
	"gaja": {
		"family": "melee", "time": {"windup": 0.5, "hold": 0.1, "strike": 0.12, "follow": 0.14, "recover": 0.5},
		"leanBack": 0.14, "leanFwd": 0.2, "stepBack": 0.07, "stepFwd": 0.14, "crouch": 0.05, "brace": 0.0,
		"walkBob": 0.05, "walkLean": 0.03, "walkPitch": 0.035, "walkRoll": 0.05,
		"flinch": 0.3, "impact": 0.24, "landing": 0.24, "corpseLife": 1.3, "topple": 1.25,
	},
	"vanara": {
		"family": "leap", "time": {"windup": 0.13, "hold": 0.03, "strike": 0.14, "follow": 0.06, "recover": 0.2},
		"leanBack": 0.1, "leanFwd": 0.45, "stepBack": 0.05, "stepFwd": 0.5, "crouch": 0.2, "brace": 0.0,
		"walkBob": 0.22, "walkLean": 0.12, "walkPitch": 0.08, "walkRoll": 0.03,
		"flinch": 1.2, "impact": 0.12, "landing": 0.18, "corpseLife": 0.8, "topple": 4.4,
	},
	"garuda": {
		"family": "flyer", "time": {"windup": 0.28, "hold": 0.04, "strike": 0.12, "follow": 0.08, "recover": 0.32},
		"leanBack": 0.22, "leanFwd": 0.55, "stepBack": 0.1, "stepFwd": 0.3, "crouch": 0.0, "brace": 0.0,
		"walkBob": 0.0, "walkLean": 0.12, "walkPitch": 0.0, "walkRoll": 0.06,
		"flinch": 0.9, "impact": 0.12, "landing": 0.0, "corpseLife": 1.1, "topple": 1.9,
	},
	"mahagaja": {
		"family": "melee", "time": {"windup": 0.6, "hold": 0.14, "strike": 0.13, "follow": 0.16, "recover": 0.58},
		"leanBack": 0.18, "leanFwd": 0.24, "stepBack": 0.09, "stepFwd": 0.16, "crouch": 0.07, "brace": 0.0,
		"walkBob": 0.04, "walkLean": 0.03, "walkPitch": 0.035, "walkRoll": 0.05,
		"flinch": 0.2, "impact": 0.32, "landing": 0.28, "corpseLife": 1.4, "topple": 1.25,
	},
	"mantrika": {
		"family": "caster", "time": {"windup": 0.6, "hold": 0.12, "strike": 0.08, "follow": 0.1, "recover": 0.34},
		"leanBack": 0.12, "leanFwd": 0.2, "stepBack": 0.03, "stepFwd": 0.06, "crouch": 0.0, "brace": 0.0,
		"walkBob": 0.05, "walkLean": 0.08, "walkPitch": 0.03, "walkRoll": 0.02,
		"flinch": 1.1, "impact": 0.14, "landing": 0.18, "corpseLife": 0.9, "topple": 1.5,
	},
	"narayani": {
		"family": "melee", "time": {"windup": 0.18, "hold": 0.06, "strike": 0.07, "follow": 0.07, "recover": 0.24},
		"leanBack": 0.08, "leanFwd": 0.2, "stepBack": 0.06, "stepFwd": 0.2, "crouch": 0.04, "brace": 1.0,
		"walkBob": 0.06, "walkLean": 0.04, "walkPitch": 0.03, "walkRoll": 0.02,
		"flinch": 0.55, "impact": 0.13, "landing": 0.18, "corpseLife": 0.9, "topple": 1.5,
	},
	"setu_vanara": {
		"family": "melee", "time": {"windup": 0.2, "hold": 0.04, "strike": 0.08, "follow": 0.07, "recover": 0.26},
		"leanBack": 0.12, "leanFwd": 0.26, "stepBack": 0.04, "stepFwd": 0.13, "crouch": 0.06, "brace": 0.0,
		"walkBob": 0.14, "walkLean": 0.1, "walkPitch": 0.05, "walkRoll": 0.04,
		"flinch": 1.1, "impact": 0.13, "landing": 0.18, "corpseLife": 0.9, "topple": 1.5,
	},
	# Heroes and commanders, by fighting style: see choreo_for().
	"champion_blade": {
		"family": "melee", "time": {"windup": 0.2, "hold": 0.06, "strike": 0.06, "follow": 0.09, "recover": 0.26},
		"leanBack": 0.17, "leanFwd": 0.34, "stepBack": 0.07, "stepFwd": 0.22, "crouch": 0.06, "brace": 0.6,
		"walkBob": 0.09, "walkLean": 0.08, "walkPitch": 0.03, "walkRoll": 0.05,
		"flinch": 0.5, "impact": 0.16, "landing": 0.18, "corpseLife": 1.2, "topple": 1.5,
	},
	"champion_bow": {
		"family": "bow", "time": {"windup": 0.4, "hold": 0.12, "strike": 0.0, "follow": 0.05, "recover": 0.22},
		"leanBack": 0.12, "leanFwd": 0.07, "stepBack": 0.08, "stepFwd": 0.0, "crouch": 0.03, "brace": 0.0,
		"walkBob": 0.09, "walkLean": 0.08, "walkPitch": 0.03, "walkRoll": 0.05,
		"flinch": 0.5, "impact": 0.1, "landing": 0.18, "corpseLife": 1.2, "topple": 1.5,
	},
	"champion_giant": {
		"family": "melee", "time": {"windup": 0.42, "hold": 0.09, "strike": 0.11, "follow": 0.12, "recover": 0.4},
		"leanBack": 0.22, "leanFwd": 0.32, "stepBack": 0.08, "stepFwd": 0.16, "crouch": 0.07, "brace": 0.0,
		"walkBob": 0.05, "walkLean": 0.03, "walkPitch": 0.035, "walkRoll": 0.05,
		"flinch": 0.28, "impact": 0.28, "landing": 0.24, "corpseLife": 1.3, "topple": 1.25,
	},
}

## Seconds between a Setu-Vanara's mallet blows while it builds: three to a causeway. Visual only.
const BUILD_HAMMER_SECONDS: float = 0.4
## Seconds each ability move holds the body.
const ABILITY_SECONDS := {"volley": 0.95, "slam": 0.95, "roar": 0.9, "raise": 0.8}

const FLINCH_OMEGA := 22.0
const FLINCH_ZETA := 0.55
const FLINCH_REST := 0.12
const HIT_SHOWN := 0.18
const CMD_SEED := 104729

static var enabled: bool = true
static var reduced_motion: bool = false

static var _flinch_damped: float = FLINCH_OMEGA * sqrt(1.0 - FLINCH_ZETA * FLINCH_ZETA)
## Starting speed that makes a flinch from rest peak at 1.
static var _flinch_kick: float = FLINCH_OMEGA * exp((FLINCH_ZETA / sqrt(1.0 - FLINCH_ZETA * FLINCH_ZETA)) * acos(FLINCH_ZETA))


# --- A/B flag -----------------------------------------------------------------------------------------

## ASTRA_RAID_MOTION=0/false or 1/true in the environment overrides `enabled`.
static func is_enabled() -> bool:
	match OS.get_environment("ASTRA_RAID_MOTION").to_lower():
		"0", "false":
			return false
		"1", "true":
			return true
	return enabled


static func set_enabled(v: bool) -> void:
	enabled = v


# --- Small pure curves --------------------------------------------------------------------------------

## A fresh, editable neutral pose. NEUTRAL_POSE is the shared read-only one.
static func neutral_pose() -> Dictionary:
	return NEUTRAL_POSE.duplicate()


static func clamp01(v: float) -> float:
	return clampf(v, 0.0, 1.0)


static func smooth01(v: float) -> float:
	var t := clampf(v, 0.0, 1.0)
	return t * t * (3.0 - 2.0 * t)


## Frame-rate independent ease toward a target; `tau` is the time to close about 63% of the gap.
static func approach(cur: float, target: float, dt: float, tau: float) -> float:
	return target + (cur - target) * exp(-dt / tau)


## Low 32 bits of a product of two unsigned 32-bit values (Math.imul), split so it never overflows 64 bits.
static func _imul(a: int, b: int) -> int:
	return ((a & 0xffff) * b + ((((a >> 16) * b) & 0xffff) << 16)) & 0xffffffff


## 0..1 from an integer id, bit for bit the hash01(n) of unitMotion.ts. Neighbouring ids land far apart.
static func hash_id(n: int) -> float:
	var h := _imul((n & 0xffffffff) ^ 0x9e3779b9, 0x85ebca6b)
	h = _imul(h ^ (h >> 13), 0xc2b2ae35)
	return float(h ^ (h >> 16)) / 4294967296.0


## 0..1 from a string key. A decimal integer key gives the web value for that id: hash01("7") is hash01(7) there.
## Any other key is folded to 32 bits (FNV-1a) first.
static func hash01(key: String) -> float:
	if key.is_valid_int():
		return hash_id(key.to_int())
	var h := 0x811c9dc5
	for byte in key.to_utf8_buffer():
		h = _imul(h ^ byte, 0x01000193)
	return hash_id(h)


## Shrinks the timing when a unit's interval is too short for it.
static func fit_timing(t: Dictionary, interval: float) -> float:
	var total: float = t["windup"] + t["hold"] + t["strike"] + t["follow"] + t["recover"]
	return minf(1.0, (interval * 0.96) / total)


## The melee curve: 0 at rest, -1 wound up, +1 at contact, a small overshoot, then back to 0.
## `to_blow` is the time left until the next blow, `since` the time since the last one.
static func attack_curve(t: Dictionary, scale: float, to_blow: float, since: float) -> float:
	var s: float = t["strike"] * scale
	var h: float = t["hold"] * scale
	var w: float = t["windup"] * scale
	if to_blow <= s:
		var u := clamp01(1.0 - to_blow / s) if s > 0.0 else 1.0
		return -1.0 + 2.0 * u * u
	if to_blow <= s + h:
		return -1.0
	var f: float = t["follow"] * scale
	var recover: float = t["recover"] * scale
	var post := 1.0 + 0.15 * sin(PI * since / f) if since < f else 1.0 - smooth01((since - f) / recover)
	var wind := smooth01(1.0 - (to_blow - s - h) / w)
	return post * (1.0 - wind) - wind


## Bow draw or staff charge: ramps up, holds full, and snaps to 0 just after the release.
static func draw_curve(t: Dictionary, scale: float, to_blow: float, since: float) -> float:
	var held: float = (t["hold"] + t["strike"]) * scale
	var windup: float = t["windup"] * scale
	return maxf(smooth01(1.0 - (to_blow - held) / windup), clamp01(1.0 - since / 0.05))


## Kick after a release: 0 at the release, 1 shortly after, then back to 0.
static func recoil_curve(since: float, peak: float, settle: float) -> float:
	if since < 0.0:
		return 0.0
	return sin((since / peak) * (PI / 2.0)) if since < peak else 1.0 - smooth01((since - peak) / settle)


## Touchdown squash after the 0.35 s landing drop: 0..1..0 between 0.35 s and 0.5 s.
static func landing_squash(spawn_t: float) -> float:
	return 0.0 if spawn_t <= 0.35 or spawn_t >= 0.5 else sin(((spawn_t - 0.35) / 0.15) * PI)


## Exact step of the damped flinch spring, so any split of the same time gives the same result.
static func step_spring(s: Spring, dt: float) -> void:
	if dt <= 0.0:
		return
	var a := FLINCH_ZETA * FLINCH_OMEGA
	var e := exp(-a * dt)
	var c := cos(_flinch_damped * dt)
	var n := sin(_flinch_damped * dt)
	var b := (s.v + a * s.x) / _flinch_damped
	var x := e * (s.x * c + b * n)
	s.v = e * (_flinch_damped * (b * c - s.x * n)) - a * x
	s.x = x


# --- Choreography lookups -----------------------------------------------------------------------------

## Choreography for a troop id, "hero" or "commander". Champions go by style: "blade", "bow" or "giant".
static func choreo_for(kind: String, style: String = "") -> Dictionary:
	if kind != "hero" and kind != "commander":
		return CHOREO[kind]
	return CHOREO["champion_bow" if style == "bow" else ("champion_giant" if style == "giant" else "champion_blade")]


## The body move for a hero's ability. Bow heroes loose shafts, blades swing wide, giants slam.
static func ability_move_for(ability: String, style: String) -> String:
	match ability:
		"quake":
			return "slam"
		"volley", "cloak":
			return "volley"
		"wrath":
			return "roar" if style == "giant" else "slam"
	return "raise"


## The body move for a commander's ability.
static func commander_move_for(ability: String) -> String:
	return "slam" if ability == "quake" else ("volley" if ability == "volley" else "roar")


## The ability move at `age` seconds: strike, draw, lift and impact.
static func ability_curve(move: String, age: float) -> Dictionary:
	var strike := 0.0
	var draw := 0.0
	var lift := 0.0
	var impact := 0.0
	if age >= 0.0 and age < float(ABILITY_SECONDS[move]):
		if move == "volley":
			# Three quick draws, each loosed at the end of its third.
			var shot := minf(2.0, floorf(age / 0.25))
			var u := (age - shot * 0.25) / 0.25
			draw = 0.0 if u > 1.0 else (smooth01(u / 0.8) if u < 0.8 else clamp01((1.0 - u) / 0.2))
			lift = 0.3 * smooth01(age / 0.08) * (1.0 - smooth01((age - 0.75) / 0.2))
			impact = clamp01(1.0 - (u - 0.8) / 0.4) if u > 0.8 else 0.0
		elif move == "slam":
			# The sim lands the damage as the ability fires, so the overhead slam is quick and the settle is long.
			if age < 0.14:
				strike = -smooth01(age / 0.14)
			elif age < 0.24:
				var v := (age - 0.14) / 0.1
				strike = -1.0 + 2.0 * v * v
			else:
				strike = 1.0 - smooth01((age - 0.32) / 0.6)
			lift = 0.8 * sin((age / 0.24) * PI) if age < 0.24 else 0.0
			impact = 0.0 if age < 0.24 else clamp01(1.0 - (age - 0.24) / 0.34)
		else:
			var roar := move == "roar"
			var held := smooth01(age / 0.16) * (1.0 - smooth01((age - 0.45) / 0.35))
			strike = -held * (1.0 if roar else 0.75)
			lift = held * (1.0 if roar else 0.6)
			impact = held * 0.6 if roar else 0.0
	return {"strike": strike, "draw": draw, "lift": lift, "impact": impact}


# --- Per-unit stepping --------------------------------------------------------------------------------

class Spring extends RefCounted:
	var x := 0.0
	var v := 0.0


## What the solver reads about one unit this frame.
class UnitInput extends RefCounted:
	## Stable visual key: "t:<id>", "hero:<id>" or "cmd".
	var key := ""
	## Troop id, "hero" or "commander".
	var kind := "padati"
	var style := ""
	var walk_phase := 0.0
	var since_blow := 9.0
	var cd := 9.0
	var interval := 1.0
	var attacking := false
	var hp := 0.0
	var hit_flash := 0.0
	var spawn_t := 9.0
	var flying := false
	var banner_boosted := false
	var stun := false
	var root := false
	var slow := false
	var cloaked := false
	var raging := false
	## Move to play while `ability_age` is inside its length.
	var ability_move := "raise"
	## Seconds since the ability was used; INF when it never was.
	var ability_age := INF

	func _init(p_key: String = "", p_kind: String = "padati", p_style: String = "") -> void:
		key = p_key
		kind = p_kind
		style = p_style


## Visual timers the layer keeps for one unit.
class Memory extends RefCounted:
	var hash_seed := 0.0
	## Seconds this unit's attack is shown late, so a squad does not strike as one. At most 0.04.
	var delay := 0.0
	var started := false
	var last_hp := 0.0
	var last_flash := 0.0
	var last_phase := 0.0
	var last_since := 0.0
	## Seconds since the walk phase last moved.
	var still := 9.0
	var since_hit := 9.0
	var blow_pending := false
	var attack_w := 0.0
	var move_w := 0.0
	var stun_w := 0.0
	var root_w := 0.0
	var slow_w := 0.0
	var banner_w := 0.0
	var rage_w := 0.0
	var cloak_w := 0.0
	var flinch := Spring.new()
	var pose: Dictionary = RaidUnitMotion.neutral_pose()

	func _init(id: int, kind: String) -> void:
		hash_seed = RaidUnitMotion.hash_id(id)
		# Champions stay exact, and a Vanara dies on its blow, so a late strike would never be seen.
		if kind != "hero" and kind != "commander" and kind != "vanara":
			delay = RaidUnitMotion.hash_id(id + 7919) * 0.04


## Advances one unit's visual timers by `dt` and writes its pose. Reads only `u` and `mem`; `calm` scales body
## movement. The returned Dictionary is `mem.pose`, reused every step.
static func step_unit_motion(mem: Memory, u: UnitInput, dt: float, time: float, calm: float) -> Dictionary:
	var p := mem.pose
	var ch := choreo_for(u.kind, u.style)
	var timing: Dictionary = ch["time"]
	var family: String = ch["family"]
	var landed := u.spawn_t >= 0.35

	# Hits. The sim only shows a decaying flash, and a rendered frame may hold no sim step at all, so look for a
	# rise, or for health lost while the flash did not fall.
	var first := not mem.started
	var flash_rose := u.hit_flash > mem.last_flash + 1e-6
	var hurt := u.hp < mem.last_hp - 1e-6 and u.hit_flash > 0.0 and u.hit_flash >= mem.last_flash - 1e-6
	mem.since_hit += dt
	if not first and (flash_rose or hurt) and mem.since_hit >= FLINCH_REST:
		# The flash fades at 5 per second, which tells how long ago inside this frame the hit fell.
		var age := minf(dt, maxf(0.0, ((1.0 if u.hit_flash > 0.5 else 0.5) - u.hit_flash) / 5.0))
		step_spring(mem.flinch, dt - age)
		mem.flinch.v = minf(_flinch_kick, mem.flinch.v + _flinch_kick)
		step_spring(mem.flinch, age)
		mem.since_hit = age
	else:
		step_spring(mem.flinch, dt)

	# Walking: the phase only advances while the unit really moves. Allow for frames without a sim step.
	mem.still = 0.0 if not first and u.walk_phase != mem.last_phase else mem.still + dt
	var moving := landed and not u.attacking and (u.flying or mem.still < 0.08)

	# One strike per blow, shown `delay` late.
	if not first and u.since_blow < mem.last_since:
		mem.blow_pending = true
	var since := u.since_blow - mem.delay
	var struck := mem.blow_pending and since >= 0.0
	if struck:
		mem.blow_pending = false
	var to_blow := -since if since < 0.0 else u.cd + mem.delay
	var shown_since := maxf(0.0, since)

	mem.started = true
	mem.last_hp = u.hp
	mem.last_flash = u.hit_flash
	mem.last_phase = u.walk_phase
	mem.last_since = u.since_blow

	mem.attack_w = approach(mem.attack_w, 1.0 if u.attacking and landed else 0.0, dt, 0.035 if u.attacking else 0.06)
	mem.move_w = approach(mem.move_w, 1.0 if moving else 0.0, dt, 0.045)
	mem.stun_w = approach(mem.stun_w, 1.0 if u.stun else 0.0, dt, 0.06)
	mem.root_w = approach(mem.root_w, 1.0 if u.root else 0.0, dt, 0.06)
	mem.slow_w = approach(mem.slow_w, 1.0 if u.slow else 0.0, dt, 0.06)
	mem.banner_w = approach(mem.banner_w, 1.0 if u.banner_boosted else 0.0, dt, 0.12)
	mem.rage_w = approach(mem.rage_w, 1.0 if u.raging else 0.0, dt, 0.12)
	mem.cloak_w = approach(mem.cloak_w, 1.0 if u.cloaked else 0.0, dt, 0.08)

	var seed_angle := mem.hash_seed * TAU
	var scale := fit_timing(timing, u.interval)
	var bow := family == "bow"
	var charged := bow or family == "caster"

	var strike := 0.0
	var kick := 0.0
	if bow:
		kick = recoil_curve(since, 0.04, float(timing["recover"]) * scale) * mem.attack_w
	else:
		strike = attack_curve(timing, scale, to_blow, shown_since) * mem.attack_w
	var draw := 0.0
	if charged:
		# Archers carry the bow a fifth drawn on the march, as today's art does.
		draw = maxf(draw_curve(timing, scale, to_blow, shown_since) * mem.attack_w, 0.2 * mem.move_w if bow else 0.0)
	var impact := clamp01(1.0 - since / float(ch["impact"])) if since >= 0.0 else 0.0
	var lift := 0.0

	# An ability takes the body over, easing in and out of whatever it was doing.
	var ability_len: float = ABILITY_SECONDS[u.ability_move]
	var casting := u.ability_age >= 0.0 and u.ability_age < ability_len
	if casting:
		var a := ability_curve(u.ability_move, u.ability_age)
		var w := smooth01(u.ability_age / 0.06) * (1.0 - smooth01((u.ability_age - ability_len + 0.2) / 0.2))
		strike += (float(a["strike"]) - strike) * w
		draw += (float(a["draw"]) - draw) * w
		kick *= 1.0 - w
		lift = float(a["lift"]) * w
		impact = maxf(impact, float(a["impact"]))

	var wound := maxf(0.0, -strike)
	var thrown := maxf(0.0, strike)
	var stride := u.walk_phase + seed_angle
	var stride_sin := sin(stride)
	var move := mem.move_w * (1.0 - 0.6 * mem.root_w) * (1.0 - 0.35 * mem.slow_w)
	var idle := (1.0 - mem.move_w) * (1.0 - mem.attack_w)
	var flinch := mem.flinch.x * float(ch["flinch"])
	var lean_back: float = ch["leanBack"]
	var lean_fwd: float = ch["leanFwd"]
	var step_back: float = ch["stepBack"]

	var bob := absf(stride_sin) * float(ch["walkBob"]) * move + 0.06 * lift + 0.03 * mem.banner_w
	var lean := float(ch["walkLean"]) * mem.move_w + stride_sin * float(ch["walkPitch"]) * move - lean_back * wound + lean_fwd * thrown
	var offset_x := -step_back * wound + float(ch["stepFwd"]) * thrown
	var roll := stride_sin * float(ch["walkRoll"]) * move
	var squash := 0.06 * cos(stride * 2.0) * move
	squash -= float(ch["crouch"]) * (wound + 0.8 * impact * mem.attack_w)
	squash -= float(ch["landing"]) * landing_squash(u.spawn_t)
	# Breathing; mystics float instead.
	squash += 0.018 * sin(time * 2.1 + seed_angle) * idle

	if bow:
		lean -= lean_back * draw + lean_fwd * kick
		offset_x -= step_back * kick
	elif charged:
		bob += (0.03 + 0.03 * sin(time * 1.9 + seed_angle)) * (1.0 - mem.move_w) + 0.05 * draw
	if family == "leap":
		# Off the ground for the strike itself, landing on the wall as the blow falls.
		var strike_len := float(timing["strike"]) * scale
		if to_blow < strike_len:
			bob += 0.55 * sin((1.0 - to_blow / strike_len) * PI) * mem.attack_w
	var wing := 0.0
	if family == "flyer":
		var flap := sin(time * 9.0 + seed_angle)
		var fold := clamp01(thrown)
		wing = flap * (0.55 + 0.45 * mem.move_w) * (1.0 - fold) - 0.7 * fold
		bob += 0.07 * sin(time * 2.4 + seed_angle) - 0.03 * flap + 0.16 * wound - 0.4 * thrown

	lean += 0.09 * mem.rage_w - 0.04 * mem.banner_w - 0.05 * mem.stun_w + 0.07 * mem.root_w * (1.0 - mem.attack_w)
	lean -= 0.1 * lift + 0.24 * flinch
	offset_x -= 0.12 * flinch
	squash -= 0.07 * flinch - 0.05 * lift
	roll += 0.08 * sin(time * 13.0 + seed_angle) * mem.stun_w

	var state := "idle"
	if u.spawn_t < 0.35 or (u.spawn_t < 0.5 and not u.attacking):
		state = "spawn"
	elif casting:
		state = "ability"
	elif mem.since_hit < HIT_SHOWN:
		state = "hit"
	elif u.attacking:
		state = "attack"
	elif u.stun:
		state = "stunned"
	elif u.root:
		state = "rooted"
	elif u.slow:
		state = "slowed"
	elif moving:
		state = "walk"

	p["stateTime"] = float(p["stateTime"]) + dt if state == p["state"] else 0.0
	p["state"] = state
	p["bob"] = bob * calm
	p["lean"] = lean * calm
	p["roll"] = roll * calm
	p["offsetX"] = offset_x * calm
	p["squashY"] = 1.0 + squash * calm
	p["squashX"] = 1.0 - squash * calm
	p["swayAmp"] = calm * (0.45 + 0.35 * mem.move_w + 0.35 * mem.attack_w)
	# Weapons, draw and wings keep their full range under reduced motion: they are what tells the states apart.
	p["strike"] = strike
	p["swing"] = strike * (1.7 if strike < 0.0 else 0.9)
	p["draw"] = clamp01(draw)
	p["shieldBrace"] = float(ch["brace"]) * mem.attack_w * (1.0 - 0.35 * thrown)
	p["stride"] = stride
	p["wing"] = wing
	p["secondary"] = time * 3.2 + seed_angle
	p["impact"] = impact
	p["struck"] = struck
	p["flash"] = u.hit_flash
	p["alpha"] = 1.0 - 0.5 * mem.cloak_w
	return p


# --- Sprite cache buckets -----------------------------------------------------------------------------
# Only these four channels belong in the cached-sprite key (docs/raid-unit-motion-review.md, section 7). Apply bob,
# lean, roll, offsetX, squash, alpha and impact when the cached sprite is stamped.

## 9 buckets, -4 (wound up) .. 0 (rest) .. +4 (contact). The review doc writes this as round(strike * 4) + 4 with 0
## for rest, but then rest and full wind-up would share key 0; leaving out the + 4 keeps all nine distinct.
static func strike_bucket(strike: float) -> int:
	if absf(strike) < 0.08:
		return 0
	return clampi(int(round(strike * 4.0)), -4, 4)


## 6 buckets, 0..5. Only Dhanurdhara and Mantrika draw or charge.
static func draw_bucket(draw: float, tid: String) -> int:
	if tid != "dhanurdhara" and tid != "mantrika":
		return 0
	return clampi(int(round(draw * 5.0)), 0, 5)


## 1 when the shield is drawn in front of the torso. Only Padati, Narayani and blade champions carry one.
static func brace_bucket(brace: float, tid: String, style: String = "") -> int:
	return 1 if brace > 0.15 and (tid == "padati" or tid == "narayani" or style == "blade") else 0


## 7 buckets, -3 (down) .. +3 (up). Only Garuda has wings.
static func wing_bucket(wing: float, tid: String) -> int:
	return clampi(int(round(wing * 3.0)), -3, 3) if tid == "garuda" else 0


# --- Corpses ------------------------------------------------------------------------------------------

## Where a ghost is in its fall:
##   topple  radians fallen over, away from the way the unit faced
##   slide   tiles slid back from the killing blow
##   drop    0 = still at flying height, 1 = on the ground (always 1 for ground units)
##   sink    share of the body sunk into the ground
##   alpha
## Reduced motion takes out the slide and the tumble, not the fall itself. `calm` below 0 means: whatever the
## tracker last ran with, or the `reduced_motion` flag for a ghost no tracker has touched.
static func corpse_pose(ghost: Dictionary, calm: float = -1.0) -> Dictionary:
	if calm < 0.0:
		calm = ghost.get("calm", REDUCED_MOTION_SCALE if reduced_motion else 1.0)
	var ch := choreo_for(str(ghost["kind"]), str(ghost.get("style", "")))
	var age: float = ghost["age"]
	var life: float = maxf(0.001, float(ghost["life"]))
	var full_topple: float = ch["topple"]
	# Flyers fall out of the sky first; everything topples faster as it goes.
	var drop_t := 0.4 if ghost["flying"] else 0.0
	var fall_t := 0.5 if float(ch["corpseLife"]) > 1.25 else 0.34
	var u := clamp01(age / maxf(fall_t, drop_t))
	var settle := 0.06 * sin((age - fall_t) * 22.0) * exp(-(age - fall_t) * 12.0) if age > fall_t else 0.0
	var turn := full_topple * (0.9 + 0.2 * float(ghost["seed"]))
	if full_topple > PI:
		turn = PI / 2.0 if calm < 1.0 else full_topple
	var fade := smooth01((age / life - 0.55) / 0.45)
	var drop := clamp01(age / drop_t) if drop_t > 0.0 else 1.0
	return {
		"topple": turn * u * u + settle * calm,
		"slide": 0.28 * float(ch["flinch"]) * calm * (1.0 - (1.0 - u) * (1.0 - u)),
		"drop": drop * drop,
		"sink": fade * 0.5,
		"alpha": 1.0 - fade,
	}


# --- Tracker ------------------------------------------------------------------------------------------

class UnitRecord extends RefCounted:
	## The sim's own Dictionary: read only.
	var troop: Dictionary
	var mem: Memory
	var input: UnitInput
	var seen := 0
	var last_active := 0.0


class Tracker extends RefCounted:
	var _battle: Variant = null
	var _units: Dictionary = {}
	var _cmd: UnitRecord = null
	var _cmd_dead := false
	var _ghosts: Array[Dictionary] = []
	var _frame := 0
	var _time := 0.0

	## Call once per rendered frame, after the sim has stepped. `dt` is the view's dt, already scaled by raid speed
	## and slow motion. `battle` is a RaidBattle, or a Dictionary with the same `troops`, `commander` and `stage`.
	## `events` are this frame's consumed raid events. They are optional and only add the hero's ability cue: a
	## "death" event carries no unit id, so corpses come from troops that have left `battle.troops`, which the sim
	## does in the same step. `reduced` adds to the `reduced_motion` flag.
	func update(dt: float, battle: Variant, events: Array = [], reduced: bool = false) -> void:
		if battle == null:
			reset()
			return
		var commander: Dictionary = battle.get("commander")
		if not is_same(battle, _battle):
			reset()
			_battle = battle
			_cmd_dead = commander["dead"]
		if not RaidUnitMotion.is_enabled():
			# Drop everything, so switching back on starts clean and does not replay old deaths.
			_clear_units()
			_cmd_dead = commander["dead"]
			return
		var step := clampf(dt, 0.0, 0.1) if is_finite(dt) else 0.0
		var calm := REDUCED_MOTION_SCALE if reduced or RaidUnitMotion.reduced_motion else 1.0
		_time += step
		_frame += 1
		_age_corpses(step, calm)

		var hero_cue := false
		for e: Dictionary in events:
			if e.get("type", "") == "hero_ability":
				hero_cue = true
		# The sim stops moving units once the raid is over: let them stand down instead of freezing mid-swing.
		var fighting: bool = battle.get("stage") != "over"

		var troops: Array = battle.get("troops")
		for t: Dictionary in troops:
			var id: int = t["id"]
			var r: UnitRecord = _units.get(id)
			if r == null:
				r = _make_record(id, t)
				_units[id] = r
			r.troop = t
			r.seen = _frame
			_read_troop(r, t, step, fighting, hero_cue)
			RaidUnitMotion.step_unit_motion(r.mem, r.input, step, _time, calm)

		var gone: Array[int] = []
		for id: int in _units:
			if (_units[id] as UnitRecord).seen != _frame:
				gone.append(id)
		for id in gone:
			_add_troop_corpse(_units[id], calm)
			_units.erase(id)

		_step_commander(commander, step, calm, fighting)

	func troop_pose(troop: Dictionary) -> Dictionary:
		var r: UnitRecord = _units.get(troop.get("id", -1))
		return r.mem.pose if r != null and RaidUnitMotion.is_enabled() else NEUTRAL_POSE

	func commander_pose(_commander: Dictionary) -> Dictionary:
		return _cmd.mem.pose if _cmd != null and RaidUnitMotion.is_enabled() else NEUTRAL_POSE

	## Oldest first. Each ghost has key, kind, troopId ("" for champions), style, heroId, hero, x, y, facing, age,
	## life, flying, seed, calm and pose (the pose it died in, so the fall starts from there).
	func corpses() -> Array[Dictionary]:
		if RaidUnitMotion.is_enabled():
			return _ghosts
		var none: Array[Dictionary] = []
		return none

	func reset() -> void:
		_clear_units()
		_battle = null
		_cmd_dead = false
		_frame = 0
		_time = 0.0

	func _clear_units() -> void:
		_units.clear()
		_cmd = null
		_ghosts.clear()

	func _make_record(id: int, t: Dictionary) -> UnitRecord:
		var raw_hero_def: Variant = t.get("heroDef")
		var hero_def: Dictionary = raw_hero_def if raw_hero_def is Dictionary else {}
		var hero_id_val: Variant = t.get("heroId")
		var is_hero := hero_id_val != null and str(hero_id_val) != ""
		var kind: String = "hero" if is_hero else str(t["def"]["id"])
		var style: String = str(hero_def.get("style", ""))
		var r := UnitRecord.new()
		r.troop = t
		r.mem = Memory.new(id, kind)
		r.input = UnitInput.new(("hero:%d" if is_hero else "t:%d") % id, kind, style)
		r.last_active = float(t.get("heroActiveT", 0.0))
		if is_hero:
			r.input.ability_move = RaidUnitMotion.ability_move_for(str(hero_def.get("ability", "")), style)
		return r

	func _read_troop(r: UnitRecord, t: Dictionary, step: float, fighting: bool, hero_cue: bool) -> void:
		var u := r.input
		var def: Dictionary = t["def"]
		u.walk_phase = t["walkPhase"]
		u.since_blow = t["sinceBlow"]
		u.cd = t["cd"]
		u.interval = def["interval"]
		u.attacking = t["attacking"] and fighting
		if bool(t.get("bridgeBuilding", false)) and fighting:
			# The sim deals no blows while it builds, so the mallet keeps time with the channel.
			var at_t := float(t.get("bridgeChannelT", 0.0))
			var since := fmod(at_t, BUILD_HAMMER_SECONDS)
			u.attacking = true
			u.interval = BUILD_HAMMER_SECONDS
			u.cd = BUILD_HAMMER_SECONDS - since
			if at_t >= BUILD_HAMMER_SECONDS:
				u.since_blow = since
		u.hp = t["hp"]
		u.hit_flash = t["hitFlash"]
		u.spawn_t = t["spawnT"]
		u.flying = def.get("flying", false)
		u.banner_boosted = t.get("bannerBoosted", false)
		u.stun = float(t.get("stunT", 0.0)) > 0.0
		u.root = float(t.get("rootT", 0.0)) > 0.0
		u.slow = float(t.get("slowT", 0.0)) > 0.0
		u.cloaked = float(t.get("cloakedT", 0.0)) > 0.0
		if u.kind == "hero":
			var active: float = t.get("heroActiveT", 0.0)
			u.ability_age += step
			if active > r.last_active + 1e-6 or (hero_cue and u.ability_age > step):
				u.ability_age = 0.0
			r.last_active = active

	func _step_commander(c: Dictionary, dt: float, calm: float, fighting: bool) -> void:
		var def: Dictionary = c["def"]
		if _cmd == null:
			_cmd = UnitRecord.new()
			_cmd.mem = Memory.new(CMD_SEED, "commander")
			_cmd.input = UnitInput.new("cmd", "commander", str(def["style"]))
			_cmd.input.ability_move = RaidUnitMotion.commander_move_for(str(def["ability"]))
		var mem := _cmd.mem
		var u := _cmd.input
		if c["dead"]:
			if not _cmd_dead:
				_cmd_dead = true
				_push_corpse(_cmd, c, "", "", false, calm)
				mem.pose.merge(NEUTRAL_POSE, true)
			mem.pose["state"] = "dead"
			mem.pose["stateTime"] = float(mem.pose["stateTime"]) + dt
			return
		u.walk_phase = c["walkPhase"]
		u.since_blow = c["sinceBlow"]
		u.cd = c["cd"]
		u.interval = def["interval"]
		u.attacking = c["attacking"] and fighting
		u.hp = c["hp"]
		u.hit_flash = c["hitFlash"]
		u.stun = float(c.get("sleepT", 0.0)) > 0.0
		u.raging = float(c["rageT"]) > 0.0
		u.ability_age = c["sinceAbility"]
		RaidUnitMotion.step_unit_motion(mem, u, dt, _time, calm)

	func _add_troop_corpse(r: UnitRecord, calm: float) -> void:
		var t := r.troop
		var def: Dictionary = t["def"]
		var is_hero := r.input.kind == "hero"
		_push_corpse(r, t, "" if is_hero else str(def["id"]), str(t.get("heroId", "")), def.get("flying", false), calm)

	func _push_corpse(r: UnitRecord, unit: Dictionary, troop_id: String, hero_id: String, flying: bool, calm: float) -> void:
		var u := r.input
		_ghosts.append({
			"key": u.key, "kind": u.kind, "troopId": troop_id, "style": u.style, "heroId": hero_id, "hero": u.kind == "hero",
			"x": float(unit["x"]), "y": float(unit["y"]), "facing": int(unit["facing"]), "age": 0.0,
			"life": float(RaidUnitMotion.choreo_for(u.kind, u.style)["corpseLife"]), "flying": flying,
			"seed": r.mem.hash_seed, "calm": calm, "pose": r.mem.pose.duplicate(),
		})
		while _ghosts.size() > MAX_CORPSES:
			_ghosts.pop_front()

	func _age_corpses(dt: float, calm: float) -> void:
		var n := 0
		for g in _ghosts:
			g["age"] = float(g["age"]) + dt
			g["calm"] = calm
			if float(g["age"]) < float(g["life"]):
				_ghosts[n] = g
				n += 1
		_ghosts.resize(n)
