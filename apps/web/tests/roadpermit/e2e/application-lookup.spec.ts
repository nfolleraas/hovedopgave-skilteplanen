import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test.use({ storageState: `${process.env.PLAYWRIGHT_SESSION_DIR}/applicant` });

test('an applicant searches for a saved application and opens the matching draft' /**
 * Verifies lookup, filtering, navigation and restoration of saved form data.
 * @param options - The authenticated browser and API request fixtures
 * @returns A promise resolving once the saved title is visible in the form
 */, async ({ page, request }): Promise<void> => {
  const title = `Stillads ${randomUUID()}`;
  const draft = await request.post('/api/road-permit', { data: {} });
  expect(draft.ok()).toBeTruthy();
  const { caseNumber } = await draft.json();
  const saved = await request.patch(`/api/road-permit/${caseNumber}`, {
    data: { title },
  });
  expect(saved.ok()).toBeTruthy();

  await page.goto('/ansoegninger?lng=en');
  const search = page.getByRole('textbox', { name: 'Search by title' });
  const submit = page.getByRole('button', { name: 'Search', exact: true });
  await search.fill(randomUUID());
  await submit.click();
  await expect(
    page.getByText('No applications match your search.'),
  ).toBeVisible();
  await search.fill(title);
  await submit.click();
  const row = page.getByRole('row').filter({ hasText: title });
  await row
    .getByRole('link', { name: `Open application ${caseNumber}` })
    .click();
  await expect(page).toHaveURL(
    `/ansoegning/opret-vejtilladelse?draft=${caseNumber}`,
  );
  await expect(page.getByRole('textbox', { name: /^title/i })).toHaveValue(
    title,
  );
});
