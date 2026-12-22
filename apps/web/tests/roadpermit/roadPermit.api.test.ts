import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '../../src/api/client.api';
import {
  createRoadPermitDraft,
  listDraftApplicants,
} from '../../src/api/roadPermit.api';

afterEach(() => vi.restoreAllMocks());

describe('listDraftApplicants', () => {
  const applicant = { uuid: 'first', name: 'Anna', email: 'a@example.com' };

  it('accepts empty and populated applicant lists', async () => {
    vi.spyOn(apiClient, 'get')
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([applicant]);

    await expect(listDraftApplicants()).resolves.toEqual([]);
    await expect(listDraftApplicants()).resolves.toEqual([applicant]);
  });

  it.each([
    { response: null },
    { response: applicant },
    { response: [applicant, null] },
    { response: [{ ...applicant, uuid: ' ' }] },
    { response: [{ ...applicant, name: 42 }] },
    { response: [{ uuid: 'first', name: 'Anna' }] },
  ])('rejects malformed applicant data ($response)', async ({ response }) => {
    vi.spyOn(apiClient, 'get').mockResolvedValue(response);
    await expect(listDraftApplicants()).rejects.toThrow(
      'Invalid draft applicant list',
    );
  });
});

describe('createRoadPermitDraft', () => {
  it('returns the case number for navigation', async () => {
    vi.spyOn(apiClient, 'post').mockResolvedValue({
      caseNumber: 'draft-1',
      status: 'Draft',
    });
    await expect(createRoadPermitDraft('first')).resolves.toEqual({
      caseNumber: 'draft-1',
    });
  });

  it.each([null, {}, { caseNumber: 42 }, { caseNumber: '  ' }])(
    'rejects a response without a usable case number (%j)',
    async (response) => {
      vi.spyOn(apiClient, 'post').mockResolvedValue(response);
      await expect(createRoadPermitDraft()).rejects.toThrow(
        'Invalid draft case number',
      );
    },
  );
});
