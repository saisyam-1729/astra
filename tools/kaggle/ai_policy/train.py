"""Self-play PPO for the tactical policy (CPU-friendly; set DEVICE=cuda on Kaggle for longer runs).

    python train.py --iters 400 --out ../../../mobile/data

Both sides of every simulated duel are played by the same network, conditioned on a random
(warrior, difficulty); 20% of duels pit side 1 against a uniformly random legal player so the policy
cannot overfit to its own mirror. Illegal astras and intents are masked, never merely discouraged.
"""
import argparse
import os
import time

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

import sim as S
from spec import *

DEVICE = torch.device(os.environ.get("DEVICE", "cpu"))
NEG = -1e9


class Policy(nn.Module):
    def __init__(self):
        super().__init__()
        self.fc1 = nn.Linear(N_IN, H1)
        self.gru = nn.GRU(HIST_DIM, GRU_H, batch_first=True)
        self.fc2 = nn.Linear(H1 + GRU_H, H2)
        self.fc3 = nn.Linear(H2, H3)
        self.ha = nn.Linear(H3, N_ASTRA)
        self.hi = nn.Linear(H3, N_INTENT)
        self.hv = nn.Linear(H3, 1)  # value head: training only, never exported

    def forward(self, x, hist):
        a = F.relu(self.fc1(x))
        _, h = self.gru(hist)
        z = torch.cat([a, h[0]], dim=-1)
        z = F.relu(self.fc2(z))
        z = F.relu(self.fc3(z))
        return self.ha(z), self.hi(z), self.hv(z).squeeze(-1)


def masked_sample(la, li, am, im, cm, defending, greedy=False):
    """Sample (intent, astra) honouring masks. Defender with `intercept` draws from the counter set."""
    li = li.masked_fill(~im, NEG)
    ip = F.log_softmax(li, -1)
    intent = ip.argmax(-1) if greedy else torch.distributions.Categorical(logits=ip).sample()
    intercept = (intent == 4)
    use_mask = torch.where(intercept[:, None], cm, am)
    la2 = la.masked_fill(~use_mask, NEG)
    ap = F.log_softmax(la2, -1)
    astra = ap.argmax(-1) if greedy else torch.distributions.Categorical(logits=ap).sample()
    uses_astra = (intent < 4) | intercept
    return intent, astra, ip, ap, uses_astra


def logp_of(intent, astra, ip, ap, uses_astra):
    return ip.gather(1, intent[:, None])[:, 0] + torch.where(uses_astra, ap.gather(1, astra[:, None])[:, 0], torch.zeros_like(ip[:, 0]))


def entropy_of(ip, ap, uses_astra):
    e_i = -(ip.exp() * ip.clamp(min=-30)).sum(-1)
    e_a = -(ap.exp() * ap.clamp(min=-30)).sum(-1)
    return e_i + uses_astra.float() * e_a


def rollout(net, env, T, rng):
    n = env.n
    ar = np.arange(n)
    buf = {k: [] for k in ["x", "hist", "am", "im", "cm", "intent", "astra", "uses", "logp", "val", "rew", "done", "train"]}
    wins = []
    rollout.stats = {"won": 0, "games": 0, "counters": 0, "supreme": 0, "attacks": 0, "heavy": 0}
    for t in range(T):
        # --- phase 1: attackers choose ---
        attacker = (env.t % 2).astype(np.int64)
        defend = np.zeros((n, 2), dtype=bool)
        env.incoming[:] = -1
        o, c = env.obs(defend)
        am, im, cm = env.masks(defend)
        x = np.concatenate([o, c], axis=-1)
        hist = env.hist.copy()
        with torch.no_grad():
            xt = torch.tensor(x.reshape(-1, N_IN), device=DEVICE)
            ht = torch.tensor(hist.reshape(-1, HIST_LEN, HIST_DIM), device=DEVICE)
            la, li, v = net(xt, ht)
            amt = torch.tensor(am.reshape(-1, N_ASTRA), device=DEVICE)
            imt = torch.tensor(im.reshape(-1, N_INTENT), device=DEVICE)
            cmt = torch.tensor(cm.reshape(-1, N_ASTRA), device=DEVICE)
            dft = torch.tensor(defend.reshape(-1), device=DEVICE)
            intent, astra, ip, ap, uses = masked_sample(la, li, amt, imt, cmt, dft)
            lp = logp_of(intent, astra, ip, ap, uses)
        intent_np = intent.cpu().numpy().reshape(n, 2)
        astra_np = astra.cpu().numpy().reshape(n, 2)
        # random opponents on side 1 for some envs
        rnd = env.vs_random
        if rnd.any():
            for i in np.nonzero(rnd)[0]:
                legal = np.nonzero(am[i, 1])[0]
                astra_np[i, 1] = rng.choice(legal)
                imask = np.nonzero(im[i, 1])[0]
                intent_np[i, 1] = rng.choice(imask)
        a_intent = intent_np[ar, attacker]
        a_astra = astra_np[ar, attacker]
        record1 = dict(x=x, hist=hist, am=am, im=im, cm=cm, intent=intent_np, astra=astra_np,
                       uses=uses.cpu().numpy().reshape(n, 2), logp=lp.cpu().numpy().reshape(n, 2), val=v.cpu().numpy().reshape(n, 2))
        # --- phase 2: defenders react to the published astra ---
        env.set_incoming(attacker, a_astra, a_intent)
        defend = np.zeros((n, 2), dtype=bool)
        defend[ar, 1 - attacker] = True
        o, c = env.obs(defend)
        am2, im2, cm2 = env.masks(defend)
        x2 = np.concatenate([o, c], axis=-1)
        hist2 = env.hist.copy()
        with torch.no_grad():
            xt = torch.tensor(x2.reshape(-1, N_IN), device=DEVICE)
            ht = torch.tensor(hist2.reshape(-1, HIST_LEN, HIST_DIM), device=DEVICE)
            la, li, v2 = net(xt, ht)
            intent2, astra2, ip2, ap2, uses2 = masked_sample(
                la, li, torch.tensor(am2.reshape(-1, N_ASTRA), device=DEVICE), torch.tensor(im2.reshape(-1, N_INTENT), device=DEVICE),
                torch.tensor(cm2.reshape(-1, N_ASTRA), device=DEVICE), torch.tensor(defend.reshape(-1), device=DEVICE))
            lp2 = logp_of(intent2, astra2, ip2, ap2, uses2)
        i2 = intent2.cpu().numpy().reshape(n, 2)
        a2 = astra2.cpu().numpy().reshape(n, 2)
        if rnd.any():
            for i in np.nonzero(rnd)[0]:
                if defend[i, 1]:
                    legal = np.nonzero(am2[i, 1])[0]
                    imask = np.nonzero(im2[i, 1])[0]
                    i2[i, 1] = rng.choice(imask)
                    cset = np.nonzero(cm2[i, 1])[0]
                    a2[i, 1] = rng.choice(cset) if len(cset) else 0
        d_intent = i2[ar, 1 - attacker]
        d_astra = a2[ar, 1 - attacker]
        # the attacker's *recorded* decision is phase 1; the defender's is phase 2. One row per side per step.
        side_role_attack = np.zeros((n, 2), dtype=bool)
        side_role_attack[ar, attacker] = True
        rec = {}
        for k in ["x", "hist", "am", "im", "cm", "intent", "astra", "uses", "logp", "val"]:
            a1 = record1[k]
            b1 = {"x": x2, "hist": hist2, "am": am2, "im": im2, "cm": cm2, "intent": i2, "astra": a2,
                  "uses": uses2.cpu().numpy().reshape(n, 2), "logp": lp2.cpu().numpy().reshape(n, 2), "val": v2.cpu().numpy().reshape(n, 2)}[k]
            m = side_role_attack.reshape((n, 2) + (1,) * (a1.ndim - 2))
            rec[k] = np.where(m, a1, b1)
        # exchange
        rew, done, win0 = env.step(attacker, a_astra, a_intent, d_astra, d_intent)
        train = np.ones((n, 2), dtype=bool)
        train[:, 1] = ~rnd
        for k, vv in rec.items():
            buf[k].append(vv)
        buf["rew"].append(rew)
        buf["done"].append(np.repeat(done[:, None], 2, 1))
        buf["train"].append(train)
        if done.any():
            rollout.stats["won"] += int((win0 & done & rnd).sum()); rollout.stats["games"] += int((done & rnd).sum())
            wins.append(win0[done & ~rnd])
            env.reset(done)
    return {k: np.stack(v) for k, v in buf.items()}, (np.concatenate(wins).mean() if wins else 0.5)


def gae(rew, val, done, last_val, gamma=0.98, lam=0.95):
    T = rew.shape[0]
    adv = np.zeros_like(rew)
    g = 0
    for t in reversed(range(T)):
        nv = last_val if t == T - 1 else val[t + 1]
        nd = 1.0 - done[t]
        delta = rew[t] + gamma * nv * nd - val[t]
        g = delta + gamma * lam * nd * g
        adv[t] = g
    return adv, adv + val


def train(args):
    torch.manual_seed(args.seed)
    rng = np.random.default_rng(args.seed)
    env = S.Sim(args.envs, rng)
    net = Policy().to(DEVICE)
    opt = torch.optim.Adam(net.parameters(), lr=args.lr)
    t0 = time.time()
    for it in range(args.iters):
        data, wr = rollout(net, env, args.steps, rng)
        T, N = data["rew"].shape[:2]
        # bootstrap value
        defend = np.zeros((N, 2), dtype=bool)
        o, c = env.obs(defend)
        with torch.no_grad():
            lv = net(torch.tensor(np.concatenate([o, c], -1).reshape(-1, N_IN), device=DEVICE),
                     torch.tensor(env.hist.reshape(-1, HIST_LEN, HIST_DIM), device=DEVICE))[2].cpu().numpy().reshape(N, 2)
        adv, ret = gae(data["rew"], data["val"], data["done"].astype(np.float32), lv)
        flat = lambda a: torch.tensor(a.reshape((-1,) + a.shape[3:] if a.ndim > 3 else (-1,)), device=DEVICE)
        X = flat(data["x"]); H = flat(data["hist"]); AM = flat(data["am"]); IM = flat(data["im"]); CM = flat(data["cm"])
        INT = flat(data["intent"]).long(); AST = flat(data["astra"]).long(); USES = flat(data["uses"]).bool()
        OLP = flat(data["logp"]); ADV = flat(adv); RET = flat(ret); TR = flat(data["train"]).bool()
        ADV = (ADV - ADV[TR].mean()) / (ADV[TR].std() + 1e-6)
        idx = torch.nonzero(TR)[:, 0]
        for ep in range(args.epochs):
            perm = idx[torch.randperm(len(idx), device=DEVICE)]
            for mb in perm.split(args.mb):
                la, li, v = net(X[mb], H[mb])
                li = li.masked_fill(~IM[mb], NEG)
                ip = F.log_softmax(li, -1)
                use_mask = torch.where((INT[mb] == 4)[:, None], CM[mb], AM[mb])
                ap = F.log_softmax(la.masked_fill(~use_mask, NEG), -1)
                lp = logp_of(INT[mb], AST[mb], ip, ap, USES[mb])
                ratio = (lp - OLP[mb]).exp()
                a = ADV[mb]
                pl = -torch.min(ratio * a, ratio.clamp(0.8, 1.2) * a).mean()
                vl = F.mse_loss(v, RET[mb])
                ent = entropy_of(ip, ap, USES[mb]).mean()
                loss = pl + 0.5 * vl - args.ent * ent
                opt.zero_grad()
                loss.backward()
                nn.utils.clip_grad_norm_(net.parameters(), 0.5)
                opt.step()
        if it % 25 == 24:
            os.makedirs(args.out, exist_ok=True)
            torch.save(net.state_dict(), os.path.join(args.out, "ai_policy.pt"))
        if it % 10 == 0 or it == args.iters - 1:
            print(f"iter {it:4d}  win-vs-random {wr:.3f}  loss {loss.item():.3f}  ent {ent.item():.2f}  {time.time() - t0:.0f}s", flush=True)
    os.makedirs(args.out, exist_ok=True)
    torch.save(net.state_dict(), os.path.join(args.out, "ai_policy.pt")) if args.save_pt else None
    return net


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--iters", type=int, default=300)
    ap.add_argument("--envs", type=int, default=256)
    ap.add_argument("--steps", type=int, default=24)
    ap.add_argument("--epochs", type=int, default=3)
    ap.add_argument("--mb", type=int, default=2048)
    ap.add_argument("--lr", type=float, default=3e-4)
    ap.add_argument("--ent", type=float, default=0.02)
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--out", default=os.path.join(ROOT, "mobile", "data"))
    ap.add_argument("--save-pt", action="store_true")
    args = ap.parse_args()
    net = train(args)
    import export
    export.export(net, args.out)
