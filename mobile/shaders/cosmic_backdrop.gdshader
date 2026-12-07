shader_type canvas_item;
// Deep starfield, a slow nebula swirl and radial warp streaks toward `focus` (UV space).
// Fade the node's modulate alpha to cross-fade it over the battlefield.
uniform float time_s = 0.0;
uniform vec2 focus = vec2(0.5, 0.5);
uniform float warp : hint_range(0.0, 1.0) = 0.5;
uniform vec4 tint_a : source_color = vec4(0.18, 0.08, 0.38, 1.0);
uniform vec4 tint_b : source_color = vec4(0.05, 0.28, 0.45, 1.0);

float hash(vec2 p) {
	return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

float fbm(vec2 p) {
	float v = 0.0;
	float a = 0.5;
	for (int i = 0; i < 4; i++) {
		v += a * noise(p);
		p *= 2.03;
		a *= 0.5;
	}
	return v;
}

void fragment() {
	vec2 d = UV - focus;
	float r = length(d);
	float ang = atan(d.y, d.x);
	vec2 swirl = vec2(cos(time_s * 0.05 + r * 2.0), sin(time_s * 0.05 + r * 2.0));
	float n = fbm(UV * 3.0 + swirl + vec2(time_s * 0.02, 0.0));
	vec3 col = mix(tint_a.rgb, tint_b.rgb, n) * (0.35 + n * 0.9);
	// Stars: a cell grid with one star per cell that twinkles.
	vec2 g = UV * vec2(90.0, 50.0);
	vec2 cell = floor(g);
	float h = hash(cell);
	float star = step(0.965, h) * smoothstep(0.35, 0.0, length(fract(g) - 0.5));
	col += vec3(star * (0.7 + 0.3 * sin(time_s * 3.0 + h * 40.0)));
	// Radial warp streaks.
	float streak = pow(noise(vec2(ang * 22.0, time_s * 3.0 - r * 6.0)), 6.0);
	col += vec3(0.7, 0.85, 1.0) * streak * warp * smoothstep(0.05, 0.6, r);
	COLOR = vec4(col, 1.0);
}
