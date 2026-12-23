# The Forgotten Jungle — QA & production-polish report

Final polish run on 2026-12-24 against a production build (`npm run build &&
npm run start`) on macOS / Apple Silicon, measured in headless Chromium with
ANGLE Metal GPU acceleration. Baseline = commit `dda3925` (before this polish
pass), built and served from a separate worktree and measured with the identical
scripts. Mobile checks use a 390×844 touch viewport (DPR 2).

> The older `forest-world-*` files in this folder belong to the superseded
> six-chapter photographic build (`5400383`). The `forgotten-jungle-*` files are
> the evidence for the current seven-chapter WebGL world.

## 1. Problems discovered in the audit

- **Payload:** 43.5 MB / 156 requests for the 2D home. `root_cluster_02.bin`
  alone was 11.5 MB (8 variants, one unused 110k-vertex variant = 7.9 MB);
  shared PBR maps were 12 MB of 2K WebP; model textures 7.35 MB; unused
  `rock_face_01` was shipped; palm card textures were fetched but never placed.
- **GPU load:** every instanced Mesh had `frustumCulled = false`, so ~4.8 M
  triangles and 128–190 draw calls were submitted every frame at every station
  regardless of camera position or fog.
- **Shader programs:** 79 WebGL programs. Wind sway baked per-species constants
  into unique GLSL + cache keys (one program per plant species/card type), and
  the shadow map re-rendered every frame.
- **Startup main thread:** 10 long tasks (2,972 ms total, 1,206 ms max); the
  first render/shader compiles blocked interaction. Hidden chunks uploaded
  geometry/textures/shaders lazily during the first scroll, causing a 450 ms
  frame on mobile.
- **Layout stability:** journey/quick root attributes were applied only after
  hydration, so the un-styled fallback panel re-laid-out under the boot veil
  (CLS 0.55). `contain: layout` on the panel additionally broke Chromium's
  shift accounting (0.96) and was removed.
- **End-of-scroll flicker source:** the footer sat over the live WebGL canvas
  with a translucent gradient and `z-index: 2`; animated pixels (water, lantern
  glow, fireflies) showed through and re-composited beneath the footer while
  scrolling to the bottom. The footer is now fully opaque from its top edge.
- **Third-party audio contention:** the default-on YouTube ambience was warmed
  in the background 0.9–2.6 s after load, adding network/main-thread work during
  the world's own loading. It is now warmed only on dock intent or first gesture.
- **Scroll × scene clock:** camera stations held for 66 % of a chapter then
  glided with cubic ease over the last 34 % (short dash feel). Now 60 % hold /
  40 % quintic glide (zero velocity & acceleration at both ends), with a softer
  0.7 m push-in and camera damping 0.34 s.
- **Per-frame waste:** `InscriptionHotspot` polled/projected every frame on all
  chapters; now only while the archive is active and only writes transforms on
  ≥0.2 px change. Reduced-motion still renders still force a shadow refresh.
- **Allocation/caching:** death-trunk (102k tris), roots (30k), rocks (~9k) and
  high-poly plants were all resident across the entire 150 m trail at once.

## 2. Fixes implemented

- **Asset optimisation** (`scripts/forest-3d/optimize_assets.py`, reproducible):
  trimmed `root_cluster_02` to the three variants actually placed (11.5 → 2.4 MB);
  shared PBR maps 2K → 1024 px WebP q82 (11.6 → 2.3 MB); model textures WebP
  q80 (7.35 → 5.42 MB); foliage cards 640 px q82 (1.51 → 1.14 MB); removed
  unused `rock_face_01`; cards only fetch textures that have placements.
- **Spatial chunk culling** (`forest.ts`, `instancing.ts`): trunks, cards and
  every GLTF species are split into 24 m Z-chunks with real bounding spheres and
  frustum culling. Chunks are hidden outside a fog-aware window that tracks
  `fogDensity` (`1.65 / density` desktop, `1.5 / density` mobile; 10 m behind).
  The sky dome now blends its eye-level horizon into the live fog colour, so
  distance culling is visually invisible (verified with a reduced-motion diff:
  only particles differ).
- **Unified wind shader program** (`assets.ts`): wind amplitude/height/bias/
  flutter are per-material uniforms; one program cache key per invert flag.
  79 → 50 programs.
- **Throttled shadow pass** (`JungleWorld.ts`): `shadowMap.autoUpdate = false`;
  shadows refresh every frame only while the sun focus moves during a glide,
  otherwise every 2nd frame desktop / 3rd frame mobile (20–30 fps soft wind
  shadows). Still renders always force a refresh.
- **GPU pre-warm** (`JungleWorld.ts`): once assets settle (650 ms idle beat after
  paint), `compileAsync` + one frustum-unculled frame uploads every chunk's
  geometry/textures and compiles all programs while the visitor is still on the
  hero. First scroll no longer compiles/uploads anything (mobile continuous
  scroll 56.2 fps / 450 ms spike → 60 fps / max 16.8 ms).
- **Startup:** reveal gate now waits for terrain/cliff PBR textures as well as
  bark/cards (capped at 2.8 s), so the hero never flashes untextured ground.
- **CLS:** quick/journey root data attributes are set in the inline head script;
  removed the `contain: layout` rule. CLS 0.55 → 0.016.
- **End-of-scroll:** opaque tonal footer gradient + hairline top border; no
  canvas show-through; footer rest frames are static (only fixed HUD/toast
  micro-animations remain, <0.2 % pixels; world strip above footer stays alive).
- **Camera pace:** smoother quintic glide, longer glide window, softer damping,
  70 m/s catch-up cap for multi-chapter jumps; continuous target across chapter
  boundaries.
- **Ambience isolation & timing:** YouTube player no longer preloaded on page
  load; it is warmed only on dock hover/focus/touch or first gesture, and is
  destroyed when leaving the 2D world / switching to 3D Explore / light theme.
- **Inscription hotspot:** active-chapter-only rAF loop, finite-coordinate
  transform guard (fixes a missed first transform), transform writes only on
  movement.

## 3. Measurements (before → after)

Identical production build scripts, 1440×900 desktop, session audio muted so
only the 2D world contributes. Baseline committed `dda3925` vs final working
tree.

| Metric | Before (`dda3925`) | After | Change |
| --- | --- | --- | --- |
| Environment payload | 42.75 MB | 23.54 MB | −45 % |
| Total transfer | 43.48 MB / 156 req | 24.27 MB / 150 req | −44 % |
| World painted (`worldReady`) | 2.08 s | 0.97 s | −53 % |
| All assets settled (`jjLoaded`) | 3.63 s | 1.76 s | −52 % |
| JS heap after load | 132.6 MB | 68.9 MB | −48 % |
| Long tasks (load window) | 10 tasks / 2,972 ms total / 1,206 ms max | 7 tasks / 1,112 ms total / 441 ms max | −63 % total, −63 % max |
| Cumulative Layout Shift | 0.5543 (1 shift) | 0.016 (1 minor nav shift) | −97 % |
| Triangles / frame (desktop) | 4.74–4.81 M | 1.23–2.92 M (avg ≈2.47 M) | −48 % avg |
| Triangles / frame (mobile) | — | 0.30–1.27 M | — |
| Draw calls (desktop) | 128–190 | 174–324 | +chunk granularity |
| WebGL programs | 79 | 50 | −37 % |
| Station FPS (desktop, all 7) | 60 | 60 | — (0 frames > 25 ms) |
| Slow scroll FPS / max | 60 / 16.8 ms | 60 / 16.8 ms | 0 frames > 25 ms |
| Reverse scroll FPS / max | 60 / 16.8 ms | 60 / 16.8 ms | 0 frames > 25 ms |
| Mobile station FPS | 60 | 60 | 0 frames > 25 ms |
| Mobile continuous scroll | 56.2 fps / max 450 ms / 1 frame > 25 ms (before pre-warm) | 60 fps / max 16.8 ms / 0 | hitch removed |

Notes: this Mac's headless Chromium held 60 fps even before optimisation, so
the meaningful gains are work per frame (triangles/programs), payload, memory,
startup long tasks and mobile scroll stability. Frame timings vary a few ms
between cold/warm runs.

## 4. Runtime verification (final build)

| Check | Result |
| --- | --- |
| `npm run lint` | pass, 0 errors / 0 warnings |
| `npm run test:game` | 9/9 |
| `npm run build` | pass |
| `tsc --noEmit` | only the 2 pre-existing `ProjectKind` errors from the unrelated uncommitted `src/data/projects.ts` change |
| Seven chapters ↔ stations | active chapter, world chapter and HUD agree; one panel in view per chapter; zero panel overlaps |
| Scroll-stop life | 568,533 / 1,296,000 px changed over 1.6 s at the waterfall |
| Fast / reverse scrolling | world chapters follow; no errors; sanctuary stays active at the bottom |
| Hero boot trace | boot veil `grid` until `painted` + `ready`, then `none`; panel rect stable from first parse ([86,148,1184,647]); no unstyled flash |
| Mid-page resize | 1024×768 → 768×1024 → 390×844 → 1440×900: canvas matches each viewport, zero horizontal overflow, chapter state consistent, no errors |
| End of page | footer opaque, rest-frame changed pixels in footer area ≈0.2 % (fixed UI micro-motion only), world strip above it animates (~2 %); active = sanctuary |
| Inscription hotspot | projected on archive facade; hover opens note, click pins with `aria-expanded=true`; hidden on other chapters |
| Ambience default | `Sound on / ARMED`, no YouTube iframe until gesture; first gesture starts Guild of Ambience `xNN7iTA57jM` → `Forest film / FILM`; mute-first never plays; YouTube-blocked falls back to synth |
| 2D-only audio | dock + YouTube player removed when switching to 3D Explore (`mode=immersive`, no `#jj-film-audio`, no `.jj-world`, 1 Explore canvas) |
| Reduced motion | static still per station; chapter swaps re-render; no glides/loops |
| Light theme | world/HUD/dock/bands hidden; paper portfolio layout restored; no overflow/errors |
| Explore (3D) | unchanged: boot lifts, one canvas, no Living Forest DOM/audio |
| Quick `/work` route | unchanged photographic ecosystem; no Living Forest canvas |
| Console / page errors | none |

## 5. Evidence files

- `forgotten-jungle-desktop.jpg` — seven desktop chapters (1440×900).
- `forgotten-jungle-mobile.jpg` — seven mobile chapters (390×844 @ DPR 2).
- `forgotten-jungle-environment.jpg` — static-environment composition at all
  seven stations (UI hidden).
- `forgotten-jungle-hero-reveal.jpg` — first painted hero frame after boot veil.
- `forgotten-jungle-footer.jpg` — final end-of-scroll state with opaque footer.
- `forgotten-jungle-sanctuary-gate.jpg` — sanctuary arch frame above the panel.
- `forgotten-jungle-inscription.jpg` — pinned inscription note + Guardian.
- `forgotten-jungle-light-theme.jpg`, `forgotten-jungle-reduced-motion.jpg`.
- `forgotten-jungle-desktop-tour.mp4` — 55 s continuous scroll tour with pauses
  (1440×900 source, 1280×800 encode, silent).

## 6. Remaining limitations

- Headless Chromium on macOS only; Safari/Firefox and physical devices were not
  run. Low-end GPU adaptation relies on the existing DPR step-down.
- Initial shader compile still produces one ~440 ms main-thread task on this
  machine (down from 1.2 s); it is the first-frame compile and is hidden behind
  the boot veil. The warm-up frame runs ~0.65 s after assets settle.
- Audio was verified through engine/player state, not listening tests; the tour
  recording is silent.
- Guardian is a licensed 2.5D photographic billboard (no CC0 rigged stag GLB);
  the waterfall/pool are procedural multi-ribbon/shader systems, not a fluid
  simulation. Canopy/foliage cards retain their photographic-card look at frame
  edges.
