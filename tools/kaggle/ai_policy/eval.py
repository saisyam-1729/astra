"""Evaluate a trained policy in the simulator: win rate against a uniformly random legal player, per
difficulty, and the per-warrior style statistics that show the conditioning at work.

    python eval.py --pt path/to/ai_policy.pt
"""
import argparse
import numpy as np
import torch

import sim as S
import train as T
from spec import *


def run(net, warrior, diff, games=600, seed=1):
    rng = np.random.default_rng(seed)
    env = S.Sim(256, rng)
    env.force_random = True
    env.reset(np.ones(256, dtype=bool))
    # pin side 0's conditioning; side 1 is the random player
    stats = {"won": 0, "games": 0}
    atk = {"supreme": 0, "fire": 0, "wait": 0, "counter_try": 0, "head": 0, "structure": 0, "heavy": 0, "distinct": set()}
    while stats["games"] < games:
        env.warrior[:, 0] = WARRIORS.index(warrior) if warrior else len(WARRIORS)
        env.diff[:, 0] = DIFFS.index(diff)
        data, _ = T.rollout(net, env, 20, rng)
        stats["won"] += T.rollout.stats["won"]
        stats["games"] += T.rollout.stats["games"]
        # style statistics from side 0 decisions
        intent, astra, uses = data["intent"][:, :, 0], data["astra"][:, :, 0], data["uses"][:, :, 0]
        defend = data["x"][:, :, 0, 9] > 0.5
        att = ~defend
        fire = att & (intent < 4)
        atk["fire"] += int(fire.sum())
        atk["wait"] += int((att & (intent == 5)).sum())
        atk["supreme"] += int((fire & S.IS_SUP[astra]).sum())
        atk["heavy"] += int((fire & (S.DMG[astra] >= 40)).sum())
        atk["head"] += int((fire & (intent == 0)).sum())
        atk["structure"] += int((fire & (intent >= 2)).sum())
        atk["counter_try"] += int((defend & (intent == 4)).sum())
        atk["decisions"] = atk.get("decisions", 0) + int(att.sum())
        for a in np.unique(astra[fire]):
            atk["distinct"].add(int(a))
    return stats["won"] / max(1, stats["games"]), atk


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--pt", required=True)
    args = ap.parse_args()
    net = T.Policy()
    net.load_state_dict(torch.load(args.pt))
    net.eval()
    print("win rate vs uniformly random legal play:")
    for d in DIFFS:
        wr, _ = run(net, None, d)
        print(f"  {d:7s} {wr:.2f}")
    print("style by warrior (normal): win / attack share / heavy share / head share / structure share / counters per 100 decisions / astras used")
    for w in [None, "bhishma", "karna", "indrajit", "drona", "ashwatthama", "arjuna"]:
        wr, a = run(net, w, "normal")
        f = max(1, a["fire"])
        print(f"  {str(w):12s} {wr:.2f}  atk {f / max(1, a['decisions']):.2f}  heavy {a['heavy'] / f:.2f}  head {a['head'] / f:.2f}  struct {a['structure'] / f:.2f}  ctr {100 * a['counter_try'] / max(1, a['decisions']):.0f}  astras {len(a['distinct'])}")
