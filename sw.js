/* Service worker: makes the app work offline.
 *
 * Strategy
 * - On install: save the app shell, every course listed in courses/index.json
 *   and every figure those courses use (courses/figures).
 * - Pages and JSON (courses): network first, so new content shows up when
 *   you're online; falls back to the saved copy when offline.
 * - Everything else (CSS, JS, fonts, icons): served from the saved copy
 *   instantly, then quietly refreshed in the background.
 *
 * You don't need to bump a version number when you add a course.
 */
const CACHE = "study-v12";
const SHELL = [
  "./",
  "index.html",
  "styles.css",
  "app.js",
  "manifest.webmanifest",
  "fonts/outfit.woff2",
  "fonts/inter.woff2",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-512.png",
  "icons/apple-touch-icon.png",
  "icons/favicon.png",
  "courses/index.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(SHELL);
      try {
        const res = await fetch("courses/index.json", { cache: "no-cache" });
        const index = await res.json();
        const files = Array.isArray(index) ? index : index.courses || [];
        await cache.addAll(files.map((f) => "courses/" + f));
        // Figures used by any course, so they work offline too. One missing file
        // shouldn't stop the rest, so each is saved on its own.
        const figs = new Set();
        for (const f of files) {
          const c = await (await cache.match("courses/" + f)).json();
          (c.levels || []).forEach((l) => (l.steps || []).forEach((s) => {
            const name = s && typeof s.figure === "string" ? s.figure.split(/[\\/]/).pop().trim() : "";
            if (name) figs.add("courses/figures/" + encodeURIComponent(name));
          }));
        }
        await Promise.all([...figs].map((u) => cache.add(u).catch(() => {})));
      } catch (e) {
        /* courses will be cached the first time they load */
      }
      self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  const isPage = req.mode === "navigate";
  const isJson = url.pathname.endsWith(".json");

  if (isPage || isJson) {
    event.respondWith(networkFirst(req, isPage));
  } else {
    event.respondWith(staleWhileRevalidate(req, event));
  }
});

async function networkFirst(req, isPage) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req, { cache: "no-cache" });
    if (res.ok) cache.put(stripQuery(req), res.clone());
    return res;
  } catch (e) {
    const hit = await cache.match(stripQuery(req), { ignoreSearch: true });
    if (hit) return hit;
    if (isPage) return (await cache.match("index.html")) || Response.error();
    return Response.error();
  }
}

async function staleWhileRevalidate(req, event) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, { ignoreSearch: true });
  const refresh = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => null);
  if (hit) {
    event.waitUntil(refresh);
    return hit;
  }
  return (await refresh) || Response.error();
}

function stripQuery(req) {
  const u = new URL(req.url);
  u.search = "";
  return u.toString();
}
