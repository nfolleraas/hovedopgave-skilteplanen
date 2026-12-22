import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { apiClient } from '../../src/api/client.api.js';
import { MunicipalityLogin } from '../../src/pages/login-page/components/municipality-login.js';
import { renderWithTranslations } from '../renderWithTranslations.js';

afterEach(vi.restoreAllMocks);

/**
 * Verifies malformed municipality responses enter the existing load-error state.
 * @param options - The untrusted API response used by this test case.
 * @returns A promise resolving when the visible error and disabled controls are checked.
 */
async function verifyInvalidResponse({
  response,
}: {
  response: unknown;
}): Promise<void> {
  // Arrange
  vi.spyOn(apiClient, 'get').mockResolvedValueOnce(response);

  // Act
  await renderWithTranslations(<MunicipalityLogin />, 'da');

  // Assert
  expect((await screen.findByRole('alert')).textContent).toContain(
    'Kommunelisten kunne ikke indlæses.',
  );
  expect(screen.getByRole('combobox')).toHaveProperty('disabled', true);
  expect(
    screen.getByRole('button', { name: 'Fortsæt til kommunens login' }),
  ).toHaveProperty('disabled', true);
  expect(
    screen.getByRole('button', { name: 'Prøv at indlæse kommuner igen' }),
  ).toBeTruthy();
}

test.each([
  {
    description: 'a non-array response',
    response: { id: 10017, name: 'Odense' },
  },
  { description: 'a null response', response: null },
  { description: 'a null item', response: [null] },
  { description: 'a primitive item', response: ['Odense'] },
  { description: 'missing fields', response: [{}] },
  { description: 'a string ID', response: [{ id: '10017', name: 'Odense' }] },
  { description: 'a fractional ID', response: [{ id: 1.5, name: 'Odense' }] },
  { description: 'a non-positive ID', response: [{ id: 0, name: 'Odense' }] },
  {
    description: 'an unsafe integer ID',
    response: [{ id: Number.MAX_SAFE_INTEGER + 1, name: 'Odense' }],
  },
  { description: 'a non-string name', response: [{ id: 10017, name: 123 }] },
  { description: 'a blank name', response: [{ id: 10017, name: '   ' }] },
  {
    description: 'an invalid item after a valid choice',
    response: [{ id: 10017, name: 'Odense' }, { id: 10025 }],
  },
])('shows a load error for $description', verifyInvalidResponse);

/**
 * Verifies validated municipality choices remain selectable.
 * @returns A promise resolving when a valid municipality can be used to continue.
 */
async function verifyValidResponse(): Promise<void> {
  // Arrange
  const user = userEvent.setup();
  vi.spyOn(apiClient, 'get').mockResolvedValueOnce([
    { id: 10017, name: 'Odense' },
  ]);

  // Act
  await renderWithTranslations(<MunicipalityLogin />, 'da');
  await user.click(screen.getByRole('combobox'));
  await user.click(await screen.findByRole('option', { name: 'Odense' }));

  // Assert
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByRole('combobox')).toHaveProperty('value', 'Odense');
  expect(
    screen.getByRole('button', { name: 'Fortsæt til kommunens login' }),
  ).toHaveProperty('disabled', false);
}

test('accepts valid municipality choices', verifyValidResponse);
