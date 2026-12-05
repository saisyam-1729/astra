"""Pre-process the source sprite sheets in Images/ into small transparent WebP files.

The source PNGs are large (about 5 MB each) and have a near-black background. This script
does once, at build time, what the game used to do in the browser on every load:

  1. Treat near-black pixels connected to the image border as background and make them
     transparent (4-connected flood fill, same thresholds as before).
  2. Clear the bottom-right corner (a stray mark on every sheet).
  3. Downscale by SCALE and save as WebP with alpha into src/assets/sprites/.

Run with:  python tools/build_sprites.py
Requires:  Pillow, numpy, scipy
"""

from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "Images"
OUT = ROOT / "src" / "assets" / "sprites"

# Output name -> source file. Cells are computed from the sheet size at runtime,
# so any uniform scale keeps the grid intact.
SHEETS = {
    "warriors": "Warriors.png",
    "bows": "Bows.png",
    "astras": "Astras.png",
    "chariot": "Charriot.png",
}
SCALE = 0.5
QUALITY = 88

# Same background test the runtime used: dark and nearly grey.
BG_MAX = 34
BG_SPREAD = 18


def cut_background(rgba: np.ndarray) -> np.ndarray:
    rgb = rgba[..., :3].astype(np.int16)
    mx = rgb.max(axis=2)
    mn = rgb.min(axis=2)
    bg = (mx < BG_MAX) & ((mx - mn) < BG_SPREAD)

    # Label 4-connected background regions; keep only those touching the border.
    labels, _ = ndimage.label(bg, structure=[[0, 1, 0], [1, 1, 1], [0, 1, 0]])
    border = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    border = border[border != 0]
    outside = np.isin(labels, border)

    out = rgba.copy()
    out[outside, 3] = 0
    h, w = bg.shape
    out[int(h * 0.8):, int(w * 0.86):, 3] = 0
    return out


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for name, file in SHEETS.items():
        src = SRC / file
        img = Image.open(src).convert("RGBA")
        cut = Image.fromarray(cut_background(np.asarray(img)), "RGBA")
        size = (round(cut.width * SCALE), round(cut.height * SCALE))
        small = cut.resize(size, Image.LANCZOS)
        dst = OUT / f"{name}.webp"
        small.save(dst, "WEBP", quality=QUALITY, method=6, exact=False)
        print(f"{file}: {img.width}x{img.height} {src.stat().st_size // 1024} KB"
              f" -> {dst.name}: {size[0]}x{size[1]} {dst.stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
