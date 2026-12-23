import { useEffect, useState } from 'react';

export type LoadState<T> =
  | { status: 'loading' }
  | { status: 'error'; error: unknown }
  | { status: 'ready'; data: T };

/**
 * Loads data when the component mounts and again when the user retries.
 * @param load - Fetches the data; must keep its identity between renders
 * @returns The load state and a function that tries again
 */
export function useLoad<T>(load: () => Promise<T>): {
  state: LoadState<T>;
  retry: () => void;
} {
  const [state, setState] = useState<LoadState<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: A new attempt loads the data again.
  useEffect(() => {
    let isCurrent = true;
    setState({ status: 'loading' });

    /**
     * Loads the data and stores the result unless a newer load replaced it.
     * @returns A promise that settles once the state is updated
     */
    async function run(): Promise<void> {
      try {
        const data = await load();
        if (isCurrent) setState({ status: 'ready', data });
      } catch (error: unknown) {
        if (isCurrent) setState({ status: 'error', error });
      }
    }

    void run();

    return () => {
      isCurrent = false;
    };
  }, [load, attempt]);

  return { state, retry: () => setAttempt((current) => current + 1) };
}
