import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

const API = process.env.LUMEN_API_URL ?? 'http://localhost:4201'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 4200,
    strictPort: true,
    host: 'localhost',
    proxy: {
      '/api': { target: API, changeOrigin: true },
    },
  },
  preview: {
    port: 4200,
    strictPort: true,
    proxy: {
      '/api': { target: API, changeOrigin: true },
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2000,
  },
})
