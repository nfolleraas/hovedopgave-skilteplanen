import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from './client.api.js';
import { getProfile, updateProfile } from './current-user.api.js';

afterEach(() => vi.restoreAllMocks());

describe('applicant profile requests', () => {
  const profileInput = {
    name: 'Testperson',
    email: 'test@example.com',
    phoneNumber: '12345678',
  };

  it('loads the profile through the shared client with the cancellation signal', async () => {
    const profile = { ...profileInput, type: 'Private', cvrNumber: null };
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue(profile);
    const { signal } = new AbortController();

    await expect(getProfile('APPLICANT', signal)).resolves.toEqual(profile);
    expect(get).toHaveBeenCalledExactlyOnceWith('/applicants/me', signal);
  });

  it('preserves the cause, status and validated fields from a failed profile update', async () => {
    const cause = {
      isAxiosError: true,
      response: { status: 409, data: { fields: ['email', 42] } },
    };
    const patch = vi.spyOn(apiClient, 'patch').mockRejectedValue(cause);

    await expect(
      updateProfile('APPLICANT', profileInput),
    ).rejects.toMatchObject({
      cause,
      status: 409,
      fields: ['email'],
    });
    expect(patch).toHaveBeenCalledExactlyOnceWith(
      '/applicants/me',
      profileInput,
    );
  });
});

it('excludes phone numbers from administrator updates and responses', async () => {
  const contact = { name: 'Admin', email: 'admin@example.test' };
  const data = { ...contact, phoneNumber: '12345678' };
  const patch = vi.spyOn(apiClient, 'patch').mockResolvedValue(data);
  await expect(updateProfile('ADMINISTRATOR', data)).resolves.toEqual(contact);
  expect(patch).toHaveBeenCalledExactlyOnceWith('/administrators/me', contact);
});

it('rejects a case worker response without a phone number', async () => {
  vi.spyOn(apiClient, 'get').mockResolvedValue({
    name: 'Test',
    email: 'test@example.test',
  });
  await expect(
    getProfile('CASE_WORKER', new AbortController().signal),
  ).rejects.toThrow('Invalid profile phone number');
});
