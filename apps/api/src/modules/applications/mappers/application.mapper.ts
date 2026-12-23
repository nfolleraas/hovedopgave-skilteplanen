import type { Status } from '../../../generated/prisma/enums.js';
import type { ApplicationDetailsRecord } from '../applications.repository.js';

/** Everything a caseworker reviews before deciding (UC-008 steps 3–4). */
export type ApplicationDetailsResponse = Omit<
  ApplicationDetailsRecord,
  'municipality' | 'roadUsePermit' | 'documents'
> & {
  municipalityName: string | null;
  permit: {
    startDate: string;
    endDate: string;
    usage: string;
    usageDescription: string | null;
    materials: NonNullable<
      ApplicationDetailsRecord['roadUsePermit']
    >['materials'];
  } | null;
  documents: (Omit<ApplicationDetailsRecord['documents'][number], 'date'> & {
    date: string;
  })[];
};

/** The result of approving or rejecting an application. */
export interface ApplicationDecisionResponse {
  caseNumber: string;
  status: Status;
}

/**
 * Maps a detail record to the review response, with dates as ISO strings.
 * @param record - The application details from the repository
 * @returns The review response
 */
export function toApplicationDetailsResponse(
  record: ApplicationDetailsRecord,
): ApplicationDetailsResponse {
  const { municipality, roadUsePermit, documents, ...application } = record;

  return {
    ...application,
    municipalityName: municipality?.name ?? null,
    permit: roadUsePermit && {
      startDate: roadUsePermit.startDate.toISOString(),
      endDate: roadUsePermit.endDate.toISOString(),
      usage: roadUsePermit.usage,
      usageDescription: roadUsePermit.usageDescription,
      materials: roadUsePermit.materials,
    },
    documents: documents.map((document) => ({
      ...document,
      date: document.date.toISOString(),
    })),
  };
}
