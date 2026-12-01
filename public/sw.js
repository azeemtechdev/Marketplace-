// Small service worker. Its only job: when the phone has no connection,
// show a friendly "You are offline" page instead of the browser's error.
// It does not keep copies of pages or data, so nothing can go stale.
const CACHE = "offline-v1";
const OFFLINE_PAGE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.add(new Request(OFFLINE_PAGE, { cache: "reload" }))),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return; // only whole-page loads
  event.respondWith(fetch(event.request).catch(() => caches.match(OFFLINE_PAGE)));
});
