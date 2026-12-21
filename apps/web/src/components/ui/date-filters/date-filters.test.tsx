import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import DateFilters from './date-filters';

describe('Application date filters', () => {
  it('applies the date filter without offering sorting controls', () => {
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

  it('clears the interval without resetting the applied sort order', () => {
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
