"""Prepare the Gemini effects sheet (Images/Gemini/Effects.png) for additive drawing.

Clears the generator's sparkle mark and fades every 4x4 cell toward black at its edge, so
glows that were clipped by the cell boundary do not show a hard square when drawn additively.
Run with:  python tools/build_effects.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
GRID = 4


SHEETS = [("Effects.png", "effects.webp"), ("Effects3.png", "effects2.webp")]


def main() -> None:
    for src, dst in SHEETS:
        build(src, dst)


def build(src: str, dst: str) -> None:
    a = np.asarray(Image.open(ROOT / "Images" / "Gemini" / src).convert("RGB")).astype(np.float32)
    a[1840:, 1840:] = 0
    n = a.shape[0] // GRID
    yy, xx = np.mgrid[0:n, 0:n]
    r = np.hypot(xx - n / 2 + 0.5, yy - n / 2 + 0.5) / (n / 2)
    fade = np.clip((1.0 - r) / 0.28, 0, 1) ** 1.5  # full strength inside 72% of the radius
    for j in range(GRID):
        for i in range(GRID):
            a[j * n:(j + 1) * n, i * n:(i + 1) * n] *= fade[..., None]
    img = Image.fromarray(a.clip(0, 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS)
    img.save(ROOT / "src" / "assets" / "sprites" / dst, "WEBP", quality=86, method=6)


if __name__ == "__main__":
    main()
