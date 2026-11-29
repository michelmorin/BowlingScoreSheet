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

export default defineConfig({
  // Relative asset URLs so dist/ works at a GitHub Pages project subpath
  // or at the root of an S3 bucket.
  base: './',
  plugins: [contentSecurityPolicy()],
  build: {
    // Emit every asset as a file; inlined data: URIs would need img-src data:.
    assetsInlineLimit: 0,
    // The polyfill targets old browsers we don't support.
    modulePreload: { polyfill: false },
  },
});
