"""Shared definition of the policy's inputs, outputs and weight layout.

mobile/scripts/ai_policy.gd mirrors every constant here; tests/ai_policy_tests.gd checks the two agree
by running the exported weights against a golden vector produced by export.py.
"""
import json
import os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
DATA = json.load(open(os.path.join(ROOT, "mobile", "data", "astra_data.json"), encoding="utf-8"))

ASTRAS = DATA["astraOrder"]  # 23 ids, "basic" first
N_ASTRA = len(ASTRAS)
WARRIORS = DATA["warriorOrder"]  # 10 ids
DIFFS = ["easy", "normal", "hard"]
INTENTS = ["head", "body", "chariot", "horses", "intercept", "wait"]
N_INTENT = len(INTENTS)
SEALS = ["brahma", "narayana", "pashupata", "vasavi", "vaishnava", "brahmashira"]
SUPREME = set(DATA["supremeAstras"])

# --- inputs -----------------------------------------------------------------------------------------
# obs[0..45]: see OBS_NAMES. cond: warrior one-hot (10) + difficulty one-hot (3). history: the player's
# last HIST_LEN astra events, each 23 astra one-hot + 1 "was a counter" flag.
OBS_NAMES = (
    ["own_hp", "foe_hp", "own_chariot", "foe_chariot", "own_horses_down", "foe_horses_down",
     "own_tapas", "foe_tapas", "wind", "defending", "incoming_eta", "incoming_supreme",
     "own_stun", "foe_stun", "time"]
    + ["seal_" + s for s in SEALS]
    + ["incoming_" + a for a in ASTRAS]
    + ["tier", "distance"]
)
N_OBS = len(OBS_NAMES)  # 46
N_COND = len(WARRIORS) + len(DIFFS)  # 13
N_IN = N_OBS + N_COND  # 59
HIST_LEN = 6
HIST_DIM = N_ASTRA + 1  # 24

# --- network ----------------------------------------------------------------------------------------
H1 = 160
GRU_H = 48
H2 = 160
H3 = 128

# Order matters: this is the order tensors are laid out in ai_policy.bin.
LAYERS = [
    ("fc1.w", (H1, N_IN)), ("fc1.b", (H1,)),
    ("gru.wih", (3 * GRU_H, HIST_DIM)), ("gru.whh", (3 * GRU_H, GRU_H)),
    ("gru.bih", (3 * GRU_H,)), ("gru.bhh", (3 * GRU_H,)),
    ("fc2.w", (H2, H1 + GRU_H)), ("fc2.b", (H2,)),
    ("fc3.w", (H3, H2)), ("fc3.b", (H3,)),
    ("ha.w", (N_ASTRA, H3)), ("ha.b", (N_ASTRA,)),
    ("hi.w", (N_INTENT, H3)), ("hi.b", (N_INTENT,)),
]

# Per-warrior style shaping used while training (reward added per event). Gives one model distinct
# temperaments: patient counter-puncher Bhishma, gambling Karna, deceptive Indrajit...
STYLE = {
    "bhishma": {"counter": 0.25},   # patient: lives by answering astras
    "karna": {"heavy": 0.15},       # high-risk: reaches for the heavy astras
    "indrajit": {"vary": 0.10},     # deceptive: never repeats himself
    "drona": {"structure": 0.20},   # tactician: breaks chariots and horses
    "ashwatthama": {"head": 0.10},  # reckless: hunts the head
    "ravana": {"heavy": 0.08},
}

# Difficulty handicaps applied inside the simulator (and mirrored by sampling temperature in game).
DIFF_ACC = {"easy": 0.7, "normal": 0.88, "hard": 1.0}
DIFF_REACT = {"easy": 0.5, "normal": 0.78, "hard": 0.95}


def tier_cost_cap(tier):
    """Chapter tier 1..5 (the ladder's diff): early foes cannot afford the costly astras (as in AiBrain)."""
    if tier < 2:
        return 24.99
    if tier < 3:
        return 34.99
    if tier < 4:
        return 54.99
    return 1e9
