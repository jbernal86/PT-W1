import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = fileURLToPath(new URL('.', import.meta.url));

// The artifact build runs as a private page inside the Claude app: no service worker (the frame refuses one), one entry.
const pwaStub: Plugin = { name: 'pwa-register-stub', resolveId: (id: string) => (id === 'virtual:pwa-register' ? '\0pwa-stub' : null), load: (id: string) => (id === '\0pwa-stub' ? 'export const registerSW = () => async () => {};' : null) };

// The built app may only load itself: no script, connection, frame or form can reach another address, so training data
// cannot leave through the page even if a dependency turned bad. Inline styles stay allowed (index.html and React use
// them). Not in dev, where Vite injects inline scripts and a socket, and not in the artifact build, whose frame sets its own.
const CSP = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
  "connect-src 'self'", "worker-src 'self' blob:", "manifest-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'none'",
].join('; ');
const csp: Plugin = {
  name: 'content-security-policy', apply: 'build',
  transformIndexHtml: { order: 'post', handler: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' }] },
};

export default defineConfig(({ mode }): import('vite').UserConfig => ({
  // Relative base so the built app works from any folder or sub-path (local preview, a NAS, a static host).
  base: './',
  plugins: mode === 'artifact' ? [react(), pwaStub] : [
    react(),
    csp,
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/*.png'],
      manifest: {
        name: 'ROLLFORGE',
        short_name: 'ROLLFORGE',
        description: 'Personal Brazilian Jiu-Jitsu training platform with interactive 3D instruction. Works offline; your data stays on this device.',
        lang: 'en',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'any',
        background_color: '#07080a',
        theme_color: '#07080a',
        categories: ['sports', 'education', 'health'],
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Log a session', short_name: 'Log', url: './#/train/log' },
          { name: '3D Lab', short_name: '3D Lab', url: './#/lab' },
          { name: 'Round timer', short_name: 'Timer', url: './#/compete/timer' },
        ],
      },
      workbox: {
        // Everything the app needs is precached: it must open and work with no network at all.
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json,txt}'],
        globIgnores: ['**/lab.html'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    outDir: mode === 'artifact' ? 'dist-artifact' : 'dist',
    rollupOptions: { input: mode === 'artifact' ? { main: resolve(__dirname, 'index.html') } : { main: resolve(__dirname, 'index.html'), lab: resolve(__dirname, 'lab.html') } },
  },
  server: { port: 5173, strictPort: true },
}));
