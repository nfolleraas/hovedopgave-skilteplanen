import { useEffect, useState } from 'react';
import { getSession } from '../api/auth.api.js';
import type { AuthSession } from '../types/auth.types.js';

type AuthState =
  | { status: 'loading' | 'unavailable' | 'signed-out' | 'expired' }
  | { status: 'signed-in'; session: AuthSession };

/**
 * Checks the cookie-backed session when the login page opens or regains focus.
 * @returns The current session state and a setter for login and logout results.
 */
export function useAuth() {
  const [auth, setAuth] = useState<AuthState>({ status: 'loading' });

  useEffect(() => {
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
        setAuth((previous) => {
          if (session) return { status: 'signed-in', session };
          if (
            previous.status === 'signed-in' ||
            previous.status === 'expired'
          ) {
            return { status: 'expired' };
          }
          return { status: 'signed-out' };
        });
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
  }, []);

  return { auth, setAuth };
}
