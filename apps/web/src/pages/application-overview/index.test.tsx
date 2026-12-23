import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getApplicationScopes,
  listApplications,
} from '../../api/applicationLookup.api';
import { routePaths } from '../../app/route-paths';
import i18n, { i18nReady } from '../../config/i18n';
import type { AuthSession } from '../../types/auth.types';
import ApplicationOverview from './index';

vi.mock(
  '../../api/applicationLookup.api' /**
   * Supplies controllable API functions for the overview tests.
   * @returns The overview API mocks
   */,
  () => ({
    getApplicationScopes: vi.fn(),
    listApplications: vi.fn(),
  }),
);

/**
 * Renders the overview at its route for the selected user.
 * @param actor - The signed-in user's role
 * @returns Nothing
 */
function renderOverview(actor: AuthSession['actor'] = 'APPLICANT'): void {
  const router = createMemoryRouter(
    [
      {
        id: 'overview',
        path: routePaths.applicationOverview,
        Component: ApplicationOverview,
        loader: () => ({ actor }),
      },
    ],
    {
      hydrationData: { loaderData: { overview: { actor } } },
      initialEntries: [routePaths.applicationOverview],
    },
  );
  render(<RouterProvider router={router} />);
}

describe('Application overview' /**
 * Registers application overview tests.
 * @returns Nothing
 */, () => {
  beforeEach(
    /**
     * Resets API mocks and supplies an empty list by default.
     * @returns A promise that resolves after setup
     */
    async () => {
      await i18nReady;
      await i18n.changeLanguage('da');
      vi.resetAllMocks();
      vi.mocked(listApplications).mockResolvedValue([]);
    },
  );
  it('hides the scope filter for applicants' /**
   * Verifies that applicants do not see a scope selector.
   * @returns A promise that resolves after the assertions
   */, async () => {
    vi.mocked(getApplicationScopes).mockResolvedValue(['mine']);
    renderOverview();
    await waitFor(
      /**
       * Waits for the initial own-applications request.
       * @returns Nothing after checking the initial request
       */
      () => expect(listApplications).toHaveBeenCalledWith('mine'),
    );
    expect(
      screen.queryByRole('combobox', { name: 'Vis ansøgninger' }),
    ).toBeNull();
    expect(screen.queryByText('Alle ansøgninger')).toBeNull();
    expect(
      screen.getByRole('combobox', { name: 'Ansøgningstype' }).textContent,
    ).toContain('Alle typer');
    expect(
      screen.getByRole('combobox', { name: 'Status' }).textContent,
    ).toContain('Alle statusser');
    fireEvent.click(screen.getByRole('button', { name: 'Nulstil filtre' }));
    expect(screen.getByRole('heading', { name: 'Ansøgninger' })).toBeTruthy();
    expect(listApplications).not.toHaveBeenCalledWith('all');
  });
  it('shows translated municipal cases without a scope selector for caseworkers' /**
   * Verifies that caseworkers request the municipality-wide list only.
   * @returns A promise that resolves after the assertions
   */, async () => {
    await i18n.changeLanguage('en');
    vi.mocked(getApplicationScopes).mockResolvedValue(['all']);
    renderOverview();
    await waitFor(
      /**
       * Waits for the initial municipality-wide request.
       * @returns Nothing after checking the initial request
       */
      () => expect(listApplications).toHaveBeenCalledWith('all'),
    );
    expect(
      screen.queryByRole('combobox', { name: 'Vis ansøgninger' }),
    ).toBeNull();
    expect(
      screen.getByRole('heading', { name: 'All applications' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('textbox', { name: 'Search by title' }),
    ).toBeTruthy();
    expect(listApplications).not.toHaveBeenCalledWith('mine');
  });

  /**
   * Verifies the first result after selecting and reversing sort columns.
   * @returns A promise that resolves after the sort assertions
   */
  async function verifyColumnSorting(): Promise<void> {
    vi.mocked(getApplicationScopes).mockResolvedValue(['mine']);
    vi.mocked(listApplications).mockResolvedValue([
      {
        caseNumber: '1',
        title: 'Bro',
        type: 'RoadUsePermit',
        status: 'Rejected',
        createdAt: '2026-01-02T12:00:00Z',
      },
      {
        caseNumber: '2',
        title: 'Anlæg',
        type: 'RoadUsePermit',
        status: 'Approved',
        createdAt: '2026-01-01T12:00:00Z',
      },
    ]);
    renderOverview();
    await screen.findByText('Bro');
    expect(screen.getAllByRole('row')[1].textContent).toContain('Bro');

    fireEvent.click(screen.getByRole('button', { name: 'Titel' }));
    expect(screen.getAllByRole('row')[1].textContent).toContain('Anlæg');

    fireEvent.click(screen.getByRole('button', { name: 'Status' }));
    expect(screen.getAllByRole('row')[1].textContent).toContain('Afvist');

    fireEvent.click(screen.getByRole('button', { name: 'Dato' }));
    fireEvent.click(screen.getByRole('button', { name: 'Dato' }));
    expect(screen.getAllByRole('row')[1].textContent).toContain('Anlæg');
    expect(
      screen
        .getByRole('columnheader', { name: 'Dato' })
        .getAttribute('aria-sort'),
    ).toBe('ascending');
  }

  it('sorts by title, date, and displayed status', verifyColumnSorting);

  /**
   * Verifies that scrolling reveals five rows while keeping five ready ahead.
   * @returns A promise that resolves after the batch assertions
   */
  async function verifyInfiniteScroll(): Promise<void> {
    vi.mocked(getApplicationScopes).mockResolvedValue(['mine']);
    vi.mocked(listApplications).mockResolvedValue(
      Array.from(
        { length: 22 },
        /**
         * Creates an application in descending chronological order.
         * @param _unused - The value from the empty input array
         * @param index - The application position
         * @returns An application summary
         */
        (_unused, index) => ({
          caseNumber: String(index + 1),
          title: `Ansøgning ${index + 1}`,
          type: 'RoadUsePermit',
          status: 'Approved',
          createdAt: new Date(Date.UTC(2026, 0, 22 - index)).toISOString(),
        }),
      ),
    );
    renderOverview();

    await screen.findByText('Ansøgning 15');
    expect(screen.getAllByRole('link')).toHaveLength(15);
    expect(screen.queryByText('Ansøgning 16')).toBeNull();

    const list = screen.getByRole('region', { name: 'Ansøgningsliste' });
    fireEvent.scroll(list, { target: { scrollTop: 400 } });
    expect(screen.queryByText('Ansøgning 5')).toBeNull();
    expect(screen.getByText('Ansøgning 6')).toBeTruthy();
    expect(screen.getByText('Ansøgning 20')).toBeTruthy();
    expect(screen.queryByText('Ansøgning 21')).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(15);

    fireEvent.scroll(list, { target: { scrollTop: 960 } });
    expect(screen.getByText('Ansøgning 22')).toBeTruthy();

    fireEvent.scroll(list, { target: { scrollTop: 0 } });
    expect(screen.getByText('Ansøgning 1')).toBeTruthy();
    expect(screen.queryByText('Ansøgning 16')).toBeNull();

    fireEvent.scroll(list, { target: { scrollTop: 400 } });
    fireEvent.click(screen.getByRole('button', { name: 'Dato' }));
    expect(list.scrollTop).toBe(0);
    expect(screen.getByText('Ansøgning 22')).toBeTruthy();
  }

  it(
    'prepares five more applications as the user scrolls',
    verifyInfiniteScroll,
  );

  /**
   * Verifies the page that opens an application and whether the user can
   * filter by drafts.
   * @param actor - The signed-in user's role
   * @param path - The expected path for the application
   * @param draftOptions - The expected number of draft filter options
   * @returns A promise that resolves after the assertions
   */
  async function verifyActorView(
    actor: AuthSession['actor'],
    path: string,
    draftOptions: number,
  ): Promise<void> {
    vi.mocked(getApplicationScopes).mockResolvedValue(['all']);
    vi.mocked(listApplications).mockResolvedValue([
      {
        caseNumber: 'CASE-1',
        title: 'Bro',
        type: 'RoadUsePermit',
        status: 'InProgress',
        createdAt: null,
      },
    ]);
    renderOverview(actor);

    const link = await screen.findByRole('link', { name: /CASE-1/ });
    expect(link.getAttribute('href')).toBe(path);
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Status' }));
    expect(screen.getByRole('option', { name: 'Godkendt' })).toBeTruthy();
    expect(screen.queryAllByRole('option', { name: 'Kladde' })).toHaveLength(
      draftOptions,
    );
  }

  it.each([
    ['CASE_WORKER', '/sagsbehandler/ansoegninger/CASE-1', 0],
    ['ADMINISTRATOR', '/ansoegninger/vis?case=CASE-1', 1],
  ] as const)('adapts links and status filters for %s', verifyActorView);
});
