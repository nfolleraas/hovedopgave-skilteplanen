import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders, type AxiosRequestConfig } from 'axios';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, expect, test, vi } from 'vitest';
import { axiosClient } from '../../src/api/client.api';
import { pages, routes } from '../../src/app/router';
import type { ApplicationFeedback } from '../../src/types/application-feedback.types';
import { renderWithTranslations } from '../renderWithTranslations';

const loaded: ApplicationFeedback = {
  application: {
    caseNumber: 'APP-1',
    type: 'RoadUsePermit',
    status: 'InProgress',
    title: 'Facade on Vestergade',
    municipalityName: null,
    usageDetails: {
      usage: 'Construction',
      startDate: '2027-02-01T00:00:00.000Z',
      endDate: '2027-03-15T00:00:00.000Z',
    },
    areas: [
      {
        uuid: 'area-1',
        applicationId: 'APP-1',
        roadName: 'Vestergade',
        roadOwnership: 'Municipality',
        postalCode: '5000',
        houseNumberFrom: '1',
        houseNumberTo: '3',
        alternativeDescription: null,
        isManual: false,
        roadSection: 'Other',
        roadSectionDescription: 'Parking bay',
        roadSide: 'Right',
        direction: null,
        lengthInMeters: 4,
        widthInMeters: 2,
        depthInMeters: null,
        areaInSquareMeters: 8,
      },
    ],
    materials: [
      { id: 'material-1', type: 'Container', quantity: 2, notes: '' },
    ],
    actors: [],
    roadMarking: { trafficChanges: [], accessWays: '', trafficPrecautions: [] },
    documents: [
      {
        uuid: 'document-1',
        name: 'plan.pdf',
        documentType: 'SignPlan',
        url: 'https://files.example.test/plan.pdf',
        date: '2026-12-10T09:00:00.000Z',
        applicationId: 'APP-1',
      },
    ],
  },
  feedback: [],
};

afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * Fakes the feedback API.
 * @param send - Answers the request that sends the feedback
 * @returns The spy on the API client
 */
function fakeApi(send: () => Promise<ApplicationFeedback>) {
  const { caseNumber, title, type, status } = loaded.application;
  return vi
    .spyOn(axiosClient, 'request')
    .mockImplementation(async ({ url, method }: AxiosRequestConfig) => {
      if (method === 'POST') return { data: await send() };
      if (url === '/feedback/applications') {
        return { data: [{ caseNumber, title, type, status, startDate: null }] };
      }
      return { data: loaded };
    });
}

/**
 * Opens the application from the overview.
 * @returns The simulated user
 */
async function openApplication() {
  const user = userEvent.setup();
  const router = createMemoryRouter(
    [routes.applicationOverview, routes.applicationFeedback].map((path) => ({
      path,
      Component: pages[path],
    })),
    { initialEntries: [routes.applicationOverview] },
  );
  await renderWithTranslations(<RouterProvider router={router} />);
  await user.click(
    await screen.findByRole('link', { name: 'Facade on Vestergade' }),
  );
  await screen.findByRole('heading', {
    level: 1,
    name: 'Facade on Vestergade',
  });
  return user;
}

/**
 * Adds a comment on the container and opens the feedback step.
 * @param user - The simulated user
 * @returns A promise that resolves when the step is open
 */
async function commentOnContainer(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  await user.click(screen.getByRole('button', { name: 'Materials' }));
  await user.click(
    screen.getByRole('button', { name: 'Give feedback on Container' }),
  );
  await user.type(
    screen.getByRole('textbox', { name: 'Message' }),
    'Where will it stand?',
  );
  // The unfinished comment survives a change of step.
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await user.click(screen.getByRole('button', { name: 'Materials' }));
  await user.click(screen.getByRole('button', { name: 'Add' }));
  await user.click(screen.getByRole('button', { name: 'Feedback' }));
}

test('adds a comment on a material and sends the feedback', async () => {
  const sent: ApplicationFeedback = {
    application: { ...loaded.application, status: 'ChangeRequired' },
    feedback: [
      {
        id: 'feedback-1',
        authorName: 'Mette Holm',
        category: 'materials',
        itemId: 'material-1',
        message: 'Where will it stand?',
        createdAt: '2026-12-19T10:00:00.000Z',
        replies: [],
      },
    ],
  };
  const api = fakeApi(async () => sent);
  const user = await openApplication();
  await commentOnContainer(user);

  const list = screen.getByRole('list', {
    name: 'Feedback on the application',
  });
  // Comments are grouped under their step.
  const group = within(list).getByRole('region', { name: 'Materials (1)' });
  const thread = within(group).getByRole('button', { name: /^Container/ });
  expect(within(thread).getByText(/^You \(not sent yet\)/)).toBeTruthy();
  await user.click(thread);
  expect(within(thread).queryByText(/^You \(not sent yet\)/)).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Send feedback' }));
  expect(screen.queryByText(/has not been added/)).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Yes' }));

  expect(
    await screen.findByText(
      'The feedback on "Facade on Vestergade" has been sent, and the status has been changed to Changes required.',
    ),
  ).toBeTruthy();
  screen.getByRole('heading', { level: 1, name: 'Applications' });
  expect(api).toHaveBeenCalledWith({
    url: '/feedback',
    method: 'POST',
    data: {
      applicationId: 'APP-1',
      comments: [
        {
          category: 'materials',
          itemId: 'material-1',
          message: 'Where will it stand?',
        },
      ],
    },
  });
});

test('says when no caseworker is set up to send the feedback', async () => {
  vi.spyOn(console, 'error').mockReturnValue(undefined);
  fakeApi(() =>
    Promise.reject(
      new AxiosError(
        'Service Unavailable',
        'ERR_BAD_RESPONSE',
        undefined,
        {},
        {
          status: 503,
          statusText: 'Service Unavailable',
          data: {},
          headers: {},
          config: { headers: new AxiosHeaders() },
        },
      ),
    ),
  );
  const user = await openApplication();
  await commentOnContainer(user);
  await user.click(screen.getByRole('button', { name: 'Send feedback' }));
  await user.click(screen.getByRole('button', { name: 'Yes' }));

  expect(
    await screen.findByText(
      'The feedback was not sent because no caseworker is set up in the system.',
    ),
  ).toBeTruthy();
  expect(screen.getByText('Status: In progress')).toBeTruthy();
});

test('keeps the comments when sending fails and warns about unfinished ones', async () => {
  vi.spyOn(console, 'error').mockReturnValue(undefined);
  fakeApi(() => Promise.reject(new AxiosError('Server error')));
  const user = await openApplication();
  await commentOnContainer(user);
  await user.click(screen.getByRole('button', { name: 'Create feedback' }));
  await user.type(screen.getByRole('textbox', { name: 'Message' }), 'Also');

  await user.click(screen.getByRole('button', { name: 'Send feedback' }));
  expect(screen.getByText(/has not been added/)).toBeTruthy();
  await user.click(screen.getByRole('button', { name: 'Yes' }));

  expect(await screen.findByText(/Could not save the feedback/)).toBeTruthy();
  expect(screen.getByText('Status: In progress')).toBeTruthy();
  expect(screen.getAllByText(/Where will it stand\?/).length).toBeGreaterThan(
    0,
  );
  // The button is reachable again once the dialog has closed.
  expect(
    await screen.findByRole('button', { name: 'Send feedback' }),
  ).toBeTruthy();
});

test('requires a category in the feedback step and has a read-only summary', async () => {
  fakeApi(() => Promise.reject(new Error('Nothing is sent in this test.')));
  const user = await openApplication();
  await user.click(screen.getByRole('button', { name: 'Feedback' }));
  await user.click(screen.getByRole('button', { name: 'Create feedback' }));
  await user.click(screen.getByRole('button', { name: 'Add' }));
  expect(screen.getByText('Write a message.')).toBeTruthy();
  const message = screen.getByRole('textbox', { name: 'Message' });
  expect(message.getAttribute('maxlength')).toBe('3000');
  await user.type(message, 'The title is unclear.');
  await user.click(screen.getByRole('button', { name: 'Add' }));
  expect(screen.getByText('Select a category.')).toBeTruthy();
  await user.click(screen.getByRole('combobox', { name: 'Category' }));
  await user.click(
    screen.getByRole('option', { name: 'Municipality & title' }),
  );
  await user.click(screen.getByRole('button', { name: 'Add' }));
  expect(screen.getAllByRole('listitem').length).toBeGreaterThan(0);

  await user.click(screen.getByRole('button', { name: 'Summary' }));
  expect(screen.queryByRole('button', { name: /Give feedback/ })).toBeNull();
  expect(screen.getByText('Parking bay')).toBeTruthy();
  // The documents are only read, so none can be deleted.
  expect(
    screen.getAllByRole('button', { name: 'Preview plan.pdf' }).length,
  ).toBeGreaterThan(0);
  expect(screen.queryByRole('button', { name: /^Delete/ })).toBeNull();
  expect(
    screen.queryByRole('button', { name: 'Submit application' }),
  ).toBeNull();
});

test('edits and deletes a comment that is not sent yet', async () => {
  fakeApi(() => Promise.reject(new Error('Nothing is sent in this test.')));
  const user = await openApplication();
  await user.click(screen.getByRole('button', { name: 'Materials' }));
  await user.click(
    screen.getByRole('button', { name: 'Give feedback on Container' }),
  );
  await user.type(screen.getByRole('textbox', { name: 'Message' }), 'Typo');
  await user.click(screen.getByRole('button', { name: 'Add' }));

  await user.click(screen.getByRole('button', { name: 'Edit' }));
  const message = screen.getByRole('textbox', { name: 'Message' });
  expect((message as HTMLTextAreaElement).value).toBe('Typo');
  await user.clear(message);
  await user.type(message, 'Fixed');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(screen.getByText('Fixed')).toBeTruthy();
  expect(screen.queryByText('Typo')).toBeNull();
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Edit' }),
  );

  await user.click(screen.getByRole('button', { name: 'Delete' }));
  const dialog = screen.getByRole('dialog', { name: 'Confirm deletion' });
  await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
  expect(screen.queryByText('Fixed')).toBeNull();
  expect(screen.getByText('The feedback has been deleted.')).toBeTruthy();
});
