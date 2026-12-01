import { expect, it, vi } from 'vitest';
import { apiClient } from './client.api';
import { getRoadPermitDraft } from './roadPermit.api';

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
