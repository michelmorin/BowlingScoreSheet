// Checks the production build in dist/ against issue #1 / ADR-0002:
// a strict Content-Security-Policy and no external requests.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
let outDir;

before(() => {
  outDir = mkdtempSync(join(tmpdir(), 'bss-build-'));
  execFileSync(
    process.execPath,
    [join(root, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', outDir, '--emptyOutDir', '--logLevel', 'error'],
    { cwd: root, stdio: 'pipe' },
  );
});

after(() => rmSync(outDir, { recursive: true, force: true }));

function cspDirectives(html) {
  const match = html.match(/<meta\s+http-equiv="Content-Security-Policy"\s+content="([^"]+)"/i);
  assert.ok(match, 'index.html has a Content-Security-Policy meta tag');
  // Attribute values may be entity-encoded; the browser decodes them.
  const policy = match[1].replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  return Object.fromEntries(
    policy
      .split(';')
      .map((d) => d.trim().split(/\s+/))
      .filter(([name]) => name)
      .map(([name, ...sources]) => [name, sources]),
  );
}

test('built index.html carries a strict Content-Security-Policy', () => {
  const csp = cspDirectives(readFileSync(join(outDir, 'index.html'), 'utf8'));

  assert.deepEqual(csp['default-src'], ["'none'"]);
  assert.deepEqual(csp['script-src'], ["'self'"]);
  assert.deepEqual(csp['style-src'], ["'self'"]);
  assert.deepEqual(csp['object-src'], ["'none'"]);
  assert.deepEqual(csp['base-uri'], ["'none'"]);
  assert.equal(csp['worker-src'], undefined, 'no service worker is registered since issue #29');
  for (const [name, sources] of Object.entries(csp)) {
    for (const forbiddenSource of ["'unsafe-inline'", "'unsafe-eval'", '*', 'http:', 'https:', 'data:']) {
      assert.ok(!sources.includes(forbiddenSource), `${name} must not allow ${forbiddenSource}`);
    }
  }
});

// XML namespace identifiers (e.g. for inline SVG) look like URLs but are never fetched.
const NAMESPACE_URI = /^https?:\/\/www\.w3\.org\//;

test('built site references no external URLs', () => {
  const textFiles = readdirSync(outDir, { recursive: true }).filter((f) => /\.(html|js|css|svg|json|webmanifest)$/.test(f));
  assert.ok(textFiles.length > 0, 'build produced text assets');

  const external = textFiles.flatMap((file) =>
    (readFileSync(join(outDir, file), 'utf8').match(/(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}[^\s"'`)<>]*/gi) ?? [])
      .filter((url) => !NAMESPACE_URI.test(url))
      .map((url) => `${file}: ${url}`),
  );
  assert.deepEqual(external, []);
});

// Issue #29: offline support was removed, so the app no longer registers
// a service worker (dist/sw.js only retires the old one).
test('built app does not register a service worker', () => {
  const scripts = readdirSync(outDir, { recursive: true }).filter((f) => f.endsWith('.js') && f !== 'sw.js');
  assert.ok(scripts.length > 0, 'build produced scripts');
  for (const file of scripts) {
    assert.doesNotMatch(readFileSync(join(outDir, file), 'utf8'), /serviceWorker/, `${file} registers no service worker`);
  }
});

// Issue #7, kept by issue #29: the manifest still lets the app be added to
// the home screen, without offline support.

// Width and height from a PNG's IHDR chunk.
function pngSize(file) {
  const bytes = readFileSync(file);
  assert.equal(bytes.toString('latin1', 1, 4), 'PNG', `${file} is a PNG`);
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

test('built site has a web app manifest that installs at any subpath', () => {
  const html = readFileSync(join(outDir, 'index.html'), 'utf8');
  const href = html.match(/<link\s+rel="manifest"\s+href="([^"]+)"/i)?.[1];
  assert.equal(href, './manifest.webmanifest', 'index.html links the manifest by a relative URL');
  assert.deepEqual(cspDirectives(html)['manifest-src'], ["'self'"]);

  const manifest = JSON.parse(readFileSync(join(outDir, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.name, 'Bowling Score Sheet');
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.scope, './');
  assert.equal(manifest.display, 'standalone');

  const sizes = manifest.icons.map((icon) => {
    assert.ok(!/^(\/|[a-z]+:)/i.test(icon.src), `icon ${icon.src} is relative`);
    assert.equal(icon.type, 'image/png');
    assert.deepEqual(pngSize(join(outDir, icon.src)), icon.sizes.split('x').map(Number), `${icon.src} is ${icon.sizes}`);
    return icon.sizes;
  });
  assert.ok(sizes.includes('192x192') && sizes.includes('512x512'), 'has 192 and 512 icons');
});
