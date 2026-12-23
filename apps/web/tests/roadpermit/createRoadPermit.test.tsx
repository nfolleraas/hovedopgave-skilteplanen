import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { AxiosError } from 'axios';
import { createMemoryRouter, Link, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getActors, updateActor } from '../../src/api/actors.api';
import { createArea, getApplicationAreas } from '../../src/api/areas.api';
import { apiClient } from '../../src/api/client.api';
import { getApplicationContactPersons } from '../../src/api/contact-persons.api';
import { uploadDocumentFile } from '../../src/api/document-upload.api';
import { getDocuments } from '../../src/api/documents.api';
import { getMunicipalities } from '../../src/api/municipalities.api';
import { roadSearchService } from '../../src/api/road-search.api';
import {
  createRoadPermitDraft,
  getRoadPermitDraft,
  getRoadPermitMaterialTypes,
  getRoadPermitTrafficChanges,
  getRoadPermitUsageTypes,
  listApplicationDrafts,
  listDraftApplicants,
  saveRoadPermitDraft,
  submitRoadPermitApplication,
} from '../../src/api/roadPermit.api';
import { routePaths } from '../../src/app/route-paths';
import ApplicationDetails from '../../src/pages/application-overview/details';
import ApplicationPage from '../../src/pages/application-page';
import CreateRoadPermitPage from '../../src/pages/application-page/create-road-permit';
import type { Document } from '../../src/pages/documents-page/document.types';
import type { Area } from '../../src/types/area.types';
import { renderWithTranslations } from '../renderWithTranslations';
import { uploadRequiredSignPlan } from './uploadRequiredSignPlan';

vi.mock('../../src/api/roadPermit.api', () => ({
  createRoadPermitDraft: vi.fn(),
  getRoadPermitDraft: vi.fn(),
  getRoadPermitMaterialTypes: vi.fn(),
  getRoadPermitTrafficChanges: vi.fn(),
  getRoadPermitUsageTypes: vi.fn(),
  listApplicationDrafts: vi.fn(),
  listDraftApplicants: vi.fn(),
  saveRoadPermitDraft: vi.fn(),
  submitRoadPermitApplication: vi.fn(),
}));

vi.mock('../../src/api/areas.api', () => ({
  createArea: vi.fn(),
  deleteArea: vi.fn(),
  getApplicationAreas: vi.fn(),
  updateArea: vi.fn(),
}));

vi.mock('../../src/api/contact-persons.api', () => ({
  getApplicationContactPersons: vi.fn(),
  createContactPerson: vi.fn(),
  updateContactPerson: vi.fn(),
  deleteContactPerson: vi.fn(),
}));

vi.mock('../../src/api/actors.api', () => ({
  createActor: vi.fn(),
  deleteActor: vi.fn(),
  getActors: vi.fn(),
  updateActor: vi.fn(),
}));

vi.mock(
  '../../src/api/client.api' /**
   * Supplies mock API methods for the road-permit form tests.
   * @returns The API client mock
   */,
  () => ({
    apiClient: {
      delete: vi.fn(),
      get: vi.fn(),
    },
  }),
);

vi.mock('../../src/api/document-upload.api', () => ({
  uploadDocumentFile: vi.fn(),
}));

vi.mock('../../src/api/documents.api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/api/documents.api')>()),
  getDocuments: vi.fn(),
}));

vi.mock('../../src/api/municipalities.api', () => ({
  getMunicipalities: vi.fn(),
}));

vi.mock('../../src/components/ui/map/DataforsyningenMap', async () => ({
  /** Replaces the map: the searched road is drawn without the real map. */
  DataforsyningenMap: (await import('../areas/drawn-road-map')).DrawnRoadMap,
}));

vi.mock('../../src/components/ui/map/AreaMapExcerpt', () => ({
  /** Keeps the area cards from looking up map data. */
  AreaMapExcerpt: () => null,
}));

const createDraft = vi.mocked(createRoadPermitDraft);
const loadAreas = vi.mocked(getApplicationAreas);
const createAreaRequest = vi.mocked(createArea);
const loadMunicipalities = vi.mocked(getMunicipalities);
const loadMaterialTypes = vi.mocked(getRoadPermitMaterialTypes);
const loadTrafficChanges = vi.mocked(getRoadPermitTrafficChanges);
const loadDraft = vi.mocked(getRoadPermitDraft);
const listDrafts = vi.mocked(listApplicationDrafts);
const saveDraft = vi.mocked(saveRoadPermitDraft);
const submitApplication = vi.mocked(submitRoadPermitApplication);
const loadContacts = vi.mocked(getApplicationContactPersons);
const loadDocuments = vi.mocked(getDocuments);
const uploadDocument = vi.mocked(uploadDocumentFile);
const deleteResource = vi.mocked(apiClient.delete);
const draftId = 'draft-123';
const testActor = {
  uuid: 'actor-123',
  role: 'Contractor',
  name: 'Test Contact',
  phoneNumber: '12345678',
  email: 'test@example.com',
  cvrNumber: '12345678',
  department: null,
  address: {
    uuid: 'address-123',
    street: 'Testvej',
    houseNumber: '1',
    postalCode: '5000',
    city: 'Odense',
  },
  contactPersons: [],
} as const;

/** Opens the actor's section; actor sections start collapsed. */
async function openActor(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    await screen.findByRole('button', { name: testActor.name, exact: true }),
  );
}
const siteContact = {
  uuid: 'contact-1',
  applicationId: draftId,
  actorId: testActor.uuid,
  name: 'Site Contact',
  availability: 'AllDay',
  phoneNumber: '12345678',
  email: 'site@example.com',
} as const;

/** The contact persons API answer for the draft, with one saved contact. */
function contactPersonsAnswer(contactPersons = [siteContact]) {
  return {
    application: {
      caseNumber: draftId,
      type: 'RoadUsePermit',
      status: 'Draft',
    },
    actors: [],
    contactPersons,
  } as unknown as Awaited<ReturnType<typeof getApplicationContactPersons>>;
}

/** An area with every field the road-permit area form requires. */
const completeArea: Area = {
  uuid: 'area-1',
  applicationId: draftId,
  roadName: 'Adamsgade',
  roadOwnership: 'Municipality',
  postalCode: '5000',
  houseNumberFrom: '5',
  houseNumberTo: '31',
  alternativeDescription: null,
  isManual: false,
  roadSection: 'Pavement',
  roadSectionDescription: null,
  roadSide: 'Right',
  direction: null,
  lengthInMeters: 18,
  widthInMeters: 0.6,
  depthInMeters: null,
  areaInSquareMeters: 10.8,
};

const existingDocument: Document = {
  applicationId: draftId,
  date: '2026-11-20T10:00:00.000Z',
  documentType: 'Other',
  name: 'existing-permit.pdf',
  url: '/previews/existing-permit.pdf',
  uuid: 'existing-document',
};

/**
 * Renders the permit form and its redirect destination in a memory router.
 * @param initialEntry - The initial URL for the permit flow.
 * @param waitForDraft - Whether to wait for the draft form to load.
 * @param language - The language used to render the flow.
 * @returns A promise resolving to the rendered view.
 */
async function renderPermitFlow(
  initialEntry = `${routePaths.createRoadPermit}?draft=${draftId}`,
  waitForDraft = initialEntry.startsWith(routePaths.createRoadPermit),
  language: 'en' | 'da' = 'en',
) {
  const router = createMemoryRouter(
    [
      {
        path: routePaths.createRoadPermit,
        element: (
          <>
            <Link to={routePaths.createApplication}>Application overview</Link>
            <CreateRoadPermitPage />
          </>
        ),
      },
      { path: routePaths.createApplication, element: <ApplicationPage /> },
    ],
    { initialEntries: [initialEntry] },
  );
  const view = await renderWithTranslations(
    <RouterProvider router={router} />,
    language,
  );
  if (waitForDraft) {
    await screen.findByRole('heading', {
      name: language === 'da' ? 'Kommune & titel' : 'Municipality & title',
    });
  }
  return view;
}

/**
 * Finds a button by its accessible name.
 * @param name - The accessible name or pattern to match
 * @returns The button whose accessible name matches the query
 */
function button(name: string | RegExp) {
  return screen.getByRole<HTMLButtonElement>('button', { name });
}

/**
 * Advances the form through the visible Next button.
 * @param user - The user-event instance that drives the form
 * @returns A promise that resolves after clicking Next
 */
async function next(user: UserEvent) {
  await user.click(button('Next'));
}

/**
 * Enters a title, filters the municipalities, and selects Odense.
 * @param user - The user-event instance that drives the form
 * @returns A promise that resolves after selecting Odense
 */
async function chooseMunicipality(user: UserEvent) {
  await user.type(screen.getByRole('textbox', { name: /title/i }), 'Road work');
  await user.type(screen.getByRole('searchbox'), 'oden');
  await user.click(screen.getByRole('radio', { name: 'Odense' }));
}

/**
 * Completes the municipality step and advances to usage details.
 * @param user - The user-event instance that drives the form
 * @returns A promise that resolves after advancing to usage details
 */
async function advanceToUsage(user: UserEvent) {
  await chooseMunicipality(user);
  await next(user);
}

/**
 * Completes the required steps and leaves the form on the submission summary.
 * @param user - The user-event instance that drives the form
 * @returns A promise that resolves once the required inputs are filled and the summary is open
 */
async function fillRequiredDetails(user: UserEvent) {
  await advanceToUsage(user);
  await user.click(screen.getByRole('combobox', { name: /type of use/i }));
  expect(screen.getByRole('option', { name: 'Water discharge' })).toBeTruthy();
  expect(screen.queryByRole('option', { name: 'Event' })).toBeNull();
  await user.click(screen.getByRole('option', { name: 'Construction work' }));

  await user.click(
    await screen.findByRole('button', { name: 'Search the map' }),
  );
  await user.type(
    await screen.findByRole('combobox', { name: 'Road or address' }),
    'Adamsgade',
  );
  await user.click(await screen.findByRole('option', { name: /Adamsgade/ }));
  const dialog = within(
    screen.getByRole('dialog', { name: 'Add road as an area' }),
  );
  await user.click(dialog.getByRole('combobox', { name: /road status/i }));
  await user.click(screen.getByRole('option', { name: 'Municipal road' }));
  const startDate = within(
    dialog.getByRole('group', { name: /Start date/ }),
  ).getAllByRole('spinbutton')[0];
  expect(startDate.getAttribute('aria-valuenow')).toBeNull();
  await user.click(startDate);
  await user.paste('16/11/2026');
  const endDate = within(
    dialog.getByRole('group', { name: /End date/ }),
  ).getAllByRole('spinbutton')[0];
  expect(endDate.getAttribute('aria-valuenow')).toBeNull();
  await user.click(endDate);
  await user.paste('18/11/2026');
  await user.click(screen.getByRole('combobox', { name: /road element/i }));
  await user.click(screen.getByRole('option', { name: 'Pavement' }));
  await user.click(screen.getByRole('combobox', { name: /road side/i }));
  await user.click(screen.getByRole('option', { name: 'Right' }));
  await user.type(screen.getByLabelText(/^length/i), '18');
  await user.type(screen.getByLabelText(/^width/i), '0,6');
  await user.click(dialog.getByRole('button', { name: 'Save area' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(createAreaRequest).not.toHaveBeenCalled();
  expect(loadAreas).not.toHaveBeenCalled();
  await next(user);

  await user.click(screen.getByRole('combobox', { name: /material type/i }));
  await user.click(screen.getByRole('option', { name: 'Container' }));
  await user.click(button('Add material'));
  await next(user);

  // The draft already has a saved contact person.
  expect(screen.getByRole('heading', { name: 'Actor' })).toBeTruthy();
  await openActor(user);
  await screen.findByText('Site Contact');
  await next(user);
  await user.click(screen.getByRole('combobox', { name: 'Traffic changes' }));
  await user.click(
    screen.getByRole('option', { name: 'Stopping and parking' }),
  );
  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('checkbox', { name: 'Type B' }));
  await next(user);
  await uploadRequiredSignPlan({
    applicationId: draftId,
    uploadDocument,
    user,
  });
  await next(user);
}

describe('Road permit application' /**
 * Registers tests for creating and viewing road permits.
 * @returns Nothing
 */, () => {
  afterEach(() => vi.unstubAllEnvs());

  beforeEach(() => {
    vi.stubEnv(
      'VITE_DATAFORSYNINGEN_PUBLISHABLE_TOKEN',
      'address-test-fixture',
    );
    vi.mocked(getActors)
      .mockReset()
      .mockResolvedValue([{ ...testActor, contactPersons: [] }]);
    vi.mocked(getRoadPermitUsageTypes).mockResolvedValue([
      'Construction',
      'WaterDischarge',
      'Other',
    ]);
    loadMaterialTypes
      .mockReset()
      .mockResolvedValue([
        'Banner',
        'TemporarySign',
        'PermanentSign',
        'DrillingRig',
        'Container',
        'Crane',
        'Truck',
        'Lift',
        'OfficeCabin',
        'WelfareCabin',
        'TrenchlessUnit',
        'ReliningUnit',
        'Scaffolding',
        'LoadingTower',
        'Tent',
        'Stage',
        'Grandstand',
        'Other',
      ]);
    loadTrafficChanges.mockReset().mockResolvedValue(['NoStoppingAndParking']);
    loadMunicipalities.mockReset().mockResolvedValue([
      { id: 1, name: 'Albertslund' },
      { id: 2, name: 'Billund' },
      { id: 3, name: 'Odense' },
    ]);
    createDraft.mockReset().mockResolvedValue({ caseNumber: draftId });
    loadAreas.mockReset().mockResolvedValue({
      application: {
        caseNumber: draftId,
        type: 'RoadUsePermit',
        status: 'Draft',
      },
      areas: [],
    });
    createAreaRequest.mockReset().mockResolvedValue(completeArea);
    roadSearchService.search = async () => [
      {
        id: 'road-1',
        roadName: 'Adamsgade',
        postalCode: '5000',
        city: 'Odense C',
      },
    ];
    loadDraft.mockReset().mockResolvedValue({
      status: 'loaded',
      applicationType: 'RoadUsePermit',
      draft: { actors: [{ ...testActor, contactPersons: [siteContact] }] },
    });
    listDrafts.mockReset().mockResolvedValue([]);
    saveDraft.mockReset().mockResolvedValue(undefined);
    submitApplication.mockReset();
    loadContacts.mockReset().mockResolvedValue(contactPersonsAnswer());
    loadDocuments.mockReset().mockResolvedValue([]);
    uploadDocument.mockReset();
    deleteResource.mockReset().mockResolvedValue(undefined);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ status: 'ok', fund: [] })),
    );
  });

  /**
   * Verifies that a submitted application opens as a read-only summary.
   * @param summaryOnly - The view flag, omitted by older API responses
   * @returns A promise that resolves after navigating back to the overview
   */
  async function verifyReadOnlySummary(
    summaryOnly: boolean | undefined,
  ): Promise<void> {
    const user = userEvent.setup();
    const savedAreas = [
      completeArea,
      {
        ...completeArea,
        uuid: 'area-2',
        roadName: 'Vestergade',
        alternativeDescription: 'Beskrivelse for det andet område',
      },
    ];
    loadAreas.mockResolvedValueOnce({
      application: {
        caseNumber: draftId,
        type: 'RoadUsePermit',
        status: 'InProgress',
      },
      areas: savedAreas,
    });
    vi.mocked(apiClient.get)
      .mockReset()
      .mockResolvedValueOnce({
        caseNumber: draftId,
        type: 'RoadUsePermit',
        status: 'InProgress',
        canEdit: false,
        ...(summaryOnly === undefined
          ? {}
          : { summaryOnly, areas: savedAreas }),
        formValues: { title: 'Submitted permit' },
      });
    loadDocuments.mockResolvedValueOnce([existingDocument]);
    const router = createMemoryRouter(
      [
        {
          path: routePaths.applicationDetails,
          element: <ApplicationDetails />,
        },
        {
          path: routePaths.applicationOverview,
          element: <p>Application list</p>,
        },
      ],
      {
        initialEntries: [
          {
            pathname: routePaths.applicationDetails,
            search: `?case=${draftId}`,
          },
        ],
      },
    );
    await renderWithTranslations(<RouterProvider router={router} />, 'en');

    await screen.findByRole('heading', { name: 'Application summary' });
    expect(apiClient.get).toHaveBeenCalledTimes(1);
    expect(loadMunicipalities).not.toHaveBeenCalled();
    expect(loadMaterialTypes).not.toHaveBeenCalled();
    expect(loadTrafficChanges).not.toHaveBeenCalled();
    expect(
      await screen.findByRole('heading', { name: 'Adamsgade' }),
    ).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Vestergade' })).toBeTruthy();
    expect(screen.getByText('Beskrivelse for det andet område')).toBeTruthy();
    expect(loadAreas).toHaveBeenCalledTimes(summaryOnly === undefined ? 1 : 0);
    expect(screen.getByText('Submitted permit')).toBeTruthy();
    expect(
      screen.queryByRole('heading', { name: 'Municipality & title' }),
    ).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: /save draft/i })).toBeNull();
    expect(await screen.findAllByText(existingDocument.name)).not.toHaveLength(
      0,
    );
    expect(screen.queryByRole('button', { name: /delete/i })).toBeNull();

    await user.click(
      screen.getByRole('link', { name: 'Tilbage til ansøgninger' }),
    );
    expect(screen.getByText('Application list')).toBeTruthy();
  }

  it.each([true, false, undefined])(
    'shows only the summary for a non-editable permit (API flag: %s)',
    verifyReadOnlySummary,
  );

  it('opens actor creation inside step four using the current application', async () => {
    const user = userEvent.setup();
    await renderPermitFlow();
    await user.click(button('Actor'));
    expect(getActors).not.toHaveBeenCalled();
    await user.click(button('Create actor'));
    expect(screen.getByRole('dialog', { name: 'Opret aktør' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Role' })).toBeTruthy();
    await user.click(button('Annuller'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('heading', { name: 'Actor' })).toBeTruthy();
  });

  it('requires a nonblank usage description only for Other', async () => {
    const user = userEvent.setup();
    await renderPermitFlow();
    await advanceToUsage(user);
    const select = screen.getByRole('combobox', { name: /type of use/i });
    expect(screen.queryByLabelText(/Describe the use/)).toBeNull();
    await user.click(select);
    await user.click(screen.getByRole('option', { name: 'Other' }));
    const description =
      screen.getByLabelText<HTMLInputElement>(/Describe the use/);
    expect(description.required).toBe(true);
    await user.type(description, '   ');
    await next(user);
    expect(description.getAttribute('aria-invalid')).toBe('true');
    expect(
      within(screen.getByRole('alert')).getByText(
        'Describe how the road area will be used.',
      ),
    ).toBeTruthy();
    await user.clear(description);
    await user.type(description, 'Film shoot');
    expect(description.getAttribute('aria-invalid')).toBe('false');
    expect(description.value).toBe('Film shoot');
    await user.click(select);
    await user.click(screen.getByRole('option', { name: 'Construction work' }));
    expect(screen.queryByLabelText(/Describe the use/)).toBeNull();
  });

  it.each(['RoadUsePermit', 'RoadUsePermitEvent'] as const)(
    'uses the saved %s application type for usage choices and actor roles',
    async (applicationType) => {
      loadDraft.mockResolvedValueOnce({
        status: 'loaded',
        applicationType,
        draft: {},
      });
      const user = userEvent.setup();
      await renderPermitFlow();
      expect(getRoadPermitUsageTypes).toHaveBeenLastCalledWith(
        applicationType === 'RoadUsePermitEvent'
          ? 'roadPermitEvent'
          : 'roadPermit',
      );
      await user.click(button('Actor'));
      await user.click(button('Create actor'));
      await user.click(screen.getByRole('combobox', { name: /role/i }));

      const supplier = screen.queryByRole('option', { name: 'Supplier' });
      expect(
        screen.queryByRole('option', { name: 'Network operator' }),
      ).toBeNull();
      const contractor = screen.queryByRole('option', { name: 'Contractor' });
      if (applicationType === 'RoadUsePermitEvent') {
        expect(supplier).toBeTruthy();
        expect(contractor).toBeNull();
      } else {
        expect(supplier).toBeNull();
        expect(contractor).toBeTruthy();
      }
    },
  );

  it('edits an actor without leaving the application and updates the summary', async () => {
    const user = userEvent.setup();
    loadDraft.mockResolvedValueOnce({
      status: 'loaded',
      applicationType: 'RoadUsePermit',
      draft: {
        actors: [
          {
            uuid: 'actor-123',
            role: 'Private',
            name: 'Test Contact',
            phoneNumber: '12345678',
            email: 'test@example.com',
            address: {
              street: 'Testvej',
              houseNumber: '1',
              postalCode: '5000',
              city: 'Odense',
            },
          },
        ],
      },
    });
    await renderPermitFlow();
    await user.click(button('Actor'));
    await user.click(button('Update Test Contact'));
    const phone = screen.getByRole('textbox', { name: 'Telefonnummer' });
    await user.clear(phone);
    await user.type(phone, '87654321');
    await user.click(button('Opdater aktør'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(updateActor).not.toHaveBeenCalled();
    await user.click(button('Save draft'));
    expect(saveDraft).toHaveBeenCalledWith(
      draftId,
      expect.objectContaining({
        actors: [
          expect.objectContaining({
            uuid: 'actor-123',
            phoneNumber: '87654321',
          }),
        ],
      }),
    );
    await user.click(button('Review & submission'));
    expect(screen.getByText('87654321')).toBeTruthy();
  });

  /**
   * Checks that an administrator confirms a selection before creating a draft.
   * @returns A promise resolving after keyboard selection and confirmation.
   */
  it('creates a draft for the applicant selected by an administrator', async () => {
    const user = userEvent.setup();
    vi.mocked(listDraftApplicants).mockResolvedValue([
      { uuid: 'first', name: 'Anna', email: 'a@example.com' },
      { uuid: 'second', name: 'Bo', email: 'b@example.com' },
    ]);
    listDrafts.mockResolvedValueOnce([
      { caseNumber: 'existing', title: 'Existing draft', canResume: true },
    ]);
    const router = createMemoryRouter(
      [
        { path: '/', element: <ApplicationPage /> },
        {
          path: routePaths.createRoadPermit,
          loader: () => ({ actor: 'ADMINISTRATOR' }),
          element: <CreateRoadPermitPage />,
        },
      ],
      { hydrationData: { loaderData: { '0': { actor: 'ADMINISTRATOR' } } } },
    );
    await renderWithTranslations(<RouterProvider router={router} />, 'en');
    const existing = await screen.findByRole('link', {
      name: 'Existing draft',
    });
    expect(existing.getAttribute('href')).toContain('draft=existing');
    await user.click(button('Apply for a road occupancy permit'));
    await screen.findByRole('radio', { name: /Anna/ });
    expect(createDraft).not.toHaveBeenCalled();
    await user.tab();
    await user.keyboard(' {ArrowDown}');
    await user.click(button('Create draft'));
    expect(createDraft).toHaveBeenCalledExactlyOnceWith('second');
    await screen.findByRole('heading', { name: 'Municipality & title' });
    expect(getActors).not.toHaveBeenCalled();
    expect(loadContacts).not.toHaveBeenCalled();
    expect(loadDocuments).not.toHaveBeenCalled();
    await user.click(button('Review & submission'));
    expect(
      screen.getByRole('heading', { name: 'Review & submission' }),
    ).toBeTruthy();
    expect(loadDraft).toHaveBeenCalledExactlyOnceWith(draftId);
  });

  it('creates the draft from the application overview before opening the form', async () => {
    const user = userEvent.setup();
    await renderPermitFlow(routePaths.createApplication);
    expect(createDraft).not.toHaveBeenCalled();

    await user.click(button('Apply for a road occupancy permit'));

    await screen.findByRole('heading', { name: 'Municipality & title' });
    expect(createDraft).toHaveBeenCalledExactlyOnceWith();
    expect(loadDraft).toHaveBeenCalledExactlyOnceWith(draftId);
    expect(saveDraft).not.toHaveBeenCalled();
    expect(submitApplication).not.toHaveBeenCalled();
  });

  it('lists saved drafts and opens the selected case without creating a new one', async () => {
    const user = userEvent.setup();
    listDrafts.mockResolvedValueOnce([
      { caseNumber: 'saved-case', title: 'Road work', canResume: true },
      { caseNumber: 'untitled-case', title: '', canResume: true },
      { caseNumber: 'legacy-case', title: 'Legacy permit', canResume: false },
    ]);
    loadDraft.mockResolvedValueOnce({
      status: 'loaded',
      applicationType: 'RoadUsePermit',
      draft: { title: 'Road work' },
    });
    await renderPermitFlow(routePaths.createApplication);

    const draftList = within(
      await screen.findByRole('region', { name: 'Drafts (3)' }),
    );
    const draftLink = draftList.getByRole('link', { name: 'Road work' });
    expect(
      draftList.getByRole('link', { name: 'Untitled draft' }),
    ).toBeTruthy();
    expect(draftList.getByText('Legacy permit')).toBeTruthy();
    expect(draftList.queryByRole('link', { name: 'Legacy permit' })).toBeNull();

    await user.click(draftLink);
    const title = await screen.findByRole<HTMLInputElement>('textbox', {
      name: /title/i,
    });
    expect(title.value).toBe('Road work');
    expect(loadDraft).toHaveBeenCalledExactlyOnceWith('saved-case');
    expect(createDraft).not.toHaveBeenCalled();
  });

  it('shows an empty state when there are no drafts', async () => {
    await renderPermitFlow(routePaths.createApplication);

    expect(await screen.findByText('There are no drafts yet.')).toBeTruthy();
  });

  it('reports a draft list failure while keeping the create action available', async () => {
    listDrafts.mockRejectedValueOnce(new Error('Connection failed'));
    await renderPermitFlow(routePaths.createApplication);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Drafts could not be loaded.',
    );
    expect(button('Apply for a road occupancy permit').disabled).toBe(false);
  });

  it('only saves incomplete field edits when Save draft is pressed', async () => {
    const user = userEvent.setup();
    await renderPermitFlow();
    const title = await screen.findByRole('textbox', { name: /title/i });
    await user.type(title, 'Road work');
    expect(saveDraft).not.toHaveBeenCalled();

    await user.click(button('Save draft'));

    await screen.findByText('Draft saved.');
    expect(saveDraft).toHaveBeenCalledExactlyOnceWith(
      draftId,
      expect.objectContaining({
        title: 'Road work',
        municipalityName: null,
        usageDetails: expect.objectContaining({ startDate: '', road: '' }),
      }),
    );
    expect(createDraft).not.toHaveBeenCalled();
    expect(submitApplication).not.toHaveBeenCalled();
  });

  it('loads the saved fields without creating a new draft', async () => {
    loadDraft.mockResolvedValueOnce({
      status: 'loaded',
      applicationType: 'RoadUsePermit',
      draft: {
        title: 'Saved title',
        applicantReference: 'Project 007',
        municipalityName: 'Odense',
        usageDetails: { road: 'Adamsgade' },
      },
    });
    await renderPermitFlow();
    const title = await screen.findByRole<HTMLInputElement>('textbox', {
      name: /title/i,
    });
    expect(title.value).toBe('Saved title');
    expect(
      screen.getByRole<HTMLInputElement>('textbox', {
        name: /applicant reference/i,
      }).value,
    ).toBe('Project 007');
    expect(
      (await screen.findByRole<HTMLInputElement>('radio', { name: 'Odense' }))
        .checked,
    ).toBe(true);
    expect(createDraft).not.toHaveBeenCalled();
  });

  it('offers a way back to applications when a saved draft is malformed', async () => {
    loadDraft.mockResolvedValueOnce({ status: 'invalid' });
    await renderPermitFlow(undefined, false);
    expect((await screen.findByRole('alert')).textContent).toContain(
      'The saved draft contains data that could not be loaded.',
    );
    await userEvent
      .setup()
      .click(screen.getByRole('link', { name: 'Back to applications' }));
    expect(
      await screen.findByRole('button', {
        name: 'Apply for a road occupancy permit',
      }),
    ).toBeTruthy();
    expect(saveDraft).not.toHaveBeenCalled();
  });

  it('retries loading a temporarily unavailable draft', async () => {
    loadDraft.mockResolvedValueOnce({ status: 'serviceUnavailable' });
    await renderPermitFlow(undefined, false);
    expect((await screen.findByRole('alert')).textContent).toContain(
      'The service is temporarily unavailable. Stay on this page and try again shortly.',
    );
    await userEvent
      .setup()
      .click(
        await screen.findByRole('button', { name: 'Retry loading draft' }),
      );
    expect(
      await screen.findByRole('heading', { name: 'Municipality & title' }),
    ).toBeTruthy();
    expect(loadDraft).toHaveBeenCalledTimes(2);
  });

  it('retries loading municipality choices without clearing the title', async () => {
    const user = userEvent.setup();
    loadMunicipalities.mockRejectedValueOnce(new Error('Connection failed'));
    await renderPermitFlow();
    const title = screen.getByRole<HTMLInputElement>('textbox', {
      name: /title/i,
    });
    await user.type(title, 'Road work');
    await user.click(button('Retry loading municipalities'));

    expect(await screen.findByRole('radio', { name: 'Odense' })).toBeTruthy();
    expect(title.value).toBe('Road work');
    expect(loadMunicipalities).toHaveBeenCalledTimes(2);
  });

  it('waits for uploads before allowing the draft to be saved and left', /**
   * Checks that saving stays disabled until the uploaded reference can be included.
   * @returns A promise that resolves after verifying the saved reference
   */ async () => {
    const user = userEvent.setup();
    const uploaded = { ...existingDocument, applicationId: draftId };
    let finishUpload!: () => void;
    const pending = new Promise<Awaited<ReturnType<typeof uploadDocumentFile>>>(
      /**
       * Holds the upload response until both save actions have been checked.
       * @param resolve - Completes the mocked upload
       * @returns Nothing after capturing the completion callback
       */ (resolve) => {
        finishUpload = /**
         * Completes the upload with the document reference to save.
         * @returns Nothing after completing the mocked request
         */ () => resolve({ document: uploaded, status: 'fulfilled' });
      },
    );
    uploadDocument.mockReturnValueOnce(pending);
    const { container } = await renderPermitFlow();
    await user.click(button('Documents and sign plans'));
    const input =
      container.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('Sign-plan input was not rendered.');
    await user.upload(
      input,
      new File(['plan'], 'sign-plan.pdf', { type: 'application/pdf' }),
    );

    expect(button('Save draft').disabled).toBe(true);
    await user.click(
      screen.getByRole('link', { name: 'Application overview' }),
    );
    expect(button('Save and leave').disabled).toBe(true);
    expect(saveDraft).not.toHaveBeenCalled();

    finishUpload();
    await waitFor(() => expect(button('Save and leave').disabled).toBe(false));
    await user.click(button('Save and leave'));
    await screen.findByRole('button', {
      name: 'Apply for a road occupancy permit',
    });
    expect(saveDraft).toHaveBeenCalledExactlyOnceWith(
      draftId,
      expect.objectContaining({ documents: [uploaded] }),
    );
  });

  it('lets the user keep editing or leave without saving', async () => {
    const user = userEvent.setup();
    await renderPermitFlow();
    const title = screen.getByRole<HTMLInputElement>('textbox', {
      name: /title/i,
    });
    await user.type(title, 'Unsaved work');
    const overview = screen.getByRole('link', { name: 'Application overview' });

    await user.click(overview);
    const dialog = screen.getByRole('dialog', { name: 'Unsaved changes' });
    await user.click(
      within(dialog).getByRole('button', { name: 'Keep editing' }),
    );
    expect(title.value).toBe('Unsaved work');

    await user.click(overview);
    await user.click(button('Leave without saving'));
    await screen.findByRole('button', {
      name: 'Apply for a road occupancy permit',
    });
    expect(saveDraft).not.toHaveBeenCalled();
  });

  it('stays on the form if Save and leave fails, then leaves after a successful retry', async () => {
    const user = userEvent.setup();
    saveDraft.mockRejectedValueOnce(new Error('Save failed'));
    await renderPermitFlow();
    await user.type(
      screen.getByRole('textbox', { name: /applicant reference/i }),
      '007',
    );
    await user.type(
      screen.getByRole('textbox', { name: /title/i }),
      'Road work',
    );
    await user.click(
      screen.getByRole('link', { name: 'Application overview' }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Unsaved changes' });

    await user.click(button('Save and leave'));
    expect((await within(dialog).findByRole('alert')).textContent).toContain(
      'The draft could not be saved. Try again.',
    );
    expect(saveDraft).toHaveBeenCalledExactlyOnceWith(
      draftId,
      expect.objectContaining({
        title: 'Road work',
        applicantReference: '007',
      }),
    );

    await user.click(button('Save and leave'));
    await screen.findByRole('button', {
      name: 'Apply for a road occupancy permit',
    });
    expect(saveDraft).toHaveBeenCalledTimes(2);
  });

  it('requests the browser warning only while the form has unsaved edits', async () => {
    const user = userEvent.setup();
    await renderPermitFlow();
    const title = screen.getByRole('textbox', { name: /title/i });

    expect(
      window.dispatchEvent(new Event('beforeunload', { cancelable: true })),
    ).toBe(true);
    await user.type(title, 'Road work');
    expect(
      window.dispatchEvent(new Event('beforeunload', { cancelable: true })),
    ).toBe(false);
    await user.click(button('Save draft'));
    await screen.findByText('Draft saved.');
    expect(
      window.dispatchEvent(new Event('beforeunload', { cancelable: true })),
    ).toBe(true);

    await user.click(
      screen.getByRole('link', { name: 'Application overview' }),
    );
    await screen.findByRole('button', {
      name: 'Apply for a road occupancy permit',
    });
  });

  it('keeps edited values and allows a retry when saving fails', async () => {
    const user = userEvent.setup();
    saveDraft.mockRejectedValueOnce(
      new AxiosError('Network failed', AxiosError.ERR_NETWORK),
    );
    await renderPermitFlow();

    const title = screen.getByRole<HTMLInputElement>('textbox', {
      name: /title/i,
    });
    await user.type(title, 'Keep these edits');
    await user.click(button('Save draft'));
    await screen.findByText(
      'We could not confirm that the draft was saved. Check your connection and try saving again.',
    );
    expect(title.value).toBe('Keep these edits');
    await user.click(button('Save draft'));

    await screen.findByText('Draft saved.');
    expect(saveDraft).toHaveBeenCalledTimes(2);
    expect(saveDraft.mock.calls[1]).toEqual(saveDraft.mock.calls[0]);
  });

  it('explains that a conflicting draft can no longer be edited', async () => {
    const user = userEvent.setup();
    saveDraft.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 409 },
    });
    await renderPermitFlow();
    await user.click(button('Save draft'));

    await screen.findByText(
      'This draft can no longer be edited. Go to the application overview to check its status.',
    );
  });

  it('shows required-field errors and stays on the first step', async () => {
    const user = userEvent.setup();
    await renderPermitFlow();

    await next(user);

    const errors = within(screen.getByRole('alert'));
    expect(errors.getByText('Enter a title.')).toBeTruthy();
    expect(
      errors.getByText('Select a municipality from the list.'),
    ).toBeTruthy();
    expect(
      screen.getByRole('heading', { name: 'Municipality & title' }),
    ).toBeTruthy();
    expect(submitApplication).not.toHaveBeenCalled();
  });

  it('marks the step left through the sidebar and updates it when corrected', async () => {
    const user = userEvent.setup();
    await renderPermitFlow();

    const steps = within(
      screen.getByRole('navigation', { name: 'Application steps' }),
    );
    const firstStep = steps.getByRole('button', {
      name: 'Choose municipality & title',
    });
    expect(firstStep.hasAttribute('aria-describedby')).toBe(false);

    await user.click(steps.getByRole('button', { name: 'Actor' }));

    expect(document.activeElement).toBe(
      screen.getByRole('heading', { name: 'Actor' }),
    );
    expect(
      steps.getByRole('button', {
        name: 'Choose municipality & title',
        description: /Missing or invalid information.*Enter a title/,
      }),
    ).toBe(firstStep);
    expect(screen.queryByRole('alert')).toBeNull();

    await user.hover(firstStep);
    const missingFields = within(await screen.findByRole('tooltip'));
    expect(missingFields.getByText('Enter a title.')).toBeTruthy();
    expect(
      missingFields.getByText('Select a municipality from the list.'),
    ).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());

    await user.click(firstStep);
    expect(
      within(screen.getByRole('alert')).getByText('Enter a title.'),
    ).toBeTruthy();
    await chooseMunicipality(user);
    await user.click(steps.getByRole('button', { name: 'Materials' }));

    expect(
      steps.getByRole('button', {
        name: 'Choose municipality & title',
        description: 'Step complete',
      }),
    ).toBe(firstStep);
  });

  it('selects a filtered municipality by keyboard and keeps it when going back', async () => {
    const user = userEvent.setup();
    await renderPermitFlow();

    await user.type(
      screen.getByRole('textbox', { name: /title/i }),
      'Road work',
    );
    await user.type(screen.getByRole('searchbox'), 'l');
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(
      screen.getByRole('radio', { name: 'Albertslund' }),
    );
    await user.tab({ shift: true });
    await user.keyboard('{ArrowUp}');
    const billund = screen.getByRole<HTMLInputElement>('radio', {
      name: 'Billund',
    });
    expect(document.activeElement).toBe(billund);
    await user.keyboard('{Enter}');
    expect(billund.checked).toBe(true);
    await next(user);
    await user.click(button('Back'));

    expect(screen.getByRole<HTMLInputElement>('searchbox').value).toBe(
      'Billund',
    );
    expect(
      screen.getByRole<HTMLInputElement>('radio', { name: 'Billund' }).checked,
    ).toBe(true);
    expect(
      screen.getByRole<HTMLInputElement>('textbox', { name: /title/i }).value,
    ).toBe('Road work');
  });

  it.each([
    [
      'en',
      'Materials',
      'Material type',
      'Crane',
      'Scaffolding',
      'Other',
      'Add material',
    ],
    [
      'da',
      'Materiale',
      'Materialetype',
      'Kran',
      'Stillads',
      'Andet',
      'Tilføj materiale',
    ],
  ] as const)(
    'loads and translates API material choices in %s',
    async (language, step, label, crane, scaffolding, other, add) => {
      const user = userEvent.setup();
      loadMaterialTypes.mockResolvedValue(['Crane', 'Scaffolding', 'Other']);
      await renderPermitFlow(undefined, undefined, language);
      await user.click(button(step));
      await user.click(
        screen.getByRole('combobox', { name: new RegExp(label) }),
      );
      expect(
        screen
          .getAllByRole('option')
          .filter((option) => option.getAttribute('aria-disabled') !== 'true'),
      ).toHaveLength(3);
      expect(screen.getByRole('option', { name: scaffolding })).toBeTruthy();
      expect(screen.getByRole('option', { name: other })).toBeTruthy();
      await user.click(screen.getByRole('option', { name: crane }));
      await user.click(button(add));
      expect(within(screen.getByRole('table')).getByText(crane)).toBeTruthy();
      expect(loadMaterialTypes).toHaveBeenCalledExactlyOnceWith();
    },
  );

  it('retries loading material choices and keeps the saved material selected', async () => {
    const user = userEvent.setup();
    loadMaterialTypes.mockRejectedValueOnce(new Error('Unavailable'));
    loadDraft.mockResolvedValue({
      status: 'loaded',
      applicationType: 'RoadUsePermit',
      draft: { materialDraft: { type: 'Scaffolding', quantity: '2' } },
    });
    await renderPermitFlow();
    await user.click(button('Materials'));
    expect(button('Add material').disabled).toBe(true);
    await user.click(
      within(screen.getByRole('alert')).getByRole('button', {
        name: 'Try again',
      }),
    );
    await waitFor(() => expect(button('Add material').disabled).toBe(false));
    expect(
      screen.getByRole('combobox', { name: /material type/i }).textContent,
    ).toBe('Scaffolding');
    await user.click(button('Add material'));
    await user.click(button('Save draft'));
    expect(saveDraft).toHaveBeenCalledWith(
      draftId,
      expect.objectContaining({
        materials: [
          expect.objectContaining({ type: 'Scaffolding', quantity: 2 }),
        ],
      }),
    );
  });

  it('requires at least one material in the list before advancing', async () => {
    const user = userEvent.setup();
    await renderPermitFlow();
    await user.click(button('Materials'));
    await next(user);

    const steps = within(
      screen.getByRole('navigation', { name: 'Application steps' }),
    );
    expect(
      within(screen.getByRole('alert')).getByText(
        'Add at least one material to the list.',
      ),
    ).toBeTruthy();
    expect(
      steps.getByRole('button', {
        name: 'Materials',
        description:
          /Missing or invalid information.*Add at least one material/,
      }),
    ).toBeTruthy();

    await user.click(screen.getByRole('combobox', { name: /material type/i }));
    await user.click(screen.getByRole('option', { name: 'Container' }));
    await next(user);

    expect(
      within(screen.getByRole('alert')).getByText(
        'Add the material, save your changes, or cancel the draft.',
      ),
    ).toBeTruthy();

    await user.click(button('Add material'));
    expect(
      within(screen.getByRole('table')).getByText('Container'),
    ).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(
      steps.getByRole('button', {
        name: 'Materials',
        description: 'Step complete',
      }),
    ).toBeTruthy();
    await next(user);
    expect(screen.getByRole('heading', { name: 'Actor' })).toBeTruthy();
  });

  it('requires a saved contact person before advancing from the contact step', async () => {
    const user = userEvent.setup();
    loadDraft.mockResolvedValueOnce({
      status: 'loaded',
      applicationType: 'RoadUsePermit',
      draft: { actors: [{ ...testActor }] },
    });
    await renderPermitFlow();
    await user.click(button('Actor'));
    await openActor(user);

    expect(
      await screen.findByText(
        'There are no contact persons for this actor yet.',
      ),
    ).toBeTruthy();
    expect(button('Create contact at Test Contact')).toBeTruthy();
    await next(user);
    expect(
      within(screen.getByRole('alert')).getByText(
        'Add a contact person for every non-private actor.',
      ),
    ).toBeTruthy();
    expect(loadContacts).not.toHaveBeenCalled();
  });

  it('restores contact persons from the draft without separate API requests', /**
   * Verifies restored draft contacts do not depend on the contact API.
   * @returns A promise that resolves after checking the restored contact
   */ async (): Promise<void> => {
    const user = userEvent.setup();
    loadContacts.mockRejectedValue(new AxiosError('Network Error'));
    await renderPermitFlow();
    await user.click(button('Actor'));

    await openActor(user);
    expect(await screen.findByText('Site Contact')).toBeTruthy();
    expect(loadContacts).not.toHaveBeenCalled();
  });

  it('requires an explicit traffic measure before advancing', async () => {
    const user = userEvent.setup();
    await renderPermitFlow();
    await user.click(button('Road markings'));
    await next(user);

    expect(
      within(screen.getByRole('alert')).getByText(
        'Select at least one traffic measure.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole('button', {
        name: 'Road markings',
        description: /Select at least one traffic measure/,
      }),
    ).toBeTruthy();

    await user.click(screen.getByRole('checkbox', { name: 'Type I' }));
    expect(screen.queryByRole('alert')).toBeNull();
    await next(user);
    expect(
      screen.getByRole('heading', { name: 'Documents and sign plans' }),
    ).toBeTruthy();
  });

  it('highlights incomplete summary fields and only scrolls when requested', async () => {
    loadDraft.mockResolvedValueOnce({
      status: 'loaded',
      applicationType: 'RoadUsePermit',
      draft: {},
    });
    vi.mocked(getActors).mockResolvedValueOnce([]);
    const user = userEvent.setup();
    const scrollIntoView = vi.mocked(HTMLElement.prototype.scrollIntoView);
    scrollIntoView.mockClear();
    loadContacts.mockResolvedValue(contactPersonsAnswer([]));
    await renderPermitFlow();
    await user.click(button('Review & submission'));
    const confirmation = screen.getByRole('checkbox', { name: /I declare/i });
    expect(screen.queryByText('Enter a title.')).toBeNull();
    await user.click(confirmation);
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(confirmation);

    for (const message of [
      'Enter a title.',
      'Select a municipality from the list.',
      'Add at least one material to the list.',
      'Select a start date.',
      'Select at least one traffic measure.',
    ]) {
      expect(screen.getByText(message)).toBeTruthy();
    }
    expect(button('Submit application').disabled).toBe(true);
    expect(
      screen.getByRole('heading', { name: 'Review & submission' }),
    ).toBeTruthy();
    const alert = within(screen.getByRole('alert'));
    expect(alert.getByText('Fix the highlighted fields.')).toBeTruthy();
    await user.click(alert.getByRole('button', { name: 'See what’s missing' }));
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({
      behavior: 'smooth',
      block: 'center',
    });
    const title = screen.getByRole('group', { name: 'Title' });
    expect(scrollIntoView.mock.contexts[0]).toBe(title);
    expect(document.activeElement).toBe(title);

    await user.click(button('Choose municipality & title'));
    await chooseMunicipality(user);
    await user.click(button('Review & submission'));
    expect(screen.queryByText('Enter a title.')).toBeNull();
    await user.click(button('See what’s missing'));
    expect(document.activeElement).toBe(
      screen.getByRole('group', { name: 'Start date' }),
    );
    const checkedConfirmation = screen.getByRole('checkbox', {
      name: /I declare/i,
    });
    await user.click(checkedConfirmation);
    expect(
      screen.queryByText('Add at least one material to the list.'),
    ).toBeNull();
    expect(screen.queryByText('Fix the highlighted fields.')).toBeNull();
  });

  it('shares uploaded and deleted documents between the document step and summary', async () => {
    const user = userEvent.setup();
    const uploadedDocuments: Document[] = [];
    loadDraft.mockResolvedValueOnce({
      status: 'loaded',
      applicationType: 'RoadUsePermit',
      draft: { documents: [existingDocument] },
    });
    uploadDocument.mockImplementation(async (file, applicationId, type) => {
      const document: Document = {
        applicationId,
        date: '2026-11-21T12:00:00.000Z',
        documentType: type,
        name: file.name,
        url: `/previews/${file.name}`,
        uuid: `uploaded-${type}`,
      };
      uploadedDocuments.push(document);
      return { document, status: 'fulfilled' };
    });
    const view = await renderPermitFlow();
    const { container } = view;

    await user.click(button('Documents and sign plans'));
    expect(container.querySelectorAll('main')).toHaveLength(1);
    expect(document.title).toBe('Apply for a road permit | Skilteplanen');
    expect(loadDocuments).not.toHaveBeenCalled();
    expect(
      await screen.findByRole('button', {
        name: 'Preview existing-permit.pdf',
      }),
    ).toBeTruthy();

    await user.click(button('Add document'));
    const dialog = screen.getByRole('dialog', { name: 'Add document' });
    const documentInput =
      dialog.querySelector<HTMLInputElement>('input[type="file"]');
    if (!documentInput) throw new Error('Document input was not rendered.');
    await user.upload(
      documentInput,
      new File(['permit'], 'work-zone-photo.jpg', { type: 'image/jpeg' }),
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Close document upload' }),
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Add document' })).toBeNull(),
    );
    expect(
      await screen.findByRole('button', {
        name: 'Preview work-zone-photo.jpg',
      }),
    ).toBeTruthy();

    const signPlanInput =
      container.querySelector<HTMLInputElement>('input[type="file"]');
    if (!signPlanInput) throw new Error('Sign-plan input was not rendered.');
    await user.upload(
      signPlanInput,
      new File(['plan'], 'sign-plan.pdf', { type: 'application/pdf' }),
    );
    await screen.findByRole('button', { name: 'Preview sign-plan.pdf' });

    await user.click(button('Review & submission'));
    for (const name of [
      'existing-permit.pdf',
      'work-zone-photo.jpg',
      'sign-plan.pdf',
    ]) {
      expect(
        screen.getByRole('button', { name: `Preview ${name}` }),
      ).toBeTruthy();
    }

    await user.click(
      screen.getByRole('button', { name: 'Preview existing-permit.pdf' }),
    );
    const previewDialog = within(
      screen.getByRole('dialog', {
        name: /^Preview of existing-permit\.pdf/,
      }),
    );
    await user.click(
      previewDialog.getByRole('button', { name: 'Close preview' }),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', {
          name: /^Preview of existing-permit\.pdf/,
        }),
      ).toBeNull(),
    );

    await user.click(
      screen.getByRole('button', { name: 'Delete work-zone-photo.jpg' }),
    );
    const deleteDialog = within(
      screen.getByRole('dialog', { name: 'Confirm deletion' }),
    );
    await user.click(deleteDialog.getByRole('button', { name: 'Delete' }));
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Preview work-zone-photo.jpg' }),
      ).toBeNull(),
    );
    expect(deleteResource).not.toHaveBeenCalled();

    await user.click(button('Documents and sign plans'));
    expect(
      screen.queryByRole('button', { name: 'Preview work-zone-photo.jpg' }),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Preview sign-plan.pdf' }),
    ).toBeTruthy();

    await user.click(button('Save draft'));
    const snapshot = saveDraft.mock.calls.at(-1)?.[1];
    if (!snapshot) throw new Error('Draft snapshot was not saved.');
    view.unmount();
    loadDraft.mockResolvedValueOnce({
      status: 'loaded',
      applicationType: 'RoadUsePermit',
      draft: snapshot,
    });
    await renderPermitFlow();
    await user.click(button('Documents and sign plans'));
    expect(
      await screen.findByRole('button', { name: 'Preview sign-plan.pdf' }),
    ).toBeTruthy();
  });

  it('restores documents from the saved snapshot and shows an empty list without a second load request', async () => {
    const user = userEvent.setup();
    const view = await renderPermitFlow();
    await user.click(button('Review & submission'));
    expect(
      screen.getByText('No documents have been uploaded yet.'),
    ).toBeTruthy();
    expect(loadDocuments).not.toHaveBeenCalled();
    view.unmount();
    loadDraft.mockResolvedValueOnce({
      status: 'loaded',
      applicationType: 'RoadUsePermit',
      draft: { documents: [existingDocument] },
    });
    await renderPermitFlow();
    await user.click(button('Review & submission'));
    expect(
      screen.getByRole('button', { name: 'Preview existing-permit.pdf' }),
    ).toBeTruthy();
  });

  it('allows submission with a contact person and redirects after confirmation and success', async () => {
    const user = userEvent.setup();
    /**
     * Fails if the test tries to finish submission before the mock request starts.
     * @returns Nothing; throws if called before the mock request starts
     */
    let finishRequest: () => void = () => {
      throw new Error('Submission request was not started');
    };
    submitApplication.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          finishRequest = () => resolve();
        }),
    );
    await renderPermitFlow();
    await fillRequiredDetails(user);

    const submit = button('Submit application');
    expect(submit.disabled).toBe(true);
    await user.click(screen.getByRole('checkbox', { name: /I declare/i }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(submit.disabled).toBe(false);
    await user.click(submit);

    const pending = await screen.findByRole('dialog', {
      name: 'Sending your application…',
    });
    expect(
      within(pending).getByRole('progressbar', { hidden: true }),
    ).toBeTruthy();
    expect(submit.disabled).toBe(true);
    expect(submitApplication).toHaveBeenCalledExactlyOnceWith(
      draftId,
      expect.objectContaining({
        municipalityName: 'Odense',
        confirmed: true,
        contactInformation: {
          name: 'Test Contact',
          phone: '12345678',
          email: 'test@example.com',
        },
        roadMarking: expect.objectContaining({
          trafficChanges: ['NoStoppingAndParking'],
        }),
        usageDetails: expect.objectContaining({
          usage: 'Construction',
          road: 'Adamsgade',
          houseNumberFrom: '5',
          houseNumberTo: '31',
          postalCode: '5000',
          city: 'Odense C',
        }),
      }),
    );
    expect(createAreaRequest).not.toHaveBeenCalled();
    expect(submitApplication.mock.calls[0][1].areas).toEqual([
      expect.objectContaining({
        roadName: 'Adamsgade',
        roadOwnership: 'Municipality',
        roadSection: 'Pavement',
        roadSide: 'Right',
        lengthInMeters: 18,
        widthInMeters: 0.6,
      }),
    ]);

    await act(async () => finishRequest());
    const success = await screen.findByRole('dialog', {
      name: 'Your application has been submitted.',
    });
    expect(success).toBe(pending);
    expect(submit.disabled).toBe(true);
    await screen.findByRole(
      'heading',
      { name: 'Choose an application type' },
      { timeout: 2000 },
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows a failed request and allows the same application to be retried', async () => {
    const user = userEvent.setup();
    submitApplication.mockRejectedValueOnce(
      new AxiosError('Network failed', AxiosError.ERR_NETWORK),
    );
    submitApplication.mockResolvedValueOnce(undefined);
    loadDraft.mockResolvedValueOnce({
      status: 'loaded',
      applicationType: 'RoadUsePermit',
      draft: {
        actors: [
          {
            contactPersons: [siteContact],
            uuid: 'actor-123',
            role: 'Contractor',
            cvrNumber: '12345678',
            name: 'Test Contact',
            phoneNumber: '12345678',
            email: 'test@example.com',
            address: {
              street: 'Testvej',
              houseNumber: '1',
              postalCode: '5000',
              city: 'Odense',
            },
          },
        ],
      },
    });
    await renderPermitFlow();
    await fillRequiredDetails(user);

    await user.click(screen.getByRole('checkbox', { name: /I declare/i }));
    const submit = button('Submit application');
    await user.click(submit);
    expect(submitApplication).toHaveBeenNthCalledWith(
      1,
      draftId,
      expect.objectContaining({
        contactInformation: {
          name: 'Test Contact',
          phone: '12345678',
          email: 'test@example.com',
        },
      }),
    );
    await screen.findByText(
      'We could not confirm that your application was submitted. Check its status in the application overview before trying again.',
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(
      screen.queryByRole('heading', { name: 'Choose an application type' }),
    ).toBeNull();
    expect(submit.disabled).toBe(false);
    await user.click(submit);

    await screen.findByRole('dialog', {
      name: 'Your application has been submitted.',
    });
    expect(submitApplication).toHaveBeenCalledTimes(2);
    expect(submitApplication.mock.calls[0][0]).toBe(draftId);
    expect(submitApplication.mock.calls[0]).toEqual(
      submitApplication.mock.calls[1],
    );
  });

  it('marks a municipality rejected by the API until the applicant changes it', async () => {
    const user = userEvent.setup();
    submitApplication.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 400, data: { code: 'MUNICIPALITY_UNAVAILABLE' } },
    });
    await renderPermitFlow();
    await fillRequiredDetails(user);
    await user.click(screen.getByRole('checkbox', { name: /I declare/i }));
    await user.click(button('Submit application'));

    const message =
      'The selected municipality is no longer available. Select another municipality.';
    expect((await screen.findByRole('alert')).textContent).toContain(message);
    expect(button('Submit application').disabled).toBe(true);

    await user.click(button('Choose municipality & title'));
    expect(
      screen.getByRole('searchbox', {
        description: /The selected municipality is no longer available/,
      }),
    ).toBeTruthy();
    await user.click(screen.getByRole('radio', { name: 'Billund' }));
    expect(screen.queryByText(message)).toBeNull();
  });

  it.each([
    {
      code: 'MATERIAL_UNAVAILABLE',
      step: 'Materials',
      message:
        'The selected material is no longer available. Remove it from the list or select another.',
      remove: 'Remove Container, material 1',
    },
    {
      code: 'TRAFFIC_CHANGE_UNAVAILABLE',
      step: 'Road markings',
      message:
        'The traffic change «Stopping and parking» is no longer available. Remove it from the list or select another.',
      remove: 'Remove Stopping and parking',
    },
  ])(
    'marks a rejected choice in $step until it is removed',
    async ({ code, step, message, remove }) => {
      const user = userEvent.setup();
      submitApplication.mockRejectedValueOnce({
        isAxiosError: true,
        response: { status: 400, data: { code, index: 0 } },
      });
      await renderPermitFlow();
      await fillRequiredDetails(user);
      await user.click(screen.getByRole('checkbox', { name: /I declare/i }));
      await user.click(button('Submit application'));

      expect((await screen.findByRole('alert')).textContent).toContain(message);
      expect(button('Submit application').disabled).toBe(true);

      await user.click(button(step));
      expect(
        screen
          .getAllByText(message)
          .some((element) => !element.closest('[role="alert"]')),
      ).toBe(true);
      await user.click(button(remove));
      expect(screen.queryByText(message)).toBeNull();
    },
  );
});
