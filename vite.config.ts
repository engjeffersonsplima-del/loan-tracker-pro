import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { componentTagger } from "lovable-tagger";
import { VitePWA } from 'vite-plugin-pwa';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [react(), mode === "development" && componentTagger(), VitePWA({
    strategies: 'generateSW',
    filename: 'sw.js',
    registerType: 'autoUpdate',
    injectRegister: null,
    devOptions: { enabled: false },
    manifest: false,
    workbox: {
      // HTML stays network-first; do not put index.html in the precache.
      globPatterns: ['**/*.{js,css,woff2}'],
      maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      navigateFallback: null,
      skipWaiting: true,
      clientsClaim: true,
      runtimeCaching: [
        { urlPattern: ({ request, url, sameOrigin }) => request.mode === 'navigate' && sameOrigin && !url.pathname.startsWith('/~oauth'), handler: 'NetworkFirst', options: { cacheName: 'cobracerto-pages', networkTimeoutSeconds: 5 } },
        { urlPattern: ({ url, sameOrigin }) => sameOrigin && /^\/assets\/.*-[\w-]+\.(js|css|woff2)$/.test(url.pathname), handler: 'CacheFirst' },
      ],
    },
  })].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
  optimizeDeps: {
    force: true,
  },
}));
