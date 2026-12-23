import { fireEvent, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { expect, it, vi } from 'vitest';
import HomePage from '../../src/pages/home-page';
import { renderWithTranslations } from '../renderWithTranslations';

vi.mock('../../src/api/current-user.api.js', () => ({
  getCurrentUserName: async () => 'Test',
}));

/**
 * Opens an applicant decision and checks the event against a later case status.
 * @returns Nothing
 */
async function openDecision(): Promise<void> {
  const item = {
    uuid: 'decision',
    date: '2026-12-16T08:05:00Z',
    isRead: false,
    application: {
      caseNumber: '2026-0012',
      title: 'Stillads',
      status: 'Approved',
      applicantReference: 'Ref',
    },
    feedback: null,
    message: 'Rejected',
    rejectionReason: 'Stilladset er for bredt',
  };
  const request = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json([
        item,
        {
          ...item,
          uuid: 'feedback',
          message: 'Feedback',
          rejectionReason: null,
          feedback: { category: 'Areal', message: 'Ret bredden' },
        },
      ]),
    )
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', request);
  try {
    await renderWithTranslations(
      <RouterProvider
        router={createMemoryRouter([
          {
            path: '/',
            Component: HomePage,
            loader: () => ({
              actor: 'APPLICANT',
              subject: 'test',
              tokenUse: 'ACCESS',
            }),
          },
        ])}
      />,
      'da',
    );
    expect(await screen.findByText('Notifikationer (2 ulæste)')).toBeTruthy();
    expect(request).toHaveBeenCalledWith(
      '/api/applicants/notifications',
      expect.objectContaining({ cache: 'no-store' }),
    );
    expect(screen.getAllByRole('heading', { name: 'Stillads' })).toHaveLength(
      2,
    );
    expect(screen.getAllByText('Ulæst')).toHaveLength(2);
    expect(screen.getAllByText('Hændelse')).toHaveLength(2);
    expect(screen.getAllByText('Modtaget')).toHaveLength(2);
    fireEvent.click(
      screen.getByRole('button', { name: 'Se ansøgning – Stillads' }),
    );
    const dialog = within(
      await screen.findByRole('dialog', { name: 'Stillads' }),
    );
    expect(dialog.queryByText(/Ansøgers reference/)).toBeNull();
    expect(dialog.getByText('Din ansøgning er afvist')).toBeTruthy();
    expect(dialog.getByText(/Stilladset er for bredt/)).toBeTruthy();
    expect(dialog.getByRole('link').getAttribute('href')).toBe(
      '/?sag=2026-0012',
    );
    expect(await screen.findByText('Notifikationer (1 ulæst)')).toBeTruthy();
    expect(request).toHaveBeenCalledWith(
      '/api/applicants/notifications/decision/read',
      { method: 'PATCH' },
    );
  } finally {
    vi.unstubAllGlobals();
  }
}
it(
  'shows the applicant decision and marks only that notification read',
  openDecision,
);
