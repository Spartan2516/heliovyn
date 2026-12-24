import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Production builds carry a Content Security Policy that only allows requests to the site's
 * own origin. It backs up the privacy promise: even a bug or a malicious room file could not
 * send data to another server. It is skipped in development because Vite injects inline scripts.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "worker-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function contentSecurityPolicy(): Plugin {
  return {
    name: 'heliovyn-csp',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP },
        injectTo: 'head-prepend',
      },
    ],
  };
}

export default defineConfig({
  // GitHub Pages serves the site from /heliovyn/. Set HELIOVYN_BASE=/ to host it at a domain root.
  base: process.env['HELIOVYN_BASE'] ?? '/heliovyn/',
  plugins: [react(), tailwindcss(), contentSecurityPolicy()],
  build: { target: 'es2022', assetsInlineLimit: 0 },
});
