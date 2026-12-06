"""Cut each warrior's painted parts sheet into a rig atlas for src/render/partsrig.ts.

For every warrior: key the magenta, pick the parts by connected-component index, trim, store at half
size in src/assets/sprites/<id>-rig.webp and write joint positions to src/render/rigparts.generated.ts.
Arjuna's joints were measured by hand; for the others they are found from each piece's silhouette
(top/bottom centres for upper arms, the bulky end of a forearm is its elbow) with a few fixed fractions
for the shoulders and head. Run with:  python tools/build_part_rigs.py
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent
BG = np.array([254.0, 0.0, 249.0])
SCALE = 0.5
GEMINI = ROOT / "Images" / "Gemini"
OUT = ROOT / "src" / "assets" / "sprites"

# warrior -> sheet file, component indices (mask: magenta < 100), and optional hand-measured joints.
RIGS = {
    "arjuna": dict(
        file="Arjuna.png",
        parts=dict(head=1, torso=2, armFUp=3, armBUp=4, armBFore=5, armFFore=6, pants=16, skirt=17, sash=18),
        joints={
            "head": {"neck": (412, 440)},
            "torso": {"neck": (1070, 215), "hip": (1060, 575), "shoulderF": (1150, 292), "shoulderB": (950, 320)},
            "armFUp": {"top": (2135, 272), "bottom": (2150, 498)},
            "armBUp": {"top": (1460, 268), "bottom": (1470, 488)},
            "armBFore": {"elbow": (1700, 300), "hand": (1895, 360)},
            "armFFore": {"elbow": (2335, 300), "hand": (2600, 520)},
            "pants": {"waist": (1680, 760)},
            "skirt": {"waist": (330, 770)},
            "sash": {"knot": (1005, 790)},
        },
    ),
    "karna": dict(
        file="Karna.png",
        parts=dict(head=2, torso=1, armFUp=3, armBUp=4, armBFore=5, armFFore=7, pants=8, skirt=9, sash=11),
    ),
    "bheeshma": dict(
        file="Bheeshma.png",
        parts=dict(head=1, torso=2, armFUp=3, armBUp=4, armBFore=5, armFFore=6, pants=18, skirt=17, sash=20),
    ),
    "drona": dict(
        file="DronaParts.png",
        parts=dict(head=1, torso=2, armFUp=3, armBUp=4, armBFore=5, armFFore=6, pants=7, skirt=8, sash=9),
    ),
    "ravana": dict(
        file="RavavanaParts.png",
        parts=dict(head=1, torso=2, armFUp=3, armBUp=4, armBFore=6, armFFore=5, pants=8, skirt=9, sash=10),
    ),
    "bhagadatta": dict(
        file="Bhagadatta.png",
        parts=dict(head=1, torso=2, armFUp=3, armBUp=4, armBFore=6, armFFore=5, pants=7, skirt=8, sash=9),
    ),
    # The back forearm and sash on this sheet are buried in a stray ghost image, so the back arm reuses
    # the front forearm and the sash comes from Ravana's sheet (same crimson and gold).
    "kumbhakarna": dict(
        file="KhumbakarnaParts.png",
        parts=dict(head=1, torso=2, armFUp=6, armBUp=5, armBFore=("KhumbakarnaParts.png", 39), armFFore=39, pants=47, skirt=48, sash=("RavavanaParts.png", 10)),
    ),
    "ekalavya": dict(
        file="EkalavyaParts.png",
        parts=dict(head=1, torso=2, armFUp=3, armBUp=4, armBFore=6, armFFore=5, pants=8, skirt=9, sash=10),
    ),
    "indrajit": dict(
        file="Indrajeet.png",
        parts=dict(head=1, torso=2, armFUp=3, armBUp=4, armBFore=6, armFFore=5, pants=7, skirt=8, sash=9),
    ),
    "uttara": dict(
        file="UttaraParts.png",
        parts=dict(head=1, torso=2, armFUp=3, armBUp=4, armBFore=12, armFFore=11, pants=15, skirt=16, sash=17),
    ),
    "jayadratha": dict(
        file="JayadrathaParts.png",
        parts=dict(head=1, torso=2, armFUp=3, armBUp=4, armBFore=6, armFFore=5, pants=8, skirt=9, sash=10),
    ),
    "ashwathama": dict(
        file="AshwathamaParts.png",
        parts=dict(head=1, torso=2, armFUp=4, armBUp=3, armBFore=8, armFFore=7, pants=10, skirt=11, sash=12),
    ),
}


def key(rgb: np.ndarray) -> np.ndarray:
    f = rgb.astype(np.float32)
    magenta = np.minimum(f[..., 0], f[..., 2]) - f[..., 1]
    alpha = 1.0 - np.clip((magenta - 50.0) / 150.0, 0.0, 1.0)
    a = alpha[..., None]
    col = np.where(a > 0.02, (f - (1.0 - a) * BG) / np.maximum(a, 0.02), f)
    return np.dstack([np.clip(col, 0, 255), alpha * 255]).astype(np.uint8)


def crop_component(rgba, lab, idx, pad=6):
    sl = ndi.find_objects(lab)[idx - 1]
    y0, y1 = max(0, sl[0].start - pad), min(rgba.shape[0], sl[0].stop + pad)
    x0, x1 = max(0, sl[1].start - pad), min(rgba.shape[1], sl[1].stop + pad)
    sub = rgba[y0:y1, x0:x1].copy()
    near = ndi.binary_dilation(lab[y0:y1, x0:x1] == idx, iterations=pad)
    sub[..., 3] = np.where(near, sub[..., 3], 0)
    return sub, (x0, y0)


def row_center(alpha, y):
    xs = np.where(alpha[y] > 128)[0]
    return float(xs.mean()) if len(xs) else alpha.shape[1] / 2


HEAD_NECK = {"karna": (0.62, 0.66), "bheeshma": (0.60, 0.66), "ashwathama": (0.62, 0.86), "drona": (0.66, 0.60), "ravana": (0.62, 0.80), "bhagadatta": (0.60, 0.82), "kumbhakarna": (0.58, 0.82), "ekalavya": (0.62, 0.82), "indrajit": (0.58, 0.80), "uttara": (0.55, 0.84), "jayadratha": (0.60, 0.82)}
wid_hint = ""


def auto_joints(name, sub):
    a = sub[..., 3]
    h, w = a.shape
    ys, xs = np.where(a > 128)
    top, bot = int(ys.min()), int(ys.max())
    if name in ("armFUp", "armBUp"):
        return {"top": (row_center(a, top + 6), top + 6), "bottom": (row_center(a, bot - 6), bot - 6)}
    if name in ("armFFore", "armBFore"):
        pts = np.column_stack([xs, ys]).astype(np.float32)
        c = pts.mean(axis=0)
        _, _, vt = np.linalg.svd(pts - c, full_matrices=False)
        ax = vt[0]
        proj = (pts - c) @ ax
        ends = []
        for sgn in (-1, 1):
            sel = pts[proj * sgn > np.percentile(proj * sgn, 99)]
            ends.append(sel.mean(axis=0))
        mass = []
        for e in ends:
            d = np.hypot(pts[:, 0] - e[0], pts[:, 1] - e[1])
            mass.append((d < 50).sum())
        elbow, hand = (ends[0], ends[1]) if mass[0] > mass[1] else (ends[1], ends[0])
        # pull each joint 12% in along the bone so the pivots sit inside the silhouette
        e2 = elbow + (hand - elbow) * 0.14
        h2 = hand + (elbow - hand) * 0.10
        return {"elbow": (float(e2[0]), float(e2[1])), "hand": (float(h2[0]), float(h2[1]))}
    if name == "torso":
        return {
            "neck": (row_center(a, top + 4), top + 4),
            "hip": (row_center(a, bot - 6), bot - 6),
            "shoulderF": (w * 0.80, h * 0.26),
            "shoulderB": (w * 0.20, h * 0.30),
        }
    if name == "head":
        fx, fy = HEAD_NECK.get(wid_hint, (0.68, 0.66))
        return {"neck": (w * fx, h * fy)}
    if name in ("pants", "skirt"):
        return {"waist": (row_center(a, top + 6), top + 6)}
    if name == "sash":
        return {"knot": (w * 0.74, h * 0.09)}
    return {}


def build(wid, cfg):
    global wid_hint
    wid_hint = wid
    cache = {}

    def load(fname):
        if fname not in cache:
            rgb = np.asarray(Image.open(GEMINI / fname).convert("RGB"))
            f = rgb.astype(np.float32)
            solid = (np.minimum(f[..., 0], f[..., 2]) - f[..., 1]) < 100
            solid[int(1536 * 0.88):, int(2752 * 0.93):] = False
            cache[fname] = (key(rgb), ndi.label(solid)[0])
        return cache[fname]

    rgba, lab = load(cfg["file"])
    crops = []
    for name, idx in cfg["parts"].items():
        if isinstance(idx, tuple):
            r2, l2 = load(idx[0])
            sub, org = crop_component(r2, l2, idx[1])
            crops.append((name, org, sub))
            continue
        if idx == "legs":
            a, b, c = cfg["legs"]
            la, (ax, ay) = crop_component(rgba, lab, a)
            lb, (bx, by) = crop_component(rgba, lab, b)
            lc, (cx, cy) = crop_component(rgba, lab, c)
            # leg b with its boot keeps the sheet's own arrangement; leg a is moved in beside it
            x0 = min(bx, cx, ax + 260)
            y0 = min(ay, by, cy)
            x1 = max(bx + lb.shape[1], cx + lc.shape[1], ax + 260 + la.shape[1])
            y1 = max(ay + la.shape[0], by + lb.shape[0], cy + lc.shape[0])
            canvas = np.zeros((y1 - y0, x1 - x0, 4), np.uint8)
            for img, (ox, oy) in ((la, (ax + 260, ay)), (lb, (bx, by)), (lc, (cx, cy))):
                dst = canvas[oy - y0:oy - y0 + img.shape[0], ox - x0:ox - x0 + img.shape[1]]
                m = img[..., 3] > dst[..., 3]
                dst[m] = img[m]
            sub, org = canvas, (x0, y0)
        else:
            sub, org = crop_component(rgba, lab, idx)
        crops.append((name, org, sub))
    atlas_w = max(round(s.shape[1] * SCALE) for _, _, s in crops)
    atlas_h = sum(round(s.shape[0] * SCALE) + 2 for _, _, s in crops)
    atlas = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    meta, y = {}, 0
    for name, (ox, oy), sub in crops:
        im = Image.fromarray(sub, "RGBA")
        im = im.resize((round(sub.shape[1] * SCALE), round(sub.shape[0] * SCALE)), Image.LANCZOS)
        atlas.paste(im, (0, y))
        if "joints" in cfg and name in cfg["joints"]:
            joints = {k: [round((jx - ox) * SCALE, 1), round((jy - oy) * SCALE, 1)] for k, (jx, jy) in cfg["joints"][name].items()}
        else:
            joints = {k: [round(jx * SCALE, 1), round(jy * SCALE, 1)] for k, (jx, jy) in auto_joints(name, sub).items()}
        meta[name] = {"x": 0, "y": y, "w": im.width, "h": im.height, "joints": joints}
        y += im.height + 2
    atlas.save(OUT / f"{wid}-rig.webp", "WEBP", quality=88, method=6)
    print(wid, atlas.size)
    return meta


def main() -> None:
    all_meta = {wid: build(wid, cfg) for wid, cfg in RIGS.items()}
    ts = "// Generated by tools/build_part_rigs.py; do not edit by hand.\nexport const RIG_PARTS = " + json.dumps(all_meta, indent=2) + " as const;\n"
    (ROOT / "src" / "render" / "rigparts.generated.ts").write_text(ts, encoding="utf8")


if __name__ == "__main__":
    main()
