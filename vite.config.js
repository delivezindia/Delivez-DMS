import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig(({ mode }) => {
  // Dev server and `vite preview` forward /api to the backend (default: the local backend on 3001).
  const target = loadEnv(mode, process.cwd(), '').DEV_API_TARGET || 'http://localhost:3001'
  const proxy = { '/api': { target, changeOrigin: true } }
  return {
    plugins: [tailwindcss(), react()],
    resolve: {
      alias: { '@': path.resolve(import.meta.dirname, 'src') },
    },
    server: { proxy },
    preview: { proxy },
  }
})
