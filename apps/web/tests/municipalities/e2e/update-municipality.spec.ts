import { expect, type Page, test } from '@playwright/test';
import { mockAddressSearch, municipality } from './municipality.fixture';

test.use({ storageState: `${process.env.PLAYWRIGHT_SESSION_DIR}/worker` });

/**
 * Checks that municipality details can be edited from the caseworker sidebar.
 * @param props - The Playwright fixtures containing the page
 * @returns A promise that resolves when the operation completes
 */
async function verifyMunicipalityUpdate({
  page,
}: {
  page: Page;
}): Promise<void> {
  await page.route(
    '**/api/municipalities/7',
    /**
     * Mocks the read and update requests for the municipality.
     * @param route - The intercepted municipality request
     * @returns A promise that resolves when the operation completes
     */
    async (route) => {
      const request = route.request();

      if (request.method() === 'PATCH') {
        await route.fulfill({
          json: {
            ...municipality,
            email: 'ny-kontakt@example.test',
          },
        });
        return;
      }

      await route.fulfill({ json: municipality });
    },
  );

  await mockAddressSearch(page, {
    ...municipality.address,
    uuid: 'new-address',
    houseNumber: '4',
  });

  await page.goto('/sagsbehandler/kommuner/7');
  const sidebar = page.getByRole('navigation', { name: 'Sagsbehandling' });
  const edit = sidebar.getByRole('link', {
    name: 'Opdater kommuneoplysninger',
  });
  await edit.click();
  await expect(page).toHaveURL(/\/sagsbehandler\/kommuner\/7\/opdater$/);
  await expect(
    page.getByRole('heading', { name: 'Testkommune' }),
  ).toBeVisible();

  const email = page.getByRole('textbox', { name: 'E-mail' });
  const phone = page.getByRole('textbox', { name: 'Telefonnummer' });
  const address = page.getByRole('combobox', { name: 'Adresse' });
  const save = page.getByRole('button', { name: 'Gem ændringer' });
  const cancel = page.getByRole('link', { name: 'Annuller' });
  await expect(cancel).toHaveAttribute('href', '/sagsbehandler/kommuner/7');

  await expect(email).toHaveValue(municipality.email);
  await expect(address).toHaveValue('Vestergade 2, 5000 Odense C');
  await expect(save).toBeDisabled();
  await expect(
    page.getByText('Der er ingen ændringer at gemme.'),
  ).toBeVisible();

  await phone.fill('8765432');
  await save.click();
  await expect(phone).toHaveAccessibleDescription(
    'Telefonnummeret skal bestå af 8 cifre.',
  );
  await phone.fill('87654321');
  await expect(save).toBeEnabled();
  await phone.fill(municipality.phoneNumber);
  await expect(save).toBeDisabled();

  await address.fill('Vestergade 4');
  await expect(save).toBeDisabled();
  await page
    .getByRole('option', { name: 'Vestergade 4, 5000 Odense C' })
    .click();
  await expect(save).toBeEnabled();
  await cancel.click();
  await expect(page).toHaveURL(/\/sagsbehandler\/kommuner\/7$/);
  await expect(page.getByText('Vestergade 2, 5000 Odense C')).toBeVisible();
  await edit.click();
  await expect(address).toHaveValue('Vestergade 2, 5000 Odense C');
  await expect(save).toBeDisabled();

  await email.fill('kladde@example.test');
  await expect(save).toBeEnabled();
  await cancel.click();
  await expect(page.getByText(municipality.email)).toBeVisible();
  await edit.click();
  await expect(email).toHaveValue(municipality.email);
  await expect(save).toBeDisabled();

  await email.fill('ny-kontakt@example.test');
  const requestPromise = page.waitForRequest(
    /**
     * Matches the municipality update request triggered by the form.
     * @param request - The outgoing browser request
     * @returns Whether the request updates the fixture municipality
     */
    (request) =>
      request.method() === 'PATCH' &&
      request.url().endsWith('/api/municipalities/7'),
  );
  await save.click();
  expect((await requestPromise).postDataJSON()).toEqual({
    email: 'ny-kontakt@example.test',
    expected: { email: municipality.email },
  });
  await expect(page.getByText('Kommuneoplysningerne er gemt.')).toBeVisible();
  await expect(email).toHaveValue('ny-kontakt@example.test');
  await expect(save).toBeDisabled();
  await cancel.click();
  await expect(page.getByText('ny-kontakt@example.test')).toBeVisible();
}

test(
  'updates municipality details from the caseworker sidebar',
  verifyMunicipalityUpdate,
);

/**
 * Checks that keyboard submission preserves the draft after a validation error.
 * @param props - The Playwright fixtures containing the page
 * @returns A promise that resolves when the operation completes
 */
async function verifyKeyboardSubmissionValidation({
  page,
}: {
  page: Page;
}): Promise<void> {
  let validationCode = 'invalidPostalCode';
  let responseStatus = 400;
  await page.route(
    '**/api/municipalities/7',
    /**
     * Returns fixture data for reads and a validation error for updates.
     * @param route - The intercepted municipality request
     * @returns A promise that resolves when the operation completes
     */
    async (route) => {
      if (route.request().method() === 'PATCH') {
        await route.fulfill({
          status: responseStatus,
          json: { code: validationCode },
        });
        return;
      }

      await route.fulfill({ json: municipality });
    },
  );

  await page.goto('/sagsbehandler/kommuner/7/opdater');
  await expect(
    page.getByRole('heading', { name: 'Testkommune' }),
  ).toBeVisible();
  const heading = page.getByRole('heading', {
    name: 'Opdater kommuneoplysninger',
  });
  await expect(heading).toBeFocused();
  await expect(heading).toHaveCSS('outline-style', 'solid');

  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('textbox', { name: 'Telefonnummer' }),
  ).toBeFocused();
  await page.keyboard.press('Tab');
  const email = page.getByRole('textbox', { name: 'E-mail' });
  await expect(email).toBeFocused();
  await expect(email).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.insertText('kladde@example.test');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('combobox', { name: 'Adresse' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Annuller' })).toBeFocused();
  await page.keyboard.press('Tab');
  const saveButton = page.getByRole('button', { name: 'Gem ændringer' });
  await expect(saveButton).toBeFocused();
  await expect(saveButton).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');

  await expect(page.getByRole('alert')).toHaveText(
    'Vælg en adresse med et postnummer på 4 cifre.',
  );
  await expect(email).toHaveValue('kladde@example.test');

  validationCode = 'emailInUse';
  await saveButton.click();
  await expect(email).toHaveAccessibleDescription(
    'E-mailadressen bruges allerede af en anden kommune.',
  );

  validationCode = 'phoneNumberInUse';
  await saveButton.click();
  await expect(
    page.getByRole('textbox', { name: 'Telefonnummer' }),
  ).toHaveAccessibleDescription(
    'Telefonnummeret bruges allerede af en anden kommune.',
  );

  responseStatus = 500;
  await saveButton.click();
  await expect(page.getByRole('alert')).toContainText(
    'Klik på Gem ændringer igen om lidt.',
  );
  await expect(email).toHaveValue('kladde@example.test');
  await expect(saveButton).toBeEnabled();

  responseStatus = 409;
  validationCode = 'staleMunicipality';
  await saveButton.click();
  await expect(page.getByRole('alert')).toContainText(
    'Kopiér dine indtastninger, og genindlæs siden',
  );
  await expect(email).toHaveValue('kladde@example.test');
}

test(
  'shows a specific validation error and keeps the draft when saving by keyboard',
  verifyKeyboardSubmissionValidation,
);
