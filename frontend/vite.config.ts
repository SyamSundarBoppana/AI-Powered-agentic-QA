import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
// The API port comes from the repo's root .env (DASHBOARD_PORT, default 5000). Only that variable is read.
const apiPort = loadEnv('', path.resolve(import.meta.dirname, '..'), 'DASHBOARD_PORT').DASHBOARD_PORT || '5000'
const backend = { target: `http://localhost:${apiPort}` }

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    // Same origin as the dashboard, so the session cookie works. /runs/:id is also a dashboard route: proxy only its files.
    proxy: { '/api': backend, '^/runs/[^/]+/(evidence/.+|orchestrator\\.log)$': backend },
  },
  build: {
    // Monaco (~2.8 MB) is bundled locally so the demo works offline; it loads only on the
    // Test Code screen. Every page is lazy-loaded per route.
    chunkSizeWarningLimit: 3000,
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
})
