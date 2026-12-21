import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiExtraModels,
  getSchemaPath,
} from '@nestjs/swagger';
import type { Document } from '../../generated/prisma/client.js';
import { DocumentsService } from './documents.service.js';
import { CreateDocumentDto } from './dto/create-document.dto.js';
import type { DocumentDraftReferenceDto } from './dto/document-draft-reference.dto.js';

@ApiExtraModels(CreateDocumentDto)
@Controller('documents')
export class DocumentsController {
  /**
   * Connects document metadata and private file operations to the HTTP routes.
   * @param documentsService - The document workflow service
   * @returns The document controller
   */
  constructor(private readonly documentsService: DocumentsService) {}

  /**
   * Receives a bounded document for staging without creating a Document record.
   * @param input - Multipart document or sign-plan metadata
   * @param file - The uploaded PDF or image
   * @returns The completed private upload reference
   */
  @Post('uploads')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    }),
  )
  upload(
    @Body() input: unknown,
    @UploadedFile() file: Express.Multer.File,
  ): Promise<DocumentDraftReferenceDto> {
    // TODO(auth): Require login and permission to upload to the application identified by input.
    return this.documentsService.upload(input, file);
  }

  /**
   * Proxies a private object after verifying that it belongs to the requested application.
   * @param uuid - The upload or submitted document identifier
   * @param applicationId - The owning application scope
   * @returns The private document response
   */
  @Get('uploads/:uuid/file')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async downloadUpload(
    @Param('uuid') uuid: string,
    @Query('applicationId') applicationId: string,
  ): Promise<StreamableFile> {
    // TODO(auth): Require login and permission to view documents for applicationId.
    const file = await this.documentsService.downloadUpload(
      applicationId,
      uuid,
    );
    return new StreamableFile(file.bytes, {
      type: file.contentType,
      disposition: `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    });
  }

  /**
   * Accepts an uploaded document and creates its metadata record.
   * @param file - The uploaded document file
   * @param createDocumentDto - The document metadata supplied by the client
   * @returns The newly created document
   */
  @Post()
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      allOf: [
        { $ref: getSchemaPath(CreateDocumentDto) },
        {
          type: 'object',
          required: ['file'],
          properties: {
            file: {
              type: 'string',
              format: 'binary',
            },
          },
        },
      ],
    },
  })
  @UseInterceptors(FileInterceptor('file'))
  async create(
    @UploadedFile() file: Express.Multer.File,
    @Body() createDocumentDto: CreateDocumentDto,
  ): Promise<Document> {
    // TODO(auth): Require login and permission to add documents to createDocumentDto.applicationId.
    return await this.documentsService.create(createDocumentDto, file);
  }

  /**
   * Lists the documents belonging to one application.
   * @param applicationId - The application whose documents should be returned
   * @returns The application's stored documents
   */
  @Get()
  async findAll(
    @Query('applicationId') applicationId?: string,
  ): Promise<Document[]> {
    // TODO(auth): Require login and permission to view documents for applicationId.
    return await this.documentsService.findAll(applicationId);
  }

  /**
   * Retrieves a document by its unique identifier.
   * @param uuid - The document identifier
   * @returns The matching document
   */
  @Get(':uuid')
  async findOne(@Param('uuid') uuid: string): Promise<Document> {
    // TODO(auth): Require login and permission to view the application owning this document UUID.
    return await this.documentsService.findOne(uuid);
  }

  /**
   * Returns a stored document through the API instead of a public object URL.
   * @param uuid - The persisted document identifier
   * @returns The private file response
   */
  @Get(':uuid/file')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async download(@Param('uuid') uuid: string): Promise<StreamableFile> {
    // TODO(auth): Require login and permission to download from the application owning this UUID.
    const file = await this.documentsService.download(uuid);
    return new StreamableFile(file.bytes, {
      type: file.contentType,
      disposition: `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    });
  }

  /**
   * Removes a document and its associated object from storage.
   * @param uuid - The document identifier
   * @returns A promise that resolves when the document has been removed
   */
  @Delete(':uuid')
  async remove(@Param('uuid') uuid: string): Promise<void> {
    // TODO(auth): Require login and permission to delete from the application owning this UUID.
    return await this.documentsService.remove(uuid);
  }
}
