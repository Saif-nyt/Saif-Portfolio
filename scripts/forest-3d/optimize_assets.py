#!/usr/bin/env python3
"""Post-process the fetched Poly Haven assets for the 3D Living Forest.

* Trims `root_cluster_02.gltf` to the three root variants actually placed in
  the scene (variants 0-2: d, f, e). The original 8-variant buffer is 11.5 MB,
  mostly one unused 110k-vertex variant; trimming keeps the used roots intact
  and cuts the download to ~2.5 MB.
* Re-encodes the shared 2K PBR texture maps at 1024 px WebP q82 (mip-mapped
  detail is still well above what the camera sees at trail distances).
* Re-encodes the per-model 1K textures at WebP q80.
* Re-encodes the foliage cards at 640 px WebP q82.

Together with removing the unused `rock_face_01` model this cuts the runtime
environment payload from ~43 MB to ~22 MB with no visible quality change.

Run after `fetch_polyhaven.py` and `build_foliage.py`:
    python3 scripts/forest-3d/optimize_assets.py
"""
from __future__ import annotations

import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "public" / "environment" / "forest3d"


def trim_root_cluster(keep_nodes: int = 3) -> None:
    folder = OUT / "models" / "root_cluster_02"
    gltf_path = folder / "root_cluster_02.gltf"
    doc = json.loads(gltf_path.read_text())
    old_uri = doc["buffers"][0]["uri"]
    old_bin = (folder / old_uri).read_bytes()

    scene_nodes = doc["scenes"][doc.get("scene", 0)]["nodes"][:keep_nodes]
    used_meshes = sorted({doc["nodes"][i]["mesh"] for i in scene_nodes})

    used_accessors: set[int] = set()
    used_materials: set[int] = set()
    for mi in used_meshes:
        for prim in doc["meshes"][mi]["primitives"]:
            used_accessors.update(prim.get("attributes", {}).values())
            if "indices" in prim:
                used_accessors.add(prim["indices"])
            if "material" in prim:
                used_materials.add(prim["material"])

    used_textures: set[int] = set()
    for mi in used_materials:
        mat = doc["materials"][mi]
        pbr = mat.get("pbrMetallicRoughness", {})
        for key in ("baseColorTexture", "metallicRoughnessTexture"):
            if key in pbr:
                used_textures.add(pbr[key]["index"])
        for key in ("normalTexture", "occlusionTexture", "emissiveTexture"):
            if key in mat:
                used_textures.add(mat[key]["index"])
    used_images: set[int] = set()
    used_samplers: set[int] = set()
    for ti in used_textures:
        tex = doc["textures"][ti]
        if "source" in tex:
            used_images.add(tex["source"])
        if "sampler" in tex:
            used_samplers.add(tex["sampler"])

    used_bvs: set[int] = set()
    for ai in used_accessors:
        acc = doc["accessors"][ai]
        if "bufferView" in acc:
            used_bvs.add(acc["bufferView"])
        if "sparse" in acc:
            used_bvs.add(acc["sparse"]["indices"]["bufferView"])
            used_bvs.add(acc["sparse"]["values"]["bufferView"])
    for ii in used_images:
        img = doc["images"][ii]
        if "bufferView" in img:
            used_bvs.add(img["bufferView"])

    # Rebuild the binary buffer with only the kept bufferViews.
    new_bin = bytearray()
    bv_remap: dict[int, int] = {}
    new_bvs = []
    for bi in sorted(used_bvs):
        bv = doc["bufferViews"][bi]
        off = bv.get("byteOffset", 0)
        length = bv["byteLength"]
        while len(new_bin) % 4:
            new_bin.append(0)
        bv_remap[bi] = len(new_bvs)
        nb = dict(bv)
        nb["buffer"] = 0
        nb["byteOffset"] = len(new_bin)
        new_bvs.append(nb)
        new_bin.extend(old_bin[off : off + length])

    def rebuild(arr, used):
        ordered = sorted(used)
        remap = {old: new for new, old in enumerate(ordered)}
        return [arr[old] for old in ordered], remap

    new_accessors, acc_map = rebuild(doc["accessors"], used_accessors)
    new_materials, mat_map = rebuild(doc["materials"], used_materials)
    new_textures, tex_map = rebuild(doc["textures"], used_textures)
    new_images, _ = rebuild(doc["images"], used_images)
    new_samplers, sam_map = rebuild(doc.get("samplers", []), used_samplers)

    for acc in new_accessors:
        if "bufferView" in acc:
            acc["bufferView"] = bv_remap[acc["bufferView"]]
        if "sparse" in acc:
            acc["sparse"]["indices"]["bufferView"] = bv_remap[acc["sparse"]["indices"]["bufferView"]]
            acc["sparse"]["values"]["bufferView"] = bv_remap[acc["sparse"]["values"]["bufferView"]]
    for img in new_images:
        if "bufferView" in img:
            img["bufferView"] = bv_remap[img["bufferView"]]
    for tex in new_textures:
        if "source" in tex:
            tex["source"] = {old: new for new, old in enumerate(sorted(used_images))}[tex["source"]]
        if "sampler" in tex:
            tex["sampler"] = sam_map[tex["sampler"]]
    for mat in new_materials:
        pbr = mat.get("pbrMetallicRoughness", {})
        for key in ("baseColorTexture", "metallicRoughnessTexture"):
            if key in pbr:
                pbr[key]["index"] = tex_map[pbr[key]["index"]]
        for key in ("normalTexture", "occlusionTexture", "emissiveTexture"):
            if key in mat:
                mat[key]["index"] = tex_map[mat[key]["index"]]

    new_nodes = []
    for old_i in scene_nodes:
        node = dict(doc["nodes"][old_i])
        node["mesh"] = {old: new for new, old in enumerate(sorted(used_meshes))}[node["mesh"]]
        new_nodes.append(node)
    new_meshes, _ = rebuild(doc["meshes"], used_meshes)
    for mesh in new_meshes:
        for prim in mesh["primitives"]:
            prim["attributes"] = {k: acc_map[v] for k, v in prim["attributes"].items()}
            if "indices" in prim:
                prim["indices"] = acc_map[prim["indices"]]
            if "material" in prim:
                prim["material"] = mat_map[prim["material"]]

    new_uri = "root_cluster_02.bin"
    new_doc = {
        "asset": doc.get("asset", {"version": "2.0"}),
        "scene": 0,
        "scenes": [{"nodes": list(range(len(new_nodes)))}],
        "nodes": new_nodes,
        "meshes": new_meshes,
        "materials": new_materials,
        "textures": new_textures,
        "images": new_images,
        "samplers": new_samplers,
        "accessors": new_accessors,
        "bufferViews": new_bvs,
        "buffers": [{"uri": new_uri, "byteLength": len(new_bin)}],
    }
    gltf_path.write_text(json.dumps(new_doc, separators=(",", ":")))
    (folder / new_uri).write_bytes(bytes(new_bin))
    print(f"trimmed root_cluster_02 -> {len(new_bin) / 1048576:.2f} MB ({len(new_nodes)} variants)")


def reencode(pattern: str, size: int, quality: int, method: int = 6) -> None:
    before = after = 0
    files = sorted(OUT.glob(pattern))
    for path in files:
        before += path.stat().st_size
        im = Image.open(path)
        fmt = im.format
        im.load()
        if max(im.size) > size:
            scale = size / max(im.size)
            im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
        if fmt == "WEBP":
            im.save(path, "WEBP", quality=quality, method=method)
        else:
            im.save(path, "WEBP", quality=quality, method=method)
        after += path.stat().st_size
    print(f"{pattern}: {len(files)} files {before / 1048576:.2f} MB -> {after / 1048576:.2f} MB")


def main() -> None:
    trim_root_cluster(3)
    reencode("textures/*.webp", 1024, 82)
    reencode("models/*/textures/*.webp", 1024, 80)
    reencode("foliage/*.webp", 640, 82)
    total = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file())
    print(f"TOTAL forest3d payload {total / 1048576:.2f} MB")


if __name__ == "__main__":
    main()
