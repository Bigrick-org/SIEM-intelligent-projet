import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // The API runs on port 8000 (uvicorn). The browser only talks to Vite.
    proxy: {
      '/api': 'http://localhost:8000',
    },
  },
})
