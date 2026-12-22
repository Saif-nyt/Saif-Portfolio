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

### Quick home · Living Forest photographic plates

The scroll-driven home journey ships **80 photographic plates** under
`public/assets/forest/`: five landmarks × four depth layers (`sky`, `land`,
`frame`, `fg`) × two art-directed crops (**desktop 3072×1728**, **mobile
1290×2795**) × two formats (AVIF + WebP). The rendered plates total ~7.8 MB
AVIF (the format every current browser picks) and ~18 MB WebP fallback; the
previous illustrated `public/assets/jungle/` art and the old generator scripts
were removed.

Each layer is a **real photograph at native resolution** (originals 2322–7952
px on the long edge), graded onto one shared film curve so light, colour and
depth agree across the chapter:

- `land` — the chapter's landmark photograph, sharpened with photographic
  halation from its own clipped highlights.
- `sky` — a *separate* distant photograph (light through the canopy, misty
  ridges, a cloud sea, turquoise pools), heavily defocused and lifted: the
  opaque backdrop parallax can never expose.
- `frame` — the chapter's own canopy (or a dedicated canopy photograph for the
  observatory), scaled 1.26×, anchored to the top edge behind an organic lobed
  mask and defocused: foliage passing the camera.
- `fg` — a dedicated undergrowth/wet-rock photograph where the landmark has
  none of its own, anchored to the bottom edge behind a lobed mask, blurred and
  darkened for near-camera bokeh.
- Luminance-keyed **leaf cut-outs** from the real fern/palm photographs below
  add a non-duplicated leaf edge to `frame` and `fg`.

`scripts/forest-photo/build_plates.py` rebuilds the full set (desktop + mobile)
from the staged full-resolution originals in `scripts/forest-photo/sources/`
and writes 1440×810 review composites to `scripts/forest-photo/previews/`.
The landmark's own source crop (vertical position `crop`, lateral position
`fx`, `zoom`), the per-chapter grade (`wb`, split-tone shadows/highlights,
atmospheric haze, bloom, clarity, vignette), cloud/frame/fg sources and leaf
accents are all data in `LANDMARKS` in that script.

Source photographs are from [Pexels](https://www.pexels.com) under the
[Pexels License](https://www.pexels.com/license/) and from
[Unsplash](https://unsplash.com) under the
[Unsplash License](https://unsplash.com/license). Both are free for commercial
and non-commercial use, attribution is not required (credited here anyway),
and the originals were cropped, composited and compressed locally — no
external image is hotlinked at runtime.

| Chapter / landmark | Plates under `public/assets/forest/` | Layer sources | Photographer / license |
| --- | --- | --- | --- |
| 01 · The Ancient Heart Tree (`heart-tree`) | `heart-tree-{desktop,mobile}-{sky,land,frame,fg}.{avif,webp}` | **land** [Majestic Banyan Tree in Dense Forest Setting](https://www.pexels.com/photo/majestic-banyan-tree-in-dense-forest-setting-33353139/) (4608×3456) · **sky** [Majestic Walking Ficus](https://www.pexels.com/photo/majestic-walking-ficus-18049605/) (5760×3840) · frame/fg derived from land | Alex Agrico · BD Jewel, Pexels License |
| 02 · The Canopy Settlement (`canopy-settlement`) | `canopy-settlement-{desktop,mobile}-{sky,land,frame,fg}.{avif,webp}` | **land** [Wooden Hanging Bridge in the Forest](https://www.pexels.com/photo/wooden-hanging-bridge-in-the-forest-6356310/) (4896×3264) · **sky** [Tall Banyan Trees in the Forest](https://www.pexels.com/photo/tall-banyan-trees-in-the-forest-13687882/) (7952×5304) · frame/fg derived from land | Mo Eid · Xuân Thống Trần, Pexels License |
| 03 · The Forgotten Sanctuary (`sanctuary`) | `sanctuary-{desktop,mobile}-{sky,land,frame,fg}.{avif,webp}` | **land** [Ancient stone temple ruins in Cambodia](https://unsplash.com/photos/ancient-stone-temple-ruins-in-cambodia-diibnywdLNo) (4800×3200) · **sky** [Scenic Landscape with Waterfall](https://www.pexels.com/photo/scenic-landscape-with-waterfall-18175459/) (5172×3448) · frame/fg derived from land | Far Chinberdiev (Unsplash License) · Himash Shavinda (Pexels License) |
| 04 · The Waterfall Crossing (`waterfall`) | `waterfall-{desktop,mobile}-{sky,land,frame,fg}.{avif,webp}` | **land** [Waterfalls streaming in bay of tropical forest](https://www.pexels.com/photo/waterfalls-streaming-in-bay-of-tropical-forest-5984861/) (5472×3648) · **sky** [Serene Kuang Si Waterfall in Laos](https://www.pexels.com/photo/serene-kuang-si-waterfall-in-laos-31504654/) (5472×3078) · **fg** Scenic Landscape with Waterfall (5172×3448) · frame derived from land | Milada Vigerova · Mykhailo Petrushchak · Himash Shavinda, Pexels License |
| 05 · The Forest Observatory (`observatory`) | `observatory-{desktop,mobile}-{sky,land,frame,fg}.{avif,webp}` | **land** [Silhouette of Mountains](https://www.pexels.com/photo/silhouette-of-mountains-10178910/) (6000×4000) · **sky** [Mountains emerge from a sea of clouds at sunrise](https://unsplash.com/photos/mountains-emerge-from-a-sea-of-clouds-at-sunrise-e1GwbuNrstg) (4000×6000) · **frame** Majestic Walking Ficus (5760×3840) · **fg** Green ferns on a black background | Ivan Larin (Pexels License) · Santosh Ghimire · BD Jewel · Kendal (Unsplash License) |

Leaf accents composited into the `frame` / `fg` plates (luminance/chroma
masked, blurred and tinted to the scene):

| Source file | Source photograph | Author / license |
| --- | --- | --- |
| `fern-black` | [Green ferns on a black background](https://unsplash.com/photos/green-ferns-on-a-black-background-hnysCJrPpkc) | Kendal, Unsplash License |
| `palm` | [A close up of some leaves](https://unsplash.com/photos/a-close-up-of-some-leaves-9ijFYBf9hj4) | Colin + Meg, Unsplash License |
| `fern-single` | [Photo of green fern plant](https://unsplash.com/photos/photo-of-green-fern-plant-vfMcy-DkvIA) | Jack Cohen, Unsplash License |
| `fern-bush` | [Green fern plants](https://unsplash.com/photos/green-fern-plants-lkpW4VC_dqI) | Sebastian Hans, Unsplash License |
| `fern-dark` | [Green fern plants](https://unsplash.com/photos/green-fern-plants-dSqWwzrLJaQ) | hannah grace, Unsplash License |

No illustrated/vector forest art is loaded by the home journey, and the runtime adds
no extra image assets beyond these plates. Everything layered over them is procedural:

- `WaterfallFx.tsx` + `waterfallShader.ts` — the Waterfall Crossing's land plate is
  re-drawn through a WebGL fragment shader that isolates the white-water pixels by
  colour and animates only those (three flow layers, coherent ribbons, bounded
  advection of the photograph's own cascade texture, plunge-pool refraction, glints,
  shoreline foam and reflection streaks). A stacked Canvas 2D layer adds additive mist
  puffs and ballistic spray droplets. If WebGL is unavailable the graded plate shows
  unchanged and the mist layer still runs.
- `JungleSpores.tsx` — one 1× canvas at ~30fps for fireflies/spores, dust, pollen and
  occasional wind-blown leaves, with density/palette taken from each chapter's
  `atmosphere` config in `forestScenes.ts`.
- CSS keyframes in `jungle-journey.css` — canopy/foreground sway on uneven gusts,
  pointer-depth parallax, volumetric light rays, drifting haze, breathing key light and
  distant bird silhouettes (inline SVG). All pause on covered/cold chapters and are
  disabled under `prefers-reduced-motion`.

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
