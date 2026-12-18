import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Dev server on 5173: that origin is on the gateway's CORS allow-list (CORS_ORIGINS), `vite preview` uses 4173.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
