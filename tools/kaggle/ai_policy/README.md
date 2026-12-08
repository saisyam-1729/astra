# Learned opponent policy (Milestone 11)

A ~78K-parameter GRU + MLP that decides **which astra, what to aim at, whether to counter and when to
hold**. Exact aim, wind and lead stay with the deterministic `Ballistics` solver, and every choice is
masked to legal, affordable, unsealed astras, so the model cannot invent an illegal move.

| file | role |
| --- | --- |
| `spec.py` | the contract: observation layout, conditioning, history, network shapes, style shaping |
| `sim.py` | vectorised combat-matrix simulator (one exchange per step: attack, then counter/dodge) |
| `train.py` | self-play PPO, conditioned on (warrior, difficulty); 20% of duels face a random legal player |
| `export.py` | float16 weights -> `mobile/data/ai_policy.bin` + `.json`, plus a golden vector for the tests |
| `eval.py` | win rate vs random legal play per difficulty, and per-warrior style statistics |

## Train

```bash
pip install torch numpy
python train.py --iters 320 --save-pt            # CPU: about 13 minutes
DEVICE=cuda python train.py --iters 3000 --envs 1024 --save-pt   # on a Kaggle GPU for a stronger run
python eval.py --pt ../../../mobile/data/ai_policy.pt
```

On Kaggle: add this folder and `mobile/data/astra_data.json` as a dataset (keep the repository layout:
`mobile/data/astra_data.json` is read relative to `tools/kaggle/ai_policy/`), run `train.py`, and
download `ai_policy.bin`, `ai_policy.json` and `ai_policy_golden.json` into `mobile/data/`.

## Contract with the game

`mobile/scripts/ai_policy.gd` mirrors `spec.py` (59 inputs = 46 observation + 13 conditioning; the
player's last 6 astra events feed the GRU). `tests/ai_policy_tests.gd` runs the exported weights against
the golden vector, so any drift between Python and GDScript fails CI. If you change `spec.py`, change
`ai_policy.gd` and retrain.

Players can switch back to the rule-based `AiBrain` in Settings (Opponent AI: classic); it is also the
automatic fallback when the weights are not bundled.
