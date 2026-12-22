import { type BrowserContext, expect, type Page, test } from '@playwright/test';

type LoginNoticeFixtures = {
  page: Page;
  context: BrowserContext;
  baseURL?: string;
};

const notices = [
  [
    'provider-unavailable',
    'Loginservicen er i øjeblikket utilgængelig. Prøv igen senere.',
  ],
  ['cancelled', 'Login blev afbrudt. Du kan prøve igen.'],
  ['forbidden', 'Din konto har ikke adgang. Kontakt din administrator.'],
  ['failed', 'Login kunne ikke gennemføres. Prøv igen.'],
  [
    'session-unavailable',
    'Kunne ikke kontrollere din session hos Skilteplanen. Prøv igen.',
  ],
  ['authenticated', 'Din session er udløbet. Log ind igen.'],
] as const;

for (const [result, message] of notices) {
  /**
   * Verifies that a known login outcome is consumed into page state exactly once.
   * @param options - The page, browser context, and configured application URL.
   * @returns A promise that resolves after checking display and cookie cleanup.
   */
  async function checkLoginNotice({
    page,
    context,
    baseURL,
  }: LoginNoticeFixtures): Promise<void> {
    if (!baseURL) throw new Error('A browser base URL is required.');
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({ status: 401 }),
    );
    await page.route('**/api/auth/municipality/choices', (route) =>
      route.fulfill({ json: [] }),
    );
    await context.addCookies([
      {
        name: 'sk_login_result',
        value: result,
        domain: new URL(baseURL).hostname,
        path: '/login',
        sameSite: 'Lax',
      },
    ]);
    await page.goto('/login');
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    await expect(page).toHaveURL('/login');
    expect(
      (await context.cookies()).find(
        (cookie) => cookie.name === 'sk_login_result',
      ),
    ).toBeUndefined();
    await page.getByRole('button', { name: 'Luk besked' }).click();
    await expect(page.getByText(message, { exact: true })).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('tab', { name: 'MitID' })).toBeVisible();
    await expect(page.getByText(message, { exact: true })).toHaveCount(0);
  }

  test(
    `stores ${result} in component state and consumes the handoff`,
    checkLoginNotice,
  );
}

/**
 * Verifies that unrecognized notice values are discarded without rendering them.
 * @param options - The page, browser context, and configured application URL.
 * @returns A promise that resolves after checking validation and cookie cleanup.
 */
async function checkUnknownNotice({
  page,
  context,
  baseURL,
}: LoginNoticeFixtures): Promise<void> {
  if (!baseURL) throw new Error('A browser base URL is required.');
  await page.route('**/api/auth/me', (route) => route.fulfill({ status: 401 }));
  await page.route('**/api/auth/municipality/choices', (route) =>
    route.fulfill({ json: [] }),
  );
  await context.addCookies([
    {
      name: 'sk_login_result',
      value: 'untrusted-notice',
      domain: new URL(baseURL).hostname,
      path: '/login',
    },
  ]);
  await page.goto('/login');
  await expect(page.getByRole('tab', { name: 'MitID' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page).toHaveURL('/login');
  expect(
    (await context.cookies()).find(
      (cookie) => cookie.name === 'sk_login_result',
    ),
  ).toBeUndefined();
}

test(
  'discards unrecognized notices without displaying arbitrary text',
  checkUnknownNotice,
);

for (const [tab, service, label] of [
  ['Privat', 'MitID', 'Log ind med MitID Privat'],
  ['Erhverv', 'MitID Erhverv', 'Log ind med MitID Erhverv'],
]) {
  /**
   * Verifies that an unreachable MitID service is named after returning to login.
   * @param options - The browser page fixture.
   * @returns A promise that resolves after verifying and dismissing the alert.
   */
  async function checkNamedMitidService({
    page,
  }: LoginNoticeFixtures): Promise<void> {
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({ status: 401 }),
    );
    await page.route('**/api/auth/municipality/choices', (route) =>
      route.fulfill({ json: [] }),
    );
    await page.route('**/api/auth/mitid/*/start', (route) =>
      route.fulfill({
        status: 302,
        headers: {
          Location: '/login',
          'Set-Cookie':
            'sk_login_result=provider-unavailable; Path=/login; Max-Age=60; SameSite=Lax',
        },
      }),
    );
    await page.goto('/login');
    await page.getByRole('tab', { name: tab, exact: true }).click();
    await page.getByRole('link', { name: label, exact: true }).click();
    await expect(page).toHaveURL('/login');
    await expect(page.getByRole('alert')).toHaveText(
      `${service} er i øjeblikket utilgængelig. Prøv igen senere.`,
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
  }

  test(
    `names the unreachable ${service} service in a dismissible alert`,
    checkNamedMitidService,
  );
}
