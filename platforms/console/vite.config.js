import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'path'
import { VitePWA } from 'vite-plugin-pwa'
import prerender from 'vite-plugin-prerender-esm-fix'

// Backend server URL for proxy (must match server PORT, default 443)
const BACKEND_URL = process.env.VITE_PROXY_TARGET || 'http://localhost:3000'
const CHROME_EXECUTABLE_PATH = process.env.PUPPETEER_EXECUTABLE_PATH

// https://vite.dev/config/
export default defineConfig({
  base: '/',
  plugins: [
    vue(),
    VitePWA({
      registerType: 'prompt',
      manifest: {
        id: '/',
        name: 'BrewLedger',
        short_name: 'BrewLedger',
        description: 'Brewery production, inventory and TTB records, online or offline.',
        start_url: '/dashboard',
        scope: '/',
        display: 'standalone',
        theme_color: '#fafaf9',
        background_color: '#fafaf9',
        icons: [
          { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: '/maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Receive', url: '/receive' },
          { name: 'Count', url: '/count' },
          { name: 'Batches', url: '/batches' },
        ],
      },
      workbox: {
        globPatterns: ['index.html', 'assets/*.{js,css,woff2}', '*.{png,ico}', 'ttb-final.pdf'],
        // The icon font is requested as remixicon.woff2?t=<build time>
        ignoreURLParametersMatching: [/^utm_/, /^t$/],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/health$/],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        cleanupOutdatedCaches: true,
      },
    }),
    prerender({
      staticDir: path.join(__dirname, 'dist'),
      routes: ['/tools', '/tools/bbl-to-case', '/tools/abv-calculator', '/tools/mash-water', '/tools/csv-search'],
      renderer: new prerender.PuppeteerRenderer({
        renderAfterTime: 10000,
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'],
		...(CHROME_EXECUTABLE_PATH ? { executablePath: CHROME_EXECUTABLE_PATH } : {}),
      }),
    }),
  ],
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') }
  },
  server: {
    port: 5174,
    host: true,
    proxy: {
      '/api': { target: BACKEND_URL, changeOrigin: true }
    }
  }
})
