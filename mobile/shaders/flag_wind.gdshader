shader_type canvas_item;
// Vertex wave for streamers and cloth. UV.x = 0 is the pinned edge. `wind` is the signed world wind
// along the sprite's facing; gusts grow toward the free tip.
uniform float wind = 0.0;
uniform float time_s = 0.0;
uniform float amplitude = 6.0;
uniform float speed = 4.2;
uniform float pinned_x = 1.0; // 1.0 = pinned at UV.x 0, 0.0 = pinned at UV.x 1

void vertex() {
	float reach = mix(1.0 - UV.x, UV.x, pinned_x);
	float phase = time_s * speed - reach * 5.0;
	float gust = sin(phase) + 0.45 * sin(phase * 0.47 + 1.3);
	VERTEX.y += reach * reach * amplitude * (gust + wind * 0.02 * sin(time_s * 2.1 + reach * 3.0));
	VERTEX.x -= reach * abs(wind) * 0.03;
}
