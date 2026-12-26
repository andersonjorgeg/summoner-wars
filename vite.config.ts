import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  worker: { format: 'es' },
  plugins: [
    react(),
    VitePWA({
      // A new version takes over on the next cold start, never in the middle of editing.
      registerType: 'prompt',
      injectRegister: 'script-defer',
      workbox: { globPatterns: ['**/*.{js,mjs,css,html,wasm,png}'], maximumFileSizeToCacheInBytes: 5_000_000, navigateFallbackDenylist: [/^\/api\//] },
      manifest: {
        name: 'SW Runas',
        short_name: 'SW Runas',
        description: 'Compara seus monstros com as metas de cada conteúdo.',
        lang: 'pt-BR',
        display: 'standalone',
        start_url: '/',
        background_color: '#17120e',
        theme_color: '#17120e',
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
    }),
  ],
})
