import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  publicDir: '../../packages/assets/public',
  server: {
    fs: { allow: ['../..'] },
    proxy: {
      '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false },
      '/healthz': { target: 'http://127.0.0.1:3001', changeOrigin: false },
      '/readyz': { target: 'http://127.0.0.1:3001', changeOrigin: false },
    },
  },
})
