import { readFile } from 'node:fs/promises';
import { expect, type Page, test } from '@playwright/test';

/**
 * Opens registration with a matching pending MitID session.
 * @param page - The isolated browser page.
 * @param route - The registration form path.
 * @returns A promise that resolves after navigation.
 */
async function openRegistration(page: Page, route: string): Promise<void> {
  const type = route === '/opret-privat' ? 'Private' : 'Business';
  const state = JSON.parse(
    await readFile(`${process.env.PLAYWRIGHT_SESSION_DIR}/${type}`, 'utf8'),
  );
  await page.context().addCookies(state.cookies);
  await page.goto(route);
}

const address = 'Vestergade 1, 8000 Aarhus C';

test.beforeEach(async ({ page }) => {
  await page.route('https://adressevaelger.dk/husnumre/soeg?*', (route) => {
    const query = new URL(route.request().url()).searchParams.get('tekst');
    return route.fulfill({
      json: {
        status: 'ok',
        fund: query?.startsWith('Ve')
          ? [
              { titel: 'Vestergade', type: 'navngivenvejpostnummer' },
              { id: 'test-house', titel: address, type: 'husnummer' },
            ]
          : [],
      },
    });
  });
  await page.route('https://adressevaelger.dk/husnumre/test-house?*', (route) =>
    route.fulfill({
      json: {
        status: 'ok',
        husnummer: {
          status: '3',
          vejnavn: 'Vestergade',
          husnummertekst: '1',
          postnummer: { postnr: '8000', navn: 'Aarhus C' },
        },
      },
    }),
  );
  await page.route('https://apicvr.dk/api/v1/12345678', (route) =>
    route.fulfill({
      json: {
        vat: 12345678,
        name: 'Eksempel A/S',
        phone: '+45 12 34 56 78',
        email: 'business+test@example.com',
        address: 'Vestergade 1',
        zipcode: 8000,
        city: 'Aarhus C',
      },
    }),
  );
});

for (const { route, applicantType, heading } of [
  {
    route: '/opret-privat',
    applicantType: 'Private',
    heading: 'Opret privatansøger',
  },
  {
    route: '/opret-erhverv',
    applicantType: 'Business',
    heading: 'Opret erhvervsansøger',
  },
]) {
  test(`creates a ${applicantType} applicant from the browser`, async ({
    page,
  }) => {
    await openRegistration(page, route);
    await expect(
      page.getByRole('heading', { level: 1, name: heading }),
    ).toBeVisible();
    const name = page.getByRole('textbox', { name: 'Navn', exact: true });
    const email = page.getByRole('textbox', { name: 'E-mail' });
    const cvr = page.getByRole('textbox', { name: 'CVR-nummer' });
    if (applicantType === 'Business') {
      await expect(cvr).toHaveValue('12345678');
      await expect(cvr).not.toBeEditable();
      await expect(name).toHaveValue('Eksempel A/S');
      await expect(email).toHaveValue('business+test@example.com');
      await expect(page.getByRole('combobox', { name: 'Adresse' })).toHaveValue(
        address,
      );
    } else {
      await expect(cvr).toHaveCount(0);
    }
    await name.fill('Søren 😊');
    expect(
      await name.evaluate((input: HTMLInputElement) => input.validity.valid),
    ).toBe(false);
    await email.fill('kontakt😊@example.dk');
    expect(
      await email.evaluate((input: HTMLInputElement) => input.validity.valid),
    ).toBe(false);
    await name.fill(heading);
    await page.getByRole('textbox', { name: 'Telefonnummer' }).fill('12345678');
    const emailAddress = `${applicantType.toLowerCase()}+test@example.com`;
    await email.fill(emailAddress);
    const addressField = page.getByRole('combobox', { name: 'Adresse' });
    await addressField.fill('Ves');
    await page.getByRole('option', { name: 'Vestergade', exact: true }).click();
    await expect(addressField).toHaveValue('Vestergade');
    await addressField.fill('Vestergade 1');
    await Promise.all([
      page.waitForResponse('https://adressevaelger.dk/husnumre/test-house?*'),
      page.getByRole('option', { name: address, exact: true }).click(),
    ]);

    const saved = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === '/api/applicants' &&
        response.request().method() === 'POST',
    );
    await page.getByRole('button', { name: 'Gem ansøger' }).click();
    const response = await saved;
    expect(response.status()).toBe(202);
    expect(await response.json()).toEqual({ status: 'received' });
    await expect(page.getByRole('status')).toHaveText(
      'Du er oprettet i systemet',
    );
    await page.getByRole('button', { name: 'Til forsiden' }).click();
    await expect(page).toHaveURL('/');
  });
}

test('shows specific messages when no address matches or saving fails', async ({
  page,
}) => {
  await page.route('**/api/applicants', (request) =>
    request.fulfill({
      status: 500,
      json: { message: 'Internal server error' },
    }),
  );

  await openRegistration(page, '/opret-privat');
  const addressField = page.getByRole('combobox', { name: 'Adresse' });
  await addressField.fill('Xyzqvej');
  await expect(addressField).toHaveAccessibleDescription(
    'Ingen adresser fundet. Kontrollér vejnavn, husnummer eller postnummer.',
  );
  await addressField.fill('Vestergade');
  await Promise.all([
    page.waitForResponse('https://adressevaelger.dk/husnumre/test-house?*'),
    page.getByRole('option', { name: address }).click(),
  ]);

  const email = page.getByRole('textbox', { name: 'E-mail' });
  await page
    .getByRole('textbox', { name: 'Navn', exact: true })
    .fill('Søren Ærø');
  await page.getByRole('textbox', { name: 'Telefonnummer' }).fill('12345678');
  await email.fill('test@example.dk');
  await page.getByRole('button', { name: 'Gem ansøger' }).click();

  await expect(page.getByRole('alert')).toHaveText(
    'Kunne ikke gemme ansøgeren. Prøv igen senere eller kontakt support.',
  );
  await expect(email).toHaveValue('test@example.dk');
});

/**
 * Provides an independent session for business cases that never submit.
 * @param page - The isolated browser page.
 * @returns A promise resolving when the session route is ready.
 */
async function mockBusinessSession(page: Page): Promise<void> {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      json: {
        subject: 'pending',
        actor: 'APPLICANT',
        tokenUse: 'ONBOARDING',
        applicantType: 'Business',
        cvrNumber: '12345678',
      },
    }),
  );
}

test('shows validation errors beside the applicant fields', async ({
  page,
}) => {
  await mockBusinessSession(page);
  await page.route('https://apicvr.dk/api/v1/12345678', (route) =>
    route.fulfill({ json: { vat: 12345678, name: 'Eksempel A/S' } }),
  );
  await page.goto('/opret-erhverv');
  await page.getByRole('textbox', { name: 'Navn', exact: true }).clear();
  await page.getByRole('button', { name: 'Gem ansøger' }).click();

  for (const [label, message] of [
    ['Navn', 'Indtast virksomhedens navn.'],
    ['Telefonnummer', 'Indtast et telefonnummer med præcis 8 cifre.'],
    ['E-mail', 'Indtast en gyldig e-mailadresse, fx navn@eksempel.dk.'],
  ]) {
    const field = page.getByRole('textbox', { name: label, exact: true });
    await expect(field).toHaveAccessibleDescription(message);
    await expect(field).toHaveAttribute('aria-invalid', 'true');
  }
  await expect(
    page.getByRole('combobox', { name: 'Adresse' }),
  ).toHaveAccessibleDescription('Vælg en adresse med husnummer fra listen.');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('shows a focus ring when entering applicant details by keyboard', async ({
  page,
}) => {
  await openRegistration(page, '/opret-privat');
  await page.getByRole('textbox', { name: 'Navn', exact: true }).focus();
  await page.keyboard.press('Tab');

  const phone = page.getByRole('textbox', { name: 'Telefonnummer' });
  await expect(phone).toBeFocused();
  await expect(phone).toHaveCSS('outline-style', 'solid');
  await expect(phone).toHaveCSS('outline-width', '2px');
  await expect(phone.locator('..')).toHaveCSS(
    'background-color',
    'rgba(21, 98, 173, 0.16)',
  );
});

test('retries a failed company lookup and shows English registration fields', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
  await mockBusinessSession(page);
  let unavailable = true;
  await page.route('https://apicvr.dk/api/v1/12345678', (route) =>
    unavailable ? route.fulfill({ status: 503 }) : route.fallback(),
  );
  await page.goto('/opret-erhverv');
  await expect(page.getByRole('alert')).toContainText(
    'The CVR number could not be verified.',
  );
  unavailable = false;
  await page.getByRole('button', { name: 'Try again' }).click();

  await expect(
    page.getByRole('heading', { name: 'Register as a business applicant' }),
  ).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Address' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'CVR number' })).toHaveValue(
    '12345678',
  );
});
