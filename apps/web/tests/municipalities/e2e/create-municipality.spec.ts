import { expect, test } from '@playwright/test';
import { mockAddressSearch, municipality } from './municipality.fixture';

test('creates a municipality from the administrator form' /**
 * Checks validation, save errors, and successful submission in the administrator form.
 * @param options - The Playwright fixtures
 * @returns A promise that resolves after the browser assertions
 */, async ({ page }) => {
  let municipalityCreated = false;
  let superUserCreated = false;
  const eligibleMunicipality = { id: 8, name: 'Tidligere kommune' };
  const existingMunicipality = { id: 9, name: 'Anden kommune' };

  await mockAddressSearch(page);

  await page.route(
    '**/api/municipalities' /**
     * Serves the overview list and simulates a temporary save outage.
     * @param route - The intercepted save request
     * @returns A promise that resolves after sending the error
     */,
    (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({
            json: [
              eligibleMunicipality,
              existingMunicipality,
              ...(municipalityCreated ? [municipality] : []),
            ],
          })
        : route.fulfill({ status: 503 }),
  );

  await page.route(
    '**/api/municipalities/first-superuser/municipalities',
    /**
     * Serves an existing municipality alongside the creation form.
     * @param route - The request for eligible municipalities
     * @returns A promise that resolves after sending the choices
     */
    (route) =>
      route.fulfill({
        json: [
          eligibleMunicipality,
          ...(municipalityCreated && !superUserCreated ? [municipality] : []),
        ],
      }),
  );
  await page.goto('/admin/kommuner/opret');
  await expect(page).toHaveURL(/\/admin\/kommuner$/);
  await expect(
    page.getByRole('heading', { name: 'Kommuner', level: 1 }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Kommuner', exact: true }),
  ).toHaveAttribute('aria-current', 'page');
  const setup = page.getByRole('region', { name: 'Kommuneoversigt' });
  const picker = setup.getByRole('combobox', { name: 'Kommune' });
  await picker.fill('Anden');
  const existingOption = page.getByRole('option', { name: /Anden kommune/ });
  await expect(existingOption.getByText('Har superbruger')).toBeVisible();
  await expect(existingOption.locator('svg')).toHaveCount(1);
  await existingOption.click();
  await expect(
    setup.getByRole('button', { name: 'Opret første superbruger' }),
  ).toBeDisabled();
  await picker.fill('Tidligere');
  const eligibleOption = page.getByRole('option', {
    name: /Tidligere kommune/,
  });
  await expect(eligibleOption.getByText('Mangler superbruger')).toBeVisible();
  await expect(eligibleOption.locator('svg')).toHaveCount(1);
  await eligibleOption.click();
  await expect(
    setup.getByRole('button', { name: 'Opret første superbruger' }),
  ).toBeEnabled();
  const creation = page.getByRole('region', { name: 'Opret kommune' });
  await expect(
    page.getByRole('heading', { name: 'Opret kommune' }),
  ).toBeVisible();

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
    (route) =>
      route.request().method() === 'GET'
        ? route.fallback()
        : route.fulfill({ status: 409, json: { code: 'nameInUse' } }),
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
    (route) =>
      route.request().method() === 'GET'
        ? route.fallback()
        : route.fulfill({ status: 409, json: { code: 'emailInUse' } }),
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
    (route) =>
      route.request().method() === 'GET'
        ? route.fallback()
        : route.fulfill({ status: 409, json: { code: 'addressInUse' } }),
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
      if (route.request().method() === 'GET') return route.fallback();
      municipalityCreated = true;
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
  await save.click();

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
  ).toBeVisible();
  await expect(
    page.getByText(municipality.region, { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(municipality.email, { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(municipality.phoneNumber, { exact: true }),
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
      superUserCreated = true;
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
  await createSuperUser.click();
  const dialog = page.getByRole('dialog', { name: 'Opret første superbruger' });
  await expect(dialog).toHaveAccessibleDescription(municipality.name);
  await expect(
    dialog.getByText(municipality.email, { exact: true }),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Annuller' }).click();
  await expect(createSuperUser).toBeFocused();
  await createSuperUser.click();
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
  const refreshedChoices = page.waitForResponse(
    /**
     * Waits for the eligibility refresh triggered after saving a superuser.
     * @param response - An incoming browser response
     * @returns Whether it belongs to the eligibility request
     */
    (response) =>
      response
        .url()
        .endsWith('/api/municipalities/first-superuser/municipalities'),
  );
  await dialog.getByRole('button', { name: 'Opret', exact: true }).click();
  await expect(page.getByText('Superbrugeren er oprettet.')).toBeVisible();
  await refreshedChoices;
  await expect(dialog).toBeHidden();
  await picker.fill(municipality.name);
  const completedOption = page.getByRole('option', {
    name: new RegExp(municipality.name),
  });
  await expect(completedOption.getByText('Har superbruger')).toBeVisible();
  await completedOption.click();
  await expect(
    setup.getByRole('button', { name: 'Opret første superbruger' }),
  ).toBeDisabled();
  await page.getByRole('button', { name: 'Opret en anden kommune' }).click();
  await expect(name).toHaveValue('');
  await expect(address).toHaveValue('');
});
