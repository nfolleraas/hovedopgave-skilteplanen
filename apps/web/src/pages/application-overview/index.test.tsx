import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getApplicationScopes,
  listApplications,
} from '../../api/applicationLookup.api';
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

describe('Application overview' /**
 * Registers application overview tests.
 * @returns Nothing
 */, () => {
  beforeEach(
    /**
     * Resets API mocks and supplies an empty list by default.
     * @returns Nothing
     */
    () => {
      vi.resetAllMocks();
      vi.mocked(listApplications).mockResolvedValue([]);
    },
  );
  it('hides the scope filter for applicants' /**
   * Verifies that applicants do not see a scope selector.
   * @returns A promise that resolves after the assertions
   */, async () => {
    vi.mocked(getApplicationScopes).mockResolvedValue(['mine']);
    render(
      <MemoryRouter>
        <ApplicationOverview />
      </MemoryRouter>,
    );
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
  it('retains both scope choices for caseworkers' /**
   * Verifies that caseworkers can switch between both scopes.
   * @returns A promise that resolves after the assertions
   */, async () => {
    vi.mocked(getApplicationScopes).mockResolvedValue(['all', 'mine']);
    render(
      <MemoryRouter>
        <ApplicationOverview />
      </MemoryRouter>,
    );
    await waitFor(
      /**
       * Waits for the initial municipality-wide request.
       * @returns Nothing after checking the initial request
       */
      () => expect(listApplications).toHaveBeenCalledWith('all'),
    );
    fireEvent.mouseDown(
      screen.getByRole('combobox', { name: 'Vis ansøgninger' }),
    );
    expect(
      screen.getByRole('option', { name: 'Alle ansøgninger' }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('option', { name: 'Ansøgninger' }));
    await waitFor(
      /**
       * Waits for the filtered own-applications request.
       * @returns Nothing after checking the scoped request
       */
      () => expect(listApplications).toHaveBeenCalledWith('mine'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Nulstil filtre' }));
    await waitFor(
      /**
       * Waits for the heading to reflect the selected scope.
       * @returns Nothing after checking the heading
       */
      () =>
        expect(
          screen.getByRole('heading', { name: 'Alle ansøgninger' }),
        ).toBeTruthy(),
    );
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
    render(
      <MemoryRouter>
        <ApplicationOverview />
      </MemoryRouter>,
    );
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
    render(
      <MemoryRouter>
        <ApplicationOverview />
      </MemoryRouter>,
    );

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
});
