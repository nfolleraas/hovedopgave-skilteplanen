import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}'],
    environment: 'jsdom',
    setupFiles: ['tests/setup.ts'],
    // Limit simultaneous jsdom/MUI renders to avoid CPU contention in the container.
    maxWorkers: 2,
    // Complete wizard journeys perform many real MUI interactions, especially under CI load.
    testTimeout: 15_000,
  },
});
