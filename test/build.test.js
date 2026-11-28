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
  for (const [name, sources] of Object.entries(csp)) {
    for (const forbiddenSource of ["'unsafe-inline'", "'unsafe-eval'", '*', 'http:', 'https:', 'data:']) {
      assert.ok(!sources.includes(forbiddenSource), `${name} must not allow ${forbiddenSource}`);
    }
  }
});

// XML namespace identifiers (e.g. for inline SVG) look like URLs but are never fetched.
const NAMESPACE_URI = /^https?:\/\/www\.w3\.org\//;

test('built site references no external URLs', () => {
  const textFiles = readdirSync(outDir, { recursive: true }).filter((f) => /\.(html|js|css|svg|json)$/.test(f));
  assert.ok(textFiles.length > 0, 'build produced text assets');

  const external = textFiles.flatMap((file) =>
    (readFileSync(join(outDir, file), 'utf8').match(/(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}[^\s"'`)<>]*/gi) ?? [])
      .filter((url) => !NAMESPACE_URI.test(url))
      .map((url) => `${file}: ${url}`),
  );
  assert.deepEqual(external, []);
});
