import { expect, it, vi } from 'vitest';
import { apiClient } from './client.api';
import { getRoadPermitDraft, getRoadPermitUsageTypes } from './roadPermit.api';

it.each(
  [{}, null, ['Construction', 42], ['   ']].map((payload) => ({ payload })),
)(
  'rejects malformed permit choices %j',
  /**
   * Ensures invalid options cannot reach the usage selector.
   * @param options - Untrusted API response
   * @returns A promise resolving after verifying rejection
   */ async ({ payload }): Promise<void> => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce(payload);
    await expect(getRoadPermitUsageTypes('roadPermit')).rejects.toThrow(
      'Invalid usage list',
    );
  },
);

it('preserves the saved event application type when loading a draft', async () => {
  const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
    type: 'RoadUsePermitEvent',
    roadPermitDraft: {},
  });

  await expect(getRoadPermitDraft('event-case')).resolves.toEqual({
    status: 'loaded',
    applicationType: 'RoadUsePermitEvent',
    draft: {},
  });
  expect(get).toHaveBeenCalledWith('/road-permit/event-case');
});

it.each(['ExcavationPermit', 'RoadUsePermit', 'RoadUsePermitEvent'])(
  'accepts the validated application type %s',
  async (type) => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      type,
      roadPermitDraft: {},
    });

    await expect(getRoadPermitDraft('case-number')).resolves.toEqual({
      status: 'loaded',
      applicationType: type,
      draft: {},
    });
  },
);

it.each([undefined, null, '', 'UnknownPermit', ' RoadUsePermit ', 123, {}])(
  'rejects an invalid application type %j before returning a loaded draft',
  async (type) => {
    vi.spyOn(apiClient, 'get').mockResolvedValueOnce({
      type,
      roadPermitDraft: {},
    });

    await expect(getRoadPermitDraft('case-number')).rejects.toThrow(
      'Serveren returnerede en ugyldig ansøgningstype.',
    );
  },
);
