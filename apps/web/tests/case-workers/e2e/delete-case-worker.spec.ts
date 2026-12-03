import { expect, test } from '@playwright/test';

const workerEndpoint = '**/api/case-workers/SB001';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/case-workers', (route) =>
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
});

test('removes a caseworker only after confirmation', async ({ page }) => {
  const row = page.getByRole('row', { name: /SB001/ });
  const dialog = page.getByRole('dialog', { name: 'Slet sagsbehandler' });
  let deleteRequests = 0;
  await page.route(workerEndpoint, async (route) => {
    expect(route.request().method()).toBe('DELETE');
    deleteRequests += 1;
    await expect(
      dialog.getByRole('button', { name: 'Sletter…' }),
    ).toBeDisabled();
    await route.fulfill({ status: 204 });
  });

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
});

test('keeps the caseworker when the API rejects deletion', async ({ page }) => {
  const row = page.getByRole('row', { name: /SB001/ });
  await page.route(workerEndpoint, async (route) => {
    expect(route.request().method()).toBe('DELETE');
    await route.fulfill({ status: 409 });
  });

  await page.setViewportSize({ width: 320, height: 720 });
  const deleteButton = row.getByRole('button', {
    name: 'Slet Anne Müller',
    exact: true,
  });
  const updateButton = row.getByRole('button', {
    name: 'Opdater Anne Müller',
    exact: true,
  });
  await expect(deleteButton).toBeVisible();
  await expect(updateButton).toBeVisible();
  const cellBounds = await row.getByRole('cell').last().boundingBox();
  const deleteBounds = await deleteButton.boundingBox();
  const updateBounds = await updateButton.boundingBox();
  expect(cellBounds).not.toBeNull();
  expect(deleteBounds).not.toBeNull();
  expect(updateBounds).not.toBeNull();
  if (!cellBounds || !deleteBounds || !updateBounds) {
    throw new Error('The caseworker actions have no rendered bounds');
  }
  expect(deleteBounds.x + deleteBounds.width).toBeLessThanOrEqual(
    cellBounds.x + cellBounds.width,
  );
  expect(updateBounds.x + updateBounds.width).toBeLessThanOrEqual(
    cellBounds.x + cellBounds.width,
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
  await expect(row).toBeVisible();
});
