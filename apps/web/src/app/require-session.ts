import { type LoaderFunctionArgs, replace } from 'react-router';
import { getSession } from '../api/auth.api.js';
import { applicantRegistrationPath, routes } from './router.js';

/**
 * Requires the appropriate session before rendering a protected page.
 * @param options - The router loader arguments for the requested page.
 * @returns Null when the request can continue.
 */
export async function requireSession({
  request,
}: LoaderFunctionArgs): Promise<null> {
  let session: Awaited<ReturnType<typeof getSession>>;
  try {
    session = await getSession(request.signal);
  } catch (error) {
    if (request.signal.aborted) throw error;
    throw replace(`${routes.login}?result=session-unavailable`);
  }

  const { pathname } = new URL(request.url);
  const isRegistration =
    pathname === routes.createPrivateApplicant ||
    pathname === routes.createBusinessApplicant;

  if (session?.tokenUse === 'ONBOARDING') {
    const registrationPath = applicantRegistrationPath(session.applicantType);
    if (pathname !== registrationPath) throw replace(registrationPath);
    return null;
  }

  if (session?.tokenUse !== 'ACCESS') throw replace(routes.login);
  if (isRegistration) throw replace(routes.home);
  return null;
}
