import { expect, type Locator, type Page, test } from '@playwright/test';
import type { SavedActor } from '../../src/pages/actors-page/actor.types.js';
import { actor, openActorStep, startApplication } from './actors.helpers';

test.use({ storageState: `${process.env.PLAYWRIGHT_SESSION_DIR}/applicant` });

/**
 * Answers the address search with the test actor's address.
 * @param page - The page whose address requests are answered
 * @returns A promise that resolves once the routes are set up
 */
async function routeAddressLookup(page: Page): Promise<void> {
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
}

/**
 * Fills the actor editor's name, phone, email and address.
 * @param page - The page with the actor editor
 * @param editor - The actor editor dialog
 * @param details - The actor whose details are filled in
 * @returns A promise that resolves once the address is chosen
 */
async function fillActorDetails(
  page: Page,
  editor: Locator,
  details: SavedActor,
): Promise<void> {
  await editor.getByLabel(/^Navn/).fill(details.name);
  await editor
    .getByRole('textbox', { name: 'Telefonnummer' })
    .fill(details.phoneNumber);
  await editor
    .getByRole('textbox', { name: 'E-mail', exact: false })
    .fill(details.email);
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
}

test.beforeEach(async ({ page }) => {
  await page.route('**/api/actors?*', (route) =>
    route.fulfill({ json: [actor] }),
  );
});

test('navigation opens actors and expands their details', async ({ page }) => {
  const actorRequest = page.waitForRequest('**/api/actors?*');
  const caseNumber = await startApplication(page);
  expect(
    new URL((await actorRequest).url()).searchParams.get('caseNumber'),
  ).toBe(caseNumber);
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
  await startApplication(page);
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
  let created = false;
  await page.route('**/api/actors?*', (route) =>
    route.fulfill({ json: created ? [actor] : [] }),
  );
  await routeAddressLookup(page);
  const caseNumber = await startApplication(page);
  const applicationURL = page.url();
  await page.route('**/api/actors', async (route) => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().postDataJSON()).toMatchObject({
      applicationCaseNumber: caseNumber,
      role: actor.role,
      name: actor.name,
      email: actor.email,
      phoneNumber: actor.phoneNumber,
      address: {
        street: actor.address.street,
        houseNumber: actor.address.houseNumber,
        postalCode: actor.address.postalCode,
        city: actor.address.city,
      },
    });
    created = true;
    await route.fulfill({ status: 201, json: actor });
  });
  await page.getByRole('button', { name: 'Opret aktør', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Opret aktør' });
  await editor.getByRole('combobox', { name: 'Rolle' }).click();
  await page.getByRole('option', { name: 'Privat', exact: true }).click();
  await fillActorDetails(page, editor, actor);
  await editor.getByRole('button', { name: 'Gem aktør', exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: actor.name, exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(applicationURL);
  expect(created).toBe(true);
  await page.reload();
  await openActorStep(page);
  await expect(
    page.getByRole('button', { name: actor.name, exact: true }),
  ).toBeVisible();
});

test('opens a new contact person form when a non-private actor is created', async ({
  page,
}) => {
  const company: SavedActor = {
    ...actor,
    name: 'Graveselskabet A/S',
    role: 'Contractor',
    cvrNumber: '12345678',
    department: 'Anlæg',
  };
  await page.route('**/api/actors?*', (route) => route.fulfill({ json: [] }));
  await routeAddressLookup(page);
  await page.route('**/api/v1/search/fuzzy/Grav?limit=8', (route) =>
    route.fulfill({
      json: [{ name: company.name, cvr_number: company.cvrNumber }],
    }),
  );
  await page.route(`https://apicvr.dk/api/v1/${company.cvrNumber}`, (route) =>
    route.fulfill({ json: { vat: company.cvrNumber, name: company.name } }),
  );
  await startApplication(page);
  await page.route('**/api/actors', (route) =>
    route.fulfill({ status: 201, json: company }),
  );
  await page.getByRole('button', { name: 'Opret aktør', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Opret aktør' });
  await editor.getByRole('combobox', { name: 'Rolle' }).click();
  await page.getByRole('option', { name: 'Entreprenør', exact: true }).click();
  await editor.getByRole('combobox', { name: /^Navn/ }).fill('Grav');
  await page.getByRole('option', { name: company.name, exact: false }).click();
  await expect(editor.getByLabel(/^CVR-nummer/)).toHaveValue('12345678');
  await fillActorDetails(page, editor, company);
  await editor
    .getByRole('textbox', { name: 'Afdeling', exact: false })
    .fill(company.department ?? '');
  await editor.getByRole('button', { name: 'Gem aktør', exact: true }).click();
  await expect(editor).toHaveCount(0);

  const contactDialog = page.getByRole('dialog', { name: 'Ny kontaktperson' });
  await expect(contactDialog.getByRole('heading')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(contactDialog).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: company.name, exact: true }),
  ).toHaveAttribute('aria-expanded', 'true');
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

test('failed actor load can be retried', async ({ page }) => {
  let unavailable = true;
  await page.route('**/api/actors?*', (route) =>
    route.fulfill({
      status: unavailable ? 503 : 200,
      json: unavailable ? { message: 'Unavailable' } : [actor],
    }),
  );
  await startApplication(page);
  await expect(page.getByRole('alert')).toContainText(
    'Aktørerne kunne ikke hentes.',
  );
  await expect(
    page.getByRole('button', { name: 'Opret aktør', exact: true }),
  ).toBeDisabled();
  unavailable = false;
  await page.getByRole('button', { name: 'Prøv igen' }).click();
  await expect(
    page.getByRole('button', { name: actor.name, exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});
