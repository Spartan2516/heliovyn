// Offline support. scripts/build-sw.mjs fills in the version and the file list for each build.
const VERSION = '__VERSION__';
const FILES = ['__FILES__'];
const PREFIX = 'heliovyn-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // "reload" skips the browser's own cache, so a new version never mixes in old files.
      .then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      const old = names.filter((name) => name.startsWith(PREFIX) && name !== CACHE);
      // Keep the version before this one, because pages that are still open may need its files.
      await Promise.all(old.slice(0, -1).map((name) => caches.delete(name)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  if (request.mode === 'navigate') {
    // Take the newest page when online, and the stored one otherwise.
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE);
        return (await cache.match('./', { ignoreVary: true })) ?? Response.error();
      }),
    );
    return;
  }
  // Every stored file has one version, so a server's Vary header must not hide it.
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then((found) => found ?? fetch(request)),
  );
});
