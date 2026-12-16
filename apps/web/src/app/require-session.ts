import { type LoaderFunctionArgs, replace } from 'react-router';
import { getSession } from '../api/auth.api.js';
import type { AuthSession } from '../types/auth.types.js';
import { setLoginResult } from '../utils/login-result.js';
import { applicantRegistrationPath, routePaths } from './route-paths.js';

/**
 * Requires the appropriate session before rendering a protected page.
 * @param options - The router loader arguments for the requested page.
 * @returns The verified session when the request can continue.
 */
export async function requireSession({
  request,
}: LoaderFunctionArgs): Promise<AuthSession> {
  let session: Awaited<ReturnType<typeof getSession>>;
  try {
    session = await getSession(request.signal);
  } catch (error) {
    if (request.signal.aborted) throw error;
    setLoginResult('session-unavailable');
    throw replace(routePaths.login);
  }

  const { pathname } = new URL(request.url);
  const isRegistration =
    pathname === routePaths.createPrivateApplicant ||
    pathname === routePaths.createBusinessApplicant;

  if (session?.tokenUse === 'ONBOARDING') {
    const registrationPath = applicantRegistrationPath(session.applicantType);
    if (pathname !== registrationPath) throw replace(registrationPath);
    return session;
  }

  if (session?.tokenUse !== 'ACCESS') throw replace(routePaths.login);
  if (isRegistration) throw replace(routePaths.home);
  return session;
}
