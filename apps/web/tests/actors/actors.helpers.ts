import { expect, type Page } from '@playwright/test';
import type { SavedActor } from '../../src/pages/actors-page/actor.types.js';

export const actor: SavedActor = {
  uuid: '11111111-1111-4111-8111-111111111111',
  name: 'Anna Jensen',
  role: 'Private',
  phoneNumber: '12345678',
  email: 'anna@example.com',
  cvrNumber: null,
  department: null,
  address: {
    uuid: '22222222-2222-4222-8222-222222222222',
    street: 'Vestergade',
    houseNumber: '10',
    postalCode: '5000',
    city: 'Odense C',
  },
  contactPersons: [],
};

/**
 * Opens the actor step on desktop or mobile.
 * @param page - The browser page
 * @returns A promise that resolves when the actor step is visible
 */
export async function openActorStep(page: Page): Promise<void> {
  await expect(
    page.getByRole('heading', { name: 'Kommune & titel', exact: true }),
  ).toBeVisible();
  const steps = page.getByRole('navigation', { name: 'Ansøgningens trin' });
  if (!(await steps.isVisible())) {
    await page.getByRole('button', { name: 'Vis trin', exact: true }).click();
  }
  await steps.getByRole('button', { name: 'Aktør', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Aktør', exact: true }),
  ).toBeVisible();
}

/**
 * Starts an application whose initial actor values come from the restored snapshot.
 * @param page - The browser page
 * @param initialActors - Actor fixtures for an initially empty saved snapshot
 * @returns The application's case number
 */
export async function startApplication(
  page: Page,
  initialActors: SavedActor[] = [actor],
): Promise<string> {
  await page.route('**/api/road-permit/*', async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    const response = await route.fetch();
    if (!response.ok()) return route.fulfill({ response });
    const body = await response.json();
    if (!body.roadPermitDraft || Object.hasOwn(body.roadPermitDraft, 'actors'))
      return route.fulfill({ response });
    body.roadPermitDraft.actors = initialActors.map((item) => ({
      uuid: item.uuid,
      role: item.role,
      name: item.name,
      phoneNumber: item.phoneNumber,
      email: item.email,
      cvrNumber: item.cvrNumber ?? undefined,
      department: item.department ?? undefined,
      address: {
        street: item.address.street,
        houseNumber: item.address.houseNumber,
        postalCode: item.address.postalCode,
        city: item.address.city,
      },
      contactPerson: item.contactPersons[0] ?? undefined,
    }));
    return route.fulfill({ response, json: body });
  });
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Hovednavigation' })
    .getByRole('link', { name: 'Opret ansøgning', exact: true })
    .click();
  await expect(page).toHaveURL('/opret-ansoegning');
  await page
    .getByRole('button', {
      name: 'Opret tilladelse til råden over vej',
      exact: true,
    })
    .click();
  await expect(page).toHaveURL(/\/ansoegning\/opret-vejtilladelse\?draft=.+/);
  const caseNumber = new URL(page.url()).searchParams.get('draft');
  if (!caseNumber) throw new Error('Application draft has no case number.');
  await openActorStep(page);
  return caseNumber;
}

/**
 * Persists local edits through Gem kladde before a browser reload.
 * @param page - The browser page containing the application form
 * @returns A promise that resolves after the snapshot is saved
 */
export async function saveApplication(page: Page): Promise<void> {
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === 'PATCH' &&
      response.url().includes('/api/road-permit/'),
  );
  await page.getByRole('button', { name: 'Gem kladde', exact: true }).click();
  expect((await saved).status()).toBe(200);
}
