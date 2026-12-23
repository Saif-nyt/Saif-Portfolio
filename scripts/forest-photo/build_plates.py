#!/usr/bin/env python3
"""Build the photographic plates for the Quick-mode Living Forest journey.

Every landmark ships four depth-separated plates (sky, land, frame, fg) at a
desktop 16:9 and a phone 9:19.5 crop, in AVIF + WebP.

The source material is real photography (Unsplash + Pexels licenses — see
ASSETS.md). Nothing is illustrated. Each layer is a *different* photograph
chosen for that depth, graded onto one shared film curve so light direction and
colour agree even though the material changes:

* ``land``  — the landmark photograph itself: sharp, full detail, photographic
              halation from its own highlights.
* ``sky``   — a distant atmospheric photograph (sunlight through the canopy,
              mist, a cloud sea, a turquoise basin), heavily defocused and
              lifted: an opaque backdrop parallax can never expose.
* ``frame`` — the chapter's own canopy, scaled 1.3x and anchored to the top
              edge, masked into an organic lobed silhouette and defocused, i.e.
              leaves passing the camera. Real, luminance-keyed fronds add a
              sharp-ish edge that is not a copy of the plate.
* ``fg``    — a foreground photograph (undergrowth, taro, wet rock), anchored
              to the bottom edge, masked into laping lobes, blurred and
              darkened: near-camera bokeh built from real material.

Output is 3072x1728 (desktop) / 1290x2795 (phone) so the plates stay sharp on
2x displays and large monitors instead of being upscaled from 2000 px sources.

Usage:  python3 scripts/forest-photo/build_plates.py [--only slug …] [--preview]
"""

from __future__ import annotations

import argparse
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
SRC = Path(__file__).resolve().parent / "sources"
OUT = ROOT / "public" / "assets" / "forest"
PREV = Path(__file__).resolve().parent / "previews"

DESKTOP = (3072, 1728)
MOBILE = (1290, 2795)

LUM = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)


# --------------------------------------------------------------------------- #
# grade
# --------------------------------------------------------------------------- #
def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / max(edge1 - edge0, 1e-6), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


@dataclass
class Grade:
    """One chapter's film look. Values are channel gains, not RGB colours."""

    wb: tuple[float, float, float] = (1.0, 1.0, 1.0)
    sat: float = 0.88
    contrast: float = 1.08
    shadow: tuple[float, float, float] = (0.92, 1.0, 1.09)
    high: tuple[float, float, float] = (1.07, 1.01, 0.94)
    haze: tuple[float, float, float] = (0.12, 0.17, 0.16)
    haze_amt: float = 0.08
    target: float = 0.29
    vignette: float = 0.32
    bloom: float = 0.26
    clarity: float = 0.5


def grade(arr: np.ndarray, g: Grade) -> np.ndarray:
    """arr: float32 HxWx3 in 0..255 -> float32 0..255."""
    a = arr.astype(np.float32) / 255.0
    a = np.clip(a * np.array(g.wb, dtype=np.float32), 0.0, 4.0)

    luma = a @ LUM
    a = luma[..., None] + (a - luma[..., None]) * g.sat

    # film curve: gentle toe + shoulder, then midtone contrast
    a = np.clip(a, 0.0, 1.0)
    a = a * a * (3.0 - 2.0 * a) * 0.30 + a * 0.70
    a = (a - 0.44) * g.contrast + 0.44
    a = np.clip(a, 0.0, 1.25)

    # split toning on the pre-exposure luminance
    lw = np.clip(luma, 0.0, 1.0)[..., None] ** 0.85
    a = a * (
        np.array(g.shadow, dtype=np.float32) * (1.0 - lw)
        + np.array(g.high, dtype=np.float32) * lw
    )

    # auto exposure: every chapter sits at the same key
    mean = float(np.clip(a, 0.0, 1.0).mean())
    a = a * float(np.clip(g.target / max(mean, 1e-3), 0.55, 2.1))

    # atmospheric haze
    a = a * (1.0 - g.haze_amt) + np.array(g.haze, dtype=np.float32) * g.haze_amt

    # elliptical vignette, biased low so the sky stays open
    h, w = a.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    nx = (xx / max(w - 1, 1) - 0.5) * 2.0
    ny = (yy / max(h - 1, 1) - 0.47) * 2.0
    r = np.sqrt(nx * nx * 0.84 + ny * ny) / 1.24
    vig = 1.0 - g.vignette * np.clip((r - 0.30) / 0.92, 0.0, 1.0) ** 1.45
    a = a * vig[..., None]

    return np.clip(a, 0.0, 1.0) * 255.0


def to_image(arr: np.ndarray) -> Image.Image:
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")


def add_bloom(arr: np.ndarray, amount: float, tint: tuple[float, float, float]) -> np.ndarray:
    """Photographic halation: screen the image's own clipped highlights back
    over itself. Derived from the plate's luminance, so it only ever thickens
    light that is really there — no invented glow."""
    if amount <= 0.0:
        return arr
    a = np.clip(arr / 255.0, 0.0, 1.0)
    lum = a @ LUM
    hi = np.clip((lum - 0.68) / 0.32, 0.0, 1.0) ** 1.7
    src = (a * hi[..., None] * np.array(tint, dtype=np.float32) * 255.0).astype(np.uint8)
    radius = max(4, int(0.016 * a.shape[1]))
    glow = np.asarray(
        Image.fromarray(src, "RGB").filter(ImageFilter.GaussianBlur(radius))
    ).astype(np.float32) / 255.0
    out = 1.0 - (1.0 - a) * (1.0 - glow * amount)
    return np.clip(out, 0.0, 1.0) * 255.0


def cover(
    im: Image.Image,
    size: tuple[int, int],
    fy: float = 0.5,
    fx: float = 0.5,
    zoom: float = 1.0,
) -> Image.Image:
    W, H = size
    w, h = im.size
    s = max(W / w, H / h) * zoom
    im = im.resize((max(W, int(round(w * s))), max(H, int(round(h * s)))), Image.LANCZOS)
    x = int(round((im.width - W) * fx))
    y = int(round((im.height - H) * fy))
    return im.crop((x, y, x + W, y + H))


def sharpen(im: Image.Image, amount: float = 0.5) -> Image.Image:
    return im.filter(ImageFilter.UnsharpMask(radius=1.2, percent=int(amount * 100), threshold=3))


# --------------------------------------------------------------------------- #
# masks
# --------------------------------------------------------------------------- #
def vertical_mask(H: int, W: int, start: float, end: float, invert: bool = False) -> np.ndarray:
    y = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None]
    m = smoothstep(start, end, y) if not invert else 1.0 - smoothstep(start, end, y)
    return np.broadcast_to(m, (H, W)).astype(np.float32)


def side_falloff(H: int, W: int, edge: float = 0.10) -> np.ndarray:
    x = np.linspace(0.0, 1.0, W, dtype=np.float32)[None, :]
    return (smoothstep(0.0, edge, x) * smoothstep(0.0, edge, 1.0 - x)).astype(np.float32)


def organic_mask(
    H: int,
    W: int,
    edge: str,
    lobes: list[tuple[float, float, float, float]],
    side: float = 0.12,
    feather: float = 0.34,
) -> np.ndarray:
    """Union of soft ellipses that rise off one edge of the frame, plus a thin
    band along that edge. Reads as foliage, not as a blurred rectangle."""
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    nx = xx / max(W - 1, 1)
    ny = yy / max(H - 1, 1)
    m = np.zeros((H, W), dtype=np.float32)
    for cx, cy, rx, ry in lobes:
        d = np.sqrt(((nx - cx) / max(rx, 1e-3)) ** 2 + ((ny - cy) / max(ry, 1e-3)) ** 2)
        m = np.maximum(m, 1.0 - smoothstep(1.0 - feather, 1.0, d))
    if edge == "bottom":
        m = np.maximum(m, smoothstep(0.88, 1.0, ny))
    else:
        m = np.maximum(m, 1.0 - smoothstep(0.0, 0.12, ny))
    return np.clip(m, 0.0, 1.0) * side_falloff(H, W, side)


# --------------------------------------------------------------------------- #
# derived plates (same photograph, different depth)
# --------------------------------------------------------------------------- #
def derived(
    land: Image.Image,
    size: tuple[int, int],
    scale: float,
    anchor: str,
    blur: float,
    darken: float,
    mask: np.ndarray,
    strength: float,
) -> Image.Image:
    W, H = size
    big = land.resize((int(W * scale), int(H * scale)), Image.LANCZOS)
    if anchor == "top":
        left, top = (big.width - W) // 2, 0
    elif anchor == "bottom":
        left, top = (big.width - W) // 2, big.height - H
    elif anchor == "bottom-left":
        left, top = 0, big.height - H
    elif anchor == "bottom-right":
        left, top = big.width - W, big.height - H
    else:
        left, top = (big.width - W) // 2, (big.height - H) // 2
    crop = big.crop((left, top, left + W, top + H))
    if blur > 0:
        crop = crop.filter(ImageFilter.GaussianBlur(blur))
    arr = np.asarray(crop).astype(np.float32) * (1.0 - darken)
    alpha = np.clip(mask * strength, 0.0, 1.0) * 255.0
    rgba = np.dstack([arr, alpha]).astype(np.uint8)
    return Image.fromarray(rgba, "RGBA")


# --------------------------------------------------------------------------- #
# keyed leaf accents (real photography, soft-masked, tints matched to scene)
# --------------------------------------------------------------------------- #
def leaf_cutout(
    path: Path,
    width: int,
    tint: tuple[float, float, float],
    gain: float,
    blur: float,
    key: float = 6.5,
) -> Image.Image:
    im = Image.open(path).convert("RGB")
    w, h = im.size
    im = im.resize((max(8, int(width)), max(8, int(h * width / w))), Image.LANCZOS)
    arr = np.asarray(im).astype(np.float32) / 255.0
    r, g, b = arr[..., 0], arr[..., 1], arr[..., 2]
    luma = arr @ LUM
    # green dominance keeps pale sky and grey bark out of the matte; any
    # neutral/blue/orange background pixel gets zero weight so no rectangle
    # of the source frame can survive into the plate
    chroma_g = g - 0.5 * (r + b)
    green = np.clip(chroma_g * key + 0.10, 0.0, 1.0)
    alpha = smoothstep(0.03, 0.26, luma) * green
    hh, ww = alpha.shape
    # radial falloff so a photographed border can never become a straight edge
    yy, xx = np.mgrid[0:hh, 0:ww].astype(np.float32)
    cx, cy = (ww - 1) / 2.0, (hh - 1) / 2.0
    rr = np.sqrt(((xx - cx) / max(cx, 1)) ** 2 + ((yy - cy) / max(cy, 1)) ** 2)
    alpha = alpha * (1.0 - smoothstep(0.52, 1.12, rr))
    rgb = np.clip(arr * gain * np.array(tint, dtype=np.float32), 0.0, 1.0)
    out = Image.fromarray((np.dstack([rgb, alpha]) * 255.0).astype(np.uint8), "RGBA")
    if blur > 0:
        out = out.filter(ImageFilter.GaussianBlur(blur))
    return out


@dataclass
class Leaf:
    src: str
    plane: str          # "frame" | "fg"
    width: float        # fraction of the plate width
    x: float            # fraction of the plate width (may sit off-canvas)
    y: float            # fraction of the plate height
    tint: tuple[float, float, float]
    gain: float = 0.5
    blur: float = 3.0
    rot: float = 0.0
    flip: bool = False
    opacity: float = 0.9
    key: float = 6.5


def compose_leaves(size: tuple[int, int], leaves: list[Leaf]) -> Image.Image:
    W, H = size
    canvas = Image.new("RGBA", size, (0, 0, 0, 0))
    for lf in leaves:
        cut = leaf_cutout(SRC / f"{lf.src}.jpg", int(lf.width * W), lf.tint, lf.gain, lf.blur, lf.key)
        if lf.flip:
            cut = cut.transpose(Image.FLIP_LEFT_RIGHT)
        if lf.rot:
            cut = cut.rotate(lf.rot, resample=Image.BICUBIC, expand=True)
        if lf.opacity < 1.0:
            px = np.asarray(cut).astype(np.float32)
            px[..., 3] *= lf.opacity
            cut = Image.fromarray(px.astype(np.uint8), "RGBA")
        canvas.alpha_composite(cut, (int(lf.x * W), int(lf.y * H)))
    return canvas


def stack(*layers: Image.Image) -> Image.Image:
    base = layers[0].convert("RGBA")
    for layer in layers[1:]:
        base = alpha_composite_safe(base, layer.convert("RGBA"))
    return base


def alpha_composite_safe(base: Image.Image, top: Image.Image) -> Image.Image:
    out = base.copy()
    out.alpha_composite(top)
    return out


# --------------------------------------------------------------------------- #
# landmarks
# --------------------------------------------------------------------------- #
@dataclass
class Landmark:
    slug: str
    photo: str
    grade: Grade
    crop_desktop: float = 0.5
    crop_mobile: float = 0.5
    fx_desktop: float = 0.5
    fx_mobile: float = 0.5
    zoom: float = 1.0
    sky_photo: str | None = None
    sky_crop: float = 0.45
    sky_zoom: float = 1.04
    fg_photo: str | None = None     # mass photograph under the keyed fronds
    fg_crop: tuple[float, float] = (0.72, 0.5)
    fg_zoom: float = 1.35
    frame_photo: str | None = None
    frame_crop: float = 0.45
    frame_zoom: float = 1.1
    fg_darken: float = 0.60
    fg_scale: float = 1.55
    bloom_tint: tuple[float, float, float] = (1.0, 0.94, 0.84)
    lobes_top: list[tuple[float, float, float, float]] = field(default_factory=list)
    lobes_bottom: list[tuple[float, float, float, float]] = field(default_factory=list)
    leaves: list[Leaf] = field(default_factory=list)


LANDMARKS: list[Landmark] = [
    Landmark(
        slug="heart-tree",
        photo="tree-giant",
        sky_photo="canopy-light",
        sky_crop=0.40,
        grade=Grade(
            wb=(1.03, 1.0, 0.97),
            sat=0.95,
            contrast=1.10,
            shadow=(0.89, 1.0, 1.13),
            high=(1.11, 1.01, 0.91),
            haze=(0.10, 0.17, 0.16),
            haze_amt=0.08,
            target=0.30,
            vignette=0.32,
            bloom=0.30,
            clarity=0.55,
        ),
        crop_desktop=0.54,
        crop_mobile=0.40,
        fx_desktop=0.47,
        fx_mobile=0.5,
        zoom=1.02,
        bloom_tint=(1.0, 0.93, 0.80),
        lobes_top=[
            (0.06, -0.10, 0.40, 0.34),
            (0.42, -0.16, 0.34, 0.26),
            (1.02, -0.08, 0.36, 0.30),
        ],
        lobes_bottom=[
            (-0.04, 1.06, 0.34, 0.46),
            (0.46, 1.10, 0.30, 0.34),
            (1.04, 1.02, 0.32, 0.48),
        ],
        leaves=[
            Leaf("fern-black", "frame", 0.46, -0.10, -0.16, (0.56, 0.78, 0.70), gain=0.5, blur=5.0, rot=-7, opacity=0.82),
            Leaf("palm", "frame", 0.40, 0.72, -0.20, (0.58, 0.80, 0.72), gain=0.44, blur=5.6, rot=8, flip=True, opacity=0.74),
            Leaf("fern-bush", "fg", 0.40, -0.12, 0.58, (0.50, 0.72, 0.64), gain=0.4, blur=11.0, rot=-4, opacity=0.72),
            Leaf("fern-single", "fg", 0.34, 0.72, 0.62, (0.48, 0.70, 0.62), gain=0.36, blur=13.0, rot=-5, flip=True, opacity=0.66),
        ],
    ),
    Landmark(
        slug="canopy-settlement",
        photo="walkway",
        sky_photo="forest-trunks",
        sky_crop=0.42,
        grade=Grade(
            wb=(1.02, 1.0, 0.96),
            sat=0.92,
            contrast=1.08,
            shadow=(0.92, 1.0, 1.07),
            high=(1.04, 1.03, 0.99),
            haze=(0.14, 0.20, 0.19),
            haze_amt=0.11,
            target=0.30,
            vignette=0.32,
            bloom=0.26,
            clarity=0.52,
        ),
        crop_desktop=0.50,
        crop_mobile=0.46,
        fx_desktop=0.52,
        fx_mobile=0.56,
        bloom_tint=(1.0, 0.93, 0.80),
        lobes_top=[
            (-0.02, -0.12, 0.42, 0.34),
            (0.48, -0.18, 0.30, 0.24),
            (1.04, -0.10, 0.38, 0.32),
        ],
        lobes_bottom=[
            (0.04, 1.08, 0.38, 0.42),
            (0.52, 1.12, 0.30, 0.30),
            (0.98, 1.04, 0.34, 0.44),
        ],
        leaves=[
            Leaf("palm", "frame", 0.38, 0.70, -0.22, (0.52, 0.70, 0.62), gain=0.36, blur=6.4, rot=-6, flip=True, opacity=0.6),
            Leaf("fern-bush", "frame", 0.34, -0.14, -0.20, (0.52, 0.70, 0.62), gain=0.38, blur=6.0, rot=6, opacity=0.62),
            Leaf("walkway", "fg", 0.46, -0.10, 0.60, (0.46, 0.66, 0.58), gain=0.34, blur=10.0, rot=3, opacity=0.7, key=4.2),
            Leaf("fern-single", "fg", 0.30, 0.74, 0.64, (0.46, 0.62, 0.56), gain=0.32, blur=13.0, rot=4, flip=True, opacity=0.58),
        ],
    ),
    Landmark(
        slug="sanctuary",
        photo="temple",
        sky_photo="falls-mist",
        sky_crop=0.30,
        grade=Grade(
            wb=(0.99, 1.0, 1.04),
            sat=0.86,
            contrast=1.11,
            shadow=(0.88, 0.97, 1.15),
            high=(1.08, 1.0, 0.93),
            haze=(0.11, 0.15, 0.19),
            haze_amt=0.10,
            target=0.285,
            vignette=0.34,
            bloom=0.28,
            clarity=0.56,
        ),
        crop_desktop=0.52,
        crop_mobile=0.50,
        fx_desktop=0.46,
        fx_mobile=0.44,
        zoom=1.02,
        bloom_tint=(1.0, 0.96, 0.88),
        lobes_top=[
            (0.04, -0.12, 0.44, 0.30),
            (0.52, -0.18, 0.30, 0.22),
            (1.02, -0.10, 0.34, 0.28),
        ],
        lobes_bottom=[
            (-0.02, 1.06, 0.38, 0.40),
            (0.50, 1.10, 0.28, 0.28),
            (1.02, 1.04, 0.34, 0.42),
        ],
        leaves=[
            Leaf("fern-dark", "frame", 0.46, -0.14, -0.14, (0.50, 0.66, 0.82), gain=0.44, blur=5.0, rot=7, opacity=0.8),
            Leaf("palm", "frame", 0.38, 0.74, -0.20, (0.54, 0.68, 0.84), gain=0.42, blur=5.4, rot=-8, opacity=0.72),
            Leaf("fern-bush", "fg", 0.38, -0.10, 0.60, (0.44, 0.60, 0.76), gain=0.34, blur=11.5, rot=-3, opacity=0.66),
            Leaf("fern-single", "fg", 0.30, 0.76, 0.64, (0.46, 0.62, 0.78), gain=0.34, blur=13.0, rot=-3, flip=True, opacity=0.62),
        ],
    ),
    Landmark(
        slug="waterfall",
        photo="falls",
        sky_photo="pools",
        sky_crop=0.30,
        fg_photo="falls-mist",
        fg_crop=(0.66, 0.30),
        fg_zoom=1.5,
        grade=Grade(
            wb=(0.98, 1.0, 1.04),
            sat=0.98,
            contrast=1.09,
            shadow=(0.87, 0.99, 1.14),
            high=(1.07, 1.02, 0.94),
            haze=(0.13, 0.18, 0.18),
            haze_amt=0.09,
            target=0.30,
            vignette=0.32,
            bloom=0.34,
            clarity=0.56,
        ),
        crop_desktop=0.46,
        crop_mobile=0.44,
        fx_desktop=0.58,
        fx_mobile=0.58,
        zoom=1.25,
        bloom_tint=(1.0, 0.97, 0.92),
        lobes_top=[
            (0.02, -0.12, 0.40, 0.32),
            (0.50, -0.18, 0.32, 0.24),
            (1.04, -0.10, 0.36, 0.30),
        ],
        lobes_bottom=[
            (-0.04, 1.04, 0.36, 0.44),
            (0.44, 1.10, 0.30, 0.32),
            (0.72, 1.06, 0.22, 0.24),
            (1.04, 1.02, 0.34, 0.46),
        ],
        leaves=[
            Leaf("fern-dark", "frame", 0.46, -0.12, -0.16, (0.56, 0.80, 0.76), gain=0.46, blur=5.0, rot=-5, opacity=0.8),
            Leaf("fern-black", "frame", 0.40, 0.74, -0.14, (0.56, 0.80, 0.76), gain=0.42, blur=5.4, rot=5, flip=True, opacity=0.72),
            Leaf("fern-bush", "fg", 0.34, -0.06, 0.62, (0.50, 0.74, 0.70), gain=0.38, blur=11.0, rot=2, opacity=0.66),
            Leaf("palm", "fg", 0.30, 0.78, 0.58, (0.48, 0.72, 0.70), gain=0.32, blur=12.0, rot=-6, flip=True, opacity=0.6),
        ],
    ),
    Landmark(
        slug="observatory",
        photo="ridges",
        sky_photo="cloudsea",
        sky_crop=0.42,
        frame_photo="canopy-light",
        frame_crop=0.34,
        frame_zoom=1.25,
        fg_photo="fern-black",
        fg_crop=(0.55, 0.5),
        fg_zoom=1.7,
        fg_darken=0.64,
        fg_scale=1.45,
        grade=Grade(
            wb=(0.97, 1.00, 1.05),
            sat=1.02,
            contrast=1.09,
            shadow=(0.82, 0.95, 1.14),
            high=(1.26, 1.06, 0.84),
            haze=(0.14, 0.21, 0.27),
            haze_amt=0.11,
            target=0.44,
            vignette=0.28,
            bloom=0.32,
            clarity=0.62,
        ),
        crop_desktop=0.44,
        crop_mobile=0.50,
        fx_desktop=0.50,
        fx_mobile=0.50,
        zoom=1.0,
        bloom_tint=(1.0, 0.92, 0.80),
        lobes_top=[
            (0.02, -0.14, 0.52, 0.38),
            (0.50, -0.20, 0.34, 0.26),
            (1.04, -0.12, 0.46, 0.36),
        ],
        lobes_bottom=[
            (-0.06, 1.04, 0.44, 0.48),
            (0.46, 1.10, 0.34, 0.34),
            (1.06, 1.02, 0.42, 0.50),
        ],
        leaves=[
            Leaf("fern-black", "frame", 0.50, -0.12, -0.16, (0.30, 0.36, 0.40), gain=0.22, blur=5.0, rot=-9, opacity=0.72),
            Leaf("fern-black", "frame", 0.42, 0.76, -0.20, (0.32, 0.38, 0.42), gain=0.22, blur=6.0, rot=7, flip=True, opacity=0.66),
            Leaf("fern-dark", "fg", 0.34, -0.08, 0.60, (0.28, 0.34, 0.36), gain=0.16, blur=13.0, rot=2, opacity=0.55),
            Leaf("fern-single", "fg", 0.30, 0.76, 0.64, (0.26, 0.32, 0.34), gain=0.14, blur=14.0, rot=-3, flip=True, opacity=0.5),
        ],
    ),
    # 03 · The Guardian's Territory — a banyan grove with a natural clearing
    # floor, graded deep emerald and warmed by late-afternoon light.
    Landmark(
        slug="guardian-glade",
        photo="forest-trunks",
        sky_photo="canopy-light",
        sky_crop=0.46,
        grade=Grade(
            wb=(1.01, 1.0, 0.95),
            sat=0.9,
            contrast=1.12,
            shadow=(0.86, 1.0, 1.14),
            high=(1.14, 1.03, 0.88),
            haze=(0.12, 0.18, 0.16),
            haze_amt=0.11,
            target=0.285,
            vignette=0.36,
            bloom=0.38,
            clarity=0.56,
        ),
        crop_desktop=0.84,
        crop_mobile=0.5,
        fx_desktop=0.42,
        fx_mobile=0.5,
        zoom=1.02,
        bloom_tint=(1.0, 0.93, 0.78),
        lobes_top=[
            (0.04, -0.12, 0.42, 0.34),
            (0.46, -0.18, 0.34, 0.26),
            (1.02, -0.10, 0.38, 0.32),
        ],
        lobes_bottom=[
            (-0.04, 1.06, 0.36, 0.44),
            (0.46, 1.10, 0.30, 0.32),
            (1.04, 1.02, 0.34, 0.46),
        ],
        leaves=[
            Leaf("fern-black", "frame", 0.46, -0.10, -0.16, (0.52, 0.74, 0.64), gain=0.46, blur=5.2, rot=-7, opacity=0.8),
            Leaf("palm", "frame", 0.40, 0.72, -0.20, (0.54, 0.76, 0.66), gain=0.42, blur=5.8, rot=8, flip=True, opacity=0.72),
            Leaf("fern-bush", "fg", 0.40, -0.12, 0.58, (0.48, 0.70, 0.60), gain=0.38, blur=11.0, rot=-4, opacity=0.7),
            Leaf("fern-single", "fg", 0.34, 0.72, 0.62, (0.46, 0.68, 0.58), gain=0.34, blur=13.0, rot=-5, flip=True, opacity=0.62),
        ],
    ),
    # 05 · The Enchanted Clearing — turquoise forest pools graded to dusk so
    # restrained bioluminescence can bloom over real water and foliage.
    Landmark(
        slug="enchanted-clearing",
        photo="pools",
        sky_photo="cloudsea",
        sky_crop=0.4,
        grade=Grade(
            wb=(0.92, 0.98, 1.08),
            sat=1.04,
            contrast=1.12,
            shadow=(0.72, 0.92, 1.2),
            high=(1.16, 1.04, 0.88),
            haze=(0.08, 0.16, 0.21),
            haze_amt=0.12,
            target=0.235,
            vignette=0.4,
            bloom=0.42,
            clarity=0.6,
        ),
        crop_desktop=0.5,
        crop_mobile=0.44,
        fx_desktop=0.57,
        fx_mobile=0.54,
        zoom=1.08,
        bloom_tint=(0.86, 0.98, 1.0),
        lobes_top=[
            (0.02, -0.12, 0.44, 0.34),
            (0.50, -0.18, 0.32, 0.24),
            (1.04, -0.10, 0.38, 0.30),
        ],
        lobes_bottom=[
            (-0.04, 1.05, 0.38, 0.44),
            (0.46, 1.10, 0.30, 0.32),
            (1.04, 1.02, 0.36, 0.46),
        ],
        leaves=[
            Leaf("fern-black", "frame", 0.46, -0.12, -0.16, (0.38, 0.6, 0.72), gain=0.36, blur=5.2, rot=-6, opacity=0.78),
            Leaf("fern-bush", "frame", 0.40, 0.72, -0.20, (0.4, 0.62, 0.74), gain=0.34, blur=5.8, rot=7, flip=True, opacity=0.7),
            Leaf("fern-dark", "fg", 0.38, -0.10, 0.6, (0.32, 0.52, 0.62), gain=0.3, blur=11.5, rot=3, opacity=0.66),
            Leaf("fern-single", "fg", 0.32, 0.74, 0.62, (0.3, 0.5, 0.6), gain=0.28, blur=13.0, rot=-4, flip=True, opacity=0.58),
        ],
    ),
    # 06 · The Portfolio Sanctuary — the overgrown stone gateway at the end of
    # the forest path (Ta Som, Angkor), graded to warm late light.
    Landmark(
        slug="sanctuary-gate",
        photo="gate-path",
        sky_photo="canopy-light",
        sky_crop=0.42,
        grade=Grade(
            wb=(1.04, 1.0, 0.94),
            sat=0.92,
            contrast=1.12,
            shadow=(0.84, 0.98, 1.1),
            high=(1.2, 1.05, 0.86),
            haze=(0.16, 0.2, 0.17),
            haze_amt=0.1,
            target=0.31,
            vignette=0.36,
            bloom=0.4,
            clarity=0.58,
        ),
        crop_desktop=0.5,
        crop_mobile=0.5,
        fx_desktop=0.5,
        fx_mobile=0.5,
        zoom=1.08,
        bloom_tint=(1.0, 0.92, 0.78),
        lobes_top=[
            (0.02, -0.12, 0.42, 0.32),
            (0.5, -0.18, 0.34, 0.24),
            (1.04, -0.1, 0.38, 0.3),
        ],
        lobes_bottom=[
            (-0.04, 1.04, 0.36, 0.42),
            (0.46, 1.1, 0.3, 0.32),
            (1.04, 1.02, 0.34, 0.44),
        ],
        leaves=[
            Leaf("fern-black", "frame", 0.46, -0.12, -0.16, (0.44, 0.62, 0.5), gain=0.34, blur=5.4, rot=-7, opacity=0.74),
            Leaf("palm", "frame", 0.4, 0.72, -0.2, (0.46, 0.64, 0.52), gain=0.32, blur=6.0, rot=8, flip=True, opacity=0.66),
            Leaf("fern-bush", "fg", 0.4, -0.12, 0.6, (0.4, 0.58, 0.48), gain=0.28, blur=11.5, rot=-3, opacity=0.62),
            Leaf("fern-single", "fg", 0.32, 0.74, 0.63, (0.38, 0.56, 0.46), gain=0.26, blur=13.0, rot=4, flip=True, opacity=0.56),
        ],
    ),
]


# --------------------------------------------------------------------------- #
# render
# --------------------------------------------------------------------------- #
def build(size: tuple[int, int], lm: Landmark, mobile: bool) -> dict[str, Image.Image]:
    W, H = size
    g = lm.grade
    source = Image.open(SRC / f"{lm.photo}.jpg").convert("RGB")

    land_crop = cover(
        source,
        size,
        lm.crop_mobile if mobile else lm.crop_desktop,
        lm.fx_mobile if mobile else lm.fx_desktop,
        zoom=lm.zoom,
    )
    land_arr = grade(np.asarray(land_crop), g)

    # bottom-third shadow so the copy keeps contrast without a flat scrim
    y = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None, None]
    land_arr = land_arr * (1.0 - 0.18 * np.clip((y - 0.55) / 0.45, 0, 1) ** 1.35)
    land_arr = add_bloom(land_arr, g.bloom, lm.bloom_tint)
    land = sharpen(to_image(land_arr), g.clarity)

    # sky: a distant photograph, heavily defocused, lifted, cooled
    if lm.sky_photo:
        sky_src = cover(
            Image.open(SRC / f"{lm.sky_photo}.jpg").convert("RGB"),
            size,
            lm.sky_crop,
            zoom=lm.sky_zoom,
        )
    else:
        sky_src = land_crop
    sky_img = to_image(
        grade(np.asarray(sky_src), Grade(**{**g.__dict__, "target": g.target * 1.22, "bloom": 0.0}))
    )
    sky_img = sky_img.filter(ImageFilter.GaussianBlur(max(12, int(0.016 * W))))
    sky_img = sky_img.filter(ImageFilter.BoxBlur(2))

    # frame: the chapter's own canopy (or a dedicated canopy photo when the
    # landmark itself is a vista with no leaves overhead), scaled up at the
    # top edge so it reads as foliage passing in front of the camera.
    if lm.frame_photo:
        frame_src = sharpen(
            to_image(
                grade(
                    np.asarray(
                        cover(
                            Image.open(SRC / f"{lm.frame_photo}.jpg").convert("RGB"),
                            size,
                            lm.frame_crop,
                            zoom=lm.frame_zoom,
                        )
                    ),
                    g,
                )
            ),
            0.3,
        )
    else:
        frame_src = land
    frame_mask = organic_mask(H, W, "top", lm.lobes_top, side=0.12, feather=0.42) ** 1.25
    frame = derived(
        frame_src, size, 1.26, "top",
        blur=0.006 * W, darken=0.44, mask=frame_mask, strength=0.92,
    )
    frame = stack(
        frame,
        compose_leaves(size, [lf for lf in lm.leaves if lf.plane == "frame"]),
    )

    # fg: real undergrowth / wet rock living at the bottom edge
    if lm.fg_photo:
        fg_src_img = cover(
            Image.open(SRC / f"{lm.fg_photo}.jpg").convert("RGB"),
            size,
            lm.fg_crop[0],
            lm.fg_crop[1],
            zoom=lm.fg_zoom,
        )
        fg_src = sharpen(to_image(grade(np.asarray(fg_src_img), g)), 0.3)
    else:
        fg_src = land

    fg_mask = organic_mask(H, W, "bottom", lm.lobes_bottom, side=0.10, feather=0.44) ** 1.15
    fg = derived(
        fg_src, size, lm.fg_scale, "bottom",
        blur=0.011 * W, darken=lm.fg_darken, mask=fg_mask, strength=0.94,
    )
    fg = stack(
        fg,
        compose_leaves(size, [lf for lf in lm.leaves if lf.plane == "fg"]),
    )

    return {"sky": sky_img, "land": land, "frame": frame, "fg": fg}


def render(lm: Landmark, preview_only: bool = False) -> None:
    size = (1440, 810) if preview_only else DESKTOP
    layers_d = build(size, lm, mobile=False)

    if preview_only:
        prev = stack(Image.new("RGB", size, (0, 0, 0)), layers_d["land"], layers_d["frame"], layers_d["fg"])
        PREV.mkdir(parents=True, exist_ok=True)
        prev.convert("RGB").save(PREV / f"_preview-{lm.slug}.jpg", "JPEG", quality=90)
        return

    layers_m = build(MOBILE, lm, mobile=True)

    OUT.mkdir(parents=True, exist_ok=True)
    for bp, layers in (("desktop", layers_d), ("mobile", layers_m)):
        for name, img in layers.items():
            base = OUT / f"{lm.slug}-{bp}-{name}"
            if name in ("frame", "fg"):
                img.save(f"{base}.webp", "WEBP", quality=86, method=6)
                img.save(f"{base}.avif", "AVIF", quality=56, speed=5)
            else:
                img.convert("RGB").save(f"{base}.webp", "WEBP", quality=88, method=6)
                img.convert("RGB").save(f"{base}.avif", "AVIF", quality=60, speed=5)

    PREV.mkdir(parents=True, exist_ok=True)
    prev = stack(
        Image.new("RGB", DESKTOP, (0, 0, 0)),
        layers_d["land"],
        layers_d["frame"],
        layers_d["fg"],
    )
    prev.convert("RGB").save(PREV / f"_preview-{lm.slug}.jpg", "JPEG", quality=90)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", nargs="*", default=None)
    ap.add_argument("--preview", action="store_true")
    args = ap.parse_args()
    for lm in LANDMARKS:
        if args.only and lm.slug not in args.only:
            continue
        render(lm, preview_only=args.preview)
        print("rendered", lm.slug)


if __name__ == "__main__":
    main()