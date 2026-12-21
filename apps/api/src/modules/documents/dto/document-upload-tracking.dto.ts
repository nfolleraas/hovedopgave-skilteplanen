import type {
  DocumentType,
  SignPlanType,
} from '../../../generated/prisma/enums.js';

/** Server-owned upload receipt kept on its application until submission. */
export interface DocumentUploadTrackingDto {
  uuid: string;
  name: string;
  documentType: DocumentType;
  r2ObjectKey: string;
  date: string;
  completed: boolean;
  deleting: boolean;
  saved: boolean;
  cleanupAfter: string | null;
  signPlan: {
    signPlanType: SignPlanType;
    group?: string;
    plan?: string;
  } | null;
}
