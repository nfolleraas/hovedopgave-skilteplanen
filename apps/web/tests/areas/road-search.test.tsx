import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { roadSearchService } from '../../src/api/road-search.api.js';
import { RoadSearch } from '../../src/pages/areas-page/map-step/road-search.js';
import { renderWithTranslations } from '../renderWithTranslations';

const originalSearch = roadSearchService.search;

afterEach(() => {
  roadSearchService.search = originalSearch;
});

describe('RoadSearch', () => {
  test('a chosen road name searches again and shows its postal districts', async () => {
    const user = userEvent.setup();
    const search = vi.fn(async (query: string) =>
      query === 'Skov Alle'
        ? [
            {
              id: 'Skov Alle|8000',
              roadName: 'Skov Alle',
              postalCode: '8000',
              city: 'Aarhus C',
            },
          ]
        : [{ id: 'name|Skov Alle', roadName: 'Skov Alle' }],
    );
    roadSearchService.search = search;
    const onSelect = vi.fn();
    await renderWithTranslations(<RoadSearch onSelect={onSelect} />, 'da');

    await user.type(screen.getByRole('combobox', { name: 'Søg vej' }), 'skov');
    await user.click(
      await screen.findByRole('option', { name: /Vælg for at se postnumre/ }),
    );

    expect(onSelect).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('option', { name: /8000/ }));
    expect(search).toHaveBeenLastCalledWith('Skov Alle');
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ roadName: 'Skov Alle', postalCode: '8000' }),
    );
  });
});
