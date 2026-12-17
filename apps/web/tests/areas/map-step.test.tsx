import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createArea } from '../../src/api/areas.api.js';
import { roadSearchService } from '../../src/api/road-search.api.js';
import { MapStep } from '../../src/pages/areas-page/map-step/map-step.js';
import type { Area } from '../../src/types/area.types.js';
import { renderWithTranslations } from '../renderWithTranslations';

vi.mock('../../src/api/areas.api.js', () => ({ createArea: vi.fn() }));

vi.mock('../../src/components/ui/map/DataforsyningenMap', async () => ({
  /** Replaces the map: the searched road is drawn without the real map. */
  DataforsyningenMap: (await import('../areas/drawn-road-map')).DrawnRoadMap,
}));

const originalSearch = roadSearchService.search;

afterEach(() => {
  roadSearchService.search = originalSearch;
});

describe('MapStep', () => {
  test('a searched and drawn road becomes an area with the usage details from the dialog', async () => {
    const user = userEvent.setup();
    roadSearchService.search = async () => [
      {
        id: 'road-1',
        roadName: 'Strandvej',
        postalCode: '5000',
        city: 'Odense C',
      },
    ];
    const area = { uuid: 'area-1', roadName: 'Strandvej' } as Area;
    vi.mocked(createArea).mockResolvedValue(area);
    const onAreaCreated = vi.fn();
    await renderWithTranslations(
      <MapStep
        addManuallyDisabled={false}
        application={{
          caseNumber: 'APP-1',
          type: 'RoadUsePermit',
          status: 'Draft',
        }}
        onAddManually={() => {}}
        onAreaCreated={onAreaCreated}
        usageDetails={{
          usage: '',
          startDate: '',
          endDate: '',
          locationDescription: '',
          road: '',
          postalCode: '',
          city: '',
          houseNumberFrom: '',
          houseNumberTo: '',
        }}
      />,
      'da',
    );

    await user.type(
      screen.getByRole('combobox', { name: 'Søg vej' }),
      'Strand',
    );
    await user.click(await screen.findByRole('option', { name: /Strandvej/ }));
    const dialog = within(
      screen.getByRole('dialog', { name: 'Tilføj vej som område' }),
    );
    expect(
      dialog.getByRole<HTMLInputElement>('textbox', { name: /^Vej/ }).value,
    ).toBe('Strandvej');

    // The road status is required before the area is created.
    await user.click(dialog.getByRole('button', { name: 'Gem område' }));
    expect(
      dialog.getByText(
        'Vælg om vejen er en kommunevej eller privat fællesvej.',
      ),
    ).toBeTruthy();
    expect(createArea).not.toHaveBeenCalled();

    await user.click(dialog.getByRole('combobox', { name: /Vejstatus/ }));
    await user.click(screen.getByRole('option', { name: 'Kommunevej' }));
    await user.click(dialog.getByRole('combobox', { name: /Anvendelse/ }));
    await user.click(screen.getByRole('option', { name: 'Byggearbejde' }));
    fireEvent.change(dialog.getByLabelText(/Startdato/), {
      target: { value: '2026-11-16' },
    });
    fireEvent.change(dialog.getByLabelText(/Slutdato/), {
      target: { value: '2026-11-18' },
    });
    await user.type(dialog.getByLabelText(/Husnummer fra/), '10');
    await user.type(dialog.getByLabelText(/Husnummer til/), '24');
    await user.click(dialog.getByRole('button', { name: 'Gem område' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(createArea).toHaveBeenCalledExactlyOnceWith('APP-1', {
      roadName: 'Strandvej',
      roadOwnership: 'Municipality',
      postalCode: '5000',
      houseNumberFrom: '10',
      houseNumberTo: '24',
      alternativeDescription: null,
      isManual: false,
    });
    expect(onAreaCreated).toHaveBeenCalledExactlyOnceWith(
      area,
      expect.objectContaining({
        usage: 'Byggearbejde',
        startDate: '2026-11-16',
        endDate: '2026-11-18',
        road: 'Strandvej',
        postalCode: '5000',
        city: 'Odense C',
      }),
    );
  });
});
