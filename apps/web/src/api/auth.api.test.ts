import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSession } from './auth.api.js';
import { apiClient } from './client.api.js';

afterEach(() => vi.restoreAllMocks());

describe('getSession', () => {
  const onboarding = {
    subject: 'registration-1',
    actor: 'APPLICANT',
    tokenUse: 'ONBOARDING',
  };

  it.each(['APPLICANT', 'CASE_WORKER', 'ADMINISTRATOR'])(
    'accepts an access session for %s',
    async (actor) => {
      const session = {
        subject: 'user-1',
        actor,
        tokenUse: 'ACCESS',
        ...(actor === 'CASE_WORKER' && { municipalityId: 10017 }),
      };
      vi.spyOn(apiClient, 'get').mockResolvedValue(session);

      await expect(getSession()).resolves.toEqual(session);
    },
  );

  it.each([
    undefined,
    null,
    0,
    -1,
    1.5,
    NaN,
    Number.MAX_SAFE_INTEGER + 1,
    '10017',
  ])(
    'rejects invalid caseworker municipality ID %s',
    async (municipalityId) => {
      vi.spyOn(apiClient, 'get').mockResolvedValue({
        subject: 'worker',
        actor: 'CASE_WORKER',
        tokenUse: 'ACCESS',
        ...(municipalityId !== undefined && { municipalityId }),
      });
      await expect(getSession()).rejects.toThrow('Invalid municipality ID');
    },
  );

  it.each(['Private', 'Business'])(
    'accepts onboarding for a %s applicant',
    async (applicantType) => {
      const session = {
        ...onboarding,
        applicantType,
        ...(applicantType === 'Business' && { cvrNumber: '01234567' }),
      };
      vi.spyOn(apiClient, 'get').mockResolvedValue(session);

      await expect(getSession()).resolves.toEqual(session);
    },
  );

  it.each(['ADMINISTRATOR', 'CASE_WORKER'])(
    'rejects onboarding for %s even with a valid applicant type',
    async (actor) => {
      vi.spyOn(apiClient, 'get').mockResolvedValue({
        ...onboarding,
        actor,
        applicantType: 'Private',
      });

      await expect(getSession()).rejects.toThrow(
        'Invalid actor in onboarding session.',
      );
    },
  );

  it.each([undefined, 12345678, 'invalid'])(
    'rejects invalid business CVR %s',
    async (cvrNumber) => {
      vi.spyOn(apiClient, 'get').mockResolvedValue({
        ...onboarding,
        applicantType: 'Business',
        cvrNumber,
      });
      await expect(getSession()).rejects.toThrow('Invalid CVR');
    },
  );

  it('rejects onboarding without an applicant type', async () => {
    vi.spyOn(apiClient, 'get').mockResolvedValue(onboarding);

    await expect(getSession()).rejects.toThrow(
      'Invalid applicant type in onboarding session.',
    );
  });
});
