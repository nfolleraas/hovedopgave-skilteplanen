import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { roadSearchService } from '../../src/api/road-search.api.js';
import { MapStep } from '../../src/pages/areas-page/map-step/map-step.js';
import type { Area } from '../../src/types/area.types.js';
import { renderWithTranslations } from '../renderWithTranslations';

const createArea = vi.fn();

vi.mock('../../src/api/addresses.api', () => ({
  searchAddresses: vi.fn().mockResolvedValue([]),
}));

vi.mock('../../src/components/ui/map/DataforsyningenMap', async () => ({
  /** Replaces the map: the searched road is drawn without the real map. */
  DataforsyningenMap: (await import('../areas/drawn-road-map')).DrawnRoadMap,
}));

const originalSearch = roadSearchService.search;

afterEach(() => {
  roadSearchService.search = originalSearch;
});

describe('MapStep', () => {
  test.each(['manual', 'map'])(
    'creates a complete area from the %s dialog',
    async (source) => {
      const manual = source === 'manual';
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
      createArea.mockReset().mockReturnValue(area);
      const onAreaCreated = vi.fn();
      await renderWithTranslations(
        <div id="test-map">
          <MapStep
            addManuallyDisabled={false}
            application={{
              caseNumber: 'APP-1',
              type: 'RoadUsePermit',
              status: 'Draft',
            }}
            createArea={createArea}
            onAreaCreated={onAreaCreated}
            usageDetails={{
              usage: '',
              startDate: '2026-10-01',
              endDate: '2026-10-02',
              locationDescription: '',
              road: '',
              postalCode: '',
              city: '',
              houseNumberFrom: '',
              houseNumberTo: '',
            }}
          />
        </div>,
        'da',
      );

      if (manual) {
        await user.click(
          screen.getByRole('button', { name: /Indtast vej manuelt/ }),
        );
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(createArea).not.toHaveBeenCalled();
        await user.click(
          screen.getByRole('button', { name: /Indtast vej manuelt/ }),
        );
      } else {
        await user.click(screen.getByRole('button', { name: 'Søg på kortet' }));
        await user.type(
          screen.getByRole('combobox', { name: 'Vej eller adresse' }),
          'Strand',
        );
        await user.click(
          await screen.findByRole('option', { name: /Strandvej/ }),
        );
      }
      const dialog = within(
        screen.getByRole('dialog', { name: 'Tilføj vej som område' }),
      );
      if (manual) {
        await user.type(dialog.getByLabelText(/Vejnavn/), 'Strandvej');
        const postal = dialog.getByLabelText(/Postnr/);
        await user.type(postal, '500');
        await user.click(dialog.getByRole('button', { name: 'Gem område' }));
        expect(document.activeElement).toBe(postal);
        await user.type(postal, '0');
        await user.type(dialog.getByLabelText(/^By/), 'Odense C');
      }
      expect(
        dialog.getByRole<HTMLInputElement>('textbox', { name: /^Vej/ }).value,
      ).toBe('Strandvej');

      // The road status is required before the area is created.
      await user.click(dialog.getByRole('button', { name: 'Gem område' }));
      expect(
        dialog
          .getByRole('combobox', { name: /Vejstatus/ })
          .getAttribute('aria-invalid'),
      ).toBe('true');
      expect(createArea).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(
        dialog.getByRole('combobox', { name: /Vejstatus/ }),
      );

      await user.click(dialog.getByRole('combobox', { name: /Vejstatus/ }));
      if (!manual)
        expect(
          document
            .getElementById('test-map')
            ?.contains(screen.getByRole('listbox')),
        ).toBe(true);
      await user.click(screen.getByRole('option', { name: 'Kommunevej' }));
      await user.click(dialog.getByRole('combobox', { name: /Vejelement/ }));
      await user.click(screen.getByRole('option', { name: 'Fortov' }));
      await user.click(dialog.getByRole('combobox', { name: /Vejside/ }));
      await user.click(screen.getByRole('option', { name: 'Højre' }));
      await user.type(dialog.getByLabelText(/Længde/), '10');
      await user.type(dialog.getByLabelText(/Bredde/), '1,5');
      expect(dialog.queryByRole('combobox', { name: /Anvendelse/ })).toBeNull();
      const startDate = within(
        dialog.getByRole('group', { name: /Startdato/ }),
      ).getAllByRole('spinbutton')[0];
      expect(startDate.getAttribute('aria-valuenow')).toBeNull();
      await user.click(startDate);
      await user.paste('16.11.2026');
      const endDate = within(
        dialog.getByRole('group', { name: /Slutdato/ }),
      ).getAllByRole('spinbutton')[0];
      expect(endDate.getAttribute('aria-valuenow')).toBeNull();
      await user.click(endDate);
      await user.paste('18.11.2026');
      if (manual) {
        await user.type(dialog.getByLabelText(/Husnr. fra/), '5');
        await user.type(dialog.getByLabelText(/Husnr. til/), '31');
      }
      const save = dialog.getByRole('button', { name: 'Gem område' });
      createArea.mockRejectedValueOnce(new Error('offline'));
      await user.click(save);
      expect(await dialog.findByRole('alert')).toBeTruthy();
      expect(onAreaCreated).not.toHaveBeenCalled();
      createArea.mockClear();
      await user.click(save);

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(createArea).toHaveBeenCalledExactlyOnceWith({
        roadName: 'Strandvej',
        roadOwnership: 'Municipality',
        postalCode: '5000',
        city: 'Odense C',
        houseNumberFrom: '5',
        houseNumberTo: '31',
        alternativeDescription: null,
        isManual: manual,
        roadSection: 'Pavement',
        roadSectionDescription: null,
        roadSide: 'Right',
        lengthInMeters: 10,
        widthInMeters: 1.5,
      });
      expect(onAreaCreated).toHaveBeenCalledExactlyOnceWith(
        area,
        expect.objectContaining({
          usage: '',
          startDate: '2026-11-16',
          endDate: '2026-11-18',
          road: 'Strandvej',
          postalCode: '5000',
          city: 'Odense C',
        }),
      );
    },
  );
});
