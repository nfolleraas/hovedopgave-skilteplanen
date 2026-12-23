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
  await page.goto('/profil');
  await expect(page).toHaveURL('/login');
  await expect(
    page.getByRole('heading', { name: 'Log ind', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Åbn brugermenu' }).click();
  await expect(page.getByRole('menu')).toBeVisible();
  await expect(page.getByRole('menuitemradio')).toHaveCount(2);
  await expect(page.getByRole('menuitem')).toHaveCount(0);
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
   * Checks that registered applicants cannot reopen either registration form.
   * @param options - The browser fixture for the test.
   * @returns A promise resolving after all route variants redirect home.
   */
  async function checkRegistrationRedirect({
    page,
  }: {
    page: Page;
  }): Promise<void> {
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({ json: accessSession }),
    );
    await page.route('**/api/applicants/me', (route) =>
      route.fulfill({ json: { name: 'Anna' } }),
    );

    for (const entryPath of [path, `${path}/`, path.toUpperCase()]) {
      await page.goto(entryPath);
      await expect(page).toHaveURL('/');
    }
  }

  test(
    `redirects access sessions home from ${applicantType} registration`,
    checkRegistrationRedirect,
  );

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
        json: {
          ...accessSession,
          tokenUse: 'ONBOARDING',
          applicantType,
          ...(applicantType === 'Business' && { cvrNumber: '93644300' }),
        },
      }),
    );

    for (const entryPath of [
      path,
      `${path}/`,
      path.toUpperCase(),
      '/login',
      '/profil',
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
  await expect(page).toHaveURL('/login');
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
 * Checks that only the original onboarding account retains unsaved edits.
 * @param options - The browser fixture for the registration form.
 * @returns A promise resolving after both focus checks complete.
 */
async function checkRegistrationSwitch({
  page,
}: {
  page: Page;
}): Promise<void> {
  let subject = 'registration-one';
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      json: {
        ...accessSession,
        subject,
        tokenUse: 'ONBOARDING',
        applicantType: 'Private',
      },
    }),
  );
  await page.goto('/opret-privat');
  const name = page.getByRole('textbox', { name: 'Navn', exact: true });
  await name.fill('Anna Jensen');

  const refreshed = page.waitForResponse('**/api/auth/me');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await refreshed;
  await expect(name).toHaveValue('Anna Jensen');

  subject = 'registration-two';
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(name).toHaveValue('');
}

test(
  'resets private registration when accounts change',
  checkRegistrationSwitch,
);

/**
 * Checks that changing roles reloads drafts even when subject IDs coincide.
 * @param options - The browser fixture for the application overview.
 * @returns A promise resolving after the previous drafts disappear.
 */
async function checkDraftSwitch({ page }: { page: Page }): Promise<void> {
  let actor = 'ADMINISTRATOR';
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ json: { ...accessSession, actor } }),
  );
  await page.route('**/api/road-permit/drafts', (route) =>
    route.fulfill({
      json: [{ caseNumber: '123', title: actor, canResume: true }],
    }),
  );
  await page.goto('/opret-ansoegning');
  await expect(page.getByRole('link', { name: 'ADMINISTRATOR' })).toBeVisible();

  actor = 'APPLICANT';
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.getByRole('link', { name: 'APPLICANT' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'ADMINISTRATOR' })).toHaveCount(
    0,
  );
}

test('reloads drafts when the session actor changes', checkDraftSwitch);

/**
 * Verifies that a provider callback with an access session opens the homepage.
 * @param options - The browser fixture for the test.
 * @returns A promise that resolves after verifying the homepage.
 */
async function checkProviderLogin({ page }: { page: Page }): Promise<void> {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ json: accessSession }),
  );

  await page.route('**/api/applicants/me', (route) =>
    route.fulfill({ json: { name: 'Søren Lund' } }),
  );
  await page.goto('/login');
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page.getByText('Velkommen, Søren Lund!')).toBeVisible();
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
  await page.route('**/api/administrators/me', (route) =>
    route.fulfill({ json: { name: 'Emma Holm' } }),
  );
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
  await expect(page.getByText('Velkommen, Emma Holm!')).toBeVisible();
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

/**
 * Checks the municipal greeting and fallback when a later profile read fails.
 * @param options - Browser fixture for the signed-in case worker.
 * @returns A promise resolving after both greetings are verified.
 */
async function checkWorkerGreeting({ page }: { page: Page }): Promise<void> {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      json: { ...accessSession, actor: 'CASE_WORKER', municipalityId: 10017 },
    }),
  );
  await page.route('**/api/case-workers/me', (route) =>
    route.fulfill({ json: { name: 'Ida Møller' } }),
  );
  await page.goto('/');
  await expect(page.getByText('Velkommen, Ida Møller!')).toBeVisible();
  await page.route('**/api/case-workers/me', (route) =>
    route.fulfill({ status: 503 }),
  );
  const failed = page.waitForResponse('**/api/case-workers/me');
  await page.reload();
  await failed;
  await expect(
    page.getByText('Velkommen til Ansøgningsplatformen'),
  ).toBeVisible();
}

test(
  'welcomes a case worker and handles missing profile data',
  checkWorkerGreeting,
);

/**
 * Keeps the greeting visible while refreshing the same account's profile.
 * @param options - The browser fixture for the signed-in user.
 * @returns A promise resolving after checking pending and completed refreshes.
 */
async function checkGreetingRefresh({ page }: { page: Page }): Promise<void> {
  const greetingErrors: string[] = [];
  page.on('console', (message) => {
    if (
      message.type() === 'error' &&
      message.text().includes('Home page greeting refresh failed')
    ) {
      greetingErrors.push(message.text());
    }
  });
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ json: accessSession }),
  );
  await page.route('**/api/applicants/me', (route) =>
    route.fulfill({ json: { name: 'Søren Lund' } }),
  );
  await page.goto('/');
  await expect(page.getByText('Velkommen, Søren Lund!')).toBeVisible();

  let finishRefresh: (() => void) | undefined;
  const pending = new Promise<void>((resolve) => {
    finishRefresh = resolve;
  });
  await page.route('**/api/applicants/me', async (route) => {
    await pending;
    await route.fulfill({ json: { name: 'Søren Jensen' } });
  });
  const refresh = page.waitForRequest('**/api/applicants/me');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await refresh;
  try {
    await expect(page.getByText('Velkommen, Søren Lund!')).toBeVisible();
  } finally {
    finishRefresh?.();
  }
  await expect(page.getByText('Velkommen, Søren Jensen!')).toBeVisible();
  expect(greetingErrors).toHaveLength(0);

  await page.route('**/api/applicants/me', (route) =>
    route.fulfill({ status: 503 }),
  );
  const failed = page.waitForResponse('**/api/applicants/me');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await failed;
  await expect.poll(() => greetingErrors.length).toBe(1);
  await expect(page.getByText('Velkommen, Søren Jensen!')).toBeVisible();

  await page.route('**/api/auth/me', (route) =>
    route.fulfill({ json: { ...accessSession, subject: 'another-account' } }),
  );
  const switched = page.waitForResponse('**/api/applicants/me');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await switched;
  await expect(
    page.getByText('Velkommen til Ansøgningsplatformen'),
  ).toBeVisible();
  await expect(page.getByText('Velkommen, Søren Jensen!')).toHaveCount(0);
}

test('preserves the greeting during session refreshes', checkGreetingRefresh);
