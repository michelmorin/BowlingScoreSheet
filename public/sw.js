// Retires the offline service worker (issue #7, removed in issue #29).
//
// Browsers that installed it keep serving the cached app until the worker
// at this URL changes, so this replacement stays deployed for a while: it
// takes over at once, deletes the old caches, unregisters itself and
// reloads open pages so they load the current release from the network.
// It has no fetch handler, so it never serves anything itself.
//
// Copied to dist/ as is from public/. Classic script, not a module.

const OLD_CACHE_PREFIX = 'bowling-score-sheet-';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name.startsWith(OLD_CACHE_PREFIX)).map((name) => caches.delete(name)));
      await self.clients.claim();
      const pages = await self.clients.matchAll({ type: 'window' });
      await self.registration.unregister();
      await Promise.all(
        pages.map(async (page) => {
          // The old worker's precache fetches also left the old index.html in
          // the HTTP cache, and a plain navigation could reopen it there.
          await fetch(page.url, { cache: 'reload' }).catch(() => {});
          await page.navigate(page.url);
        }),
      );
    })(),
  );
});
