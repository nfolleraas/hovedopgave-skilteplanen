import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { mockAddressSearch, municipality } from './municipality.fixture';

test('persists a new municipality through the API' /**
 * Creates a municipality through the browser and verifies the API response.
 * @param options - The Playwright fixtures
 * @returns A promise that resolves after verification and cleanup
 */, async ({ page }) => {
  test.skip(
    !process.env.E2E_DATABASE_URL ||
      process.env.E2E_DATABASE_URL !== process.env.DATABASE_URL,
    'Requires E2E_DATABASE_URL to match the dedicated Playwright database',
  );

  const marker = randomUUID();
  const nameSuffix = marker.replaceAll('-', '').replace(
    /\d/g /**
     * Converts a digit to a letter for a valid municipality name.
     * @param digit - The digit in the random marker
     * @returns The corresponding letter
     */,
    (digit) => 'ghijklmnop'.charAt(Number(digit)),
  );
  const name = `Testkommune ${nameSuffix}`;
  const initialEmail = `initial-${marker}@example.test`;
  const address = { ...municipality.address, street: `Testvej ${nameSuffix}` };
  const addressLabel = `${address.street} 2, 5000 Odense C`;

  try {
    await mockAddressSearch(page, address);

    await page.goto('/admin/kommuner');
    await page.getByRole('button', { name: 'Opret kommune' }).click();
    await page.getByRole('textbox', { name: 'Kommunens navn' }).fill(name);
    await page.getByRole('combobox', { name: 'Region' }).click();
    await page.getByRole('option', { name: municipality.region }).click();
    await page
      .getByRole('textbox', { name: 'Telefonnummer' })
      .fill(municipality.phoneNumber);
    const email = page.getByRole('textbox', { name: 'E-mail' });
    await email.fill(initialEmail);
    await page.getByRole('combobox', { name: 'Adresse' }).fill(address.street);
    await page.getByRole('option', { name: addressLabel }).click();
    await expect(
      page.getByRole('combobox', { name: 'Adresse' }),
    ).toHaveAccessibleDescription('Skriv mindst 3 tegn for at søge.');

    const createdResponse = page.waitForResponse(
      /**
       * Matches the response from municipality creation.
       * @param response - A browser response
       * @returns Whether this is the create response
       */
      (response) =>
        response.request().method() === 'POST' &&
        new URL(response.url()).pathname === '/api/municipalities',
    );
    await page.getByRole('button', { name: 'Opret kommune' }).click();
    const created = await createdResponse;
    expect(created.status()).toBe(201);
    const municipalityResponse: unknown = await created.json();
    if (
      typeof municipalityResponse !== 'object' ||
      municipalityResponse === null ||
      !('id' in municipalityResponse) ||
      typeof municipalityResponse.id !== 'number' ||
      !Number.isSafeInteger(municipalityResponse.id) ||
      municipalityResponse.id <= 0
    ) {
      throw new Error('Municipality creation did not return a valid ID.');
    }
    const creation = page.getByRole('dialog', { name: 'Opret kommune' });
    await expect(creation.getByRole('alert')).toHaveText(
      'Kommunen er oprettet',
    );
  } finally {
    const cleanupScript = fileURLToPath(
      new URL(
        '../../../../api/test/fixtures/cleanup-playwright-municipality.ts',
        import.meta.url,
      ),
    );
    execFileSync('bun', ['--no-env-file', 'run', cleanupScript, name], {
      cwd: fileURLToPath(new URL('../../../../..', import.meta.url)),
      stdio: 'inherit',
    });
  }
});
