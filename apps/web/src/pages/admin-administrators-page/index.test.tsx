import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { axiosClient } from '../../api/client.api.js';
import i18n, { i18nReady } from '../../config/i18n.js';
import CreateAdministratorPage from './index.js';

afterEach(
  /**
   * Restores the real API client after the test.
   * @returns Nothing
   */
  () => {
    vi.restoreAllMocks();
  },
);

it('creates an administrator using the keyboard and announces success' /**
 * Verifies field names, focus order, keyboard submission and status feedback.
 * @returns A promise that resolves after the assertions
 */, async () => {
  await i18nReady;
  await i18n.changeLanguage('da');
  const api = vi.spyOn(axiosClient, 'request').mockResolvedValue({
    data: { uuid: 'new-administrator' },
  });
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/admin/brugere/opret']}>
      <CreateAdministratorPage />
    </MemoryRouter>,
  );

  const name = screen.getByRole('textbox', { name: 'Navn' });
  name.focus();
  await user.keyboard('Søren Jensen');
  await user.tab();
  expect(document.activeElement).toBe(
    screen.getByRole('textbox', { name: 'E-mail' }),
  );
  await user.keyboard('soeren@example.test');
  await user.tab();
  expect(document.activeElement).toBe(
    screen.getByRole('link', { name: 'Annuller' }),
  );
  await user.tab();
  expect(document.activeElement).toBe(
    screen.getByRole('button', { name: 'Gem' }),
  );
  await user.keyboard('{Enter}');

  expect(api).toHaveBeenCalledExactlyOnceWith({
    url: '/administrators',
    method: 'POST',
    data: { name: 'Søren Jensen', email: 'soeren@example.test' },
  });
  expect((await screen.findByRole('status')).textContent).toContain(
    'Administratoren er oprettet.',
  );
});

/**
 * Verifies field errors from local validation and the API's duplicate response.
 * @returns A promise that resolves after checking the field feedback
 */
async function showsFieldErrors(): Promise<void> {
  await i18nReady;
  await i18n.changeLanguage('da');
  const api = vi.spyOn(axiosClient, 'request').mockRejectedValue({
    isAxiosError: true,
    response: {
      status: 409,
      data: { code: 'emailInUse', fields: ['email'] },
    },
  });
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={['/admin/brugere/opret']}>
      <CreateAdministratorPage />
    </MemoryRouter>,
  );

  const name = screen.getByRole<HTMLInputElement>('textbox', { name: 'Navn' });
  const email = screen.getByRole<HTMLInputElement>('textbox', {
    name: 'E-mail',
  });
  const save = screen.getByRole('button', { name: 'Gem' });
  await user.click(save);
  expect(api).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(name);
  expect(screen.getByText('Indtast et navn.')).toBeDefined();
  expect(screen.getByText('Indtast en gyldig e-mailadresse.')).toBeDefined();

  await user.type(name, 'Søren Jensen');
  await user.type(email, 'soeren@example.test');
  await user.click(save);

  expect(
    await screen.findByText(
      'E-mailadressen bruges allerede af en administrator.',
    ),
  ).toBeDefined();
  expect(email.getAttribute('aria-invalid')).toBe('true');
  expect(email.value).toBe('soeren@example.test');
}

it(
  'shows validation and duplicate errors next to the fields',
  showsFieldErrors,
);
