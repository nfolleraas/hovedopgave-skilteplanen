import { ServiceUnavailableException } from '@nestjs/common';

const unavailable = 'Identity provider is unavailable.';

/**
 * Requests provider data while distinguishing outages from rejected credentials.
 * @param url - The provider endpoint.
 * @param options - The request settings including the caller's timeout.
 * @returns The response for authentication validation.
 */
export async function fetchProvider(
  url: string,
  options: RequestInit,
): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, options);
  } catch (cause: unknown) {
    throw new ServiceUnavailableException(unavailable, { cause });
  }

  if (response.status >= 500) {
    throw new ServiceUnavailableException(unavailable, {
      cause: new Error(`Provider returned HTTP ${response.status}.`),
    });
  }

  return response;
}

/**
 * Reads a provider JSON object.
 * @param response - The provider HTTP response.
 * @returns The parsed JSON object.
 */
export async function readJsonObject(
  response: Response,
): Promise<Record<string, unknown>> {
  let value: unknown;

  try {
    value = await response.json();
  } catch (error: unknown) {
    if (
      error instanceof TypeError ||
      (error instanceof Error &&
        (error.name === 'TimeoutError' || error.name === 'AbortError'))
    ) {
      throw new ServiceUnavailableException(unavailable, { cause: error });
    }
    throw new Error('Identity provider returned invalid JSON.', {
      cause: error,
    });
  }

  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Identity provider returned an invalid document.');
  }

  return value as Record<string, unknown>;
}
