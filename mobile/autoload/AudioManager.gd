extends Node
## Two buses: SFX and Mantra. Mantras are MP3 clips; a per-warrior voice is used when present and
## falls back to default_male (approach.md 10.4), so cloned voices need no code change.

const MANTRA_ROOT := "res://assets/mantras/"

var _mantra_player: AudioStreamPlayer


func _ready() -> void:
	_ensure_bus("SFX")
	_ensure_bus("Mantra")
	_mantra_player = AudioStreamPlayer.new()
	_mantra_player.bus = "Mantra"
	add_child(_mantra_player)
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
	if path == "":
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
