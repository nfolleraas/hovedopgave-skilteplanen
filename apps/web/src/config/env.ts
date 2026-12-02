export const env = {
  apiUrl: import.meta.env?.VITE_API_URL ?? '/api',
};

/**
 * Reads the public Dataforsyningen token used by browser lookups.
 * @returns The trimmed configured token or an empty string when unset
 */
export function getDataforsyningenToken(): string {
  return import.meta.env?.VITE_DATAFORSYNINGEN_PUBLISHABLE_TOKEN?.trim() ?? '';
}
