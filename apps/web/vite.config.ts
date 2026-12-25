import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const apiOrigin = process.env.EP_DEV_API_ORIGIN ?? 'http://127.0.0.1:3001'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  publicDir: '../../packages/assets/public',
  server: {
    fs: { allow: ['../..'] },
    proxy: {
      '/api': { target: apiOrigin, changeOrigin: false },
      '/.well-known': { target: apiOrigin, changeOrigin: false },
      '/healthz': { target: apiOrigin, changeOrigin: false },
      '/readyz': { target: apiOrigin, changeOrigin: false },
    },
  },
})
