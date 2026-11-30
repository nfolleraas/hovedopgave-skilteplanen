// @vitest-environment node
import Feature from 'ol/Feature.js';
import LineString from 'ol/geom/LineString.js';
import { transform } from 'ol/proj.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { findAreaStretch } from '../../src/components/ui/map/findAreaStretch';
import { readRoads } from '../../src/components/ui/map/roadData';
import {
  getAddressData,
  searchAddresses,
} from '../../src/utils/adressevaelger';

vi.mock('../../src/utils/adressevaelger');
vi.mock('../../src/components/ui/map/roadData');

/** Address points in ETRS89 / UTM 32N, as Adressevælger returns them. */
const addresses: Record<string, { x: number; y: number; postnr: string }> = {
  '5': { x: 588044, y: 6140354, postnr: '5000' },
  '31': { x: 588044, y: 6140554, postnr: '5000' },
};

/** Answers the searches and details for Adamsgade 5 and 31 in 5000. */
function stubAddresses() {
  vi.mocked(searchAddresses).mockImplementation(async (text) => {
    const number = text.match(/^Adamsgade (\w+),/)?.[1] ?? '';
    return [
      {
        type: 'husnummer',
        id: number,
        vejnavn: 'Adamsgade',
        husnummer: number,
      },
    ];
  });
  vi.mocked(getAddressData).mockImplementation(async (id) => {
    const address = addresses[id];
    return {
      husnummer: {
        postnummer: { postnr: address.postnr },
        adgangspunkt: { koordinater: { x: address.x, y: address.y } },
        navngivenvejkommunedel: { kommune: '0461', vejkode: '0106' },
      },
    };
  });
}

/** Converts an address point to the map projection. */
function toMap({ x, y }: { x: number; y: number }) {
  return transform([x, y], 'EPSG:32632', 'EPSG:3857');
}

const place = {
  roadName: 'Adamsgade',
  postalCode: '5000',
  houseNumberFrom: '5',
  houseNumberTo: '31',
};

afterEach(() => vi.resetAllMocks());

describe('findAreaStretch', () => {
  it('traces the road between the two house numbers', async () => {
    stubAddresses();
    const start = toMap(addresses['5']);
    const end = toMap(addresses['31']);
    // The road runs a little beside the address points.
    vi.mocked(readRoads).mockResolvedValue([
      new Feature(
        new LineString([
          [start[0] + 20, start[1] - 50],
          [end[0] + 20, end[1] + 50],
        ]),
      ),
    ]);

    const stretch = await findAreaStretch(place, new AbortController().signal);

    expect(stretch?.points).toEqual([start, end]);
    expect(readRoads).toHaveBeenCalledWith(
      expect.any(Array),
      'EPSG:3857',
      expect.any(AbortSignal),
      { municipality: '0461', road: '0106' },
    );
    const [first, last] = [
      stretch?.line?.getFirstCoordinate(),
      stretch?.line?.getLastCoordinate(),
    ];
    expect(first?.[0]).toBeCloseTo(start[0] + 20, -1);
    expect(last?.[0]).toBeCloseTo(end[0] + 20, -1);
  });

  it('ignores an address in another postal code', async () => {
    stubAddresses();
    addresses['31'].postnr = '5200';

    const stretch = await findAreaStretch(place, new AbortController().signal);

    addresses['31'].postnr = '5000';
    expect(stretch).toEqual({ points: [toMap(addresses['5'])] });
    expect(readRoads).not.toHaveBeenCalled();
  });

  it('returns nothing when the road is not found', async () => {
    vi.mocked(searchAddresses).mockResolvedValue([]);

    await expect(
      findAreaStretch(
        { ...place, houseNumberFrom: null, houseNumberTo: null },
        new AbortController().signal,
      ),
    ).resolves.toBeUndefined();
    expect(searchAddresses).toHaveBeenCalledExactlyOnceWith(
      'Adamsgade, 5000',
      expect.any(AbortSignal),
      { limit: 5 },
    );
  });

  it('fails when Adressevælger cannot be reached', async () => {
    vi.mocked(searchAddresses).mockRejectedValue(
      new Error('Address request failed'),
    );

    await expect(
      findAreaStretch(place, new AbortController().signal),
    ).rejects.toThrow('Address request failed');
  });

  it('fails when the road network cannot be read', async () => {
    stubAddresses();
    vi.mocked(readRoads).mockRejectedValue(new Error('Road request failed'));

    await expect(
      findAreaStretch(place, new AbortController().signal),
    ).rejects.toThrow('Road request failed');
  });
});
