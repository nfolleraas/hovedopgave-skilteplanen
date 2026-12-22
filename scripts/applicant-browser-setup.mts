import { spawn, spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

/**
 * Starts the API against an isolated database seeded with browser test accounts.
 * @returns A function that stops the API and removes the temporary database.
 */
async function setUpBrowserDatabase(): Promise<() => Promise<void>> {
  const sessions = process.env.PLAYWRIGHT_SESSION_DIR;
  if (!sessions) throw new Error('Missing Playwright session directory.');
  // Sessions from this run must only work with its temporary API.
  process.env.AUTH_JWT_SECRET = randomBytes(32).toString('hex');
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
    NODE_ENV: 'development',
    PORT: apiPort,
  };

  await admin.connect();
  await mkdir(sessions, { mode: 0o700 });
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
      await rm(sessions, { recursive: true, force: true });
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

      await db.query(
        `INSERT INTO "Municipality" (name, region, email, "phoneNumber", "addressId")
         VALUES ('Odense', 'Syddanmark', 'odense@example.com', '12345678', $1)`,
        [addressId],
      );
      await db.query(
        `INSERT INTO "CaseWorker" ("employeeNumber", name, email, "phoneNumber", "isSuperUser", "municipalityId")
         SELECT 'manager', 'Manager', 'manager@example.com', '12345678', true, id
         FROM "Municipality" WHERE name = 'Odense'`,
      );
      const administratorId = randomUUID();
      await db.query(
        `INSERT INTO "Administrator" (uuid, name, email, "passwordHash")
         VALUES ($1, 'Test', 'admin@example.com', $2)`,
        [administratorId, randomUUID()],
      );
      const { JwtService } = await import(
        new URL('dist/modules/security/jwt/jwt.service.js', cwd).href
      );
      const { authConfig } = await import(
        new URL('dist/config/auth.config.js', cwd).href
      );
      const jwt = new JwtService(authConfig);
      const tokens = new Map<string, string>();
      tokens.set(
        'applicant',
        jwt.createAccessToken({ actor: 'APPLICANT', subject: applicantId }),
      );
      tokens.set(
        'administrator',
        jwt.createAccessToken({
          actor: 'ADMINISTRATOR',
          subject: administratorId,
        }),
      );
      tokens.set(
        'worker',
        jwt.createAccessToken({ actor: 'CASE_WORKER', subject: 'manager' }),
      );
      for (const applicantType of ['Private', 'Business']) {
        const pendingRegistrationId = randomUUID();
        await db.query(
          `INSERT INTO "PendingRegistration" (uuid, "applicantType", provider, "externalIdentityKey", "cvrNumber", "expiresAt")
           VALUES ($1, $2, 'SIGNICAT', $3, $4, now() + interval '30 minutes')`,
          [
            pendingRegistrationId,
            applicantType,
            randomUUID(),
            applicantType === 'Business' ? '12345678' : null,
          ],
        );
        tokens.set(
          applicantType,
          jwt.createOnboardingToken({ applicantType, pendingRegistrationId }),
        );
      }
      for (const [role, value] of tokens) {
        const cookies = [
          {
            name: authConfig.cookies.accessName,
            value,
            domain: '127.0.0.1',
            path: authConfig.cookies.accessPath,
            httpOnly: true,
            secure: false,
            sameSite: 'Lax',
            expires: -1,
          },
        ];
        await writeFile(
          join(sessions, role),
          JSON.stringify({ cookies, origins: [] }),
          { mode: 0o600 },
        );
      }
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
        const response = await fetch(`http://127.0.0.1:${apiPort}/api/health`, {
          signal: AbortSignal.timeout(1000),
        });
        if (response.ok) return cleanup;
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
