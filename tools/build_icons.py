"""Cut the Gemini astra medallions (Images/Gemini/AstrasLogos.png, 4x2) into a transparent 4x2 icon sheet.

Inside the ring the cell is opaque; outside it only the coloured glow survives (alpha from brightness).
Order: agni, varuna, vayu, naga / garuda, parvata, vajra, surya.
Run with:  python tools/build_icons.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = 256


def main() -> None:
    src = Image.open(ROOT / "Images" / "Gemini" / "AstrasLogos.png").convert("RGB")
    a = np.asarray(src).astype(np.float32)
    a[1280:, 2700:] = 0  # generator sparkle mark
    h, w, _ = a.shape
    cw, ch = w // 4, h // 2
    sheet = np.zeros((ch * 2, cw * 4, 4), np.float32)
    yy, xx = np.mgrid[0:ch, 0:cw]
    r = np.hypot(xx - cw / 2 + 0.5, yy - ch / 2 + 0.5)
    ring = 0.445 * cw
    inside = np.clip((ring - r) / 6.0, 0, 1)
    edge = np.clip((cw / 2 - r) / (cw * 0.06), 0, 1)  # keep glow from touching the cell border
    for j in range(2):
        for i in range(4):
            c = a[j * ch:(j + 1) * ch, i * cw:(i + 1) * cw]
            lum = np.clip(c.max(axis=2) / 90.0, 0, 1)
            alpha = np.maximum(inside, lum * (1 - inside)) * edge
            sheet[j * ch:(j + 1) * ch, i * cw:(i + 1) * cw, :3] = c
            sheet[j * ch:(j + 1) * ch, i * cw:(i + 1) * cw, 3] = alpha * 255
    img = Image.fromarray(sheet.clip(0, 255).astype(np.uint8), "RGBA").resize((OUT * 4, OUT * 2), Image.LANCZOS)
    img.save(ROOT / "src" / "assets" / "sprites" / "astra-icons.webp", "WEBP", quality=88, method=6)


if __name__ == "__main__":
    main()
