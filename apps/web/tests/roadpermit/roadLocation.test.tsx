import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  RoadAreaDialog,
  type RoadAreaValues,
} from '../../src/pages/areas-page/map-step/road-area-dialog';
import { renderWithTranslations } from '../renderWithTranslations';

const values: RoadAreaValues = {
  road: 'Adamsgade',
  houseNumberFrom: '5',
  houseNumberTo: '31',
  postalCode: '5000',
  city: 'Odense C',
  roadOwnership: 'Municipality',
  usage: 'Construction',
  startDate: '2026-11-16',
  endDate: '2026-11-18',
  locationDescription: '',
};

/** Opens the road dialog with prefilled values and exposes its controls and mock handlers. */
async function openDialog(initialValues = values) {
  const user = userEvent.setup();
  const onClose = vi.fn();
  const onSave = vi.fn(async () => null as string | null);
  await renderWithTranslations(
    <RoadAreaDialog
      initialValues={initialValues}
      onClose={onClose}
      onSave={onSave}
      usageTypes={['Construction']}
    />,
  );
  const dialog = within(
    screen.getByRole('dialog', { name: 'Add road as an area' }),
  );
  return {
    user,
    onClose,
    onSave,
    /** Finds an address field by its accessible name within the dialog. */
    field: (name: RegExp) =>
      dialog.getByRole<HTMLInputElement>('textbox', { name }),
    save: dialog.getByRole('button', { name: 'Save area' }),
  };
}

describe('Road area dialog', () => {
  it('prefills the suggested road and allows corrections before saving', async () => {
    const { user, field, save, onSave } = await openDialog();
    expect(field(/^road\b/i).value).toBe('Adamsgade');
    expect(field(/house number from/i).value).toBe('5');
    expect(field(/postal code/i).value).toBe('5000');
    expect(field(/^city\b/i).value).toBe('Odense C');

    await user.clear(field(/house number to/i));
    await user.type(field(/house number to/i), '32A');
    expect(onSave).not.toHaveBeenCalled();
    await user.click(save);
    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      ...values,
      houseNumberTo: '32A',
    });
  });

  it('blocks an invalid postal code and focuses the field that needs attention', async () => {
    const { user, field, save, onSave } = await openDialog({
      ...values,
      postalCode: '500',
    });

    await user.click(save);

    expect(screen.getByText('Enter a four-digit postal code.')).toBeTruthy();
    expect(document.activeElement).toBe(field(/postal code/i));
    expect(onSave).not.toHaveBeenCalled();
  });

  it('requires the road status and focuses it', async () => {
    const { user, save, onSave } = await openDialog({
      ...values,
      roadOwnership: '',
    });

    await user.click(save);

    expect(
      screen.getByText(
        'Choose whether the road is a municipal road or a private road.',
      ),
    ).toBeTruthy();
    expect(document.activeElement).toBe(
      screen.getByRole('combobox', { name: /road status/i }),
    );
    expect(onSave).not.toHaveBeenCalled();
  });

  it('keeps the dialog open and shows the error when saving fails', async () => {
    const { user, save, onSave } = await openDialog();
    onSave.mockResolvedValueOnce('The area could not be saved.');

    await user.click(save);

    expect((await screen.findByRole('alert')).textContent).toBe(
      'The area could not be saved.',
    );
    expect(screen.getByRole('dialog')).toBeTruthy();
  });

  it('opens the road status menu inside the map container in fullscreen', async () => {
    const user = userEvent.setup();
    const map = document.body.appendChild(document.createElement('div'));
    await renderWithTranslations(
      <RoadAreaDialog
        container={() => map}
        initialValues={values}
        onClose={vi.fn()}
        onSave={vi.fn(async () => null)}
        usageTypes={['Construction']}
      />,
    );

    await user.click(screen.getByRole('combobox', { name: /road status/i }));

    expect(map.contains(screen.getByRole('listbox'))).toBe(true);
    map.remove();
  });

  it('dismisses on Escape without saving', async () => {
    const { user, onClose, onSave } = await openDialog();

    await user.keyboard('{Escape}');

    expect(onClose).toHaveBeenCalledOnce();
    expect(onSave).not.toHaveBeenCalled();
  });
});
