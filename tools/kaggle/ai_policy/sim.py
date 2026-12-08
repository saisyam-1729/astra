"""Vectorised combat-matrix simulator for self-play.

One exchange per env step: the side whose turn it is attacks with (astra, aim intent); the other
reacts to the incoming astra (counter it or take it / dodge). Exact ballistics are NOT modelled -- the
game's deterministic Ballistics solver does aiming; this models the tactical layer the policy decides:
which astra, which target, whether to counter, when to hold.
"""
import numpy as np

import spec
from spec import *

A_IDX = {a: i for i, a in enumerate(ASTRAS)}
COST = np.array([float(DATA["astras"][a]["cost"]) for a in ASTRAS], dtype=np.float32)
DMG = np.array([float(DATA["astras"][a]["damage"]) for a in ASTRAS], dtype=np.float32)
SPEED = np.array([float(DATA["astras"][a]["speedMul"]) for a in ASTRAS], dtype=np.float32)
WIND = np.array([float(DATA["astras"][a]["windScale"]) for a in ASTRAS], dtype=np.float32)
IS_SUP = np.array([a in SUPREME for a in ASTRAS])
SEAL_IDX = np.array([A_IDX[s] for s in SEALS])

# COUNTER[inc, resp] = True when resp negates inc. Supremes: exact mirror only; plain arrows: none.
COUNTER = np.zeros((N_ASTRA, N_ASTRA), dtype=bool)
for inc in ASTRAS:
    if inc == "basic":
        continue
    COUNTER[A_IDX[inc], A_IDX[inc]] = True
    if inc not in SUPREME:
        for r in DATA["hardCounters"].get(inc, []):
            COUNTER[A_IDX[inc], A_IDX[r]] = True

INTENT_ACC = np.array([0.62, 0.86, 0.8, 0.8, 0, 0], dtype=np.float32)
INTENT_DMG = np.array([1.6, 1.0, 0.5, 0.45, 0, 0], dtype=np.float32)
MAX_EXCHANGES = 44
HP, TAPAS = 100.0, 100.0


class Sim:
    def __init__(self, n, rng):
        self.n = n
        self.rng = rng
        self.force_random = None
        self.reset(np.ones(n, dtype=bool))

    def reset(self, which):
        n, r = self.n, self.rng
        k = int(which.sum())
        if not hasattr(self, "hp"):
            z = lambda *s: np.zeros(s, dtype=np.float32)
            self.hp, self.tapas = z(n, 2), z(n, 2)
            self.chariot, self.horses_down = z(n, 2), np.zeros((n, 2), dtype=bool)
            self.stun, self.dodge_cd = np.zeros((n, 2), dtype=np.int32), np.zeros((n, 2), dtype=np.int32)
            self.seals = np.zeros((n, 2, 6), dtype=bool)
            self.warrior, self.diff, self.tier = (np.zeros((n, 2), dtype=np.int32) for _ in range(3))
            self.hist = np.zeros((n, 2, HIST_LEN, HIST_DIM), dtype=np.float32)
            self.last = -np.ones((n, 2, 2), dtype=np.int32)  # last two own astras (for the "vary" style)
            self.t = np.zeros(n, dtype=np.int32)
            self.wind = z(n)
            self.dist = z(n)
            self.vs_random = np.zeros(n, dtype=bool)
            self.incoming = -np.ones(n, dtype=np.int32)
            self.eta = z(n)
        w = which
        self.hp[w] = HP
        self.chariot[w] = 1.0
        self.horses_down[w] = False
        self.tapas[w] = r.uniform(30, 100, (k, 2))
        self.stun[w] = 0
        self.dodge_cd[w] = 0
        self.seals[w] = r.random((k, 2, 6)) < 0.12
        self.warrior[w] = r.integers(0, len(WARRIORS) + 1, (k, 2))  # == len(WARRIORS): an unnamed foe
        self.diff[w] = r.integers(0, 3, (k, 2))
        self.tier[w] = r.integers(1, 6, (k, 2))
        self.hist[w] = 0
        self.last[w] = -1
        self.t[w] = 0
        self.wind[w] = r.uniform(-160, 160, k)
        self.dist[w] = r.uniform(0.5, 1.0, k)
        self.vs_random[w] = r.random(k) < 0.2 if self.force_random is None else self.force_random
        self.incoming[w] = -1
        self.eta[w] = 0

    # --- observation --------------------------------------------------------------------------------
    def obs(self, role_defend):
        """Return (obs [n,2,N_OBS], cond [n,2,N_COND]) for both sides. role_defend: bool [n,2]."""
        n = self.n
        o = np.zeros((n, 2, N_OBS), dtype=np.float32)
        for s in (0, 1):
            f = 1 - s
            o[:, s, 0] = self.hp[:, s] / HP
            o[:, s, 1] = self.hp[:, f] / HP
            o[:, s, 2] = self.chariot[:, s]
            o[:, s, 3] = self.chariot[:, f]
            o[:, s, 4] = self.horses_down[:, s]
            o[:, s, 5] = self.horses_down[:, f]
            o[:, s, 6] = self.tapas[:, s] / TAPAS
            o[:, s, 7] = self.tapas[:, f] / TAPAS
            o[:, s, 8] = np.clip(self.wind / 160.0, -1, 1)
            o[:, s, 9] = role_defend[:, s]
            inc = self.incoming
            has = role_defend[:, s] & (inc >= 0)
            o[:, s, 10] = np.where(has, np.clip(self.eta / 1.5, 0, 1), 0)
            o[:, s, 11] = np.where(has & (inc >= 0), IS_SUP[np.maximum(inc, 0)], 0)
            o[:, s, 12] = np.minimum(self.stun[:, s], 3) / 3.0
            o[:, s, 13] = np.minimum(self.stun[:, f], 3) / 3.0
            o[:, s, 14] = np.clip(self.t / MAX_EXCHANGES, 0, 1)
            o[:, s, 15:21] = self.seals[:, s]
            rows = np.nonzero(has)[0]
            o[rows, s, 21 + inc[rows]] = 1.0
            o[:, s, 44] = self.tier[:, s] / 5.0
            o[:, s, 45] = self.dist
        c = np.zeros((n, 2, N_COND), dtype=np.float32)
        for s in (0, 1):
            ww = self.warrior[:, s]
            m = ww < len(WARRIORS)
            c[np.nonzero(m)[0], s, ww[m]] = 1.0
            c[np.arange(n), s, len(WARRIORS) + self.diff[:, s]] = 1.0
        return o, c

    # --- masks ----------------------------------------------------------------------------------------
    def legal_astras(self):
        """[n,2,23] astras that are affordable, unsealed and within the tier cost cap."""
        cap = np.vectorize(tier_cost_cap)(self.tier).astype(np.float32)  # [n,2]
        ok = (self.tapas[:, :, None] >= COST[None, None, :]) & (COST[None, None, :] <= cap[:, :, None])
        for si, ai in enumerate(SEAL_IDX):
            ok[:, :, ai] &= ~self.seals[:, :, si]
        ok[:, :, 0] = True
        return ok

    def masks(self, role_defend):
        """(astra_mask [n,2,23], intent_mask [n,2,6], counter_mask [n,2,23]) for the current phase."""
        legal = self.legal_astras()
        am = legal.copy()
        im = np.zeros((self.n, 2, N_INTENT), dtype=bool)
        inc = self.incoming
        cm = np.zeros_like(legal)
        for s in (0, 1):
            d = role_defend[:, s]
            ctr = COUNTER[np.maximum(inc, 0)] & legal[:, s] & (inc >= 0)[:, None]
            can_counter = d & ctr.any(axis=1)
            cm[:, s] = ctr & d[:, None]
            im[:, s, :4] = ~d[:, None]  # attack intents
            im[:, s, 5] = True  # wait is always legal
            im[:, s, 4] = can_counter
        return am, im, cm

    # --- one exchange ---------------------------------------------------------------------------------
    def step(self, attacker, a_astra, a_intent, d_astra, d_intent):
        """attacker: [n] side index (0/1) that attacks. Returns reward [n,2], done [n]."""
        n, r = self.n, self.rng
        ar = np.arange(n)
        de = 1 - attacker
        rew = np.zeros((n, 2), dtype=np.float32)
        fire = (a_intent < 4) & (self.stun[ar, attacker] == 0)
        astra = np.where(fire, a_astra, 0)
        # pay and mark seals
        pay = np.where(fire, COST[astra], 0.0)
        self.tapas[ar, attacker] -= pay
        for si, ai in enumerate(SEAL_IDX):
            self.seals[ar, attacker, si] |= fire & (astra == ai)
        # defender response
        counter_try = fire & (d_intent == 4) & (d_astra >= 0)
        cok = COUNTER[astra, np.maximum(d_astra, 0)] & counter_try
        diff_d = self.diff[ar, de]
        react = np.array([DIFF_REACT[DIFFS[x]] for x in range(3)], dtype=np.float32)[diff_d]
        succeed = cok & (r.random(n) < np.clip(react - 0.1 * np.clip(SPEED[astra] - 1.0, 0, 1), 0.05, 1))
        self.tapas[ar, de] -= np.where(counter_try, COST[np.maximum(d_astra, 0)], 0.0)
        self.tapas[ar, de] += np.where(succeed, 8.0, 0.0)
        # hit resolution
        acc_diff = np.array([DIFF_ACC[DIFFS[x]] for x in range(3)], dtype=np.float32)[self.diff[ar, attacker]]
        wind_pen = 0.18 * np.abs(self.wind) / 160.0 * WIND[astra]
        iacc = INTENT_ACC[np.minimum(a_intent, 3)]
        p_hit = np.clip(acc_diff * iacc * (1 - wind_pen), 0.05, 0.97)
        dodge = (d_intent == 5) & (self.dodge_cd[ar, de] == 0) & (~self.horses_down[ar, de]) & (self.diff[ar, de] >= 0)
        p_hit = np.where(dodge, p_hit * 0.55, p_hit)
        self.dodge_cd[ar, de] = np.where(dodge, 3, np.maximum(self.dodge_cd[ar, de] - 1, 0))
        landed = fire & ~succeed & (r.random(n) < p_hit)
        base = DMG[astra] * INTENT_DMG[np.minimum(a_intent, 3)]
        # head / body hit the warrior; chariot / horses hit structures
        body_hit = landed & (a_intent < 2)
        dmg = np.where(body_hit, base, 0.0)
        self.hp[ar, de] -= dmg
        ch_hit = landed & (a_intent == 2) & (self.chariot[ar, de] > 0)
        self.chariot[ar, de] -= np.where(ch_hit, base / 60.0, 0.0)
        wrecked = ch_hit & (self.chariot[ar, de] <= 0)
        self.chariot[ar, de] = np.maximum(self.chariot[ar, de], 0)
        self.hp[ar, de] -= np.where(wrecked, 8.0, 0.0)
        self.stun[ar, de] += np.where(wrecked, 1, 0)
        hz = landed & (a_intent == 3) & ~self.horses_down[ar, de]
        self.horses_down[ar, de] |= hz & (r.random(n) < base / 25.0)
        self.stun[ar, de] += np.where(hz & self.horses_down[ar, de], 2, 0)
        self.tapas[ar, attacker] += np.where(body_hit, np.clip(dmg * 0.35, 3, 14), 0.0)
        self.hp = np.clip(self.hp, 0, HP)
        self.tapas = np.clip(self.tapas + 6.0, 0, TAPAS)
        self.stun[ar, attacker] = np.maximum(self.stun[ar, attacker] - 1, 0)

        # history: the opponent sees what this side did
        for who, other, kind in ((attacker, de, "atk"), (de, attacker, "ctr")):
            ev = np.zeros((n, HIST_DIM), dtype=np.float32)
            if kind == "atk":
                m = fire
                ev[np.nonzero(m)[0], astra[m]] = 1.0
            else:
                m = counter_try
                ev[np.nonzero(m)[0], np.maximum(d_astra, 0)[m]] = 1.0
                ev[m, -1] = 1.0
            roll = self.hist[ar, other]
            roll2 = np.concatenate([roll[:, 1:], ev[:, None]], axis=1)
            self.hist[ar, other] = np.where(m[:, None, None], roll2, roll)

        # rewards
        d_hp = (dmg + np.where(wrecked, 8.0, 0.0)) * 0.01
        rew[ar, attacker] += d_hp
        rew[ar, de] -= d_hp
        for si, name in enumerate(WARRIORS + [None]):
            st = STYLE.get(name) if name else None
            if not st:
                continue
            ma = self.warrior[ar, attacker] == si
            md = self.warrior[ar, de] == si
            if "counter" in st:
                rew[ar, de] += np.where(md & succeed, st["counter"], 0.0)
            if "heavy" in st:
                rew[ar, attacker] += np.where(ma & fire & (DMG[astra] >= 40), st["heavy"], 0.0)
            if "head" in st:
                rew[ar, attacker] += np.where(ma & fire & (a_intent == 0), st["head"], 0.0)
            if "attack" in st:
                rew[ar, attacker] += np.where(ma & fire, st["attack"], 0.0)
            if "structure" in st:
                rew[ar, attacker] += np.where(ma & fire & (a_intent >= 2), st["structure"], 0.0)
            if "vary" in st:
                l0, l1 = self.last[ar, attacker, 0], self.last[ar, attacker, 1]
                rew[ar, attacker] += np.where(ma & fire & (astra != 0) & (astra != l0) & (astra != l1), st["vary"], 0.0)
        # remember own astras
        l = self.last[ar, attacker]
        self.last[ar, attacker] = np.where(fire[:, None], np.stack([astra, l[:, 0]], axis=1), l)
        rew -= 0.002  # a faint hurry-up
        self.t += 1
        dead = (self.hp <= 0).any(axis=1)
        timeout = self.t >= MAX_EXCHANGES
        done = dead | timeout
        lead = self.hp[:, 0] - self.hp[:, 1]
        win0 = np.where(dead, self.hp[:, 0] > 0, lead > 0)
        term = np.where(win0, 1.0, -1.0) * np.where(dead, 1.0, 0.3)
        rew[:, 0] += np.where(done, term, 0.0)
        rew[:, 1] += np.where(done, -term, 0.0)
        # next shot's incoming info is set by the caller via set_incoming
        return rew, done, win0

    def set_incoming(self, attacker, a_astra, a_intent):
        """After the attacker chooses, publish the incoming astra for the defender's observation."""
        fire = (a_intent < 4) & (self.stun[np.arange(self.n), attacker] == 0)
        self.incoming = np.where(fire, a_astra, -1).astype(np.int32)
        self.eta = np.where(fire, 1.1 / np.maximum(SPEED[np.maximum(a_astra, 0)], 0.3), 0.0).astype(np.float32)
