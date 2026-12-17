import { type Dispatch, type SetStateAction, useEffect, useState } from 'react';
import { getSession } from '../api/auth.api.js';
import type { AuthSession } from '../types/auth.types.js';

type AuthState =
  | { status: 'loading' | 'unavailable' | 'signed-out' | 'expired' }
  | { status: 'signed-in'; session: AuthSession };

/**
 * Checks the cookie-backed session when the login page opens or regains focus.
 * @returns The current session state and a setter for login and logout results.
 */
export function useAuth(): {
  auth: AuthState;
  setAuth: Dispatch<SetStateAction<AuthState>>;
} {
  const [auth, setAuth] = useState<AuthState>({ status: 'loading' });

  useEffect(
    /**
     * Starts session checks on mount and whenever the browser regains focus.
     * @returns A cleanup function that aborts the request and removes the focus listener.
     */
    () => {
      let request: AbortController | undefined;

      /**
       * Loads the current session and supersedes any previous check.
       * @returns A promise that resolves after the session check.
       */
      async function checkSession(): Promise<void> {
        request?.abort();
        const controller = new AbortController();
        request = controller;
        try {
          const session = await getSession(controller.signal);
          if (controller.signal.aborted) return;
          setAuth(
            /**
             * Resolves the latest session while preserving the expired-session notice.
             * @param previous - The authentication state before the session check completed.
             * @returns The next signed-in, signed-out, or expired authentication state.
             */
            (previous) => {
              if (session) return { status: 'signed-in', session };
              if (
                previous.status === 'signed-in' ||
                previous.status === 'expired'
              ) {
                return { status: 'expired' };
              }
              return { status: 'signed-out' };
            },
          );
        } catch {
          if (!controller.signal.aborted) setAuth({ status: 'unavailable' });
        }
      }

      void checkSession();
      window.addEventListener('focus', checkSession);
      return () => {
        request?.abort();
        window.removeEventListener('focus', checkSession);
      };
    },
    [],
  );

  return { auth, setAuth };
}
