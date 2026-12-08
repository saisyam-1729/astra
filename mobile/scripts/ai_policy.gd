class_name AiPolicy
extends RefCounted
## Learned tactical policy (Milestone 11): a small GRU + MLP trained by self-play in
## tools/kaggle/ai_policy. Pure GDScript forward pass over float16 weights in data/ai_policy.bin; no
## dependencies. It picks WHICH astra and WHAT to aim at (head / body / chariot / horses), whether to
## counter an incoming astra, or whether to hold. Exact aim, wind and lead stay with Ballistics.
## Every choice is masked to legal, affordable, unsealed astras, so it cannot invent an illegal move.

const WEIGHTS_PATH := "res://data/ai_policy.bin"
const META_PATH := "res://data/ai_policy.json"
const N_OBS := 46
const N_COND := 13
const N_IN := 59
const HIST_LEN := 6
const HIST_DIM := 24
const GRU_H := 48
const INTENTS := ["head", "body", "chariot", "horses", "intercept", "wait"]
const I_INTERCEPT := 4
const I_WAIT := 5
const SEALS := ["brahma", "narayana", "pashupata", "vasavi", "vaishnava", "brahmashira"]
## Sampling temperature by profile difficulty: easy plays looser, hard nearly greedy.
const TEMPERATURE := {"easy": 1.4, "normal": 0.8, "hard": 0.35}

static var _cached: AiPolicy
static var _tried := false

var w: Dictionary = {}  # layer name -> PackedFloat32Array
var shapes: Dictionary = {}
var astras: Array = []
var warriors: Array = []
var params := 0


## The shared policy, or null when the weights are not bundled (callers then use the rule-based AiBrain).
static func default() -> AiPolicy:
	if not _tried:
		_tried = true
		var p := AiPolicy.new()
		if p.load_files(WEIGHTS_PATH, META_PATH):
			_cached = p
	return _cached


func load_files(bin_path: String, meta_path: String) -> bool:
	if not FileAccess.file_exists(bin_path) or not FileAccess.file_exists(meta_path):
		return false
	var meta: Variant = JSON.parse_string(FileAccess.get_file_as_string(meta_path))
	if typeof(meta) != TYPE_DICTIONARY:
		return false
	var bytes := FileAccess.get_file_as_bytes(bin_path)
	astras = meta["astras"]
	warriors = meta["warriors"]
	params = int(meta["params"])
	for layer in meta["layers"]:
		var n := 1
		for d in layer["shape"]:
			n *= int(d)
		var off := int(layer["offset"])
		if off + n * 2 > bytes.size():
			return false
		var arr := PackedFloat32Array()
		arr.resize(n)
		for i in range(n):
			arr[i] = bytes.decode_half(off + i * 2)
		w[layer["name"]] = arr
		shapes[layer["name"]] = layer["shape"]
	return w.has("ha.w") and w.has("hi.w") and astras.size() == 23


# --- forward pass ---------------------------------------------------------------------------------------

func _mv(name: String, x: PackedFloat32Array, bias: String, relu := true) -> PackedFloat32Array:
	var m: PackedFloat32Array = w[name]
	var b: PackedFloat32Array = w[bias]
	var rows: int = shapes[name][0]
	var cols: int = shapes[name][1]
	var out := PackedFloat32Array()
	out.resize(rows)
	for i in range(rows):
		var s := b[i]
		var base := i * cols
		for j in range(cols):
			s += m[base + j] * x[j]
		out[i] = maxf(s, 0.0) if relu else s
	return out


## x: N_IN floats. history: up to HIST_LEN [astra_index, was_counter] events, oldest first (-1 = none).
## Returns {"astra": PackedFloat32Array(23), "intent": PackedFloat32Array(6)} of raw logits.
func forward(x: PackedFloat32Array, history: Array) -> Dictionary:
	var a := _mv("fc1.w", x, "fc1.b")
	var h := PackedFloat32Array()
	h.resize(GRU_H)
	var wih: PackedFloat32Array = w["gru.wih"]
	var whh: PackedFloat32Array = w["gru.whh"]
	var bih: PackedFloat32Array = w["gru.bih"]
	var bhh: PackedFloat32Array = w["gru.bhh"]
	var n3 := GRU_H * 3
	for ev in history:
		var idx := int(ev[0])
		var gi := PackedFloat32Array()
		gi.resize(n3)
		for i in range(n3):
			var s := bih[i]
			if idx >= 0:
				s += wih[i * HIST_DIM + idx]  # a one-hot input is just a column
				if float(ev[1]) > 0.5:
					s += wih[i * HIST_DIM + 23]
			gi[i] = s
		var nh := PackedFloat32Array()
		nh.resize(GRU_H)
		for k in range(GRU_H):
			var sr := 0.0
			var sz := 0.0
			var sn := 0.0
			var br := k * GRU_H
			var bz := (GRU_H + k) * GRU_H
			var bn := (2 * GRU_H + k) * GRU_H
			for j in range(GRU_H):
				var hj := h[j]
				sr += whh[br + j] * hj
				sz += whh[bz + j] * hj
				sn += whh[bn + j] * hj
			var r := 1.0 / (1.0 + exp(-(gi[k] + sr + bhh[k])))
			var z := 1.0 / (1.0 + exp(-(gi[GRU_H + k] + sz + bhh[GRU_H + k])))
			var n := tanh(gi[2 * GRU_H + k] + r * (sn + bhh[2 * GRU_H + k]))
			nh[k] = (1.0 - z) * n + z * h[k]
		h = nh
	var cat := PackedFloat32Array()
	cat.append_array(a)
	cat.append_array(h)
	var z2 := _mv("fc2.w", cat, "fc2.b")
	var z3 := _mv("fc3.w", z2, "fc3.b")
	return {"astra": _mv("ha.w", z3, "ha.b", false), "intent": _mv("hi.w", z3, "hi.b", false)}


# --- sampling -------------------------------------------------------------------------------------------

## Masked softmax sample. `mask` is Array[bool]. Falls back to the first legal entry.
static func sample(logits: PackedFloat32Array, mask: Array, temperature: float, rng: RandomNumberGenerator) -> int:
	var best := -1
	var top := -INF
	for i in range(logits.size()):
		if mask[i] and logits[i] > top:
			top = logits[i]
			best = i
	if best < 0:
		return -1
	var probs := PackedFloat32Array()
	probs.resize(logits.size())
	var total := 0.0
	for i in range(logits.size()):
		if mask[i]:
			probs[i] = exp((logits[i] - top) / maxf(temperature, 0.05))
			total += probs[i]
	var roll := rng.randf() * total
	for i in range(logits.size()):
		if mask[i]:
			roll -= probs[i]
			if roll <= 0.0:
				return i
	return best


## Chooses {intent, astra} (astra is "" when the intent does not use one). Masks come from the battle:
## `legal` Array[bool] over astras, `counters` Array[bool] over astras (only used when defending),
## `intents` Array[bool] over INTENTS.
func decide(x: PackedFloat32Array, history: Array, legal: Array, counters: Array, intents: Array, difficulty: String, rng: RandomNumberGenerator) -> Dictionary:
	var out := forward(x, history)
	var temp: float = float(TEMPERATURE.get(difficulty, 0.8))
	var intent := sample(out["intent"], intents, temp, rng)
	if intent < 0:
		return {"intent": I_WAIT, "astra": ""}
	if intent == I_WAIT:
		return {"intent": intent, "astra": ""}
	var a := sample(out["astra"], counters if intent == I_INTERCEPT else legal, temp, rng)
	if a < 0:
		return {"intent": I_WAIT, "astra": ""}
	return {"intent": intent, "astra": astras[a]}


# --- encoding the live battle ---------------------------------------------------------------------------

## Builds the 59-float input (46 observation + 13 conditioning) for archer `me` facing `foe`.
## `incoming` is the shaft being reacted to ({} when attacking).
static func encode(b: Battle, me: Dictionary, foe: Dictionary, incoming: Dictionary, tier: int, difficulty: String, warriors_order: Array, astra_order: Array) -> PackedFloat32Array:
	var x := PackedFloat32Array()
	x.resize(N_IN)
	var defending := not incoming.is_empty()
	x[0] = clampf(float(me["hp"]) / float(me["max_hp"]), 0.0, 1.0)
	x[1] = clampf(float(foe["hp"]) / float(foe["max_hp"]), 0.0, 1.0)
	x[2] = clampf(float(me["chariot_hp"]) / Structures.CHARIOT_HP, 0.0, 1.0)
	x[3] = clampf(float(foe["chariot_hp"]) / Structures.CHARIOT_HP, 0.0, 1.0)
	x[4] = 1.0 if me["horses_down"] else 0.0
	x[5] = 1.0 if foe["horses_down"] else 0.0
	x[6] = clampf(float(me["tapas"]) / 100.0, 0.0, 1.0)
	x[7] = clampf(float(foe["tapas"]) / 100.0, 0.0, 1.0)
	x[8] = clampf(b.wind / 160.0, -1.0, 1.0)
	x[9] = 1.0 if defending else 0.0
	if defending:
		var d := Vector2(float(incoming["x"]) - float(me["x"]), float(incoming["y"]) - float(me["y"])).length()
		var sp := maxf(60.0, Vector2(float(incoming["vx"]), float(incoming["vy"])).length())
		x[10] = clampf(d / sp / 1.5, 0.0, 1.0)
		x[11] = 1.0 if ClashResolver.is_supreme(str(incoming["astra"])) else 0.0
		var ai := astra_order.find(str(incoming["astra"]))
		if ai >= 0:
			x[21 + ai] = 1.0
	x[12] = minf(float(me["stun"]) / 1.2, 3.0) / 3.0
	x[13] = minf(float(foe["stun"]) / 1.2, 3.0) / 3.0
	x[14] = clampf(b.active_time / 90.0, 0.0, 1.0)
	for i in range(SEALS.size()):
		x[15 + i] = 1.0 if b.is_spent(me, SEALS[i]) else 0.0
	x[44] = clampf(float(tier) / 5.0, 0.0, 1.0)
	x[45] = clampf(absf(float(foe["x"]) - float(me["x"])) / 1200.0, 0.0, 1.0)
	var wi := warriors_order.find(str(me["warrior"]))
	if wi >= 0:
		x[N_OBS + wi] = 1.0
	var di := ["easy", "normal", "hard"].find(difficulty)
	x[N_OBS + warriors_order.size() + maxi(di, 1)] = 1.0
	return x
