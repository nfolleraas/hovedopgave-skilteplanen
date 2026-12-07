import { expect, test } from '@playwright/test';
import { municipality } from './municipality.fixture';

test('creates a municipality from the administrator form' /**
 * Checks validation, save errors, and successful submission in the administrator form.
 * @param options - The Playwright fixtures
 * @returns A promise that resolves after the browser assertions
 */, async ({ page }) => {
  await page.route(
    'https://adressevaelger.dk/husnumre/soeg?*' /**
     * Supplies the selectable address fixture.
     * @param route - The intercepted address request
     * @returns A promise that resolves after sending the suggestion
     */,
    (route) =>
      route.fulfill({
        json: {
          status: 'ok',
          fund: [
            {
              id: municipality.addressId,
              titel: 'Vestergade 2, 5000 Odense C',
              type: 'husnummer',
            },
          ],
        },
      }),
  );

  await page.route(
    '**/api/municipalities' /**
     * Simulates a temporary API outage.
     * @param route - The intercepted save request
     * @returns A promise that resolves after sending the error
     */,
    (route) => route.fulfill({ status: 503 }),
  );

  await page.goto('/admin/kommuner/opret');
  await expect(
    page.getByRole('heading', { name: 'Opret kommune' }),
  ).toBeVisible();

  const name = page.getByRole('textbox', { name: 'Kommunens navn' });
  const region = page.getByRole('combobox', { name: 'Region' });
  const address = page.getByRole('combobox', { name: 'Adresse' });
  await page.getByRole('button', { name: 'Gem kommune' }).click();
  await expect(name).toHaveAccessibleDescription(
    'Indtast kommunens navn med bogstaver og mellemrum.',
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

  const save = page.getByRole('button', { name: 'Gem kommune' });
  await save.click();
  await expect(page.getByRole('alert')).toHaveText(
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
    'Den angivne e-mailadresse kan ikke bruges. Indtast en anden e-mailadresse.',
  );
  await expect(name).toHaveValue(municipality.name);

  await page.route(
    '**/api/municipalities' /**
     * Returns the saved municipality fixture.
     * @param route - The intercepted save request
     * @returns A promise that resolves after sending the saved record
     */,
    (route) => route.fulfill({ status: 201, json: municipality }),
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
  await expect(page.getByRole('alert')).toHaveText('Kommunen er oprettet');
  await expect(name).toHaveValue('');
  await expect(address).toHaveValue('');
});
