import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const apiTarget =
  process.env.API_PROXY_TARGET ??
  process.env.PLAYWRIGHT_API_URL ??
  'http://localhost:3000';

// https://vite.dev/config/
export default defineConfig(() => {
  const envDir = fileURLToPath(new URL('.', import.meta.url));
  return {
    envDir,
    // Address lookups and the map use the public browser token.
    envPrefix: ['VITE_API_', 'VITE_DATAFORSYNINGEN_PUBLISHABLE_TOKEN'],
    plugins: [react()],
    server: {
      host: true,
      watch: {
        usePolling: true,
      },
      proxy: {
        // Preserve the browser host for the local same-origin check.
        '^/api/municipalities/[0-9]+/first-superuser$': {
          target: apiTarget,
          changeOrigin: false,
        },
        '^/api/administrators$': {
          target: apiTarget,
          changeOrigin: false,
        },
        '/api': apiTarget,
        '/swagger': apiTarget,
      },
    },
  };
});
