import { randomUUID } from 'node:crypto';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { mapAddress, mockMapServices } from './map-fixtures';

/**
 * Enters a British English date through the picker’s editable sections.
 * @param dialog - The area dialog
 * @param label - The date field label
 * @param digits - The day, month and year without separators
 * @returns A promise that resolves after typing the date
 */
async function enterDate(
  dialog: Locator,
  label: string,
  digits: string,
): Promise<void> {
  const day = dialog
    .getByRole('group', { name: label })
    .getByRole('spinbutton')
    .first();
  await day.click();
  await day.pressSequentially(digits);
}

test.use({ storageState: `${process.env.PLAYWRIGHT_SESSION_DIR}/applicant` });

const createApplicationPath = '/opret-ansoegning';

async function startDraft(page: Page) {
  await page.goto(`${createApplicationPath}?lng=en`);
  await page
    .getByRole('button', {
      name: 'Apply for a road occupancy permit',
      exact: true,
    })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Municipality & title', exact: true }),
  ).toBeVisible();
  const caseNumber = new URL(page.url()).searchParams.get('draft');
  if (!caseNumber)
    throw new Error('The permit form opened without a case number.');
  return caseNumber;
}

/** Locates Parkvej on the map, draws a stretch on it and returns the dialog that saves it as an area. */
async function drawParkvej(page: Page) {
  await page.getByRole('button', { name: 'Search the map' }).click();
  await page
    .getByRole('combobox', { name: 'Road or address', exact: true })
    .fill('Parkvej 12');
  await page.getByRole('option', { name: mapAddress }).click();
  await expect(page.getByText(`Map centered on ${mapAddress}.`)).toBeAttached();

  const map = page.getByRole('region', { name: 'Map of the area of use' });
  await page
    .getByRole('button', { name: 'Draw road stretch', exact: true })
    .click();
  const area = await map.boundingBox();
  if (!area) throw new Error('Map is not visible.');
  await map.click({ position: { x: area.width / 2 - 60, y: area.height / 2 } });
  await expect(
    page.getByText('Choose the end point on the road.'),
  ).toBeVisible();
  await map.click({ position: { x: area.width / 2 + 60, y: area.height / 2 } });
  return page.getByRole('dialog', { name: 'Add road as an area' });
}

async function chooseMunicipality(page: Page) {
  await page
    .getByRole('searchbox', { name: 'Search for a municipality' })
    .fill('oden');
  await expect(page.getByRole('radio')).toHaveCount(1);
  const odense = page.getByRole('radio', { name: 'Odense', exact: true });
  await odense.press('Space');
  await expect(odense).toBeChecked();
}

test('shows an overview link when a saved draft cannot be found', async ({
  page,
}) => {
  await page.goto(
    `/ansoegning/opret-vejtilladelse?draft=${randomUUID()}&lng=en`,
  );
  await expect(page.getByRole('alert')).toHaveText(
    'The draft was not found. Go to the application overview to open another draft.',
  );
  await expect(
    page.getByRole('button', { name: 'Retry loading draft' }),
  ).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to applications' }).click();
  await expect(page).toHaveURL(createApplicationPath);
});

test('saves and reopens a draft after retrying failed requests on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const municipalityEndpoint = '**/api/municipalities';
  await page.route(municipalityEndpoint, (route) =>
    route.fulfill({ status: 503 }),
  );

  const caseNumber = await startDraft(page);
  const draftEndpoint = `/api/road-permit/${caseNumber}`;
  const draftURL = page.url();
  const title = `Draft ${randomUUID()}`;
  const titleInput = page.getByRole('textbox', { name: /^title/i });
  await titleInput.fill(title);
  await expect(
    page.getByText('The municipality list could not be loaded.'),
  ).toBeVisible();
  await page.unroute(municipalityEndpoint);
  await page
    .getByRole('button', { name: 'Retry loading municipalities' })
    .click();
  await chooseMunicipality(page);
  await expect(titleInput).toHaveValue(title);

  const stepNavigation = page.getByRole('navigation', {
    name: 'Application steps',
  });
  await expect(stepNavigation).toBeHidden();
  await page.getByRole('button', { name: 'Show steps' }).click();
  await expect(
    stepNavigation.getByRole('button', { name: 'Choose municipality & title' }),
  ).toHaveAttribute('aria-current', 'step');
  await stepNavigation
    .getByRole('button', { name: 'Materials', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Materials', exact: true }),
  ).toBeFocused();
  await expect(stepNavigation).toBeHidden();

  const overview = page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('link', { name: 'Create application', exact: true });
  await overview.click();
  const leaveDialog = page.getByRole('dialog', { name: 'Unsaved changes' });
  await leaveDialog.getByRole('button', { name: 'Keep editing' }).click();
  await expect(page).toHaveURL(draftURL);

  await page.route(
    `**${draftEndpoint}`,
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  );
  await overview.click();
  const saveAndLeave = leaveDialog.getByRole('button', {
    name: 'Save and leave',
  });
  await saveAndLeave.click();
  await expect(leaveDialog.getByRole('alert')).toHaveText(
    'The service is temporarily unavailable. Stay on this page and try again shortly.',
  );
  await expect(page).toHaveURL(draftURL);
  await saveAndLeave.click();

  await expect(page).toHaveURL(createApplicationPath);
  await page.getByRole('link', { name: title, exact: true }).click();
  await expect(page).toHaveURL(draftURL);
  await page.reload();
  await expect(titleInput).toHaveValue(title);
  await expect(
    page.getByRole('radio', { name: 'Odense', exact: true }),
  ).toBeChecked();
});

test('saves and restores unfinished areas without separate area requests', /**
 * Checks real-browser draft restoration without loading or persisting areas separately.
 * @param options - The browser page and API client for persisted-state checks
 * @returns A promise that resolves after verifying saved input across a reload
 */ async ({ page, request }): Promise<void> => {
  await mockMapServices(page);
  const areaRequests: string[] = [];
  page.on(
    'request',
    /**
     * Tracks area requests issued by the browser during the draft lifecycle.
     * @param pending - The request sent by the application
     * @returns Nothing after recording an area request
     */ (pending): void => {
      if (new URL(pending.url()).pathname === '/api/areas') {
        areaRequests.push(pending.method());
      }
    },
  );
  const caseNumber = await startDraft(page);
  await page
    .getByRole('button', { name: 'Usage details', exact: true })
    .click();
  const dialog = await drawParkvej(page);
  await enterDate(dialog, 'Start date', '16112030');
  await enterDate(dialog, 'End date', '18112030');
  await dialog.getByRole('combobox', { name: /road status/i }).click();
  await page.getByRole('option', { name: 'Municipal road' }).click();
  await page.getByRole('combobox', { name: /road element/i }).click();
  await page.getByRole('option', { name: 'Pavement' }).click();
  await page.getByRole('combobox', { name: /road side/i }).click();
  await page.getByRole('option', { name: 'Right' }).click();
  await page.getByLabel(/^length/i).fill('18');
  await page.getByLabel(/^width/i).fill('0,6');
  await dialog.getByRole('button', { name: 'Save area' }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: /Edit Area 1/ }).click();
  await page.getByLabel(/^length/i).fill('1,');
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/road-permit/${caseNumber}`) &&
      response.request().method() === 'PATCH',
  );
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  expect((await saved).status()).toBe(200);
  const snapshot = await (
    await request.get(`/api/road-permit/${caseNumber}`)
  ).json();
  expect(snapshot.roadPermitDraft.areaDraft.draft).toMatchObject({
    roadName: 'Parkvej',
    lengthInMeters: '1,',
  });
  expect(snapshot.roadPermitDraft.areas).toHaveLength(1);
  const stored = await (
    await request.get(`/api/areas?applicationId=${caseNumber}`)
  ).json();
  expect(stored.areas).toEqual([]);
  await page.reload();
  await page
    .getByRole('button', { name: 'Usage details', exact: true })
    .click();
  await expect(page.getByLabel(/^length/i)).toHaveValue('1,');
  expect(areaRequests).toEqual([]);
});

test('validates, reviews and submits a road permit against its existing draft', /**
 * Validates the permit steps and submits the completed draft after a retry.
 * @param options - The browser page and API client for draft verification
 * @returns A promise that resolves after verifying the submitted snapshot
 */ async ({ page, request }): Promise<void> => {
  await mockMapServices(page);
  const caseNumber = await startDraft(page);
  const draftEndpoint = `/api/road-permit/${caseNumber}`;
  const next = page.getByRole('button', { name: 'Next', exact: true });

  await next.click();
  const validation = page.getByRole('alert');
  await expect(validation.getByText('Enter a title.')).toBeVisible();
  await expect(
    validation.getByText('Select a municipality from the list.'),
  ).toBeVisible();
  await page
    .getByRole('textbox', { name: /^title/i })
    .fill('Road work on Parkvej');
  await chooseMunicipality(page);
  await next.click();

  await next.click();
  await expect(validation).toContainText(
    'The application must have at least one area.',
  );
  await page.getByRole('combobox', { name: /type of use/i }).click();
  await page.getByRole('option', { name: 'Construction work' }).click();
  const dialog = await drawParkvej(page);
  await dialog.getByRole('combobox', { name: /road status/i }).click();
  await page.getByRole('option', { name: 'Municipal road' }).click();
  await enterDate(dialog, 'Start date', '16112030');
  await enterDate(dialog, 'End date', '15112030');
  const saveArea = dialog.getByRole('button', { name: 'Save area' });
  await saveArea.click();
  await expect(
    dialog.getByText('The end date cannot be before the start date.'),
  ).toBeVisible();
  await enterDate(dialog, 'End date', '18112030');
  await page.getByRole('combobox', { name: /road element/i }).click();
  await page.getByRole('option', { name: 'Pavement' }).click();
  await page.getByRole('combobox', { name: /road side/i }).click();
  await page.getByRole('option', { name: 'Right' }).click();
  await page.getByLabel(/^length/i).fill('18');
  await page.getByLabel(/^width/i).fill('0,6');
  await saveArea.click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: '+ Add road manually' }).click();
  const nextDialog = page.getByRole('dialog', { name: 'Add road as an area' });
  await expect(
    nextDialog
      .getByRole('group', { name: 'Start date' })
      .locator('[aria-valuenow]'),
  ).toHaveCount(0);
  await expect(
    nextDialog
      .getByRole('group', { name: 'End date' })
      .locator('[aria-valuenow]'),
  ).toHaveCount(0);
  await nextDialog.getByRole('button', { name: 'Cancel' }).click();
  await next.click();

  await page.getByRole('combobox', { name: /material type/i }).click();
  await page.getByRole('option', { name: 'Container' }).click();
  await page.getByRole('spinbutton', { name: 'Quantity' }).fill('2');
  await next.click();
  await expect(validation).toContainText(
    'Add the material, save your changes, or cancel the draft.',
  );
  await page.getByRole('button', { name: 'Add material' }).click();
  await expect(
    page
      .getByRole('table', { name: 'Materials list' })
      .getByRole('row', { name: /Container 2/ }),
  ).toBeVisible();
  await next.click();

  await page.route('https://adressevaelger.dk/husnumre/soeg?*', (route) =>
    route.fulfill({
      json: {
        status: 'ok',
        fund: [
          { type: 'husnummer', id: 'permit-actor-address', titel: mapAddress },
        ],
      },
    }),
  );
  await page.route(
    'https://adressevaelger.dk/husnumre/permit-actor-address?*',
    (route) =>
      route.fulfill({
        json: {
          status: 'ok',
          husnummer: {
            status: '3',
            vejnavn: 'Parkvej',
            husnummertekst: '12',
            postnummer: { postnr: '5260', navn: 'Odense S' },
          },
        },
      }),
  );
  await page.getByRole('button', { name: 'Create actor', exact: true }).click();
  await page.route('https://apicvr.dk/api/v1/12345678', (route) =>
    route.fulfill({ json: { vat: '12345678', name: 'Test Contact' } }),
  );
  const actorEditor = page.getByRole('dialog', { name: 'Opret aktør' });
  await actorEditor
    .getByRole('combobox', { name: 'Role', exact: false })
    .click();
  await page.getByRole('option', { name: 'Contractor', exact: true }).click();
  await actorEditor
    .getByRole('textbox', { name: 'CVR number', exact: false })
    .fill('12345678');
  await actorEditor.getByLabel(/^Navn\b/).fill('Test Contact');
  await actorEditor
    .getByLabel('Telefonnummer', { exact: false })
    .fill('12345678');
  await actorEditor.getByLabel(/^E-mail\b/).fill('test@example.com');
  await actorEditor
    .getByRole('combobox', { name: 'Address' })
    .fill('Parkvej 12');
  const addressLookup = page.waitForResponse(
    'https://adressevaelger.dk/husnumre/permit-actor-address?*',
  );
  await page.getByRole('option', { name: mapAddress }).click();
  await addressLookup;
  await actorEditor
    .getByRole('button', { name: 'Gem aktør', exact: true })
    .click();
  await expect(actorEditor).toBeHidden();
  // Non-private actors open their contact form immediately after creation.
  const contactEditor = page.getByRole('dialog', {
    name: 'New contact person',
  });
  await expect(contactEditor).toBeVisible();
  await contactEditor.getByLabel(/^name\b/i).fill('Site Contact');
  await contactEditor.getByLabel('Phone number').fill('87654321');
  await contactEditor.getByLabel(/^email\b/i).fill('site@example.com');
  await contactEditor
    .getByRole('button', { name: 'Save contact person' })
    .click();
  await expect(contactEditor).toBeHidden();
  const actorCard = page.getByRole('button', {
    name: 'Test Contact',
    exact: true,
  });
  await expect(actorCard).toBeVisible();
  await expect(page.getByText('Site Contact').first()).toBeVisible();
  await page
    .getByRole('button', { name: 'Create contact at Test Contact' })
    .click();
  await expect(contactEditor).toBeVisible();
  await contactEditor.getByLabel(/^name\b/i).fill('Night Contact');
  await contactEditor.getByLabel('Phone number').fill('87654322');
  await contactEditor.getByLabel(/^email\b/i).fill('night@example.com');
  await contactEditor
    .getByRole('button', { name: 'Save contact person' })
    .click();
  await expect(contactEditor).toBeHidden();

  // Both contacts must survive a saved draft being reopened.
  const savedDraft = page.waitForResponse(
    (response) =>
      response.url().endsWith(draftEndpoint) &&
      response.request().method() === 'PATCH',
  );
  await page.getByRole('button', { name: 'Save draft', exact: true }).click();
  expect((await savedDraft).status()).toBe(200);
  await page.reload();
  await page.getByRole('button', { name: 'Actor', exact: true }).click();
  await actorCard.click();
  await expect(
    page.getByRole('button', { name: 'Edit Site Contact' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Edit Night Contact' }),
  ).toBeVisible();
  await next.click();

  await page.getByRole('combobox', { name: 'Traffic changes' }).click();
  await page.getByRole('option', { name: 'Stopping and parking' }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('checkbox', { name: 'Type B', exact: true }).check();
  await next.click();
  await expect(
    page.getByRole('heading', { name: 'Documents and sign plans' }),
  ).toBeVisible();
  const signPlanDocumentId = randomUUID();
  await page.route('**/api/documents/uploads', (route) =>
    route.fulfill({
      status: 201,
      json: {
        applicationId: caseNumber,
        date: '2030-11-16T00:00:00.000Z',
        documentType: 'SignPlan',
        name: 'required-sign-plan.pdf',
        url: '/previews/required-sign-plan.pdf',
        uuid: signPlanDocumentId,
      },
    }),
  );
  await page.locator('input[type="file"]').setInputFiles({
    name: 'required-sign-plan.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF'),
  });
  await expect(
    page.getByText('Upload complete. 1 file was uploaded.'),
  ).toBeVisible();
  await next.click();

  await expect(
    page.getByRole('heading', { name: 'Review & submission' }),
  ).toBeVisible();
  await expect(page.getByText('Nov 16, 2030')).toBeVisible();
  await expect(page.getByText('Road work on Parkvej')).toBeVisible();
  // The actor, and its contact person in the contact persons table.
  await expect(page.getByText('Test Contact').first()).toBeVisible();
  await expect(page.getByText('Site Contact')).toBeVisible();
  await expect(page.getByText('Night Contact')).toBeVisible();
  await expect(page.getByText('Stopping and parking')).toBeVisible();
  await expect(
    page
      .getByRole('table', { name: 'Selected traffic measures' })
      .getByText('Road closure'),
  ).toBeVisible();
  const submit = page.getByRole('button', { name: 'Submit application' });
  await expect(submit).toBeDisabled();
  await page.getByRole('checkbox', { name: /^I declare/ }).check();

  const submitEndpoint = `${draftEndpoint}/submit`;
  const snapshots: unknown[] = [];
  await page.route(`**${submitEndpoint}`, (route) => {
    snapshots.push(route.request().postDataJSON());
    return snapshots.length === 1
      ? route.fulfill({ status: 503 })
      : route.fulfill({
          status: 201,
          json: { caseNumber, status: 'InProgress' },
        });
  });
  await submit.click();
  await expect(page.getByRole('alert')).toHaveText(
    'The service is temporarily unavailable. Stay on this page and try again shortly.',
  );
  expect((await request.get(draftEndpoint)).ok()).toBe(true);

  const submitted = page.waitForResponse(
    (response) =>
      response.url().endsWith(submitEndpoint) &&
      response.request().method() === 'POST',
  );
  await submit.click();
  const response = await submitted;
  expect(response.status()).toBe(201);
  expect(await response.json()).toEqual({ caseNumber, status: 'InProgress' });
  await expect(
    page.getByRole('dialog', { name: 'Your application has been submitted.' }),
  ).toBeVisible();
  await expect(page).toHaveURL(createApplicationPath);
  expect(snapshots).toHaveLength(2);
  expect(snapshots[0]).toEqual(snapshots[1]);
  expect(snapshots[1]).toMatchObject({
    actors: [
      expect.objectContaining({
        name: 'Test Contact',
        contactPersons: [
          expect.objectContaining({ name: 'Site Contact' }),
          expect.objectContaining({ name: 'Night Contact' }),
        ],
      }),
    ],
    documents: [expect.objectContaining({ uuid: signPlanDocumentId })],
    areas: [
      expect.objectContaining({
        roadName: 'Parkvej',
        roadSection: 'Pavement',
        roadSide: 'Right',
        lengthInMeters: 18,
        widthInMeters: 0.6,
      }),
    ],
  });
});

test('recovers the map layer list after a failed request', async ({ page }) => {
  await mockMapServices(page);
  const catalog = /[?&]REQUEST=GetCapabilities/;
  const cors = { 'access-control-allow-origin': '*' };
  await page.route(catalog, (route) =>
    route.fulfill({
      headers: cors,
      contentType: 'text/xml',
      body: `<WMS_Capabilities version="1.3.0">
      <Capability><Layer><CRS>EPSG:3857</CRS><Layer>
        <Name>MatrikelGeometri</Name><Title>Matrikel geometri</Title>
      </Layer></Layer></Capability>
    </WMS_Capabilities>`,
    }),
  );
  await page.route(
    catalog,
    (route) => route.fulfill({ status: 503, headers: cors }),
    { times: 1 },
  );

  await startDraft(page);
  await page
    .getByRole('navigation', { name: 'Application steps' })
    .getByRole('button', { name: 'Usage details' })
    .click();
  await page.getByRole('button', { name: 'Map layers' }).click();
  const layers = page.getByRole('dialog', { name: 'Map layers' });
  await expect(layers.getByRole('alert')).toContainText(
    'The map layer list could not be loaded.',
  );
  const parcels = layers.getByRole('switch', { name: 'Cadastral parcels' });
  await expect(parcels).toBeDisabled();
  await layers
    .getByRole('button', { name: 'Retry loading map layers' })
    .click();
  await expect(parcels).toBeEnabled();
  await expect(layers.getByRole('alert')).toBeHidden();
});

test('locates an address and saves a drawn road stretch as an area', async ({
  page,
}) => {
  await mockMapServices(page);
  await startDraft(page);
  await page
    .getByRole('navigation', { name: 'Application steps' })
    .getByRole('button', { name: 'Usage details' })
    .click();

  const dialog = await drawParkvej(page);
  await expect(
    dialog.getByRole('textbox', { name: 'Street name' }),
  ).toHaveValue('Parkvej');
  await expect(dialog.getByLabel('House no. from')).toHaveValue('12');
  await expect(dialog.getByLabel('House no. to')).toHaveValue('20');
  await expect(dialog.getByLabel('Postal code')).toHaveValue('5260');
  await expect(dialog.getByLabel('City', { exact: false })).toHaveValue(
    'Odense S',
  );
  await dialog.getByRole('combobox', { name: /road status/i }).click();
  await page.getByRole('option', { name: 'Municipal road' }).click();
  await enterDate(dialog, 'Start date', '16112030');
  await enterDate(dialog, 'End date', '18112030');
  await page.getByRole('combobox', { name: /road element/i }).click();
  await page.getByRole('option', { name: 'Pavement' }).click();
  await page.getByRole('combobox', { name: /road side/i }).click();
  await page.getByRole('option', { name: 'Right' }).click();
  await page.getByLabel(/^length/i).fill('18');
  await page.getByLabel(/^width/i).fill('0,6');
  await dialog.getByRole('button', { name: 'Save area' }).click();

  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole('region', { name: 'Area 1 Parkvej' }),
  ).toBeVisible();
});
