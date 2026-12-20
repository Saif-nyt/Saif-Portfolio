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

### Quick home · Jungle Journey assets

The scroll-driven home journey stores its art under `public/assets/jungle/`.
Backgrounds are colour-graded to a shared moonlit teal palette and exported at
desktop (16:9, 1920×1080) and phone (9:16, 900×1600) crops in AVIF + WebP.
Cut-outs keep alpha and are exported as WebP. The journey also reuses the
existing `fern-near`, `branch-near`, `branch-lit`, `vine-near` and `fungus-b`
plates from `public/environment/quick/` above.

| Asset | Source | Author / license | Used for |
| --- | --- | --- | --- |
| `entrance-desktop.{avif,webp}`, `entrance-mobile.{avif,webp}` | [WordPress Photo Directory — Costa Rica rainforest path](https://pd.w.org/2026/06/7256a317f12cfa816.87318789-2048x1536.jpeg) | Juan Pablo Vega Murillo, CC0 | Scene 01 · The Entrance |
| `explorer-desktop.{avif,webp}`, `explorer-mobile.{avif,webp}` | [WordPress Photo Directory — tropical rainforest tree trunk](https://pd.w.org/2026/10/746ac78a1d708004.49344155-2048x1151.jpg) | Mutebi Ivan Junior, CC0 | Scene 02 · The Explorer |
| `skills-desktop.{avif,webp}`, `skills-mobile.{avif,webp}` | [WordPress Photo Directory — lush forest with tall trees](https://pd.w.org/2024/05/9346654178432e790.00328588-2048x1152.jpg) | NANI SAMIREDDY, CC0 | Scene 03 · The Skills Clearing |
| `forest-desktop.{avif,webp}`, `forest-mobile.{avif,webp}` | [WordPress Photo Directory — wooden path in lush forest](https://pd.w.org/2022/01/53061e20496bffde6.60220347-2048x1376.jpg) | Jennifer Bourn, CC0 | Scene 04 · The Project Forest |
| `final-desktop.{avif,webp}`, `final-mobile.{avif,webp}` | [WordPress Photo Directory — calm pond in tropical forest](https://pd.w.org/2026/12/6456b16669f1b7ab2.06029413-2048x1365.jpg) | Raúl Castro Acuña, CC0 | Scene 05 · The Final Destination |
| `monstera-leaf.webp` | [WordPress Photo Directory — Monstera leaf with natural splits and holes](https://pd.w.org/2026/10/2726ad8f11eee1097.04515417-2009x2048.jpg) | Nelson Rodriguez, CC0 | Hero / foreground tropical leaf (alpha-keyed and re-graded) |
| `fern-fan.webp` | [paramecij's vegetation base texture pack](https://opengameart.org/content/paramecijs-vegetation-base-texture-pack) (`vegetation_fern_01.png`) | paramecij, CC0 | Explorer / final foreground fern (re-graded) |
| `frond-fine.webp` | [paramecij's vegetation base texture pack](https://opengameart.org/content/paramecijs-vegetation-base-texture-pack) (`vegetation_tree_branch_10.png`) | paramecij, CC0 | Hanging canopy frond (re-graded) |

All WordPress Photo Directory files are released under CC0; the OpenGameArt
pack is also CC0. The source files were cropped, colour-graded and compressed
locally — no external image is hotlinked at runtime.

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
