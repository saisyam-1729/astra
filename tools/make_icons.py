"""Generate the PWA icons (public/icon-192.png, icon-512.png, icon-maskable-512.png).

A gold bow and arrow over the game's dusk sky. The maskable icon keeps the artwork inside
the central safe zone so platform masks never clip it.

Run with:  python tools/make_icons.py
Requires:  Pillow
"""

import math
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "public"
GOLD = (240, 215, 140, 255)
SIZE = 1024  # draw large, then downsample for smooth edges


def sky() -> Image.Image:
    img = Image.new("RGBA", (SIZE, SIZE))
    px = img.load()
    top, mid, bot = (22, 10, 38), (92, 38, 78), (214, 112, 64)
    for y in range(SIZE):
        t = y / (SIZE - 1)
        a, b, u = (top, mid, t / 0.6) if t < 0.6 else (mid, bot, (t - 0.6) / 0.4)
        c = tuple(round(a[i] + (b[i] - a[i]) * u) for i in range(3)) + (255,)
        for x in range(SIZE):
            px[x, y] = c
    return img


def artwork(scale: float) -> Image.Image:
    layer = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx = cy = SIZE / 2
    r = SIZE * 0.34 * scale
    w = max(6, round(SIZE * 0.035 * scale))

    # Bow: a left-facing arc (limbs curve away from the string on the right).
    box = [cx - r * 1.05 - r * 0.25, cy - r, cx + r * 0.85 - r * 0.25, cy + r]
    d.arc(box, start=-62, end=62, fill=GOLD, width=w)
    top_x = (box[0] + box[2]) / 2 + (box[2] - box[0]) / 2 * math.cos(math.radians(-62))
    top_y = cy + r * math.sin(math.radians(-62))
    bot_y = cy + r * math.sin(math.radians(62))
    d.line([(top_x, top_y), (top_x, bot_y)], fill=(255, 238, 190, 255), width=max(2, w // 3))

    # Arrow: shaft, head and fletching pointing right.
    x0, x1 = cx - r * 0.95, cx + r * 1.15
    d.line([(x0, cy), (x1, cy)], fill=GOLD, width=w)
    hs = r * 0.22
    d.polygon([(x1 + hs * 1.1, cy), (x1 - hs * 0.5, cy - hs), (x1 - hs * 0.5, cy + hs)], fill=GOLD)
    for dx in (0, r * 0.14):
        d.line([(x0 + dx, cy), (x0 - r * 0.12 + dx, cy - r * 0.14)], fill=GOLD, width=max(3, w // 2))
        d.line([(x0 + dx, cy), (x0 - r * 0.12 + dx, cy + r * 0.14)], fill=GOLD, width=max(3, w // 2))
    return layer


def render(scale: float, rounded: bool) -> Image.Image:
    img = sky()
    img.alpha_composite(artwork(scale))
    if rounded:
        mask = Image.new("L", (SIZE, SIZE), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, SIZE - 1, SIZE - 1], radius=SIZE // 5, fill=255)
        img.putalpha(mask)
    return img


def main() -> None:
    OUT.mkdir(exist_ok=True)
    any_icon = render(1.0, rounded=True)
    any_icon.resize((192, 192), Image.LANCZOS).save(OUT / "icon-192.png", optimize=True)
    any_icon.resize((512, 512), Image.LANCZOS).save(OUT / "icon-512.png", optimize=True)
    # Maskable: full-bleed square, artwork shrunk into the ~80% safe zone.
    render(0.78, rounded=False).resize((512, 512), Image.LANCZOS).save(OUT / "icon-maskable-512.png", optimize=True)
    print("wrote", ", ".join(sorted(p.name for p in OUT.glob("icon-*.png"))))


if __name__ == "__main__":
    main()
