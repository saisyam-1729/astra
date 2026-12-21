class_name RaidSfx
extends Node
## Procedural Fortress Raid sound effects, ported from src/audio/raidSfx.ts.
## Pre-generates all nine short 16-bit mono AudioStreamWAV buffers once in code (no audio files)
## and plays them through a small AudioStreamPlayer pool on the SFX bus.

const RATE := 22050
const NAMES := [
	"deploy",
	"hit",
	"release",
	"boom",
	"crumble",
	"thunder",
	"star",
	"spell",
	"deny",
	"shankha",
	"dundubhi",
	"trumpet",
]

static var _cache: Dictionary = {}

var _pool: Array[AudioStreamPlayer] = []
var _next := 0


func _ready() -> void:
	build_all()
	var bus_name := "SFX" if AudioServer.get_bus_index("SFX") >= 0 else "Master"
	for _i in range(8):
		var p := AudioStreamPlayer.new()
		p.bus = bus_name
		add_child(p)
		_pool.append(p)


func play(sfx_name: String, volume: float = 1.0) -> void:
	if volume <= 0.0 or _pool.is_empty():
		return
	var ps: Node = get_tree().root.get_node_or_null("ProfileStore") if get_tree() != null else null
	if ps != null and ps.get("settings") is Dictionary:
		var s: Dictionary = ps.get("settings")
		if bool(s.get("muted", false)) or float(s.get("volume", 0.8)) <= 0.0:
			return
	var stream: AudioStreamWAV = _cache.get(sfx_name)
	if stream == null:
		stream = build(sfx_name)
		if stream == null:
			return
		_cache[sfx_name] = stream
	var p := _pool[_next]
	_next = (_next + 1) % _pool.size()
	p.stream = stream
	p.volume_db = linear_to_db(clampf(volume, 0.001, 2.0))
	p.play()


## Builds and caches all nine procedural raid SFX streams.
static func build_all() -> Dictionary:
	for n in NAMES:
		if not _cache.has(n):
			_cache[n] = build(n)
	return _cache


## Synthesises one raid SFX buffer by name, matching the recipes in src/audio/raidSfx.ts.
static func build(sfx_name: String) -> AudioStreamWAV:
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(sfx_name) & 0x7FFFFFFF
	var dur := 0.3
	match sfx_name:
		"deploy": dur = 0.25
		"hit": dur = 0.12
		"release": dur = 0.25
		"boom": dur = 0.68
		"crumble": dur = 0.65
		"thunder": dur = 0.94
		"star": dur = 0.64
		"spell": dur = 0.56
		"deny": dur = 0.32
		"shankha": dur = 0.96
		"dundubhi": dur = 0.66
		"trumpet": dur = 0.66
		_: return null

	var n := maxi(1, int(ceil(dur * float(RATE))))
	var buf := PackedFloat32Array()
	buf.resize(n)
	buf.fill(0.0)

	match sfx_name:
		"deploy":
			_mix_tone(buf, 135.0, 52.0, 0.14, "sine", 0.11, 0.0, 0.008)
			_mix_noise(buf, 0.22, 420.0, 1500.0, 0.07, "bandpass", 1.4, 0.0, 0.04, rng)
		"hit":
			_mix_tone(buf, 320.0, 130.0, 0.07, "triangle", 0.09, 0.0, 0.0)
			_mix_tone(buf, 1180.0, 760.0, 0.09, "square", 0.045, 0.0, 0.0)
			_mix_noise(buf, 0.05, 2400.0, 2400.0, 0.08, "bandpass", 2.2, 0.0, 0.0, rng)
		"release":
			_mix_noise(buf, 0.045, 2200.0, 2200.0, 0.06, "highpass", 0.707, 0.0, 0.0, rng)
			_mix_tone(buf, 260.0, 110.0, 0.18, "sawtooth", 0.065, 0.0, 0.0)
			_mix_tone(buf, 185.0, 135.0, 0.22, "triangle", 0.06, 0.0, 0.0)
		"boom":
			_mix_tone(buf, 150.0, 36.0, 0.34, "sine", 0.16, 0.0, 0.0)
			_mix_tone(buf, 68.0, 28.0, 0.62, "triangle", 0.10, 0.02, 0.0)
			_mix_noise(buf, 0.52, 950.0, 160.0, 0.14, "lowpass", 0.707, 0.0, 0.0, rng)
		"crumble":
			_mix_noise(buf, 0.60, 620.0, 140.0, 0.13, "lowpass", 0.707, 0.0, 0.02, rng)
			_mix_noise(buf, 0.28, 1200.0, 450.0, 0.08, "bandpass", 1.6, 0.05, 0.0, rng)
			_mix_noise(buf, 0.24, 900.0, 320.0, 0.065, "bandpass", 1.8, 0.22, 0.0, rng)
			_mix_tone(buf, 95.0, 38.0, 0.22, "sine", 0.09, 0.0, 0.0)
		"thunder":
			_mix_noise(buf, 0.11, 2600.0, 700.0, 0.15, "highpass", 0.707, 0.0, 0.0, rng)
			_mix_tone(buf, 920.0, 140.0, 0.09, "sawtooth", 0.06, 0.0, 0.0)
			_mix_noise(buf, 0.85, 420.0, 95.0, 0.14, "lowpass", 0.707, 0.05, 0.06, rng)
			_mix_tone(buf, 64.0, 28.0, 0.72, "sine", 0.11, 0.06, 0.0)
		"star":
			_mix_tone(buf, 1046.5, 1046.5, 0.26, "sine", 0.08, 0.0, 0.0)
			_mix_tone(buf, 2093.0, 2093.0, 0.14, "triangle", 0.025, 0.0, 0.0)
			_mix_tone(buf, 1318.5, 1318.5, 0.28, "sine", 0.085, 0.09, 0.0)
			_mix_tone(buf, 2637.0, 2637.0, 0.15, "triangle", 0.025, 0.09, 0.0)
			_mix_tone(buf, 1568.0, 1568.0, 0.42, "sine", 0.095, 0.18, 0.0)
			_mix_tone(buf, 3136.0, 3136.0, 0.22, "triangle", 0.03, 0.18, 0.0)
		"spell":
			_mix_tone(buf, 440.0, 1320.0, 0.48, "sine", 0.075, 0.0, 0.04)
			_mix_tone(buf, 660.0, 1980.0, 0.44, "triangle", 0.05, 0.05, 0.04)
			_mix_noise(buf, 0.42, 1800.0, 5200.0, 0.045, "bandpass", 3.0, 0.04, 0.05, rng)
		"deny":
			_mix_tone(buf, 155.0, 135.0, 0.11, "sawtooth", 0.075, 0.0, 0.0)
			_mix_tone(buf, 125.0, 98.0, 0.14, "sawtooth", 0.08, 0.14, 0.0)
		"shankha":
			_mix_tone(buf, 232.0, 246.0, 0.92, "sawtooth", 0.065, 0.0, 0.18)
			_mix_tone(buf, 464.0, 492.0, 0.88, "triangle", 0.055, 0.04, 0.16)
			_mix_tone(buf, 696.0, 738.0, 0.78, "sine", 0.03, 0.08, 0.14)
			_mix_noise(buf, 0.72, 920.0, 1200.0, 0.035, "bandpass", 2.5, 0.0, 0.16, rng)
		"dundubhi":
			_mix_tone(buf, 108.0, 54.0, 0.34, "sine", 0.17, 0.0, 0.006)
			_mix_tone(buf, 162.0, 86.0, 0.16, "triangle", 0.08, 0.0, 0.0)
			_mix_tone(buf, 122.0, 58.0, 0.44, "sine", 0.19, 0.18, 0.006)
			_mix_noise(buf, 0.12, 480.0, 180.0, 0.07, "lowpass", 0.707, 0.18, 0.0, rng)
		"trumpet":
			_mix_tone(buf, 340.0, 690.0, 0.32, "sawtooth", 0.07, 0.0, 0.05)
			_mix_tone(buf, 690.0, 520.0, 0.34, "sawtooth", 0.065, 0.28, 0.02)
			_mix_noise(buf, 0.48, 1400.0, 900.0, 0.04, "bandpass", 2.0, 0.0, 0.06, rng)

	# Encode 16-bit mono PCM (boost WebAudio's ~0.12 reference gains into punchy -3 dB headroom).
	var data := PackedByteArray()
	data.resize(n * 2)
	const GAIN_BOOST := 3.6
	for i in range(n):
		var s := clampf(buf[i] * GAIN_BOOST, -1.0, 1.0)
		data.encode_s16(i * 2, int(s * 30000.0))

	var wav := AudioStreamWAV.new()
	wav.format = AudioStreamWAV.FORMAT_16_BITS
	wav.mix_rate = RATE
	wav.stereo = false
	wav.data = data
	return wav


static func _env(t: float, dur: float, peak: float, attack: float) -> float:
	var safe_peak := maxf(0.0002, peak)
	if attack > 0.0 and attack < dur:
		if t < attack:
			return 0.0001 * pow(safe_peak / 0.0001, t / attack)
		return safe_peak * pow(0.0001 / safe_peak, (t - attack) / maxf(0.0001, dur - attack))
	return safe_peak * pow(0.0001 / safe_peak, t / maxf(0.0001, dur))


static func _osc_sample(phase: float, wave_type: String) -> float:
	var frac := phase / TAU
	frac -= floor(frac)
	match wave_type:
		"triangle":
			return 1.0 - 4.0 * absf(frac - 0.5)
		"sawtooth":
			return 2.0 * frac - 1.0
		"square":
			return 1.0 if frac < 0.5 else -1.0
		_:
			return sin(phase)


static func _mix_tone(buf: PackedFloat32Array, freq: float, slide_to: float, dur: float, wave_type: String, gain: float, delay: float, attack: float) -> void:
	var f0 := maxf(20.0, freq)
	var f1 := maxf(20.0, slide_to)
	var ratio := f1 / f0
	var start_i := int(delay * float(RATE))
	var count := int(dur * float(RATE))
	var end_i := mini(buf.size(), start_i + count)
	var phase := 0.0
	for i in range(start_i, end_i):
		var t := float(i - start_i) / float(RATE)
		var f := f0 * pow(ratio, t / maxf(0.0001, dur))
		phase += TAU * f / float(RATE)
		buf[i] += _osc_sample(phase, wave_type) * _env(t, dur, gain, attack)


static func _mix_noise(buf: PackedFloat32Array, dur: float, freq: float, slide_to: float, gain: float, filter_type: String, q: float, delay: float, attack: float, rng: RandomNumberGenerator) -> void:
	var f0 := maxf(20.0, freq)
	var f1 := maxf(20.0, slide_to)
	var ratio := f1 / f0
	var start_i := int(delay * float(RATE))
	var count := int(dur * float(RATE))
	var end_i := mini(buf.size(), start_i + count)
	var x1 := 0.0
	var x2 := 0.0
	var y1 := 0.0
	var y2 := 0.0
	var b0 := 1.0
	var b1 := 0.0
	var b2 := 0.0
	var a1 := 0.0
	var a2 := 0.0
	var max_fc := float(RATE) * 0.45
	var safe_q := maxf(0.1, q)

	for i in range(start_i, end_i):
		var idx := i - start_i
		var t := float(idx) / float(RATE)
		# Update biquad coefficients every 16 samples for fast sweeps.
		if idx % 16 == 0:
			var fc := clampf(f0 * pow(ratio, t / maxf(0.0001, dur)), 20.0, max_fc)
			var w0 := TAU * fc / float(RATE)
			var cw := cos(w0)
			var sw := sin(w0)
			var alpha := sw / (2.0 * safe_q)
			var a0 := 1.0 + alpha
			if filter_type == "highpass":
				b0 = ((1.0 + cw) * 0.5) / a0
				b1 = (-(1.0 + cw)) / a0
				b2 = ((1.0 + cw) * 0.5) / a0
			elif filter_type == "bandpass":
				b0 = alpha / a0
				b1 = 0.0
				b2 = -alpha / a0
			else:
				b0 = ((1.0 - cw) * 0.5) / a0
				b1 = (1.0 - cw) / a0
				b2 = ((1.0 - cw) * 0.5) / a0
			a1 = (-2.0 * cw) / a0
			a2 = (1.0 - alpha) / a0

		var x0 := rng.randf_range(-1.0, 1.0)
		var y0 := b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
		x2 = x1
		x1 = x0
		y2 = y1
		y1 = y0
		buf[i] += y0 * _env(t, dur, gain, attack)
