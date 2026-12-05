"""Cut the extra astra projectiles (Images/Gemini/AstrasAdditional.png) into one sprite sheet.

Six projectiles sit in rows on flat magenta: serpent, eagle, boulder, lightning, light disc,
sun. This keys the magenta out (un-premultiplying soft glows), crops each row to a shared
frame and stacks them in src/assets/sprites/astras2.webp (1 column x 6 rows).

Run with:  python tools/build_projectiles.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "Images" / "Gemini" / "AstrasAdditional.png"
OUT = ROOT / "src" / "assets" / "sprites" / "astras2.webp"
ROWS = 6
WIDTH = 896
BG = np.array([245.0, 2.0, 245.0])


def key(rgb: np.ndarray) -> np.ndarray:
    f = rgb.astype(np.float32)
    magenta = np.minimum(f[..., 0], f[..., 2]) - f[..., 1]
    alpha = 1.0 - np.clip((magenta - 40.0) / 170.0, 0.0, 1.0)
    a = alpha[..., None]
    col = np.where(a > 0.03, (f - (1.0 - a) * BG) / np.maximum(a, 0.03), f)
    return np.dstack([np.clip(col, 0, 255), alpha * 255]).astype(np.uint8)


def main() -> None:
    rgba = key(np.asarray(Image.open(SRC).convert("RGB")))
    h, w = rgba.shape[:2]
    rgba[int(h * 0.92):, int(w * 0.88):, 3] = 0  # generator's sparkle mark
    solid = (rgba[..., 3] > 90).sum(axis=1) > 25
    bands, start = [], None
    for y, on in enumerate(solid):
        if on and start is None:
            start = y
        elif not on and start is not None:
            if y - start > 25:
                bands.append((start, y))
            start = None
    # Merge bands closer than 30 px (a thin gap inside one projectile).
    merged = []
    for b in bands:
        if merged and b[0] - merged[-1][1] < 30:
            merged[-1] = (merged[-1][0], b[1])
        else:
            merged.append(b)
    print("rows", merged)
    assert len(merged) == ROWS, f"expected {ROWS} rows, found {len(merged)}"
    cols = np.where((rgba[..., 3] > 90).any(axis=0))[0]
    x0, x1 = cols.min(), cols.max() + 1
    scale = WIDTH / (x1 - x0)
    cell_h = int(max(b[1] - b[0] for b in merged) * scale) + 8
    sheet = Image.new("RGBA", (WIDTH, cell_h * ROWS), (0, 0, 0, 0))
    for i, (y0, y1) in enumerate(merged):
        crop = Image.fromarray(rgba[y0:y1, x0:x1], "RGBA")
        crop = crop.resize((WIDTH, max(1, round((y1 - y0) * scale))), Image.LANCZOS)
        sheet.paste(crop, (0, i * cell_h + (cell_h - crop.height) // 2))
    sheet.save(OUT, "WEBP", quality=86, method=6)
    print("sheet", sheet.size, OUT.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
