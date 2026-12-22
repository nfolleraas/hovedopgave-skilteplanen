import { expect, it, vi } from 'vitest';
import {
  getAdminAdministrators,
  getAdminCaseWorkers,
  getAdminMunicipalities,
} from './admin.api.js';
import { apiClient } from './client.api.js';

const contact = {
  name: 'Anna',
  email: 'anna@example.test',
  phoneNumber: '12345678',
};

it.each([
  { load: getAdminMunicipalities, data: { rows: [] } },
  {
    load: getAdminMunicipalities,
    data: [{ ...contact, id: '7', region: 'Nordjylland' }],
  },
  {
    load: getAdminCaseWorkers,
    data: [
      {
        ...contact,
        employeeNumber: 'A7',
        municipalityId: 7,
        isSuperUser: 'false',
      },
    ],
  },
  {
    load: getAdminAdministrators,
    data: [{ ...contact, uuid: 'first' }, contact],
  },
  { load: getAdminAdministrators, data: [null] },
])(
  'rejects malformed dashboard data from $load (case %#)',
  /**
   * Verifies that an invalid response cannot reach the list.
   * @param options - The loader and malformed response.
   * @returns A promise that resolves after verifying rejection.
   */
  async ({ load, data }) => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValueOnce(data);
    try {
      await expect(load()).rejects.toThrow('Invalid dashboard response');
    } finally {
      get.mockRestore();
    }
  },
);
