import tsconfigPaths from 'vite-tsconfig-paths';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['**/*.api-spec.ts', 'test/**/*.e2e-spec.ts'],
    setupFiles: ['./test/e2e.setup.ts'],
  },
});
