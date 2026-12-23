#!/usr/bin/env python3
"""Build alpha-matted foliage cards for the 3D Living Forest canopy.

The 3D forest needs real leaf-cluster textures for tree crowns and hanging
palms. The project already licenses high-resolution forest photographs
(scripts/forest-photo/sources, see ASSETS.md); this script cuts leafy cards
out of them so the cards keep real leaf detail and transparency.

Outputs WebP RGBA cards to public/environment/forest3d/foliage/.

Run: python3 scripts/forest-3d/build_foliage.py
"""
from __future__ import annotations

from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "scripts" / "forest-photo" / "sources"
OUT = ROOT / "public" / "environment" / "forest3d" / "foliage"
SIZE = 768


def smoothstep(a: float, b: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - a) / (b - a + 1e-6), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def load_crop(name: str, box: tuple[float, float, float, float]) -> np.ndarray:
    im = Image.open(SRC / name).convert("RGB")
    w, h = im.size
    l, t, r, b = box
    im = im.crop((int(l * w), int(t * h), int(r * w), int(b * h))).resize(
        (SIZE, SIZE), Image.LANCZOS
    )
    return np.asarray(im).astype(np.float32) / 255.0


def radial_edge(lo: float, hi: float, phase: float = 0.0) -> np.ndarray:
    yy, xx = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32)
    nx = (xx - (SIZE - 1) / 2) / ((SIZE - 1) / 2)
    ny = (yy - (SIZE - 1) / 2) / ((SIZE - 1) / 2)
    ang = np.arctan2(ny, nx)
    bound = (lo + hi) * 0.5 + 0.1 * np.sin(ang * 3 + 0.7 + phase) + 0.06 * np.sin(ang * 5 + 1.9)
    rr = np.sqrt(nx * nx * 0.95 + ny * ny * 1.03) / bound
    return smoothstep(1.0, 0.62, rr)


def grade(rgb: np.ndarray, gain: float, sat: float, green_tint: float = 1.0) -> np.ndarray:
    rgb = np.clip(rgb * gain, 0.0, 1.0)
    rgb[..., 1] = np.clip(rgb[..., 1] * green_tint, 0.0, 1.0)
    gray = (rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32))[..., None]
    return np.clip(gray + (rgb - gray) * sat, 0.0, 1.0)


def save(out: str, rgb: np.ndarray, alpha: np.ndarray) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    im = Image.fromarray((np.dstack([rgb, alpha]) * 255).astype(np.uint8), "RGBA")
    dest = OUT / f"{out}.webp"
    im.save(dest, "WEBP", quality=86, method=6)
    print(f"{out:14} {dest.stat().st_size // 1024:4} KB  cover={(alpha > 0.4).mean():.2f}")


def canopy(name: str, box: tuple[float, float, float, float], out: str, phase: float) -> None:
    a = load_crop(name, box)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    luma = 0.299 * r + 0.587 * g + 0.114 * b
    # Sky seen through the crown is blue/white; leaves are yellow-green.
    blue = smoothstep(-0.02, 0.06, b - g) * smoothstep(0.2, 0.4, luma)
    # Blown-out white sky: bright and much less yellow than lit foliage.
    white = smoothstep(0.58, 0.78, luma) * smoothstep(-0.04, 0.03, b - r)
    keep = 1.0 - np.clip(np.maximum(blue, white), 0.0, 1.0)
    # Soft matte, then thin the alpha slightly so blue halos vanish.
    keep = np.asarray(
        Image.fromarray((keep * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.4))
    ).astype(np.float32) / 255.0
    keep = smoothstep(0.58, 0.94, keep)
    alpha = np.clip(keep * radial_edge(0.84, 0.96, phase), 0.0, 1.0)
    rgb = a.copy()
    rgb[..., 2] = np.minimum(rgb[..., 2], rgb[..., 1] * 0.82)
    rgb[..., 0] = np.minimum(rgb[..., 0], rgb[..., 1] * 1.28)
    rgb = grade(rgb, 0.94, 0.98)
    save(out, rgb, alpha)


def card(
    name: str,
    box: tuple[float, float, float, float],
    out: str,
    *,
    gain: float,
    sat: float,
    green_tint: float = 1.0,
    edge: tuple[float, float] = (0.86, 0.99),
    phase: float = 0.0,
    dark_fade: bool = False,
) -> None:
    a = load_crop(name, box)
    rgb = grade(a, gain, sat, green_tint)
    alpha = radial_edge(edge[0], edge[1], phase)
    if dark_fade:
        luma = a @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
        alpha *= 0.25 + 0.75 * smoothstep(0.03, 0.14, luma)
    save(out, rgb, alpha)


def main() -> None:
    canopy("canopy-light.jpg", (0.04, 0.02, 0.40, 0.56), "canopy-a", 0.0)
    canopy("canopy-light.jpg", (0.38, 0.18, 0.72, 0.70), "canopy-b", 1.3)
    canopy("canopy-light.jpg", (0.62, 0.02, 0.99, 0.52), "canopy-c", 2.4)
    card("palm.jpg", (0.0, 0.02, 1.0, 0.60), "palm-a", gain=0.66, sat=0.9, green_tint=1.04, edge=(0.86, 0.99))
    card("palm.jpg", (0.0, 0.38, 1.0, 0.98), "palm-b", gain=0.66, sat=0.9, green_tint=1.04, edge=(0.86, 0.99), phase=1.7)
    card("fern-dark.jpg", (0.02, 0.02, 0.98, 0.98), "bush-dark", gain=1.3, sat=1.05, green_tint=1.04, dark_fade=True)
    card("fern-bush.jpg", (0.02, 0.02, 0.98, 0.98), "fern-card", gain=0.74, sat=0.94, dark_fade=True)
    card("fern-bush.jpg", (0.30, 0.05, 0.72, 0.55), "fern-card-b", gain=0.82, sat=0.96, dark_fade=True, phase=2.1)


if __name__ == "__main__":
    main()
