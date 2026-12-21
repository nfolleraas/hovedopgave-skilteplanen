import { afterEach, describe, expect, test, vi } from 'vitest';
import { findRoadSuggestions } from '../../src/api/addresses.api.js';
import {
  isRoadSearchResult,
  roadSearchService,
} from '../../src/api/road-search.api.js';

vi.mock('../../src/api/addresses.api.js');

afterEach(() => vi.resetAllMocks());

describe('roadSearchService', () => {
  test('maps Adressevælger road suggestions to search results', async () => {
    vi.mocked(findRoadSuggestions).mockResolvedValue([
      { road: 'Odensevej', postalCode: '5230', city: 'Odense M' },
      { road: 'Odensevej', postalCode: '5260', city: 'Odense S' },
    ]);

    const results = await roadSearchService.search('Odensevej');

    expect(findRoadSuggestions).toHaveBeenCalledExactlyOnceWith(
      'Odensevej',
      undefined,
    );
    expect(results).toEqual([
      {
        id: 'Odensevej|5230',
        roadName: 'Odensevej',
        postalCode: '5230',
        city: 'Odense M',
      },
      {
        id: 'Odensevej|5260',
        roadName: 'Odensevej',
        postalCode: '5260',
        city: 'Odense S',
      },
    ]);
  });

  test('maps road names without postal districts to narrowing results', async () => {
    vi.mocked(findRoadSuggestions).mockResolvedValue([{ road: 'Skov Alle' }]);

    const results = await roadSearchService.search('skov');

    expect(results).toEqual([{ id: 'name|Skov Alle', roadName: 'Skov Alle' }]);
    expect(isRoadSearchResult(results[0])).toBe(false);
  });

  test('cuts very long text and limits the results', async () => {
    vi.mocked(findRoadSuggestions).mockResolvedValue(
      Array.from({ length: 30 }, (_, index) => ({
        road: `Vej ${index}`,
        postalCode: '5000',
        city: 'Odense C',
      })),
    );

    const results = await roadSearchService.search('a'.repeat(150));

    expect(findRoadSuggestions).toHaveBeenCalledWith(
      'a'.repeat(100),
      undefined,
    );
    expect(results).toHaveLength(20);
  });

  test('fails when the road search fails', async () => {
    vi.mocked(findRoadSuggestions).mockRejectedValue(
      new Error('Address search failed.'),
    );

    await expect(roadSearchService.search('Strandvej')).rejects.toThrow(
      'Address search failed.',
    );
  });
});
