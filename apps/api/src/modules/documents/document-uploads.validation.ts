import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { Prisma } from '../../generated/prisma/client.js';
import { DocumentType } from '../../generated/prisma/enums.js';
import { CreateSignPlanDto } from '../sign-plans/dto/create-sign-plan.dto.js';
import { CreateDocumentDto } from './dto/create-document.dto.js';
import type { DocumentDraftReferenceDto } from './dto/document-draft-reference.dto.js';
import type { DocumentUploadTrackingDto } from './dto/document-upload-tracking.dto.js';

export const documentRetentionMs = 7 * 24 * 60 * 60 * 1000;

/**
 * Validates upload metadata using the owning document or sign-plan DTO.
 * @param input - Untrusted multipart metadata
 * @returns Validated upload metadata
 */
export function parseDocumentUpload(
  input: unknown,
): CreateDocumentDto | CreateSignPlanDto {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    throw new BadRequestException('Upload metadata must be an object.');
  const dto =
    'documentType' in input && input.documentType === DocumentType.SignPlan
      ? plainToInstance(CreateSignPlanDto, input)
      : plainToInstance(CreateDocumentDto, input);
  if (validateSync(dto, { whitelist: true }).length)
    throw new BadRequestException('Document or sign-plan metadata is invalid.');
  return dto;
}

/**
 * Validates the reference structure without trusting client storage keys or URLs.
 * @param value - Untrusted document references
 * @returns Nothing when references are structurally valid
 */
export function validateDraftDocuments(
  value: unknown,
): asserts value is DocumentDraftReferenceDto[] {
  if (!Array.isArray(value))
    throw new BadRequestException('documents must be an array.');
  const ids = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item))
      throw new BadRequestException('documents must contain objects.');
    for (const field of ['uuid', 'name', 'url', 'date', 'applicationId']) {
      if (typeof item[field] !== 'string')
        throw new BadRequestException(`documents.${field} must be a string.`);
    }
    if (
      !item.uuid.trim() ||
      ids.has(item.uuid) ||
      !Object.hasOwn(DocumentType, item.documentType)
    )
      throw new BadRequestException(
        'Document references must have unique IDs and supported types.',
      );
    ids.add(item.uuid);
  }
}

/**
 * Reads trusted receipts and fails visibly if persisted internal metadata is broken.
 * @param value - The application's server-owned receipt JSON
 * @returns The stored upload receipts
 */
export function readDocumentUploads(
  value: Prisma.JsonValue | null,
): DocumentUploadTrackingDto[] {
  if (value === null) return [];
  if (!Array.isArray(value))
    throw new Error('Application upload receipts must be an array.');
  return value.map((item) => {
    if (
      !item ||
      typeof item !== 'object' ||
      Array.isArray(item) ||
      typeof item.uuid !== 'string' ||
      typeof item.r2ObjectKey !== 'string' ||
      typeof item.completed !== 'boolean'
    )
      throw new Error('Application upload receipt is corrupt.');
    return item as unknown as DocumentUploadTrackingDto;
  });
}
