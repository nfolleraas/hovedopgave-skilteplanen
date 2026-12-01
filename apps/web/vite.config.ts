import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const apiTarget = process.env.API_PROXY_TARGET ?? 'http://localhost:3000';

// https://vite.dev/config/
export default defineConfig(() => {
  return {
    // Vite reads apps/web/.env. The map, address lookups and road search use the public browser token.
    envPrefix: ['VITE_API_', 'VITE_DATAFORSYNINGEN_PUBLISHABLE_TOKEN'],
    plugins: [react()],
    server: {
      host: true,
      proxy: {
        '/api': apiTarget,
        '/swagger': apiTarget,
      },
    },
  };
});
