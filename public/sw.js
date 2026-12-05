// Astra service worker: makes the game playable offline after the first visit.
//
// - Built files under assets/ have content hashes in their names, so they are cached
//   forever (cache-first).
// - The page itself and everything else is network-first, so a new deploy is picked up
//   as soon as the player is online, with the cached copy as the offline fallback.
//
// Bump CACHE when changing this strategy.
const CACHE = "astra-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(["./", "manifest.webmanifest", "icon-192.png", "icon-512.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const hashed = url.pathname.includes("/assets/");
  event.respondWith(
    hashed
      ? caches.match(req).then((hit) => hit || fetchAndCache(req))
      : fetchAndCache(req).catch(() => caches.match(req).then((hit) => hit || caches.match("./"))),
  );
});

function fetchAndCache(req) {
  return fetch(req).then((res) => {
    if (res.ok && res.type === "basic") {
      const copy = res.clone();
      caches.open(CACHE).then((cache) => cache.put(req, copy));
    }
    return res;
  });
}
