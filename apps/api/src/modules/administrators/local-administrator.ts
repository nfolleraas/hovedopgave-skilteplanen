import type { Request } from 'express';

export const localAdministratorId = 'c65b2b5b-042a-4a46-8ba5-09cb0c4e6d75';

const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const localPeers = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/**
 * Reports whether local administrator creation was explicitly enabled.
 * @returns Whether the development-only flag is enabled
 */
export function localAdministratorEnabled(): boolean {
  return (
    process.env.NODE_ENV === 'development' &&
    process.env.ENABLE_LOCAL_ADMIN_CREATION === 'true'
  );
}

/**
 * Resolves the test administrator for a same-origin loopback request.
 * @param request - The incoming administrator creation request
 * @returns The test administrator identifier when local creation is allowed
 */
export function resolveLocalAdministrator(
  request: Request,
): string | undefined {
  const host = request.get('host');
  if (
    !localAdministratorEnabled() ||
    !localPeers.has(request.socket.remoteAddress ?? '') ||
    !localHosts.has(request.hostname) ||
    !host ||
    request.get('origin') !== `http://${host}` ||
    request.get('sec-fetch-site') !== 'same-origin' ||
    request.get('forwarded') ||
    Object.keys(request.headers).some(
      /**
       * Detects headers set by forwarding proxies.
       * @param header - The incoming HTTP header name
       * @returns Whether the header indicates a forwarding proxy
       */
      (header) => header.startsWith('x-forwarded-'),
    )
  ) {
    return undefined;
  }

  return localAdministratorId;
}
