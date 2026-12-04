import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Document } from '../../generated/prisma/client.js';
import { DocumentType } from '../../generated/prisma/enums.js';
import { getAllowedDocumentFileExtension } from '../../utils/allowed-document-file-extensions.js';
import { R2Service } from '../r2/r2.service.js';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
import { DocumentsRepository } from './documents.repository.js';
import { CreateDocumentDto } from './dto/create-document.dto.js';
import { mapCreateDocument } from './mappers/document.mapper.js';

@Injectable()
export class DocumentsService {
  /**
   * Creates the domain service with current-request authorization.
   * @param authorization - The authorization dependency for authorized resource operations.
   * @param documentsRepository - The documentsRepository dependency for authorized resource operations.
   * @param r2Service - The r2Service dependency for authorized resource operations.
   * @returns The domain service.
   */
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

    const publicUrl = this.getPublicUrl();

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

    const key = `applications/${dto.applicationId}/documents/${randomUUID()}.${extension}`;

    try {
      await this.r2Service.upload(key, file.buffer, file.mimetype);
    } catch (error) {
      console.error('R2 upload failed: ', error);
      throw error;
    }

    const url = `${publicUrl}/${key}`;

    const mappedCreateDocument = mapCreateDocument(dto, url, key);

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

    await this.r2Service.delete(document.r2ObjectKey);
    await this.documentsRepository.delete(uuid);
  }

  /**
   * Validates and normalizes the configured public object URL.
   * @returns The public URL without trailing slashes
   */
  private getPublicUrl(): string {
    const configuredPublicUrl = process.env.PUBLIC_URL?.trim();
    if (!configuredPublicUrl) {
      throw new Error('PUBLIC_URL must be configured.');
    }

    let publicUrl: URL;
    try {
      publicUrl = new URL(configuredPublicUrl);
    } catch (error) {
      throw new Error('PUBLIC_URL must be a valid HTTP or HTTPS URL.', {
        cause: error,
      });
    }

    if (publicUrl.protocol !== 'http:' && publicUrl.protocol !== 'https:') {
      throw new Error('PUBLIC_URL must be a valid HTTP or HTTPS URL.');
    }

    return configuredPublicUrl.replace(/\/+$/, '');
  }
}
