import {
  createContext,
  type LoaderFunctionArgs,
  type MiddlewareFunction,
  replace,
} from 'react-router';
import { getApiErrorStatus } from '../api/client.api.js';
import { isCurrentCaseWorkerSuperuser } from '../api/current-user.api.js';
import type { AuthSession } from '../types/auth.types.js';
import { blockNavigation } from './navigation-feedback.js';
import { requireSession } from './require-session.js';
import { routePaths } from './route-paths.js';

const sessionContext = createContext<AuthSession>();

/**
 * Verifies the session before protected route loaders and actions run.
 * @param options - The router request and context for this navigation.
 * @returns A promise resolving after the verified session is stored.
 */
export async function sessionMiddleware(
  options: Parameters<MiddlewareFunction>[0],
): Promise<void> {
  const session = await requireSession(options);
  options.context.set(sessionContext, session);
}

/**
 * Supplies the verified session as the protected page's loader data.
 * @param options - The router context populated by session middleware.
 * @returns The verified session for the current navigation.
 */
export function sessionLoader({ context }: LoaderFunctionArgs): AuthSession {
  return context.get(sessionContext);
}

/**
 * Creates a route guard that permits only the selected session actors.
 * @param actors - The actors allowed to access the route.
 * @returns Middleware that returns denied actors to their previous page.
 */
export function requireActors(
  actors: readonly AuthSession['actor'][],
): MiddlewareFunction {
  /**
   * Checks the actor from the verified parent session.
   * @param options - The router context populated by session middleware.
   * @returns Nothing when the actor is allowed to continue.
   */
  return function actorMiddleware({ context, request }): void {
    const session = context.get(sessionContext);
    if (!actors.includes(session.actor)) {
      throw replace(blockNavigation(request.url));
    }
  };
}

/**
 * Allows administrators and verifies municipal superuser permission for case workers.
 * @param options - The verified session and cancellable navigation request.
 * @returns A promise resolving when the session can manage the municipality.
 */
export async function requireMunicipalSuperuser({
  context,
  request,
}: Parameters<MiddlewareFunction>[0]): Promise<void> {
  const session = context.get(sessionContext);
  if (session.actor === 'ADMINISTRATOR' && session.tokenUse === 'ACCESS')
    return;
  if (session.actor !== 'CASE_WORKER' || session.tokenUse !== 'ACCESS') {
    throw replace(blockNavigation(request.url));
  }

  let isSuperUser: boolean;
  try {
    isSuperUser = await isCurrentCaseWorkerSuperuser(request.signal);
  } catch (error) {
    if (request.signal.aborted) throw error;
    const status = getApiErrorStatus(error);
    if (status === 401) throw replace(routePaths.login);
    if (status === 403) throw replace(blockNavigation(request.url));
    throw error;
  }

  if (!isSuperUser) throw replace(blockNavigation(request.url));
}
