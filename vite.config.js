import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['omni-icon.svg'],
      manifest: {
        name: 'OMNIcorp Midnight City Hub',
        short_name: 'OMNIcorp Hub',
        description: 'PLG OMNIcorp Inc. Phygital NFC Bridge, Trade Hall Engine & IRL Recruit Package Builder',
        theme_color: '#070b14',
        background_color: '#070b14',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        icons: [
          {
            src: '/omni-icon.svg',
            sizes: '192x192 512x512',
            type: 'image/svg+xml',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        navigateFallbackDenylist: [/^\/api\//, /^\/llms\.txt$/, /^\/sitemap\.xml$/],
        globPatterns: ['**/*.{js,css,html,svg}']
      }
    })
  ]
});
