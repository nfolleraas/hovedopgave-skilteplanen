import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createApplicant,
  getApplicantProfile,
  updateApplicantProfile,
} from './applicants.api.js';
import { apiClient } from './client.api.js';

const input = {
  name: 'Test',
  type: 'private' as const,
  phoneNumber: '12345678',
  email: 'test@example.com',
  address: {
    street: 'Vestergade',
    houseNumber: '1',
    postalCode: '8000',
    city: 'Aarhus C',
  },
};

afterEach(() => vi.restoreAllMocks());

describe('createApplicant', () => {
  it('submits the registration through the shared client', async () => {
    const post = vi.spyOn(apiClient, 'post').mockResolvedValue({
      status: 'received',
    });

    await expect(createApplicant(input)).resolves.toBeUndefined();
    expect(post).toHaveBeenCalledExactlyOnceWith('/applicants', input);
  });

  it.each([null, {}, { status: 'created' }])(
    'rejects an invalid acknowledgment (%j)',
    async (result) => {
      vi.spyOn(apiClient, 'post').mockResolvedValue(result);

      await expect(createApplicant(input)).rejects.toThrow(
        'Invalid applicant registration response',
      );
    },
  );

  it('reports the HTTP status without attaching the submitted payload', async () => {
    vi.spyOn(apiClient, 'post').mockRejectedValue({
      isAxiosError: true,
      response: { status: 400 },
      config: { data: input },
    });

    await expect(createApplicant(input)).rejects.toThrow(
      'Applicant registration failed (HTTP 400)',
    );
  });

  it('reports a failed connection', async () => {
    vi.spyOn(apiClient, 'post').mockRejectedValue(new Error('Network failed'));

    await expect(createApplicant(input)).rejects.toThrow(
      'Applicant registration request could not be completed',
    );
  });
});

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

    await expect(getApplicantProfile(signal)).resolves.toEqual(profile);
    expect(get).toHaveBeenCalledExactlyOnceWith('/applicants/profile', signal);
  });

  it('preserves the status and validated fields from a failed profile update', async () => {
    const patch = vi.spyOn(apiClient, 'patch').mockRejectedValue({
      isAxiosError: true,
      response: { status: 409, data: { fields: ['email', 42] } },
    });

    await expect(updateApplicantProfile(profileInput)).rejects.toMatchObject({
      status: 409,
      fields: ['email'],
    });
    expect(patch).toHaveBeenCalledExactlyOnceWith(
      '/applicants/profile',
      profileInput,
    );
  });
});
