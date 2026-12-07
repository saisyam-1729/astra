shader_type canvas_item;
// White (or tinted) pulse over a sprite; `amount` 0..1 is driven by recent damage.
uniform vec4 flash_color : source_color = vec4(1.0, 0.96, 0.85, 1.0);
uniform float amount : hint_range(0.0, 1.0) = 0.0;

void fragment() {
	vec4 c = texture(TEXTURE, UV) * COLOR;
	c.rgb = mix(c.rgb, flash_color.rgb, amount * c.a);
	COLOR = c;
}
