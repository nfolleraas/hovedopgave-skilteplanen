import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  lookupAddressDetails,
  searchAddresses,
} from '../../src/api/addresses.api';
import { roadSearchService } from '../../src/api/road-search.api.js';
import { MapAddressSearch } from '../../src/components/ui/map/MapAddressSearch';

vi.mock('../../src/api/addresses.api');

import { renderWithTranslations } from '../renderWithTranslations';

const originalSearch = roadSearchService.search;

afterEach(() => {
  roadSearchService.search = originalSearch;
});

describe('MapAddressSearch', () => {
  test('a chosen road name searches again and shows its postal districts', async () => {
    const user = userEvent.setup();
    vi.mocked(searchAddresses).mockResolvedValue([]);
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
    await renderWithTranslations(
      <MapAddressSearch onLocate={vi.fn()} onRoad={onSelect} />,
      'da',
    );

    await user.click(screen.getByRole('button', { name: 'Søg på kortet' }));
    await user.type(
      screen.getByRole('combobox', { name: 'Vej eller adresse' }),
      'skov',
    );
    await user.click(
      await screen.findByRole('option', { name: /Vælg for at se postnumre/ }),
    );

    expect(onSelect).not.toHaveBeenCalled();
    await user.click(await screen.findByRole('option', { name: /8000/ }));
    expect(search).toHaveBeenLastCalledWith(
      'Skov Alle',
      expect.any(AbortSignal),
    );
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ roadName: 'Skov Alle', postalCode: '8000' }),
    );
  });

  test('keeps road results and announces a failed address search', /**
   * Verifies feedback when only the road service responds.
   * @returns A promise resolving after checking the available results
   */ async (): Promise<void> => {
    const user = userEvent.setup();
    vi.mocked(searchAddresses).mockRejectedValueOnce(new Error('offline'));
    roadSearchService.search = vi
      .fn()
      .mockResolvedValue([{ id: 'road', roadName: 'Parkvej' }]);
    await renderWithTranslations(
      <MapAddressSearch onLocate={vi.fn()} onRoad={vi.fn()} />,
      'en',
    );
    await user.click(screen.getByRole('button', { name: 'Search the map' }));
    await user.type(screen.getByRole('combobox'), 'Park');
    expect(await screen.findByRole('option', { name: /Parkvej/ })).toBeTruthy();
    expect(screen.getByText(/Address search failed/)).toBeTruthy();
  });

  test('selects an address by keyboard alongside a road', async () => {
    const user = userEvent.setup();
    const onLocate = vi.fn();
    const onRoad = vi.fn();
    roadSearchService.search = vi.fn().mockResolvedValue([
      {
        id: 'Parkvej|8000',
        roadName: 'Parkvej',
        postalCode: '8000',
        city: 'Aarhus C',
      },
    ]);
    vi.mocked(searchAddresses).mockResolvedValue([
      { id: '12', title: 'Parkvej 12' },
    ]);
    vi.mocked(lookupAddressDetails).mockResolvedValue({
      street: 'Parkvej',
      houseNumber: '12',
      postalCode: '8000',
      city: 'Aarhus C',
      coordinates: [123, 456],
    });
    await renderWithTranslations(
      <MapAddressSearch onLocate={onLocate} onRoad={onRoad} />,
      'da',
    );
    await user.click(screen.getByRole('button', { name: 'Søg på kortet' }));
    await user.type(screen.getByRole('combobox'), 'Parkvej 12');
    await screen.findByRole('option', { name: /Vis vej/ });
    await user.keyboard('{ArrowDown}{Enter}');
    expect(onLocate).toHaveBeenCalledWith([123, 456]);
    expect(onRoad).not.toHaveBeenCalled();
  });
});
