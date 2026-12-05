"""Cut the Gemini battlefield sheet (Images/Gemini/Scenes.png) into parallax layers.

The sheet holds five stacked layers on flat magenta: sky, mountains, camp, ground, foreground.
This keys out the magenta (un-premultiplying soft edges), finds each layer's rows, and writes
src/assets/sprites/scene-<name>.webp scaled to a common width.

Run with:  python tools/build_scenes.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "Images" / "Gemini" / "Scenes.png"
OUT = ROOT / "src" / "assets" / "sprites"
NAMES = ["sky", "mountains", "camp", "ground", "fore"]
WIDTH = 1600
BG = np.array([254.0, 0.0, 249.0])


def key(rgb: np.ndarray) -> np.ndarray:
    f = rgb.astype(np.float32)
    magenta = np.minimum(f[..., 0], f[..., 2]) - f[..., 1]
    alpha = 1.0 - np.clip((magenta - 50.0) / 150.0, 0.0, 1.0)
    a = alpha[..., None]
    col = np.where(a > 0.02, (f - (1.0 - a) * BG) / np.maximum(a, 0.02), f)
    return np.dstack([np.clip(col, 0, 255), alpha * 255]).astype(np.uint8)


def bands(opaque: np.ndarray, min_count: int, gap: int):
    rows = opaque.sum(axis=1) > min_count
    out, start, last = [], None, None
    for y, on in enumerate(rows):
        if on:
            if start is None:
                start = y
            last = y
        elif start is not None and y - last > gap:
            out.append((start, last + 1))
            start = None
    if start is not None:
        out.append((start, last + 1))
    return [b for b in out if b[1] - b[0] > 40]


def main() -> None:
    rgb = np.asarray(Image.open(SRC).convert("RGB"))
    rgba = key(rgb)
    h, w = rgba.shape[:2]
    rgba[int(h * 0.88):, int(w * 0.93):, 3] = 0  # generator's sparkle mark
    opaque = rgba[..., 3] > 128
    found = bands(opaque, 150, 10)
    print("bands", found)
    assert len(found) == len(NAMES), "expected five layers"
    for name, (y0, y1) in zip(NAMES, found):
        strip = rgba[y0:y1]
        cols = np.where((strip[..., 3] > 128).any(axis=0))[0]
        x0, x1 = (cols.min(), cols.max() + 1)
        if name == "mountains":
            x0, x1 = x0 + 90, x1 - 90  # drop the purple haze at the cut ends
        if name == "fore":
            x1 = min(x1, int(w * 0.93))
        crop = Image.fromarray(strip[:, x0:x1], "RGBA")
        size = (WIDTH, round(crop.height * WIDTH / crop.width))
        crop = crop.resize(size, Image.LANCZOS)
        crop.save(OUT / f"scene-{name}.webp", "WEBP", quality=84, method=6)
        print(name, (x0, y0, x1, y1), "->", size, (OUT / f"scene-{name}.webp").stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
