// Service worker template (issue #7): the build fills in PRECACHE, every
// file of the built site, and VERSION, a hash of their contents (see the
// service-worker plugin in vite.config.js). Classic script, not a module,
// so every browser that installs the app can run it.
//
// Each release precaches into its own cache. A new release waits until the
// app is closed everywhere, then takes over and removes older caches, so a
// Game in progress never has its code swapped underneath it.

const PRECACHE = __PRECACHE__;
const PREFIX = 'bowling-score-sheet-';
const CACHE = PREFIX + __VERSION__;

// Paths are relative to the scope, so the app works at a GitHub Pages
// project subpath as well as at the root of an S3 bucket.
const scoped = (path) => new URL(path, self.registration.scope).href;

// Browsers refuse a redirected response as the answer to a navigation, so
// keep a copy without the redirect (e.g. if a host rewrites to index.html).
async function unredirected(response) {
  const { status, statusText, headers } = response;
  return new Response(await response.blob(), { status, statusText, headers });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      // A retried install of this release may find its cache already live.
      const existed = (await caches.keys()).includes(CACHE);
      const cache = await caches.open(CACHE);
      try {
        await Promise.all(
          PRECACHE.map(async (path) => {
            // Bypass the HTTP cache: a stale index.html would name another release's assets.
            const response = await fetch(new Request(scoped(path), { cache: 'reload' }));
            if (!response.ok) throw new Error(`Could not precache ${path}: HTTP ${response.status}`);
            await cache.put(scoped(path), response.redirected ? await unredirected(response) : response);
          }),
        );
      } catch (error) {
        if (!existed) await caches.delete(CACHE);
        throw error;
      }
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)));
      // Control the page that installed the first release, so it works offline without a reload.
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  // A single-page app: every navigation opens index.html.
  const key = request.mode === 'navigate' ? scoped('index.html') : request.url;
  event.respondWith(
    (async () => {
      const cached = await (await caches.open(CACHE)).match(key);
      return cached ?? fetch(request);
    })(),
  );
});
