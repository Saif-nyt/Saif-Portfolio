# NEBULA — Asset Inventory

The **Explore** world is built from **procedural Three.js geometry** — no
external GLB/HDR/texture files are loaded at runtime. The **Quick** portfolio
uses a small, locally stored photographic environment instead.

## Explore assets

| Asset | Source | License | Notes |
| --- | --- | --- | --- |
| _(none)_ | — | — | All scenes use in-code primitives: boxes, cylinders, spheres, tori, cones, octahedra and planes, tinted and emissive-shaded at runtime. |
| `public/world-3d-cover.png` | Captured from the live 3D World in this repository | Portfolio artwork | 1280×577 cover used by the World Selection card for 3D World. |

## Neon World assets

Neon World (`/neon`, implemented under `src/components/worlds/neon/`) loads **no
external 3D models, HDRIs or image plates**. Everything in the city is authored
procedurally in code:

- Buildings, skyline, server corridors, skybridges, observation deck, spire and
  vehicles are Three.js box/wedge/cylinder/torus geometry merged or instanced at
  runtime.
- Facade window maps, street signage, hero billboard, public information
  screens and project displays are drawn onto canvas textures at runtime with
  the project's existing Google fonts (`Sora`, `Plus Jakarta Sans`, `Michroma`).
- Rain, wet-road planar reflections, steam, motes, sky dome and beacons are
  shader/GPU or sprite effects.
- Project display screenshots reuse the existing real assets in
  `public/projects/` (`patenteguru.png`, `lifevault.png`, `salonbook.png`,
  `fitlog.png`, `studio-space-spot.png`, `bazar-dor.png`) — no new artwork was
  invented or downloaded.

No third-party Neon assets were added; if external models/textures are
introduced later, record their source, author, license and local path here.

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

### Quick home · The Forgotten Jungle (3D Living Forest)

The quick-mode home page renders **one continuous WebGL2 forest** behind seven
server-rendered chapters (Hero, About, Skills + Guardian, Services, Work,
Process + Insights, Final CTA + Sanctuary directory). The world lives in
`src/components/jungle/world3d/` and is orchestrated by `JungleWorld.ts`; GSAP
ScrollTrigger in `JungleJourney.tsx` maps the seven chapters to seven camera
stations along one trail. All text stays in the accessible HTML panels; the
canvas is decorative (`aria-hidden`), skipped entirely in the light theme, and
renders a single still per station under `prefers-reduced-motion`.

The old six-chapter photographic plates (`public/assets/forest/`,
`scripts/forest-photo/`) are no longer loaded on the home page. Four of their
source photographs are reused to cut the canopy/fern foliage cards below.

#### Poly Haven models, PBR textures and HDRI

Everything under `public/environment/forest3d/` is fetched by
`scripts/forest-3d/fetch_polyhaven.py` from [Poly Haven](https://polyhaven.com/)
under the **CC0** licence (1k glTF + PBR maps converted to WebP), then trimmed
and re-encoded by `scripts/forest-3d/optimize_assets.py`: shared PBR maps are
1024 px WebP q82, per-model 1K textures WebP q80, foliage cards 640 px WebP q82,
and `root_cluster_02.gltf/.bin` is reduced to the three tree-root variants (d, f,
e) actually placed in the scene (11.5 MB → 2.35 MB). Together with removing the
unused `rock_face_01` model this brings the runtime environment payload from
~43 MB to ~23.5 MB with no visible quality change.

| Local path | Source asset | Runtime use |
| --- | --- | --- |
| `models/fern_02/` | Poly Haven `fern_02` | 88/34 instanced forest-floor ferns (desktop/mobile) |
| `models/calathea_orbifolia_01/` | Poly Haven `calathea_orbifolia_01` | Broad-leaf understory clumps |
| `models/anthurium_botany_01/` | Poly Haven `anthurium_botany_01` | Tall understory leaves |
| `models/periwinkle_plant/`, `shrub_02/`, `shrub_03/`, `nettle_plant/`, `weed_plant_02/`, `grass_medium_01/` | Poly Haven vegetation set | Layered ground cover, shrubs and trail grasses |
| `models/rock_moss_set_01/`, `rock_moss_set_02/` | Poly Haven mossy rock sets | Trail rocks, archive glade stones, pool rim and stream banks |
| `models/root_cluster_02/` (trimmed to variants d/f/e), `dead_tree_trunk/` | Poly Haven root cluster and dead trunk | Buttress roots at the archive/journal trees and fallen logs |
| `models/modular_fort_01/` | Poly Haven modular fort kit | Reassembled as the Ancient Archive facade, Hidden Workshop fallen slab and Sanctuary gateway |
| `models/brass_diya_lantern/` | Poly Haven brass diya lantern | Four lantern props (archive, workshop, gate ×2) with emissive flame meshes and warm point lights |
| `models/street_rat/` | Poly Haven street rat | Two small forest-floor creatures scurrying between ferns |
| `textures/{bark_brown_02,forest_ground_04,mossy_sandstone,cliff_side}/` | Poly Haven PBR sets | Bark, terrain, stone ruins/plinths and waterfall cliff |
| `hdri/forest_slope_1k.hdr` | Poly Haven `forest_slope` HDRI (1k) | PMREM image-based lighting and ambient reflections |

Tree trunks, branches, canopy placement, the waterfall cliff silhouette, pool
and stream ribbons, mist, spray, butterflies, birds, drifting leaves, fireflies,
dust motes, light shafts, sky dome and the Guardian contact shadow are procedural
Three.js geometry/shaders written in `world3d/` — no other model or texture
files are loaded.

#### Foliage cards

`scripts/forest-3d/build_foliage.py` cuts eight 768×768 RGBA WebP cards from
the project's existing licensed forest photographs and
`scripts/forest-3d/optimize_assets.py` re-encodes them to 640 px WebP q82 under
`public/environment/forest3d/foliage/` (`canopy-a/b/c`, `palm-a/b`,
`fern-card`, `fern-card-b`, `bush-dark`). The runtime fetches only cards that
have placements (the palm cards are unused spares), uses the canopy cards for
the overhead roof and the fern/bush cards as crossed upright understory
clumps.

| Card(s) | Source photograph | Author / license |
| --- | --- | --- |
| `canopy-a`, `canopy-b`, `canopy-c` | [Majestic Walking Ficus](https://www.pexels.com/photo/majestic-walking-ficus-18049605/) (`canopy-light.jpg`) | BD Jewel, Pexels License |
| `palm-a`, `palm-b` (unused spare cards) | [A close up of some leaves](https://unsplash.com/photos/a-close-up-of-some-leaves-9ijFYBf9hj4) | Colin + Meg, Unsplash License |
| `fern-card`, `fern-card-b` | [Green fern plants](https://unsplash.com/photos/green-fern-plants-lkpW4VC_dqI) | Sebastian Hans, Unsplash License |
| `bush-dark` | [Green fern plants](https://unsplash.com/photos/green-fern-plants-dSqWwzrLJaQ) | hannah grace, Unsplash License |

#### Photographic cut-outs

The photographic creatures remain under
`public/environment/living-forest/creatures/` (built by
`scripts/living-forest/build_assets.py`):

| Output | Source | Author / license | Use |
| --- | --- | --- | --- |
| `creatures/guardian.webp` | [Autumn Rutting Season in Richmond Park (29939420145)](https://commons.wikimedia.org/wiki/File:Autumn_Rutting_Season_in_Richmond_Park_(29939420145).jpg) | Heather Smithers, **CC BY-SA 2.0** | The Forest Guardian — a depth-integrated 2.5D billboard in the archive glade with shader breathing, head tracking, a slow bow, an acknowledgement rim pulse and a ground contact shadow. Adapted and released under CC BY-SA 2.0. |
| `creatures/kingfisher.webp` | [Kingfisher… (29742549228)](https://commons.wikimedia.org/wiki/File:Kingfisher..._(29742549228).jpg) | lensnmatter, **CC0** | Journal-grove bird perched on the fallen log |
| `creatures/kingfisher-flight.webp` | [White-throated Kingfisher flight](https://commons.wikimedia.org/wiki/File:White-throated_Kingfisher_flight.jpg) | Sunuwargr, **CC BY-SA 4.0** | Short glide pose between perches. Adapted and released under CC BY-SA 4.0. |
| `creatures/diya.webp` | [Lamp Pots](https://commons.wikimedia.org/wiki/File:Lamp_Pots.jpg) | Utpal Deka, CC BY-SA 4.0 | Spare cut-out, not loaded by the current journey |

#### Procedural runtime systems (`src/components/jungle/world3d/`)

- `config.ts` — seven camera stations, trail/stream curves, analytic terrain,
  pool/falls/cliff/gate/guardian/inscription anchors and landmark placement.
- `environment.ts` — sky dome, sun + hemisphere lighting, PMREM HDRI baking,
  terrain, waterfall cliff, warm light shafts, dust motes, fog and exposure rig.
- `forest.ts` — procedural tapered/luffed trunks with buttress fins and merged
  limbs, instanced canopy/understory cards with wind sway, GLTF plant/rock/root/log
  scattering, reassembled ruins, lanterns with emissive flames and point lights.
- `water.ts` + `shaders.ts` — four independent waterfall ribbons, lip spray sheet,
  pool and stream surface shader (ripples, foam, reflections, fall-impact plume),
  mist sprites and GPU ballistic spray points.
- `life.ts` — butterfly flocks, distant bird flocks, fireflies, drifting leaves,
  kingfisher perch/glide animation and the two `street_rat` creatures.
- `guardian.ts` — Guardian billboard shader, damped facing, pointer look, bow +
  acknowledgement pulse, raycast hit test and contact shadow.
- `instancing.ts` + `assets.ts` — GLTF/PBR/HDRI loading, material fixing, wind
  injection and instancing helpers.
- `JungleWorld.ts` — renderer (ACES, PCF shadows, adaptive resolution), damped
  camera path (hold → glide between stations, subtle pointer parallax), weather
  interpolation, anchor projection (inscription/guardian), tap raycasting and
  world-event reactions. Reduced motion renders a static still per station.

#### Audio and UI

- **Ambience (2D world only)** (`audio.ts`, `AmbienceControls.tsx`) — primary
  source is the official YouTube IFrame embed of
  [*Forest Sounds | Woodland Ambience, Bird Song*](https://youtu.be/xNN7iTA57jM)
  by **The Guild of Ambience** (YouTube). No audio or video file is downloaded
  or re-hosted; a clipped 1×1 off-screen player streams the sound. Sound is on
  by default: the dock shows `Sound on` until the visitor's first gesture
  starts playback (browsers block audible autoplay), and the sound button mutes
  / unmutes in one click. The volume slider controls the player volume. If the
  embed is blocked, offline, or errors, the engine automatically falls back to
  the 100 % synthesised Web Audio API soundscape (wind, leaves, forest bed,
  waterfall, lantern fire, quiet original pad, birds, splashes, chimes —
  scene-mixed for the seven chapters) and labels it `Ambience on`. The playing
  state shows `Forest film`; the panel links to the original video for credit.
  The player is created only inside the 2D Living Forest (quick home), and on
  unmount (switching to 3D Explore / another route) or light theme it is paused
  and fully torn down, so the 2D ambience never sounds in the 3D world. The
  "Skip intro" dock link has been removed; session mute preference persists.
- **HUD** (`JourneyHud.tsx`), **Guardian cue** (`GuardianCue.tsx`), **waterfall /
  sanctuary notes**, **Sanctuary directory** (`SanctuaryDirectory.tsx`) and the
  **Inscription hotspot** (`InscriptionHotspot.tsx`, projected each frame from
  the 3D archive anchor) are HTML overlays above the canvas.
- **Performance / accessibility:** one fixed WebGL canvas, DPR cap (1.25 phones /
  1.5 desktop) with adaptive step-down, shadows at 1024/2048, instanced GLTFs/cards,
  no backdrop filters over the canvas, panels with near-opaque forest-glass
  backgrounds, full `prefers-reduced-motion` still mode, light-theme skip (plain
  paper portfolio surfaces restored), and all portfolio content, routes, anchors
  and forms preserved in the server HTML.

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
