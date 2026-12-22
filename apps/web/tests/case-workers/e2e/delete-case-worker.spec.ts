import { expect, type Page, type Route, test } from '@playwright/test';

test.use({ storageState: `${process.env.PLAYWRIGHT_SESSION_DIR}/worker` });

const workerEndpoint = '**/api/case-workers/SB001';

test.beforeEach(
  /**
   * Sets up the caseworker list before each deletion test.
   * @param props - The Playwright fixtures containing the page
   * @returns A promise that resolves when the operation completes
   */
  async ({ page }) => {
    await page.route(
      '**/api/case-workers',
      /**
       * Returns the caseworker fixture for the list request.
       * @param route - The intercepted list request
       * @returns A promise that resolves after sending the response
       */
      (route) =>
        route.fulfill({
          json: [
            {
              employeeNumber: 'SB001',
              name: 'Anne Müller',
              email: 'anne@example.test',
              phoneNumber: '12345678',
              isSuperUser: false,
              municipalityId: 1,
            },
          ],
        }),
    );
    await page.goto('/sagsbehandler/kommuner/1/sagsbehandlere');
  },
);

/**
 * Checks that a caseworker is deleted only after confirmation.
 * @param props - The Playwright fixtures containing the page
 * @returns A promise that resolves when the operation completes
 */
async function verifyConfirmedDeletion({
  page,
}: {
  page: Page;
}): Promise<void> {
  const row = page.getByRole('row', { name: /SB001/ });
  const dialog = page.getByRole('dialog', { name: 'Slet sagsbehandler' });
  let deleteRequests = 0;
  await page.route(
    workerEndpoint,
    /**
     * Checks the pending deletion state and returns a successful response.
     * @param route - The intercepted deletion request
     * @returns A promise that resolves when the operation completes
     */
    async (route) => {
      expect(route.request().method()).toBe('DELETE');
      deleteRequests += 1;
      await expect(
        dialog.getByRole('button', { name: 'Sletter…' }),
      ).toBeDisabled();
      await route.fulfill({ status: 204 });
    },
  );

  await row
    .getByRole('button', { name: 'Slet Anne Müller', exact: true })
    .click();
  await expect(dialog).toContainText(
    'Er du sikker på, at du vil slette Anne Müller?',
  );
  await dialog.getByRole('button', { name: 'Annuller' }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toBeVisible();
  expect(deleteRequests).toBe(0);

  await row.getByRole('button', { name: 'Slet' }).click();
  await dialog.getByRole('button', { name: 'Slet' }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Opret sagsbehandler' }),
  ).toBeFocused();
  await expect(page.getByRole('status')).toHaveText(
    'Sagsbehandleren Anne Müller er slettet.',
  );
  expect(deleteRequests).toBe(1);
}

test('removes a caseworker only after confirmation', verifyConfirmedDeletion);

/**
 * Rejects the caseworker deletion request with a conflict response.
 * @param route - The intercepted caseworker request
 * @returns A promise that resolves after sending the response
 */
async function rejectDeletion(route: Route): Promise<void> {
  expect(route.request().method()).toBe('DELETE');
  await route.fulfill({ status: 409 });
}

/**
 * Verifies that the caseworker card remains visible after a rejected deletion.
 * @param props - The Playwright fixtures containing the page
 * @returns A promise that resolves when the assertions pass
 */
async function verifyRejectedDeletion({ page }: { page: Page }): Promise<void> {
  await page.route(workerEndpoint, rejectDeletion);

  await page.setViewportSize({ width: 320, height: 720 });
  const directory = page.getByRole('list', { name: 'Sagsbehandlere' });
  const card = directory.getByRole('listitem').filter({ hasText: 'SB001' });
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(
    card.getByRole('heading', { name: 'Anne Müller' }),
  ).toBeVisible();
  await expect(card).toContainText('Medarbejdernummer');
  await expect(card).toContainText('E-mail');
  await expect(card).toContainText('Superbruger');
  const deleteButton = card.getByRole('button', {
    name: 'Slet Anne Müller',
    exact: true,
  });
  const updateButton = card.getByRole('button', {
    name: 'Opdater Anne Müller',
    exact: true,
  });
  await expect(deleteButton).toBeVisible();
  await expect(updateButton).toBeVisible();
  const widths = await page.evaluate(
    /**
     * Measures whether the document is wider than the mobile viewport.
     * @returns The document width and its visible width
     */
    () => ({
      content: document.documentElement.scrollWidth,
      viewport: document.documentElement.clientWidth,
    }),
  );
  expect(widths.content).toBeLessThanOrEqual(widths.viewport);
  const cardBounds = await card.boundingBox();
  const deleteBounds = await deleteButton.boundingBox();
  const updateBounds = await updateButton.boundingBox();
  expect(cardBounds).not.toBeNull();
  expect(deleteBounds).not.toBeNull();
  expect(updateBounds).not.toBeNull();
  if (!cardBounds || !deleteBounds || !updateBounds) {
    throw new Error('The caseworker actions have no rendered bounds');
  }
  expect(deleteBounds.x + deleteBounds.width).toBeLessThanOrEqual(
    cardBounds.x + cardBounds.width,
  );
  expect(updateBounds.x + updateBounds.width).toBeLessThanOrEqual(
    cardBounds.x + cardBounds.width,
  );

  await deleteButton.click();
  const dialog = page.getByRole('dialog', { name: 'Slet sagsbehandler' });
  await dialog.getByRole('button', { name: 'Slet' }).click();
  await expect(dialog.getByRole('alert')).toHaveText(
    'Sagsbehandleren kan ikke slettes, fordi det ville bryde en regel.',
  );
  await expect(dialog.getByRole('button', { name: 'Annuller' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(deleteButton).toBeFocused();
  await expect(card).toBeVisible();
}

test(
  'keeps the caseworker when the API rejects deletion',
  verifyRejectedDeletion,
);

/**
 * Checks that a temporary server error allows another deletion attempt.
 * @param props - The Playwright fixtures containing the page
 * @returns A promise that resolves when the deletion succeeds
 */
async function verifyDeletionRetry({ page }: { page: Page }): Promise<void> {
  let attempts = 0;
  await page.route(
    workerEndpoint,
    /**
     * Fails the first request and accepts the retry.
     * @param route - The intercepted deletion request
     * @returns A promise that resolves after sending the response
     */
    async (route) => {
      attempts += 1;
      await route.fulfill({ status: attempts === 1 ? 500 : 204 });
    },
  );

  await page.getByRole('button', { name: 'Slet Anne Müller' }).click();
  const dialog = page.getByRole('dialog', { name: 'Slet sagsbehandler' });
  const confirm = dialog.getByRole('button', { name: 'Slet', exact: true });
  await confirm.click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect(dialog).toBeHidden();
  expect(attempts).toBe(2);
}

test('retries deletion after a temporary server error', verifyDeletionRetry);
