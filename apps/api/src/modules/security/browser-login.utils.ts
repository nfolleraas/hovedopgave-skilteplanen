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
    request.headers.accept?.split(',').some(
      /**
       * Checks whether an Accept header entry explicitly requests an HTML document.
       * @param entry - One media type entry from the Accept header.
       * @returns Whether the media type is text/html.
       */
      (entry) => entry.split(';', 1)[0]?.trim() === 'text/html',
    ) ?? false
  );
}

/**
 * Builds a fixed frontend location for a recognized login outcome.
 * @param status - The outcome to display on the login page.
 * @param response - The response receiving the temporary outcome cookie.
 * @param secure - Whether cookies require HTTPS.
 * @returns The same-origin login location.
 */
function loginLocation(
  status: string,
  response: Response,
  secure: boolean,
): string {
  // This cookie carries only a display notice; session tokens remain HttpOnly.
  response.cookie('sk_login_result', status, {
    httpOnly: false,
    secure,
    sameSite: 'lax',
    path: '/login',
    maxAge: 60_000,
  });
  return '/login';
}

/**
 * Maps a provider login error to a browser status while preserving API errors.
 * @param request - The incoming provider login request.
 * @param response - The response receiving the temporary outcome cookie.
 * @param secure - Whether cookies require HTTPS.
 * @param error - The exception raised by the authentication service.
 * @param providerError - The untrusted OAuth provider error code, if present.
 * @returns The browser location for the error.
 */
function browserErrorLocation(
  request: Request,
  response: Response,
  secure: boolean,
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
    return loginLocation('provider-unavailable', response, secure);
  }
  if (status === HttpStatus.FORBIDDEN)
    return loginLocation('forbidden', response, secure);
  if (status === HttpStatus.UNAUTHORIZED && providerError === 'access_denied') {
    return loginLocation('cancelled', response, secure);
  }
  return loginLocation('failed', response, secure);
}

/**
 * Resolves the external authorization URL or a browser login error location.
 * @param request - The incoming login-start request.
 * @param response - The response receiving any temporary outcome cookie.
 * @param start - The service operation that creates the provider authorization URL.
 * @param secure - Whether cookies require HTTPS.
 * @returns The location to redirect the client to.
 */
export async function startProviderLogin(
  request: Request,
  response: Response,
  start: () => Promise<string>,
  secure: boolean,
): Promise<{ url: string }> {
  try {
    return { url: await start() };
  } catch (error) {
    return { url: browserErrorLocation(request, response, secure, error) };
  }
}

/**
 * Completes provider login and sends the appropriate browser or API response.
 * @param response - The response receiving cookies and the login outcome.
 * @param complete - The operation that validates the provider callback and issues cookies.
 * @param secure - Whether cookies require HTTPS.
 * @param providerError - The untrusted OAuth provider error code, if present.
 * @returns A promise that resolves after sending the outcome.
 */
export async function completeProviderLogin(
  response: Response,
  complete: () => Promise<LoginResult>,
  secure: boolean,
  providerError?: unknown,
): Promise<void> {
  response.vary('Accept');
  try {
    const { status, loginType, redirectPath } = await complete();
    if (wantsLoginPage(response.req)) {
      response.redirect(
        HttpStatus.SEE_OTHER,
        redirectPath ?? loginLocation(status, response, secure),
      );
      return;
    }
    response.json({ status, loginType });
  } catch (error) {
    response.redirect(
      HttpStatus.SEE_OTHER,
      browserErrorLocation(
        response.req,
        response,
        secure,
        error,
        providerError,
      ),
    );
  }
}
