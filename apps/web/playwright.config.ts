import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4173';
process.env.PLAYWRIGHT_SESSION_DIR ??= join(
  tmpdir(),
  `skilteplanen-${randomUUID()}`,
);
const databaseURL = process.env.DATABASE_URL;
const applicantApiPort = Number(process.env.PLAYWRIGHT_API_PORT ?? '3190');
const applicantWebPort = Number(process.env.PLAYWRIGHT_WEB_PORT ?? '5190');
const applicantApiURL = `http://127.0.0.1:${applicantApiPort}`;
const applicantWebURL = `http://127.0.0.1:${applicantWebPort}`;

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
      name: 'chromium-da',
      testDir: '.',
      testMatch: [
        'tests/admin/e2e/*.spec.ts',
        'tests/municipalities/e2e/*.spec.ts',
        'tests/case-workers/e2e/*.spec.ts',
        'tests/application-review/e2e/*.spec.ts',
      ],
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
        '**/admin/**',
        '**/actors/**',
        '**/applicants/e2e/**',
        '**/navigation/**',
        '**/case-workers/**',
        '**/municipalities/**',
        '**/application-review/**',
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
      command: 'bun --no-env-file ../../scripts/applicant-browser-setup.mts',
      gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
      timeout: 120_000,
      url: `${applicantApiURL}/api/health`,
    },
    {
      command:
        'bun run vite --host 127.0.0.1 --port 4173 --strictPort --bypass-lock',
      env: {
        API_PROXY_TARGET: applicantApiURL,
        VITE_DATAFORSYNINGEN_PUBLISHABLE_TOKEN: 'playwright-fixture',
      },
      url: baseURL,
      reuseExistingServer: false,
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
