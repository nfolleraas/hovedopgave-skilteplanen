import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import i18n, { i18nReady } from '../../../config/i18n';
import DateFilters from './date-filters';

describe('Application date filters' /**
 * Registers tests for the application calendar filter.
 * @returns Nothing
 */, () => {
  beforeEach(
    /**
     * Activates the Danish catalog used by these assertions.
     * @returns A promise that resolves when Danish is active
     */
    async () => {
      await i18nReady;
      await i18n.changeLanguage('da');
    },
  );

  it('applies the date filter without offering sorting controls' /**
   * Verifies that date filtering does not expose a sort-order control.
   * @returns Nothing
   */, () => {
    const onChange = vi.fn();
    render(
      <DateFilters
        onChange={onChange}
        value={{ start: '', end: '', order: 'oldest' }}
      />,
    );
    fireEvent.click(
      screen.getByRole('button', { name: /^Filtrér efter dato:/ }),
    );
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Anvend' }));
    expect(onChange).toHaveBeenCalledWith({
      start: '',
      end: '',
      order: 'oldest',
    });
  });

  it('clears the interval without resetting the applied sort order' /**
   * Verifies that clearing dates preserves the current sort order.
   * @returns Nothing
   */, () => {
    const onChange = vi.fn();
    render(
      <DateFilters
        onChange={onChange}
        value={{ start: '2026-12-01', end: '2026-12-11', order: 'oldest' }}
      />,
    );
    fireEvent.click(
      screen.getByRole('button', { name: /^Filtrér efter dato:/ }),
    );
    fireEvent.click(screen.getByRole('button', { name: /Ryd/ }));
    expect(onChange).toHaveBeenCalledWith({
      start: '',
      end: '',
      order: 'oldest',
    });
  });
});
