import { useCallback, useRef } from 'react';

/**
 * Shares an unfinished read within a component, without caching results.
 * @param load - The stable function that loads a resource by key
 * @returns A reader that reuses the pending request for the same key
 */
export function usePendingRead<T>(
  load: (key: string) => Promise<T>,
): (key: string) => Promise<T> {
  const pending = useRef(new Map<string, Promise<T>>());

  return useCallback(
    /**
     * Starts a read unless this component already has one pending for the key.
     * @param key - The resource identifier
     * @returns The pending result
     */
    (key: string): Promise<T> => {
      const current = pending.current.get(key);
      if (current) return current;

      const request = load(key).finally(
        /**
         * Removes the settled request so later reads can fetch fresh data.
         * @returns Nothing
         */
        () => {
          pending.current.delete(key);
        },
      );
      pending.current.set(key, request);
      return request;
    },
    [load],
  );
}
