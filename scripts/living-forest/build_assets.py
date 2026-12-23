#!/usr/bin/env python3
"""Build the Living Forest creature / prop / foliage cut-out assets.

Sources and licences are recorded in ASSETS.md:
  * Guardian deer  — "Autumn Rutting Season in Richmond Park (29939420145).jpg"
                     Heather Smithers, CC BY-SA 2.0 (Wikimedia Commons)
  * Kingfisher      — "Kingfisher... (29742549228).jpg" lensnmatter, CC0
  * Flying kingfisher — "White-throated Kingfisher flight.jpg" Sunuwargr, CC BY-SA 4.0
  * Oil lamp (diya) — "Lamp Pots.jpg" Utpal Deka, CC BY-SA 4.0
  * Fronds          — existing forest-photo sources (Unsplash / Pexels licences)

Run:  python3 scripts/living-forest/build_assets.py
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
WORK = Path(__file__).resolve().parent / "work"
OUT = ROOT / "public" / "environment" / "living-forest"
CREATURES = OUT / "creatures"
FX = OUT / "fx"
SRC_PHOTO = ROOT / "scripts" / "forest-photo" / "sources"

CREATURES.mkdir(parents=True, exist_ok=True)
FX.mkdir(parents=True, exist_ok=True)


def smoothstep(e0: float, e1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - e0) / max(e1 - e0, 1e-6), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def load_rgb_scaled(path: Path, size: tuple[int, int]) -> np.ndarray:
    return np.asarray(Image.open(path).convert("RGB").resize(size, Image.LANCZOS)).astype(np.float32) / 255.0


def load_mask(mask_path: Path, size: tuple[int, int]) -> np.ndarray:
    m = Image.open(mask_path).convert("L").resize(size, Image.LANCZOS)
    return np.asarray(m).astype(np.float32) / 255.0


def trim_rgba(rgba: np.ndarray, thresh: float = 0.02, pad: int = 12) -> Image.Image:
    a = rgba[..., 3]
    ys, xs = np.where(a > thresh)
    y0, y1, x0, x1 = ys.min(), ys.max(), xs.min(), xs.max()
    h, w = a.shape
    y0 = max(0, int(y0) - pad); x0 = max(0, int(x0) - pad)
    y1 = min(h - 1, int(y1) + pad); x1 = min(w - 1, int(x1) + pad)
    return Image.fromarray((np.clip(rgba[y0:y1 + 1, x0:x1 + 1], 0, 1) * 255).astype(np.uint8), "RGBA")


# --------------------------------------------------------------------------- #
# 1. Guardian (red deer stag, side profile)
# --------------------------------------------------------------------------- #
def build_guardian() -> None:
    W, H = 3000, 2250
    s = load_rgb_scaled(Path(__file__).resolve().parent / "sources" / "stag-walk.jpg", (W, H))
    m = load_mask(WORK / "stag-mask-3000.png", (W, H))
    mc = smoothstep(0.16, 0.8, m)

    lum = (s @ np.array([0.299, 0.587, 0.114], dtype=np.float32))[..., None]
    fur = lum + (s - lum) * 0.84
    fur = fur * np.array([0.985, 0.995, 1.02], dtype=np.float32)
    fur = np.clip((fur - 0.5) * 1.09 + 0.5, 0.0, 1.0)

    yy = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None]
    r, g, b = fur[..., 0], fur[..., 1], fur[..., 2]
    # Remove dry-grass spill around the hooves: in the lower band, anything
    # that is bright yellow-green becomes dark hoof / wet earth tone.
    lowzone = np.clip((yy - 0.80) / 0.13, 0.0, 1.0)
    yellow = np.clip((np.minimum(r, g) - b * 0.85 - 0.05) * 5.0, 0.0, 1.0) * lowzone
    target = np.array([0.16, 0.115, 0.085], dtype=np.float32)
    fur = fur * (1.0 - yellow[..., None]) + target * yellow[..., None]

    # Cut bright grass blades stuck to the hooves: below the fetlock anything
    # brighter than dark fur is leftover meadow, not leg.
    orig_lum = s @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
    grass_kill = smoothstep(0.855, 0.915, yy) * smoothstep(0.36, 0.58, orig_lum)
    mc = mc * (1.0 - grass_kill)

    # Soft edge de-spill: slightly cool the outer alpha fringe so yellow grass
    # never glows around the silhouette.
    edge = np.clip((1.0 - mc) * 4.0, 0.0, 1.0)
    grey = (fur @ np.array([0.299, 0.587, 0.114], dtype=np.float32))[..., None]
    fur = fur * (1.0 - edge[..., None] * 0.35) + (grey * np.array([0.82, 0.9, 0.94], dtype=np.float32)) * (edge[..., None] * 0.35)

    # Tighten the matte and erode the lower grass halo slightly.
    mc_img = Image.fromarray((mc * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.7))
    mc2 = np.asarray(mc_img).astype(np.float32) / 255.0
    mc2 = np.clip((mc2 - 0.08) / 0.9, 0.0, 1.0)

    rgba = np.dstack([fur, mc2])
    img = trim_rgba(rgba, pad=16)
    # Fit inside 1800px on the long edge (WebGL texture friendly).
    scale = 1800 / max(img.size)
    img = img.resize((round(img.width * scale), round(img.height * scale)), Image.LANCZOS)
    img.save(CREATURES / "guardian.webp", "WEBP", quality=90, method=6)
    # preview on a dark forest tone
    prev = img.copy(); prev.thumbnail((900, 900), Image.LANCZOS)
    bg = Image.new("RGBA", prev.size, (11, 22, 20, 255)); bg.alpha_composite(prev)
    bg.convert("RGB").save(WORK / "guardian-final-prev.jpg", quality=88)
    print("guardian", img.size)


# --------------------------------------------------------------------------- #
# 2. Kingfisher (perched + flight)
# --------------------------------------------------------------------------- #
def build_bird(crop_name: str, mask_name: str, out_name: str, out_height: int, grade_sat: float = 0.95) -> None:
    src = Image.open(WORK / crop_name).convert("RGB")
    m = load_mask_image = Image.open(WORK / mask_name).convert("L").resize(src.size, Image.LANCZOS)
    s = np.asarray(src).astype(np.float32) / 255.0
    a = np.asarray(m).astype(np.float32) / 255.0
    a = smoothstep(0.14, 0.82, a)
    lum = (s @ np.array([0.299, 0.587, 0.114], dtype=np.float32))[..., None]
    s2 = lum + (s - lum) * grade_sat
    s2 = np.clip((s2 - 0.5) * 1.06 + 0.52, 0.0, 1.0)
    img = trim_rgba(np.dstack([s2, a]), pad=14)
    imposter = out_height / max(img.size)
    img = img.resize((round(img.width * imposter), round(img.height * imposter)), Image.LANCZOS)
    img.save(CREATURES / out_name, "WEBP", quality=90, method=6)
    prev = img.copy(); prev.thumbnail((800, 800), Image.LANCZOS)
    bg = Image.new("RGBA", prev.size, (11, 22, 20, 255)); bg.alpha_composite(prev)
    bg.convert("RGB").save(WORK / f"{out_name.replace('.webp', '')}-prev.jpg", quality=86)
    print(out_name, img.size)


# --------------------------------------------------------------------------- #
# 3. Oil lamp (diya bowl without its original flame)
# --------------------------------------------------------------------------- #
def build_diya() -> None:
    src = Image.open(WORK / "diya-crop.jpg").convert("RGB")
    W, H = src.size
    s = np.asarray(src).astype(np.float32) / 255.0
    a = load_mask(WORK / "diya-mask.png", (W, H))
    a = smoothstep(0.2, 0.85, a)

    xx = np.arange(W, dtype=np.float32)[None, :]
    yy = np.arange(H, dtype=np.float32)[:, None]
    # The original flame lives above the bowl rim line (measured on the crop).
    rim = 292.0 + (xx - 213.0) * (106.0 / 889.0)
    keep = smoothstep(-14.0, 22.0, yy - rim + (xx > 1180) * 400.0)
    a = a * keep

    lum = (s @ np.array([0.299, 0.587, 0.114], dtype=np.float32))[..., None]
    # Lift and warm the bowl so it reads on the dark temple stone.
    s2 = (lum + (s - lum) * 0.92) * 1.5
    s2 = np.clip((s2 - 0.5) * 1.12 + 0.56, 0.0, 1.0) * np.array([1.12, 0.96, 0.84], dtype=np.float32)
    warm = np.clip(s2 - 0.55, 0.0, 1.0) * 0.0  # (clipping kept simple; no extra emissive)
    rgba = np.dstack([np.clip(s2, 0, 1), a])
    img = trim_rgba(rgba, pad=10)
    img = img.resize((round(img.width * 760 / img.width), round(img.height * 760 / img.width)), Image.LANCZOS)
    img.save(CREATURES / "diya.webp", "WEBP", quality=90, method=6)
    prev = img.copy(); prev.thumbnail((700, 700), Image.LANCZOS)
    bg = Image.new("RGBA", prev.size, (38, 44, 40, 255)); bg.alpha_composite(prev)
    bg.convert("RGB").save(WORK / "diya-final-prev.jpg", quality=88)
    print("diya", img.size)


# --------------------------------------------------------------------------- #
# 4. Wind fronds (real photographic leaf cut-outs)
# --------------------------------------------------------------------------- #
def build_fronds() -> None:
    sys.path.insert(0, str(ROOT / "scripts" / "forest-photo"))
    from build_plates import leaf_cutout  # type: ignore

    specs = [
        ("frond-a", "fern-single", 760, (0.62, 0.86, 0.74), 0.96, 0.8, 0.0, False),
        ("frond-b", "fern-bush", 860, (0.66, 0.9, 0.78), 1.25, 1.2, 0.0, False),
        ("frond-c", "palm", 900, (0.64, 0.88, 0.76), 0.86, 1.2, 10.0, True),
    ]
    for name, photo, width, tint, gain, blur, rot, flip in specs:
        cut = leaf_cutout(SRC_PHOTO / f"{photo}.jpg", width, tint, gain, blur, 6.5)
        if flip:
            cut = cut.transpose(Image.FLIP_LEFT_RIGHT)
        if rot:
            cut = cut.rotate(rot, resample=Image.BICUBIC, expand=True)
        cut = trim_rgba(np.asarray(cut).astype(np.float32) / 255.0, thresh=0.015, pad=10)
        cut.save(FX / f"{name}.webp", "WEBP", quality=86, method=6)
        prev = cut.copy(); prev.thumbnail((500, 500), Image.LANCZOS)
        bg = Image.new("RGBA", prev.size, (11, 22, 20, 255)); bg.alpha_composite(prev)
        bg.convert("RGB").save(WORK / f"{name}-prev.jpg", quality=84)
        print(name, cut.size)


if __name__ == "__main__":
    build_guardian()
    build_bird("kingfisher-crop.jpg", "kingfisher-mask.png", "kingfisher.webp", 1200)
    build_bird("kingfisher-flight-crop.jpg", "kingfisher-flight-mask.png", "kingfisher-flight.webp", 900, grade_sat=1.02)
    build_diya()
    build_fronds()
