import { expect, type Page, test } from '@playwright/test';
import type {
  ApplicationDetails,
  SubmittedApplication,
} from '../../../src/types/application-review.types.js';

test.use({ storageState: `${process.env.PLAYWRIGHT_SESSION_DIR}/worker` });

const caseNumber = '3f2b8c1e-9d4a-4b7e-8a61-2c5d0e9f7a13';

const submitted: SubmittedApplication = {
  caseNumber,
  title: 'Stillads på Vestergade',
  type: 'RoadUsePermit',
  status: 'InProgress',
  startDate: '2026-12-01T00:00:00.000Z',
};

const details: ApplicationDetails = {
  caseNumber,
  title: submitted.title,
  type: 'RoadUsePermit',
  status: 'InProgress',
  municipalityName: null,
  trafficChanges: ['OnewayTraffic'],
  accessWays: 'Adgang fra Kongensgade',
  permit: {
    startDate: '2026-12-01T00:00:00.000Z',
    endDate: '2026-12-05T00:00:00.000Z',
    usage: 'Construction',
    usageDescription: null,
    materials: [
      { uuid: 'm1', type: 'Scaffolding', amount: 2, description: 'Facade' },
    ],
  },
  areas: [
    {
      uuid: 'a1',
      roadName: 'Vestergade',
      houseNumberFrom: '2',
      houseNumberTo: '8',
      postalCode: '5000',
      city: 'Odense C',
      alternativeDescription: null,
    },
  ],
  trafficCalmingMeasures: [
    {
      id: 't1',
      type: 'C',
      protectionLevel: '2',
      scope: 'Forbipasserende trafik',
      description: 'Afspærring af kørebane',
    },
  ],
  actors: [],
  documents: [
    {
      uuid: 'd1',
      name: 'skilteplan.pdf',
      documentType: 'SignPlan',
      url: 'https://files.example.test/skilteplan.pdf',
      date: '2026-11-30T10:00:00.000Z',
    },
  ],
  applicant: {
    name: 'Anne Andersen',
    type: 'Private',
    phoneNumber: '12345678',
    email: 'anne@example.test',
    cvrNumber: null,
    address: {
      street: 'Vestergade',
      houseNumber: '4',
      postalCode: '5000',
      city: 'Odense C',
    },
  },
};

/**
 * Answers the list and detail requests with the test application.
 * @param page - The page whose API requests are answered
 * @returns A promise that resolves once the routes are set up
 */
async function routeApplication(page: Page): Promise<void> {
  await page.route('**/api/applications', (route) =>
    route.fulfill({ json: [submitted] }),
  );
  await page.route(`**/api/applications/${caseNumber}`, (route) =>
    route.fulfill({ json: details }),
  );
}

/**
 * Opens the application from the caseworker's overview.
 * @param page - The browser page
 * @returns A promise that resolves once the review page is shown
 */
async function openApplication(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('link', { name: 'Se ansøgninger' }).click();
  await expect(
    page.getByRole('heading', { name: 'Indsendte ansøgninger' }),
  ).toBeVisible();
  await page.getByRole('link', { name: submitted.title }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: submitted.title }),
  ).toBeFocused();
}

test.beforeEach(async ({ page }) => {
  await routeApplication(page);
});

test('lists submitted applications and shows the selected one', async ({
  page,
}) => {
  await openApplication(page);

  await expect(page.getByText('Til behandling').first()).toBeVisible();
  await expect(page.getByRole('rowheader', { name: 'Stillads' })).toBeVisible();
  const measures = page.getByRole('table', {
    name: 'Valgte trafikforanstaltninger',
  });
  await expect(
    measures.getByRole('columnheader', { name: 'Virkeområde' }),
  ).toBeVisible();
  await expect(
    measures.getByRole('cell', { name: 'Forbipasserende trafik' }),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: /skilteplan\.pdf/ }),
  ).toHaveAttribute('href', details.documents[0].url);
  await expect(page.getByText('Anne Andersen')).toBeVisible();
});

test('approves the application after confirmation', async ({ page }) => {
  await page.route(`**/api/applications/${caseNumber}/approve`, (route) =>
    route.fulfill({ json: { caseNumber, status: 'Approved' } }),
  );
  await openApplication(page);

  await page.getByRole('button', { name: 'Godkend ansøgning' }).click();
  const dialog = page.getByRole('dialog', { name: 'Godkend ansøgningen?' });
  await expect(dialog).toBeVisible();
  const approval = page.waitForRequest(
    `**/api/applications/${caseNumber}/approve`,
  );
  await dialog.getByRole('button', { name: 'Godkend ansøgning' }).click();
  expect((await approval).method()).toBe('POST');

  const result = page.getByRole('status').filter({
    hasText: 'Ansøgningen er godkendt.',
  });
  await expect(result).toBeFocused();
  await expect(
    page.getByRole('button', { name: 'Godkend ansøgning' }),
  ).toHaveCount(0);
  await expect(page.getByText('Godkendt', { exact: true })).toBeVisible();
});

test('cancels, then rejects the application (A1)', async ({ page }) => {
  let rejections = 0;
  await page.route(`**/api/applications/${caseNumber}/reject`, (route) => {
    rejections += 1;
    return route.fulfill({ json: { caseNumber, status: 'Rejected' } });
  });
  await openApplication(page);

  const reject = page.getByRole('button', { name: 'Afvis ansøgning' });
  await reject.click();
  await page.getByRole('button', { name: 'Annuller' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(reject).toBeFocused();
  expect(rejections).toBe(0);

  await reject.click();
  await page
    .getByRole('dialog', { name: 'Afvis ansøgningen?' })
    .getByRole('button', { name: 'Afvis ansøgning' })
    .click();

  await expect(page.getByText('Ansøgningen er afvist.')).toBeVisible();
  expect(rejections).toBe(1);
});

test('keeps the application unchanged when approval fails (F2)', async ({
  page,
}) => {
  await page.route(`**/api/applications/${caseNumber}/approve`, (route) =>
    route.fulfill({ status: 500, json: { message: 'Internal server error' } }),
  );
  await openApplication(page);

  await page.getByRole('button', { name: 'Godkend ansøgning' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Godkend ansøgning' }).click();

  await expect(
    dialog.getByText('Godkendelsen kunne ikke registreres.', { exact: false }),
  ).toBeVisible();
  await dialog.getByRole('button', { name: 'Annuller' }).click();
  await expect(
    page.getByRole('button', { name: 'Godkend ansøgning' }),
  ).toBeVisible();
});

test('reports an unknown outcome when the connection is lost', async ({
  page,
}) => {
  await page.route(`**/api/applications/${caseNumber}/approve`, (route) =>
    route.abort('connectionfailed'),
  );
  await openApplication(page);

  await page.getByRole('button', { name: 'Godkend ansøgning' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Godkend ansøgning' }).click();

  await expect(
    dialog.getByText('Genindlæs siden for at se dens aktuelle status.', {
      exact: false,
    }),
  ).toBeVisible();
});

test('lists an approved application without decision buttons', async ({
  page,
}) => {
  await page.route('**/api/applications', (route) =>
    route.fulfill({ json: [{ ...submitted, status: 'Approved' }] }),
  );
  await page.route(`**/api/applications/${caseNumber}`, (route) =>
    route.fulfill({ json: { ...details, status: 'Approved' } }),
  );
  await openApplication(page);

  await expect(
    page.getByText('Ansøgningen har status »Godkendt«', { exact: false }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Godkend ansøgning' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Afvis ansøgning' }),
  ).toHaveCount(0);
});

test('filters the overview by status and type and sorts it by date', async ({
  page,
}) => {
  await page.route('**/api/applications', (route) =>
    route.fulfill({
      json: [
        { ...submitted, caseNumber: 'c1', title: 'Gammel stillads' },
        {
          ...submitted,
          caseNumber: 'c2',
          title: 'Ny container',
          status: 'Approved',
          startDate: '2026-12-20T00:00:00.000Z',
        },
        {
          ...submitted,
          caseNumber: 'c3',
          title: 'Gravning',
          type: 'ExcavationPermit',
          status: 'Rejected',
          startDate: '2026-12-10T00:00:00.000Z',
        },
      ],
    }),
  );
  await page.goto('/sagsbehandler/ansoegninger');
  const titles = page.getByRole('rowheader');
  const shown = page.getByRole('status').filter({ hasText: 'Viser' });

  await expect(titles).toHaveText([
    'Ny container',
    'Gravning',
    'Gammel stillads',
  ]);
  await expect(shown).toHaveText('Viser 3 af 3 ansøgninger.');

  await page.getByRole('combobox', { name: 'Dato' }).click();
  await page.getByRole('option', { name: 'Ældste først' }).click();
  await expect(titles).toHaveText([
    'Gammel stillads',
    'Gravning',
    'Ny container',
  ]);

  await page.getByRole('combobox', { name: 'Ansøgningsstatus' }).click();
  await page.getByRole('option', { name: 'Godkendt' }).click();
  await expect(titles).toHaveText(['Ny container']);
  await expect(shown).toHaveText('Viser 1 af 3 ansøgninger.');

  await page.getByRole('combobox', { name: 'Ansøgningstype' }).click();
  await page.getByRole('option', { name: 'Gravetilladelse' }).click();
  await expect(
    page.getByText('Ingen ansøgninger passer til filtrene.', { exact: false }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Nulstil filtre' }).click();
  await expect(titles).toHaveText([
    'Ny container',
    'Gravning',
    'Gammel stillads',
  ]);
});

test('reports an application that is not available (F1)', async ({ page }) => {
  await page.route(`**/api/applications/${caseNumber}`, (route) =>
    route.fulfill({ status: 404, json: { code: 'APPLICATION_NOT_FOUND' } }),
  );
  await page.goto(`/sagsbehandler/ansoegninger/${caseNumber}`);

  await expect(page.getByRole('alert')).toContainText(
    'Ansøgningen er ikke tilgængelig.',
  );
});
