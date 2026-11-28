import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Strict CSP for the built site (ADR-0002). Everything is served from the
// same origin: no CDN, no inline script or style, no data: URIs.
// frame-ancestors is ignored in a <meta> CSP; set it as a response header
// where the host allows (S3/CloudFront can, GitHub Pages cannot).
const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self'",
  "font-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

// Build-only: the dev server injects inline styles for hot reload,
// which this policy would block.
function contentSecurityPolicy() {
  return {
    name: 'content-security-policy',
    apply: 'build',
    // Right after <meta charset>, so the policy precedes every script and style.
    transformIndexHtml(html) {
      const charset = /<meta charset="utf-8"\s*\/?>/i;
      if (!charset.test(html)) throw new Error('index.html needs <meta charset="utf-8"> for the CSP to follow');
      return html.replace(charset, (tag) => `${tag}\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
    },
  };
}

// Build-only: render src/sw.js into dist/sw.js with the list of every built
// file to precache and a version hashed from their contents, so any change
// to the site gives the service worker a new cache (issue #7).
function serviceWorker() {
  let publicDir;
  return {
    name: 'service-worker',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      publicDir = config.publicDir;
    },
    generateBundle(_options, bundle) {
      const files = new Map();
      for (const output of Object.values(bundle)) {
        files.set(output.fileName, output.type === 'chunk' ? output.code : output.source);
      }
      if (publicDir && existsSync(publicDir)) {
        for (const name of readdirSync(publicDir, { recursive: true })) {
          const file = join(publicDir, name);
          if (statSync(file).isFile()) files.set(name.split(sep).join('/'), readFileSync(file));
        }
      }
      if (!files.has('index.html')) throw new Error('service-worker: index.html is not in the bundle');

      const precache = [...files.keys()].sort();
      const template = readFileSync(fileURLToPath(new URL('src/sw.js', import.meta.url)), 'utf8');
      // The template too: a release changing only the worker still needs its own cache.
      const hash = createHash('sha256').update(template).update('\0');
      for (const name of precache) hash.update(name).update('\0').update(files.get(name)).update('\0');
      const source = template
        .replace('__PRECACHE__', JSON.stringify(precache))
        .replace('__VERSION__', JSON.stringify(hash.digest('hex').slice(0, 16)));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  // Relative asset URLs so dist/ works at a GitHub Pages project subpath
  // or at the root of an S3 bucket.
  base: './',
  plugins: [contentSecurityPolicy(), serviceWorker()],
  build: {
    // Emit every asset as a file; inlined data: URIs would need img-src data:.
    assetsInlineLimit: 0,
    // The polyfill targets old browsers we don't support.
    modulePreload: { polyfill: false },
  },
});
