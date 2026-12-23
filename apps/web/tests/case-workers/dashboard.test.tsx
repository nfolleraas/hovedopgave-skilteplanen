import { act, fireEvent, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, it, vi } from 'vitest';
import DashboardPage from '../../src/pages/dashboard-page';
import { renderWithTranslations } from '../renderWithTranslations';

/**
 * Opens an incoming message and verifies the persisted read state.
 * @returns Nothing
 */
async function openMessage(): Promise<void> {
  const item = {
    uuid: 'abc',
    date: '2026-12-16T08:05:00Z',
    isRead: false,
    application: {
      caseNumber: '2026-0012',
      title: 'Vej',
      status: 'InProgress',
    },
    feedback: { message: 'Se den nye tegning' },
  };
  const request = vi
    .fn()
    .mockResolvedValueOnce(Response.json([item]))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json([item]))
    .mockResolvedValueOnce(
      Response.json({
        caseNumber: item.application.caseNumber,
        roadUsePermit: null,
        trafficChanges: [],
        accessWays: null,
        areas: [],
        contactPersons: [],
        documents: [],
      }),
    )
    .mockResolvedValueOnce(Response.json([item]));
  vi.stubGlobal('fetch', request);
  try {
    await renderWithTranslations(
      <MemoryRouter initialEntries={['/7']}>
        <Routes>
          <Route element={<DashboardPage />} path="/:municipalityId" />
        </Routes>
      </MemoryRouter>,
      'da',
    );
    expect(await screen.findByText('Notifikationer (1 ulæst)')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Vej' })).toBeTruthy();
    expect(screen.getByText('Ulæst')).toBeTruthy();
    expect(screen.getByText('Hændelse')).toBeTruthy();
    expect(screen.getByText('Modtaget')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Se besked – Vej' }));
    expect(await screen.findByRole('dialog', { name: 'Vej' })).toBeTruthy();
    expect(await screen.findByText('Se den nye tegning')).toBeTruthy();
    expect(await screen.findByText('Notifikationer (0 ulæste)')).toBeTruthy();
    expect(request).toHaveBeenCalledWith(
      '/api/case-workers/notifications/7/abc/read',
      { method: 'PATCH' },
    );
    const link = screen.getByRole('link', { name: 'Gå til ansøgning' });
    expect(link.getAttribute('href')).toBe('/7?sag=2026-0012');
    fireEvent.click(link);
    expect(await screen.findByRole('heading', { name: 'Vej' })).toBeTruthy();
    expect(request).toHaveBeenCalledWith(
      '/api/case-workers/notifications/7/abc/application',
      expect.objectContaining({ cache: 'no-store' }),
    );
    expect(screen.queryByText(/Ansøgers reference/)).toBeNull();
    fireEvent.click(
      screen.getByRole('link', { name: 'Tilbage til dashboard' }),
    );
    expect(
      await screen.findByRole('button', { name: /Se besked/ }),
    ).toBeTruthy();
  } finally {
    vi.unstubAllGlobals();
  }
}
it('shows the applicant message and refreshes the unread count', openMessage);

/**
 * Verifies that a delayed read failure stays out of the next dialog.
 * @returns Nothing
 */
async function switchMessages(): Promise<void> {
  const item = {
    uuid: 'first',
    date: '2026-12-16T08:05:00Z',
    isRead: false,
    application: {
      caseNumber: '2026-0012',
      title: 'Vej',
      status: 'InProgress',
    },
    feedback: { message: 'Første besked' },
  };
  let complete!: (response: Response) => void;
  const pending = new Promise<Response>(
    /**
     * Holds the first read request until the next message is open.
     * @param resolve - Completes the pending response
     * @returns Nothing
     */
    (resolve): void => {
      complete = resolve;
    },
  );
  const request = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json([
        item,
        { ...item, uuid: 'second', feedback: { message: 'Anden besked' } },
      ]),
    )
    .mockReturnValueOnce(pending)
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', request);
  try {
    await renderWithTranslations(
      <MemoryRouter initialEntries={['/7']}>
        <Routes>
          <Route element={<DashboardPage />} path="/:municipalityId" />
        </Routes>
      </MemoryRouter>,
      'da',
    );
    const actions = await screen.findAllByRole('button', { name: /Se besked/ });
    fireEvent.click(actions[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Luk' }));
    fireEvent.click(actions[1]);
    expect(await screen.findByText('Anden besked')).toBeTruthy();
    await act(
      /**
       * Delivers the first failure after the second request succeeds.
       * @returns Completion of the pending state updates
       */
      async (): Promise<void> => {
        complete(new Response(null, { status: 500 }));
        await pending;
      },
    );
    expect(within(screen.getByRole('dialog')).queryByRole('alert')).toBeNull();
    expect(screen.getByText('Notifikationer (1 ulæst)')).toBeTruthy();
  } finally {
    vi.unstubAllGlobals();
  }
}
it('isolates delayed read failures when switching messages', switchMessages);
