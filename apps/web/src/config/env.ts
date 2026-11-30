export const env = {
  apiUrl: import.meta.env?.VITE_API_URL ?? '/api',
};

/** Returns the public Dataforsyningen token used by browser lookups. */
export function getDataforsyningenToken(): string {
  return (
    import.meta.env.VITE_DATAFORSYNINGEN_PUBLISHABLE_TOKEN?.trim() ||
    import.meta.env.VITE_DATAFORSYNINGEN_TOKEN?.trim() ||
    ''
  );
}
