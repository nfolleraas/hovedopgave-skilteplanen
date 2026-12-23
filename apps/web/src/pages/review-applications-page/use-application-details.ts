import { useCallback, useEffect, useState } from 'react';
import { getApplicationDetails } from '../../api/applications.api.js';
import { getApiErrorStatus } from '../../api/client.api.js';
import type { Status } from '../../constants/domain-enums.js';
import type { ApplicationDetails } from '../../types/application-review.types.js';

export type ApplicationDetailsState =
  | { status: 'loading' }
  | { status: 'notFound' }
  | { status: 'error' }
  | { status: 'loaded'; application: ApplicationDetails };

/**
 * Loads one application for review and keeps its status current after a
 * decision.
 * @param caseNumber - The application's case number
 * @returns The load state, a retry callback and a status setter
 */
export function useApplicationDetails(caseNumber: string): {
  state: ApplicationDetailsState;
  retry: () => void;
  setApplicationStatus: (status: Status) => void;
} {
  const [state, setState] = useState<ApplicationDetailsState>({
    status: 'loading',
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // Re-run when the user asks to try again.
    void attempt;
    const controller = new AbortController();
    setState({ status: 'loading' });

    /**
     * Loads the application and stores the result unless the effect ended.
     * @returns A promise that settles when the application is loaded or failed
     */
    async function load(): Promise<void> {
      try {
        const application = await getApplicationDetails(
          caseNumber,
          controller.signal,
        );
        setState({ status: 'loaded', application });
      } catch (error: unknown) {
        if (controller.signal.aborted) return;
        // UC-008 F1: the application is missing or not submitted.
        setState({
          status: getApiErrorStatus(error) === 404 ? 'notFound' : 'error',
        });
      }
    }

    void load();
    return () => controller.abort();
  }, [attempt, caseNumber]);

  /**
   * Loads the application again after a failed request.
   * @returns Nothing
   */
  const retry = useCallback((): void => setAttempt((value) => value + 1), []);

  /**
   * Shows the status the API registered for the decision.
   * @param status - The application's new status
   * @returns Nothing
   */
  const setApplicationStatus = useCallback((status: Status): void => {
    setState((current) =>
      current.status === 'loaded'
        ? { ...current, application: { ...current.application, status } }
        : current,
    );
  }, []);

  return { state, retry, setApplicationStatus };
}
