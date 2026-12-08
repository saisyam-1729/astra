"""Export a trained Policy to the game: float16 weights in ai_policy.bin + layout in ai_policy.json,
plus a golden vector the GDScript forward pass is tested against (ai_policy_golden.json)."""
import json
import os

import numpy as np
import torch
import torch.nn.functional as F

from spec import *


def tensors(net):
    sd = {k: v.detach().cpu().numpy().astype(np.float32) for k, v in net.state_dict().items()}
    return {
        "fc1.w": sd["fc1.weight"], "fc1.b": sd["fc1.bias"],
        "gru.wih": sd["gru.weight_ih_l0"], "gru.whh": sd["gru.weight_hh_l0"],
        "gru.bih": sd["gru.bias_ih_l0"], "gru.bhh": sd["gru.bias_hh_l0"],
        "fc2.w": sd["fc2.weight"], "fc2.b": sd["fc2.bias"],
        "fc3.w": sd["fc3.weight"], "fc3.b": sd["fc3.bias"],
        "ha.w": sd["ha.weight"], "ha.b": sd["ha.bias"],
        "hi.w": sd["hi.weight"], "hi.b": sd["hi.bias"],
    }


def forward_np(t, x, hist):
    """Reference forward pass in plain numpy (what ai_policy.gd implements)."""
    relu = lambda v: np.maximum(v, 0)
    sig = lambda v: 1 / (1 + np.exp(-v))
    a = relu(t["fc1.w"] @ x + t["fc1.b"])
    h = np.zeros(GRU_H, dtype=np.float32)
    for step in hist:
        gi = t["gru.wih"] @ step + t["gru.bih"]
        gh = t["gru.whh"] @ h + t["gru.bhh"]
        r = sig(gi[:GRU_H] + gh[:GRU_H])
        z = sig(gi[GRU_H:2 * GRU_H] + gh[GRU_H:2 * GRU_H])
        n = np.tanh(gi[2 * GRU_H:] + r * gh[2 * GRU_H:])
        h = (1 - z) * n + z * h
    z = relu(t["fc2.w"] @ np.concatenate([a, h]) + t["fc2.b"])
    z = relu(t["fc3.w"] @ z + t["fc3.b"])
    return t["ha.w"] @ z + t["ha.b"], t["hi.w"] @ z + t["hi.b"]


def export(net, out):
    os.makedirs(out, exist_ok=True)
    t = tensors(net)
    meta, blob, off = [], bytearray(), 0
    q = {}
    for name, shape in LAYERS:
        arr = t[name]
        assert tuple(arr.shape) == tuple(shape), (name, arr.shape, shape)
        h = arr.astype("<f2")
        q[name] = h.astype(np.float32)  # what the game actually computes with
        meta.append({"name": name, "shape": list(shape), "offset": off})
        blob += h.tobytes()
        off += h.size * 2
    open(os.path.join(out, "ai_policy.bin"), "wb").write(bytes(blob))
    params = sum(int(np.prod(s)) for _, s in LAYERS)
    json.dump({
        "version": 1, "params": params, "dtype": "float16", "n_obs": N_OBS, "n_cond": N_COND, "hist_len": HIST_LEN,
        "hist_dim": HIST_DIM, "hidden": [H1, GRU_H, H2, H3], "astras": ASTRAS, "intents": INTENTS,
        "warriors": WARRIORS, "difficulties": DIFFS, "layers": meta,
    }, open(os.path.join(out, "ai_policy.json"), "w"), indent=1)
    # golden vectors (deterministic inputs)
    rng = np.random.default_rng(123)
    cases = []
    for _ in range(3):
        x = rng.uniform(0, 1, N_IN).astype(np.float32)
        hist = np.zeros((HIST_LEN, HIST_DIM), dtype=np.float32)
        for row in range(HIST_LEN):  # valid events only: one astra, optionally flagged as a counter
            if rng.random() < 0.7:
                hist[row, rng.integers(0, N_ASTRA)] = 1.0
                hist[row, -1] = float(rng.random() < 0.4)
        la, li = forward_np(q, x, hist)
        cases.append({"x": x.round(6).tolist(), "hist": hist.tolist(), "astra": la.round(5).tolist(), "intent": li.round(5).tolist()})
    json.dump(cases, open(os.path.join(out, "ai_policy_golden.json"), "w"))
    print(f"exported {params} params, {len(blob) / 1024:.0f} KB -> {out}")
