# The Forgotten Jungle — QA evidence

Run on 2026-12-23 against a production build (`npm run build && npm run start`,
http://localhost:3100) on macOS, using Playwright headless Chromium with ANGLE
Metal GPU acceleration. Mobile checks used a 390×844 touch viewport at DPR 2
(with a 390×844 DPR 1 run for FPS/overflow measurements).

> The older `forest-world-*` files in this folder belong to the superseded
> six-chapter photographic build (`5400383`). The `forgotten-jungle-*` files
> below are the evidence for the current seven-chapter WebGL world.

## Static gates

| Gate | Result |
| --- | --- |
| `npm run lint` (`eslint`) | pass, 0 errors / 0 warnings |
| `npm run test:game` | pass, 9/9 |
| `npm run build` (Next 16 production) | pass |
| `tsc --noEmit` | only the 2 pre-existing `ProjectKind` errors from the unrelated uncommitted `src/data/projects.ts` (`demo` → `personal`) change; zero errors in Living Forest / page files |

## Runtime checks (production)

| Check | Result |
| --- | --- |
| Desktop 1440×900 FPS (entrance, waterfall) | 60 fps (3 s rAF sample) |
| Mobile 390×844 FPS (entrance, waterfall) | 60 fps (3 s rAF sample) |
| Desktop scroll height / horizontal overflow | 11007 px / none (`scrollWidth 1440 = clientWidth 1440`) |
| Mobile scroll height / horizontal overflow | 17775 px / none (`scrollWidth 390 = clientWidth 390`) at every chapter |
| Console / page errors during QA | none |
| Seven chapters ↔ seven camera stations | active chapter, `.jj-world[data-jj-chapter]` and HUD label agree at every chapter (slow scroll through all seven) |
| Fast scroll sweep | continuous chapter hand-off, no errors |
| Adjacent-section leakage | at each chapter's reading position exactly one `.jj-panel` intersects the viewport; panels do not overlap in document space (`[]`) |
| Scroll-stop life | 548,319 of 1,296,000 pixels changed over 1.6 s while stopped at the waterfall |
| Inscription hotspot | projected onto the archive facade, visible only in archive, hover opens note, click pins it with `aria-expanded=true` |
| Guardian cue / tap | in-panel accessible button + canvas raycast both emit `guardian-ack` (no errors) |
| Reduced motion | `data-jj-reduced=true`, one still per station; switching chapter replaced >1.23M pixels (re-render), no loops/errors |
| Light theme | `.jj-world`, HUD, dock, inscription and scene bands hidden; panel backgrounds reset to `none`; paper portfolio surfaces restored; no overflow/errors |
| Explore (3D) regression | `data-mode=immersive`, boot veil lifts, one `main canvas`, no `.jj-world`/`.jj-chapter`, no errors |
| Quick mode other route (`/work`) | unchanged photographic ecosystem mounts, no Living Forest canvas, no errors |
| Mobile stacking | scene frame (422 px) above every chapter panel; entrance hero keeps CTAs above the fold; sanctuary single frame; no horizontal overflow |
| Mobile `projectAnchor("inscription")` | hotspot visible on the facade during the archive scene frame |
| Ambience · default on (desktop) | page load shows `Sound on / ARMED`, no "Skip intro" link; first pointerdown outside dock starts `xNN7iTA57jM` → `Forest film / FILM`, `data-jj-audio-source=film` |
| Ambience · mute from armed | clicking the dock button before any other gesture mutes (`Ambience off / MUTED`, no playback) |
| Ambience · mute/unmute while playing | mute → `idle/off`; unmute → `film` again |
| Ambience · mobile 390×844 touch | first tap outside dock starts playback (`source=film`), no errors |
| Ambience · fallback (YouTube requests blocked) | after 2.2 s falls back to synth → dock `Ambience on / ON`, `source=synth`; panel explains fallback + links the video; muting returns to `idle` |
| Ambience · session mute preference | reload after muting stays muted; default on after reload otherwise (`Sound on / ARMED` until gesture) |
| Ambience · 2D-only isolation | switching to 3D Explore unmounts the dock and removes `#jj-film-audio` (player destroyed); Explore has no 2D ambience hook |
| Ambience · volume | slider updates player volume (0–100) / synth master gain and persists in sessionStorage |

## Evidence files

- `forgotten-jungle-desktop.jpg` — seven desktop chapters (1440×900 captures).
- `forgotten-jungle-mobile.jpg` — seven mobile chapters (390×844 @ DPR 2; scene
  frame + panel top for chapters 2–7, full hero for 01).
- `forgotten-jungle-environment.jpg` — static-environment composition check:
  every station with panels/HUD/navigation hidden (1440×900).
- `forgotten-jungle-sanctuary-gate.jpg` — desktop sanctuary arch frame above
  the final panel.
- `forgotten-jungle-inscription.jpg` — pinned inscription note on the archive
  facade with the Guardian in frame.
- `forgotten-jungle-light-theme.jpg` — light theme home (paper portfolio).
- `forgotten-jungle-reduced-motion.jpg` — reduced-motion workshop still after
  a chapter change.
- `forgotten-jungle-desktop-tour.mp4` — 55 s continuous scroll tour with pauses
  to show station life (1440×900 source, 1280×800 encode, no audio).

## Limits of this evidence

- Headless Chromium on macOS only; Safari/Firefox and physical phones/tablets
  were not run.
- Performance numbers are from this machine's GPU-backed headless Chromium, not
  a low-end device profile.
- Audio was validated by engine/UI state, not by listening tests (the recording
  is silent).
- The Guardian has no CC0 rigged deer/stag GLB available, so it remains a
  licensed photographic 2.5D billboard with shader breathing, head tracking,
  bow/acknowledgement motion and a contact shadow — deliberately not a cartoon
  or mascot model.
- The world is real-time Three.js geometry/shader work with CC0 PBR textures,
  HDRI lighting and photographic foliage cards; it is not a baked UE5 scene.
  The canopy/undergrowth cards read as layered stylised foliage at the edges.
- The waterfall is a procedural multi-ribbon shader system (4 streams, pool,
  mist, spray) rather than a fluid simulation; the pool reflection is analytic.
