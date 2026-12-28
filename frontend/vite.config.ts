import { defineConfig, type ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react'

// With VITE_API_ORIGIN="" the app calls /api on its own host; forward it to the backend.
// For the browser that is a same-origin request, so drop Origin: otherwise the backend's CORS check
// rejects every tunnel address (e.g. *.trycloudflare.com) that isn't in CORS_ALLOWED_ORIGINS.
const backendProxy: ProxyOptions = {
  target: process.env.VITE_PROXY_TARGET ?? 'http://localhost:8080',
  configure: (proxy) => {
    proxy.on('proxyReq', (proxyReq) => proxyReq.removeHeader('origin'))
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Lets the dev server be opened through an HTTPS tunnel (Telegram Mini App needs HTTPS).
    allowedHosts: ['.trycloudflare.com', '.ngrok-free.app'],
    proxy: {
      '/api': backendProxy,
      '/uploads': backendProxy,
    },
  },
})
