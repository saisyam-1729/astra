class_name DrawProxy
extends Node2D
## Tiny node that draws through a callable, so a Battle can layer its drawing around child rigs.

var painter: Callable


func _draw() -> void:
	if painter.is_valid():
		painter.call(self)
