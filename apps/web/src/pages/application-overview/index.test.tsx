import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getApplicationScopes,
  listApplications,
} from '../../api/applicationLookup.api';
import ApplicationOverview from './index';

vi.mock('../../api/applicationLookup.api', () => ({
  getApplicationScopes: vi.fn(),
  listApplications: vi.fn(),
}));

describe('Application overview scope filter', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(listApplications).mockResolvedValue([]);
  });
  it('keeps applicants on their own applications after reset', async () => {
    vi.mocked(getApplicationScopes).mockResolvedValue(['mine']);
    render(
      <MemoryRouter>
        <ApplicationOverview />
      </MemoryRouter>,
    );
    await waitFor(() => expect(listApplications).toHaveBeenCalledWith('mine'));
    expect(
      screen
        .getByRole('combobox', { name: 'Vis ansøgninger' })
        .getAttribute('aria-disabled'),
    ).toBe('true');
    expect(screen.queryByText('Alle ansøgninger')).toBeNull();
    expect(
      screen.getByRole('combobox', { name: 'Ansøgningstype' }).textContent,
    ).toContain('Alle typer');
    expect(
      screen.getByRole('combobox', { name: 'Status' }).textContent,
    ).toContain('Alle statusser');
    fireEvent.click(screen.getByRole('button', { name: 'Nulstil filtre' }));
    expect(
      screen.getByRole('heading', { name: 'Mine ansøgninger' }),
    ).toBeTruthy();
    expect(listApplications).not.toHaveBeenCalledWith('all');
  });
  it('retains both scope choices for caseworkers', async () => {
    vi.mocked(getApplicationScopes).mockResolvedValue(['all', 'mine']);
    render(
      <MemoryRouter>
        <ApplicationOverview />
      </MemoryRouter>,
    );
    await waitFor(() => expect(listApplications).toHaveBeenCalledWith('all'));
    fireEvent.mouseDown(
      screen.getByRole('combobox', { name: 'Vis ansøgninger' }),
    );
    expect(
      screen.getByRole('option', { name: 'Alle ansøgninger' }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('option', { name: 'Mine ansøgninger' }));
    await waitFor(() => expect(listApplications).toHaveBeenCalledWith('mine'));
    fireEvent.click(screen.getByRole('button', { name: 'Nulstil filtre' }));
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Alle ansøgninger' }),
      ).toBeTruthy(),
    );
  });
});
