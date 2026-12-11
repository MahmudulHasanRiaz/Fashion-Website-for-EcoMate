/* PWA service worker v2: static assets only. Never cache private/API/
 * checkout/admin HTML or data. Bump VERSION to invalidate old caches. */
const VERSION = "v3"; // v3: evict old demo placeholder SVGs (baked-in product-name text)
const STATIC_CACHE = `store-static-${VERSION}`;
const OFFLINE_URL = "/offline.html";
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(STATIC_CACHE).then((c) => c.add(OFFLINE_URL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== STATIC_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  const p = url.pathname;
  // Private/dynamic surfaces: network only, never cached.
  if (p.startsWith("/api") || p.startsWith("/admin") || p.startsWith("/checkout") ||
      p.startsWith("/account") || p.startsWith("/order") || p.startsWith("/setup") ||
      p.startsWith("/bridge")) return;
  // Hashed build assets + uploaded media: stale-while-revalidate, ok only.
  if (p.startsWith("/_next/static") || p.startsWith("/uploads") || p.startsWith("/demo")) {
    e.respondWith(
      caches.open(STATIC_CACHE).then(async (cache) => {
        const hit = await cache.match(e.request);
        const network = fetch(e.request).then((res) => {
          if (res.ok) cache.put(e.request, res.clone());
          return res;
        }).catch(() => hit);
        return hit || network;
      }),
    );
    return;
  }
  // Page navigations: network first (fresh prices/stock), offline page
  // only when the network is unreachable. HTML itself is never cached.
  if (e.request.mode === "navigate") {
    e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE_URL)));
  }
});
