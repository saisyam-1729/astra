shader_type canvas_item;
// A Supreme Seal: a gold Rudraksha / yantra medallion that crumbles into grey ash (bhasma) as
// `progress` goes from 0 (intact) to 1 (ash), with a glowing ember edge while it burns.

uniform float progress : hint_range(0.0, 1.0) = 0.0;
uniform vec4 gold : source_color = vec4(0.96, 0.78, 0.3, 1.0);
uniform vec4 ash : source_color = vec4(0.36, 0.33, 0.31, 1.0);

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}

void fragment() {
	vec2 uv = UV - 0.5;
	float r = length(uv) * 2.0;
	float a = atan(uv.y, uv.x);
	float ring = smoothstep(0.96, 0.9, r) * smoothstep(0.66, 0.72, r);
	float disk = smoothstep(0.66, 0.6, r) * 0.32;
	float star = smoothstep(0.05, 0.0, r - 0.4 * (0.62 + 0.38 * cos(a * 8.0)));
	float shape = clamp(ring + disk + star, 0.0, 1.0);
	float n = vnoise(UV * 9.0) * 0.7 + vnoise(UV * 23.0) * 0.3;
	float edge_at = progress * 1.25;
	float cut = smoothstep(edge_at - 0.05, edge_at, n);
	float ember = (1.0 - cut) * smoothstep(edge_at - 0.2, edge_at - 0.05, n) * step(0.001, progress) * (1.0 - step(0.999, progress));
	vec3 col = mix(ash.rgb, gold.rgb, cut) + vec3(1.0, 0.45, 0.1) * ember * 1.4;
	float alpha = shape * (cut + (1.0 - cut) * 0.2);
	COLOR = vec4(col, alpha);
}
