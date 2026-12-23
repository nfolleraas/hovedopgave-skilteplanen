import { expect, type Page, type Route, test } from '@playwright/test';

for (const { actor, path, details } of [
  {
    actor: 'ADMINISTRATOR',
    path: 'administrators',
    details: { uuid: 'admin-id' },
  },
  {
    actor: 'CASE_WORKER',
    path: 'case-workers',
    details: {
      employeeNumber: 'EMP42',
      municipalityId: 42,
      isSuperUser: false,
      phoneNumber: '12345678',
    },
  },
  {
    actor: 'APPLICANT',
    path: 'applicants',
    details: {
      type: 'Business',
      cvrNumber: '11223344',
      phoneNumber: '12345678',
    },
  },
]) {
  /**
   * Checks profile navigation, role-specific fields and the saved request body.
   * @param options - Browser fixture for the signed-in user.
   * @returns A promise resolving after the saved profile is visible.
   */
  async function checkProfile({ page }: { page: Page }): Promise<void> {
    const email = 'user@example.test';
    const managed = actor === 'CASE_WORKER';
    let name = 'Anna Lund';
    let submitted: unknown;
    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        json: {
          actor,
          ...(managed && { municipalityId: 42 }),
          subject: 'profile-test',
          tokenUse: 'ACCESS',
        },
      }),
    );
    /**
     * Returns a profile and records changes submitted by the form.
     * @param route - Intercepted current-user request.
     * @returns A promise resolving after the response is sent.
     */
    async function respond(route: Route): Promise<void> {
      if (route.request().method() === 'PATCH') {
        submitted = route.request().postDataJSON();
        if (managed) details.phoneNumber = '87654321';
        else name = 'Anna Dahl';
      }
      await route.fulfill({ json: { ...details, name, email } });
    }
    await page.route(`**/api/${path}/me`, respond);
    await page.goto('/');
    await page.getByRole('button', { name: 'Åbn brugermenu' }).click();
    await page.getByRole('menuitem', { name: 'Profil', exact: true }).click();
    await expect(page.getByText('Anna Lund', { exact: true })).toBeVisible();
    await expect(page.getByText('CVR-nr.', { exact: true })).toHaveCount(
      actor === 'APPLICANT' ? 1 : 0,
    );
    await page.getByRole('button', { name: 'Redigér profil' }).click();
    await expect(
      page.getByRole('textbox', { name: 'Telefonnummer' }),
    ).toHaveCount(actor === 'ADMINISTRATOR' ? 0 : 1);
    const nameField = page.getByRole('textbox', { name: 'Navn', exact: true });
    if (managed) {
      await expect(nameField).not.toBeEditable();
      await expect(
        page.getByRole('textbox', { name: 'E-mail' }),
      ).not.toBeEditable();
      await page
        .getByRole('textbox', { name: 'Telefonnummer' })
        .fill('87654321');
    } else await nameField.fill('Anna Dahl');
    await page.getByRole('button', { name: 'Gem', exact: true }).click();
    await expect(page.getByText('Profilen er opdateret.')).toBeVisible();
    if (managed) {
      await expect(page.getByText('87654321', { exact: true })).toBeVisible();
      expect(submitted).toEqual({ phoneNumber: '87654321' });
      return;
    }
    await expect(page.getByText('Anna Dahl', { exact: true })).toBeVisible();
    expect(submitted).toEqual({
      name: 'Anna Dahl',
      email,
      ...(actor === 'ADMINISTRATOR' ? {} : { phoneNumber: '12345678' }),
    });
  }
  test(`views and updates the ${actor} profile`, checkProfile);
}
