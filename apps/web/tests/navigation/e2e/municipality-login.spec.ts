import { expect, type Page, test } from '@playwright/test';

/**
 * Supplies public municipality choices without an authenticated session.
 * @param page - The browser page receiving the endpoint fixtures.
 * @returns A promise that resolves after opening municipality login.
 */
async function openMunicipalityLogin(page: Page): Promise<void> {
  await page.route('**/api/auth/me', (route) => route.fulfill({ status: 401 }));
  await page.route('**/api/auth/municipality/choices', (route) =>
    route.fulfill({
      json: [
        { id: 10025, name: 'Aarhus' },
        { id: 10017, name: 'Odense' },
      ],
    }),
  );
  await page.route('**/api/auth/municipality/start?*', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<p>Municipal login started</p>',
    }),
  );
  await page.goto('/login');
  await page.getByRole('tab', { name: 'Kommune', exact: true }).click();
}

/**
 * Verifies that selecting a municipality requires confirmation before login.
 * @param options - The browser page fixture.
 * @returns A promise that resolves after navigating to the selected login endpoint.
 */
async function checkMunicipalitySelection({
  page,
}: {
  page: Page;
}): Promise<void> {
  await openMunicipalityLogin(page);
  const search = page.getByRole('combobox');
  const continueButton = page.getByRole('button', {
    name: 'Fortsæt til kommunens login',
  });
  await expect(continueButton).toBeDisabled();
  await search.click();
  await expect(page.getByRole('option')).toHaveCount(2);
  await expect(page.getByRole('option', { name: 'København' })).toHaveCount(0);
  await search.fill('aar');
  await expect(page.getByRole('option')).toHaveCount(1);
  await page.getByRole('option', { name: 'Aarhus', exact: true }).click();
  await expect(page).toHaveURL('/login');
  await expect(search).toHaveValue('Aarhus');
  await expect(continueButton).toBeEnabled();
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(continueButton).toBeDisabled();
  await search.fill('aar');
  await page.getByRole('option', { name: 'Aarhus', exact: true }).click();
  await continueButton.click();
  await expect(page).toHaveURL(
    /\/api\/auth\/municipality\/start\?municipalityId=10025$/,
  );
}

/**
 * Verifies that keyboard users confirm their selection before starting login.
 * @param options - The browser page fixture.
 * @returns A promise that resolves after keyboard navigation to municipal login.
 */
async function checkMunicipalityKeyboard({
  page,
}: {
  page: Page;
}): Promise<void> {
  await openMunicipalityLogin(page);
  const search = page.getByRole('combobox');
  await search.fill('oden');
  await search.press('ArrowDown');
  await search.press('Enter');
  await expect(page).toHaveURL('/login');
  await expect(search).toHaveValue('Odense');
  const continueButton = page.getByRole('button', {
    name: 'Fortsæt til kommunens login',
  });
  await expect(continueButton).toBeEnabled();
  await search.press('Tab');
  await expect(continueButton).toBeFocused();
  await continueButton.press('Enter');
  await expect(page).toHaveURL(
    /\/api\/auth\/municipality\/start\?municipalityId=10017$/,
  );
}

test(
  'municipality login filters all public choices and starts the selected login',
  checkMunicipalitySelection,
);
test(
  'municipality login supports keyboard selection',
  checkMunicipalityKeyboard,
);

/**
 * Verifies that the selected municipality survives an unsuccessful login redirect.
 * @param options - The browser page fixture.
 * @returns A promise that resolves after verifying and dismissing the named error.
 */
async function checkNamedMunicipalityError({
  page,
}: {
  page: Page;
}): Promise<void> {
  await openMunicipalityLogin(page);
  await page.route(
    '**/api/auth/municipality/start?*',

    (route) =>
      route.fulfill({
        status: 302,
        headers: {
          Location: '/login',
          'Set-Cookie':
            'sk_login_result=provider-unavailable; Path=/login; Max-Age=60; SameSite=Lax',
        },
      }),
  );
  await page.getByRole('combobox').fill('oden');
  await page.getByRole('option', { name: 'Odense', exact: true }).click();
  await page
    .getByRole('button', { name: 'Fortsæt til kommunens login' })
    .click();
  await expect(page).toHaveURL('/login');
  await expect(page.getByRole('alert')).toHaveText(
    'Odense Kommune er i øjeblikket utilgængelig. Prøv igen senere.',
  );
  expect(
    (await page.context().cookies()).filter((cookie) =>
      ['sk_login_result', 'sk_login_service'].includes(cookie.name),
    ),
  ).toHaveLength(0);
  const close = page.getByRole('button', { name: 'Luk besked' });
  await close.focus();
  await close.press('Enter');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole('tab', { name: 'MitID', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
}

test(
  'names the unreachable municipality in a dismissible alert',
  checkNamedMunicipalityError,
);
