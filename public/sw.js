/* NEBULA public asset cache.
   Only same-origin static files and public imagery are stored. Pages, API
   mutations, form submissions and anything user-specific are never cached. */
const VERSION = "2026-12-03-1";
const STATIC_CACHE = `nebula-static-${VERSION}`;
const MEDIA_CACHE = `nebula-media-${VERSION}`;
const CURRENT = new Set([STATIC_CACHE, MEDIA_CACHE]);

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("nebula-") && !CURRENT.has(key)).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

function isPublicMedia(url) {
  if (url.pathname.startsWith("/projects/")) return true;
  if (url.pathname.startsWith("/media/")) return true;
  // Next's image optimiser is how project covers actually reach the browser.
  if (url.pathname === "/_next/image") return true;
  return /\.(?:avif|gif|jpe?g|png|svg|webp|woff2?)$/i.test(url.pathname);
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

async function staleWhileRevalidate(request, cacheName, event) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then(async (response) => {
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);
  if (cached) {
    event.waitUntil(network);
    return cached;
  }
  return (await network) ?? Response.error();
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Immutable, hashed build output: safe to serve immediately and refresh
  // only when the filename changes after a deploy.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  // Quick-mode art plates are versioned by filename and never edited in
  // place: serve them from cache without a background revalidation on every
  // visit, which also keeps scrolling free of competing image requests.
  if (url.pathname.startsWith("/environment/")) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  // Public imagery (project covers, uploaded media, sky texture). Stale
  // while revalidate keeps repeat visits instant without pinning edits.
  if (isPublicMedia(url)) {
    event.respondWith(staleWhileRevalidate(request, MEDIA_CACHE, event));
  }
});