import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// In development the React app runs on :5173 and proxies /api to the Express server on :4000,
// so the login cookie is same-origin and no CORS configuration is needed in the browser.
const apiTarget = process.env.VITE_PROXY_TARGET || 'http://localhost:4000';
const proxy = { '/api': { target: apiTarget, changeOrigin: false } };

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5173, proxy },
  preview: { port: 4173, proxy },
  build: { chunkSizeWarningLimit: 1200 },
});
