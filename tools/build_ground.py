"""Cut the painted ground out of Images/Gemini/Scenes-Ground.png (the lowest layer on magenta).

Keys out the magenta (un-premultiplying soft edges), crops to the ground band, scales to 1600 wide
and writes src/assets/sprites/ground.webp. The renderer mirrors alternate tiles, so no seam work is needed.
Run with:  python tools/build_ground.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
BG = np.array([254.0, 0.0, 249.0])
WIDTH = 640


def main() -> None:
    f = np.asarray(Image.open(ROOT / "Images" / "Gemini" / "Scenes-Ground.png").convert("RGB")).astype(np.float32)
    h, w, _ = f.shape
    magenta = np.minimum(f[..., 0], f[..., 2]) - f[..., 1]
    alpha = 1.0 - np.clip((magenta - 50.0) / 150.0, 0.0, 1.0)
    a = alpha[..., None]
    col = np.where(a > 0.02, (f - (1.0 - a) * BG) / np.maximum(a, 0.02), f)
    rgba = np.dstack([np.clip(col, 0, 255), alpha * 255]).astype(np.uint8)
    rgba[int(h * 0.88):, int(w * 0.93):, 3] = 0  # generator sparkle mark
    # the mountains strip ends at ~y=636 in the 2752x1536 sheet; the ridge of the ground starts right below it
    y0 = 642
    # sparkle block -> dark fill (the art's bottom is near black)
    rgba[int(h * 0.88):, int(w * 0.93):, :3] = (18, 10, 12)
    rgba[int(h * 0.88):, int(w * 0.93):, 3] = 255
    # keep the flat middle of the ridge so the ground does not rise behind the chariots
    x0, x1 = int(w * 0.07), int(w * 0.42)
    crop = rgba[y0:, x0:x1, :]
    # keep the (light) bottom sparkle region out: the art's bottom edge is dark, so it is safe
    img = Image.fromarray(crop, "RGBA")
    img = img.resize((WIDTH, round(img.height * WIDTH / img.width)), Image.LANCZOS)
    img.save(ROOT / "src" / "assets" / "sprites" / "ground.webp", "WEBP", quality=84, method=6)
    al = np.asarray(img)[..., 3]
    ridge = np.array([np.argmax(al[:, x] > 128) for x in range(al.shape[1])])
    print("ground", y0, "->", img.size, "mean ridge", float(ridge.mean()), "min", int(ridge.min()), "max", int(ridge.max()))


if __name__ == "__main__":
    main()
