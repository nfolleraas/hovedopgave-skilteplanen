import { fireEvent, screen } from '@testing-library/react';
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
      applicantReference: 'Ref',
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
    fireEvent.click(
      screen.getByRole('button', { name: /Se besked – Sagsnr. 2026-0012/ }),
    );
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
    expect(screen.getByText(/Ansøgers reference: Ref/)).toBeTruthy();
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
