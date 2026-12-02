import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The admin is served by the API under /admin, so cookies and requests stay same-origin.
// In development, Vite forwards /api and /media to the API on port 3000.
const api = { target: 'http://localhost:3000', changeOrigin: false }

export default defineConfig({
  base: '/admin/',
  plugins: [react()],
  server: {
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': api,
      '/media': api,
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    chunkSizeWarningLimit: 700,
  },
})
