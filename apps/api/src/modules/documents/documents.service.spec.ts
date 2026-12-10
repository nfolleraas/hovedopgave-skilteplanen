import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { createAuthorizationMock } from '../../../test/fixtures/authorization.js';
import { DocumentType } from '../../generated/prisma/enums.js';
import { R2Service } from '../r2/r2.service.js';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
import { DocumentsRepository } from './documents.repository.js';
import { DocumentsService } from './documents.service.js';
import { CreateDocumentDto } from './dto/create-document.dto.js';

describe('DocumentsService', () => {
  const originalPublicUrl = process.env.PUBLIC_URL;
  let service: DocumentsService;
  let repository: {
    add: ReturnType<typeof vi.fn>;
    getAll: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
  let r2Service: {
    upload: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    process.env.PUBLIC_URL = 'https://documents.example.com/';
    repository = {
      add: vi.fn(),
      getAll: vi.fn(),
      get: vi.fn(),
      delete: vi.fn(),
    };
    r2Service = { upload: vi.fn(), delete: vi.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        { provide: AuthorizationService, useValue: createAuthorizationMock() },
        DocumentsService,
        { provide: DocumentsRepository, useValue: repository },
        { provide: R2Service, useValue: r2Service },
      ],
    }).compile();

    service = module.get<DocumentsService>(DocumentsService);
  });

  afterAll(() => {
    if (originalPublicUrl === undefined) {
      delete process.env.PUBLIC_URL;
      return;
    }

    process.env.PUBLIC_URL = originalPublicUrl;
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it.each([
    ['PDF', 'application/pdf', 'traffic-plan.pdf', 'pdf'],
    ['JPG', 'image/jpeg', 'traffic-plan.jpg', 'jpg'],
    ['JPEG', 'image/jpeg', 'traffic-plan.jpeg', 'jpeg'],
    ['PNG', 'image/png', 'traffic-plan.png', 'png'],
  ])(
    'creates a non-sign-plan %s document with its application relation',
    async (_fileType, mimetype, originalname, extension) => {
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
        name: 'Traffic plan',
        documentType: DocumentType.Other,
        url: expect.stringMatching(
          /^https:\/\/documents\.example\.com\/applications\/APP-123\/documents\//,
        ),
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
  ])('rejects %s', async (_scenario, mimetype, originalname) => {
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
  });

  it('rejects sign plans', async () => {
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

  it.each([undefined, 'not-a-url', 'ftp://documents.example.com'])(
    'rejects invalid PUBLIC_URL configuration before uploading: %s',
    async (publicUrl) => {
      if (publicUrl === undefined) {
        delete process.env.PUBLIC_URL;
      } else {
        process.env.PUBLIC_URL = publicUrl;
      }
      const dto = {
        name: 'Traffic plan',
        applicationId: 'APP-123',
      } as CreateDocumentDto;

      await expect(
        service.create(dto, {
          buffer: Buffer.from('document'),
          mimetype: 'application/pdf',
          originalname: 'traffic-plan.pdf',
        } as Express.Multer.File),
      ).rejects.toThrow(/PUBLIC_URL/);
      expect(r2Service.upload).not.toHaveBeenCalled();
      expect(repository.add).not.toHaveBeenCalled();
    },
  );

  it('delegates application-scoped reads and deletes to the repository', async () => {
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

  it('keeps the document record and surfaces an R2 deletion failure', async () => {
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

  it('rejects a document list request without an application ID', async () => {
    await expect(service.findAll()).rejects.toThrow(
      new BadRequestException('An application ID is required.'),
    );
    expect(repository.getAll).not.toHaveBeenCalled();
  });
});
