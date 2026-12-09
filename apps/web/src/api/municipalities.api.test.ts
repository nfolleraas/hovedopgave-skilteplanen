import { afterEach, expect, it, vi } from 'vitest';
import { getMunicipality, updateMunicipality } from './municipalities.api.js';

const municipality = {
  id: 7,
  name: 'Odense',
  region: 'Region Syddanmark',
  email: 'kontakt@example.test',
  phoneNumber: '12345678',
  addressId: 'test-address',
  address: {
    uuid: 'test-address',
    street: 'Vestergade',
    houseNumber: '2',
    postalCode: '5000',
    city: 'Odense C',
  },
};

/**
 * Restores the real network client after each test.
 * @returns Nothing
 */
function restoreFetch(): void {
  vi.unstubAllGlobals();
}

afterEach(restoreFetch);

/**
 * Ensures an incomplete GET response is rejected at the API boundary.
 * @returns Nothing
 */
async function rejectsInvalidAddress(): Promise<void> {
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(Response.json({ ...municipality, address: null })),
  );

  await expect(getMunicipality(municipality.id)).rejects.toThrow(
    'Ugyldige kommuneoplysninger',
  );
}

/**
 * Ensures a successful PATCH response still belongs to the requested record.
 * @returns Nothing
 */
async function rejectsUnexpectedMunicipality(): Promise<void> {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(Response.json({ ...municipality, id: 8 })),
  );

  await expect(
    updateMunicipality(municipality.id, {
      address: municipality.address,
      email: municipality.email,
      phoneNumber: municipality.phoneNumber,
    }),
  ).rejects.toMatchObject({ code: 'invalidResponse' });
}

it(
  'rejects a municipality response with an invalid address',
  rejectsInvalidAddress,
);
it(
  'rejects saved details belonging to a different municipality',
  rejectsUnexpectedMunicipality,
);
