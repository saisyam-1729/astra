"""Split the chariot sheet into rig layers (body, two wheels, flag cloth) for physics drawing.

The layer boxes were found by running SAM on a Kaggle GPU (tools/kaggle/parts) and checking
its overlays; the wheel circles and flag box below are those measurements in source pixels.
Run with:  python tools/build_rigs.py
Writes src/assets/sprites/chariot-{body,wheel-l,wheel-r,flag}.webp at half size. The body
keeps the full sheet frame (flag removed, wheels left underneath) so every layer maps back
to the original frame through the fractions printed as RIG constants in src/render/rigs.ts.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from build_sprites import cut_background

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "src" / "assets" / "sprites"
SCALE = 0.5

WHEELS = {"wheel-l": (1110, 1207, 268), "wheel-r": (1907, 1241, 227)}
FLAG = (430, 150, 1042, 470)  # x0, y0, x1, y1


def save(img: Image.Image, name: str) -> None:
    small = img.resize((round(img.width * SCALE), round(img.height * SCALE)), Image.LANCZOS)
    small.save(OUT / f"chariot-{name}.webp", "WEBP", quality=88, method=6)
    print(name, small.size)


def main() -> None:
    img = Image.open(ROOT / "Images" / "Charriot.png").convert("RGBA")
    cut = Image.fromarray(cut_background(np.asarray(img)), "RGBA")

    flag = cut.crop(FLAG)
    save(flag, "flag")

    for name, (cx, cy, r) in WHEELS.items():
        box = (cx - r, cy - r, cx + r, cy + r)
        crop = cut.crop(box)
        mask = Image.new("L", crop.size, 0)
        ImageDraw.Draw(mask).ellipse((0, 0, crop.width - 1, crop.height - 1), fill=255)
        a = np.minimum(np.asarray(crop)[..., 3], np.asarray(mask))
        arr = np.asarray(crop).copy()
        arr[..., 3] = a
        save(Image.fromarray(arr, "RGBA"), name)

    body = np.asarray(cut).copy()
    body[FLAG[1]:FLAG[3], FLAG[0]:FLAG[2], 3] = 0
    save(Image.fromarray(body, "RGBA"), "body")


if __name__ == "__main__":
    main()
