extends Node
## Two buses: SFX and Mantra. Mantras are MP3 clips; a per-warrior voice is used when present and
## falls back to default_male (approach.md 10.4), so cloned voices need no code change.

const MANTRA_ROOT := "res://assets/mantras/"

const RATE := 22050
const SFX_NAMES := ["draw", "release", "thud", "bell", "ting", "wound", "dodge", "heartbeat"]

var _mantra_player: AudioStreamPlayer
var _sfx: Dictionary = {}
var _pool: Array = []
var _next := 0


func _ready() -> void:
	_ensure_bus("SFX")
	_ensure_bus("Mantra")
	_mantra_player = AudioStreamPlayer.new()
	_mantra_player.bus = "Mantra"
	add_child(_mantra_player)
	for i in range(8):
		var p := AudioStreamPlayer.new()
		p.bus = "SFX"
		add_child(p)
		_pool.append(p)
	apply_settings()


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
		_:
			return null
	_sfx[sfx_name] = w
	return w


func play_sfx(sfx_name: String, volume_db := 0.0) -> void:
	var w := sfx_stream(sfx_name)
	if w == null or _pool.is_empty():
		return
	var p: AudioStreamPlayer = _pool[_next]
	_next = (_next + 1) % _pool.size()
	p.stream = w
	p.volume_db = volume_db
	p.play()
