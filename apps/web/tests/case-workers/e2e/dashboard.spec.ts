import { expect, type Page, test } from '@playwright/test';

test.use({ storageState: `${process.env.PLAYWRIGHT_SESSION_DIR}/worker` });

const dashboard = '/sagsbehandler/kommuner/7/dashboard';
const feed = '**/api/case-workers/notifications/7';
const notification = {
  uuid: 'abc',
  date: '2026-12-16T08:05:00Z',
  isRead: true,
  application: {
    caseNumber: '2026-0012',
    title: 'Stillads',
    status: 'InProgress',
  },
  feedback: { message: 'Ny tegning' },
};

/**
 * Checks the status dialog, keyboard navigation and a direct application link.
 * @param props - The browser page
 * @returns A promise that resolves after returning to the dashboard
 */
async function viewApplication({ page }: { page: Page }): Promise<void> {
  await page.clock.install();
  let accessWays = 'Fri passage';
  await page.route(
    feed,
    /**
     * Provides a read status notification.
     * @param route - The dashboard request
     * @returns Completion of the response
     */
    async (route): Promise<void> => {
      await route.fulfill({ json: [{ ...notification, feedback: null }] });
    },
  );
  await page.route(
    `${feed}/abc/application`,
    /**
     * Supplies a submitted permit with contact and area information.
     * @param route - The case detail request
     * @returns Completion of the response
     */
    async (route): Promise<void> => {
      await route.fulfill({
        json: {
          caseNumber: notification.application.caseNumber,
          accessWays,
          trafficChanges: [],
          roadUsePermit: {
            startDate: '2027-01-11',
            endDate: '2027-01-31',
            isEvent: false,
            usage: 'AsphaltWork',
            usageDescription: null,
            materials: [
              {
                uuid: 'mat',
                type: 'Scaffolding',
                amount: 1,
                description: 'Facade',
              },
            ],
          },
          areas: [
            {
              uuid: 'area',
              roadName: 'Vestergade',
              houseNumberFrom: '14',
              houseNumberTo: null,
              postalCode: '5000',
              city: 'Odense C',
              alternativeDescription: null,
              areaSize: { areaInSquareMeters: 24 },
            },
          ],
          contactPersons: [
            {
              uuid: 'person',
              name: 'Maja Holm',
              phoneNumber: '00000000',
              email: 'kontakt@example.test',
            },
          ],
          documents: [{ uuid: 'doc', name: 'Skitse.pdf' }],
        },
      });
    },
  );
  await page.goto(dashboard);
  const action = page.getByRole('button', { name: 'Se ansøgning – Stillads' });
  await expect(action).toHaveCSS('border-top-color', 'rgb(21, 98, 173)');
  await action.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Stillads' });
  const close = dialog.getByRole('button', { name: 'Luk' });
  await expect(close).toHaveCSS('border-top-color', 'rgb(21, 98, 173)');
  await expect(close).toHaveCSS('border-top-style', 'solid');
  await close.focus();
  await page.keyboard.press('Tab');
  await expect(
    dialog.getByRole('link', { name: 'Gå til ansøgning' }),
  ).toBeFocused();
  await expect(dialog).toContainText('Status: Igangværende');
  await expect(dialog).not.toContainText('Ansøgers reference');
  await dialog.getByRole('link', { name: 'Gå til ansøgning' }).press('Enter');
  await expect(page).toHaveURL(`${dashboard}?sag=2026-0012`);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Stillads' })).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('2026-0012');
  await expect(
    page.getByText('Vestergade 14, 5000 Odense C, 24 m²'),
  ).toBeVisible();
  await expect(page.getByText(/1 × Stillads/)).toBeVisible();
  await expect(page.getByText(/Maja Holm/)).toBeVisible();
  await expect(page.getByText('Skitse.pdf')).toBeVisible();
  await expect(page.getByText('Fri passage')).toBeVisible();
  await expect(page.getByText('Asfaltarbejde', { exact: true })).toBeVisible();
  accessWays = 'Adgang via sidegaden';
  await page.clock.fastForward(31000);
  await expect(page.getByText(accessWays)).toBeVisible();
  await expect(page.getByText('Fri passage')).toHaveCount(0);
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await page.getByRole('link', { name: 'Tilbage til dashboard' }).click();
  await expect(action).toBeVisible();
}

/**
 * Checks that a refresh removes the dialog when the assignment disappears.
 * @param props - The browser page
 * @returns A promise that resolves after the empty state is shown
 */
async function loseAccess({ page }: { page: Page }): Promise<void> {
  await page.clock.install();
  let assigned = true;
  await page.route(
    feed,
    /**
     * Returns only notifications still assigned to the worker.
     * @param route - The dashboard request
     * @returns Completion of the response
     */
    async (route): Promise<void> => {
      await route.fulfill({ json: assigned ? [notification] : [] });
    },
  );
  await page.goto(dashboard);
  await page.getByRole('button', { name: /Se besked/ }).click();
  await expect(page.getByRole('dialog')).toContainText('Ny tegning');
  assigned = false;
  await page.clock.fastForward(30000);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByText('Du har ingen notifikationer.')).toBeVisible();
  await page.goto(`${dashboard}?sag=2026-0012`);
  await expect(page.getByRole('alert')).toContainText(
    'Ansøgningen findes ikke',
  );
  await expect(page.getByText('Ny tegning')).toHaveCount(0);
}

/**
 * Checks automatic recovery from a fetch failure and a failed read update.
 * @param props - The browser page
 * @returns A promise that resolves after verifying the unread count
 */
async function handleErrors({ page }: { page: Page }): Promise<void> {
  await page.clock.install();
  let available = false;
  await page.route(
    feed,
    /**
     * Restores the feed after an outage.
     * @param route - The dashboard request
     * @returns Completion of the response
     */
    async (route): Promise<void> => {
      await route.fulfill(
        available
          ? { json: [{ ...notification, isRead: false }] }
          : { status: 503 },
      );
    },
  );
  await page.route(
    `${feed}/abc/read`,
    /**
     * Simulates a failure to persist the read state.
     * @param route - The read request
     * @returns Completion of the response
     */
    async (route): Promise<void> => {
      await route.fulfill({ status: 500 });
    },
  );
  await page.goto(dashboard);
  await expect(page.getByRole('alert')).toContainText(
    'Notifikationerne kunne ikke hentes',
  );
  available = true;
  await page.clock.fastForward(30000);
  await page.getByRole('button', { name: /Se besked/ }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    'Kunne ikke markere som læst',
  );
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('heading', { name: 'Notifikationer (1 ulæst)' }),
  ).toBeVisible();
}
test('opens the application from a status notification', viewApplication);
test('closes the message when the case is no longer assigned', loseAccess);
test('retries the feed and preserves unread status on failure', handleErrors);
