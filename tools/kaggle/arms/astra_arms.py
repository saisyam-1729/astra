"""Kaggle GPU job: cut each warrior's drawing arm out with point-prompted SAM.

For every (cell, positive/negative points) below, SAM proposes three masks; all three are saved
as RGBA cut-outs plus an overlay so the best one can be chosen by eye (see tools/build_arms.py).
"""
import glob, json, os
import numpy as np
import torch
from PIL import Image
from transformers import SamModel, SamProcessor

OUT = "/kaggle/working/out"
os.makedirs(OUT, exist_ok=True)
ART = os.path.dirname(glob.glob("/kaggle/input/**/Warriors.png", recursive=True)[0])
img = Image.open(os.path.join(ART, "Warriors.png")).convert("RGB")
CW = img.width // 4

# cell -> (positive points on the arm, negative points on torso/head), in cell pixels.
PROMPTS = json.loads(os.environ.get("ARM_PROMPTS", "null") or "null") or {
    0: ([[190, 590], [260, 575], [335, 592]], [[400, 650], [370, 500], [330, 740]]),
    1: ([[120, 575], [200, 545], [265, 525]], [[350, 610], [400, 660], [380, 470]]),
    3: ([[250, 715], [150, 700], [110, 660]], [[390, 640], [340, 520], [330, 780]]),
}

dev = "cuda" if torch.cuda.is_available() else "cpu"
proc = SamProcessor.from_pretrained("facebook/sam-vit-large")
model = SamModel.from_pretrained("facebook/sam-vit-large").to(dev).eval()

for cell, (pos, neg) in PROMPTS.items():
    cell = int(cell)
    crop = img.crop((cell * CW, 0, (cell + 1) * CW, img.height))
    pts = [pos + neg]
    labels = [[1] * len(pos) + [0] * len(neg)]
    inp = proc(crop, input_points=[pts], input_labels=labels, return_tensors="pt").to(dev)
    with torch.no_grad():
        out = model(**inp, multimask_output=True)
    masks = proc.image_processor.post_process_masks(out.pred_masks.cpu(), inp["original_sizes"].cpu(), inp["reshaped_input_sizes"].cpu())[0][0]
    scores = out.iou_scores.cpu().numpy().ravel()
    arr = np.asarray(crop)
    for k in range(masks.shape[0]):
        m = masks[k].numpy().astype(bool)
        over = arr.copy().astype(np.float32)
        over[m] = over[m] * 0.3 + np.array([255, 60, 60]) * 0.7
        for x, y in pos:
            over[max(0, y - 6):y + 6, max(0, x - 6):x + 6] = [0, 255, 0]
        for x, y in neg:
            over[max(0, y - 6):y + 6, max(0, x - 6):x + 6] = [0, 120, 255]
        Image.fromarray(over.clip(0, 255).astype(np.uint8)).crop((0, 300, 560, 950)).save(f"{OUT}/arm{cell}_{k}_overlay.png")
        Image.fromarray((m * 255).astype(np.uint8)).save(f"{OUT}/arm{cell}_{k}_mask.png")
        print(cell, k, int(m.sum()), float(scores[k]), flush=True)
