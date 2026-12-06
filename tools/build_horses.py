"""Cut the chariot horse team out of Images/Gemini/HorsesAssembled.png into one atlas.

Pieces (all keyed from magenta, un-premultiplied, half size): the harnessed pair (body), a standing
hind-leg pair, a standing foreleg pair, and a foreleg pair with one hoof raised for pawing.
Run with:  python tools/build_horses.py
Writes src/assets/sprites/horses.webp and prints the atlas layout used by src/render/horses.ts.
"""
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = Path(__file__).resolve().parent.parent
BG = np.array([254.0, 0.0, 249.0])
SCALE = 0.5

# (name, x0, y0, x1, y1) in source pixels of the 2752x1536 sheet.
PIECES = [
    ("body", 76, 308, 1488, 947),
    ("hind", 94, 949, 401, 1486),
    ("fore", 734, 981, 979, 1490),
    ("paw", 1029, 968, 1374, 1485),
]


def key(rgb: np.ndarray) -> np.ndarray:
    f = rgb.astype(np.float32)
    magenta = np.minimum(f[..., 0], f[..., 2]) - f[..., 1]
    alpha = 1.0 - np.clip((magenta - 50.0) / 150.0, 0.0, 1.0)
    a = alpha[..., None]
    col = np.where(a > 0.02, (f - (1.0 - a) * BG) / np.maximum(a, 0.02), f)
    return np.dstack([np.clip(col, 0, 255), alpha * 255]).astype(np.uint8)


def main() -> None:
    rgb = np.asarray(Image.open(ROOT / "Images" / "Gemini" / "HorsesAssembled.png").convert("RGB"))
    rgba = key(rgb)
    solid = rgba[..., 3] > 128
    solid[int(1536 * 0.88):, int(2752 * 0.93):] = False
    crops = []
    for name, x0, y0, x1, y1 in PIECES:
        sub = rgba[y0:y1, x0:x1].copy()
        mask = solid[y0:y1, x0:x1]
        lab, n = ndi.label(mask)
        if n > 1:
            sizes = ndi.sum(mask, lab, range(1, n + 1))
            if name == "body":  # the crop clips neighbouring heads: keep only the harnessed pair
                keep = lab == (int(np.argmax(sizes)) + 1)
            else:  # leg groups: keep every blob that is not tiny debris
                keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s > 3000])
            sub[..., 3] = np.where(keep, sub[..., 3], 0)
        img = Image.fromarray(sub, "RGBA")
        crops.append((name, img.resize((round(img.width * SCALE), round(img.height * SCALE)), Image.LANCZOS)))
    w = max(c.width for _, c in crops)
    h = sum(c.height for _, c in crops)
    atlas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    y = 0
    for name, c in crops:
        atlas.paste(c, (0, y))
        print(f'  {name}: {{ x: 0, y: {y}, w: {c.width}, h: {c.height} }},')
        y += c.height
    print("atlas", atlas.size)
    atlas.save(ROOT / "src" / "assets" / "sprites" / "horses.webp", "WEBP", quality=88, method=6)


if __name__ == "__main__":
    main()
