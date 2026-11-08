import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // The API runs on port 8000 (uvicorn). The browser only talks to Vite.
    // In Docker the API is another container: compose.yaml sets API_URL.
    proxy: {
      '/api': process.env.API_URL ?? 'http://localhost:8000',
    },
    // A host folder mounted in a container does not report its changes, so Vite checks for them (see compose.yaml)
    watch: process.env.USE_POLLING ? { usePolling: true, interval: 300 } : undefined,
  },
})
