import { expect, type Page, test } from '@playwright/test';

/**
 * Checks that a caseworker can be edited from the municipality list.
 * @param props - The Playwright fixtures containing the page
 * @returns A promise that resolves when the operation completes
 */
async function verifyCaseWorkerUpdate({ page }: { page: Page }): Promise<void> {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      json: { actor: 'CASE_WORKER', subject: 'manager', tokenUse: 'ACCESS' },
    }),
  );
  const worker = {
    employeeNumber: 'SB001',
    name: 'Anne Müller',
    email: 'anne@example.test',
    phoneNumber: '12345678',
    isSuperUser: false,
    municipalityId: 1,
  };
  await page.route(
    '**/api/case-workers',
    /**
     * Returns the existing caseworker to populate the list.
     * @param route - The intercepted list request
     * @returns A promise that resolves after sending the response
     */
    (route) => route.fulfill({ json: [worker] }),
  );
  let rejectUpdate = true;
  await page.route(
    '**/api/case-workers/SB001',
    /**
     * Verifies the submitted edits and returns the updated worker.
     * @param route - The intercepted update request
     * @returns A promise that resolves when the operation completes
     */
    async (route) => {
      expect(route.request().method()).toBe('PATCH');
      expect(route.request().postDataJSON()).toEqual({
        name: 'Anne Jensen',
        email: worker.email,
        phoneNumber: worker.phoneNumber,
        isSuperUser: false,
      });
      if (rejectUpdate) {
        rejectUpdate = false;
        await route.fulfill({
          status: 409,
          json: { code: 'duplicateEmail', message: 'Email is in use' },
        });
        return;
      }
      await route.fulfill({ json: { ...worker, name: 'Anne Jensen' } });
    },
  );

  await page.goto('/sagsbehandler/kommuner/1/sagsbehandlere');
  const row = page.getByRole('row', { name: /SB001/ });
  await row.getByRole('button', { name: 'Opdater' }).click();
  const dialog = page.getByRole('dialog', { name: 'Opdater sagsbehandler' });
  const name = dialog.getByRole('textbox', { name: 'Navn' });
  await expect(name).toHaveValue(worker.name);
  await name.fill('Anne Jensen');
  await dialog.getByRole('button', { name: 'Gem ændringer' }).click();

  await expect(dialog.getByRole('alert')).toHaveText(
    'E-mailadressen er allerede i brug.',
  );
  await expect(name).toHaveValue('Anne Jensen');
  await dialog.getByRole('button', { name: 'Gem ændringer' }).click();

  await expect(dialog).toBeHidden();
  await expect(row).toContainText('Anne Jensen');
  await expect(page.getByRole('status')).toHaveText(
    'Anne Jensen er opdateret.',
  );
}

test('updates a caseworker from the municipality list', verifyCaseWorkerUpdate);

/**
 * Checks the municipal edit form for an account managed by Keycloak.
 * @param options - Browser fixture for the superuser.
 * @returns A promise resolving after checking the update payload.
 */
async function verifyLinkedWorker({ page }: { page: Page }): Promise<void> {
  const worker = {
    employeeNumber: 'SB002',
    identityManaged: true,
    municipalityId: 1,
    isSuperUser: false,
    name: 'Anne Jensen',
    email: 'anne@example.test',
    phoneNumber: '12345678',
  };
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      json: { actor: 'CASE_WORKER', subject: 'manager', tokenUse: 'ACCESS' },
    }),
  );
  await page.route('**/api/case-workers', (route) =>
    route.fulfill({ json: [worker] }),
  );
  await page.route('**/api/case-workers/SB002', (route) =>
    route.fulfill({ json: { ...worker, phoneNumber: '87654321' } }),
  );
  await page.goto('/sagsbehandler/kommuner/1/sagsbehandlere');
  const row = page.getByRole('row', { name: /SB002/ });
  await row.getByRole('button', { name: 'Opdater' }).click();
  const dialog = page.getByRole('dialog');
  await expect(
    dialog.getByRole('textbox', { name: 'Navn' }),
  ).not.toBeEditable();
  await expect(
    dialog.getByRole('textbox', { name: /E-mail/i }),
  ).not.toBeEditable();
  await dialog.getByRole('textbox', { name: /Telefon/i }).fill('87654321');
  const sent = page.waitForRequest('**/api/case-workers/SB002');
  await dialog.getByRole('button', { name: 'Gem ændringer' }).click();
  expect((await sent).postDataJSON()).toEqual({
    phoneNumber: '87654321',
    isSuperUser: false,
  });
  await expect(dialog).toBeHidden();
  await row.getByRole('button', { name: 'Opdater' }).click();
  await expect(dialog.getByRole('textbox', { name: /Telefon/i })).toHaveValue(
    '87654321',
  );
  await expect(
    dialog.getByRole('textbox', { name: 'Navn' }),
  ).not.toBeEditable();
}
test(
  'protects linked identity fields for municipal superusers',
  verifyLinkedWorker,
);
