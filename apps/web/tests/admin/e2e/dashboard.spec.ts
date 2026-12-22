import { expect, test } from '@playwright/test';

test.use({
  storageState: `${process.env.PLAYWRIGHT_SESSION_DIR}/administrator`,
});

test('filters caseworkers and returns to the dashboard' /**
 * Checks that the dashboard filters caseworkers and returns to the dashboard.
 * @param options - The browser fixtures.
 * @returns A promise that resolves after the browser assertions.
 */, async ({ page }) => {
  const worker = {
    employeeNumber: 'A7',
    name: 'Anna Lund',
    email: 'office@example.test',
    phoneNumber: '12345678',
    municipalityId: 107,
    isSuperUser: true,
  };
  const other = {
    employeeNumber: 'B8',
    name: 'Bo Holm',
    email: 'bo@example.test',
    phoneNumber: '87654321',
    municipalityId: 8,
    isSuperUser: false,
  };
  await page.route(
    '**/api/admin/case-workers',
    /**
     * Simulates the admin/case-workers endpoint.
     * @param route - The intercepted HTTP request.
     * @returns A promise that resolves after responding.
     */
    (route) => route.fulfill({ json: [worker, other] }),
  );
  await page.goto('/admin');
  await page.getByRole('link', { name: /^Sagsbehandlere/ }).click();
  await expect(page).toHaveURL(/\/admin\/sagsbehandlere$/);
  const table = page.getByRole('table', { name: 'Sagsbehandlere' });
  const anna = table.getByRole('row', { name: /Anna Lund/ });
  const bo = table.getByRole('row', { name: /Bo Holm/ });
  await expect(anna.getByRole('cell')).toHaveText([
    'A7',
    worker.name,
    '107',
    worker.phoneNumber,
    worker.email,
    'Ja',
  ]);
  await expect(bo.getByRole('cell', { name: 'Nej' })).toBeVisible();
  const municipality = table.getByRole('columnheader').nth(2);
  const sortButton = municipality.getByRole('button');
  const first = table.getByRole('row').nth(1);
  await sortButton.click();
  await expect(municipality).toHaveAttribute('aria-sort', 'ascending');
  await expect(first).toContainText(other.name);
  await sortButton.press('Enter');
  await expect(municipality).toHaveAttribute('aria-sort', 'descending');
  await expect(first).toContainText(worker.name);
  const search = page.getByRole('textbox', { name: /Søg/ });
  for (const query of ['lUnD', 'OFFICE', '2345']) {
    await search.fill(query);
    await expect(anna).toBeVisible();
    await expect(bo).toHaveCount(0);
  }
  for (const query of ['missing', 'A7', '107', 'true']) {
    await search.fill(query);
    await expect(table).toContainText('Ingen resultater fundet');
  }
  await search.clear();
  await expect(bo).toBeVisible();
  await expect(anna).toBeVisible();
  await page.getByRole('link', { name: 'Tilbage til administration' }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(
    page.getByRole('heading', { name: 'Admin panel' }),
  ).toBeVisible();
});

test('shows a failed list request and recovers after reload' /**
 * Checks that the dashboard shows a failed list request and recovers after reload.
 * @param options - The browser fixtures.
 * @returns A promise that resolves after the browser assertions.
 */, async ({ page }) => {
  await page.route(
    '**/api/admin/municipalities',
    /**
     * Simulates the admin/municipalities endpoint.
     * @param route - The intercepted HTTP request.
     * @returns A promise that resolves after responding.
     */
    (route) => route.fulfill({ status: 503 }),
  );
  await page.goto('/admin/kommuner');
  await expect(page.getByRole('alert')).toContainText(
    'Listen kunne ikke hentes',
  );
  await page.route(
    '**/api/admin/municipalities',
    /**
     * Simulates the admin/municipalities endpoint.
     * @param route - The intercepted HTTP request.
     * @returns A promise that resolves after responding.
     */
    async (route) => {
      await expect(page.getByRole('status')).toHaveText('Henter listen…');
      await route.fulfill({ json: [] });
    },
  );
  await page.reload();
  await expect(page.getByText('Listen er tom.')).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('translates the dashboard, overview and list error' /**
 * Verifies translated labels across a route change.
 * @param options - The browser fixtures.
 * @returns A promise that resolves after checking the failed list.
 */, async ({ page }) => {
  await page.route(
    '**/api/admin/administrators',
    /**
     * Simulates an unavailable list.
     * @param route - The intercepted list request.
     * @returns A promise that resolves after responding.
     */
    (route) => route.fulfill({ status: 503 }),
  );
  await page.goto('/admin');
  await page.getByRole('button', { name: 'Åbn brugermenu' }).click();
  await page.getByRole('menuitemradio', { name: 'Engelsk' }).click();
  await page.getByRole('link', { name: /Manage administrators/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Administrators' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Create administrator' }),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toContainText(
    'Could not load the list',
  );
  await expect(
    page.getByRole('link', { name: 'Back to administration' }),
  ).toBeVisible();
});

test('refreshes administrators after a successful retry' /**
 * Checks that the dashboard refreshes administrators after a successful retry.
 * @param options - The browser fixtures.
 * @returns A promise that resolves after the browser assertions.
 */, async ({ page }) => {
  const admin = { name: 'Anna Lund', email: 'anna@example.test' };
  const rows: (typeof admin & { uuid: string })[] = [];
  await page.route(
    '**/api/admin/administrators',
    /**
     * Simulates the admin/administrators endpoint.
     * @param route - The intercepted HTTP request.
     * @returns A promise that resolves after responding.
     */
    (route) => route.fulfill({ json: rows }),
  );
  await page.route(
    '**/api/administrators',
    /**
     * Simulates the administrators endpoint.
     * @param route - The intercepted HTTP request.
     * @returns A promise that resolves after responding.
     */
    (route) => {
      expect(route.request().method()).toBe('POST');
      expect(route.request().postDataJSON()).toEqual(admin);
      rows.push({ ...admin, uuid: 'new-admin' });
      return route.fulfill({ status: 201, json: { uuid: 'new-admin' } });
    },
  );
  await page.route(
    '**/api/administrators',
    /**
     * Rejects the first submission before the successful retry.
     * @param route - The intercepted creation request.
     * @returns A promise that resolves after responding.
     */
    (route) => route.fulfill({ status: 401 }),
    { times: 1 },
  );
  await page.goto('/admin');
  await page.getByRole('link', { name: /^Administratorer/ }).click();
  await expect(page).toHaveURL(/\/admin\/administratorer$/);
  await expect(page.getByText('Listen er tom.')).toBeVisible();
  const open = page.getByRole('button', { name: 'Opret administrator' });
  await open.click();
  const dialog = page.getByRole('dialog', { name: 'Opret administrator' });
  await dialog.getByRole('button', { name: 'Annuller' }).click();
  await expect(open).toBeFocused();
  await open.click();
  await dialog.getByRole('textbox', { name: 'Navn' }).fill(admin.name);
  await dialog.getByRole('textbox', { name: 'E-mail' }).fill(admin.email);
  const save = dialog.getByRole('button', { name: 'Gem' });
  await save.click();
  await expect(dialog.getByRole('alert')).toContainText(
    'logget ind som administrator',
  );
  await save.click();
  await expect(dialog.getByRole('status')).toHaveText(
    'Administratoren er oprettet.',
  );
  await dialog.getByRole('button', { name: 'Luk' }).click();
  const table = page.getByRole('table', { name: 'Administratorer' });
  await expect(table.getByRole('cell')).toHaveText([admin.name, admin.email]);
});
