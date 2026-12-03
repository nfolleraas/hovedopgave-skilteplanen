import { expect, type Page, test } from '@playwright/test';

const accessSession = {
  subject: 'navigation-test',
  actor: 'APPLICANT',
  tokenUse: 'ACCESS',
};

/**
 * Verifies that a signed-out visitor cannot open a protected route.
 * @param options - The browser fixture for the test.
 * @returns A promise that resolves after verifying the redirect.
 */
async function checkSignedOutRedirect({ page }: { page: Page }): Promise<void> {
  await page.route('**/api/auth/me', (route) => route.fulfill({ status: 401 }));
  await page.goto('/beskeder');
  await expect(page).toHaveURL('/login');
  await expect(page.getByRole('banner')).toHaveCount(0);
  await expect(
    page.getByRole('heading', { name: 'Log ind', exact: true }),
  ).toBeVisible();
}

test('redirects signed-out visitors to login', checkSignedOutRedirect);

for (const { applicantType, path, heading } of [
  {
    applicantType: 'Private',
    path: '/opret-privat',
    heading: 'Opret privatansøger',
  },
  {
    applicantType: 'Business',
    path: '/opret-erhverv',
    heading: 'Opret erhvervsansøger',
  },
]) {
  /**
   * Verifies that the onboarding session reaches its matching registration form.
   * @param options - The browser fixture for the test.
   * @returns A promise that resolves after verifying the form on each entry path.
   */
  async function checkOnboardingRedirect({
    page,
  }: {
    page: Page;
  }): Promise<void> {
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        json: { ...accessSession, tokenUse: 'ONBOARDING', applicantType },
      }),
    );

    for (const entryPath of [
      path,
      '/login?result=registration-required',
      '/beskeder',
    ]) {
      await page.goto(entryPath);
      await expect(page).toHaveURL(path);
      await expect(page.getByRole('heading', { name: heading })).toBeVisible();
    }
  }

  test(
    `opens the registration form for ${applicantType} onboarding`,
    checkOnboardingRedirect,
  );
}

/**
 * Verifies that a session-check failure leaves the protected page inaccessible.
 * @param options - The browser fixture for the test.
 * @returns A promise that resolves after verifying the error notice.
 */
async function checkUnavailable({ page }: { page: Page }): Promise<void> {
  await page.route('**/api/auth/me', (route) => route.fulfill({ status: 503 }));
  await page.goto('/kontaktpersoner');
  await expect(page).toHaveURL('/login?result=session-unavailable');
  await expect(page.getByRole('alert')).toContainText(
    'Kunne ikke kontrollere din session',
  );
}

test('blocks protected routes when the session check fails', checkUnavailable);

/**
 * Verifies that returning to the platform rechecks the current session.
 * @param options - The browser fixture for the test.
 * @returns A promise that resolves after verifying the expired-session redirect.
 */
async function checkFocus({ page }: { page: Page }): Promise<void> {
  let signedIn = true;
  await page.route('**/api/auth/me', (route) =>
    signedIn
      ? route.fulfill({ json: accessSession })
      : route.fulfill({ status: 401 }),
  );

  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: 'Ansøgningsplatformen', exact: true }),
  ).toBeVisible();
  signedIn = false;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page).toHaveURL('/login');
}

test('rechecks the session when the platform regains focus', checkFocus);

/**
 * Verifies that a provider callback with an access session opens the homepage.
 * @param options - The browser fixture for the test.
 * @returns A promise that resolves after verifying the homepage.
 */
async function checkProviderLogin({ page }: { page: Page }): Promise<void> {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ json: accessSession }),
  );

  await page.goto('/login?result=authenticated');
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('banner')).toBeVisible();
}

test(
  'opens the homepage after a successful provider login',
  checkProviderLogin,
);

/**
 * Verifies that a successful administrator form submission opens the homepage.
 * @param options - The browser fixture for the test.
 * @returns A promise that resolves after verifying the homepage.
 */
async function checkAdminLogin({ page }: { page: Page }): Promise<void> {
  let signedIn = false;
  await page.route('**/api/auth/me', (route) =>
    signedIn
      ? route.fulfill({ json: { ...accessSession, actor: 'ADMINISTRATOR' } })
      : route.fulfill({ status: 401 }),
  );
  await page.route('**/api/auth/admin/login', (route) => {
    signedIn = true;
    return route.fulfill({ status: 204 });
  });

  await page.goto('/login');
  await page.getByRole('tab', { name: 'Administrator' }).click();
  await page
    .getByRole('textbox', { name: 'E-mail' })
    .fill('admin@example.test');
  await page.getByLabel('Adgangskode').fill('test-password');
  await page.getByRole('button', { name: 'Log ind', exact: true }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('banner')).toBeVisible();
}

test(
  'opens the homepage after a successful administrator login',
  checkAdminLogin,
);

/**
 * Verifies the progress dialog, a failed logout, and a successful retry.
 * @param options - The browser fixture for the test.
 * @returns A promise that resolves after verifying the session and dialog states.
 */
async function checkLogout({ page }: { page: Page }): Promise<void> {
  let signedIn = true;
  await page.route('**/api/auth/me', (route) =>
    signedIn
      ? route.fulfill({ json: accessSession })
      : route.fulfill({ status: 401 }),
  );
  let logoutAttempts = 0;
  let finishFirstRequest: (() => void) | undefined;
  const firstRequest = new Promise<void>((resolve) => {
    finishFirstRequest = resolve;
  });
  await page.route('**/api/auth/logout', async (route) => {
    expect(route.request().method()).toBe('POST');
    logoutAttempts += 1;
    if (logoutAttempts === 1) {
      await firstRequest;
      await route.fulfill({ status: 503 });
      return;
    }
    signedIn = false;
    await route.fulfill({ status: 204 });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Åbn brugermenu' }).click();
  await page.getByRole('menuitem', { name: 'Log af' }).click();
  const dialog = page.getByRole('dialog', { name: 'Log af' });
  try {
    await expect(dialog.getByRole('status')).toContainText('Logger ud');
  } finally {
    finishFirstRequest?.();
  }
  await expect(dialog.getByRole('alert')).toContainText('Kunne ikke logge ud');
  await expect(page).toHaveURL('/');
  await dialog.getByRole('button', { name: 'Prøv igen' }).click();
  await expect(page).toHaveURL('/login');
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('tab', { name: 'MitID' })).toBeVisible();
}

test('logs out from the navbar and offers a retry on failure', checkLogout);
