import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { execSync } from 'node:child_process'

// Versión visible en la app: fecha/hora de publicación (Argentina) + commit
function appVersion() {
  let commit = 'local'
  try {
    commit = execSync('git rev-parse --short HEAD').toString().trim()
  } catch {
    /* sin git */
  }
  const date = new Intl.DateTimeFormat('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date())
  return `${date.replace(',', '')} · ${commit}`
}

// base relativa: funciona en GitHub Pages (/Mi-alacena/) y en cualquier otro hosting
export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(appVersion()),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Mi Alacena',
        short_name: 'Alacena',
        description: 'Stock, vencimientos y ubicación de los productos de tu alacena.',
        lang: 'es',
        theme_color: '#2f6b4f',
        background_color: '#f6f3ec',
        display: 'standalone',
        orientation: 'portrait',
        start_url: './',
        scope: './',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg}'],
        navigateFallback: 'index.html',
      },
    }),
  ],
})
