# The Forgotten Jungle — element-level scene specification

Quick-mode home, dark theme, `html[data-jungle-journey="on"]`. This replaces the
rejected six-chapter photographic plate world of `5400383`. Everything below is
written before implementation and is the contract the scene code is built to.

## 1. Concept and spatial continuity

One continuous, walkable stretch of old-growth rainforest ~150 m long along the
−Z axis. The visitor follows a camera dolly down a winding trail through seven
story beats. Every chapter is a *place* on the same ground, in the same light,
under the same canopy — not a new photographic plate. There are no full-screen
photo plates, no crossfades between 2D scenes, and no shader-on-a-still-photo
landmarks.

- **Camera**: single perspective camera on a Catmull-Rom spline through seven
  stations. Scroll position (reported by GSAP ScrollTrigger) selects the station
  and a small local push-in/out; the camera damps toward that target every frame
  (critically smooth, ~0.3 s), so slow and fast scrolling both read as camera
  work rather than cuts. Pointer movement adds ≤ 0.12 m parallax.
- **Environment clock**: independent of scroll. Wind, water, mist, foliage,
  wildlife and light continue at rest. Wind is sampled from the existing
  `forestWorld` gust scheduler so audio, plants and canopy agree.
- **Lighting**: one warm directional sun (back-left, ~42° elevation) with
  PCF soft shadows, hemisphere fill, a PMREM environment from Poly Haven's
  `forest_slope_1k.hdr`, ACES filmic tone mapping, exponential forest fog.
  Fog colour/density and exposure ease between per-station moods. No bloom
  pass, no neon, no corrective drifts.
- **Grading**: natural greens/earth; deep forest ~60 %, green 20 %, stone/earth
  10 %, moonlight/sky 5 %, teal 3 %, amber 2 %. No heavy teal overlay, no
  darkening overlay on top of the 3D render beyond a subtle vignette/left scrim
  used for text legibility.

## 2. Composition: scene vs. content (leakage fix)

The WebGL world is one fixed canvas (`position: fixed; z-index: 0`) behind
normal-flow document content (`main`, footer raised above it).

Each chapter is a normal-flow `<section class="jj-chapter" data-journey-zone>`
containing a self-contained panel (`.jj-panel`) with an opaque deep-forest
surface (90–94 % opacity, no large blur), its own border/radius/shadow, and
generous internal padding. The panel holds *all* of that chapter's UI and text.
There are no full-bleed transparent headings, no oversized neighbour sections
bleeding under the active scene, and no spacer-only "encounter" blocks from a
neighbouring chapter. Panels alternate left/right so the active 3D landmark is
visible beside them; on mobile panels sit inside a comfortable gutter with the
scene above/below/behind.

Camera target mapping: each section owns the scroll interval where its top has
entered 55 % of the viewport. During the first ~62 % of that interval the
camera holds at the chapter's station with a slow 0.1-station push-in; during
the last ~32 % it glides to the next station (smoothstep). Because sections are
adjacent, the camera is always either at or between the two sections that are
actually on screen, and the transition at a panel hand-off is a 3–4 m camera
glide in the same forest, never a backdrop swap.

`prefers-reduced-motion`: no camera glides or ambient loops. Each chapter shows
its station as a still render (re-rendered on chapter change/resize). Light
theme: the world canvas, HUD and dock are hidden; panels revert to the normal
portfolio surfaces.

## 3. Shared asset basis

| Asset | Source | Use |
| --- | --- | --- |
| `fern_02`, `calathea_orbifolia_01`, `anthurium_botany_01`, `periwinkle_plant`, `grass_medium_01` | Poly Haven CC0 (1k glTF, WebP maps) | Understory, hero plants. Instanced per species. |
| `shrub_02`, `shrub_03`, `nettle_plant`, `weed_plant_02` | Poly Haven CC0 | Glade shrubs, filler, root-line planting. |
| `rock_moss_set_01/02`, `rock_face_01` | Poly Haven CC0 | Boulders, pool edge, cliff shards. Instanced. |
| `root_cluster_02`, `dead_tree_trunk` | Poly Haven CC0 | Buttress roots, fallen trunk, bridge roots. |
| `modular_fort_01` (stone wall / trim modules) | Poly Haven CC0 | Archive facade, workshop shelter, sanctuary gateway. |
| `brass_diya_lantern` | Poly Haven CC0 | Real oil lamps with emissive flame + warm point light + glow sprite. |
| `street_rat` | Poly Haven CC0 | Small forest creature scurrying along roots. |
| `bark_brown_02`, `forest_ground_04`, `mossy_sandstone`, `cliff_side` PBR maps | Poly Haven CC0 | Procedural trunks, terrain, ruins, cliff. |
| `forest_slope_1k.hdr` | Poly Haven CC0 | PMREM image-based lighting. |
| Foliage cards `canopy-a/b/c`, `palm-a/b`, `bush-dark`, `fern-card(-b)` | Cut from already-licensed `canopy-light`, `palm`, `fern-dark`, `fern-bush` via `scripts/forest-3d/build_foliage.py` | Tree crowns, hanging palms, shrubs (alpha-tested cards, wind vertex sway). |
| Guardian `guardian.webp` | Existing CC BY-SA 2.0 stag photograph cut-out (`scripts/living-forest/sources/stag-walk.jpg`) | 2.5D depth-layer Guardian with shader head/breath/bow motion (no rigged CC0 GLB was available; never a cartoon substitute). |
| Kingfisher cut-outs | Existing licensed cut-outs | Perched / gliding water birds (2.5D cards, 2 perches + short flights). |
| `diya.webp` | — | Not used; replaced by the real 3D lantern. |
| Old `public/assets/forest/*` plates, `public/environment/living-forest/fx/*` | rejected implementation | Not referenced by the new quick home. |

All geometry, colours and motion are budgeted for real-time desktop (~1.3 M
triangles after instancing, < ~250 draw calls) and scaled back on phones.

## 4. Global systems

| System | Type | Implementation / placement | Material & light | Motion | Cost | Mobile fallback |
| --- | --- | --- | --- | --- | --- | --- |
| Sky dome | Real 3D (sphere, back side) | Radius 140 m, follows camera | Shader: zenith `#31514a` → horizon `#b9ceb7` → warm sun glow at sun vector; no fog | Static gradient; sun glow subtle breathe | 1 draw | Same |
| Sun light | Three.js DirectionalLight | Direction `(-0.42, 0.72, -0.52)`; target follows camera focus | Warm `#ffe3bd`, intensity ~2.4; shadow map 2048 PCF soft, ortho ±20 m | Constant; exposure eases per station | 1 shadow pass | 1024 map, fewer casters |
| Fill / IBL | HemisphereLight + PMREM | From HDRI, `environmentIntensity` ~0.65 | Sky `#a9d3c4` / ground `#1e2a16`, hemi ~0.55 | Constant | — | Same |
| Fog | Scene fog | `FogExp2`, colour/density eased by station (density 0.022–0.036) | — | Interpolated with camera station | — | Slightly denser |
| Terrain | Real 3D mesh | 80 × 180 m displaced grid following trail (`pathX(z)`), vertex-coloured moss/earth, PBR ground textures (repeat ~18, anisotropy 8) | `forest_ground_04` diff/nor; roughness 0.95 | Static | ~18 k tris, 1 draw | Same mesh, coarser segments |
| Trees (hero + background) | Real 3D procedural trunks + instanced canopy cards | 10 hero trunks (buttress, bends) + ~28 background trunks along both trail sides; 3 shared trunk geometries + merged branches, bark PBR | `bark_brown_02` diff/nor, roughness 0.92, colour tinted per tree | Trunk static; canopy cards sway via wind shader | ~45 draws, ~120 k tris | Fewer background trees (~18), no branch merges |
| Canopy + shrubs (cards) | Instanced 2.5D alpha cards | 8 InstancedMeshes: overhead canopy ceiling (y 8–13 m), vertical crown clusters, hanging palm fronds, bush/fern cards along trail edges | `alphaTest` 0.4, double-sided, roughness 0.9; cast shadows on hero cards | Wind vertex sway (local offset 4–12 cm, phase from world pos), scaled by `forestWorld` wind + gusts | ~8 draws, ~900 instanced quads | 55 % density, no canopy card shadows |
| Plants | Instanced real 3D models | 9 species, ~230 instances total placed by station composition + scatter away from trail centre | Imported PBR materials; foliage alpha-test, double-sided; roughness from ARM | Per-vertex wind sway added via `onBeforeCompile` (amplitude by height, world phase) | 9 draws, ~1.1 M tris | ~45 % instances, simpler shadow set |
| Waterfall streams | Real 3D geometry + shader | 4 curved planes (widths 2.6/0.8/1.5/0.6 m, fall 7.3 m) in front of cliff at station 5; each with independent speed/phase/offset; wavy edges + breakup | Shader: 3-octave scrolling water streaks, sunlit highlights, foam near bottom, alpha edges, manual fog | Streams scroll downward (1.3–2.4 m/s), sway 3–6 cm | 4 draws, ~6 k tris | Same, 3 streams |
| Pool | Real 3D plane + shader | 15 × 13 m at y 0.16, follows pool bank | Shader: deep emerald base, fresnel sky reflection, distorted reflection column below falls, caustics, foam halo at 4 impact points, ripple rings | Multi-layer noise, caustics + ripples at 0.5–1.1 Hz | 1 draw | Same |
| Mist & spray | Particles / sprites | 10 soft mist sprites across impacts; 260-point splash shader with per-particle seeds | Soft canvas puff texture, pale `#d9ebe4`, alpha 0.06–0.18; normal blend | Mist rises 0.25–0.6 m/s, loops 9–16 s; spray ballistic 0.5–1.1 s loops | ~12 draws | 6 mist sprites, 120 spray points |
| Light shafts | 2.5D additive planes | 2–4 per station, oriented along sun vector over trail/glade/waterfall/gateway | Shader: soft edge, length fade, slow noise, warm `#ffe6c2`, opacity 0.05–0.11; depth-tested, no depth write | Noise drift 0.05 Hz + faint intensity breathe | ~16 draws | 1 shaft per station |
| Dust motes | GPU Points | ~160 within shafts around the active station | Soft sprite, warm white, additive, size 0.02–0.05 m, alpha ≤ 0.25 | Slow brownian drift + twinkle | 1 draw | 70 points |
| Drifting leaves | Instanced small meshes | 36 leaf quads around camera station, spawned under canopy | Leaf shape, per-instance greens/ambers, roughness 0.8 | Fall 0.3–0.7 m/s, flutter rotation, wind drift; respawn | 1 draw | 16 leaves |
| Butterflies | Small real 3D wing meshes | 12 total: 2–3 per open station around flowers/fern tops (anchors below) | Gradient wing shader (emerald/amber/glass/morpho), dark edge, slight backlit translucency; dark body | Wandering sine+Lissajous 0.2–0.6 m/s around anchor, wing flap 8–12 Hz, occasional rest; scatter on `butterfly-flush` / tap | ~26 tiny draws | 6 butterflies |
| Distant birds | Low-poly 3D silhouettes | Flock of 7, crossing high (y 11–17 m) across the active station every ~25–40 s | Dark `#101b15` unlit material; fog fades | Flap 7–9 Hz, path across 40 m in ~9 s; triggered by schedule | 1 instanced draw | 4 silhouettes |
| Kingfishers | 2.5D photographic cut-outs | Perch at archive pond edge & waterfall branch; short glide between two perches at waterfall | Cut-out planes (alpha-tested) tinted warm, slight fog; soft blob shadow | Idle head/body micro-motion; glide 1.4 s on schedule (`bird-takeoff`), bob + tilt | 2 draws | 1 perch, glides off |
| Small creatures | Real 3D scanned model (`street_rat`) | 2: journal root line and sanctuary step; scale ~0.35 m body | Imported PBR | Scurry 0.35 m/s along 1.2 m arc, pause, dart into fern and reappear | 1–2 draws, 57 k tris each | Hidden |
| Fireflies | GPU Points | 70 warm points at journal roots + sanctuary + archive glade (y 0.3–2.6 m) | Soft amber-green sprite, additive, size 0.05–0.11 m, alpha ≤ 0.55 | Slow orbit drift, sine blink (0.25–0.7 Hz), stagger | 1–2 draws | 36 points |
| Guardian | 2.5D photographic cut-out with warped shader (honest substitute for rig) | Station 3 glade, right of temple: 2.45 m × 2.4 m billboard on ground at glade edge, facing camera around Y | Alpha-tested texture, warm grade + silhouette rim light, manual fog, contact shadow blob; casts soft alpha shadow on ground | Idle: breathing 0.25 Hz, head/grazing sway; pointer proximity raises head toward cursor; `guardian-ack` (cue or tap) triggers slow bow + warm rim pulse, auto-recovers over ~2.6 s | 2 draws | Same, tap-to-ack only (no hover gaze) |
| UI / content | HTML/CSS | Normal-flow chapter sections with opaque panels (see §2) | Dark forest panel `rgba(5,16,13,0.90)`, amber hairline, Sora display, teal accent | Reveal CSS once; no scroll-coupled UI animation | — | Single column, full-width gutters |

## 5. Chapter-by-chapter composition

Camera station coordinates (x, y, z), look target, and axis (desktop). Mobile
uses the same station with wider vertical FOV (72°) and pulled-back look offset.

### 01 · The Forgotten Entrance — Hero (`#journey-entrance` → `#hero`)
- **Camera**: cam `(0, 1.85, 8)` → look `(-0.7, 2.7, -9)`; fov 52. Fog `#10251e`, density 0.030; exposure 1.02.
- **Layers**: foreground fern/calathea cards + palm fronds at 1.5–3 m; a giant
  buttress tree right foreground at `(3.3, 0, -1.5)` and a leaning trunk left at
  `(-3.6, 0, -3)`; trail of mossy earth curving toward a bright canopy gap at
  `(-1.5, 7.5, -12)`; background trunks + canopy ceiling; god-ray shaft from
  upper-left falling across trail at `(-1.2, 0, -5)`; distant Guardian
  silhouette? No — the real Guardian belongs to its chapter; here only birds,
  butterflies, drifting leaves and dust motes.
- **Hero objects**: giant buttress tree (procedural trunk, 13 m, 1.25 m radius
  with 6 fins, bark PBR, roots + `root_cluster_02` at base, canopy cards at
  9–12 m); hanging palm cards at `(2.2, 4.6, 2.5)` / `(-2.8, 4.2, 0.5)`.
- **Content panel**: left, width ≤ 54 rem, 92 % opaque; title leads into the
  3D avenue visible on the right 45 % of the viewport.
- **Transition out**: after hero reading line the camera glides 3–4 m forward
  along the trail while canopy closes overhead; no veil/crossfade.

### 02 · Explorer's Clearing — About (`#journey-clearing` → `#about`)
- **Camera**: cam `(1.0, 1.9, -10)` → look `(-2.4, 1.8, -27)`; fov 52. Fog `#16312a`, density 0.026; exposure 1.06; warmer sun.
- **Scene**: trail opens to a sunlit glade centre-left. Mossy boulders
  (`rock_moss_set_01/02`, `rock_face_01`) at `(-3.6, 0, -25)` and
  `(-0.4, 0, -22.5)`; a broken fluted column (modular fort wall-end module,
  scaled and half sunk) at `(-4.9, 0, -27.5)` wrapped with `root_cluster_02`;
  hero `calathea_orbifolia_01` and `anthurium_botany_01` cluster at
  `(-2.8, 0, -24.5)`; periwinkle + grass edges; 3 butterflies anchored around
  `(-3, 1.1, -24.5)`, `(-1.2, 0.9, -23)`, `(-4, 1.4, -26)`; light shaft at
  `(-2.6, 0, -24)`; two kingfisher/olive-type small birds via flock crossing
  overhead.
- **Content panel**: right, width ≤ 50 rem; glade with boulders and
  butterflies stays visible on the left.
- **Transition out**: camera passes boulders and turns slightly left toward the
  first stone mass; canopy thickens.

### 03 · Ancient Archive — Skills (`#journey-archive` → `#skills`)
- **Camera**: cam `(-0.8, 1.9, -28)` → look `(2.8, 2.8, -47)`; fov 52. Fog `#14302b`, density 0.028; exposure 1.04.
- **Scene**: half-reclaimed stone archive facade centred at `(3.4, 0, -47.5)`:
  assembled `modular_fort_01` wall modules (two thick walls + threshold + lintel
  fragments + steps, total ~10 m wide × 7.5 m high, yaw −8°), mossy sandstone
  PBR, partially swallowed by `root_cluster_02`, hanging palm cards and ferns;
  carved inscription anchor point `(2.2, 2.25, -45.9)` (screen-projected
  hotspot). Brass diya lantern on the step at `(1.2, 0.95, -44.6)` with
  emissive flame, warm point light (distance 7, intensity ~6) and a small glow
  sprite. Kingfisher perched on broken pillar right `(6.2, 1.55, -44.5)`.
  **Guardian**: at `(7.4, 0, -41.5)`, 2.45 m tall billboard, half-framed by
  fern cards; contact shadow; warm rim from upper-left. Butterflies, fireflies
  near lantern, god-ray behind ruin from upper-left.
- **Content panel**: left, width ≤ 58 rem; archive mass and guardian on the
  right ~45 % of frame.
- **Interaction**: inscription hotspot (focus/click toggles lore + chime);
  guardian head tracks pointer; `guardian-ack` from cue or tapping the Guardian
  triggers the bow and rim pulse.
- **Transition out**: camera slides right and forward around the ruin's flank,
  passing a dense fern bank; lantern glow falls behind.

### 04 · Hidden Workshop — Services (`#journey-workshop` → `#services`)
- **Camera**: cam `(0.8, 1.95, -46)` → look `(-3.2, 2.2, -65)`; fov 52. Fog `#122a25`, density 0.030; exposure 1.0.
- **Scene**: rock overhang / sheltered grotto on the left: cliff wall segment
  (displaced plane `cliff_side` PBR, 9 m wide × 6.5 m tall) at `(-6.4, 0, -66)`
  angled to face the trail, flanked by `rock_face_01` and mossy boulders; a
  stone work slab (modular fort piece on rocks) at `(-4.6, 1.05, -62.5)` with
  roots, nettle, ferns and a low overhang of fern/palm cards; a diya lantern
  hanging from a root hook at `(-3.3, 2.35, -61.5)` with warm point light;
  `dead_tree_trunk` fallen diagonally at `(-1.6, 0, -60)`; light shaft slanting
  under the overhang; butterflies at `(-3.8, 1.4, -61)`; water sound low.
- **Content panel**: right, width ≤ 56 rem; overhang, slab and lantern on left.
- **Transition out**: trail bends right past the fallen trunk toward the
  rising sound of water; mist starts to soften the distance.

### 05 · Project Gallery — Selected Work (`#journey-waterfall` → `#work`)
- **Camera**: cam `(0.4, 2.05, -64.5)` → look `(2.5, 4.0, -88)`; fov 52. Fog `#1a3833` density 0.022 (clearer, misty bright), exposure 1.08.
- **Scene (real 3D, station centrepiece)**:
  - **Cliff**: 16 m wide × 11 m tall displaced rock face at `z = -90` (front
    face ~ -89), `cliff_side` diff/nor PBR, mossy vertex tint at ledges,
    flanks with extra boulders; top ledge y ≈ 7.6 m with ferns, shrubs, palm
    cards, a few trunks above.
  - **Waterfall**: four streams at `x = 1.26, 2.1, 3.5, 5.1` (widths 0.7, 0.9,
    2.4, 1.1 m) dropping from y 7.5 to pool 0.16 at z ≈ -88.3…-87.8, each
    curved slightly forward near base; shader described in §4.
  - **Pool**: y 0.16 plane spanning x −4.5…10.5, z −89.5…−76.5 over a darkened
    basin; bank stones (`rock_moss_set_02`) and ferns at z −77.5 on both
    sides; a mossy fallen log/branch at right foreground `(5.6, 0, -77.5)`
    carrying a kingfisher perch cut-out (1.3 m off-camera-left of the falls),
    and a second perch across the pool at `(7.3, 0.9, -83)`.
  - **Mist & spray**: 10 drifting mist sprites along the impact line; 260
    splash particles; foam halos in pool shader.
  - **Life**: 3 butterflies over pool-edge plants; birds crossing above; mist
    pulses on schedule (`mist-surge`); a rare brighter mist shape rises
    (`water-spirit`) as an event without a literal cartoon sprite.
  - **Foreground framing**: dark fern/palm cards at bottom corners (screen
    edges) to add depth; sun shaft from upper-left hitting mist.
- **Content panel**: left, width ≤ 48 rem, compact vertical project rows
  (image left, copy right) so the waterfall/pool fills the right ~52 % of the
  viewport; panel surface slightly more opaque (94 %) to hold legibility
  against the bright fall.
- **Transition out**: camera drifts right along the pool bank into stream
  sound; mist thins.

### 06 · Explorer's Journal — Process & Field Notes (`#journey-journal` → `#process`, `#insights`)
- **Camera**: cam `(-0.6, 1.95, -92)` → look `(2.2, 2.7, -111)`; fov 52. Fog `#112722`, density 0.032, cooler dusk; exposure 0.98.
- **Scene**: a grove dominated by a second massive buttress tree at
  `(3.6, 0, -111.5)` (16 m, 1.5 m radius, heavy buttress fins, `root_cluster_02`
  climbing its base, hanging root cards); a small stream of dark water
  (simple reflective shader plane, 2.2 m wide) winding from the waterfall pool
  past the tree roots toward foreground at `(-1.4, 0.12, -104)`; a fallen
  `dead_tree_trunk` bridging the stream at `(-0.8, 0.45, -101)`; glowing
  shelf/firefly clusters low at roots; `periwinkle_plant`, `nettle`, ferns,
  mossy rocks; 2–3 butterflies; fireflies points (70) drifting around roots;
  a `street_rat` scurries along the root line at `(2.2, 0, -109.5)`; dust
  motes in a soft shaft from upper right.
- **Content panel**: right, width ≤ 54 rem; process steps compact, then
  insights list rows; the giant roots and stream remain visible on the left.
- **Transition out**: camera glides past the giant roots toward warm lantern
  light; fog warms slightly.

### 07 · The Portfolio Sanctuary — Final CTA + Directory (`#journey-sanctuary`)
- **Camera**: cam `(0.2, 1.95, -114.5)` → look `(1.8, 3.0, -135)`; fov 53. Fog `#1b2a20`, density 0.026, warm; exposure 1.05.
- **Scene**: a ruined stone gateway at `(2.2, 0, -135.5)`: two thick pillar
  modules + lintel/thin wall top forming a ~3.2 m wide × 5.4 m tall passage,
  mossy sandstone, vines and ferns; through the arch a brighter warm mist glow
  plane + god rays (the path continues). A brass diya lantern on each pillar
  (`x 0.6` and `x 3.8`, y 2.2, z -133.8) with emissive flames, warm point
  lights (distance 9) and halo sprites; carved threshold steps; mossy boulders
  and ferns flanking; hero calathea + palm cards framing the top; fireflies
  around the gate; butterflies; a kingfisher-like small bird? no — flock in
  distance; the Guardian remains behind in its glade (world is continuous).
  Camera framing keeps the arch visible above/behind the content at most
  viewport heights; panel is centred-bottom with max-width 64 rem and the
  upper 30 % of the screen showing the glowing arch and canopy.
- **Content panel**: centered, max-width 64 rem; FinalCta + directory cards
  (3-col desktop, 2-col tablet, 1-col phone) on 90 % opaque panel.
- **End**: after the last reading line the camera drifts slowly forward
  (0.15 station) into the lantern light; no hard stop.

## 6. Performance and quality gates

- Desktop target 60 fps at 1440×900, DPR capped at 1.5 (1.25 mobile); shadow
  map 2048 desktop / 1024 mobile; adaptive DPR steps down if frame time
  exceeds 26 ms over 90 frames.
- World JS is dynamically imported inside `JungleJourney` so it never loads for
  Explore mode, light theme or other quick routes.
- Assets load progressively in parallel; the boot veil lifts on first painted
  frame (terrain + sky + lights) and props/plants fill in within the same
  second. On WebGL failure the server-rendered fallback remains, with
  `data-jj-fallback="true"`.
- No console errors, no horizontal overflow, reduced-motion static stations,
  light-theme fallback, HUD active sync, inscription, guardian cue, audio dock,
  and 3D Explore regression all verified with screenshots + recording.

## 7. Explicitly out of scope / unchanged

- `src/lib/world/*`, `src/components/world/*` (Explore 3D) untouched.
- All real portfolio copy, cards, links, routes, API, JSON/Mongo stores, 3D
  Explore navigation. No invented clients, metrics, skills or awards.
- Existing ambience audio synth engine, retuned only for the seven scene ids.
