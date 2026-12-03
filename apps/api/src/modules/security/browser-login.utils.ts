import { HttpException, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';

type LoginResult = { status: string; loginType: string; redirectPath?: string };

/**
 * Checks whether a request explicitly asks for a browser document.
 * @param request - The incoming provider login request.
 * @returns Whether the client accepts HTML explicitly.
 */
function wantsLoginPage(request: Request): boolean {
  return (
    request.headers.accept
      ?.split(',')
      .some((entry) => entry.split(';', 1)[0]?.trim() === 'text/html') ?? false
  );
}

/**
 * Builds a fixed frontend location for a recognized login outcome.
 * @param status - The outcome to display on the login page.
 * @returns The same-origin login location.
 */
function loginLocation(status: string): string {
  return `/login?result=${encodeURIComponent(status)}`;
}

/**
 * Maps a provider login error to a browser status while preserving API errors.
 * @param request - The incoming provider login request.
 * @param error - The exception raised by the authentication service.
 * @param providerError - The untrusted OAuth provider error code, if present.
 * @returns The browser location for the error.
 */
function browserErrorLocation(
  request: Request,
  error: unknown,
  providerError?: unknown,
): string {
  if (!wantsLoginPage(request) || !(error instanceof HttpException))
    throw error;

  const status = error.getStatus();
  if (
    status === HttpStatus.SERVICE_UNAVAILABLE ||
    providerError === 'temporarily_unavailable'
  ) {
    return loginLocation('provider-unavailable');
  }
  if (status === HttpStatus.FORBIDDEN) return loginLocation('forbidden');
  if (status === HttpStatus.UNAUTHORIZED && providerError === 'access_denied') {
    return loginLocation('cancelled');
  }
  return loginLocation('failed');
}

/**
 * Resolves the external authorization URL or a browser login error location.
 * @param request - The incoming login-start request.
 * @param start - The service operation that creates the provider authorization URL.
 * @returns The location to redirect the client to.
 */
export async function startProviderLogin(
  request: Request,
  start: () => Promise<string>,
): Promise<{ url: string }> {
  try {
    return { url: await start() };
  } catch (error) {
    return { url: browserErrorLocation(request, error) };
  }
}

/**
 * Completes provider login and sends the appropriate browser or API response.
 * @param response - The response receiving cookies and the login outcome.
 * @param complete - The operation that validates the provider callback and issues cookies.
 * @param providerError - The untrusted OAuth provider error code, if present.
 * @returns A promise that resolves after sending the outcome.
 */
export async function completeProviderLogin(
  response: Response,
  complete: () => Promise<LoginResult>,
  providerError?: unknown,
): Promise<void> {
  response.vary('Accept');
  try {
    const { status, loginType, redirectPath } = await complete();
    if (wantsLoginPage(response.req)) {
      response.redirect(
        HttpStatus.SEE_OTHER,
        redirectPath ?? loginLocation(status),
      );
      return;
    }
    response.json({ status, loginType });
  } catch (error) {
    response.redirect(
      HttpStatus.SEE_OTHER,
      browserErrorLocation(response.req, error, providerError),
    );
  }
}
