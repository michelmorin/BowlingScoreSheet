// Issue #29: offline support (issue #7) was removed. Browsers that installed
// the old service worker check dist/sw.js for updates; the replacement must
// clear the old caches, unregister itself and reload open pages.
// Runs the built sw.js in a VM with in-memory caches and fake clients.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { build } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const SCOPE = 'https://lane.example/bowling/';
let outDir;

before(async () => {
  outDir = mkdtempSync(join(tmpdir(), 'bss-retire-'));
  await build({ root, logLevel: 'error', build: { outDir, emptyOutDir: true } });
});

after(() => rmSync(outDir, { recursive: true, force: true }));

// A browser-ish service worker global holding `cacheNames`, with open
// windows at `pages`. Records what the worker does to them.
function serviceWorker(cacheNames, pages) {
  const cacheStorage = new Set(cacheNames);
  const listeners = {};
  // `network` lists fetches and navigations in order, as "fetch <url> <cache mode>" or "navigate <url>".
  const log = { skippedWaiting: false, claimed: false, unregistered: false, navigated: [], network: [] };

  const caches = {
    keys: async () => [...cacheStorage],
    delete: async (name) => cacheStorage.delete(name),
  };
  async function fetch(input, init) {
    const request = new Request(input, init);
    log.network.push(`fetch ${request.url} ${request.cache}`);
    return new Response('', { status: 200 });
  }
  const windows = pages.map((url) => ({
    url,
    navigate: async (to) => {
      log.navigated.push(to);
      log.network.push(`navigate ${to}`);
    },
  }));
  const self = {
    registration: {
      scope: SCOPE,
      unregister: async () => {
        log.unregistered = true;
        return true;
      },
    },
    clients: {
      claim: async () => {
        log.claimed = true;
      },
      matchAll: async ({ type } = {}) => (type === 'window' ? windows : []),
    },
    skipWaiting: async () => {
      log.skippedWaiting = true;
    },
    addEventListener: (type, fn) => (listeners[type] ??= []).push(fn),
  };
  self.self = self;
  vm.runInContext(readFileSync(join(outDir, 'sw.js'), 'utf8'), vm.createContext({ self, caches, fetch, Request, Response, URL, Promise, console }));

  async function extendable(type) {
    const waits = [];
    for (const fn of listeners[type] ?? []) fn({ waitUntil: (p) => waits.push(p) });
    await Promise.all(waits);
  }

  return { log, listeners, caches: cacheStorage, install: () => extendable('install'), activate: () => extendable('activate') };
}

test('the replacement worker takes over at once instead of waiting for the app to close', async () => {
  const sw = serviceWorker([], []);
  await sw.install();
  assert.equal(sw.log.skippedWaiting, true);
});

test('activating clears the old app caches and leaves other caches alone', async () => {
  const sw = serviceWorker(['bowling-score-sheet-0123456789abcdef', 'bowling-score-sheet-fedcba9876543210', 'someone-elses-cache'], []);
  await sw.install();
  await sw.activate();
  assert.deepEqual([...sw.caches], ['someone-elses-cache']);
});

test('activating unregisters the worker and reloads every open page', async () => {
  const pages = [SCOPE, `${SCOPE}?source=pwa`];
  const sw = serviceWorker(['bowling-score-sheet-0123456789abcdef'], pages);
  await sw.install();
  await sw.activate();
  assert.equal(sw.log.unregistered, true);
  assert.deepEqual(sw.log.navigated, pages);
});

// The old worker fetched with cache: 'reload', which also stored the old
// release's index.html in the HTTP cache; a plain navigation could reopen it.
test('each page is refetched past the HTTP cache before it is reloaded', async () => {
  const pages = [SCOPE, `${SCOPE}?source=pwa`];
  const sw = serviceWorker(['bowling-score-sheet-0123456789abcdef'], pages);
  await sw.install();
  await sw.activate();
  for (const page of pages) {
    const fetched = sw.log.network.indexOf(`fetch ${page} reload`);
    assert.ok(fetched >= 0, `${page} is refetched with cache: 'reload'`);
    assert.ok(fetched < sw.log.network.indexOf(`navigate ${page}`), `${page} is refetched before it is reloaded`);
  }
});

test('the replacement worker never answers requests, so the network serves the app', () => {
  const sw = serviceWorker([], []);
  assert.equal(sw.listeners.fetch, undefined);
});
