import { describe, expect, test } from 'vitest';
import {
  parseNamedRoads,
  toRoadSearchResults,
} from '../../src/api/mappers/road.mapper.js';

describe('toRoadSearchResults', () => {
  test('maps a Dataforsyningen road to a search result', () => {
    expect(
      toRoadSearchResults({
        id: 'road-1',
        vejnavn: 'Strandvej',
        postnummer: '2900',
        postnummernavn: 'Hellerup',
      }),
    ).toEqual([
      {
        id: 'road-1',
        roadName: 'Strandvej',
        postalCode: '2900',
        city: 'Hellerup',
      },
    ]);
  });

  test('splits a road that crosses postal codes into one result each', () => {
    const results = toRoadSearchResults({
      id: 'road-2',
      vejnavn: 'Odensevej',
      postnummer: '5230,5260',
      postnummernavn: 'Odense M,Odense S',
    });

    expect(
      results.map((road) => [road.id, road.postalCode, road.city]),
    ).toEqual([
      ['road-2-5230', '5230', 'Odense M'],
      ['road-2-5260', '5260', 'Odense S'],
    ]);
  });

  test('rejects postal codes and cities that do not match', () => {
    expect(() =>
      toRoadSearchResults({
        id: 'road-3',
        vejnavn: 'Odensevej',
        postnummer: '5230,5260',
        postnummernavn: 'Odense M',
      }),
    ).toThrow('road-3 has invalid postal codes');
  });
});

describe('parseNamedRoads', () => {
  test('accepts a list of roads with text fields', () => {
    const road = {
      id: 'road-1',
      vejnavn: 'Strandvej',
      postnummer: '2900',
      postnummernavn: 'Hellerup',
    };

    expect(parseNamedRoads([road])).toEqual([road]);
  });

  test('rejects an answer that is not a list', () => {
    expect(() => parseNamedRoads({ error: 'x' })).toThrow('did not return');
  });

  test('rejects a road without a postal code', () => {
    expect(() =>
      parseNamedRoads([{ id: 'road-1', vejnavn: 'Strandvej' }]),
    ).toThrow('road 0 is missing postnummer, postnummernavn');
  });
});
