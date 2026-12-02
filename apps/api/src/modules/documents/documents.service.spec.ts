import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DocumentType } from '../../generated/prisma/enums.js';
import { R2Service } from '../r2/r2.service.js';
import { DocumentsRepository } from './documents.repository.js';
import { DocumentsService } from './documents.service.js';
import { CreateDocumentDto } from './dto/create-document.dto.js';

describe('DocumentsService', () => {
  let service: DocumentsService;
  let repository: {
    add: ReturnType<typeof vi.fn>;
    getAll: ReturnType<typeof vi.fn>;
    get: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };
  let r2Service: {
    upload: ReturnType<typeof vi.fn>;
    download: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    repository = {
      add: vi.fn(),
      getAll: vi.fn(),
      get: vi.fn(),
      delete: vi.fn(),
    };
    r2Service = { upload: vi.fn(), delete: vi.fn(), download: vi.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DocumentsService,
        { provide: DocumentsRepository, useValue: repository },
        { provide: R2Service, useValue: r2Service },
      ],
    }).compile();

    service = module.get<DocumentsService>(DocumentsService);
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

  it('downloads private objects and uses the storage response media type', async () => {
    repository.get.mockResolvedValue({
      uuid: 'document-1',
      name: 'Traffic plan',
      r2ObjectKey: 'documents/file.pdf',
      url: '/api/documents/document-1/file',
    });
    r2Service.download.mockResolvedValue({
      Body: { transformToByteArray: async () => new Uint8Array([1, 2, 3]) },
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

  it('rejects a missing document before accessing storage', async () => {
    repository.get.mockResolvedValue(null);
    await expect(service.download('missing')).rejects.toThrow('not found');
    expect(r2Service.download).not.toHaveBeenCalled();
  });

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
