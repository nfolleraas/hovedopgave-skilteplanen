import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type Application,
  Document,
  Prisma,
} from '../../generated/prisma/client.js';
import { ApplicationType, Status } from '../../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { readDocumentUploads } from './document-uploads.validation.js';
import type { DocumentUploadTrackingDto } from './dto/document-upload-tracking.dto.js';

@Injectable()
export class DocumentsRepository {
  /**
   * Initializes the module dependencies.
   * @param prisma - The application-managed database client
   * @returns The initialized class instance
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Persists the supplied document using the selected transaction client.
   * @param document - The metadata and relations for the new document
   * @param transaction - The shared database transaction client
   * @returns The newly persisted document record
   */
  async add(
    document: Prisma.DocumentCreateInput,
    transaction?: Prisma.TransactionClient,
  ): Promise<Document> {
    return await (transaction ?? this.prisma).document.create({
      data: document,
    });
  }

  /**
   * Loads stored documents belonging to the selected application.
   * @param applicationId - The case number that owns the documents
   * @returns The application's documents with their sign plans
   */
  async getAll(applicationId: string): Promise<Document[]> {
    return await this.prisma.document.findMany({
      where: { applicationId },
      include: { signPlan: true },
    });
  }

  /**
   * Loads one stored document and its related details.
   * @param uuid - The unique identifier of the document record
   * @returns The document with its sign plan, or null if not found
   */
  async get(uuid: string): Promise<Document | null> {
    return await this.prisma.document.findUnique({
      where: { uuid },
      include: { signPlan: true },
    });
  }

  /**
   * Deletes the selected document metadata.
   * @param uuid - The unique identifier of the document record
   * @returns The deleted document record
   */
  async delete(uuid: string): Promise<Document> {
    return await this.prisma.document.delete({ where: { uuid } });
  }

  /**
   * Locks an application before mutating receipts or checking saved references.
   * @param transaction - The caller's transaction client
   * @param applicationId - The owning application
   * @returns The locked application or null after deletion
   */
  async lockApplication(
    transaction: Prisma.TransactionClient,
    applicationId: string,
  ): Promise<Application | null> {
    await transaction.$queryRaw`SELECT "caseNumber" FROM "Application" WHERE "caseNumber" = ${applicationId} FOR UPDATE`;
    return transaction.application.findUnique({
      where: { caseNumber: applicationId },
    });
  }

  /**
   * Stores trusted upload receipts using the caller's transaction.
   * @param transaction - The transaction that holds the application lock
   * @param applicationId - The owning application
   * @param uploads - The complete trusted receipt collection
   * @param updatedAt - The previous activity time when writing cleanup metadata
   * @returns A promise that resolves after persistence
   */
  async storeUploads(
    transaction: Prisma.TransactionClient,
    applicationId: string,
    uploads: DocumentUploadTrackingDto[],
    updatedAt?: Date,
  ): Promise<void> {
    await transaction.application.update({
      where: { caseNumber: applicationId },
      data: {
        updatedAt,
        documentUploads: JSON.parse(
          JSON.stringify(uploads),
        ) as Prisma.InputJsonArray,
      },
    });
  }

  /**
   * Tracks ownership before sending any bytes to object storage.
   * @param applicationId - The editable application receiving the upload
   * @param upload - The new incomplete upload receipt
   * @returns A promise that resolves after reservation
   */
  async reserveUpload(
    applicationId: string,
    upload: DocumentUploadTrackingDto,
  ): Promise<void> {
    await this.prisma.$transaction(
      /**
       * Locks the owning draft and records the pending upload.
       * @param transaction - The transaction client for these writes
       * @returns A promise that resolves when the receipt is stored
       */
      async (transaction) => {
        const application = await this.lockApplication(
          transaction,
          applicationId,
        );
        if (!application) throw new NotFoundException('Application not found.');
        if (
          application.status !== Status.Draft ||
          ![
            ApplicationType.RoadUsePermit,
            ApplicationType.RoadUsePermitEvent,
          ].some((type) => type === application.type)
        )
          throw new ConflictException(
            'The application is no longer an editable road-permit draft.',
          );
        await this.storeUploads(transaction, applicationId, [
          ...readDocumentUploads(application.documentUploads),
          upload,
        ]);
      },
    );
  }

  /**
   * Marks completion only after storage acknowledges the upload.
   * @param applicationId - The owning application
   * @param uuid - The reserved receipt ID
   * @returns A promise that resolves after recording completion
   */
  async completeUpload(applicationId: string, uuid: string): Promise<void> {
    await this.prisma.$transaction(
      /**
       * Marks the receipt complete while holding the application lock.
       * @param transaction - The transaction client for these writes
       * @returns A promise that resolves when completion is recorded
       */
      async (transaction) => {
        const application = await this.lockApplication(
          transaction,
          applicationId,
        );
        if (!application) throw new NotFoundException('Application not found.');
        const uploads = readDocumentUploads(application.documentUploads);
        const upload = uploads.find((item) => item.uuid === uuid);
        if (!upload || upload.deleting)
          throw new ConflictException('The upload is no longer available.');
        upload.completed = true;
        await this.storeUploads(transaction, applicationId, uploads);
      },
    );
  }

  /**
   * Looks up receipts without exposing storage metadata to the caller.
   * @param applicationId - The owning application
   * @returns The application's trusted receipts
   */
  async getUploads(
    applicationId: string,
  ): Promise<DocumentUploadTrackingDto[]> {
    const application = await this.prisma.application.findUnique({
      where: { caseNumber: applicationId },
      select: { documentUploads: true },
    });
    return application ? readDocumentUploads(application.documentUploads) : [];
  }

  /**
   * Lists applications with receipt metadata for the independent cleanup job.
   * @returns Applications whose receipts may need cleanup
   */
  listUploadApplications(): Promise<
    Pick<Application, 'caseNumber' | 'documentUploads'>[]
  > {
    return this.prisma.application.findMany({
      select: { caseNumber: true, documentUploads: true },
    });
  }

  /**
   * Claims an orphan under the same application lock used by save and submit.
   * @param applicationId - The object's original application
   * @param uuid - The upload receipt ID
   * @param key - The server-generated storage key
   * @param now - The cleanup deadline comparison time
   * @returns Whether deletion is safe and reserved
   */
  async claimUploadCleanup(
    applicationId: string,
    uuid: string,
    key: string,
    now: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(
      /**
       * Checks attachment and retention before claiming the receipt.
       * @param transaction - The transaction client for these writes
       * @returns Whether the object can be deleted
       */
      async (transaction) => {
        const application = await this.lockApplication(
          transaction,
          applicationId,
        );
        const attached = await transaction.document.findFirst({
          where: { r2ObjectKey: key },
          select: { uuid: true },
        });
        if (attached) return false;
        if (!application) return true;
        const snapshot = application.roadPermitDraft;
        if (
          snapshot &&
          typeof snapshot === 'object' &&
          !Array.isArray(snapshot) &&
          Array.isArray(snapshot.documents) &&
          snapshot.documents.some(
            (item) =>
              item &&
              typeof item === 'object' &&
              !Array.isArray(item) &&
              item.uuid === uuid,
          )
        )
          return false;
        const uploads = readDocumentUploads(application.documentUploads);
        const upload = uploads.find((item) => item.uuid === uuid);
        if (!upload) return true;
        if (
          upload.r2ObjectKey !== key ||
          (!upload.deleting &&
            (!upload.cleanupAfter || new Date(upload.cleanupAfter) > now))
        )
          return false;
        upload.deleting = true;
        await this.storeUploads(
          transaction,
          applicationId,
          uploads,
          application.updatedAt,
        );
        return true;
      },
    );
  }

  /**
   * Removes a tombstone only after object deletion succeeds.
   * @param applicationId - The owning application, if it still exists
   * @param uuid - The successfully deleted upload
   * @returns A promise that resolves after forgetting the receipt
   */
  async forgetUpload(applicationId: string, uuid: string): Promise<void> {
    await this.prisma.$transaction(
      /**
       * Removes the receipt while holding the application lock.
       * @param transaction - The transaction client for these writes
       * @returns A promise that resolves when the receipt has been removed
       */
      async (transaction) => {
        const application = await this.lockApplication(
          transaction,
          applicationId,
        );
        if (application)
          await this.storeUploads(
            transaction,
            applicationId,
            readDocumentUploads(application.documentUploads).filter(
              (upload) => upload.uuid !== uuid,
            ),
            application.updatedAt,
          );
      },
    );
  }
}
