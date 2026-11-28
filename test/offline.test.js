// Issue #7: the built service worker makes the app work offline at the lane.
// Runs dist/sw.js in a VM with in-memory caches and a fake network that
// serves dist/ at a GitHub Pages-style subpath.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { build } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const SCOPE = 'https://lane.example/bowling/';

// Build the site; `marker` is appended to the JS bundle to simulate a new release.
async function buildSite(marker = '') {
  const outDir = mkdtempSync(join(tmpdir(), 'bss-offline-'));
  await build({
    root,
    logLevel: 'error',
    build: { outDir, emptyOutDir: true },
    plugins: marker ? [{ name: 'release-marker', renderChunk: (code) => `${code}\nglobalThis.release = ${JSON.stringify(marker)};\n` }] : [],
  });
  return outDir;
}

const builtFiles = (dir) =>
  readdirSync(dir, { recursive: true })
    .filter((f) => statSync(join(dir, f)).isFile())
    .map((f) => f.split('\\').join('/'))
    .sort();

// A browser-ish service worker global with in-memory CacheStorage and a
// network that serves `dir` under SCOPE while `online`.
function serviceWorker(dir, cacheStorage = new Map()) {
  const net = { online: true, requests: [] };
  const listeners = {};
  let skippedWaiting = false;

  async function fetch(input, init) {
    // A fetch event's request (a plain object here) passed straight back to fetch().
    const request = input instanceof Request || typeof input === 'string' ? new Request(input, init) : new Request(input.url, { method: input.method });
    net.requests.push(request);
    if (!net.online) throw new TypeError('Failed to fetch');
    const path = new URL(request.url).pathname;
    if (!path.startsWith(new URL(SCOPE).pathname)) return new Response('', { status: 404 });
    const file = path.slice(new URL(SCOPE).pathname.length) || 'index.html';
    try {
      return new Response(readFileSync(join(dir, file)), { status: 200 });
    } catch {
      return new Response('', { status: 404 });
    }
  }

  const keyOf = (request) => (typeof request === 'string' ? new URL(request, SCOPE).href : request.url);
  const openCache = (name) => {
    if (!cacheStorage.has(name)) cacheStorage.set(name, new Map());
    const entries = cacheStorage.get(name);
    return {
      async put(request, response) {
        entries.set(keyOf(request), await response.arrayBuffer());
      },
      async match(request, { ignoreSearch } = {}) {
        let key = keyOf(request);
        if (ignoreSearch) key = key.split('?')[0];
        return entries.has(key) ? new Response(entries.get(key)) : undefined;
      },
    };
  };
  const caches = {
    open: async (name) => openCache(name),
    keys: async () => [...cacheStorage.keys()],
    delete: async (name) => cacheStorage.delete(name),
    async match(request, options) {
      for (const name of cacheStorage.keys()) {
        const hit = await openCache(name).match(request, options);
        if (hit) return hit;
      }
      return undefined;
    },
  };

  const self = {
    location: new URL('sw.js', SCOPE),
    registration: { scope: SCOPE },
    clients: { claim: async () => {} },
    skipWaiting: async () => {
      skippedWaiting = true;
    },
    addEventListener: (type, fn) => (listeners[type] ??= []).push(fn),
  };
  const context = vm.createContext({ self, caches, fetch, Request, Response, URL, Promise, console });
  self.self = self;
  vm.runInContext(readFileSync(join(dir, 'sw.js'), 'utf8'), context);

  // Dispatch an extendable event; resolves once every waitUntil settles.
  async function extendable(type) {
    const waits = [];
    for (const fn of listeners[type] ?? []) fn({ waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
  }

  // Dispatch a fetch event; resolves to the response the worker chose,
  // or to what the browser would fetch itself if the worker passed.
  async function request(url, { mode = 'no-cors', method = 'GET' } = {}) {
    const req = { url: new URL(url, SCOPE).href, mode, method };
    let answer;
    for (const fn of listeners.fetch ?? []) fn({ request: req, respondWith: (p) => (answer = p) });
    return answer ? await answer : fetch(req);
  }

  return {
    net,
    caches: cacheStorage,
    install: () => extendable('install'),
    activate: () => extendable('activate'),
    request,
    get skippedWaiting() {
      return skippedWaiting;
    },
  };
}

let release1;
let release2;

before(async () => {
  release1 = await buildSite();
  release2 = await buildSite('release 2');
});

after(() => {
  for (const dir of [release1, release2]) rmSync(dir, { recursive: true, force: true });
});

test('installing precaches every built file, bypassing the HTTP cache', async () => {
  const sw = serviceWorker(release1);
  await sw.install();

  const fetched = sw.net.requests.map((r) => new URL(r.url).pathname.slice('/bowling/'.length) || 'index.html');
  const expected = builtFiles(release1).filter((f) => f !== 'sw.js');
  assert.deepEqual([...new Set(fetched)].sort(), expected);
  assert.ok(
    sw.net.requests.every((r) => r.cache === 'reload'),
    'a stale index.html from the HTTP cache would point at the wrong assets',
  );
});

test('once installed, the whole app is served offline', async () => {
  const sw = serviceWorker(release1);
  await sw.install();
  await sw.activate();
  sw.net.online = false;

  const indexHtml = readFileSync(join(release1, 'index.html'), 'utf8');
  for (const url of [SCOPE, `${SCOPE}index.html`, `${SCOPE}?source=pwa`]) {
    const response = await sw.request(url, { mode: 'navigate' });
    assert.equal(await response.text(), indexHtml, `${url} opens the app offline`);
  }
  for (const file of builtFiles(release1).filter((f) => f !== 'sw.js' && f !== 'index.html')) {
    const response = await sw.request(`${SCOPE}${file}`);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), readFileSync(join(release1, file)), `${file} offline`);
  }
});

test('a new release installs into its own cache and, once active, removes the old one', async () => {
  const cacheStorage = new Map([['someone-elses-cache', new Map()]]);
  const first = serviceWorker(release1, cacheStorage);
  await first.install();
  await first.activate();
  const firstCaches = [...cacheStorage.keys()];

  const second = serviceWorker(release2, cacheStorage);
  await second.install();
  assert.equal(second.skippedWaiting, false, 'the new release waits for the next launch');
  assert.equal(cacheStorage.size, firstCaches.length + 1, 'the new release has its own cache');

  await second.activate();
  assert.deepEqual([...cacheStorage.keys()].filter((name) => firstCaches.includes(name)), ['someone-elses-cache']);

  second.net.online = false;
  const js = builtFiles(release2).find((f) => f.endsWith('.js') && f !== 'sw.js');
  const response = await second.request(`${SCOPE}${js}`);
  assert.match(await response.text(), /release 2/);
});

test('requests outside the app go to the network', async () => {
  const sw = serviceWorker(release1);
  await sw.install();
  await sw.activate();
  sw.net.requests.length = 0;

  await sw.request('https://elsewhere.example/thing.js');
  await sw.request(`${SCOPE}index.html`, { method: 'POST' });
  assert.deepEqual(
    sw.net.requests.map((r) => `${r.method} ${r.url}`),
    ['GET https://elsewhere.example/thing.js', `POST ${SCOPE}index.html`],
  );
});
