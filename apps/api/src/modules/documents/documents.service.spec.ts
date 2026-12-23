import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { createAuthorizationMock } from '../../../test/fixtures/authorization.js';
import { DocumentType } from '../../generated/prisma/enums.js';
import { R2Service } from '../r2/r2.service.js';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
import { parseDocumentUpload } from './document-uploads.validation.js';
import { DocumentsRepository } from './documents.repository.js';
import { DocumentsService } from './documents.service.js';
import { CreateDocumentDto } from './dto/create-document.dto.js';

describe('DocumentsService', /**
 * Registers document service tests with isolated persistence and storage.
 * @returns Nothing after registering the tests
 */ () => {
  let service: DocumentsService;
  let repository: {
    add: ReturnType<typeof vi.fn>;
    getAll: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    getUploads: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
  let r2Service: {
    upload: ReturnType<typeof vi.fn>;
    download: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };

  beforeEach(
    /**
     * Creates the document service with fresh repository and storage mocks.
     * @returns A promise that resolves when the service is ready
     */ async () => {
      repository = {
        add: vi.fn(),
        getAll: vi.fn(),
        get: vi.fn(),
        getUploads: vi.fn(),
        delete: vi.fn(),
      };
      r2Service = { upload: vi.fn(), delete: vi.fn(), download: vi.fn() };

      const module: TestingModule = await Test.createTestingModule({
        providers: [
          {
            provide: AuthorizationService,
            useValue: createAuthorizationMock(),
          },
          DocumentsService,
          { provide: DocumentsRepository, useValue: repository },
          { provide: R2Service, useValue: r2Service },
        ],
      }).compile();

      service = module.get<DocumentsService>(DocumentsService);
    },
  );

  it('should be defined', /**
   * Checks that the testing module provides the document service.
   * @returns Nothing after verifying service creation
   */ () => {
    expect(service).toBeDefined();
  });

  it('strips sign-plan fields from ordinary upload metadata', /**
   * Verifies that ordinary uploads retain only their validated fields.
   * @returns Nothing after verifying the parsed metadata
   */ () => {
    const document = {
      name: 'Photo',
      applicationId: 'draft',
      documentType: DocumentType.Other,
    };
    expect(
      parseDocumentUpload({
        ...document,
        signPlanType: 'invalid-sign-plan-type',
        group: 'Group',
        plan: 'Plan',
      }),
    ).toEqual(document);
  });

  it.each([
    ['PDF', 'application/pdf', 'traffic-plan.pdf', 'pdf'],
    ['JPG', 'image/jpeg', 'traffic-plan.jpg', 'jpg'],
    ['JPEG', 'image/jpeg', 'traffic-plan.jpeg', 'jpeg'],
    ['PNG', 'image/png', 'traffic-plan.png', 'png'],
  ])(
    'creates a non-sign-plan %s document with its application relation',
    /**
     * Checks that supported file formats persist document and application metadata.
     * @param _fileType - The file format named in the test scenario
     * @param mimetype - The uploaded file's media type
     * @param originalname - The uploaded file's original name
     * @param extension - The expected storage key extension
     * @returns A promise that resolves after verifying upload and persistence
     */ async (_fileType, mimetype, originalname, extension) => {
      const dto = new CreateDocumentDto();
      dto.name = 'Traffic plan';
      dto.applicationId = 'APP-123';
      const file = {
        buffer: Buffer.from('document'),
        mimetype,
        originalname,
      } as Express.Multer.File;
      repository.add.mockResolvedValue({ uuid: 'document-1' });
      r2Service.upload.mockResolvedValue({});

      await expect(service.create(dto, file)).resolves.toEqual({
        uuid: 'document-1',
      });
      expect(repository.add).toHaveBeenCalledWith({
        uuid: expect.any(String),
        name: 'Traffic plan',
        documentType: DocumentType.Other,
        url: expect.stringMatching(/^\/api\/documents\/[^/]+\/file$/),
        r2ObjectKey: expect.stringMatching(
          new RegExp(`^applications/APP-123/documents/.*\\.${extension}$`),
        ),
        application: { connect: { caseNumber: 'APP-123' } },
      });
      expect(r2Service.upload).toHaveBeenCalledWith(
        expect.stringMatching(
          new RegExp(`^applications/APP-123/documents/.*\\.${extension}$`),
        ),
        file.buffer,
        file.mimetype,
      );
    },
  );

  it.each([
    ['an unsupported file type', 'text/plain', 'notes.txt'],
    ['a mismatched extension', 'image/png', 'traffic-plan.jpg'],
  ])(
    'rejects %s',
    /**
     * Checks that unsupported or mismatched file formats fail before side effects.
     * @param _scenario - The invalid file scenario
     * @param mimetype - The supplied media type
     * @param originalname - The supplied original file name
     * @returns A promise that resolves after verifying rejection without writes
     */ async (_scenario, mimetype, originalname) => {
      const dto = {
        name: 'Traffic plan',
        applicationId: 'APP-123',
      } as CreateDocumentDto;

      await expect(
        service.create(dto, {
          mimetype,
          originalname,
        } as Express.Multer.File),
      ).rejects.toThrow(
        new BadRequestException('Only PDF, JPG, and PNG files are allowed.'),
      );
      expect(r2Service.upload).not.toHaveBeenCalled();
      expect(repository.add).not.toHaveBeenCalled();
    },
  );

  it('rejects sign plans', /**
   * Checks that sign plans must use the dedicated sign-plan workflow.
   * @returns A promise that resolves after verifying rejection without persistence
   */ async () => {
    const dto = {
      name: 'Sign plan',
      documentType: DocumentType.SignPlan,
      url: 'https://example.com/sign-plan.pdf',
      applicationId: 'APP-123',
    } as CreateDocumentDto;

    await expect(
      service.create(dto, {
        mimetype: 'application/pdf',
        originalname: 'sign-plan.pdf',
      } as Express.Multer.File),
    ).rejects.toThrow(
      new BadRequestException(
        'Sign plans must be created through the sign plans module.',
      ),
    );
    expect(repository.add).not.toHaveBeenCalled();
  });

  it('downloads private objects and uses the storage response media type', /**
   * Checks that private downloads preserve file bytes and the storage media type.
   * @returns A promise that resolves after verifying file content and metadata
   */ async () => {
    repository.get.mockResolvedValue({
      uuid: 'document-1',
      name: 'Traffic plan',
      r2ObjectKey: 'documents/file.pdf',
      url: '/api/documents/document-1/file',
    });
    r2Service.download.mockResolvedValue({
      Body: {
        transformToByteArray: /**
         * Returns deterministic file bytes from the mocked storage response.
         * @returns A promise that resolves with the downloaded fixture bytes
         */ async () => new Uint8Array([1, 2, 3]),
      },
      ContentType: 'application/pdf',
    });

    await expect(service.download('document-1')).resolves.toEqual({
      bytes: new Uint8Array([1, 2, 3]),
      name: 'Traffic plan',
      contentType: 'application/pdf',
    });
    expect(r2Service.download).toHaveBeenCalledWith('documents/file.pdf');
    await expect(service.findOne('document-1')).resolves.toMatchObject({
      url: '/api/documents/document-1/file',
    });
  });

  it('rejects file requests for metadata-only sign plans', /**
   * Verifies that neither download route accesses storage for a demo fixture.
   * @returns A promise that resolves after verifying both routes
   */ async () => {
    repository.get.mockResolvedValue({
      uuid: 'demo-document',
      applicationId: 'demo-case',
      r2ObjectKey: 'seed-placeholder/demo-case/demo-skilteplan.pdf',
    });
    repository.getUploads.mockResolvedValue([]);
    await expect(service.download('demo-document')).rejects.toThrow(
      'This document has no downloadable file.',
    );
    await expect(
      service.downloadUpload('demo-case', 'demo-document'),
    ).rejects.toThrow('This document has no downloadable file.');
    expect(r2Service.download).not.toHaveBeenCalled();
  });

  it('rejects a missing document before accessing storage', /**
   * Checks that a missing document fails before accessing object storage.
   * @returns A promise that resolves after verifying the not-found error
   */ async () => {
    repository.get.mockResolvedValue(null);
    await expect(service.download('missing')).rejects.toThrow('not found');
    expect(r2Service.download).not.toHaveBeenCalled();
  });

  it('delegates application-scoped reads and deletes to the repository', /**
   * Checks that scoped reads and deletion use the document repository.
   * @returns A promise that resolves after verifying repository and storage calls
   */ async () => {
    const documents = [{ uuid: 'document-1' }];
    const document = { uuid: 'document-1', r2ObjectKey: 'documents/file.pdf' };
    repository.getAll.mockResolvedValue(documents);
    repository.get.mockResolvedValue(document);
    repository.delete.mockResolvedValue(document);
    r2Service.delete.mockResolvedValue({});

    await expect(service.findAll(' APP-123 ')).resolves.toBe(documents);
    await expect(service.findOne('document-1')).resolves.toBe(document);
    await expect(service.remove('document-1')).resolves.toBeUndefined();

    expect(repository.getAll).toHaveBeenCalledWith('APP-123');
    expect(repository.get).toHaveBeenCalledWith('document-1');
    expect(repository.delete).toHaveBeenCalledWith('document-1');
    expect(r2Service.delete).toHaveBeenCalledWith('documents/file.pdf');
  });

  it('keeps the document record and surfaces an R2 deletion failure', /**
   * Checks that a failed storage deletion preserves the document record.
   * @returns A promise that resolves after verifying the propagated storage error
   */ async () => {
    const error = new Error('R2 deletion failed');
    const document = {
      uuid: 'document-1',
      r2ObjectKey: 'documents/file.pdf',
    };
    repository.get.mockResolvedValue(document);
    r2Service.delete.mockRejectedValue(error);

    await expect(service.remove('document-1')).rejects.toBe(error);

    expect(r2Service.delete).toHaveBeenCalledWith('documents/file.pdf');
    expect(repository.delete).not.toHaveBeenCalled();
  });

  it('rejects a document list request without an application ID', /**
   * Checks that listing documents requires an application identifier.
   * @returns A promise that resolves after verifying rejection without a query
   */ async () => {
    await expect(service.findAll()).rejects.toThrow(
      new BadRequestException('An application ID is required.'),
    );
    expect(repository.getAll).not.toHaveBeenCalled();
  });
});
