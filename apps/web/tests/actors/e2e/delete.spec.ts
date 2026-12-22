import { expect, test } from '@playwright/test';
import {
  actor,
  openActorStep,
  saveApplication,
  startApplication,
} from '../actors.helpers';

test.use({ storageState: `${process.env.PLAYWRIGHT_SESSION_DIR}/applicant` });

test('delete requires confirmation and restores focus after success', async ({
  page,
}) => {
  let deleteRequests = 0;
  page.on('request', (request) => {
    if (request.method() === 'DELETE' && request.url().includes('/api/actors/'))
      deleteRequests++;
  });
  await startApplication(page);
  await page.getByRole('button', { name: `Slet ${actor.name}` }).click();
  const dialog = page.getByRole('dialog', { name: 'Bekræft sletning' });
  await expect(dialog).toContainText(actor.name);
  await dialog.getByRole('button', { name: 'Annuller' }).click();
  await expect(dialog).toBeHidden();
  expect(deleteRequests).toBe(0);
  await page.getByRole('button', { name: `Slet ${actor.name}` }).click();
  await dialog.getByRole('button', { name: 'Slet', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByText('Der er endnu ingen aktører på ansøgningen.'),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Opret aktør', exact: true }),
  ).toBeFocused();
  expect(deleteRequests).toBe(0);
  await saveApplication(page);
  await expect(
    page.getByRole('button', { name: actor.name, exact: true }),
  ).toHaveCount(0);
  await page.reload();
  await openActorStep(page);
  await expect(
    page.getByText('Der er endnu ingen aktører på ansøgningen.'),
  ).toBeVisible();
});

test('unsaved actor removal leaves the saved draft available on reload', async ({
  page,
}) => {
  await startApplication(page);
  await saveApplication(page);
  await page.getByRole('button', { name: `Slet ${actor.name}` }).click();
  const dialog = page.getByRole('dialog', { name: 'Bekræft sletning' });
  await dialog.getByRole('button', { name: 'Slet', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('button', { name: actor.name, exact: true }),
  ).toHaveCount(0);
  await page.reload();
  await openActorStep(page);
  await expect(
    page.getByRole('button', { name: actor.name, exact: true }),
  ).toBeVisible();
});
