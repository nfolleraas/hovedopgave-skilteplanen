import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const apiTarget =
  process.env.API_PROXY_TARGET ??
  process.env.PLAYWRIGHT_API_URL ??
  'http://localhost:3000';

// https://vite.dev/config/
export default defineConfig({
  envPrefix: ['VITE_API_', 'VITE_DATAFORSYNINGEN_TOKEN'],
  plugins: [react()],
  server: {
    host: true,
    proxy: {
      '/api': apiTarget,
      '/swagger': apiTarget,
    },
  },
});
