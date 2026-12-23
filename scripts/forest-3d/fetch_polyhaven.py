#!/usr/bin/env python3
"""Fetch the CC0 Poly Haven pieces used by the 3D Living Forest.

All Poly Haven assets are CC0 (https://polyhaven.com/license). Models are
downloaded as glTF + 1k JPG texture includes; PBR maps are converted to WebP
to keep the runtime payload small. Re-run with `--force` to refresh.

Run: python3 scripts/forest-3d/fetch_polyhaven.py
"""
from __future__ import annotations

import io
import json
import sys
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "environment" / "forest3d"
UA = {"User-Agent": "SaifPortfolioAssetFetch/1.0"}

MODELS = [
    "fern_02",
    "calathea_orbifolia_01",
    "anthurium_botany_01",
    "periwinkle_plant",
    "grass_medium_01",
    "rock_moss_set_01",
    "rock_moss_set_02",
    "root_cluster_02",
    "dead_tree_trunk",
    "modular_fort_01",
    "brass_diya_lantern",
    "shrub_02",
    "shrub_03",
    "nettle_plant",
    "weed_plant_02",
    "street_rat",
]

# id -> { map: Poly Haven file key }
TEXTURES = {
    "bark_brown_02": {"diff": "Diffuse", "nor": "nor_gl", "arm": "arm"},
    "forest_ground_04": {"diff": "Diffuse", "nor": "nor_gl", "arm": "arm"},
    "mossy_sandstone": {"diff": "Diffuse", "nor": "nor_gl", "arm": "arm"},
    "cliff_side": {"diff": "Diffuse", "nor": "nor_gl", "arm": "arm"},
}

HDRIS = {"forest_slope": "1k"}


def get_json(url: str):
    return json.load(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60))


def fetch(url: str) -> bytes:
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()


def save_webp(raw: bytes, dest: Path, quality: int = 86) -> None:
    im = Image.open(io.BytesIO(raw)).convert("RGB")
    dest.parent.mkdir(parents=True, exist_ok=True)
    im.save(dest, "WEBP", quality=quality, method=5)


def fetch_model(mid: str, force: bool) -> None:
    folder = OUT / "models" / mid
    info = get_json(f"https://api.polyhaven.com/files/{mid}")
    g = info["gltf"]["1k"]["gltf"]
    gltf_path = folder / f"{mid}.gltf"
    files: list[tuple[str, Path, str]] = [(g["url"], gltf_path, "raw")]
    for rel, meta in g.get("include", {}).items():
        dest = folder / rel
        if rel.endswith(".jpg") or rel.endswith(".png"):
            dest = dest.with_suffix(".webp")
        files.append((meta["url"], dest, "image" if rel.endswith((".jpg", ".png")) else "raw"))
    changed = False
    for url, dest, kind in files:
        if dest.exists() and not force:
            continue
        raw = fetch(url)
        dest.parent.mkdir(parents=True, exist_ok=True)
        if kind == "image":
            save_webp(raw, dest)
        else:
            dest.write_bytes(raw)
        changed = True
    # Rewrite .jpg/.png texture URIs inside the glTF to the converted .webp files.
    if changed and gltf_path.exists():
        doc = json.loads(gltf_path.read_text())
        for img in doc.get("images", []):
            uri = img.get("uri")
            if uri and uri.lower().endswith((".jpg", ".png")):
                img["uri"] = str(Path(uri).with_suffix(".webp"))
        gltf_path.write_text(json.dumps(doc, separators=(",", ":")))
    total = sum(p.stat().st_size for p in folder.rglob("*") if p.is_file())
    print(f"model {mid:24} {total / 1048576:6.2f} MB")


def fetch_texture(tid: str, maps: dict[str, str], force: bool) -> None:
    info = get_json(f"https://api.polyhaven.com/files/{tid}")
    for key, ph_key in maps.items():
        dest = OUT / "textures" / f"{tid}_{key}.webp"
        if dest.exists() and not force:
            continue
        meta = info[ph_key]["1k"]["jpg"]
        save_webp(fetch(meta["url"]), dest, quality=82)
    print(f"texture {tid}")


def fetch_hdri(hid: str, res: str, force: bool) -> None:
    dest = OUT / "hdri" / f"{hid}_{res}.hdr"
    if dest.exists() and not force:
        return
    info = get_json(f"https://api.polyhaven.com/files/{hid}")
    meta = info["hdri"][res]["hdr"]
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(fetch(meta["url"]))
    print(f"hdri {hid} {res} {dest.stat().st_size / 1048576:.2f} MB")


def main() -> None:
    """Fetch the CC0 pieces; run optimize_assets.py afterwards to trim the
    unused root variants and normalise texture/foliage sizes."""
    force = "--force" in sys.argv
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "LICENSE.txt").write_text(
        "Poly Haven assets are CC0 1.0 Universal (public domain dedication).\n"
        "Source: https://polyhaven.com/ — https://polyhaven.com/license\n"
        "Fetched by scripts/forest-3d/fetch_polyhaven.py\n"
    )
    for mid in MODELS:
        fetch_model(mid, force)
    for tid, maps in TEXTURES.items():
        fetch_texture(tid, maps, force)
    for hid, res in HDRIS.items():
        fetch_hdri(hid, res, force)
    total = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file())
    print(f"TOTAL forest3d payload {total / 1048576:.2f} MB")


if __name__ == "__main__":
    main()
