"""Kaggle GPU job: split Astra's painted sheets into movable parts with SAM.

Reads the four sheets from the private dataset `astra-art`, crops each cell, runs SAM's
automatic mask generator and writes, per cell:
  <sheet>_<cell>_overlay.png   colour-coded preview of every mask
  <sheet>_<cell>_m<NN>.png     RGBA cut-out of one part (cropped to its bounding box)
  manifest.json                bbox/area/score for every part, in sheet pixel coordinates
"""
import glob, json, os, sys
import numpy as np
from PIL import Image

OUT = "/kaggle/working/out"
os.makedirs(OUT, exist_ok=True)

src = glob.glob("/kaggle/input/**/Warriors.png", recursive=True)
if not src:
    print(os.popen("find /kaggle/input -maxdepth 3").read()); sys.exit("dataset not mounted")
ART = os.path.dirname(src[0])

import torch
from transformers import pipeline
dev = 0 if torch.cuda.is_available() else -1
print("cuda", torch.cuda.is_available(), torch.cuda.get_device_name(0) if dev == 0 else "")
gen = pipeline("mask-generation", model="facebook/sam-vit-large", device=dev)

# (file, columns, rows)
SHEETS = [("Warriors", 4, 1), ("Bows", 4, 1), ("Astras", 1, 6), ("Charriot", 1, 1)]
manifest = []
rng = np.random.default_rng(7)

for name, cols, rows in SHEETS:
    img = Image.open(os.path.join(ART, name + ".png")).convert("RGB")
    W, H = img.size
    cw, ch = W // cols, H // rows
    for r in range(rows):
        for c in range(cols):
            cell = img.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
            tag = f"{name}_{r * cols + c}"
            res = gen(cell, points_per_batch=64, pred_iou_thresh=0.86,
                      stability_score_thresh=0.90, crops_n_layers=0)
            masks = sorted(res["masks"], key=lambda m: -int(np.asarray(m).sum()))
            scores = res.get("scores", [None] * len(masks))
            arr = np.asarray(cell).astype(np.float32)
            over = arr.copy()
            kept = 0
            for k, m in enumerate(masks[:60]):
                m = np.asarray(m).astype(bool)
                area = int(m.sum())
                if area < 400 or area > 0.85 * cw * ch:
                    continue
                ys, xs = np.where(m)
                x0, x1, y0, y1 = int(xs.min()), int(xs.max()) + 1, int(ys.min()), int(ys.max()) + 1
                rgba = np.dstack([np.asarray(cell), (m * 255).astype(np.uint8)])[y0:y1, x0:x1]
                Image.fromarray(rgba, "RGBA").save(f"{OUT}/{tag}_m{kept:02d}.png")
                over[m] = over[m] * 0.45 + rng.integers(40, 255, 3) * 0.55
                manifest.append(dict(sheet=name, cell=r * cols + c, part=kept, area=area,
                                     bbox=[c * cw + x0, r * ch + y0, c * cw + x1, r * ch + y1],
                                     score=None if scores[k] is None else float(scores[k])))
                kept += 1
            Image.fromarray(over.clip(0, 255).astype(np.uint8)).save(f"{OUT}/{tag}_overlay.png")
            print(tag, "parts", kept, flush=True)
            torch.cuda.empty_cache()

json.dump(manifest, open(f"{OUT}/manifest.json", "w"), indent=1)
print("done", len(manifest))
