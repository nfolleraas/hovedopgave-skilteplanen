import { expect, type Page, test } from '@playwright/test';

/**
 * Checks that a caseworker can be edited from the municipality list.
 * @param props - The Playwright fixtures containing the page
 * @returns A promise that resolves when the operation completes
 */
async function verifyCaseWorkerUpdate({ page }: { page: Page }): Promise<void> {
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
          json: { message: 'Email already belongs to another caseworker' },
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
