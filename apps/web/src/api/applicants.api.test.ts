import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApplicant } from './applicants.api.js';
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
