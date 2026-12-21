"""Kaggle GPU job: generate cohesive 2.5D isometric Indian fortress building sprites + normal maps.

Uses:
  - stabilityai/stable-diffusion-xl-base-1.0 (fp16, ~8 GB VRAM on Kaggle T4/P100)
  - Clean alpha cutout (border-seeded chroma/luminance flood + soft alpha matting, with rembg if installed)
  - depth-anything/Depth-Anything-V2-Small-hf for Godot/WebGL 2.5D tangent-space normal maps

Outputs under /kaggle/working/out:
  - raid-<kind>.webp          Transparent isometric building sprite
  - raid-<kind>-normal.webp   Tangent-space normal map
  - fortress-preview.png      5x2 contact sheet for quick visual inspection
"""

import os
from pathlib import Path
import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, binary_erosion, distance_transform_edt, gaussian_filter, label, sobel
import torch
from diffusers import DPMSolverMultistepScheduler, StableDiffusionXLPipeline
from transformers import pipeline as hf_pipeline

OUT = Path("/kaggle/working/out")
OUT.mkdir(parents=True, exist_ok=True)

print("CUDA:", torch.cuda.is_available(), torch.cuda.get_device_name(0) if torch.cuda.is_available() else "CPU", flush=True)

STYLE_SUFFIX = (
    ", isometric 2.5D Clash of Clans mobile game asset, ancient Indian Mahabharata aesthetic, "
    "warm carved sandstone, gilded bronze trim and crimson accents, chunky hand-painted stylized game art, "
    "crisp dark ink outlines, 35-degree isometric diamond base, single isolated centered object on plain solid dark background, "
    "no sprite sheet, no extra side icons, no text, no watermark"
)
NEG_PROMPT = (
    "sprite sheet, multiple objects, extra icons, side props, collage, grid, photorealistic, blurry, "
    "landscape, trees, grass lawn, sky, cropped, cut off, text, letters, watermark, frame, border, people"
)

BUILDINGS = [
    ("rajmahal", 384, 201, "grand royal Indian sandstone palace citadel with three golden domes, arched veranda and crimson silk flag"),
    ("dhanush_burj", 288, 202, "tall narrow wooden and sandstone archer watchtower on stilts with crenellated balcony and small golden spire roof"),
    ("shataghni", 288, 203, "heavy gleaming bronze siege cannon barrel mounted on a low circular carved stone turret platform with cannonballs"),
    ("agni_kund", 288, 204, "wide stepped stone mortar fire pit blazing with huge roaring orange-gold flames and glowing coals at the center"),
    ("tapa_stambha", 224, 205, "tall slender carved dark stone obelisk pillar topped with a levitating glowing violet and gold crystal diamond"),
    ("kosha", 288, 206, "heavy armored golden treasury vault house with reinforced brass double doors and overflowing gold coin chests"),
    ("anna", 288, 207, "round domed clay and timber ancient granary silo barn with thatched roof and stacked burlap grain sacks outside"),
    ("shivir", 288, 208, "crimson and gold striped royal military war camp marquee tent with wooden spear rack and war banner"),
    ("mandir", 224, 209, "ornate carved sandstone Hindu shrine temple with stepped pyramidal shikhara spire and golden kalasha finial"),
    ("kantaka", 192, 210, "heavy fortified sandstone castle gate wall block bristling with giant dark iron spikes and bronze iron gate bars"),
]


def remove_bg_grabcut(img: Image.Image) -> Image.Image:
    """Adaptive corner-color border flood-fill + OpenCV GrabCut snapped to dark ink outlines."""
    rgb = np.asarray(img.convert("RGB"), dtype=np.uint8)
    arr = rgb.astype(np.float32)
    h, w, _ = arr.shape

    # 1. Sample 20px border strips to estimate studio backdrop color
    border_px = np.concatenate([
        arr[:16, :, :].reshape(-1, 3),
        arr[-16:, :, :].reshape(-1, 3),
        arr[:, :16, :].reshape(-1, 3),
        arr[:, -16:, :].reshape(-1, 3),
    ], axis=0)
    bg_med = np.median(border_px, axis=0)
    dist_bg = np.linalg.norm(arr - bg_med[None, None, :], axis=2)

    # Border-connected pixels close to studio backdrop color
    near_bg = dist_bg < 36.0
    lbl_bg, _ = label(near_bg)
    b_ids = set(np.unique(lbl_bg[0, :])) | set(np.unique(lbl_bg[-1, :])) | set(np.unique(lbl_bg[:, 0])) | set(np.unique(lbl_bg[:, -1]))
    b_ids.discard(0)
    seed_bg = np.isin(lbl_bg, list(b_ids))

    # 2. Initialize GrabCut mask: certain BG on outer flood, certain FG in central core
    gc_mask = np.full((h, w), cv2.GC_PR_FGD, dtype=np.uint8)
    gc_mask[seed_bg] = cv2.GC_PR_BGD
    gc_mask[binary_erosion(seed_bg, iterations=6)] = cv2.GC_BGD
    fg_approx = ~seed_bg
    core_fg = binary_erosion(fg_approx, iterations=18)
    if core_fg.sum() > 200:
        gc_mask[core_fg] = cv2.GC_FGD
    # Ensure thin outer 4px frame is certain BG
    gc_mask[:4, :] = cv2.GC_BGD
    gc_mask[-4:, :] = cv2.GC_BGD
    gc_mask[:, :4] = cv2.GC_BGD
    gc_mask[:, -4:] = cv2.GC_BGD

    bgd_model = np.zeros((1, 65), np.float64)
    fgd_model = np.zeros((1, 65), np.float64)
    try:
        cv2.grabCut(rgb, gc_mask, None, bgd_model, fgd_model, 4, cv2.GC_INIT_WITH_MASK)
        fg = (gc_mask == cv2.GC_FGD) | (gc_mask == cv2.GC_PR_FGD)
    except Exception:
        fg = fg_approx

    # 3. Keep only the main central building component (drop stray side icons/props)
    fg_lbl, n_fg = label(fg)
    if n_fg > 1:
        sizes = np.bincount(fg_lbl.ravel())
        sizes[0] = 0
        biggest = sizes.max()
        keep = sizes >= max(160, int(biggest * 0.14))
        fg = keep[fg_lbl]

    alpha = gaussian_filter(fg.astype(np.float32), sigma=0.65)
    alpha = np.where(binary_dilation(fg, iterations=1), alpha, 0.0)
    rgba = np.dstack([rgb, (alpha * 255.0).clip(0, 255).astype(np.uint8)])
    im_rgba = Image.fromarray(rgba, "RGBA")

    ys, xs = np.where(alpha > 0.12)
    if len(xs) > 10:
        pad = 6
        x0, x1 = max(0, int(xs.min()) - pad), min(w, int(xs.max()) + pad + 1)
        y0, y1 = max(0, int(ys.min()) - pad), min(h, int(ys.max()) + pad + 1)
        im_rgba = im_rgba.crop((x0, y0, x1, y1))
    return im_rgba


def make_normal_map(im_rgba: Image.Image, depth_pipe) -> Image.Image:
    arr = np.asarray(im_rgba).astype(np.float32) / 255.0
    rgb = arr[..., :3]
    alpha = arr[..., 3]
    mask = alpha > 0.08
    h, w = alpha.shape

    bg = np.full((h, w, 3), 0.12, dtype=np.float32)
    comp = rgb * alpha[..., None] + bg * (1.0 - alpha[..., None])
    pred = depth_pipe(Image.fromarray((comp * 255).clip(0, 255).astype(np.uint8), "RGB"))["depth"]
    pred = pred.resize((w, h), Image.Resampling.BILINEAR)
    d_raw = np.asarray(pred, dtype=np.float32)
    vals = d_raw[mask]
    lo, hi = np.percentile(vals, [5, 98]) if len(vals) > 16 else (0.0, 1.0)
    d_neural = gaussian_filter(np.clip((d_raw - lo) / max(hi - lo, 1e-4), 0.0, 1.0) * mask, sigma=1.1)

    dist = distance_transform_edt(mask).astype(np.float32)
    rad = max(float(np.percentile(dist[mask], 95)) if len(vals) > 16 else 8.0, 8.0)
    t = np.clip(dist / rad, 0.0, 1.0)
    d_dome = gaussian_filter(np.sqrt(np.clip(1.0 - (1.0 - t) ** 2, 0.0, 1.0)), sigma=1.2)

    height = (0.62 * d_neural + 0.38 * d_dome) * mask
    gx = sobel(height, axis=1) * 4.0
    gy = sobel(height, axis=0) * 4.0
    nx, ny, nz = -gx, -gy, np.ones_like(height)
    nlen = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-6
    nx = np.where(mask, nx / nlen, 0.0)
    ny = np.where(mask, ny / nlen, 0.0)
    nz = np.where(mask, nz / nlen, 1.0)

    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[..., 0] = ((nx * 0.5 + 0.5) * 255).clip(0, 255).astype(np.uint8)
    out[..., 1] = ((ny * 0.5 + 0.5) * 255).clip(0, 255).astype(np.uint8)
    out[..., 2] = ((nz * 0.5 + 0.5) * 255).clip(0, 255).astype(np.uint8)
    out[..., 3] = (alpha * 255).clip(0, 255).astype(np.uint8)
    return Image.fromarray(out, "RGBA")


def main() -> None:
    device = "cuda" if torch.cuda.is_available() else "cpu"
    dtype = torch.float16 if device == "cuda" else torch.float32

    pipe = StableDiffusionXLPipeline.from_pretrained(
        "stabilityai/stable-diffusion-xl-base-1.0",
        torch_dtype=dtype,
        variant="fp16" if device == "cuda" else None,
        use_safetensors=True,
    )
    pipe.scheduler = DPMSolverMultistepScheduler.from_config(pipe.scheduler.config, use_karras_sigmas=True)
    pipe = pipe.to(device)
    if device == "cuda":
        pipe.enable_attention_slicing()
        if hasattr(pipe, "vae") and hasattr(pipe.vae, "enable_slicing"):
            pipe.vae.enable_slicing()

    raws: list[tuple[str, int, Image.Image]] = []
    for kind, target_px, seed, desc in BUILDINGS:
        print(f"Generating {kind} ({target_px}px)...", flush=True)
        gen = torch.Generator(device=device).manual_seed(seed)
        raw = pipe(
            prompt=desc + STYLE_SUFFIX,
            negative_prompt=NEG_PROMPT,
            num_inference_steps=26,
            guidance_scale=7.5,
            width=768,
            height=768,
            generator=gen,
        ).images[0]
        raws.append((kind, target_px, raw))

    # Free SDXL before running GrabCut + Depth-Anything-V2
    del pipe
    if device == "cuda":
        torch.cuda.empty_cache()

    rendered: list[tuple[str, Image.Image]] = []
    for kind, target_px, raw in raws:
        cut = remove_bg_grabcut(raw)
        cut.thumbnail((target_px, target_px), Image.Resampling.LANCZOS)
        canvas = Image.new("RGBA", (target_px, target_px), (0, 0, 0, 0))
        ox = (target_px - cut.width) // 2
        oy = target_px - cut.height
        canvas.paste(cut, (ox, oy), cut)
        canvas.save(OUT / f"raid-{kind}.webp", "WEBP", quality=92, method=4)
        rendered.append((kind, canvas))
        print(f"  saved transparent raid-{kind}.webp", flush=True)

    depth_pipe = hf_pipeline(
        task="depth-estimation",
        model="depth-anything/Depth-Anything-V2-Small-hf",
        device=0 if device == "cuda" else -1,
    )
    for kind, im in rendered:
        norm = make_normal_map(im, depth_pipe)
        norm.save(OUT / f"raid-{kind}-normal.webp", "WEBP", quality=90, method=4)
        print(f"  saved raid-{kind}-normal.webp", flush=True)

    # 5x2 contact sheet preview on dark slate so cutouts & outlines are easy to inspect
    cell = 256
    sheet = Image.new("RGB", (cell * 5, cell * 2), (24, 20, 28))
    for i, (_kind, im) in enumerate(rendered):
        thumb = im.copy()
        thumb.thumbnail((cell - 16, cell - 16), Image.Resampling.LANCZOS)
        col, row = i % 5, i // 5
        cx = col * cell + (cell - thumb.width) // 2
        cy = row * cell + (cell - thumb.height) // 2
        sheet.paste(thumb, (cx, cy), thumb)
    sheet.save(OUT / "fortress-preview.png", "PNG")
    print("All 10 isometric fortress sprites + normal maps + preview done!", flush=True)


if __name__ == "__main__":
    main()
