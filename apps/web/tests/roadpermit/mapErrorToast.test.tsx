import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { renderWithTranslations } from '../renderWithTranslations';

let DataforsyningenMap: typeof import('../../src/components/ui/map/DataforsyningenMap').DataforsyningenMap;

beforeAll(
  /**
   * Loads the map with a missing token before starting the timer assertions.
   * @returns A promise that resolves after importing the map component
   */ async (): Promise<void> => {
    vi.stubEnv('VITE_DATAFORSYNINGEN_PUBLISHABLE_TOKEN', '');
    ({ DataforsyningenMap } = await import(
      '../../src/components/ui/map/DataforsyningenMap'
    ));
  },
);

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it('resumes the countdown with the time remaining before hover', /**
 * Verifies hovering pauses the countdown without resetting its remaining time.
 * @returns A promise that resolves after checking dismissal
 */ async (): Promise<void> => {
  vi.stubEnv('VITE_DATAFORSYNINGEN_PUBLISHABLE_TOKEN', '');
  vi.useFakeTimers();

  await renderWithTranslations(
    <DataforsyningenMap allowRoadSearch renderRoadDialog={vi.fn()} />,
  );

  const [, toast] = screen.getAllByRole('alert', { hidden: true });
  expect(toast.closest('.MuiSnackbar-anchorOriginBottomLeft')).not.toBeNull();
  act(() => vi.advanceTimersByTime(2000));
  fireEvent.mouseEnter(toast);
  act(() => vi.advanceTimersByTime(10000));
  expect(toast.isConnected).toBe(true);

  fireEvent.mouseLeave(toast);
  act(() => vi.advanceTimersByTime(2999));
  expect(toast.isConnected).toBe(true);
  act(() => vi.advanceTimersByTime(1));
  expect(toast.isConnected).toBe(false);
});

it('dismisses the map error toast after five seconds', /**
 * Verifies the toast remains visible until its dismissal deadline.
 * @returns A promise that resolves after checking the deadline
 */ async (): Promise<void> => {
  vi.stubEnv('VITE_DATAFORSYNINGEN_PUBLISHABLE_TOKEN', '');
  vi.useFakeTimers();

  await renderWithTranslations(
    <DataforsyningenMap allowRoadSearch renderRoadDialog={vi.fn()} />,
  );

  expect(screen.queryByRole('region', { hidden: true })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Search the map' })).toBeNull();
  const message = screen.getByRole('alert');
  const [, toast] = screen.getAllByRole('alert', { hidden: true });
  expect(toast.textContent).toBe(message.textContent);
  expect(message.textContent).toContain('The map could not load');
  act(() => vi.advanceTimersByTime(4999));
  expect(toast.isConnected).toBe(true);
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByRole('alert')).toBe(message);
  expect(toast.isConnected).toBe(false);
});
