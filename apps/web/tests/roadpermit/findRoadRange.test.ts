// @vitest-environment node
import Feature from 'ol/Feature.js';
import LineString from 'ol/geom/LineString.js';
import { fromLonLat, transform } from 'ol/proj.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  findRoadSuggestions,
  lookupAddressDetails,
  searchAddresses,
} from '../../src/api/addresses.api';
import { getDataforsyningenToken } from '../../src/config/env.js';
import { findRoadName } from '../../src/components/ui/map/findRoadName';
import { findRoadRange } from '../../src/components/ui/map/findRoadRange';

vi.mock('../../src/api/addresses.api');
vi.mock('../../src/config/env.js');
vi.mock('../../src/components/ui/map/findRoadName');

const projection = 'EPSG:3857';
const road = new Feature({
  vejgeometrikommunekode: '0461',
  vejgeometrivejkode: '0106',
});
const line = new LineString(
  [10.38, 10.39].map((longitude) => fromLonLat([longitude, 55.4])),
);

type AddressFixture = {
  id: string;
  longitude: number;
  latitude?: number;
  street?: string;
  municipality?: string;
  houseNumber: string;
  postalCode?: string;
  city?: string;
  roadCode?: string;
};

const defaultAddresses: AddressFixture[] = [
  { id: '31', longitude: 10.381, houseNumber: '31' },
  { id: '5A', longitude: 10.389, houseNumber: '5A' },
];

/** Stubs nearby point results and their address details for a road-range lookup.
 * @param addresses - Address points and resolved details returned by the mocks
 * @param roadFeature - The selected road feature to inspect
 * @returns The suggested road range
 */
function resolveRange(
  addresses: AddressFixture[] = defaultAddresses,
  roadFeature: Feature = road,
) {
  vi.mocked(getDataforsyningenToken).mockReturnValue(crypto.randomUUID());
  vi.mocked(findRoadSuggestions).mockResolvedValue([]);
  vi.mocked(searchAddresses).mockResolvedValue([]);
  vi.mocked(findRoadName).mockResolvedValue(
    roadFeature.get('vejgeometrivejkode') ? 'Adamsgade' : '',
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      Response.json({
        features: addresses.map((address) => ({
          geometry: {
            coordinates: [address.longitude, address.latitude ?? 55.4],
          },
          properties: {
            inspireid: address.id,
            component_thoroughfarename: address.street ?? 'Adamsgade',
            component_adminunitname_3: address.municipality ?? 'Odense',
            status: 'current',
          },
        })),
      }),
    ),
  );
  vi.mocked(lookupAddressDetails).mockImplementation(async (id) => {
    const address = addresses.find(({ id: addressId }) => addressId === id);
    if (!address) throw new Error(`Unknown address ${id}`);
    return {
      street: address.street ?? 'Adamsgade',
      houseNumber: address.houseNumber,
      postalCode: address.postalCode ?? '5000',
      city: address.city ?? 'Odense C',
      ...(address.roadCode === undefined
        ? { roadCodes: { municipality: '0461', road: '0106' } }
        : address.roadCode
          ? { roadCodes: { municipality: '0461', road: address.roadCode } }
          : {}),
    };
  });
  return findRoadRange(
    roadFeature,
    line,
    projection,
    new AbortController().signal,
  );
}

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe('Map address suggestions', () => {
  it('checks the municipality, road and geometry after a name search', async () => {
    vi.mocked(searchAddresses).mockResolvedValueOnce([
      { id: 'a', title: 'Adamsgade 79' },
      { id: 'b', title: 'Adamsgade 81' },
      { id: 'c', title: 'Adamsgade 83' },
    ]);
    const address = {
      street: 'Adamsgade',
      houseNumber: '79',
      city: 'Odense C',
      postalCode: '5000',
      roadCodes: { municipality: '461', road: '106' },
      coordinates: transform([10.385, 55.4], 'EPSG:4326', 'EPSG:32632') as [
        number,
        number,
      ],
    };
    vi.mocked(lookupAddressDetails)
      .mockResolvedValueOnce(address)
      .mockResolvedValueOnce({
        ...address,
        houseNumber: '81',
        roadCodes: { municipality: '101', road: '106' },
      })
      .mockResolvedValueOnce({
        ...address,
        houseNumber: '83',
        coordinates: [500000, 6100000],
      });
    await expect(resolveRange([])).resolves.toMatchObject({
      houseNumberFrom: '79',
      houseNumberTo: '',
      postalCode: '5000',
      city: 'Odense C',
    });
  });

  it('prefills a unique postal district without house numbers', async () => {
    vi.mocked(findRoadSuggestions).mockResolvedValueOnce([
      { road: 'Adamsgade', postalCode: '5000', city: 'Odense C' },
    ]);
    await expect(resolveRange([])).resolves.toMatchObject({
      postalCode: '5000',
      city: 'Odense C',
      houseNumberFrom: '',
      houseNumberTo: '',
    });
  });

  it('searches the full line and orders the endpoint house numbers', async () => {
    await expect(resolveRange()).resolves.toEqual({
      road: 'Adamsgade',
      houseNumberFrom: '5A',
      houseNumberTo: '31',
      postalCode: '5000',
      city: 'Odense C',
    });

    const [request] = vi.mocked(fetch).mock.calls;
    const params = new URL(String(request?.[0])).searchParams;
    expect(params.get('limit')).toBe('1000');
    expect(params.get('token') === getDataforsyningenToken()).toBe(true);
  });

  it('finds addresses in the middle when neither endpoint has an address', async () => {
    await expect(
      resolveRange([
        { id: 'middle-31', longitude: 10.384, houseNumber: '31' },
        { id: 'middle-5', longitude: 10.386, houseNumber: '5' },
      ]),
    ).resolves.toMatchObject({
      houseNumberFrom: '5',
      houseNumberTo: '31',
      postalCode: '5000',
    });
  });

  it('leaves postal code and city blank when the stretch crosses districts', async () => {
    await expect(
      resolveRange([
        { id: '31', longitude: 10.381, houseNumber: '31' },
        {
          id: '5A',
          longitude: 10.389,
          houseNumber: '5A',
          postalCode: '5200',
          city: 'Odense V',
        },
      ]),
    ).resolves.toMatchObject({
      houseNumberFrom: '5A',
      houseNumberTo: '31',
      postalCode: '',
      city: '',
    });
  });

  it('keeps the single matching number and ignores the other road', async () => {
    await expect(
      resolveRange([
        { id: '31', longitude: 10.381, houseNumber: '31' },
        {
          id: 'other-road',
          longitude: 10.389,
          houseNumber: '5A',
          roadCode: '9999',
        },
      ]),
    ).resolves.toEqual({
      road: 'Adamsgade',
      houseNumberFrom: '31',
      houseNumberTo: '',
      postalCode: '5000',
      city: 'Odense C',
    });
  });

  it('uses the street and a unique municipality when road codes are unavailable', async () => {
    await expect(
      resolveRange([
        {
          id: '31',
          longitude: 10.381,
          houseNumber: '31',
          roadCode: '',
        },
        {
          id: '5',
          longitude: 10.389,
          houseNumber: '5',
          roadCode: '',
        },
      ]),
    ).resolves.toMatchObject({
      houseNumberFrom: '5',
      houseNumberTo: '31',
    });
  });

  it('uses nearby addresses when the selected road vector has no road codes', async () => {
    await expect(
      resolveRange(defaultAddresses, new Feature()),
    ).resolves.toMatchObject({
      road: 'Adamsgade',
      houseNumberFrom: '5A',
      houseNumberTo: '31',
      postalCode: '5000',
    });
  });

  it('does not use a name-only fallback across multiple municipalities', async () => {
    await expect(
      resolveRange([
        {
          id: '31',
          longitude: 10.381,
          houseNumber: '31',
          roadCode: '',
        },
        {
          id: '5',
          longitude: 10.389,
          municipality: 'Middelfart',
          houseNumber: '5',
          roadCode: '',
        },
      ]),
    ).resolves.toMatchObject({
      houseNumberFrom: '',
      houseNumberTo: '',
      postalCode: '',
      city: '',
    });
  });
});
