"""
ASTRA — Kaggle GPU 3D Unit Mesh Generator (SDXL 1.0 -> OpenCV GrabCut -> TripoSR -> GLB).

Generates sculpted, stylized low-poly 3D game figurines (.glb) for Fortress Raid units,
starting with `gaja` (Indian War Elephant) and `padati` (Indian Sword Infantry).
Uses a zero-compile scikit-image marching_cubes shim for TripoSR so it runs reliably
and fast on Kaggle T4 GPUs without CUDA C++ extension build failures.
"""

import os
import subprocess
import sys
import types
from pathlib import Path

os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"

# Install lightweight pure-Python / wheel dependencies only (keep Kaggle's Python 3.13 transformers!)
subprocess.check_call([
    sys.executable, "-m", "pip", "install", "-q",
    "trimesh", "einops", "omegaconf", "huggingface_hub", "diffusers", "accelerate", "fast-simplification",
])

# Clone TripoSR repo into /tmp so Kaggle only outputs our clean /kaggle/working/out files
TSR_DIR = Path("/tmp/TripoSR")
if not TSR_DIR.exists():
    subprocess.check_call(["git", "clone", "--depth", "1", "https://github.com/VAST-AI-Research/TripoSR.git", str(TSR_DIR)])
sys.path.insert(0, str(TSR_DIR))

import cv2
import numpy as np
import torch
import trimesh
from PIL import Image, ImageDraw
from skimage import measure

# Monkey-patch `torchmcubes` with fast, pre-installed `skimage.measure.marching_cubes`
torchmcubes_shim = types.ModuleType("torchmcubes")


def _skimage_marching_cubes(volume, threshold: float):
    vol_np = volume.detach().cpu().numpy() if isinstance(volume, torch.Tensor) else np.asarray(volume)
    verts, faces, _, _ = measure.marching_cubes(vol_np, level=float(threshold))
    return torch.from_numpy(verts.copy()).float(), torch.from_numpy(faces.copy()).long()


torchmcubes_shim.marching_cubes = _skimage_marching_cubes
sys.modules["torchmcubes"] = torchmcubes_shim
# `tsr.utils` imports `rembg` at module load time, but we isolate foreground via OpenCV GrabCut.
sys.modules["rembg"] = types.ModuleType("rembg")

from diffusers import StableDiffusionXLPipeline
from tsr.system import TSR
from tsr.utils import resize_foreground

OUT = Path("/kaggle/working/out")
OUT.mkdir(parents=True, exist_ok=True)
DEVICE = "cuda" if torch.cuda.is_available() else "cpu"
print(f"Running on {DEVICE} ({torch.cuda.get_device_name(0) if torch.cuda.is_available() else 'CPU'})")

UNITS = [
    {
        "id": "garuda",
        "height": 1.15,
        "target_faces": 2800,
        "seed": 5101,
        "prompt": (
            "a single solo 3D miniature toy figurine of a majestic golden eagle with spread golden-brown wings, "
            "cream feathered chest, sharp gold beak and talons, flying pose, chunky Clash of Clans style, "
            "Blender Cycles clay render, centered product photo, pure plain white background, nothing else"
        ),
    },
    {
        "id": "vanara",
        "height": 0.95,
        "target_faces": 2600,
        "seed": 5102,
        "prompt": (
            "a single solo 3D miniature toy figurine of a brown heroic monkey warrior wearing an orange dhoti and gold belt, "
            "holding a round grey stone rock with both hands, chunky Clash of Clans style, "
            "Blender Cycles product photo, centered upright standing figure, pure plain white background, nothing else"
        ),
    },
    {
        "id": "mahagaja",
        "height": 1.85,
        "target_faces": 3800,
        "seed": 5103,
        "prompt": (
            "a single solo 3D miniature toy figurine of a massive white royal Indian war elephant Airavata "
            "with four ivory tusks, golden plated forehead armor, ornate gold and royal blue saddle howdah on back, "
            "Blender Cycles clay render, centered full body standing on four feet, pure plain white background, nothing else"
        ),
    },
    {
        "id": "mantrika",
        "height": 1.0,
        "target_faces": 2600,
        "seed": 5104,
        "prompt": (
            "a single solo 3D miniature toy figurine of an Indian mystic sage mage in violet purple and gold robes, "
            "holding a tall golden staff with glowing purple crystal orb, chunky Clash of Clans style, "
            "Blender Cycles product photo, centered full body standing upright, pure plain white background, nothing else"
        ),
    },
    {
        "id": "narayani",
        "height": 1.15,
        "target_faces": 2800,
        "seed": 5105,
        "prompt": (
            "a single solo 3D miniature toy figurine of an elite Indian royal warrior in deep sapphire blue and gold armor, "
            "tall golden crown helmet, holding a golden round shield and spear, chunky Clash of Clans style, "
            "Blender Cycles product photo, centered full body standing upright, pure plain white background, nothing else"
        ),
    },
]

NEGATIVE = (
    "multiple views, character sheet, turnaround, collage, split screen, grid, two characters, crowd, "
    "ring, halo, circle behind, circular frame, wreath, aura, pedestal, base, floor, shadow, text, watermark, "
    "dark background, scenery, trees, cropped, cut off, extra limbs"
)


def isolate_white_bg(pil_img: Image.Image) -> Image.Image:
    """Cleanly isolates a single centered figurine from a white studio background using GrabCut + border mask."""
    rgb = np.array(pil_img.convert("RGB"))
    h, w = rgb.shape[:2]
    # Border-connected near-white pixels are definite background
    lab = cv2.cvtColor(rgb, cv2.COLOR_RGB2LAB)
    l_ch = lab[:, :, 0]
    chroma = np.hypot(lab[:, :, 1].astype(np.float32) - 128.0, lab[:, :, 2].astype(np.float32) - 128.0)
    white_like = ((l_ch > 232) & (chroma < 12)).astype(np.uint8)

    mask = np.full((h, w), cv2.GC_PR_FGD, dtype=np.uint8)
    mask[white_like == 1] = cv2.GC_PR_BGD
    margin = max(8, min(h, w) // 24)
    mask[:margin, :] = cv2.GC_BGD
    mask[-margin:, :] = cv2.GC_BGD
    mask[:, :margin] = cv2.GC_BGD
    mask[:, -margin:] = cv2.GC_BGD
    # Core center hint
    mask[h // 3 : (2 * h) // 3, w // 3 : (2 * w) // 3] = np.where(
        white_like[h // 3 : (2 * h) // 3, w // 3 : (2 * w) // 3] == 1,
        cv2.GC_PR_BGD,
        cv2.GC_FGD,
    )

    bgd = np.zeros((1, 65), np.float64)
    fgd = np.zeros((1, 65), np.float64)
    cv2.grabCut(rgb, mask, None, bgd, fgd, 4, cv2.GC_INIT_WITH_MASK)
    fg = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)

    # Keep largest connected component to drop any stray background specks
    num, labels, stats, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
    if num > 1:
        largest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
        fg = np.where(labels == largest, 255, 0).astype(np.uint8)

    fg = cv2.GaussianBlur(fg, (3, 3), 0)
    rgba = np.dstack([rgb, fg])
    return Image.fromarray(rgba, mode="RGBA")


def normalize_and_export_glb(mesh: trimesh.Trimesh, target_height: float, target_faces: int, dest: Path) -> trimesh.Trimesh:
    """Orients TripoSR mesh upright (+Y up), centers feet at y=0, decimates for mobile, and writes .glb."""
    # TripoSR outputs Z-up; rotate -90 deg around X to make it Three.js / Godot Y-up
    rot = trimesh.transformations.rotation_matrix(-np.pi / 2.0, [1, 0, 0])
    mesh.apply_transform(rot)

    # Simplify mesh while preserving silhouette & vertex colors
    if len(mesh.faces) > target_faces:
        try:
            import fast_simplification
            ratio = max(0.05, min(0.97, 1.0 - (target_faces / float(len(mesh.faces)))))
            v_orig = np.asarray(mesh.vertices, dtype=np.float32)
            f_orig = np.asarray(mesh.faces, dtype=np.int32)
            v_new, f_new = fast_simplification.simplify(v_orig, f_orig, target_reduction=ratio)
            # Transfer nearest vertex colors from original mesh
            from scipy.spatial import cKDTree
            tree = cKDTree(v_orig)
            _, nn = tree.query(v_new, k=1)
            vcols = np.asarray(mesh.visual.vertex_colors)[nn] if hasattr(mesh.visual, "vertex_colors") else None
            mesh = trimesh.Trimesh(vertices=v_new, faces=f_new, vertex_colors=vcols, process=False)
        except Exception as e:
            print(f"  simplify fallback ({e}), keeping {len(mesh.faces)} faces")

    # Normalize scale so total height == target_height, centered in XZ, feet resting on y = 0
    bounds = mesh.bounds
    size = bounds[1] - bounds[0]
    h = float(size[1]) if size[1] > 1e-5 else 1.0
    scale = target_height / h
    mesh.apply_scale(scale)
    bounds = mesh.bounds
    cx = float((bounds[0][0] + bounds[1][0]) * 0.5)
    cz = float((bounds[0][2] + bounds[1][2]) * 0.5)
    min_y = float(bounds[0][1])
    mesh.apply_translation([-cx, -min_y, -cz])

    mesh.export(str(dest))
    print(f"  exported {dest.name}: {len(mesh.vertices)} verts, {len(mesh.faces)} faces, {dest.stat().st_size} bytes")
    return mesh


# --- Stage 1: Generate studio concept renders with SDXL 1.0 ---
print("Loading SDXL 1.0...")
pipe = StableDiffusionXLPipeline.from_pretrained(
    "stabilityai/stable-diffusion-xl-base-1.0",
    torch_dtype=torch.float16,
    variant="fp16",
    use_safetensors=True,
).to(DEVICE)
pipe.vae.enable_slicing()

concept_images: dict[str, Image.Image] = {}
for u in UNITS:
    print(f"Generating concept art for {u['id']}...")
    gen = torch.Generator(device=DEVICE).manual_seed(u["seed"])
    img = pipe(
        prompt=u["prompt"],
        negative_prompt=NEGATIVE,
        num_inference_steps=28,
        guidance_scale=7.5,
        width=768,
        height=768,
        generator=gen,
    ).images[0]
    rgba = isolate_white_bg(img)
    rgba = resize_foreground(rgba, 0.85)
    rgba.save(OUT / f"{u['id']}-concept.png")
    concept_images[u["id"]] = rgba

del pipe
torch.cuda.empty_cache()

# --- Stage 2: Reconstruct sculpted 3D meshes with TripoSR ---
print("Loading TripoSR (transformers 5.x compatible loader)...")
from huggingface_hub import hf_hub_download
from omegaconf import OmegaConf
from transformers import ViTModel

cfg_path = hf_hub_download("stabilityai/TripoSR", "config.yaml")
ckpt_path = hf_hub_download("stabilityai/TripoSR", "model.ckpt")
cfg = OmegaConf.load(cfg_path)
OmegaConf.resolve(cfg)
model = TSR(cfg)
ckpt = torch.load(ckpt_path, map_location="cpu")

# Load TripoSR weights; if transformers 5.x renamed ViTModel keys, load DINO ViT via HF directly.
missing, unexpected = model.load_state_dict(ckpt, strict=False)
print(f"  TripoSR ckpt loaded: {len(missing)} missing, {len(unexpected)} unexpected")
if any(k.startswith("image_tokenizer.model.") for k in missing):
    print("  Reloading DINO ViT backbone via ViTModel.from_pretrained('facebook/dino-vitb16')...")
    model.image_tokenizer.model = ViTModel.from_pretrained("facebook/dino-vitb16")
model.renderer.set_chunk_size(8192)
model.to(DEVICE)
model.eval()

for u in UNITS:
    uid = u["id"]
    print(f"Reconstructing 3D mesh for {uid}...")
    rgba = concept_images[uid]
    # Composite onto neutral 50% gray as TripoSR expects
    arr = np.array(rgba).astype(np.float32) / 255.0
    rgb_comp = arr[:, :, :3] * arr[:, :, 3:4] + (1.0 - arr[:, :, 3:4]) * 0.5
    inp = Image.fromarray((rgb_comp * 255.0).astype(np.uint8))

    with torch.no_grad():
        scene_codes = model([inp], device=DEVICE)
        meshes = model.extract_mesh(scene_codes, has_vertex_color=True, resolution=224)

    mesh = meshes[0]
    normalize_and_export_glb(mesh, u["height"], u["target_faces"], OUT / f"{uid}.glb")

# Build a side-by-side concept preview sheet for quick inspection
sheet = Image.new("RGBA", (512 * len(UNITS), 540), (32, 24, 20, 255))
draw = ImageDraw.Draw(sheet)
for idx, u in enumerate(UNITS):
    thumb = concept_images[u["id"]].resize((512, 512), Image.LANCZOS)
    sheet.paste(thumb, (idx * 512, 0), thumb)
    draw.text((idx * 512 + 16, 516), f"{u['id']}.glb (h={u['height']})", fill=(255, 224, 130, 255))
sheet.save(OUT / "units-preview.png")
print("Done! All 3D GLB assets written to /kaggle/working/out")
