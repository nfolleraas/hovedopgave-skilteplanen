import { expect, type Page, test } from '@playwright/test';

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
    applicantReference: 'Ref',
  },
  feedback: { message: 'Ny tegning' },
};

/**
 * Checks the status dialog, keyboard navigation and a direct application link.
 * @param props - The browser page
 * @returns A promise that resolves after returning to the dashboard
 */
async function viewApplication({ page }: { page: Page }): Promise<void> {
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
  await page.goto(dashboard);
  const action = page.getByRole('button', { name: /Se ansøgning/ });
  await expect(action).toHaveCSS('border-top-color', 'rgb(21, 98, 173)');
  await action.press('Enter');
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Status: Igangværende');
  await dialog.getByRole('link', { name: 'Gå til ansøgning' }).press('Enter');
  await expect(page).toHaveURL(`${dashboard}?sag=2026-0012`);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Stillads' })).toBeVisible();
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
