"""Kaggle job: render 4x4 (16-frame) 1024x1024 RGBA VFX flipbook sprite sheets for ASTRA.

Uses vectorized PyTorch/NumPy multi-octave FBM noise, radial plasma fields, branching
lightning arcs, and sacred mandala geometry to produce clean, alpha-premultiplied-free
RGBA WebP flipbooks ready for Godot AnimatedSprite2D / ShaderMaterial playback:

  - vfx-fire-burst.webp      (Agneyastra / Suryastra fireball + embers)
  - vfx-lightning-arc.webp   (Vajrastra / Indrastra crackling thunderbolt burst)
  - vfx-water-splash.webp    (Varunastra / Parjanyastra surging wave + droplets)
  - vfx-cosmic-clash.webp    (Brahmastra / Pashupatastra sacred mandala shockwave)
"""

import math
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path("/kaggle/working/out")
OUT.mkdir(parents=True, exist_ok=True)

CELL = 256
GRID = 4
FRAMES = GRID * GRID


def hash_noise(x: np.ndarray, y: np.ndarray, seed: int) -> np.ndarray:
    n = np.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123
    return n - np.floor(n)


def value_noise(x: np.ndarray, y: np.ndarray, seed: int) -> np.ndarray:
    ix = np.floor(x)
    iy = np.floor(y)
    fx = x - ix
    fy = y - iy
    ux = fx * fx * (3.0 - 2.0 * fx)
    uy = fy * fy * (3.0 - 2.0 * fy)
    a = hash_noise(ix, iy, seed)
    b = hash_noise(ix + 1.0, iy, seed)
    c = hash_noise(ix, iy + 1.0, seed)
    d = hash_noise(ix + 1.0, iy + 1.0, seed)
    return (a * (1.0 - ux) + b * ux) * (1.0 - uy) + (c * (1.0 - ux) + d * ux) * uy


def fbm(x: np.ndarray, y: np.ndarray, seed: int, octaves: int = 4) -> np.ndarray:
    val = np.zeros_like(x, dtype=np.float32)
    amp = 0.5
    freq = 1.0
    for i in range(octaves):
        val += amp * value_noise(x * freq, y * freq, seed + i * 19)
        freq *= 2.03
        amp *= 0.5
    return val


def coords():
    lin = np.linspace(-1.0, 1.0, CELL, dtype=np.float32)
    xx, yy = np.meshgrid(lin, lin)
    r = np.sqrt(xx * xx + yy * yy) + 1e-6
    ang = np.arctan2(yy, xx)
    return xx, yy, r, ang


def make_sheet(frame_fn, name: str) -> None:
    sheet = Image.new("RGBA", (CELL * GRID, CELL * GRID), (0, 0, 0, 0))
    for i in range(FRAMES):
        t = i / float(FRAMES - 1)
        rgba = frame_fn(t, i)
        cell_im = Image.fromarray(rgba, "RGBA")
        col = i % GRID
        row = i // GRID
        sheet.paste(cell_im, (col * CELL, row * CELL))
    sheet.save(OUT / f"{name}.webp", "WEBP", quality=92, method=4)
    print(f"Saved {name}.webp ({sheet.size})", flush=True)


def fire_frame(t: float, idx: int) -> np.ndarray:
    xx, yy, r, ang = coords()
    # Expanding turbulent fireball with hot white-gold core -> orange -> crimson smoke
    n1 = fbm(xx * 3.8 + t * 1.4, yy * 3.8 - t * 2.6, seed=11)
    n2 = fbm(xx * 7.5 - t * 2.1, yy * 7.5 - t * 4.2, seed=29)
    turb = (n1 * 0.65 + n2 * 0.35) - 0.45

    radius = 0.18 + 0.72 * (1.0 - (1.0 - t) ** 2.2)
    fade = math.sin(min(1.0, t) * math.pi) ** 0.65 * (1.0 - 0.65 * (t ** 2.5))
    dist = r + turb * (0.28 + 0.25 * t)

    core = np.clip(1.0 - dist / max(radius * 0.55, 0.05), 0.0, 1.0) ** 1.6 * (1.0 - t * 0.85)
    body = np.clip(1.0 - dist / max(radius, 0.08), 0.0, 1.0) ** 1.2
    ring = np.exp(-((r - radius * 0.92) / (0.07 + 0.06 * t)) ** 2) * (0.4 + 0.8 * n1) * (1.0 - t * 0.7)

    intensity = np.clip((body * 0.85 + ring * 0.55) * fade * 1.45, 0.0, 1.0)
    # Color ramp: dark crimson -> blazing orange -> golden yellow -> white core
    R = np.clip(intensity * 1.8 + core * 0.9, 0.0, 1.0)
    G = np.clip((intensity ** 1.45) * 1.15 + core * 0.95, 0.0, 1.0)
    B = np.clip((intensity ** 3.2) * 0.55 + core * 0.85, 0.0, 1.0)
    A = np.clip((intensity * 1.15 + core * 0.6) * np.clip((0.98 - r) * 5.0, 0.0, 1.0), 0.0, 1.0)

    # Crisp ember sparks flying outward
    rng = np.random.default_rng(101)
    for _ in range(18):
        a0 = rng.uniform(0, 2 * math.pi)
        spd = rng.uniform(0.35, 0.92)
        sr = spd * (0.15 + 0.85 * t)
        sx = math.cos(a0) * sr
        sy = math.sin(a0) * sr - 0.12 * t
        d2 = (xx - sx) ** 2 + (yy - sy) ** 2
        spark = np.exp(-d2 / 0.00045) * (1.0 - t * 0.8)
        R = np.clip(R + spark * 1.0, 0.0, 1.0)
        G = np.clip(G + spark * 0.82, 0.0, 1.0)
        B = np.clip(B + spark * 0.35, 0.0, 1.0)
        A = np.clip(A + spark * 0.95, 0.0, 1.0)

    return (np.stack([R, G, B, A], axis=-1) * 255.0).clip(0, 255).astype(np.uint8)


def lightning_frame(t: float, idx: int) -> np.ndarray:
    xx, yy, r, _ = coords()
    fade = (math.sin(t * math.pi) ** 0.45) * (1.0 - 0.5 * (t ** 2))
    # Electric plasma core glow
    core_r = 0.22 + 0.38 * math.sin(t * math.pi)
    glow = np.exp(-((r / max(core_r, 0.08)) ** 1.6)) * fade
    ring = np.exp(-((r - (0.18 + 0.72 * t)) / 0.055) ** 2) * (1.0 - t) * 0.85

    R = np.clip(glow * 0.45 + ring * 0.35, 0.0, 1.0)
    G = np.clip(glow * 0.88 + ring * 0.82, 0.0, 1.0)
    B = np.clip(glow * 1.25 + ring * 1.15, 0.0, 1.0)
    A = np.clip((glow * 0.95 + ring * 0.85) * np.clip((0.98 - r) * 5.0, 0.0, 1.0), 0.0, 1.0)

    # Branching jagged lightning bolts drawn on PIL and bloomed
    bolt_im = Image.new("L", (CELL, CELL), 0)
    draw = ImageDraw.Draw(bolt_im)
    rng = np.random.default_rng(400 + idx * 17)
    cx, cy = CELL // 2, CELL // 2
    n_bolts = 7
    reach = (0.28 + 0.65 * math.sin(min(1.0, t * 1.15) * math.pi * 0.75)) * (CELL * 0.48)
    for b in range(n_bolts):
        ang = (b / float(n_bolts)) * 2 * math.pi + rng.uniform(-0.35, 0.35)
        pts = [(cx, cy)]
        segs = 7
        for s in range(1, segs + 1):
            frac = s / float(segs)
            jitter = rng.uniform(-14.0, 14.0) * (1.0 - 0.3 * frac)
            px = cx + math.cos(ang) * reach * frac - math.sin(ang) * jitter
            py = cy + math.sin(ang) * reach * frac + math.cos(ang) * jitter
            pts.append((px, py))
        w = max(1, int(round(3.0 * (1.0 - t * 0.65))))
        draw.line(pts, fill=int(255 * fade), width=w)
        # Side fork
        if len(pts) > 4:
            fx, fy = pts[3]
            fang = ang + rng.choice([-0.55, 0.55])
            fpts = [(fx, fy), (fx + math.cos(fang) * reach * 0.28, fy + math.sin(fang) * reach * 0.28)]
            draw.line(fpts, fill=int(210 * fade), width=max(1, w - 1))

    bolt_core = np.asarray(bolt_im, dtype=np.float32) / 255.0
    bolt_bloom = np.asarray(bolt_im.filter(ImageFilter.GaussianBlur(radius=4.5)), dtype=np.float32) / 255.0

    R = np.clip(R + bolt_core * 0.95 + bolt_bloom * 0.25, 0.0, 1.0)
    G = np.clip(G + bolt_core * 1.00 + bolt_bloom * 0.78, 0.0, 1.0)
    B = np.clip(B + bolt_core * 1.00 + bolt_bloom * 1.20, 0.0, 1.0)
    A = np.clip(A + bolt_core * 1.00 + bolt_bloom * 0.85, 0.0, 1.0)
    return (np.stack([R, G, B, A], axis=-1) * 255.0).clip(0, 255).astype(np.uint8)


def water_frame(t: float, idx: int) -> np.ndarray:
    xx, yy, r, ang = coords()
    n = fbm(xx * 4.5 + math.cos(t * 3.0) * 0.5, yy * 4.5 + t * 1.8, seed=73)
    petals = 0.5 + 0.5 * np.sin(ang * 7.0 + n * 4.5 - t * 4.0)
    wave_r = 0.15 + 0.72 * (1.0 - (1.0 - t) ** 1.8)
    fade = (math.sin(t * math.pi) ** 0.55) * (1.0 - 0.55 * (t ** 2.2))

    ring = np.exp(-((r - wave_r + (n - 0.5) * 0.16) / (0.09 + 0.06 * t)) ** 2)
    foam = np.clip((ring * (0.55 + 0.65 * petals)) * fade * 1.4, 0.0, 1.0)
    mist = np.clip(1.0 - r / max(wave_r * 0.95, 0.1), 0.0, 1.0) * n * fade * 0.75

    R = np.clip(mist * 0.35 + foam * 0.72 + (foam ** 2.4) * 0.35, 0.0, 1.0)
    G = np.clip(mist * 0.82 + foam * 0.94 + (foam ** 2.0) * 0.15, 0.0, 1.0)
    B = np.clip(mist * 1.05 + foam * 1.05, 0.0, 1.0)
    A = np.clip((foam * 1.05 + mist * 0.85) * np.clip((0.98 - r) * 5.0, 0.0, 1.0), 0.0, 1.0)

    # Spray droplets
    rng = np.random.default_rng(202)
    for _ in range(22):
        a0 = rng.uniform(0, 2 * math.pi)
        spd = rng.uniform(0.30, 0.95)
        dr = spd * (0.12 + 0.88 * t)
        dx = math.cos(a0) * dr
        dy = math.sin(a0) * dr + 0.18 * (t ** 2)
        drop = np.exp(-((xx - dx) ** 2 + (yy - dy) ** 2) / 0.00055) * (1.0 - t * 0.75)
        R = np.clip(R + drop * 0.78, 0.0, 1.0)
        G = np.clip(G + drop * 0.95, 0.0, 1.0)
        B = np.clip(B + drop * 1.00, 0.0, 1.0)
        A = np.clip(A + drop * 0.90, 0.0, 1.0)

    return (np.stack([R, G, B, A], axis=-1) * 255.0).clip(0, 255).astype(np.uint8)


def cosmic_frame(t: float, idx: int) -> np.ndarray:
    xx, yy, r, ang = coords()
    fade = (math.sin(t * math.pi) ** 0.5) * (1.0 - 0.45 * (t ** 2.5))
    spin = t * 2.4

    # Expanding sacred chakra shock-ring + 12-petal lotus mandala rays
    ring_r = 0.12 + 0.78 * (1.0 - (1.0 - t) ** 2.0)
    outer_ring = np.exp(-((r - ring_r) / 0.042) ** 2) * fade
    inner_ring = np.exp(-((r - ring_r * 0.62) / 0.032) ** 2) * fade * 0.85
    lotus = (0.5 + 0.5 * np.cos((ang + spin) * 12.0)) ** 3.0
    rays = lotus * np.exp(-((r / max(ring_r * 1.05, 0.1)) ** 1.4)) * fade * 0.9
    core = np.exp(-((r / (0.18 + 0.22 * math.sin(t * math.pi))) ** 1.5)) * (1.0 - t * 0.75)

    # Nebula aura in deep violet-gold
    n = fbm(xx * 4.0 + t * 1.2, yy * 4.0 - t * 1.2, seed=91)
    nebula = np.clip(1.0 - r / max(ring_r * 1.08, 0.1), 0.0, 1.0) * n * fade * 0.75

    gold = np.clip(outer_ring * 1.15 + inner_ring * 0.95 + rays * 0.85 + core * 1.1, 0.0, 1.0)
    R = np.clip(gold * 1.05 + nebula * 0.62 + core * 0.5, 0.0, 1.0)
    G = np.clip(gold * 0.82 + nebula * 0.22 + core * 0.65, 0.0, 1.0)
    B = np.clip(gold * 0.30 + nebula * 0.95 + core * 0.75, 0.0, 1.0)
    A = np.clip((gold * 1.05 + nebula * 0.75 + core * 0.9) * np.clip((0.98 - r) * 5.0, 0.0, 1.0), 0.0, 1.0)
    return (np.stack([R, G, B, A], axis=-1) * 255.0).clip(0, 255).astype(np.uint8)


def main() -> None:
    make_sheet(fire_frame, "vfx-fire-burst")
    make_sheet(lightning_frame, "vfx-lightning-arc")
    make_sheet(water_frame, "vfx-water-splash")
    make_sheet(cosmic_frame, "vfx-cosmic-clash")
    print("All 4 VFX flipbooks rendered.", flush=True)


if __name__ == "__main__":
    main()
