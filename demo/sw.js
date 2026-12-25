// Najpierw sieć, żeby nowa wersja strony była widoczna od razu. Kopia tylko bez internetu.
const CACHE = 'gymhabit-demo-1';
const FILES = ['./', 'app.js', 'data.js', 'app.css', 'icons.svg', 'manifest.webmanifest', '../img/znak.svg', '../img/ikona-180.png', '../img/ikona-512.png'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((response) => {
        if (response.ok) { const copy = response.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy))); }
        return response;
      })
      .catch(async () => (await caches.match(e.request, { ignoreSearch: true })) ?? Response.error()),
  );
});
