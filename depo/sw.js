const cacheName = "depo-teslim-cache-v5";
const assets = [
  "./",
  "index.html",
  "styles.css?v=5",
  "staff-data.js?v=5",
  "product-data.js?v=5",
  "app.js?v=5",
  "manifest.json?v=5",
  "icon.svg",
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(assets)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== cacheName).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request)));
});
