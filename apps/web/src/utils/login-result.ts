const loginResults = [
  'authenticated',
  'registration-required',
  'session-unavailable',
  'provider-unavailable',
  'cancelled',
  'forbidden',
  'failed',
] as const;

export type LoginResult = (typeof loginResults)[number];

const cookieName = 'sk_login_result';
const serviceCookieName = 'sk_login_service';

/**
 * Reads a recognized display notice without consuming it during React rendering.
 * @returns The pending login result, or null when absent or unrecognized.
 */
export function readLoginResult(): LoginResult | null {
  const value = document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith(`${cookieName}=`))
    ?.slice(cookieName.length + 1);
  return loginResults.find((result) => result === value) ?? null;
}

/**
 * Removes the temporary handoff after its result has entered component state.
 * @returns Nothing.
 */
export function clearLoginResult(): void {
  // biome-ignore lint/suspicious/noDocumentCookie: This fixed-format notice handoff must also work in browsers without Cookie Store support.
  document.cookie = `${cookieName}=; Path=/login; Max-Age=0; SameSite=Lax${window.location.protocol === 'https:' ? '; Secure' : ''}`;
  // biome-ignore lint/suspicious/noDocumentCookie: The display-only service cookie uses the same fixed scope as the notice.
  document.cookie = `${serviceCookieName}=; Path=/login; Max-Age=0; SameSite=Lax${window.location.protocol === 'https:' ? '; Secure' : ''}`;
}

/**
 * Passes a local routing failure to the login page without changing its URL.
 * @param result - The display notice to show after navigation.
 * @returns Nothing.
 */
export function setLoginResult(result: LoginResult): void {
  // biome-ignore lint/suspicious/noDocumentCookie: This fixed-format notice handoff must also work in browsers without Cookie Store support.
  document.cookie = `${cookieName}=${result}; Path=/login; Max-Age=60; SameSite=Lax${window.location.protocol === 'https:' ? '; Secure' : ''}`;
}

/**
 * Remembers the public service name while the browser visits a login provider.
 * @param service - The service or municipality name selected by the user.
 * @returns Nothing.
 */
export function setLoginService(service: string): void {
  // biome-ignore lint/suspicious/noDocumentCookie: The encoded display name must survive a full browser redirect.
  document.cookie = `${serviceCookieName}=${encodeURIComponent(service)}; Path=/login; Max-Age=600; SameSite=Lax${window.location.protocol === 'https:' ? '; Secure' : ''}`;
}

/**
 * Reads the display-only service name before the notice handoff is cleared.
 * @returns The selected service name, or null when absent or malformed.
 */
export function readLoginService(): string | null {
  const value = document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith(`${serviceCookieName}=`))
    ?.slice(serviceCookieName.length + 1);
  if (!value) return null;
  try {
    const service = decodeURIComponent(value);
    return service.length > 0 && service.length <= 200 ? service : null;
  } catch {
    return null;
  }
}
