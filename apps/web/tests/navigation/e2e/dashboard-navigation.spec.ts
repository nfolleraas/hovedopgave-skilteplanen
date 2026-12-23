import { expect, type Page, test } from '@playwright/test';

const dashboard = '/sagsbehandler/kommuner/10017/dashboard';

for (const actor of ['CASE_WORKER', 'ADMINISTRATOR', 'APPLICANT']) {
  /**
   * Checks login and both navbar destinations against the authenticated session.
   * @param options - Browser fixture for this actor.
   * @returns A promise resolving after navigation is verified.
   */
  async function checkNavigation({ page }: { page: Page }): Promise<void> {
    const worker = actor === 'CASE_WORKER';
    const destination = worker ? dashboard : '/';
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        json: {
          actor,
          subject: 'test',
          tokenUse: 'ACCESS',
          ...(worker && { municipalityId: 10017 }),
        },
      }),
    );
    let profileRequests = 0;
    await page.route('**/api/case-workers/me', (route) => {
      profileRequests++;
      return route.fulfill({
        json: {
          employeeNumber: 'test',
          name: 'Anna Lund',
          email: 'anna@example.test',
          phoneNumber: '12345678',
          municipalityId: 10017,
          isSuperUser: false,
        },
      });
    });
    await page.route('**/api/case-workers/notifications**', (route) =>
      route.fulfill({ json: [] }),
    );
    await page.goto('/login');
    await expect(page).toHaveURL(destination);
    const paths = worker
      ? [dashboard, '/sagsbehandler/kommuner/10025/dashboard', '/', '/profil']
      : ['/'];
    for (const path of paths) {
      await page.goto(path);
      await expect(page).toHaveURL(path);
      for (const name of ['Gå til dashboard', 'Dashboard']) {
        await expect(
          page.getByRole('link', { name, exact: true }),
        ).toHaveAttribute('href', destination);
      }
      for (const name of ['Dine ansøgninger', 'Opret ansøgning']) {
        await expect(page.getByRole('link', { name, exact: true })).toHaveCount(
          worker ? 0 : 1,
        );
      }
      await expect(
        page.getByRole('link', { name: 'Se ansøgninger', exact: true }),
      ).toHaveCount(actor === 'APPLICANT' ? 0 : 1);
      if (path.endsWith('/dashboard')) expect(profileRequests).toBe(0);
    }
    if (!worker) {
      await page.goto(dashboard);
      await expect(page).toHaveURL('/');
    }
  }

  test(
    `${actor} dashboard navigation follows the verified session`,
    checkNavigation,
  );
}
