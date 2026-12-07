shader_type canvas_item;
// Screen-space refraction ring. Animate `progress` 0..1 on a full-screen ColorRect.
uniform sampler2D screen_tex : hint_screen_texture, filter_linear_mipmap;
uniform vec2 center = vec2(0.5, 0.5);
uniform float progress : hint_range(0.0, 1.0) = 0.0;
uniform float max_radius = 0.45;
uniform float thickness = 0.07;
uniform float strength = 0.04;
uniform float aspect = 2.33;

void fragment() {
	vec2 d = (SCREEN_UV - center) * vec2(aspect, 1.0);
	float r = length(d);
	float radius = progress * max_radius;
	float band = smoothstep(thickness, 0.0, abs(r - radius)) * (1.0 - progress);
	vec2 dir = d / max(r, 0.0001);
	vec2 uv = SCREEN_UV - dir * band * strength * vec2(1.0 / aspect, 1.0);
	vec3 c = texture(screen_tex, uv).rgb;
	c += vec3(1.0, 0.9, 0.7) * band * 0.6;
	COLOR = vec4(c, 1.0);
}
