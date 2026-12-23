export const metadataOnlyDocumentKeyPrefix = 'seed-placeholder/';

/**
 * Builds the private API file URL when creating a document.
 * @param uuid - The persisted document identifier
 * @returns The private document download endpoint
 */
export function documentFileUrl(uuid: string): string {
  return `/api/documents/${encodeURIComponent(uuid)}/file`;
}
