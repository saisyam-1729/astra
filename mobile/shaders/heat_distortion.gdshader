shader_type canvas_item;
// Rising heat shimmer over scorched ground. Put it on a ColorRect covering the zone;
// `intensity` fades with the zone's remaining time.
uniform sampler2D screen_tex : hint_screen_texture, filter_linear_mipmap;
uniform float time_s = 0.0;
uniform float intensity : hint_range(0.0, 1.0) = 1.0;
uniform float wobble = 0.006;

void fragment() {
	// Strongest at the bottom of the rect, fading upward.
	float rise = smoothstep(0.0, 1.0, UV.y);
	float edge = smoothstep(0.0, 0.2, UV.x) * smoothstep(1.0, 0.8, UV.x);
	float k = rise * edge * intensity;
	vec2 off = vec2(sin(UV.y * 40.0 - time_s * 5.0) + 0.5 * sin(UV.y * 90.0 - time_s * 8.0 + UV.x * 12.0), cos(UV.x * 30.0 + time_s * 3.0) * 0.4) * wobble * k;
	vec3 c = texture(screen_tex, SCREEN_UV + off).rgb;
	c += vec3(0.5, 0.18, 0.02) * k * 0.18;
	COLOR = vec4(c, 1.0);
}
