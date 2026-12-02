import type { DocumentType } from '../../../generated/prisma/enums.js';

/** Display metadata is saved for restoration; only the UUID authorizes attachment. */
export interface DocumentDraftReferenceDto {
  uuid: string;
  name: string;
  documentType: DocumentType;
  url: string;
  date: string;
  applicationId: string;
}
