import { expect, type Page, test } from '@playwright/test';

for (const actor of ['APPLICANT', 'CASE_WORKER', 'ADMINISTRATOR']) {
  /**
   * Verifies that only administrators can open the administrator creation page.
   * @param options - The browser fixture for the selected actor.
   * @returns A promise resolving after the page or redirect is verified.
   */
  async function checkAdministratorAccess({
    page,
  }: {
    page: Page;
  }): Promise<void> {
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        json: {
          subject: 'actor-test',
          actor,
          tokenUse: 'ACCESS',
          ...(actor === 'CASE_WORKER' && { municipalityId: 10017 }),
        },
      }),
    );
    await page.goto('/admin/brugere/opret');

    if (actor === 'ADMINISTRATOR') {
      await expect(page).toHaveURL('/admin/brugere/opret');
      await expect(page.locator('#create-administrator-heading')).toBeVisible();
    } else {
      await expect(page).toHaveURL('/');
      await expect(page.getByRole('alert')).toContainText(
        'Navigationen blev blokeret',
      );
      await expect(page.locator('#create-administrator-heading')).toHaveCount(
        0,
      );
    }
  }

  test(`${actor} administrator route access`, checkAdministratorAccess);
}

/**
 * Verifies that denied applicants never load the case-worker directory data.
 * @param options - The browser fixture for the signed-in applicant.
 * @returns A promise resolving after the redirect and request check.
 */
async function checkCaseWorkerAccess({ page }: { page: Page }): Promise<void> {
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      json: {
        subject: 'actor-test',
        actor: 'APPLICANT',
        tokenUse: 'ACCESS',
      },
    }),
  );
  const workerRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/api/case-workers')) {
      workerRequests.push(request.url());
    }
  });

  await page.goto('/sagsbehandler/kommuner/1/sagsbehandlere');

  await expect(page).toHaveURL('/');
  await expect(
    page.getByRole('heading', { name: 'Ansøgningsplatformen', exact: true }),
  ).toBeVisible();
  expect(workerRequests).toEqual([]);
}

test(
  'blocks applicants before loading case-worker data',
  checkCaseWorkerAccess,
);

/**
 * Verifies that losing the administrator role removes access on revalidation.
 * @param options - The browser fixture for the changing session.
 * @returns A promise resolving after access is removed.
 */
async function checkActorChange({ page }: { page: Page }): Promise<void> {
  let actor = 'ADMINISTRATOR';
  await page.route('**/api/auth/me', (route) =>
    route.fulfill({
      json: { subject: 'actor-test', actor, tokenUse: 'ACCESS' },
    }),
  );
  await page.goto('/admin/brugere/opret');
  await expect(page.locator('#create-administrator-heading')).toBeVisible();

  actor = 'APPLICANT';
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));

  await expect(page).toHaveURL('/');
  await expect(page.locator('#create-administrator-heading')).toHaveCount(0);
}

test('rechecks actor access when the platform regains focus', checkActorChange);

/**
 * Verifies blocked link navigation returns to the complete previous URL.
 * @param options - The browser fixture for the signed-in administrator.
 * @returns A promise resolving after repeated navigation and toast dismissal.
 */
async function checkPreviousPage({ page }: { page: Page }): Promise<void> {
  // Denies one session check, so the link stays visible after the block.
  let denyNextCheck = false;
  await page.route('**/api/auth/me', (route) => {
    const actor = denyNextCheck ? 'CASE_WORKER' : 'ADMINISTRATOR';
    denyNextCheck = false;
    return route.fulfill({
      json: {
        subject: 'actor-test',
        actor,
        tokenUse: 'ACCESS',
        ...(actor === 'CASE_WORKER' && { municipalityId: 10017 }),
      },
    });
  });
  await page.route('**/api/administrators/me', (route) =>
    route.fulfill({
      json: {
        name: 'Testperson',
        email: 'admin@example.test',
        uuid: 'actor-test',
      },
    }),
  );
  const previousPath = '/profil?view=details#main-content';
  await page.goto(previousPath);
  const applicationLink = page.getByRole('link', {
    name: 'Ansøgning',
    exact: true,
  });

  const blockedAlert = page
    .getByRole('alert')
    .filter({ hasText: 'Navigationen blev blokeret' });

  // Use keyboard activation to verify that the toast does not take focus.
  await applicationLink.focus();
  denyNextCheck = true;
  await applicationLink.press('Enter');

  await expect(page).toHaveURL(previousPath);
  await expect(blockedAlert).toBeVisible();
  await expect(applicationLink).toBeFocused();
  await page.getByRole('button', { name: 'Luk besked' }).click();
  await expect(blockedAlert).toHaveCount(0);

  denyNextCheck = true;
  await applicationLink.click();
  await expect(page).toHaveURL(previousPath);
  await expect(blockedAlert).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(blockedAlert).toHaveCount(0);

  // A blocked attempt must not add another history entry.
  await page.getByRole('link', { name: 'Dashboard', exact: true }).click();
  await expect(page).toHaveURL('/');
  await page.goBack();
  await expect(page).toHaveURL(previousPath);
  await expect(blockedAlert).toHaveCount(0);
}

test(
  'returns to the previous page and announces blocked navigation',
  checkPreviousPage,
);
