import { type LoaderFunctionArgs, replace } from 'react-router';
import { getSession } from '../api/auth.api.js';
import { routes } from './router.js';

/**
 * Requires a current access session before rendering a protected page.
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

  if (session?.tokenUse !== 'ACCESS') throw replace(routes.login);
  return null;
}
