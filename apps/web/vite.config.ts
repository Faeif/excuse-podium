import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const apiOrigin = process.env.EP_DEV_API_ORIGIN ?? 'http://127.0.0.1:3001'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  publicDir: '../../packages/assets/public',
  build: {
    rollupOptions: {
      output: {
        // Split stable vendor libraries into long-term immutable chunks for parallel HTTP/2 loading.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('react-dom') || id.includes('/react/') || id.includes('wouter')) {
            return 'vendor-react'
          }
          if (id.includes('motion') || id.includes('framer-motion')) return 'vendor-motion'
          if (id.includes('i18next')) return 'vendor-i18n'
          if (id.includes('/zod/')) return 'vendor-zod'
          return undefined
        },
      },
    },
  },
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
