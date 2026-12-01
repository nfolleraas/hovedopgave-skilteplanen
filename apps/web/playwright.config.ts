import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173';
const apiURL = 'http://127.0.0.1:4300';
const e2eDatabaseURL = process.env.E2E_DATABASE_URL;
const databaseURL = e2eDatabaseURL ?? process.env.DATABASE_URL;

if (!databaseURL) {
  throw new Error('Set DATABASE_URL in .devcontainer/.env or the environment.');
}

export default defineConfig({
  forbidOnly: Boolean(process.env.CI),
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  projects: [
    {
      name: 'municipalities',
      testDir: './tests/municipalities/e2e',
      fullyParallel: false,
      use: { ...devices['Desktop Chrome'], locale: 'da-DK' },
    },
    {
      name: 'chromium',
      testDir: '.',
      testMatch: ['tests/navigation/**/*.spec.ts', 'tests/actors/**/*.spec.ts'],
      use: {
        ...devices['Desktop Chrome'],
        locale: 'da-DK',
        screenshot: 'only-on-failure',
      },
    },
    {
      name: 'mobile-chromium',
      testDir: '.',
      testMatch: ['tests/navigation/**/*.spec.ts', 'tests/actors/**/*.spec.ts'],
      use: {
        ...devices['Pixel 7'],
        locale: 'da-DK',
        screenshot: 'only-on-failure',
      },
    },
    {
      name: 'road-permit-chromium',
      testDir: './tests',
      testMatch: '**/*.spec.{ts,tsx}',
      testIgnore: ['**/actors/**', '**/municipalities/**', '**/navigation/**'],
      use: {
        ...devices['Desktop Chrome'],
        actionTimeout: 8_000,
        contextOptions: { reducedMotion: 'reduce' },
        locale: 'en-GB',
      },
    },
  ],
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: e2eDatabaseURL
        ? 'bun run build && bun run db:deploy && bun run db:seed && bun run start:prod'
        : 'bun run start',
      cwd: fileURLToPath(new URL('../api/', import.meta.url)),
      env: { DATABASE_URL: databaseURL, NODE_ENV: 'development', PORT: '4300' },
      timeout: 120_000,
      url: `${apiURL}/api/health`,
    },
    {
      command: 'bun run vite --host 127.0.0.1 --port 4173 --strictPort',
      env: {
        API_PROXY_TARGET: apiURL,
        VITE_DATAFORSYNINGEN_TOKEN: 'playwright-fixture',
      },
      url: baseURL,
      reuseExistingServer: false,
    },
  ],
  workers: 2,
});
