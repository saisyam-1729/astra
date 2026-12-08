class_name PlayGames
extends RefCounted
## Google Play Games achievements, mapped from feats. Ids come from the Play Console and live in
## data/play_games.json ({"feat-id": "CgkI..."}); empty ids are skipped. Reports go through the
## GodotPlayGamesServices singleton when the plugin is installed and are a no-op everywhere else
## (desktop, headless, builds without the plugin), so the game never depends on it.

const MAP_PATH := "res://data/play_games.json"
const SINGLETON := "GodotPlayGamesServices"

## Feat ids reported this session (tests read this; a real client would also retry on reconnect).
static var reported: Array = []


static func ids() -> Dictionary:
	if not FileAccess.file_exists(MAP_PATH):
		return {}
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(MAP_PATH))
	return parsed if typeof(parsed) == TYPE_DICTIONARY else {}


static func achievement_id(feat_id: String) -> String:
	return str(ids().get(feat_id, ""))


static func unlock(feat_id: String) -> bool:
	var aid := achievement_id(feat_id)
	if aid == "":
		return false
	reported.append(feat_id)
	if Engine.has_singleton(SINGLETON):
		Engine.get_singleton(SINGLETON).call("unlock_achievement", aid)
	return true
