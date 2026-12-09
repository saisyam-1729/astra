extends Node
## Three buses: SFX, Mantra and Music. Mantras are MP3 clips; a per-warrior voice is used when present and
## falls back to default_male (approach.md 10.4), so cloned voices need no code change.

const MANTRA_ROOT := "res://assets/mantras/"

const RATE := 22050
const SFX_NAMES := ["draw", "release", "thud", "bell", "ting", "wound", "dodge", "heartbeat", "creak", "whoosh", "splinter", "whinny", "crack"]

# Adaptive music: a tanpura drone always, mridangam that stirs and a war drum that joins once either
# warrior falls below DANGER_HP of their health. The Music bus ducks while a mantra is chanted.
const MUSIC_LAYERS := ["tanpura", "mridangam", "drum"]
const DANGER_HP := 0.35
const DUCK_DB := -14.0
const MIX_CALM := {"tanpura": -14.0, "mridangam": -34.0, "drum": -60.0}
const MIX_DANGER := {"tanpura": -16.0, "mridangam": -13.0, "drum": -11.0}

var _mantra_player: AudioStreamPlayer
var _sfx: Dictionary = {}
var _pool: Array = []
var _next := 0
var _music: Dictionary = {}
var _music_on := false
var _music_wanted := false
var _music_streams: Dictionary = {}
var _bake_task := -1
var _baked: Dictionary = {}
var _bake_mutex := Mutex.new()
var _danger := 0.0
var _duck := 0.0


func _ready() -> void:
	_ensure_bus("SFX")
	_ensure_bus("Mantra")
	_ensure_bus("Music")
	_mantra_player = AudioStreamPlayer.new()
	_mantra_player.bus = "Mantra"
	add_child(_mantra_player)
	for i in range(8):
		var p := AudioStreamPlayer.new()
		p.bus = "SFX"
		add_child(p)
		_pool.append(p)
	apply_settings()
	_bake_task = WorkerThreadPool.add_task(_bake_all, false, "astra audio bake")


## Quitting while the loops are still being made: let the worker finish before this node goes away.
func _exit_tree() -> void:
	if _bake_task >= 0:
		WorkerThreadPool.wait_for_task_completion(_bake_task)
		_bake_task = -1


## Worker thread: every stream is a pure function of its name, so they can all be made off the main thread.
func _bake_all() -> void:
	var out := {}
	for n in SFX_NAMES:
		out["sfx:" + n] = _bake_sfx(n)
	for k in MUSIC_LAYERS:
		out["music:" + k] = music_stream(k)
	_bake_mutex.lock()
	_baked = out
	_bake_mutex.unlock()


func _process(_delta: float) -> void:
	if _bake_task < 0 or not WorkerThreadPool.is_task_completed(_bake_task):
		return
	WorkerThreadPool.wait_for_task_completion(_bake_task)
	_bake_task = -1
	_bake_mutex.lock()
	for key in _baked:
		if str(key).begins_with("sfx:"):
			_sfx[str(key).substr(4)] = _baked[key]
		else:
			_music_streams[str(key).substr(6)] = _baked[key]
	_baked = {}
	_bake_mutex.unlock()
	if _music_wanted:
		_music_wanted = false
		music_start()


func _ensure_bus(bus_name: String) -> void:
	if AudioServer.get_bus_index(bus_name) >= 0:
		return
	AudioServer.add_bus()
	var idx := AudioServer.bus_count - 1
	AudioServer.set_bus_name(idx, bus_name)
	AudioServer.set_bus_send(idx, "Master")


func apply_settings() -> void:
	var s: Dictionary = ProfileStore.settings
	var volume := 0.0001 if s.get("muted", false) else maxf(0.0001, float(s.get("volume", 0.8)))
	AudioServer.set_bus_volume_db(AudioServer.get_bus_index("Master"), linear_to_db(volume))


## Path of the clip to play: the warrior's own voice first, else default_male. Empty if none exists.
func mantra_path(astra_id: String, warrior_id: String = "") -> String:
	if warrior_id != "":
		var own := "%s%s/%s.mp3" % [MANTRA_ROOT, warrior_id, astra_id]
		if ResourceLoader.exists(own):
			return own
	var fallback := "%sdefault_male/%s.mp3" % [MANTRA_ROOT, astra_id]
	return fallback if ResourceLoader.exists(fallback) else ""


func play_mantra(astra_id: String, warrior_id: String = "") -> void:
	stop_mantra()
	var path := mantra_path(astra_id, warrior_id)
	if path == "" or _mantra_player == null:
		return
	_mantra_player.stream = load(path)
	_mantra_player.play()


func stop_mantra() -> void:
	if _mantra_player and _mantra_player.playing:
		_mantra_player.stop()


## Milliseconds into the clip at which the cut-in moves from side view to front view.
func cut_ms(astra_id: String) -> int:
	var m: Dictionary = GameData.mantras.get(astra_id, {})
	return int(m.get("cutMs", 0))


# --- Procedural SFX (the web build's WebAudio synth, baked once into short WAV streams) ---------------

## A decaying tone burst as 16-bit mono PCM: partial frequencies (Hz), length (s), decay rate,
## noise mix 0..1 and a pitch sweep (Hz per second applied to every partial).
func make_tone(freqs: Array, seconds: float, decay: float, noise := 0.0, sweep := 0.0, seed_value := 1) -> AudioStreamWAV:
	var n := int(seconds * RATE)
	var data := PackedByteArray()
	data.resize(n * 2)
	var rng := RandomNumberGenerator.new()
	rng.seed = seed_value
	var phases: Array = []
	for f in freqs:
		phases.append(0.0)
	for i in range(n):
		var t := float(i) / RATE
		var env := exp(-t * decay) * minf(1.0, t * 400.0)
		var v := 0.0
		for k in range(freqs.size()):
			phases[k] += TAU * (float(freqs[k]) + sweep * t) / RATE
			v += sin(phases[k]) / freqs.size()
		v = v * (1.0 - noise) + rng.randf_range(-1.0, 1.0) * noise
		data.encode_s16(i * 2, int(clampf(v * env, -1.0, 1.0) * 30000.0))
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = RATE
	w.stereo = false
	w.data = data
	return w


func sfx_stream(sfx_name: String) -> AudioStreamWAV:
	if _sfx.has(sfx_name):
		return _sfx[sfx_name]
	var w := _bake_sfx(sfx_name)
	if w != null:
		_sfx[sfx_name] = w
	return w


func _bake_sfx(sfx_name: String) -> AudioStreamWAV:
	var w: AudioStreamWAV
	match sfx_name:
		"draw":
			w = make_tone([180.0, 270.0], 0.09, 30.0, 0.25, 500.0)
		"release":
			w = make_tone([320.0], 0.16, 16.0, 0.7, -900.0, 2)
		"thud":
			w = make_tone([92.0, 61.0], 0.22, 14.0, 0.15, -60.0, 3)
		"bell":
			w = make_tone([880.0, 1320.0, 1760.0], 0.7, 5.5)
		"ting":
			w = make_tone([2100.0, 3150.0], 0.18, 26.0)
		"wound":
			w = make_tone([130.0, 90.0], 0.26, 11.0, 0.5, -120.0, 4)
		"dodge":
			w = make_tone([240.0], 0.18, 14.0, 0.8, 700.0, 5)
		"heartbeat":
			w = make_tone([58.0, 44.0], 0.3, 9.0)
		"creak":  # bow wood under tension: low partials climbing as the limbs bend
			w = make_tone([95.0, 143.0, 211.0], 0.34, 6.0, 0.16, 60.0, 6)
		"whoosh":  # arrow in flight; the caller pitches it by shaft speed
			w = make_tone([520.0], 0.24, 10.0, 0.88, -1300.0, 7)
		"splinter":  # chariot timber giving way
			w = make_tone([430.0, 640.0, 910.0], 0.32, 15.0, 0.78, -280.0, 8)
		"whinny":  # a horse crying out as the shaft lands
			w = make_tone([640.0, 960.0], 0.5, 3.4, 0.04, 260.0, 10)
		"crack":  # thunder
			w = make_tone([72.0, 46.0], 0.7, 4.4, 0.55, -18.0, 9)
		_:
			return null
	return w


func play_sfx(sfx_name: String, volume_db := 0.0, pitch := 1.0) -> void:
	var w := sfx_stream(sfx_name)
	if w == null or _pool.is_empty():
		return
	var p: AudioStreamPlayer = _pool[_next]
	_next = (_next + 1) % _pool.size()
	p.stream = w
	p.volume_db = volume_db
	p.pitch_scale = clampf(pitch, 0.25, 4.0)
	p.play()


# --- Adaptive music (procedural loops: tanpura, mridangam, war drum) ------------------------------------

## Per-layer volumes (dB) for a danger level 0..1 (0 = calm, 1 = a warrior is below 35% health).
static func music_mix(danger: float) -> Dictionary:
	var out := {}
	var d := clampf(danger, 0.0, 1.0)
	for k in MUSIC_LAYERS:
		out[k] = lerpf(float(MIX_CALM[k]), float(MIX_DANGER[k]), d)
	return out


## 1 when the lower of the two health fractions is under 35%, else 0.
static func danger_for(min_hp_frac: float) -> float:
	return 1.0 if min_hp_frac < DANGER_HP else 0.0


func _loop_stream(seconds: float, sampler: Callable) -> AudioStreamWAV:
	var n := int(seconds * RATE)
	var data := PackedByteArray()
	data.resize(n * 2)
	for i in range(n):
		data.encode_s16(i * 2, int(clampf(float(sampler.call(float(i) / RATE)), -1.0, 1.0) * 28000.0))
	var w := AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = RATE
	w.stereo = false
	w.data = data
	w.loop_mode = AudioStreamWAV.LOOP_FORWARD
	w.loop_begin = 0
	w.loop_end = n
	return w


func music_stream(layer: String) -> AudioStreamWAV:
	match layer:
		"tanpura":  # four plucked strings in turn (Pa, Sa, Sa, low Sa), each ringing with its harmonics
			var strings := [196.0, 261.6, 261.6, 130.8]
			return _loop_stream(4.0, func(t: float) -> float:
				var k := int(t)
				var lt := t - float(k)
				var f: float = strings[k]
				var env := exp(-lt * 1.1) * minf(1.0, lt * 60.0)
				return (sin(TAU * f * t) * 0.5 + sin(TAU * f * 2.0 * t) * 0.25 + sin(TAU * f * 3.0 * t + 1.0) * 0.12 + sin(TAU * f * 1.003 * t) * 0.2) * env * 0.5)
		"mridangam":  # an eight-step tala of tuned hand strokes
			var hits := [0.0, 0.25, 0.5, 0.875, 1.0, 1.25, 1.5, 1.75]
			var pitch := [150.0, 220.0, 150.0, 220.0, 150.0, 220.0, 130.0, 190.0]
			return _loop_stream(2.0, func(t: float) -> float:
				var v := 0.0
				for i in range(hits.size()):
					var lt: float = t - float(hits[i])
					if lt >= 0.0 and lt < 0.3:
						v += (sin(TAU * float(pitch[i]) * lt) * 0.8 + sin(TAU * float(pitch[i]) * 1.5 * lt) * 0.3) * exp(-lt * 18.0)
				return v * 0.55)
		_:  # war drum: two deep strokes per bar
			return _loop_stream(1.6, func(t: float) -> float:
				var v := 0.0
				for off in [0.0, 0.8]:
					var lt: float = t - off
					if lt >= 0.0:
						v += sin(TAU * (62.0 - 12.0 * minf(lt, 0.2)) * lt) * exp(-lt * 7.0)
				return v * 0.7)


func _set_music_bus_db(db: float) -> void:
	var i := AudioServer.get_bus_index("Music")
	if i >= 0:
		AudioServer.set_bus_volume_db(i, db)


func music_start() -> void:
	if _music_on:
		return
	if _bake_task >= 0:
		_music_wanted = true  # the loops are still being made; start as soon as they are ready
		return
	_music_on = true
	for k in MUSIC_LAYERS:
		if not _music.has(k):
			if not _music_streams.has(k):
				_music_streams[k] = music_stream(k)
			var p := AudioStreamPlayer.new()
			p.bus = "Music"
			p.stream = _music_streams[k]
			add_child(p)
			_music[k] = p
		var pl: AudioStreamPlayer = _music[k]
		pl.volume_db = float(MIX_CALM[k])
		if pl.is_inside_tree():
			pl.play()
	_danger = 0.0
	_duck = 0.0


func music_stop() -> void:
	_music_on = false
	_music_wanted = false
	for k in _music:
		(_music[k] as AudioStreamPlayer).stop()
	_set_music_bus_db(0.0)


## Call every frame during a duel with the lower of the two warriors health fractions.
func music_update(delta: float, min_hp_frac: float) -> void:
	if not _music_on:
		return
	_danger = move_toward(_danger, danger_for(min_hp_frac), delta * 0.6)
	var want_duck := DUCK_DB if _mantra_player != null and _mantra_player.playing else 0.0
	_duck = move_toward(_duck, want_duck, delta * 40.0)
	var mix := music_mix(_danger)
	for k in MUSIC_LAYERS:
		(_music[k] as AudioStreamPlayer).volume_db = float(mix[k])
	_set_music_bus_db(_duck)
