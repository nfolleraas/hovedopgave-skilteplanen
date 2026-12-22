import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createAuthenticatedApplicant } from '../../../test/fixtures/authenticated-applicant.js';
import { AppModule } from '../../app.module.js';
import { createApiValidationPipe } from '../../common/api-validation.pipe.js';
import { ApplicationType, DocumentType } from '../../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { R2Service } from '../r2/r2.service.js';

// This suite writes to PostgreSQL. Use a disposable database with migrations applied.
const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('Documents API (PostgreSQL)', () => {
  const applicationId = `TEST-DOCUMENTS-${randomUUID()}`;
  const fileContents = Buffer.from('document contents');
  const r2Service = {
    delete: vi.fn(),
    upload: vi.fn(),
    download: vi.fn(),
  };
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let authenticated: Awaited<ReturnType<typeof createAuthenticatedApplicant>>;

  beforeAll(async () => {
    const fixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(R2Service)
      .useValue(r2Service)
      .compile();
    app = fixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(createApiValidationPipe());
    await app.init();
    prisma = fixture.get(PrismaService);
    authenticated = await createAuthenticatedApplicant(app);
    await prisma.application.create({
      data: {
        applicantId: authenticated.applicantId,
        applicantReference: 'DOCUMENTS-API-TEST',
        caseNumber: applicationId,
        title: 'Documents API test application',
        type: ApplicationType.RoadUsePermit,
      },
    });
  }, 30_000);

  beforeEach(() => {
    vi.clearAllMocks();
    r2Service.download.mockResolvedValue({
      Body: { transformToByteArray: async () => fileContents },
      ContentType: 'application/pdf',
    });
    r2Service.delete.mockResolvedValue({});
    r2Service.upload.mockResolvedValue({});
  });

  afterAll(async () => {
    await prisma?.application.deleteMany({
      where: { caseNumber: applicationId },
    });
    await authenticated?.cleanup();
    await app?.close();
    vi.unstubAllEnvs();
  }, 30_000);

  it('creates, lists, reads, and deletes a document', async () => {
    const { body: createdDocument } = await request(app.getHttpServer())
      .post('/api/documents')
      .set('Cookie', authenticated.cookie)
      .field('applicationId', applicationId)
      .field('documentType', DocumentType.Other)
      .field('name', 'Traffic plan')
      .attach('file', fileContents, {
        contentType: 'application/pdf',
        filename: 'traffic-plan.pdf',
      })
      .expect(201);

    expect(createdDocument).toMatchObject({
      applicationId,
      documentType: DocumentType.Other,
      name: 'Traffic plan',
      r2ObjectKey: expect.stringMatching(
        new RegExp(`^applications/${applicationId}/documents/.+\\.pdf$`),
      ),
      uuid: expect.any(String),
    });
    expect(r2Service.upload).toHaveBeenCalledExactlyOnceWith(
      createdDocument.r2ObjectKey,
      fileContents,
      'application/pdf',
    );

    const { body: documents } = await request(app.getHttpServer())
      .get('/api/documents')
      .set('Cookie', authenticated.cookie)
      .query({ applicationId })
      .expect(200);
    expect(documents).toEqual([
      expect.objectContaining({
        signPlan: null,
        uuid: createdDocument.uuid,
      }),
    ]);

    await request(app.getHttpServer())
      .get(`/api/documents/${createdDocument.uuid}`)
      .set('Cookie', authenticated.cookie)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          signPlan: null,
          uuid: createdDocument.uuid,
        });
      });

    expect(createdDocument.url).toBe(
      `/api/documents/${createdDocument.uuid}/file`,
    );
    await request(app.getHttpServer())
      .get(createdDocument.url)
      .set('Cookie', authenticated.cookie)
      .expect(200)
      .expect('Content-Type', /application\/pdf/)
      .expect(({ body }) => {
        expect(Buffer.from(body)).toEqual(fileContents);
      });
    expect(r2Service.download).toHaveBeenCalledWith(
      createdDocument.r2ObjectKey,
    );

    await request(app.getHttpServer())
      .delete(`/api/documents/${createdDocument.uuid}`)
      .set('Cookie', authenticated.cookie)
      .expect(200);
    expect(r2Service.delete).toHaveBeenCalledExactlyOnceWith(
      createdDocument.r2ObjectKey,
    );
    await expect(
      prisma.document.findUnique({
        where: { uuid: createdDocument.uuid },
      }),
    ).resolves.toBeNull();
  });

  it('rejects listing documents without an application ID', async () => {
    await request(app.getHttpServer())
      .get('/api/documents')
      .set('Cookie', authenticated.cookie)
      .expect(400)
      .expect(({ body }) => {
        expect(body.message).toBe('An application ID is required.');
      });
  });

  it('rejects a document upload without a file', async () => {
    await request(app.getHttpServer())
      .post('/api/documents')
      .set('Cookie', authenticated.cookie)
      .field('applicationId', applicationId)
      .field('documentType', DocumentType.Other)
      .field('name', 'Traffic plan')
      .expect(400)
      .expect(({ body }) => {
        expect(body.message).toBe('A document file is required.');
      });
    expect(r2Service.upload).not.toHaveBeenCalled();
  });

  it('rejects sign plans sent through the documents endpoint', async () => {
    await request(app.getHttpServer())
      .post('/api/documents')
      .set('Cookie', authenticated.cookie)
      .field('applicationId', applicationId)
      .field('documentType', DocumentType.SignPlan)
      .field('name', 'Sign plan')
      .attach('file', fileContents, {
        contentType: 'application/pdf',
        filename: 'sign-plan.pdf',
      })
      .expect(400)
      .expect(({ body }) => {
        expect(body.message).toBe(
          'Sign plans must be created through the sign plans module.',
        );
      });
    expect(r2Service.upload).not.toHaveBeenCalled();
  });
});
