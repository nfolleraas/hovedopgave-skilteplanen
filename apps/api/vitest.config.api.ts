import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    setupFiles: ['./test/setup.ts'],
    root: './',
    include: ['**/*.api-spec.ts', 'test/**/*.e2e-spec.ts'],
    setupFiles: ['./test/e2e.setup.ts'],
    // Starting the whole Nest app can take over 10s in the dev container.
    hookTimeout: 60_000,
    testTimeout: 60_000,
  },
});
