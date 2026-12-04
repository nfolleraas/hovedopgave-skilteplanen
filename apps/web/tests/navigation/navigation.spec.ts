import { expect, type Page, test } from '@playwright/test';

/**
 * Gives a navigation test a verified application session.
 * @param page - The page whose session check should succeed.
 * @returns A promise that resolves when the route fixture is installed.
 */
async function mockAccessSession(page: Page): Promise<void> {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      json: {
        subject: 'navigation-test',
        actor: 'APPLICANT',
        tokenUse: 'ACCESS',
      },
    }),
  );
}

test('dashboard renders Danish translations and keyboard skip link', async ({
  page,
}) => {
  await mockAccessSession(page);
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Ansøgningsplatformen', exact: true }),
  ).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'da');
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('link', { name: 'Spring til hovedindhold' }),
  ).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
});

test('English preference survives a reload', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('i18nextLng', 'en'));
  await page.route('**/api/auth/me', (route) => route.fulfill({ status: 401 }));
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Log in' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.reload();
  await expect(page.getByRole('banner')).toHaveCount(0);
  await expect(page.getByRole('tab', { name: 'MitID' })).toBeVisible();
});

/**
 * Checks that applicant tabs select the matching MitID start endpoint.
 * @param options - The browser page fixture.
 * @returns A promise that resolves after both flows and keyboard switching are checked.
 */
async function checkMitidApplicantTabs({
  page,
}: {
  page: Page;
}): Promise<void> {
  await page.route('**/api/auth/me', (route) => route.fulfill({ status: 401 }));
  await page.goto('/login');
  const privateTab = page.getByRole('tab', { name: 'Privat', exact: true });
  const businessTab = page.getByRole('tab', { name: 'Erhverv', exact: true });
  await expect(privateTab).toHaveAttribute('aria-selected', 'true');
  await expect(
    page.getByRole('link', { name: 'Log ind med MitID Privat', exact: true }),
  ).toHaveAttribute('href', '/api/auth/mitid/private/start');

  await businessTab.click();
  await expect(businessTab).toHaveAttribute('aria-selected', 'true');
  await expect(
    page.getByRole('link', { name: 'Log ind med MitID Erhverv', exact: true }),
  ).toHaveAttribute('href', '/api/auth/mitid/business/start');

  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  await expect(privateTab).toBeFocused();
  await expect(privateTab).toHaveAttribute('aria-selected', 'true');
  await expect(
    page.getByRole('link', { name: 'Log ind med MitID Privat', exact: true }),
  ).toBeVisible();
}

test('MitID applicant tabs select the login flow', checkMitidApplicantTabs);

test('unsupported detected languages fall back to English', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ locale: 'fr-FR', baseURL });
  try {
    const page = await context.newPage();
    // The detector also reads the HTML language after browser preferences.
    await page.route('**/login', async (route) => {
      const response = await route.fetch();
      const html = await response.text();
      await route.fulfill({
        response,
        body: html.replace('lang="da"', 'lang="fr"'),
      });
    });
    await page.goto('/login');
    await expect(
      page.getByRole('heading', { name: 'Log in', exact: true }),
    ).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  } finally {
    await context.close();
  }
});

test('unknown route displays translated not-found page', async ({ page }) => {
  await mockAccessSession(page);
  await page.goto('/missing-page');
  await expect(
    page.getByRole('heading', { name: 'Siden blev ikke fundet' }),
  ).toBeVisible();
  const dashboard = page.getByRole('link', { name: 'Dashboard', exact: true });
  await dashboard.click();
  await expect(page).toHaveURL('/');
  await expect(dashboard).toHaveAttribute('aria-current', 'page');
});

for (const path of ['/kontaktpersoner', '/beskeder']) {
  test(`${path} supports direct navigation and reload`, async ({ page }) => {
    await mockAccessSession(page);
    await page.goto(path);
    await page.reload();
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('contentinfo')).toBeVisible();
  });
}
