extends Node
## Tactile feedback via Input.vibrate_handheld (no-op on desktop).


func _enabled() -> bool:
	return not ProfileStore.settings.get("reducedMotion", false)


func light() -> void:
	if _enabled():
		Input.vibrate_handheld(12)


func medium() -> void:
	if _enabled():
		Input.vibrate_handheld(25)


func heavy() -> void:
	if _enabled():
		Input.vibrate_handheld(60)
