# NEBULA — Asset Inventory

The **Explore** world is built from **procedural Three.js geometry** — no
external GLB/HDR/texture files are loaded at runtime. The **Quick** portfolio
uses a small, locally stored photographic environment instead.

## Explore assets

| Asset | Source | License | Notes |
| --- | --- | --- | --- |
| _(none)_ | — | — | All scenes use in-code primitives: boxes, cylinders, spheres, tori, cones, octahedra and planes, tinted and emissive-shaded at runtime. |

## Quick environment assets

All files live under `public/environment/quick/` and are served locally.
The photographs were resized and converted to AVIF/WebP; the cut-outs keep
their alpha and are shipped as WebP.

| Asset | Source | Author / license | Used for |
| --- | --- | --- | --- |
| `rainforest-desktop.avif`, `rainforest-desktop.webp` (2880×1620), `rainforest-mobile.avif`, `rainforest-mobile.webp` (1200×2133) | [PxHere photo 645274](https://pxhere.com/en/photo/645274) | PxHere contributors, CC0 | Photographic night-forest foundation |
| `branch-near.webp`, `branch-lit.webp`, `fern-near.webp`, `vine-near.webp` | [paramecij's vegetation base texture pack](https://opengameart.org/content/paramecijs-vegetation-base-texture-pack) | paramecij, CC0 | Foreground framing plates |
| `fungus-b.webp` | [Trametes versicolor cutout](https://specimen.gallery/taxa/95) | Specimen Gallery, CC0 | Bioluminescent turkey-tail bracket fungus accent |

The remaining Quick effects — haze, selective light shafts, scrims, spores and
the flying silhouettes — are CSS/canvas, not downloaded media.

## Design rationale

The previous build loaded ~9 MB of models and textures up front (a rigged
character, 15 nature GLBs, 11 sci-fi structures, an HDR sky and ground
textures). That payload was the single largest cause of slow first
interaction. The rebuild replaced all of it with lightweight procedural
geometry:

- **Temple, Observatory, Forge, Vault, Sanctuary, Nexus, Arrival Valley** —
  stone pillars, doors, floating crystals, workbenches, data tablets and
  communication terminals are all built from Three.js primitives.
- **Lighting** — ambient + hemisphere + two directional lights; no HDR
  environment map, no shadow-casting lights by default.
- **Atmosphere** — exponential fog + emissive materials for the bioluminescent
  look, at a fraction of the cost of real-time IBL.

## If external models are added later

When a fitting CC0 asset is introduced, record it here with: name, source URL,
author, license, local path under `public/`, and which location uses it. Prefer
locally stored, compressed assets (draco/meshopt GLB, KTX2 textures) and load
them only for the location that needs them via `next/dynamic`.

Good CC0 sources:

- [Poly Haven](https://polyhaven.com/) — HDRIs, textures, models
- [Kenney](https://kenney.nl/assets) — low-poly game asset packs
- [KayKit](https://kaylousberg.itch.io/) — sci-fi / modular structure packs
