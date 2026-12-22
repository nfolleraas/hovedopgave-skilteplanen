import { expect, test } from '@playwright/test';
import type { SavedActor } from '../../../src/pages/actors-page/actor.types.js';
import {
  actor,
  openActorStep,
  saveApplication,
  startApplication,
} from '../actors.helpers';

test.use({ storageState: `${process.env.PLAYWRIGHT_SESSION_DIR}/applicant` });

test('edit saves changed details and returns to the actor list', async ({
  page,
}) => {
  await startApplication(page);
  await page.getByRole('button', { name: `Opdater ${actor.name}` }).click();
  await expect(page.getByRole('combobox', { name: 'Rolle' })).toBeDisabled();
  await page
    .getByRole('textbox', { name: 'Navn', exact: false })
    .fill('Anna Hansen');
  await page
    .getByRole('button', { name: 'Opdater aktør', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await saveApplication(page);
  await page.reload();
  await openActorStep(page);
  await expect(
    page.getByRole('button', { name: 'Anna Hansen', exact: true }),
  ).toBeVisible();
});

test('unsaved actor edits do not replace the saved snapshot', async ({
  page,
}) => {
  await startApplication(page);
  await saveApplication(page);
  await page.getByRole('button', { name: `Opdater ${actor.name}` }).click();
  await page
    .getByRole('textbox', { name: 'Navn', exact: false })
    .fill('Anna Hansen');
  await page
    .getByRole('button', { name: 'Opdater aktør', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await openActorStep(page);
  await expect(
    page.getByRole('button', { name: actor.name, exact: true }),
  ).toBeVisible();
});

test('business actor saves only after CVR API confirmation', async ({
  page,
}) => {
  const businessActor: SavedActor = {
    ...actor,
    role: 'Contractor',
    cvrNumber: '12345678',
    department: 'Anlæg',
  };
  let lookupStatus = 404;
  let actorWrites = 0;
  await page.route('https://apicvr.dk/api/v1/12345678', (route) =>
    route.fulfill({
      status: lookupStatus,
      json:
        lookupStatus === 200
          ? { vat: 12345678, name: businessActor.name }
          : { message: 'Lookup failed' },
    }),
  );
  page.on('request', (request) => {
    if (request.method() === 'PATCH' && request.url().includes('/api/actors/'))
      actorWrites++;
  });
  await startApplication(page, [businessActor]);
  await page.getByRole('button', { name: `Opdater ${actor.name}` }).click();
  const save = page.getByRole('button', { name: 'Opdater aktør', exact: true });
  for (const status of [404, 502]) {
    lookupStatus = status;
    await save.click();
    await expect(page.getByText(/CVR-nummeret skal bekræftes/)).toBeVisible();
    await expect(save).toBeEnabled();
    expect(actorWrites).toBe(0);
  }
  lookupStatus = 200;
  await save.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(actorWrites).toBe(0);
  await saveApplication(page);
});

for (const field of ['email', 'cvrNumber'] as const) {
  test(`duplicate ${field} is displayed on the actor form`, async ({
    page,
  }) => {
    const existing: SavedActor =
      field === 'email'
        ? actor
        : {
            ...actor,
            role: 'Contractor',
            cvrNumber: '12345678',
            department: 'Anlæg',
          };
    await page.route('https://apicvr.dk/api/v1/12345678', (route) =>
      route.fulfill({ json: { vat: 12345678, name: existing.name } }),
    );
    const message =
      field === 'email'
        ? 'En aktør med denne e-mailadresse findes allerede på ansøgningen.'
        : 'En aktør med dette CVR-nummer findes allerede på ansøgningen.';
    const other: SavedActor = {
      ...existing,
      uuid: '33333333-3333-4333-8333-333333333333',
      name: 'Another actor',
      ...(field === 'email'
        ? { email: 'another@example.com' }
        : { cvrNumber: '87654321' }),
    };
    await startApplication(page, [existing, other]);
    await page.getByRole('button', { name: `Opdater ${other.name}` }).click();
    await page
      .locator(`input[name="${field}"]`)
      .fill(existing[field] as string);
    await page
      .getByRole('button', { name: 'Opdater aktør', exact: true })
      .click();
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    const input = page.locator(`input[name="${field}"]`);
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveValue(existing[field] as string);
    await expect(
      page.getByText('Aktøren kunne ikke gemmes.', { exact: false }),
    ).toBeHidden();
  });
}
