<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AGENTS.md

Cinematic portfolio (Next.js 16 App Router) for T. M. Saiful Islam. Every route runs **two layers**: a server-rendered DOM portfolio and a client-only procedural Three.js "NEBULA" world. `README.md` is the full feature/API reference — trust it for routes and the API table, but it predates the 3D world and the MongoDB contact store (see below).

## Commands
- `npm run dev` — http://localhost:3000. It rewrites the `nextjs-agent-rules` block above; keep that block in commits.
- `npm run build` && `npm run start` — production (build also type-checks).
- `npm run lint` — ESLint; keep it clean.
- `npm run typecheck` — `tsc --noEmit` (README's `npx tsc --noEmit` is the same thing).
- `npm run test:game` — the only automated test: `node --no-warnings scripts/game-check.mjs`, asserting pure logic in `src/lib/world/{xp,artifacts}.ts`. Node strips TS types on import, so there is **no build step and no test framework**, and no way to run a single case.

## The dual-render rule (easy to get wrong)
- Each route renders `<WorldShell>` (`src/components/world/WorldShell.tsx`) with `fallbackContent` (server-rendered portfolio) plus a client-only scene (`next/dynamic`, `ssr:false`). The server sends the **fallback only** — it carries the `<h1>`/SEO/no-JS/no-WebGL content and is what "Quick portfolio" mode shows. New content must ship in the fallback, not only in the 3D scene.
- Mode lives in `localStorage` (`src/lib/mode.ts`): a first visit defaults to the gamified Explore world so the landing **is** the world; a saved `"quick"` choice keeps returning visitors on the 2D portfolio. The first visit does not persist a mode until the visitor explicitly chooses one. World UI state is an external store (`src/lib/world/store.ts`) read via `useSyncExternalStore`; drive it with `worldActions.*`, never React state.
- The old first-visit gate has been retired. A static server-rendered boot veil (`#world-boot` / `src/components/system/WorldBoot.tsx`) covers the server fallback until the Three.js canvas or the Quick SVG environment has painted, and reveals the fallback when WebGL is unavailable. Keep it opaque and static: no full-screen opacity transitions or mix-blend modes.
- Route ↔ location mapping is centralized in `src/lib/world/registry.ts` (`LOCATIONS`, `locationByPathname`). New pages/hotspots usually touch it too.
- Quick mode instead sits on the hand-authored SVG ecosystem in `src/components/environment/quick/` (variant chosen by path); it coexists with the Three.js Explore world, but the two never mount together.

## Next.js 16 constraints (differs from training data)
- `cacheComponents: true` and React Compiler are on. Read `node_modules/next/dist/docs/` before writing framework code.
- `dynamicParams` is unavailable. Both `[slug]` routes use `export const ensureStatic = "navigation"` plus `export const instant = false` so unknown slugs return a real 404 instead of a streaming soft 200.
- Never self-fetch this app's own API from a server component (there is no server during `next build`). Use the `"use cache"` accessors in `src/server/content-cache.ts` / `projects-cache.ts` (`cacheLife` 60s stale / 300s revalidate / 24h expire); API route handlers call the uncached services so writes show immediately over HTTP and pages catch up within ~5 min.
- A bare `new Date()` breaks prerendering — wrap time in a `"use cache"` function (see `src/components/layout/Footer.tsx`).
- `productionBrowserSourceMaps: false` and the Tailwind-v4 Turbopack CSS loader in `next.config.ts` are deliberate; don't "fix" them. Tailwind is configured CSS-first in `src/app/globals.css`.

## Backend / content
- JSON stores are `data/*.json` (`src/server/store.ts`: atomic temp+rename writes, mtime-cached reads). Schemas/business rules live in `src/server/*.ts`; all writes are Bearer-guarded by `ADMIN_API_TOKEN` (`src/server/auth.ts`) — when unset every write answers `503 admin_disabled` rather than opening up.
- The contact form persists inquiries to **MongoDB** (`src/server/mongodb.ts`), then optionally emails via Resend. README's "Resend-only / JSON file" contact description is stale.
- Uploads go to `data/media/` and are served by `src/app/media/[file]/route.ts`, **not** `public/`, because `next start` won't serve files added to `public/` at runtime.
- Live project previews use `image` (`/projects/<slug>.png`, optimised hero crops in `public/projects/` derived from the full-page sources in `projectsphoto/`) plus optional `liveUrl`/`githubUrl`. The 2D cards/case study and the 3D Vault exhibit all read these from the same `data/projects.json` entry.
- Editorial rule enforced by convention: no invented clients/awards/metrics, and `results` stays `null` until real numbers exist.

## World assets
- The 3D world is 100% procedural Three.js geometry/lighting — no GLB/HDR/texture files load at runtime. If you add an external asset, record it in `ASSETS.md` and load it per-location via `next/dynamic`.
