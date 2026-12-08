"""Kaggle job: generate 2.5D normal & specular maps for ASTRA warrior rig atlases.

Combines:
  1. Depth-Anything-V2 neural depth estimation per body-part crop (captures crown, armor,
     muscle contours, and dhoti folds).
  2. Smooth silhouette-inflation heightfield (Euclidean distance transform of the alpha mask)
     so dark comic silhouettes still get rounded 3D cylindrical limb & torso volume.
  3. Golden/warm armor luminance extraction for a Godot CanvasTexture specular map.

Outputs (under /kaggle/working/out):
  - <warrior>-rig-normal.webp   Tangent-space normal map matching Godot 4 CanvasTexture
  - <warrior>-rig-spec.webp     Specular intensity map (gold armor/crown glints)
  - <warrior>-preview-lit.png   Side-by-side diffuse, normal, and dynamic-light preview
"""

import json
import os
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import distance_transform_edt, gaussian_filter, sobel

OUT = Path("/kaggle/working/out")
OUT.mkdir(parents=True, exist_ok=True)

RAW_BASE = "https://raw.githubusercontent.com/saisyam-1729/astra/main/mobile"
DEFAULT_WARRIORS = (
    "karna,bheeshma,drona,ravana,bhagadatta,kumbhakarna,"
    "ekalavya,indrajit,uttara,jayadratha,ashwathama"
)
WARRIORS = os.environ.get("ASTRA_WARRIORS", DEFAULT_WARRIORS).split(",")
PROPS = [
    "chariot-body",
    "chariot-wheel-l",
    "chariot-wheel-r",
    "chariot-flag",
    "horses",
    "bows",
]

import torch
from transformers import pipeline

DEVICE = 0 if torch.cuda.is_available() else -1
print(f"Device: {'CUDA ' + torch.cuda.get_device_name(0) if DEVICE == 0 else 'CPU'}", flush=True)

depth_pipe = pipeline(
    task="depth-estimation",
    model="depth-anything/Depth-Anything-V2-Small-hf",
    device=DEVICE,
)


def fetch(url: str, dest: Path) -> Path:
    if not dest.exists():
        print(f"Downloading {url}", flush=True)
        urllib.request.urlretrieve(url, dest)
    return dest


def part_normal_and_spec(crop_rgba: Image.Image) -> tuple[np.ndarray, np.ndarray]:
    arr = np.asarray(crop_rgba).astype(np.float32) / 255.0
    rgb = arr[..., :3]
    alpha = arr[..., 3]
    mask = alpha > 0.08

    h, w = alpha.shape
    if mask.sum() < 16:
        flat_n = np.zeros((h, w, 4), dtype=np.uint8)
        flat_n[..., 0] = 128
        flat_n[..., 1] = 128
        flat_n[..., 2] = 255
        flat_n[..., 3] = (alpha * 255.0).clip(0, 255).astype(np.uint8)
        flat_s = np.zeros((h, w, 4), dtype=np.uint8)
        flat_s[..., 3] = flat_n[..., 3]
        return flat_n, flat_s

    # 1. Pad onto dark neutral background for clean DepthAnything V2 inference
    pad = 24
    padded = Image.new("RGB", (w + pad * 2, h + pad * 2), (18, 16, 20))
    # Composite part over background
    bg_arr = np.full((h, w, 3), np.array([18.0, 16.0, 20.0]) / 255.0, dtype=np.float32)
    comp = rgb * alpha[..., None] + bg_arr * (1.0 - alpha[..., None])
    comp_img = Image.fromarray((comp * 255.0).clip(0, 255).astype(np.uint8), "RGB")
    padded.paste(comp_img, (pad, pad))

    pred = depth_pipe(padded)["depth"]
    pred = pred.resize((w + pad * 2, h + pad * 2), Image.Resampling.BILINEAR)
    d_raw = np.asarray(pred, dtype=np.float32)[pad : pad + h, pad : pad + w]

    # Normalize neural depth strictly inside the opaque mask
    vals = d_raw[mask]
    lo, hi = np.percentile(vals, [5, 98])
    d_neural = np.clip((d_raw - lo) / max(hi - lo, 1e-4), 0.0, 1.0)
    d_neural = gaussian_filter(d_neural * mask, sigma=1.2)

    # 2. Smooth cylindrical silhouette inflation (distance transform -> dome profile)
    dist = distance_transform_edt(mask).astype(np.float32)
    radius = max(float(np.percentile(dist[mask], 95)), 8.0)
    t = np.clip(dist / radius, 0.0, 1.0)
    # Spherical cap curve: sqrt(1 - (1 - t)^2) gives crisp rounded edge bevels
    d_dome = np.sqrt(np.clip(1.0 - (1.0 - t) ** 2, 0.0, 1.0))
    d_dome = gaussian_filter(d_dome, sigma=1.4)

    # 3. Micro-detail bump from warm golden rim/armor luminance
    luma = 0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]
    d_micro = gaussian_filter(luma * mask, sigma=0.7)

    # Blend heightfield
    height = (0.50 * d_neural + 0.38 * d_dome + 0.12 * d_micro) * mask

    # 4. Sobel gradients -> OpenGL / Godot 4 tangent-space normals
    # Godot 2D: +X right, +Y down (screen space), +Z out of screen
    strength = 4.2
    gx = sobel(height, axis=1) * strength
    gy = sobel(height, axis=0) * strength

    nx = -gx
    ny = -gy
    nz = np.ones_like(height)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    nx /= norm
    ny /= norm
    nz /= norm

    # Neutral normal outside mask to prevent edge bleed under mipmaps
    nx = np.where(mask, nx, 0.0)
    ny = np.where(mask, ny, 0.0)
    nz = np.where(mask, nz, 1.0)

    n_rgba = np.zeros((h, w, 4), dtype=np.uint8)
    n_rgba[..., 0] = ((nx * 0.5 + 0.5) * 255.0).clip(0, 255).astype(np.uint8)
    n_rgba[..., 1] = ((ny * 0.5 + 0.5) * 255.0).clip(0, 255).astype(np.uint8)
    n_rgba[..., 2] = ((nz * 0.5 + 0.5) * 255.0).clip(0, 255).astype(np.uint8)
    n_rgba[..., 3] = (alpha * 255.0).clip(0, 255).astype(np.uint8)

    # 5. Specular map: gold/amber metallic highlights glow brighter under PointLight2D
    warmth = np.clip((rgb[..., 0] - rgb[..., 2]) * 1.4, 0.0, 1.0)
    spec_val = np.clip(0.18 + 0.82 * np.power(luma, 0.7) * (0.45 + 0.55 * warmth), 0.0, 1.0)
    spec_val = np.where(mask, spec_val, 0.0)
    s_rgba = np.zeros((h, w, 4), dtype=np.uint8)
    s_u8 = (spec_val * 255.0).clip(0, 255).astype(np.uint8)
    s_rgba[..., 0] = s_u8
    s_rgba[..., 1] = (spec_val * 235.0).clip(0, 255).astype(np.uint8)
    s_rgba[..., 2] = (spec_val * 185.0).clip(0, 255).astype(np.uint8)
    s_rgba[..., 3] = n_rgba[..., 3]

    return n_rgba, s_rgba


def render_preview(diff: Image.Image, norm_im: Image.Image, spec_im: Image.Image) -> Image.Image:
    """Create a 3-panel preview: diffuse | normal | simulated fiery PointLight2D."""
    # Crop to top 620px (head + torso + arms) for easy visual inspection
    w, h = diff.size
    ph = min(h, 620)
    d = np.asarray(diff.crop((0, 0, w, ph))).astype(np.float32) / 255.0
    n = np.asarray(norm_im.crop((0, 0, w, ph))).astype(np.float32) / 255.0
    s = np.asarray(spec_im.crop((0, 0, w, ph))).astype(np.float32) / 255.0

    nx = n[..., 0] * 2.0 - 1.0
    ny = n[..., 1] * 2.0 - 1.0
    nz = n[..., 2] * 2.0 - 1.0
    a = d[..., 3:4]

    # Simulated warm Agneyastra light from upper-right
    lx, ly, lz = 0.65, -0.45, 0.61
    ndotl = np.clip(nx * lx + ny * ly + nz * lz, 0.0, 1.0)[..., None]
    # Blinn-Phong specular highlight
    hx, hy, hz = 0.36, -0.25, 0.90
    spec = np.power(np.clip(nx * hx + ny * hy + nz * hz, 0.0, 1.0), 18.0)[..., None]

    light_col = np.array([1.0, 0.68, 0.28], dtype=np.float32)
    ambient = 0.55
    lit = d[..., :3] * (ambient + 1.35 * ndotl * light_col) + s[..., :3] * spec * light_col * 0.9
    lit_bg = np.array([0.07, 0.06, 0.10], dtype=np.float32)
    lit_comp = np.clip(lit * a + lit_bg * (1.0 - a), 0.0, 1.0)

    d_comp = d[..., :3] * a + lit_bg * (1.0 - a)
    n_comp = n[..., :3] * a + lit_bg * (1.0 - a)

    canvas = np.concatenate([d_comp, n_comp, lit_comp], axis=1)
    return Image.fromarray((canvas * 255.0).clip(0, 255).astype(np.uint8), "RGB")


def main() -> None:
    tmp = Path("/tmp/astra_rig_cache")
    tmp.mkdir(parents=True, exist_ok=True)
    data_path = fetch(f"{RAW_BASE}/data/astra_data.json", tmp / "astra_data.json")
    data = json.loads(data_path.read_text(encoding="utf-8"))
    rig_parts = data["rigParts"]

    for warrior in [w.strip() for w in WARRIORS if w.strip()]:
        if warrior not in rig_parts:
            print(f"Skipping unknown rig key: {warrior}", flush=True)
            continue
        atlas_path = fetch(f"{RAW_BASE}/assets/sprites/{warrior}-rig.webp", tmp / f"{warrior}-rig.webp")
        atlas = Image.open(atlas_path).convert("RGBA")
        w, h = atlas.size
        print(f"Processing {warrior} ({w}x{h}, {len(rig_parts[warrior])} parts)...", flush=True)

        norm_atlas = np.zeros((h, w, 4), dtype=np.uint8)
        norm_atlas[..., 0] = 128
        norm_atlas[..., 1] = 128
        norm_atlas[..., 2] = 255
        spec_atlas = np.zeros((h, w, 4), dtype=np.uint8)

        for part_name, p in rig_parts[warrior].items():
            x, y, pw, ph = int(p["x"]), int(p["y"]), int(p["w"]), int(p["h"])
            crop = atlas.crop((x, y, x + pw, y + ph))
            n_rgba, s_rgba = part_normal_and_spec(crop)
            norm_atlas[y : y + ph, x : x + pw] = n_rgba
            spec_atlas[y : y + ph, x : x + pw] = s_rgba
            print(f"  part {part_name:10s} ({pw}x{ph}) done", flush=True)

        norm_im = Image.fromarray(norm_atlas, "RGBA")
        spec_im = Image.fromarray(spec_atlas, "RGBA")
        norm_im.save(OUT / f"{warrior}-rig-normal.webp", "WEBP", quality=92, method=4)
        spec_im.save(OUT / f"{warrior}-rig-spec.webp", "WEBP", quality=88, method=4)
        print(f"Saved {warrior}-rig-normal.webp & {warrior}-rig-spec.webp", flush=True)

    for prop in PROPS:
        prop_path = fetch(f"{RAW_BASE}/assets/sprites/{prop}.webp", tmp / f"{prop}.webp")
        im = Image.open(prop_path).convert("RGBA")
        w, h = im.size
        # Downscale huge source sheets (like 2752px chariot) to max 1024px for fast depth inference,
        # then smoothly upscale the normal/spec maps back to exact source dimensions.
        max_dim = 1024
        if max(w, h) > max_dim:
            scale = max_dim / float(max(w, h))
            small = im.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.Resampling.LANCZOS)
            n_arr, s_arr = part_normal_and_spec(small)
            norm_im = Image.fromarray(n_arr, "RGBA").resize((w, h), Image.Resampling.BILINEAR)
            spec_im = Image.fromarray(s_arr, "RGBA").resize((w, h), Image.Resampling.BILINEAR)
        else:
            n_arr, s_arr = part_normal_and_spec(im)
            norm_im = Image.fromarray(n_arr, "RGBA")
            spec_im = Image.fromarray(s_arr, "RGBA")
        norm_im.save(OUT / f"{prop}-normal.webp", "WEBP", quality=90, method=4)
        spec_im.save(OUT / f"{prop}-spec.webp", "WEBP", quality=85, method=4)
        print(f"Saved {prop}-normal.webp & {prop}-spec.webp ({w}x{h})", flush=True)


if __name__ == "__main__":
    main()
