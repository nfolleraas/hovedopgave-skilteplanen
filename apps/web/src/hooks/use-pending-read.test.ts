import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { usePendingRead } from './use-pending-read';

/**
 * Verifies that duplicate reads share one request without caching its result.
 * @returns A promise that resolves after verifying the fresh read
 */
async function verifyPendingRead(): Promise<void> {
  const load = vi.fn<(key: string) => Promise<string>>();
  load.mockResolvedValueOnce('initial').mockResolvedValueOnce('fresh');
  const { result } = renderHook(
    /**
     * Binds the pending reader to a test component.
     * @returns The reader under test
     */
    () => usePendingRead(load),
  );
  const first = result.current('application');
  expect(result.current('application')).toBe(first);
  expect(load).toHaveBeenCalledTimes(1);
  await expect(first).resolves.toBe('initial');
  await expect(result.current('application')).resolves.toBe('fresh');
  expect(load).toHaveBeenCalledTimes(2);
}

it('shares only pending reads for a resource', verifyPendingRead);
