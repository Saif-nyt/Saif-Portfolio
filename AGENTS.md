<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AGENTS.md

Every AI coding agent must read this file before modifying the portfolio. It is the
permanent source of truth for architecture, terminology, isolation, quality, and future
world development. Keep `README.md` for feature/API reference detail.

## Project overview

Cinematic portfolio for T. M. Saiful Islam, built with Next.js 16 App Router and React.
Public routes ship a server-rendered portfolio fallback for SEO and no-JavaScript/no-WebGL
users. The fallback may be presented by one of several thematic worlds.

The application also includes JSON-backed content APIs, MongoDB-backed contact submissions,
a private admin dashboard, media uploads, and shared portfolio components.

## Official world terminology

Use these exact names in code, comments, documentation, UI copy, tests, and discussions:

| Official name | Description | Status |
| --- | --- | --- |
| Forest World | Original cinematic 2D portfolio environment | Existing |
| Neon World | Neon-themed interactive portfolio environment | Existing |
| Halloween World | Halloween-themed portfolio environment | Planned |
| Professional World | Career-focused, recruiter- and employer-oriented portfolio experience | Planned |
| 3D World | Existing immersive procedural Three.js portfolio experience | Existing |

Naming rules:

- Never call Forest World "the 2D world" in new code or documentation.
- Never call it "Quick mode" as a world name. `quick` is the existing display-mode or fallback-mode state.
- Forest World, Neon World, Halloween World, Professional World, and 3D World are separate experiences,
  not redesigns of one another.
- 3D World remains separate from Forest World.
- "Living Forest" may be used for the existing journey or chapter implementation within Forest World.
- Do not mix visual assets, palettes, animation systems, or CSS scopes between worlds.

## Existing application architecture

- App Router routes live in `src/app/`.
- Public server-rendered fallback content is mirrored through route-specific `*Location` components.
- `src/components/world/WorldShell.tsx` owns the 3D World location shell, fallback rendering, world
  HUD, overlays, map, codex, and mode switching.
- Route-to-3D-location mapping is centralized in `src/lib/world/registry.ts`.
- `src/lib/mode.ts` stores the display-mode choice as `immersive` or `quick`.
- `src/lib/world/store.ts` owns external 3D World UI state; use `worldActions.*` and
  `useWorldState()` rather than duplicating state in React.
- `src/components/environment/quick/` contains the Forest World quick environment.
- `src/components/jungle/` contains the Forest World scroll journey, motion, ambience, and
  Forest-specific 3D mini-scenes.
- Shared portfolio sections live in `src/components/sections/`, `src/components/projects/`,
  `src/components/services/`, `src/components/skills/`, `src/components/about/`, and
  `src/components/insights/`.
- Career experience, achievement, resume, and professional-link data must remain separately
  defined and verified before Professional World consumes it. Do not derive fabricated entries
  from portfolio copy or shared project data.
- Shared layout and infrastructure live in `src/components/layout/`, `src/components/ui/`,
  and `src/components/system/`.
- The root layout mounts the Forest environment through `QuickEcosystem`, while public route
  shells mount 3D World scenes through `WorldShell` and dynamic imports.

## World-specific responsibilities

### Forest World

- Existing cinematic 2D/photographic and scroll-driven experience.
- Implemented by `src/components/environment/quick/`, `src/components/jungle/`,
  `src/app/living-ecosystem.css`, `src/app/jungle-journey.css`, and route fallback content.
- Keep existing scrolling, assets, light/dark behavior, animation cleanup, audio controls,
  and responsive breakpoints isolated.
- New Forest World work must not alter 3D World or shared content behavior.

### 3D World

- Existing procedural Three.js experience branded by the NEBULA shell.
- Scene components are in `src/components/world/`; location scenes are under
  `src/components/world/{arrival,temple,observatory,forge,vault,sanctuary,nexus}` as applicable.
- Route wrappers are `src/components/world/locations/*Location.tsx`.
- Use dynamic imports with `ssr:false` for scene clients.
- Procedural geometry and lighting are preferred. Record external assets in `ASSETS.md`.
- Preserve WebGL capability detection, the boot veil, fallback content, reduced motion,
  accessibility overlays, and scene cleanup.

### Neon World

- Independent procedural Three.js megacity experience, implemented under
  `src/components/worlds/neon/` with scoped `src/app/neon-world.css` and route `/neon`.
- Do not reuse Forest World CSS as a global base or mutate Forest World data attributes.
- Add only the assets and components required for Neon World.
- It may reuse shared content and shared business components, but not the visual implementation
  of another world.
- The scroll journey maps to a single validated walkable route owned by
  `src/components/worlds/neon/engine/navigation.ts`. Builders emit colliders for the geometry
  they place; decorative effects (rain, motes, steam, glows, light rings, translucent signs)
  stay non-solid. Keep camera movement on the route, preserve swept collision resolution for
  fast/reverse scrolling, keep moving vehicles/robots out of the walkable corridor, and run
  `npm run test:neon` after route, geometry, or camera changes.

### Halloween World

- Planned independent environment. Isolate its components, styles, assets, animation context,
  and route data in `src/components/worlds/halloween/` and `src/app/worlds/halloween.css`.
- Do not modify global theme variables or existing Forest World/3D World styles for Halloween
  effects.

### Professional World

- Planned independent career-focused environment for recruiters, employers, and freelance clients.
- Create dedicated components under `src/components/worlds/professional/` and scoped styles under
  `src/app/worlds/professional.css` or an equivalent module boundary.
- The future experience should present a clean, premium, credible hierarchy and conversion-focused
  calls to action.
- Include only verified content in: professional introduction, about, technical skills,
  experience, achievements, selected projects, downloadable resume, contact, and professional links.
- Use refined typography, neutral colors, clean layouts, subtle animations, and excellent
  responsive behavior. Avoid fantasy environments, excessive visual effects, game-like elements,
  and decorative patterns that weaken credibility.
- Never invent professional experience, achievements, employers, metrics, certifications, or
  resume details. Use `null`, omission, or "available" states until verified data exists.
- Reuse shared portfolio data, project data, contact submission logic, and backend services.
  Keep Professional World components and presentation code separate from Neon World,
  Halloween World, Forest World, and 3D World.
- Do not implement Professional World UI or routes until a separate implementation task requests it.
  This section is architecture-only guidance.

## Shared functionality

Shared functionality must remain reusable instead of being copied per world:

- About, skills, projects, services, insights, contact details, and portfolio content.
- Contact form validation and submission handling.
- JSON and MongoDB content services.
- Admin authentication and dashboard.
- Navigation infrastructure and route metadata.
- Reduced-motion helpers, accessibility utilities, shared UI components, and storage helpers.

World components may compose shared components, but shared components must not import
world-specific CSS, assets, state, or animation systems.

## World selection and navigation

The existing `immersive`/`quick` state is a mode toggle, not a complete future world registry.
When a world selector is added, introduce an explicit world identifier and registry rather than
encoding selection with unrelated CSS or component names.

A future `src/lib/worlds/` or `src/lib/world-registry.ts` should describe at least:

- World ID and official name.
- Status.
- Route/fallback adapter.
- Environment component.
- Optional 3D scene adapter.
- Scoped CSS entry.
- Asset manifest and preload strategy.
- Reduced-motion behavior.

Keep the registry extensible for Forest World, Neon World, Halloween World, Professional World,
3D World, and future worlds. Do not mount multiple world environments together.

## Technology stack

- Next.js 16.4 App Router, React 19, TypeScript.
- Tailwind CSS v4 CSS-first configuration in `src/app/globals.css`.
- Motion (`motion/react`) for UI and entrance/layout animation.
- GSAP and ScrollTrigger for Forest World journey scrolling.
- Three.js and React Three Fiber/Drei for 3D World scenes.
- Zod for API validation.
- JSON stores in `data/` and MongoDB for submissions/admin state.
- MongoDB driver, bcryptjs, and Resend where configured.
- Lucide React for icons.
- Next.js image/font facilities and existing local assets.

Do not introduce a framework or duplicate an existing animation/rendering library without a
technical reason.

## Coding conventions

- Use TypeScript and existing path aliases.
- Preserve server/client boundaries: `server-only` modules stay server-side.
- Prefer existing helpers, components, stores, caches, and schemas.
- Use descriptive world-prefixed names such as `NeonWorldShell` rather than generic names.
- Keep world-specific components, CSS, assets, animation instances, and event listeners scoped.
- Never use React state for 3D World external UI state; use `worldActions` and `useWorldState`.
- Clean up timers, listeners, observers, audio instances, Three.js resources, GSAP instances,
  and subscriptions in `useEffect` cleanup.
- Use semantic HTML, visible focus states, labels, keyboard controls, and status announcements.
- Never store real credentials or secrets in source-controlled files.

## Commands
- `npm run dev` — http://localhost:3000. It rewrites the `nextjs-agent-rules` block above; keep that block in commits.
- `npm run build` && `npm run start` — production (build also type-checks).
- `npm run lint` — ESLint; keep it clean.
- `npm run typecheck` — `tsc --noEmit` (README's `npx tsc --noEmit` is the same thing).
- `npm run test:game` — pure world XP/artifact checks: `node --no-warnings scripts/game-check.mjs` over `src/lib/world/{xp,artifacts}.ts`.
- `npm run test:neon` — pure Neon route/collision checks: `node --no-warnings scripts/neon-route-check.mjs` over `src/components/worlds/neon/engine/navigation.ts`. Node strips TS types on import, so there is **no build step and no test framework**, and no way to run a single case.

## Dual-render rule

- Each route currently renders `<WorldShell>` with `fallbackContent` (server-rendered portfolio)
  plus a client-only 3D World scene (`next/dynamic`, `ssr:false`).
- The server sends fallback content first. It carries the `<h1>`, SEO, no-JavaScript, no-WebGL,
  and Forest World content.
- New public content must ship in fallback components, not only in a 3D scene or future world.
- A first visit defaults to the immersive 3D World; a saved `"quick"` choice keeps returning
  visitors in Forest World. The first visit does not persist a mode until the visitor chooses.
- The old first-visit gate has been retired. A static server-rendered boot veil (`#world-boot` / `src/components/system/WorldBoot.tsx`) covers the server fallback until the Three.js canvas or the Quick SVG environment has painted, and reveals the fallback when WebGL is unavailable. Keep it opaque and static: no full-screen opacity transitions or mix-blend modes.
- Route-to-location mapping is centralized in `src/lib/world/registry.ts`.
- Forest World and 3D World never mount together. Future worlds must use the same exclusivity rule.

## Strict design isolation

- A change to one world must not alter another world's visual design or behavior.
- Never add Neon World, Halloween World, or Professional World selectors to global palette,
  reset, or root theme layers.
- Use world-scoped styles, component wrappers, scoped data attributes, and CSS modules or dedicated
  world stylesheet entries.
- Avoid global selectors that depend on the active world except for a narrowly named activation
  attribute owned by the world shell.
- Do not change Forest World assets, palette, scrolling, or animations when adding another world.
- Do not reuse 3D World geometry or scene state for Neon World or Halloween World unless explicitly
  extracted as shared infrastructure.
- Do not reuse fantasy, Halloween, neon, or 3D World visual assets or animation systems for
  Professional World.
- Cross-world shared state must be limited to preferences and navigation, not mutable visual state.
- Each world owns cleanup and unmount behavior.

## Performance requirements

- Support desktop and mobile layouts.
- Avoid unnecessary animation loops and continuous rendering.
- Lazy-load environment scenes and assets with `next/dynamic` or equivalent.
- Load only assets required by the active world where practical.
- Use passive listeners for scroll/touch, cancel queued work, and dispose resources on unmount.
- Respect `prefers-reduced-motion`; provide static or reduced-motion alternatives.
- Avoid layout shift and keep the boot veil static.
- Preserve keyboard navigation and accessible controls for every world.
- Never sacrifice safe fallback content or accessibility for visual effects.

## Next.js 16 constraints (differs from training data)
- `cacheComponents: true` and React Compiler are on. Read `node_modules/next/dist/docs/` before writing framework code.
- `dynamicParams` is unavailable. Both `[slug]` routes use `export const ensureStatic = "navigation"` plus `export const instant = false` so unknown slugs return a real 404 instead of a streaming soft 200.
- Never self-fetch this app's own API from a server component. Use the `"use cache"` accessors in
  `src/server/content-cache.ts` / `projects-cache.ts`; API route handlers call uncached services.
- A bare `new Date()` breaks prerendering — wrap time in a `"use cache"` function (see `src/components/layout/Footer.tsx`).
- `productionBrowserSourceMaps: false` and the Tailwind-v4 Turbopack CSS loader in `next.config.ts`
  are deliberate.

## Backend / content
- JSON stores are `data/*.json` (`src/server/store.ts`: atomic temp+rename writes, mtime-cached reads). Schemas/business rules live in `src/server/*.ts`; all writes are Bearer-guarded by `ADMIN_API_TOKEN` (`src/server/auth.ts`) — when unset every write answers `503 admin_disabled` rather than opening up.
- The contact form persists inquiries to **MongoDB** (`src/server/mongodb.ts`), then optionally emails via Resend. README's "Resend-only / JSON file" contact description is stale.
- Uploads go to `data/media/` and are served by `src/app/media/[file]/route.ts`, **not** `public/`, because `next start` won't serve files added to `public/` at runtime.
- Live project previews use `image` (`/projects/<slug>.png`, optimised hero crops in `public/projects/` derived from the full-page sources in `projectsphoto/`) plus optional `liveUrl`/`githubUrl`. Forest World cards/case studies and the 3D Vault exhibit all read these from the same `data/projects.json` entry.
- Editorial rule enforced by convention: no invented clients/awards/metrics, and `results` stays `null` until real numbers exist.

## Testing requirements

- Run the smallest relevant command first, then lint/typecheck/build as required.
- `npm run test:game` covers pure world XP and artifact logic.
- `npm run test:neon` covers Neon World route continuity, collision resolution,
  corridor bounds and moving-traffic clearance.
- Add focused tests for behavior changed by a world implementation where an existing test
  harness supports it.
- Verify each public route in:
  - Server-rendered/no-JavaScript fallback.
  - Forest World mode.
  - 3D World mode when applicable.
  - Mobile and desktop widths.
  - Reduced-motion mode.
- Verify no world leaks CSS, event listeners, timers, audio, scroll locking, or external state
  after switching worlds or routes.

## Instructions for adding a future world

1. Confirm whether it is a separate world or a variant within an existing world.
2. Choose one dedicated component root and one dedicated scoped stylesheet entry.
3. Add world identity and status to the world registry.
4. Use route wrappers or adapters that compose shared fallback content.
5. Reuse shared data/services/components; do not duplicate business logic.
6. Preload only required assets and use dynamic imports.
7. Add activation/unmount cleanup and reduced-motion behavior.
8. Add isolated responsive styles and accessible navigation.
9. Update this file and `README.md` with the route, assets, responsibilities, and status.
10. Run lint, typecheck, build when appropriate, and targeted visual/runtime verification.

## World assets
- 3D World is primarily procedural Three.js geometry and lighting.
- Forest World assets and implementations live in their existing Forest-specific directories.
- Future external assets must be documented in `ASSETS.md`, credited when required, and loaded
  only for the active world/location.
