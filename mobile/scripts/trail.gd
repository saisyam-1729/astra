class_name Trail
extends RefCounted
## One-line access to the CrashTrail autoload for breadcrumbs: Trail.mark("battle:rigs").


static func mark(stage: String) -> void:
	var tree := Engine.get_main_loop() as SceneTree
	if tree == null:
		return
	var n := tree.root.get_node_or_null("CrashTrail")
	if n != null:
		n.mark(stage)
