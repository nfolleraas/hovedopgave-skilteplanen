import { expect, type Page, test } from '@playwright/test';
import { municipality } from '../../municipalities/e2e/municipality.fixture.js';

const workerSession = {
  subject: 'superuser-test',
  actor: 'CASE_WORKER',
  municipalityId: 1,
  tokenUse: 'ACCESS',
};

for (const { path, heading } of [
  {
    path: '/sagsbehandler/kommuner/1/sagsbehandlere',
    heading: 'Sagsbehandlere',
  },
  { path: '/sagsbehandler/kommuner/1', heading: 'Sagsbehandling' },
  {
    path: '/sagsbehandler/kommuner/1/opdater',
    heading: 'Opdater kommuneoplysninger',
  },
]) {
  /**
   * Verifies administrators enter each municipality page without a worker profile.
   * @param options - The browser fixture for the administrator.
   * @returns A promise resolving after checking the route and profile requests.
   */
  test(`administrator access to ${path}`, async ({ page }) => {
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({ json: { ...workerSession, actor: 'ADMINISTRATOR' } }),
    );
    let checkedWorker = false;
    await page.route('**/api/case-workers/me', (route) => {
      checkedWorker = true;
      return route.fulfill({ status: 403 });
    });
    await page.route('**/api/municipalities/1', (route) =>
      route.fulfill({ json: { ...municipality, id: 1 } }),
    );
    await page.route('**/api/municipalities/1/case-workers', (route) =>
      route.fulfill({ json: [] }),
    );
    await page.goto(path);
    await expect(
      page.getByRole('heading', { name: heading, exact: true, level: 1 }),
    ).toBeVisible();
    expect(checkedWorker).toBe(false);
  });

  for (const isSuperUser of [false, true]) {
    /**
     * Verifies municipal management routes require the current superuser flag.
     * @param options - The browser fixture for the selected permission.
     * @returns A promise resolving after access and data requests are checked.
     */
    async function checkSuperuserAccess({
      page,
    }: {
      page: Page;
    }): Promise<void> {
      await page.route('**/api/auth/me', (route) =>
        route.fulfill({ json: workerSession }),
      );
      await page.route('**/api/case-workers/me', (route) =>
        route.fulfill({ json: { name: 'Testperson', isSuperUser } }),
      );
      const managementRequests: string[] = [];
      await page.route('**/api/case-workers', (route) => {
        managementRequests.push(route.request().url());
        return route.fulfill({ json: [] });
      });
      await page.route('**/api/municipalities/1', (route) => {
        managementRequests.push(route.request().url());
        return route.fulfill({ json: { ...municipality, id: 1 } });
      });

      await page.goto(path);

      if (isSuperUser) {
        await expect(page).toHaveURL(path);
        await expect(
          page.getByRole('heading', { name: heading, exact: true, level: 1 }),
        ).toBeVisible();
      } else {
        await expect(page).toHaveURL('/');
        await expect(page.getByRole('alert')).toContainText(
          'Navigationen blev blokeret',
        );
        expect(managementRequests).toEqual([]);
      }
    }

    test(`superuser=${isSuperUser} access to ${path}`, checkSuperuserAccess);
  }
}

for (const response of [
  { status: 200, json: { isSuperUser: 'true' } },
  { status: 503, json: {} },
]) {
  /**
   * Verifies an untrusted or unavailable permission check never opens the page.
   * @param options - The browser fixture for the failed permission response.
   * @returns A promise resolving after the route error is displayed.
   */
  async function checkPermissionFailure({
    page,
  }: {
    page: Page;
  }): Promise<void> {
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({ json: workerSession }),
    );
    await page.route('**/api/case-workers/me', (route) =>
      route.fulfill(response),
    );

    await page.goto('/sagsbehandler/kommuner/1/sagsbehandlere');

    await expect(
      page.getByRole('heading', { name: 'Der opstod en fejl', exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Sagsbehandlere', exact: true }),
    ).toHaveCount(0);
  }

  test(
    `blocks an invalid permission response (${response.status})`,
    checkPermissionFailure,
  );
}

/**
 * Verifies revoking superuser permission removes access on revalidation.
 * @param options - The browser fixture for the changing case-worker permission.
 * @returns A promise resolving after the superuser page is no longer accessible.
 */
async function checkRevokedSuperuser({ page }: { page: Page }): Promise<void> {
  let isSuperUser = true;
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ json: workerSession }),
  );
  await page.route('**/api/case-workers/me', (route) =>
    route.fulfill({ json: { name: 'Testperson', isSuperUser } }),
  );
  await page.route('**/api/case-workers', (route) =>
    route.fulfill({ json: [] }),
  );
  await page.goto('/sagsbehandler/kommuner/1/sagsbehandlere');
  await expect(
    page.getByRole('heading', { name: 'Sagsbehandlere', exact: true }),
  ).toBeVisible();

  isSuperUser = false;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('alert')).toContainText(
    'Navigationen blev blokeret',
  );
}

test(
  'removes access when superuser permission is revoked',
  checkRevokedSuperuser,
);
