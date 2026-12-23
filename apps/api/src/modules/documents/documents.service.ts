import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Document, Prisma } from '../../generated/prisma/client.js';
import { DocumentType } from '../../generated/prisma/enums.js';
import { getAllowedDocumentFileExtension } from '../../utils/allowed-document-file-extensions.js';
import { R2Service } from '../r2/r2.service.js';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
import { CreateSignPlanDto } from '../sign-plans/dto/create-sign-plan.dto.js';
import {
  documentFileUrl,
  metadataOnlyDocumentKeyPrefix,
} from './document-file-url.js';
import {
  documentRetentionMs,
  parseDocumentUpload,
  readDocumentUploads,
} from './document-uploads.validation.js';
import { DocumentsRepository } from './documents.repository.js';
import { CreateDocumentDto } from './dto/create-document.dto.js';
import type { DocumentDraftReferenceDto } from './dto/document-draft-reference.dto.js';
import type { DocumentUploadTrackingDto } from './dto/document-upload-tracking.dto.js';
import { mapCreateDocument } from './mappers/document.mapper.js';

@Injectable()
export class DocumentsService {
  constructor(
    private readonly authorization: AuthorizationService,
    private readonly documentsRepository: DocumentsRepository,
    private readonly r2Service: R2Service,
  ) {}

  /**
   * Validates and uploads a document before persisting its metadata.
   * @param dto - The metadata for the document
   * @param file - The uploaded document file
   * @returns The newly created document
   */
  async create(
    dto: CreateDocumentDto,
    file: Express.Multer.File,
  ): Promise<Document> {
    await this.authorization.requireApplication(dto.applicationId);
    if (!file) throw new BadRequestException('A document file is required.');

    const extension = getAllowedDocumentFileExtension(
      file.originalname,
      file.mimetype,
    );

    if (!extension) {
      throw new BadRequestException(
        'Only PDF, JPG, and PNG files are allowed.',
      );
    }

    const documentType = dto.documentType ?? DocumentType.Other;
    if (documentType === DocumentType.SignPlan) {
      throw new BadRequestException(
        'Sign plans must be created through the sign plans module.',
      );
    }

    const uuid = randomUUID();
    const key = `applications/${dto.applicationId}/documents/${uuid}.${extension}`;

    try {
      await this.r2Service.upload(key, file.buffer, file.mimetype);
    } catch (error) {
      console.error('R2 upload failed: ', error);
      throw error;
    }

    const url = documentFileUrl(uuid);

    const mappedCreateDocument = {
      ...mapCreateDocument(dto, url, key),
      uuid,
    };

    try {
      return await this.documentsRepository.add(mappedCreateDocument);
    } catch (error) {
      try {
        await this.r2Service.delete(key);
      } catch (error) {
        console.error(
          'Failed to delete document from R2 after unsuccessfully trying to create a document.\n\n',
          error,
        );
        throw error;
      }
      console.error(
        'Failed to insert the document in the database. The R2 document has been deleted.\n\n',
        error,
      );
      throw error;
    }
  }

  /**
   * Retrieves the document records belonging to one application.
   * @param applicationId - The application whose documents should be returned
   * @returns The application's stored documents
   */
  async findAll(applicationId?: string): Promise<Document[]> {
    const normalizedApplicationId = applicationId?.trim();
    if (!normalizedApplicationId) {
      throw new BadRequestException('An application ID is required.');
    }

    await this.authorization.requireApplication(normalizedApplicationId);
    return await this.documentsRepository.getAll(normalizedApplicationId);
  }

  /**
   * Retrieves a document by its unique identifier and validates its existence before returning.
   * @param uuid - The document identifier
   * @returns The matching document
   */
  async findOne(uuid: string): Promise<Document> {
    await this.authorization.requireDocument(uuid);
    const document = await this.documentsRepository.get(uuid);

    if (!document) {
      throw new NotFoundException(`Document ${uuid} not found.`);
    }

    return document;
  }

  /**
   * Deletes a stored object before removing its retryable database record.
   * @param uuid - The document identifier
   * @returns A promise that resolves when the document has been removed
   */
  async remove(uuid: string): Promise<void> {
    const document = await this.findOne(uuid);

    if (!document.r2ObjectKey.startsWith(metadataOnlyDocumentKeyPrefix)) {
      await this.r2Service.delete(document.r2ObjectKey);
    }
    await this.documentsRepository.delete(uuid);
  }

  /**
   * Downloads a persisted document from private storage.
   * @param uuid - The persisted document identifier
   * @returns The stored bytes and response metadata
   */
  async download(
    uuid: string,
  ): Promise<{ bytes: Uint8Array; name: string; contentType: string }> {
    const document = await this.findOne(uuid);
    if (document.r2ObjectKey.startsWith(metadataOnlyDocumentKeyPrefix))
      throw new NotFoundException('This document has no downloadable file.');
    const result = await this.r2Service.download(document.r2ObjectKey);
    if (!result.Body)
      throw new Error('Document storage returned no file body.');
    return {
      bytes: await result.Body.transformToByteArray(),
      name: document.name,
      contentType: result.ContentType ?? 'application/octet-stream',
    };
  }

  /**
   * Requires the shared private bucket used by all application documents.
   * @returns The configured private upload bucket name
   */
  private bucket(): string {
    const bucket = process.env.R2_BUCKET_NAME?.trim();
    if (!bucket)
      throw new Error(
        'R2_BUCKET_NAME must identify the private bucket for all application documents.',
      );
    return bucket;
  }

  /**
   * Exposes display metadata and an application-scoped preview URL for a receipt.
   * @param applicationId - The owning application
   * @param upload - The server-owned upload receipt
   * @returns Document metadata suitable for the existing document UI
   */
  private display(
    applicationId: string,
    upload: DocumentUploadTrackingDto,
  ): DocumentDraftReferenceDto {
    return {
      uuid: upload.uuid,
      name: upload.name,
      documentType: upload.documentType,
      date: upload.date,
      applicationId,
      url: upload.r2ObjectKey.startsWith(metadataOnlyDocumentKeyPrefix)
        ? ''
        : `/api/documents/uploads/${upload.uuid}/file?applicationId=${encodeURIComponent(applicationId)}`,
    };
  }

  /**
   * Uploads bytes privately while deferring Document and SignPlan records until submission.
   * @param input - Untrusted document or sign-plan metadata
   * @param file - The selected PDF or image
   * @returns The completed upload reference and display metadata
   */
  async upload(
    input: unknown,
    file: Express.Multer.File,
  ): Promise<DocumentDraftReferenceDto> {
    const dto = parseDocumentUpload(input);
    await this.authorization.requireApplication(dto.applicationId);
    if (!file?.buffer?.length)
      throw new BadRequestException('A document file is required.');
    const extension = getAllowedDocumentFileExtension(
      file.originalname,
      file.mimetype,
    );
    if (!extension)
      throw new BadRequestException(
        'Only PDF, JPG, and PNG files are allowed.',
      );
    const bucket = this.bucket();
    const uuid = randomUUID();
    const upload: DocumentUploadTrackingDto = {
      uuid,
      name: dto.name.trim(),
      documentType: dto.documentType,
      r2ObjectKey: `pending-documents/${encodeURIComponent(dto.applicationId)}/${uuid}.${extension}`,
      date: new Date().toISOString(),
      completed: false,
      deleting: false,
      saved: false,
      cleanupAfter: new Date(Date.now() + documentRetentionMs).toISOString(),
      signPlan:
        dto instanceof CreateSignPlanDto
          ? { signPlanType: dto.signPlanType, group: dto.group, plan: dto.plan }
          : null,
    };
    await this.documentsRepository.reserveUpload(dto.applicationId, upload);
    // Completion is acknowledged only after R2 succeeds; failed writes remain cleanup candidates.
    await this.r2Service.upload(
      upload.r2ObjectKey,
      file.buffer,
      file.mimetype,
      bucket,
    );
    await this.documentsRepository.completeUpload(dto.applicationId, uuid);
    return this.display(dto.applicationId, upload);
  }

  /**
   * Resolves references against trusted ownership and completion metadata under the application lock.
   * @param transaction - The caller's application transaction
   * @param applicationId - The owning application
   * @param references - The current draft's document references
   * @returns The stored receipt collection and selected completed receipts
   */
  private async resolve(
    transaction: Prisma.TransactionClient,
    applicationId: string,
    references: DocumentDraftReferenceDto[],
  ): Promise<{
    uploads: DocumentUploadTrackingDto[];
    selected: DocumentUploadTrackingDto[];
  }> {
    const application = await this.documentsRepository.lockApplication(
      transaction,
      applicationId,
    );
    if (!application) throw new NotFoundException('Application not found.');
    const uploads = readDocumentUploads(application.documentUploads);
    const selected = references.map((reference) => {
      const upload = uploads.find((item) => item.uuid === reference.uuid);
      if (
        !upload?.completed ||
        upload.deleting ||
        reference.applicationId !== applicationId ||
        reference.documentType !== upload.documentType
      )
        throw new BadRequestException(
          'A document upload is incomplete, unavailable, or belongs to another application.',
        );
      return upload;
    });
    return { uploads, selected };
  }

  /**
   * Protects saved references and starts a fresh grace period for files removed from a saved draft.
   * @param transaction - The draft-saving transaction
   * @param applicationId - The owning application
   * @param references - The complete new document selection
   * @returns Canonical display metadata for the saved references
   */
  async saveDraft(
    transaction: Prisma.TransactionClient,
    applicationId: string,
    references: DocumentDraftReferenceDto[],
  ): Promise<DocumentDraftReferenceDto[]> {
    const { uploads, selected } = await this.resolve(
      transaction,
      applicationId,
      references,
    );
    const ids = new Set(selected.map((upload) => upload.uuid));
    for (const upload of uploads) {
      if (ids.has(upload.uuid)) {
        upload.saved = true;
        upload.cleanupAfter = null;
      } else if (upload.saved) {
        upload.saved = false;
        upload.cleanupAfter = new Date(
          Date.now() + documentRetentionMs,
        ).toISOString();
      }
    }
    await this.documentsRepository.storeUploads(
      transaction,
      applicationId,
      uploads,
    );
    return selected.map((upload) => this.display(applicationId, upload));
  }

  /**
   * Attaches selected documents and starts retention for omitted saved uploads.
   * @param transaction - The submission transaction client
   * @param applicationId - The application being submitted
   * @param references - The current upload references to attach
   * @returns A promise that resolves after all document records have been created
   */
  async attach(
    transaction: Prisma.TransactionClient,
    applicationId: string,
    references: DocumentDraftReferenceDto[],
  ): Promise<void> {
    const { uploads, selected } = await this.resolve(
      transaction,
      applicationId,
      references,
    );
    if (
      !selected.some((upload) => upload.documentType === DocumentType.SignPlan)
    )
      throw new BadRequestException(
        'At least one completed sign plan is required.',
      );
    for (const upload of selected) {
      await this.documentsRepository.add(
        {
          uuid: upload.uuid,
          name: upload.name,
          documentType: upload.documentType,
          url: this.display(applicationId, upload).url,
          r2ObjectKey: upload.r2ObjectKey,
          date: new Date(upload.date),
          application: { connect: { caseNumber: applicationId } },
          ...(upload.documentType === DocumentType.SignPlan && upload.signPlan
            ? { signPlan: { create: upload.signPlan } }
            : {}),
        },
        transaction,
      );
    }
    const attached = new Set(selected.map((upload) => upload.uuid));
    const remaining = uploads.filter((upload) => !attached.has(upload.uuid));
    const cleanupAfter = new Date(
      Date.now() + documentRetentionMs,
    ).toISOString();
    for (const upload of remaining) {
      if (upload.saved) {
        upload.saved = false;
        upload.cleanupAfter = cleanupAfter;
      }
    }
    await this.documentsRepository.storeUploads(
      transaction,
      applicationId,
      remaining,
    );
  }

  /**
   * Streams a completed private upload or submitted document after checking application ownership.
   * @param applicationId - The application scope supplied by the caller
   * @param uuid - The upload or document identifier
   * @returns The bytes and safe response metadata
   */
  async downloadUpload(
    applicationId: string,
    uuid: string,
  ): Promise<{ bytes: Uint8Array; name: string; contentType: string }> {
    if (!applicationId?.trim() || !uuid?.trim())
      throw new BadRequestException(
        'An application and upload ID are required.',
      );
    await this.authorization.requireApplication(applicationId);
    const staged = (
      await this.documentsRepository.getUploads(applicationId)
    ).find(
      (upload) => upload.uuid === uuid && upload.completed && !upload.deleting,
    );
    const document = staged ? null : await this.documentsRepository.get(uuid);
    if (!staged && (!document || document.applicationId !== applicationId))
      throw new NotFoundException('Document not found.');
    const source = staged ?? document;
    if (!source) throw new NotFoundException('Document not found.');
    if (source.r2ObjectKey.startsWith(metadataOnlyDocumentKeyPrefix))
      throw new NotFoundException('This document has no downloadable file.');
    const result = await this.r2Service.download(
      source.r2ObjectKey,
      this.bucket(),
    );
    if (!result.Body)
      throw new Error('Document storage returned no file body.');
    return {
      bytes: await result.Body.transformToByteArray(),
      name: source.name,
      contentType: result.ContentType ?? 'application/octet-stream',
    };
  }

  /**
   * Deletes a claimed orphan and keeps its receipt retryable when R2 deletion fails.
   * @param applicationId - The original owning application
   * @param upload - The upload identity and private object location
   * @param now - The cleanup comparison time
   * @returns A promise that resolves after deleting or retaining the object
   */
  private async discard(
    applicationId: string,
    upload: Pick<DocumentUploadTrackingDto, 'uuid' | 'r2ObjectKey'>,
    now: Date,
  ): Promise<void> {
    if (
      !(await this.documentsRepository.claimUploadCleanup(
        applicationId,
        upload.uuid,
        upload.r2ObjectKey,
        now,
      ))
    )
      return;
    if (!upload.r2ObjectKey.startsWith(metadataOnlyDocumentKeyPrefix)) {
      await this.r2Service.delete(upload.r2ObjectKey, this.bucket());
    }
    await this.documentsRepository.forgetUpload(applicationId, upload.uuid);
  }

  /**
   * Cleans expired receipts and old storage objects whose owning application has been deleted.
   * @returns A promise that resolves after a complete cleanup pass
   */
  async cleanup(): Promise<void> {
    const now = new Date();
    for (const application of await this.documentsRepository.listUploadApplications()) {
      for (const upload of readDocumentUploads(application.documentUploads)) {
        if (
          upload.deleting ||
          (upload.cleanupAfter && new Date(upload.cleanupAfter) <= now)
        )
          await this.discard(application.caseNumber, upload, now);
      }
    }
    const bucket = this.bucket();
    let token: string | undefined;
    do {
      const page = await this.r2Service.list(
        'pending-documents/',
        token,
        bucket,
      );
      for (const object of page.Contents ?? []) {
        const match = object.Key?.match(
          /^pending-documents\/([^/]+)\/([\da-f-]+)\.(?:pdf|jpe?g|png)$/i,
        );
        if (
          !match ||
          !object.Key ||
          !object.LastModified ||
          object.LastModified.getTime() + documentRetentionMs > now.getTime()
        )
          continue;
        await this.discard(
          decodeURIComponent(match[1]),
          { uuid: match[2], r2ObjectKey: object.Key },
          now,
        );
      }
      token = page.NextContinuationToken;
      if (page.IsTruncated && !token)
        throw new Error(
          'Storage returned a truncated upload listing without a continuation token.',
        );
    } while (token);
  }
}
