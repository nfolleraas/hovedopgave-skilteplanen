import { expect, test } from '@playwright/test';
import { mockAddressSearch, municipality } from './municipality.fixture';

test.use({
  storageState: `${process.env.PLAYWRIGHT_SESSION_DIR}/administrator`,
});

test('creates a municipality from the administrator form' /**
 * Checks validation, save errors, and successful submission in the administrator form.
 * @param options - The Playwright fixtures
 * @returns A promise that resolves after the browser assertions
 */, async ({ page }) => {
  await mockAddressSearch(page);
  const rows: (typeof municipality)[] = [];
  await page.route(
    '**/api/administrators/municipalities',
    /**
     * Returns the municipalities saved during this test.
     * @param route - The list request.
     * @returns A promise that resolves after responding.
     */
    (route) => route.fulfill({ json: rows }),
  );

  await page.route(
    '**/api/municipalities' /**
     * Simulates a temporary API outage.
     * @param route - The intercepted save request
     * @returns A promise that resolves after sending the error
     */,
    (route) => route.fulfill({ status: 503 }),
  );

  await page.goto('/admin');
  await page.getByRole('link', { name: /^Kommuner/ }).click();
  await expect(page).toHaveURL(/\/admin\/kommuner$/);
  const open = page.getByRole('button', { name: 'Opret kommune' });
  const creation = page.getByRole('dialog', { name: 'Opret kommune' });
  await open.click();
  await expect(creation).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/kommuner$/);
  await page.keyboard.press('Escape');
  await expect(creation).toBeHidden();
  await expect(open).toBeFocused();
  await open.click();

  const name = page.getByRole('textbox', { name: 'Kommunens navn' });
  const region = page.getByRole('combobox', { name: 'Region' });
  const address = page.getByRole('combobox', { name: 'Adresse' });
  const nameInput = name.locator('..');
  const addressInput = address.locator('..');
  expect((await addressInput.boundingBox())?.height).toBe(
    (await nameInput.boundingBox())?.height,
  );
  await name.focus();
  await page.keyboard.press('Tab');
  await expect(region).toBeFocused();
  await expect(region).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Shift+Tab');
  await expect(name).toBeFocused();
  await expect(name).toHaveCSS('outline-style', 'solid');

  await page.getByRole('button', { name: 'Opret kommune' }).click();
  await expect(name).toHaveAccessibleDescription('Indtast kommunens navn.');
  await expect(region).toHaveAccessibleDescription(
    'Vælg kommunens region fra listen.',
  );
  await expect(
    page.getByRole('textbox', { name: 'Telefonnummer' }),
  ).toHaveAccessibleDescription('Telefonnummeret skal bestå af 8 cifre.');
  await expect(
    page.getByRole('textbox', { name: 'E-mail' }),
  ).toHaveAccessibleDescription('Indtast en gyldig e-mailadresse.');
  await expect(address).toHaveAccessibleDescription(
    'Søg efter vejnavn og husnummer, og vælg den fulde adresse fra listen.',
  );
  for (const invalidName of ['Ærø 2', 'Ærø 😊', 'Ærø-Kommune']) {
    await name.fill(invalidName);
    expect(
      await name.evaluate(
        /**
         * Checks whether the name violates the input pattern.
         * @param input - The municipality name input
         * @returns Whether the input pattern rejects the value
         */
        (input: HTMLInputElement) => input.validity.patternMismatch,
      ),
    ).toBe(true);
  }
  await name.fill('Ærø Kommune');
  expect(
    await name.evaluate(
      /**
       * Reads the browser validation state for the field.
       * @param input - The form input
       * @returns Whether the current field value is valid
       */
      (input: HTMLInputElement) => input.validity.valid,
    ),
  ).toBe(true);
  await name.fill(municipality.name);
  await region.click();
  await page.getByRole('option', { name: municipality.region }).click();
  await page
    .getByRole('textbox', { name: 'Telefonnummer' })
    .fill(municipality.phoneNumber);
  const email = page.getByRole('textbox', { name: 'E-mail' });
  for (const invalidEmail of ['kontakt😊@example.dk', 'kontakt@example']) {
    await email.fill(invalidEmail);
    expect(
      await email.evaluate(
        /**
         * Reads the browser validation state for the field.
         * @param input - The form input
         * @returns Whether the current field value is valid
         */
        (input: HTMLInputElement) => input.validity.valid,
      ),
    ).toBe(false);
  }
  await email.fill('kontakt+test@post.example.dk');
  expect(
    await email.evaluate(
      /**
       * Reads the browser validation state for the field.
       * @param input - The form input
       * @returns Whether the current field value is valid
       */
      (input: HTMLInputElement) => input.validity.valid,
    ),
  ).toBe(true);
  await email.fill(municipality.email);
  await address.fill('Vestergade 2');
  await page
    .getByRole('option', { name: 'Vestergade 2, 5000 Odense C' })
    .click();
  await expect(address).toHaveAccessibleDescription(
    'Skriv mindst 3 tegn for at søge.',
  );

  const save = page.getByRole('button', { name: 'Opret kommune' });
  await save.click();
  await expect(creation.getByRole('alert')).toHaveText(
    'Kommunen kunne ikke oprettes på grund af et forbindelsesproblem. Prøv igen om lidt.',
  );
  await expect(email).toHaveValue(municipality.email);

  await page.route(
    '**/api/municipalities' /**
     * Simulates a duplicate municipality name.
     * @param route - The intercepted save request
     * @returns A promise that resolves after sending the conflict
     */,
    (route) => route.fulfill({ status: 409, json: { code: 'nameInUse' } }),
  );
  await save.click();
  await expect(name).toHaveAccessibleDescription(
    'Der findes allerede en kommune med det navn. Gå til den eksisterende kommune for at ændre dens oplysninger.',
  );
  await expect(address).toHaveValue('Vestergade 2, 5000 Odense C');

  await page.route(
    '**/api/municipalities' /**
     * Simulates a duplicate email address.
     * @param route - The intercepted save request
     * @returns A promise that resolves after sending the conflict
     */,
    (route) => route.fulfill({ status: 409, json: { code: 'emailInUse' } }),
  );
  await save.click();
  await expect(email).toHaveAccessibleDescription(
    'E-mailadressen bruges allerede af en anden kommune.',
  );
  await expect(name).toHaveValue(municipality.name);

  await page.route(
    '**/api/municipalities',
    /**
     * Simulates an address already used by another municipality.
     * @param route - The intercepted save request
     * @returns A promise that resolves after sending the conflict
     */
    (route) => route.fulfill({ status: 409, json: { code: 'addressInUse' } }),
  );
  await save.click();
  await expect(address).toHaveAccessibleDescription(
    'Adressen bruges allerede af en anden kommune. Vælg en anden adresse.',
  );
  await expect(name).toHaveValue(municipality.name);

  await page.route(
    '**/api/municipalities' /**
     * Returns the saved municipality fixture.
     * @param route - The intercepted save request
     * @returns A promise that resolves after sending the saved record
     */,
    (route) => {
      rows.push(municipality);
      return route.fulfill({ status: 201, json: municipality });
    },
  );
  const requestPromise = page.waitForRequest(
    /**
     * Matches the outgoing municipality creation request.
     * @param request - A browser request
     * @returns Whether this is the create request
     */
    (request) =>
      request.method() === 'POST' &&
      request.url().endsWith('/api/municipalities'),
  );
  await save.focus();
  await page.keyboard.press('Enter');

  expect((await requestPromise).postDataJSON()).toEqual({
    name: municipality.name,
    region: municipality.region,
    phoneNumber: municipality.phoneNumber,
    email: municipality.email,
    address: {
      street: 'Vestergade',
      houseNumber: '2',
      postalCode: '5000',
      city: 'Odense C',
    },
  });
  await expect(creation.getByRole('alert')).toHaveText('Kommunen er oprettet');
  await expect(
    page.getByRole('heading', { name: municipality.name }),
  ).toBeFocused();
  await expect(
    creation.getByText(municipality.region, { exact: true }),
  ).toBeVisible();
  await expect(
    creation.getByText(municipality.email, { exact: true }),
  ).toBeVisible();
  await expect(
    creation.getByText(municipality.phoneNumber, { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Vestergade 2, 5000 Odense C', { exact: true }),
  ).toBeVisible();

  await page.route(
    '**/api/municipalities/7/first-superuser',
    /**
     * Verifies the request and simulates saving the first superuser.
     * @param route - The intercepted superuser creation request
     * @returns A promise that resolves after sending the saved caseworker
     */
    async (route) => {
      expect(route.request().method()).toBe('POST');
      expect(route.request().postDataJSON()).toEqual({
        employeeNumber: 'TEST7',
        name: 'Test Superbruger',
        email: 'superbruger@example.test',
        phoneNumber: '12345678',
        isSuperUser: true,
      });
      await route.fulfill({
        status: 201,
        json: {
          employeeNumber: 'TEST7',
          name: 'Test Superbruger',
          email: 'superbruger@example.test',
          phoneNumber: '12345678',
          municipalityId: municipality.id,
          isSuperUser: true,
        },
      });
    },
  );

  const createSuperUser = creation.getByRole('button', {
    name: 'Opret første superbruger',
  });
  const createAnother = creation.getByRole('button', {
    name: 'Opret en anden kommune',
  });
  await page.keyboard.press('Tab');
  await expect(createAnother).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(createSuperUser).toBeFocused();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Opret første superbruger' });
  await expect(dialog).toHaveAccessibleDescription(municipality.name);
  await expect(
    dialog.getByText(municipality.email, { exact: true }),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(createSuperUser).toBeFocused();
  await page.keyboard.press('Enter');
  // Wait for the opening transition before its callback focuses the name field.
  await expect(dialog.locator('..')).toHaveCSS('opacity', '1');
  await expect(
    dialog.getByRole('textbox', { name: 'Navn', exact: true }),
  ).toBeFocused();
  await dialog
    .getByRole('textbox', { name: 'Navn', exact: true })
    .fill('Test Superbruger');
  await dialog
    .getByRole('textbox', { name: 'Medarbejdernummer' })
    .fill('TEST7');
  await dialog
    .getByRole('textbox', { name: 'E-mail' })
    .fill('superbruger@example.test');
  await dialog.getByRole('textbox', { name: 'Telefonnummer' }).fill('12345678');
  await expect(dialog.getByLabel(/adgangskode/i)).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Opret', exact: true }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Superbrugeren er oprettet.')).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(createSuperUser).toHaveCount(0);
  await expect(createAnother).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(name).toBeFocused();
  await expect(name).toHaveValue('');
  await expect(address).toHaveValue('');
  await page.keyboard.press('Escape');
  const table = page.getByRole('table', { name: 'Kommuner' });
  await expect(table.getByRole('cell')).toHaveText([
    String(municipality.id),
    municipality.name,
    municipality.region,
    municipality.email,
    municipality.phoneNumber,
  ]);
});
