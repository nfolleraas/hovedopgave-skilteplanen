import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173';
const apiURL = 'http://127.0.0.1:4300';
const e2eDatabaseURL = process.env.E2E_DATABASE_URL;
const databaseURL = e2eDatabaseURL ?? process.env.DATABASE_URL;
const applicantApiPort = Number(process.env.PLAYWRIGHT_API_PORT ?? '3190');
const applicantWebPort = Number(process.env.PLAYWRIGHT_WEB_PORT ?? '5190');
const applicantApiURL = `http://127.0.0.1:${applicantApiPort}`;
const applicantWebURL = `http://127.0.0.1:${applicantWebPort}`;
const repositoryRoot = fileURLToPath(new URL('../..', import.meta.url));

if (!databaseURL) {
  throw new Error('Set DATABASE_URL in apps/api/.env or the environment.');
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
      name: 'applicants-chromium',
      testDir: './tests/applicants/e2e',
      fullyParallel: false,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: applicantWebURL,
        locale: 'da-DK',
      },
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
      testIgnore: [
        '**/actors/**',
        '**/applicants/e2e/**',
        '**/municipalities/**',
        '**/navigation/**',
      ],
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
        VITE_DATAFORSYNINGEN_PUBLISHABLE_TOKEN: 'playwright-fixture',
      },
      url: baseURL,
      reuseExistingServer: false,
    },
    {
      name: 'Applicant API',
      command: 'bun --no-env-file scripts/applicant-browser-setup.mts',
      cwd: repositoryRoot,
      gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
      timeout: 120_000,
      url: `${applicantApiURL}/api/applicants/profile`,
    },
    {
      name: 'Applicant web',
      // Both Playwright frontends serve this Vite project on separate ports.
      command: `bun run vite --host 127.0.0.1 --port ${applicantWebPort} --strictPort --bypass-lock`,
      env: {
        API_PROXY_TARGET: applicantApiURL,
        VITE_DATAFORSYNINGEN_PUBLISHABLE_TOKEN: 'playwright-fixture',
      },
      url: applicantWebURL,
      reuseExistingServer: false,
    },
  ],
  workers: 2,
});
