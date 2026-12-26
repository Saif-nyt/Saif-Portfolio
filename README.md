# Pandora — Portfolio Theme

A cinematic, Avatar/Pandora-inspired portfolio site for **T. M. Saiful Islam** (full-stack
developer, WordPress/Shopify, Meta ads & conversion tracking). Dark, atmospheric, fully
hand-drawn SVG/CSS environments — no stock photography, no fabricated client work.

**Everything the site shows comes from the backend API in this repo**: projects, articles,
services, skills, process steps, settings (avatar/capabilities) and images. The API is
plain HTTP (curl-able) and the same codebase is meant to be deployed so it is available
online.

## Official portfolio worlds

The portfolio architecture recognizes these official worlds:

1. **Forest World** — existing cinematic portfolio environment.
2. **Neon World** — existing futuristic neon-themed experience.
3. **Halloween World** — planned Halloween-themed experience.
4. **Professional World** — planned career-focused experience for recruiters, employers,
   and freelance clients.
5. **3D World** — existing immersive Three.js experience.

World implementations and styles must remain isolated. Shared content, APIs, authentication,
contact handling, project data, and navigation infrastructure remain reusable. Professional
World implementation is documentation-only for now and must not invent experience, achievements,
credentials, metrics, or resume details.

## Stack

- **Next.js 16.4** (App Router) with `cacheComponents` + Partial Prefetching + React Compiler
- **TypeScript**, **Tailwind CSS v4** (CSS-first config in `src/app/globals.css`)
- **zod** for API validation; **JSON file stores** in `data/` back every content collection;
  uploads go to `data/media/`
- **MongoDB** (`mongodb` driver) persists contact-form submissions and powers the private
  admin dashboard at `/admin` (bcrypt auth, hashed server-side sessions, rate limiting)
- **motion** (`motion/react`) for entrance/layout animation, **lucide-react** for icons
- **gsap** (`gsap` + `@gsap/react` + `ScrollTrigger`) for the scroll-driven Living Forest journey on the quick-mode home page
- Fonts via `next/font/google`: Space Grotesk (display), Inter (body), Newsreader (editorial)

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
```

Production:

```bash
npm run build
npm run start
```

Quality gates:

```bash
npm run lint       # eslint (0 warnings allowed)
npx tsc --noEmit   # typecheck (next build runs it too)
```

## Environment configuration

Copy `.env.example` to `.env.local`. The site builds and its public pages run without any
variables; MongoDB is required to save contact submissions and enable the admin dashboard.
Never commit real credentials.

| Variable | Purpose | Default |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | Canonical URL for metadata, sitemap, OG image, JSON-LD and the secure admin link inside notification emails | `http://localhost:3000` |
| `ADMIN_API_TOKEN` | Bearer token authorising **all** content write endpoints (`POST`/`PATCH`/`PUT`/`DELETE`) including media uploads — separate from admin dashboard login | unset → writes answer `503 admin_disabled` |
| `MONGODB_URI` | Server-side MongoDB connection string for submissions, admin sessions, accounts and login attempts | unset → contact form cannot save; admin cannot sign in |
| `MONGODB_DB` | MongoDB database name | `portfolio` |
| `ADMIN_EMAIL` | Only authorised administrator email | `saifulislamnyt@gmail.com` |
| `ADMIN_PASSWORD_HASH` | bcrypt hash (`$2b$12$…`, 60 chars) of the admin password. In a local `.env` file escape `$` as `\$`; paste literally in the Vercel dashboard | unset → use a provisioned `admin_users` account |
| `ADMIN_SESSION_DAYS` | Admin session lifetime in days (1–30) | `7` |
| `RESEND_API_KEY` | Optional Resend HTTP API key for contact notification emails (server-side only) | unset → submissions still save in MongoDB; no email is sent |
| `CONTACT_TO_EMAIL` | Notification recipient | `saifulislamnyt@gmail.com` |
| `CONTACT_FROM_EMAIL` | Sender identity | `Portfolio Website <onboarding@resend.dev>` |
| `CONTACT_REPLY_TO` | Fixed reply-to header when not using the visitor's email | visitor's own email |
| `META_TEST_MODE` | Unlocks the CAPI dry-run endpoint `POST /api/meta/test` (validates an event, echoes what would be sent — never contacts Meta) | unset → endpoint answers `404` |
| `META_PIXEL_ID` | Pixel id echoed in the dry-run response | `YOUR_PIXEL_ID` |

Set `NEXT_PUBLIC_SITE_URL` to the real production origin before deploying so canonical
links, the sitemap and email notification links are correct.

## Contact form (honest by design)

- **Saved in MongoDB before success.** Every valid submission is persisted to the
  `contact_inquiries` collection with `name`, `email`, `phone`, `subject`, `message`,
  `additionalFields`, `source`, `sourcePage`, `status` (`new`), `createdAt`, `updatedAt`
  and a `dedupeKey`. The visitor only sees the success state after the write succeeds.
  Without `MONGODB_URI` the form reports that nothing was saved and offers the mailto +
  WhatsApp fallbacks; database errors show a clear retryable error (`src/app/contact/actions.ts`,
  `src/server/inquiries.ts`).
- **Resend notification is optional.** When `RESEND_API_KEY` is set, a new submission
  emails sender name/email, inquiry subject, source page, message preview and a secure
  `SITE_URL/admin/inbox?open=<id>` link. Email failure never rolls back or hides the
  saved submission; the visitor is told the notification could not be sent.
- **Spam, abuse and duplicate protection:** server-side validation with typed field errors,
  honeypot field `company_website`, minimum 3-second completion time, an in-memory sliding
  window rate limit (3 per 10 minutes, keyed by IP and email — per server instance), and
  idempotent duplicate protection: the same email + message within 5 minutes is
  acknowledged without inserting or emailing a second copy.
- **Legacy records preserved:** older documents with top-level `company`/`service`/`budget`/
  `timeline`/`description` are normalised into the same inbox view without losing any
  original field (`normalizeSubmission`).
- **All portfolio forms wired:** `ContactForm` (used on `/contact` and inside the 3D
  Explore contact codex) sends the hidden `sourcePath`, validated to a safe page path
  before storage. Client: `useActionState`, focus moved to the error/status region,
  `aria-busy` submit, values preserved on failure (`src/components/contact/ContactForm.tsx`).

## Admin dashboard (`/admin`)

A private, mobile-responsive dark SaaS console for managing contact submissions. It is
completely separate from the public content APIs and the demo `/dashboard` page.

### Routes and APIs

| Route | Access | Purpose |
| --- | --- | --- |
| `/admin/login` | public | Email + password sign-in, show/hide password, rate-limit and configuration states |
| `/admin` | session | Overview: total, new/unread, read, replied, received today and this month (real counts) plus recent activity |
| `/admin/inbox` | session | Paginated submissions list with server-side search, status/date filters, newest/oldest sort and detail drawer |
| `/admin/archived` | session | Archived submissions only, with the same search/date/sort/pagination |
| `/admin/settings` | session | Account email, password source, session lifetime/expiry, database/email service status and logout — never secrets or hashes |
| `GET /api/admin/submissions` | session cookie | `q`, `status`, `from`, `to`, `sort`, `page`, `limit` → `{ items, meta }` |
| `GET /api/admin/submissions/[id]` | session cookie | Full normalised submission |
| `PATCH /api/admin/submissions/[id]` | session cookie + same-origin | Change status to `new`, `read`, `replied` or `archived` |
| `DELETE /api/admin/submissions/[id]` | session cookie + same-origin | Permanently delete a submission |

### Inbox features

- Server-side pagination (25 per page, max 100), token search over name, email, subject
  and message, status filter, UTC date range, newest/oldest sort, abort/stale guards and
  explicit loading, empty, error and retry states.
- Detail drawer shows every field: sender, email, phone, subject/inquiry, full message,
  source form, source page, received/updated timestamps, status, and all additional or
  future/legacy form fields (nested objects, arrays and booleans rendered safely as text).
- Actions: mark as read, mark as unread, mark as replied, archive, restore to inbox,
  copy email, `mailto:` reply with quoted subject, and delete with inline confirmation.
- Responsive layout: table rows on desktop become cards on phones; the sidebar becomes a
  drawer with focus handling, body scroll lock, `Escape`/backdrop close and focus restore.
  Overview recent activity links directly to `/admin/inbox?open=<id>`.
- Visual tokens live in `src/app/admin/admin.css` (`#0B1110` background, `#101A17` sidebar,
  `#17231F` cards, `#36C9A0` accent, `#F2F5F3` text, `#9BAAA3` secondary text,
  `rgba(255,255,255,0.08)` borders). Public portfolio chrome and the Forest World/3D World environments are not
  mounted or shown on admin routes.

### Database configuration

Use the existing `MONGODB_URI` / `MONGODB_DB` (MongoDB Atlas or any MongoDB deployment):

| Collection | Contents |
| --- | --- |
| `contact_inquiries` | Canonical submissions: `_id`, `name`, `email`, `phone`, `subject`, `message`, `additionalFields`, `source`, `sourcePage`, `status`, `createdAt`, `updatedAt`, `dedupeKey`. Legacy top-level fields are preserved and normalised on read. Indexed on `createdAt`, `status + createdAt`, `dedupeKey + createdAt`. |
| `admin_users` | Optional provisioned admin account: `email` (unique), `passwordHash` (bcrypt), `role`, timestamps |
| `admin_sessions` | SHA-256 hash of each random session token, `email`, timestamps and TTL-expiring `expiresAt` |
| `admin_login_attempts` | Hashed per-IP/per-email failure counters with `lockedUntil` and a 1-day TTL |

Schema/normalisation, storage, search and stats live in `src/server/inquiries.ts`; the
shared Mongo connection is `src/server/mongodb.ts`. Data survives Vercel deploys because it
lives in MongoDB, never in `localStorage` or the repository.

### Admin account initialisation

Passwords are never hardcoded or stored in plain text. Choose one of:

```bash
# Option A — environment hash (recommended for serverless/Vercel)
ADMIN_PASSWORD='a-long-unique-password-12+' npm run admin:provision -- --hash-only
# → copy the printed $2b$12$... hash into ADMIN_PASSWORD_HASH.
# In a local .env file escape "$" as "\$" (Next.js expands $VAR); Vercel dashboard values are literal.

# Option B — provision a database admin account (upsert into admin_users)
ADMIN_PASSWORD='a-long-unique-password-12+' npm run admin:provision
# Re-run to rotate. Reads MONGODB_URI / MONGODB_DB / ADMIN_EMAIL from env or .env.local.
```

The script (`scripts/admin/provision.mjs`) requires a 12+ character password, uses bcrypt
cost 12, upserts `{ email, passwordHash, role: "admin", createdAt, updatedAt }` and never
logs the password or hash. If both sources exist, the `admin_users` document takes
precedence. `ADMIN_EMAIL` defaults to `saifulislamnyt@gmail.com`. There is no public
registration and no signup route.

### Security model

- **Authentication:** bcrypt comparison (constant-time dummy hash for unknown accounts),
  random 256-bit session tokens stored only as SHA-256 hashes, `HttpOnly` + `SameSite=Lax`
  cookie, `Secure` automatically on HTTPS/production, 7-day TTL (configurable 1–30 days),
  server-side revocation on logout.
- **Authorisation on every layer:** `src/proxy.ts` performs an early cookie redirect for
  `/admin/*` (login excepted) and `401` for `/api/admin/*`; the admin route-group layout
  calls `requireAdminPage()` against MongoDB; every API handler calls `requireAdminApi()`.
  Hiding links is never treated as access control.
- **CSRF / same-origin:** mutating admin APIs require same-origin `Origin` (or
  `Sec-Fetch-Site: same-origin`), Server Actions validate origin, and cookies are
  `SameSite=Lax`.
- **Brute-force protection:** persistent per-IP and per-email counters in MongoDB; 5
  failures lock for 15 minutes, 10 failures lock for 60 minutes. Responses are generic
  except explicit lockout/unconfigured states.
- **Headers and indexing:** `/admin*` and `/api/admin*` send `Cache-Control: private,
  no-store, max-age=0`; admin pages send `X-Frame-Options: DENY`, `frame-ancestors 'none'`,
  `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`; metadata is
  `noindex, nofollow, nocache` and `robots.txt` disallows `/admin` and `/dashboard`.
- **Data hygiene:** server validation on login/status/query params, safe text rendering
  (no `dangerouslySetInnerHTML`), strict `_id` handling, no credentials/hashes/submission
  content in logs, `.env*` gitignored (only `.env.example` placeholder committed).

### Key admin files

| Path | Role |
| --- | --- |
| `src/proxy.ts` | Early admin/API cookie guard |
| `src/server/mongodb.ts` | Shared Mongo client/database helpers |
| `src/server/admin-auth.ts` | Password verification, sessions, cookies, lockouts, page auth, origin checks |
| `src/server/admin-api.ts` | JSON/error/no-store envelopes and API guard |
| `src/server/inquiries.ts` | Canonical + legacy submission normalisation, storage, dedupe, search, stats, update, delete |
| `src/lib/admin-types.ts` | Shared admin types, status labels, field labels, UTC formatters, safe redirect helper |
| `src/app/admin/actions.ts` | Login/logout Server Actions |
| `src/app/admin/login/page.tsx` + `src/components/admin/LoginForm.tsx` | Sign-in UI |
| `src/app/admin/(panel)/layout.tsx` + `src/components/admin/AdminShell.tsx` | Guarded shell/sidebar/mobile drawer |
| `src/app/admin/(panel)/page.tsx`, `inbox/page.tsx`, `archived/page.tsx`, `settings/page.tsx` | Console pages |
| `src/components/admin/InboxView.tsx` | Inbox/Archived client UI, filters, pagination, drawer and actions |
| `src/app/admin/admin.css` | Admin design tokens and responsive styles |
| `src/app/api/admin/submissions/**` | Protected list/detail/update/delete APIs |
| `scripts/admin/provision.mjs` | One-time admin password hash / DB account provisioning |
| `next.config.ts` | Admin/API security headers (alongside existing media headers) |
| `src/app/robots.ts` | Disallows `/admin` and `/dashboard` |

### Vercel deployment

1. Import the repository in Vercel (Next.js preset, build `npm run build`).
2. Create a MongoDB Atlas cluster/database (e.g. `portfolio`), allow Vercel network
   access, and set `MONGODB_URI` + `MONGODB_DB`. Both contact submissions and admin
   sessions persist across deploys.
3. Set `ADMIN_EMAIL=saifulislamnyt@gmail.com`, generate a bcrypt hash with
   `ADMIN_PASSWORD='…' npm run admin:provision -- --hash-only` and set
   `ADMIN_PASSWORD_HASH` (paste the literal hash — no escaping needed in Vercel). Or run
   Option B against the production database to create `admin_users`.
4. Set `NEXT_PUBLIC_SITE_URL=https://saif-nyt.vercel.app` (or your custom domain) so the
   email notification links point to the deployed admin inbox.
5. Optionally set `RESEND_API_KEY`, `CONTACT_TO_EMAIL` (defaults to
   `saifulislamnyt@gmail.com`), `CONTACT_FROM_EMAIL` and `CONTACT_REPLY_TO` for email
   notifications. Set `ADMIN_API_TOKEN` separately only if you use the content write APIs.
6. Deploy, open `/admin/login`, sign in and verify `/admin/settings` reports MongoDB and
   admin sign-in as ready. Sessions are HTTPS-only there (`Secure` cookie).
7. Note: the JSON content stores in `data/` are read-only on Vercel's serverless
   filesystem; content write APIs still require a writable Node host. Contact submissions
   and the admin console work on Vercel because they use MongoDB.

### Verification performed

- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:game` and
  `npm run test:neon` pass.
- Production `next start` + local MongoDB + headless Chromium Playwright checks:
  - Core admin/security workflow **50/50**: unauthenticated redirects and `401` APIs,
    login rate-limit lockout persistence, correct login and cookie flags (`HttpOnly`,
    `SameSite=Lax`, hashed token in DB), empty overview zeros, settings status without
    secrets, contact form timing/honeypot/validation, save-before-success, idempotent
    duplicate, overview stats/recent activity, inbox detail with all fields, copy email,
    `mailto:` reply, mark read/unread/replied/archive/restore, refresh persistence,
    archived list, delete confirmation/cancel/confirm, cross-origin `403`, invalid
    id/status/filter errors, logout session revocation and old-token rejection.
  - Seeded large-data + responsive workflow **32/32**: 32 mixed canonical/legacy/archived
    submissions, exact overview stats, 25/page pagination and page 2, newest/oldest sort,
    search by name/email/message, status/date filters, legacy and nested/unknown field
    preservation, deep-link drawer, archived search, and mobile `390×844` drawer/cards/
    status action with no horizontal overflow. Desktop `1440×900` and mobile console
    showed zero console/page errors.
  - Public portfolio regression **13/13**: Forest World quick home Living Forest journey reload,
    quick routes (`/about`, `/services`, `/work`, `/insights`, `/contact`), contact
    `sourcePath`, existing `/dashboard`, first-visit 3D Explore world and `/contact`,
    and admin routes staying free of the Forest World/3D World environments.
  - Provisioning script: `--hash-only`, DB upsert/rotation with bcrypt, short-password
    rejection, and login with a DB-provisioned account against a clean database.
  - Failure paths: with an invalid Resend key the submission still saved and the visitor
    was told the notification failed; with MongoDB unreachable the visitor received a
    clear "not saved" error and nothing was inserted.
  - Redirect handling: `next` preserved after login (`/admin/inbox`), and external/
    protocol-relative `next` values sanitised to `/admin`.

## Neon World (`/neon`)

An independent, scroll-driven first-person megacity experience. It lives entirely
under `src/components/worlds/neon/` and `src/app/neon-world.css`, and shares only
portfolio content, project screenshots, the contact Server Action and the world
registry. Selecting Neon World in `/worlds` (or visiting `/neon` directly) mounts
only this world; Forest World and 3D World are never mounted alongside it.

### Experience

- **One continuous city route:** five districts — 01 Neon City Entrance, 02 Digital
  District, 03 Technology Core, 04 Innovation District and 05 Communication
  Station — along a single street, a raised observation deck and a communications
  spire. Scroll position maps to one camera route; scrolling up reverses the walk.
- **Walkable route and collision:** one continuous route is defined through seven
  adjoining surfaces (entrance roadway, Digital plaza, Technology corridor,
  Innovation walkway, station approach, access ramp and raised observation deck)
  with continuous floor elevation. The camera is placed by a deterministic,
  route-validated pose resolver, clamped to the walkable corridor, and swept in
  `0.3 m` substeps against solid geometry, so fast scrolling and reverse scrolling
  cannot tunnel or leave the route. Solid colliders are emitted from the actual
  placed geometry (buildings, billboard housings, pillars, bridge decks, server
  racks, conduits, curbs, railings, street furniture, vehicles and service robots);
  sky, rain, motes, steam, glow sprites, light rings and translucent signs stay
  decorative. Ground traffic and robots move on fixed lanes outside the corridor,
  checked for every wrap cycle before the scene becomes ready. If preflight fails,
  Neon World shows its fallback instead of an unsafe scene.
- **Walking camera:** critically damped progress follow with bounded acceleration,
  subtle walking bob, slight lane drift, pointer parallax and a raised overlook.
  Reduced motion snaps the camera to the same route, removes bob/parallax/rain
  motion and renders on demand.
- **Environment:** merged procedural skyscraper canyon + deep skyline, corridor
  server racks, core gateway ring, pedestrian skybridges, six real project
  display screens, wet-asphalt planar reflections, GPU rain, flying and street
  vehicles, service robots, steam vents, beacons, procedural sky dome with haze
  and stars, exponential fog. No external 3D assets are downloaded; every city
  asset is generated at runtime from code, canvas textures and existing project
  screenshots.
- **Real portfolio content:** shared projects, skill clusters and settings are
  passed from the server page. Projects show their real screenshots, live links
  and case-study links; project displays in the 3D Innovation District are also
  clickable. Skill categories use only existing portfolio skills/tools. LinkedIn
  is not present in the repository's site data and is therefore not fabricated.
- **Contact:** the existing `submitInquiry` Server Action backs the Neon form
  (Name / Email / Subject / Message, mapped to the canonical
  `contact_inquiries` fields), preserving validation, honeypot, timing,
  rate-limiting, MongoDB storage and admin inbox integration.

### Files

| Path | Role |
| --- | --- |
| `src/app/neon/page.tsx` | Server page loading cached projects, skills and settings |
| `src/components/worlds/neon/NeonWorld.tsx` | ScrollTrigger route orchestration, engine lifecycle, loading/fallback states |
| `src/components/worlds/neon/NeonDistricts.tsx` | Semantic five-district HTML terminals and project/skill/about content |
| `src/components/worlds/neon/NeonNavigation.tsx` | Fixed minimal topbar, location indicator and five-district navigation |
| `src/components/worlds/neon/NeonContactForm.tsx` | Accessible form wired to the shared contact action |
| `src/components/worlds/neon/NeonLoadingOverlay.tsx` | Honest staged loading status (no fake percentages) |
| `src/components/worlds/neon/engine/navigation.ts` | Dependency-free walkable route segments, collider primitives, spatial collision world, swept pose resolution and route/traffic preflight |
| `src/components/worlds/neon/engine/config.ts` | Palette, districts, tower constants; re-exports route geometry and elevation helpers from `navigation.ts` |
| `src/components/worlds/neon/engine/createNeonCity.ts` | Three.js renderer, route/collision validation and camera sweep, lighting, fog, raycasting, adaptive DPR, disposal |
| `src/components/worlds/neon/engine/textures.ts` | Procedural facade, signage, billboard, project-display and fx canvas textures |
| `src/components/worlds/neon/engine/city.ts` | Megacity blocks, skyline, landmark structures, project screens and their solid colliders |
| `src/components/worlds/neon/engine/street.ts` | Wet-road shader/reflections, curbs, streetlights, kiosks, raised ramp/deck and their solid colliders |
| `src/components/worlds/neon/engine/effects.ts` | Sky, rain, motes, vehicles, robots, steam, beacons and dynamic vehicle/robot colliders |
| `src/app/neon-world.css` | Scoped palette, terminals, HUD, loading, responsive and reduced-motion styles |

### Neon World verification

Verified against a production `next start` build in headless Chromium with ANGLE
Metal GPU acceleration: desktop `1440×900`, tablet `820×1100`, mobile `390×844`
(DPR 2), reduced-motion context, no-WebGL context and JavaScript-disabled HTML.
Results covered: all five districts activating, terminal panels fitting desktop
and mobile viewports, `60 fps` idle and continuous-scroll pacing on desktop,
deep-link/refresh restoration, clickable 3D project display opening the live
project, shared contact form validation + MongoDB persistence in the admin inbox,
world-selection back/forward and cleanup, Forest World quick-home regression,
reduced-motion rendering, no-WebGL fallback, no-JS content and clean console.

Walkable-route and collision verification:

- `npm run test:neon` (**18/18**): route endpoints and continuous ramp elevation
  across 4,000 samples, seven adjoining segments, deterministic forward/reverse
  mapping, circle-vs-oriented-box intersection and push-out (axis-aligned and
  rotated), vertical body slices ignoring overhead/decorative geometry, corridor
  clamp, empty-scene preflight, blocking solid detection, narrow-obstacle
  resolution and traffic clearance at every surface.
- Real generated scene preflight: **2,593** route samples across all seven segments,
  **595** static colliders (`building` 304, `structure` 96, `pillar` 13, `curb` 2,
  `railing` 88, `street-furniture` 92) and **22** dynamic colliders (13 flying
  vehicles, 6 ground vehicles, 3 service robots). Full-wrap dynamic scan of
  **2,401** simulation times reported zero corridor violations.
- Collision browser QA (**16/16**): 15 route stages including exact ramp/deck
  transitions (floor `0 → 3.2 m`), 12 fast forward/reverse jumps, 83 continuous
  slow-wheel samples, deterministic route pose on revisit, zero collision
  corrections/blocking, `60 fps` idle/mid/deck and clean console. Visual review
  of UI-hidden captures at entrance, plaza, Technology Core, core gateway,
  Innovation walkway, station approach, ramp start/mid and deck start/end; the
  raised-deck structural slab no longer overhangs the approach or clips eye height.
- Motion browser QA (**15/15**): reduced-motion desktop and mobile at 12 stages
  with fixed `1.72 m` eye height; `~15 fps` rAF-throttled rapid forward/reverse
  wheel bursts and jump sweeps; mobile `390×844` and tablet `820×1100` route poses
  across 10 stages; clean console throughout.
- Mobile/tablet regression (**17/17**): districts, project screenshots, nav links,
  terminal fit, `60 fps` pacing and the Neon contact form saving through the shared
  backend still pass on the collision-resolved build.

## Backend API

One backend serves the whole site: route handlers over JSON file stores, with zod
validation, typed error envelopes (`{ error: { code, message, details? } }`) and a
timing-safe Bearer guard on every write.

**Stores** (`data/*.json`, atomic writes + mtime-cached reads via `src/server/store.ts`):
`projects`, `articles`, `services`, `skills`, `process`, `settings`. **Services** in
`src/server/*.ts` hold the schemas and business rules.

### Endpoints

| Method | URL | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/api/projects?category=&page=&limit=` | public | `{ items, pagination }`; `category` ∈ known ids or `all` (else `400 invalid_category`), `limit` 1–50 |
| GET | `/api/projects/:slug` | public | `{ project }` or `404 not_found` |
| POST | `/api/projects` | Bearer | `201` + `location`; slug derived from title when omitted, `index` auto-assigned |
| PATCH/DELETE | `/api/projects/:slug` | Bearer | `200 { project }` / `204`; slug immutable (`400 slug_immutable`) |
| GET | `/api/articles?category=&search=&page=&limit=` | public | full-text-ish filter over title/summary/category |
| GET | `/api/articles/:slug` | public | `{ article }` |
| POST | `/api/articles` | Bearer | `201`; `publishedAt` must be `YYYY-MM-DD` |
| PATCH/DELETE | `/api/articles/:slug` | Bearer | `200` / `204` |
| GET | `/api/services` | public | `{ items, pagination }` |
| GET | `/api/services/:slug` | public | `{ service }` |
| POST | `/api/services` | Bearer | `201` |
| PATCH/DELETE | `/api/services/:slug` | Bearer | `200` / `204` |
| GET | `/api/skills` | public | `{ groups }` (map coordinates in %) |
| PUT | `/api/skills` | Bearer | whole-collection replace; accepts raw array or `{ groups }` |
| GET | `/api/process` | public | `{ steps }` |
| PUT | `/api/process` | Bearer | whole-collection replace; accepts raw array or `{ steps }` |
| GET | `/api/settings` | public | `{ settings: { avatar, aboutCapabilities } }` |
| PUT | `/api/settings` | Bearer | partial merge (e.g. `{ "avatar": "/media/x.png" }` or `null` to clear) |
| GET | `/api/media` | public | `{ items: [{ url, filename, size, contentType, uploadedAt }] }` |
| POST | `/api/media` | Bearer | multipart `file=` field; jpeg/png/webp/avif/gif/svg, ≤ 5 MB → `201 { media }` |
| DELETE | `/api/media/:file` | Bearer | `204` |
| GET | `/media/:file` | public | serves `data/media/` with `nosniff` + `CSP: sandbox` + long cache |
| GET | `/api/products` | public | sample catalog proxy in front of DummyJSON (60s in-memory cache; `?limit=` 1–20); every payload tagged `source: "dummyjson"` |
| POST | `/api/meta/test` | gated | CAPI dry-run — validates an event and echoes the request body that would be sent to Meta; `404` unless `META_TEST_MODE=1`; never contacts Meta |

Error envelope: `503 admin_disabled` (no `ADMIN_API_TOKEN`), `401 unauthorized`,
`400 invalid_json` / `invalid_category` / `slug_immutable` / `invalid_filename`,
`404 not_found`, `409 slug_exists` / `duplicate_id`, `413 file_too_large`,
`415 unsupported_media_type`, `422 validation_failed` + `details: [{ path, message }]`,
`503 storage_readonly` (upload on a read-only filesystem).

A read-only operations dashboard for the JSON store (counts, recent entries, API map, sample
catalog demo) lives at `/dashboard` (noindex).

```bash
export ADMIN_API_TOKEN=$(grep ADMIN_API_TOKEN .env.local | cut -d= -f2)

# read
curl "localhost:3000/api/projects?category=shopify"
curl "localhost:3000/api/articles?search=tracking"

# media → then attach the returned /media/… url to a record
curl -X POST localhost:3000/api/media \
  -H "authorization: Bearer $ADMIN_API_TOKEN" \
  -F "file=@screenshot.png;type=image/png"
curl -X PATCH localhost:3000/api/projects/premium-ecommerce-storefront \
  -H "authorization: Bearer $ADMIN_API_TOKEN" -H "content-type: application/json" \
  -d '{"image":"/media/screenshot-ab12cd34.png"}'
curl -X PUT localhost:3000/api/settings \
  -H "authorization: Bearer $ADMIN_API_TOKEN" -H "content-type: application/json" \
  -d '{"avatar":"/media/portrait-1a2b3c4d.png"}'
```

**How pages consume it:** server components never self-fetch their own API — during
`next build` there would be no server to call. They use the `"use cache"` accessors in
`src/server/projects-cache.ts` and `src/server/content-cache.ts`, which wrap the same
services the API exposes (`stale: 60 s`, `revalidate: 5 min`, `expire: 24 h`). So:

- API writes are visible over HTTP immediately; rendered pages pick them up within the
  5-minute revalidation window or on the next build.
- All writes (JSON stores **and** uploads into `data/media/`) need a deployment with a
  writable filesystem — a normal Node host. On read-only/serverless filesystems reads
  work, but write endpoints answer an honest `503`/error instead of pretending.
- Uploaded media is served by `src/app/media/[file]/route.ts` (not `public/`) because
  `next start` does not pick up files added to `public/` at runtime.

## Editing content

| File | Contents |
| --- | --- |
| `src/lib/site.ts` | Identity, role, location, email, phone, exact WhatsApp deep link |
| `data/projects.json` | Case studies (image field optional) |
| `data/articles.json` | Articles (cover field optional) |
| `data/services.json` | Services + deliverables |
| `data/skills.json` | Skill groups + map coordinates (`x`/`y` %) |
| `data/process.json` | Process steps |
| `data/settings.json` | `avatar` (image URL or `null`) + `aboutCapabilities` |
| `data/media/` | Uploaded images served at `/media/<file>` |
| `src/data/projects.ts` | Filter taxonomy (category ids + labels) only |
| `src/types/index.ts` | Shared types |

Edit the JSON directly (commit + redeploy) or through the API at runtime — both hit the
same files. Content rules: no invented clients, awards, testimonials, revenue numbers or
dates. `results` is `null` until real outcome numbers exist — the case-study page then
shows an honest "results not published yet" note instead of metrics, and fills them in as
soon as you send them through the API (`"results": "..."`).

**Images:** upload via `POST /api/media`, then reference the returned `/media/…` URL in
`project.image`, `article.cover` or `settings.avatar`. Fields left `null`/absent fall
back to the generated SVG artwork and portrait placeholder, so the site never shows a
broken image.

**Project screenshots:** optimised 16:10 hero crops live in `public/projects/` and are
referenced as `/projects/<slug>.png` (the full-page captures in `projectsphoto/` are the
source material). Set `liveUrl` — and optionally `githubUrl` — on the project; the Forest World
cards/case study and the 3D Vault exhibit all read the same `data/projects.json` entry.

**CV:** no PDF is hosted yet. `src/components/contact/DownloadCv.tsx` shows an honest
"request it by email" note instead of a dead link. To ship a real CV, drop the file in
`public/cv/` and swap the button for a plain `<Link href="/cv/…">`.

## Routes

```
/                     Home (hero, about, skills map, services, work, process, insights, CTA)
/about                Full bio + avatar (from settings) + values
/services             Service catalog + process (from API)
/work                 Filterable project explorer (client-side category filter)
/work/[slug]          Case-study pages (build-time prerendered, on-demand 404 for bad slugs)
/insights             Article index (from API)
/insights/[slug]      Article pages with table of contents
/contact              Contact form + direct channels + WhatsApp
/worlds               World selection screen (Forest / 3D / Neon available)
/neon                 Neon World — scroll-driven megacity journey (Forest/3D not mounted)
/admin                Private admin overview (session required)
/admin/login          Admin sign-in (public, noindex)
/admin/inbox          Admin submissions inbox (search/filter/sort/pagination/detail drawer)
/admin/archived       Archived submissions
/admin/settings       Admin account, session and connected-service status
/media/[file]         Uploaded media (runtime data/media/)
/api/projects · /api/articles · /api/services · /api/skills · /api/process · /api/settings · /api/media
/api/admin/submissions · /api/admin/submissions/[id]   Session-protected inbox APIs
/sitemap.xml · /robots.txt · /opengraph-image · not-found
```

**404 note:** `dynamicParams` is unavailable under `cacheComponents`, and streaming
`notFound()` would emit status 200 (soft 404). Both `[slug]` routes therefore export
`ensureStatic = "navigation"` — known slugs prerender at build time, unknown slugs are
generated at request time and return a real **404** status with the themed
`src/components/errors/NotFoundContent.tsx` body.

## Design & theming

- Tokens and all utilities (`.panel`, `.eyebrow`, `.btn-primary`, `.btn-ghost`,
  `.text-gradient`, `.shell`, `.anim-*`, `.sheen`, `.scroll-progress`) live in
  `src/app/globals.css`.
- Dark is the default. `src/app/layout.tsx` runs an inline script before paint that reads
  `localStorage.theme` (or system preference) into `html[data-theme]`; light overrides are
  in the `[data-theme="light"]` block. Toggle: `src/components/layout/ThemeToggle.tsx`
  (`useSyncExternalStore` — no state sync inside effects) — switching themes plays a
  View Transitions cross-fade (`::view-transition-*` in `globals.css`) where supported.
- **Light mood = living daylight:** the light theme has its own atmosphere — a breathing
  sun bloom (`.scene-sun`), warm sun shafts (`.anim-beam` re-keyed by day), golden pollen
  particles instead of bioluminescent spores, sunrise sky washes, and landscape art that
  stays saturated instead of washed out. All of it fades smoothly when the theme toggles
  (`.scene-art` transitions).
- Scene artwork: `src/components/environment/` — `Scene` composes `Parallax`, `Particles`,
  `MistLayer`, `LightRays`, `FloatingMountains`, `AlienFlora`; variants `arrival` (home),
  `quiet` (404/lighter pages), `gateway` (contact). Light theme swaps sky/aurora via CSS
  custom properties.

## Animation & reduced motion

- Client entrance/layout animation uses `motion/react`; scroll-linked effects use a tiny
  rAF-throttled `Parallax` layer.
- Scroll-triggered entrances are centralised in `src/components/animations/Reveal.tsx`
  (`Reveal`, `Stagger`, `StaggerItem`) and used across all sections.
- A shimmering reading-progress hairline (`src/components/animations/ScrollProgress.tsx`)
  sits above the navbar; headings shimmer (`.text-gradient`), CTA buttons and cards sweep
  a light glint on hover (`.sheen`), and small badges gently bob (`.anim-bob`).
- **Game-feel layer** (`src/components/game/`, `src/lib/game.ts`):
  - `SparkBurst` — arcade hit-sparks fly off links/buttons on press
  - `DialogueTicker` — RPG-style status box under the hero types rotating flavour lines
  - `CountUp` — stats count up like XP when they scroll into view
  - `AchievementToast` — "Achievement unlocked" popups (footer reached, theme switched,
    and a Konami-code easter egg); each shown once via `localStorage`, `aria-live="polite"`
  - `CursorWisp` — a trailing glow orb that swells over interactive targets (fine
    pointers only, native cursor kept intact)
  - `Reveal`/`Stagger` entrances use spring physics for a bouncy, game-menu pop
- `prefers-reduced-motion` is honored everywhere: `src/lib/hooks.ts`
  (`useReducedMotion`, `useMediaQuery`) disables parallax, layout animation, and non-essential
  transitions; CSS ambient loops are gated in `globals.css` (shimmer, sheen, sun-bloom,
  sparks, wisp, caret). Game effects are decorative-only: no sparks, no wisp, a static
  dialogue line, static counters, and `ThemeToggle` skips `startViewTransition`.
- Purely decorative motion classes (`.anim-drift`, `.anim-float`, `.anim-pulse`,
  `.anim-beam`) are CSS-only and low-cost.
- **The Forgotten Jungle — Living Forest journey (quick mode, `/`)**: the quick
  home page is a continuous, real-time **Three.js WebGL2 forest** behind seven
  server-rendered chapters. `src/components/jungle/JungleJourney.tsx` owns the
  GSAP + ScrollTrigger chapter → camera-station mapping, pointer/tap forwarding
  and the HUD/ambience/inscription portals; `src/components/jungle/world3d/`
  holds the world (`JungleWorld.ts` orchestrator, `environment.ts`, `forest.ts`,
  `water.ts`, `life.ts`, `guardian.ts`, `shaders.ts`, `config.ts`); `world.ts`
  remains the single world controller (wind clock, event schedule, pointer);
  `forestScenes.ts` defines the seven chapters; `audio.ts` +
  `AmbienceControls.tsx` provide the ambience (official YouTube film audio with a
  Web Audio synthesiser fallback); `InscriptionHotspot.tsx`,
  `GuardianCue.tsx`, `JourneyHud.tsx` and `SanctuaryDirectory.tsx` are HTML
  overlays; `src/app/jungle-journey.css` styles the fixed canvas and the
  forest-glass content panels.
  The portfolio content is grouped into seven chapters — **The Forgotten
  Entrance** (Hero), **The Explorer's Clearing** (About), **The Ancient Archive**
  (Skills + Guardian cue + inscription), **The Hidden Workshop** (Services),
  **The Waterfall Crossing** (Work), **The Explorer's Journal** (Process +
  Insights) and **The Portfolio Sanctuary** (Final CTA + directory of every
  portfolio room). Copy, links, section ids, routes, API and the separate 3D
  Explore world are unchanged.
  - **One continuous world:** a single fixed canvas and perspective camera travel
    along one trail of seven stations. Chapters hold their station with a slight
    push-in while reading, then ease to the next station as the chapter ends;
    the camera damping makes slow and fast scrolls read as one continuous move.
    The seven content panels are self-contained near-opaque forest-glass cards
    above the canvas, so adjacent chapter content can never leak into the active
    scene; each panel alternates left/right (Sanctuary centered with an open
    gateway frame above).
  - **Depth & lighting:** procedural tapered trunk meshes with buttress fins and
    branched crowns, instanced canopy/fern/bush cards with wind sway, Poly Haven
    CC0 GLTF plants/rocks/roots/logs, reassembled CC0 modular-fort ruins (archive
    facade, workshop slab, lantern gateway) and brass lanterns with emissive
    flames + warm point lights; ACES tone mapping, PCF shadow mapping from a warm
    sun following the chapter focus, hemisphere fill, HDRI PMREM environment,
    exponential haze, sky dome, light shafts, dust motes and drifting leaves.
  - **Waterfall:** four independently scrolling waterfall ribbons with foam/edge
    noise over a PBR-displaced cliff, a lip spray sheet, a pool/stream shader with
    ripples, reflections, impact plumes and foam rings, mist sprites and GPU
    ballistic spray points, reacting to `mist-surge` / `water-spirit` events.
  - **Alive environment:** butterflies (17/7), seven distant bird flocks,
    fireflies, drifting leaves, a kingfisher that perches and glides between
    logs, two `street_rat` GLB creatures, wind-gust wave driving all foliage, and
    the Forest Guardian — a licensed photographic stag cut-out integrated as a
    lit 2.5D billboard with breathing, pointer head-tracking, a slow bow,
    acknowledgement rim pulse, ground contact shadow and tap/cue acknowledgement.
  - **Audio (Forest World only):** the bottom-left dock has a sound toggle (on by
    default; one click mutes/unmutes) and volume slider, session-persisted.
    It plays *Forest Sounds | Woodland Ambience, Bird Song* by **The Guild of
    Ambience** (`xNN7iTA57jM`) through the **official YouTube IFrame player**
    (never downloaded or re-hosted). Browsers block audible autoplay, so the
    sound starts automatically on the visitor's first tap/key press anywhere
    outside the dock or when they unmute it; the player is kept clipped
    off-screen. If YouTube is blocked, offline or the embed errors, the
    existing 100 % Web Audio synthesiser (wind, leaves, forest bed, waterfall,
    lantern fire, quiet original pad, birds, splashes, chimes — scene-mixed for
    the seven chapters) fades in automatically as the fallback. The player and
    its host are paused/removed when Forest World unmounts, the light theme is
    active, or the visitor switches to the 3D Explore world — Explore keeps its
    own separate soundscape.
  - **Performance/accessibility:** one render loop (rAF, paused for hidden tabs
    and reduced motion), DPR cap (1.25 phones / 1.5 desktop) with adaptive
    resolution step-down, no post-processing passes or backdrop filters over the
    canvas, instanced vegetation, lightweight HTML panels with all text in the
    server DOM, `prefers-reduced-motion` renders one still frame per station with
    no camera glides or loops, light theme skips WebGL entirely and restores the
    normal paper portfolio, and phone/tablet layouts stack an open scene frame
    above each chapter panel. Production polish: 24 m Z-chunk distance/frustum
    culling tied to live fog density (the sky horizon blends into the fog colour
    so culling is invisible), unified wind shader programs (79 → 50), throttled
    shadow-pass refresh (every frame while gliding, 1/2–1/3 rate at rest), an
    idle GPU pre-warm pass (`compileAsync` + one unculled frame) so scrolling
    never compiles/uploads lazily, optimised CC0 assets
    (`scripts/forest-3d/optimize_assets.py`: 43 MB → 23.5 MB environment payload),
    and the end-of-scroll footer is opaque so the fixed canvas never shows
    through. See `scripts/living-forest/reviews/QA.md` for before/after numbers.
    Assets and licences are catalogued in `ASSETS.md`; the asset pipeline lives in
    `scripts/forest-3d/` and `scripts/living-forest/`. Explore (3D), light theme
    and every other quick-mode route keep their existing behaviour.

## Accessibility & SEO

- Skip link, landmark structure (header/nav/main/footer), visible focus styles, focus
  trapping + `Escape` in the mobile menu, `aria-pressed` filter buttons, labelled fields
  with `aria-invalid`/`aria-describedby`, focus management after form submit.
- Per-page `generateMetadata`, sitemap, robots, `ImageResponse` OG image, `Person` JSON-LD
  in the root layout.
- `public/` contains no leftover scaffold assets; favicon is `src/app/favicon.ico`.

## Performance notes

- Cache Components + Partial Prefetching: static shell prerendered at build, so the app
  "just runs" with `next start` and unknown slugs resolve correctly (see 404 note).
- The footer copyright year is computed in a `"use cache"` function
  (`src/components/layout/Footer.tsx`) — a bare `new Date()` would break prerendering.
- `next/image` handles `/media/…` uploads (local SVGs allowed with the docs-recommended
  CSP in `next.config.ts`, which also hardens `/media/*` responses).

## Deploy

Two deployment shapes are supported:

- **Vercel (recommended for the portfolio + admin dashboard):** set `MONGODB_URI`,
  `MONGODB_DB`, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` (or provision `admin_users`), and
  `NEXT_PUBLIC_SITE_URL`; optionally set `RESEND_API_KEY` / `CONTACT_*`. Contact
  submissions and admin data persist in MongoDB across deploys. See
  [Vercel deployment](#vercel-deployment) for the full checklist. The JSON content
  stores in `data/` remain readable, but runtime content writes (`/api/projects`, media
  uploads, etc.) need a writable filesystem and answer honestly rather than pretending.
- **Writable Node host** (Railway, Fly.io, Render, a VPS/Docker, `next start`): all JSON
  content writes and media uploads work at runtime, in addition to the MongoDB-backed
  contact form and admin dashboard. Set the same environment variables (at minimum
  `NEXT_PUBLIC_SITE_URL`; add `MONGODB_URI`, `ADMIN_PASSWORD_HASH`, optional
  `RESEND_API_KEY`/`CONTACT_*` and `ADMIN_API_TOKEN`).
- Without `ADMIN_API_TOKEN` the content API is read-only (503 on writes).
- Admin pages and APIs always send `no-store`; never put secrets in `NEXT_PUBLIC_*`
  variables or commit `.env.local`.
- Keep `data/` (content stores) in version control — it is the content source of truth.
