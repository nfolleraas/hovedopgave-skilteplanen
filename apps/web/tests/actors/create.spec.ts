import { expect, test } from '@playwright/test';
import {
  actor,
  openActorStep,
  saveApplication,
  startApplication,
} from './actors.helpers';

test('navigation opens actors and expands their details', async ({ page }) => {
  await startApplication(page);
  const toggle = page.getByRole('button', { name: actor.name, exact: true });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText(actor.email, { exact: true })).toBeVisible();
  await expect(page.getByText('Vestergade 10, 5000 Odense C')).toBeVisible();
  await toggle.click();
  await expect(page.getByText(actor.email, { exact: true })).toBeHidden();
});

test('empty list allows creation, validates input, and cancels within the actor step', async ({
  page,
}) => {
  await page.route('**/api/actors?*', (route) => route.fulfill({ json: [] }));
  await startApplication(page, []);
  await expect(
    page.getByText('Der er endnu ingen aktører på ansøgningen.'),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Opret aktør', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Opret aktør' })).toBeVisible();
  await page.getByRole('button', { name: 'Gem aktør', exact: true }).click();
  await expect(page.getByText('Vælg en rolle.', { exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Rolle' })).toBeFocused();
  await page.getByRole('button', { name: 'Annuller', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Aktør', exact: true }),
  ).toBeVisible();
});

test('creates an actor for the current application without leaving its step', async ({
  page,
}) => {
  await page.route('https://adressevaelger.dk/husnumre/soeg?*', (route) =>
    route.fulfill({
      json: {
        status: 'ok',
        fund: [
          {
            type: 'husnummer',
            id: actor.address.uuid,
            titel: 'Vestergade 10, 5000 Odense C',
          },
        ],
      },
    }),
  );
  await page.route(
    `https://adressevaelger.dk/husnumre/${actor.address.uuid}?*`,
    (route) =>
      route.fulfill({
        json: {
          status: 'ok',
          husnummer: {
            status: '3',
            vejnavn: actor.address.street,
            husnummertekst: actor.address.houseNumber,
            postnummer: {
              postnr: actor.address.postalCode,
              navn: actor.address.city,
            },
          },
        },
      }),
  );
  await startApplication(page, []);
  const applicationURL = page.url();
  let actorRequests = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/actors'))
      actorRequests++;
  });
  await page.getByRole('button', { name: 'Opret aktør', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Opret aktør' });
  await editor.getByRole('combobox', { name: 'Rolle' }).click();
  await page.getByRole('option', { name: 'Privat', exact: true }).click();
  await editor
    .getByRole('textbox', { name: 'Navn', exact: false })
    .fill(actor.name);
  await editor
    .getByRole('textbox', { name: 'Telefonnummer' })
    .fill(actor.phoneNumber);
  await editor
    .getByRole('textbox', { name: 'E-mail', exact: false })
    .fill(actor.email);
  await editor
    .getByRole('combobox', { name: 'Adresse', exact: false })
    .fill('Vestergade');
  const lookup = page.waitForResponse(
    `https://adressevaelger.dk/husnumre/${actor.address.uuid}?*`,
  );
  await page
    .getByRole('option', { name: 'Vestergade 10, 5000 Odense C' })
    .click();
  await lookup;
  await editor.getByRole('button', { name: 'Gem aktør', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: actor.name, exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(applicationURL);
  expect(actorRequests).toBe(0);
  await saveApplication(page);
  await page.reload();
  await openActorStep(page);
  await expect(
    page.getByRole('button', { name: actor.name, exact: true }),
  ).toBeVisible();
});

test('placeholder application routes are no longer available', async ({
  page,
}) => {
  for (const path of [
    '/ansoegning/legacy-case',
    '/ansoegning/legacy-case/actors/create',
    `/ansoegning/legacy-case/actors/${actor.uuid}/edit`,
    '/ansoegning/actors/create',
    `/ansoegning/actors/${actor.uuid}/edit`,
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole('heading', { name: 'Siden blev ikke fundet' }),
    ).toBeVisible();
  }
});

test('failed draft saving retains actor input and allows retry', async ({
  page,
}) => {
  const caseNumber = await startApplication(page);
  await page.route(
    `**/api/road-permit/${caseNumber}`,
    (route) =>
      route.request().method() === 'PATCH'
        ? route.fulfill({ status: 503 })
        : route.continue(),
    { times: 1 },
  );
  await page.getByRole('button', { name: 'Gem kladde', exact: true }).click();
  await expect(page.getByText('Anna Jensen', { exact: true })).toBeVisible();
  await saveApplication(page);
  await page.reload();
  await openActorStep(page);
  await expect(
    page.getByRole('button', { name: actor.name, exact: true }),
  ).toBeVisible();
});
