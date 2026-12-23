# Living Forest — QA evidence

Run on 2026-12-23 against a production build (`npm run build && npm run start`,
http://localhost:3000) on macOS, using Playwright headless Chromium with ANGLE
Metal GPU acceleration. Mobile checks used a 390×844 touch viewport at DPR 2.

## Static gates

| Gate | Result |
| --- | --- |
| `npm run typecheck` (`tsc --noEmit`) | pass |
| `npm run lint` (`eslint`) | pass, 0 warnings |
| `npm run test:game` | pass, 9/9 |

## Runtime checks (production)

| Check | Result |
| --- | --- |
| Desktop 1440×900, chapters temple / guardian / waterfall / clearing / sanctuary | 60.2–60.4 fps, p95 frame time 16.7–16.8 ms |
| Desktop continuous full-page scroll (9 s) | 60.1 fps, p95 16.8 ms |
| Mobile 390×844 (DPR 2, touch), guardian / waterfall / clearing | 60.3–60.4 fps, p95 16.7–16.8 ms |
| Mobile horizontal overflow | none (`scrollWidth 390 = clientWidth 390`) |
| Guarded desktop scroll overflow | none (`scrollWidth 1440 = clientWidth 1440`) |
| Console / page errors during QA | none |
| Reduced-motion (`prefers-reduced-motion: reduce`) | static chapter swapping, no animation loops, HUD/inscription/cue correctly static or hidden |
| Ambience toggle | off → on, synthesised Web Audio graph, `aria-pressed` and visible state agree |
| Volume slider | keyboard-operable (Home 0 / End 100, arrows), label updates, session-persisted |
| "Skip intro" | lands on the Portfolio Sanctuary / directory |
| Session restore | after reload shows **armed** ("Tap to start"); unrelated clicks do not start audio; clicking the ambience button starts sound |
| Temple inscription hotspot | focusable/clickable, `aria-expanded` toggles, reveals note |
| Guardian acknowledge cue | visible, clickable, triggers bow/antler-glow acknowledgement |
| Rare Water Spirit | auto-appears in the waterfall mist with continuous animation |
| Clearing spirits / fireflies / glowing flora | animate and react to pointer; continuous motion while page is still |
| Explore (3D) quick smoke | `data-mode=immersive`, three.js canvas mounts, no page errors, Living Forest layers absent |
| Light theme quick home | `data-theme=light`, portfolio H1 visible, no overflow, no page errors |
| Portfolio routes `/about /services /skills /work /work/patenteguru /insights /contact` | HTTP 200, headings render, no page errors |
| Unknown work slug `/work/definitely-not-real-slug-xyz` | HTTP 404 |

## Evidence files

- `forest-world-scenes-desktop.jpg` — six desktop chapters.
- `forest-world-scenes-mobile.jpg` — six mobile chapters.
- `forest-world-creatures.jpg` — detail crops: Guardian, temple lamp + kingfisher,
  Water Spirit, Enchanted Clearing, inscription lore, Portfolio Sanctuary directory.
- `forest-world-desktop-tour.mp4` — 50 s continuous scroll tour (1440×900 source, 1152×720 encode, no audio).
- `forest-world-mobile-tour.mp4` — 33 s mobile scroll tour (390×844, no audio).

## Limits of this evidence

- Headless Chromium on macOS only; Safari/Firefox and physical phones/tablets
  were not run.
- Performance numbers are from this machine's GPU-backed headless Chromium, not
  a low-end device profile.
- Audio was validated by engine/UI state and Web Audio construction, not by
  listening tests (the recordings are intentionally silent).
- Photorealism is visual: the scenery is graded photography with real-time
  shader/canvas animation over it; the Guardian is a skinned 2.5D photographic
  cut-out, not a full 3D mesh, and the waterfall motion is procedural over the
  photographic plate.
