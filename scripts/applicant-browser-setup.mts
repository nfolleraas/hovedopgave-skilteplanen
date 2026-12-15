import { spawn, spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';

/**
 * Starts the API against an isolated database seeded with a test applicant.
 * @returns A function that stops the API and removes the temporary database.
 */
async function setUpBrowserDatabase(): Promise<() => Promise<void>> {
  const apiPort = process.env.PLAYWRIGHT_API_PORT ?? '3190';
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl)
    throw new Error('Set DATABASE_URL before running browser tests.');

  const repositoryRoot = new URL('../', import.meta.url);
  const cwd = new URL('apps/api/', repositoryRoot);
  // PostgreSQL is installed by the API workspace for its database tooling.
  const require = createRequire(new URL('package.json', cwd));
  const { Client } = require('pg');
  const database = `playwright_${randomBytes(8).toString('hex')}`;
  const admin = new Client({ connectionString: databaseUrl });
  const url = new URL(databaseUrl);
  url.pathname = `/${database}`;
  const applicantId = randomUUID();
  const env = {
    ...process.env,
    DATABASE_URL: url.href,
    DEV_PROFILE_APPLICANT_ID: applicantId,
    NODE_ENV: 'development',
    PORT: apiPort,
  };

  await admin.connect();
  let created = false;
  let api: ReturnType<typeof spawn> | undefined;
  let apiExited: Promise<unknown> | undefined;

  /**
   * Stops the test API, removes its database, and closes the admin connection.
   * @returns A promise that resolves when test resources have been released
   */
  async function cleanup(): Promise<void> {
    try {
      api?.kill();
      await apiExited;
      if (created) await admin.query(`DROP DATABASE ${database}`);
    } finally {
      await admin.end();
    }
  }

  try {
    await admin.query(`CREATE DATABASE ${database}`);
    created = true;
    const build = spawnSync(
      'bun',
      ['run', '--no-env-file', '--cwd', 'apps/api', 'build'],
      { cwd: repositoryRoot, env, stdio: 'inherit' },
    );
    if (build.status !== 0) {
      throw new Error('Could not build the Playwright API.', {
        cause: build.error,
      });
    }

    const migration = spawnSync(
      'bun',
      ['run', '--no-env-file', '--cwd', 'apps/api', 'db:deploy'],
      { cwd: repositoryRoot, env, stdio: 'inherit' },
    );
    if (migration.status !== 0) {
      throw new Error('Could not migrate the Playwright database.', {
        cause: migration.error,
      });
    }

    const db = new Client({ connectionString: url.href });
    await db.connect();
    try {
      const addressId = randomUUID();
      await db.query(
        'INSERT INTO "Address" (uuid, street, "houseNumber", "postalCode", city) VALUES ($1, $2, $3, $4, $5)',
        [addressId, 'Vestergade', '1', '8000', 'Aarhus C'],
      );
      await db.query(
        'INSERT INTO "Applicant" (uuid, name, type, "phoneNumber", email, "addressId", "mitIdKey") VALUES ($1, $2, $3, $4, $5, $6, $7)',
        [
          applicantId,
          'Oprindeligt Profilnavn',
          'Private',
          '12345678',
          'profile@example.com',
          addressId,
          randomUUID(),
        ],
      );
    } finally {
      await db.end();
    }

    api = spawn('node', ['dist/main.js'], {
      cwd,
      env,
      stdio: 'inherit',
    });
    const child = api;
    apiExited = new Promise((resolve) => child.once('close', resolve));

    for (let attempt = 0; attempt < 40; attempt++) {
      if (child.exitCode !== null) break;
      try {
        const response = await fetch(
          `http://127.0.0.1:${apiPort}/api/applicants/profile`,
          {
            signal: AbortSignal.timeout(1000),
          },
        );
        if (response.ok) {
          const profile = await response.json();
          if (profile.email === 'profile@example.com') return cleanup;
        }
      } catch {
        // The API may still be starting.
      }
      await delay(250);
    }

    throw new Error(`Playwright API did not become ready on port ${apiPort}.`);
  } catch (error) {
    await cleanup();
    throw error;
  }
}

const shutdown = new Promise<void>((resolve) => {
  process.once('SIGINT', resolve);
  process.once('SIGTERM', resolve);
});
const cleanup = await setUpBrowserDatabase();
try {
  await shutdown;
} finally {
  await cleanup();
}
