import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createAuthenticatedApplicant } from '../../../test/fixtures/authenticated-applicant.js';
import { AppModule } from '../../app.module.js';
import { createApiValidationPipe } from '../../common/api-validation.pipe.js';
import {
  ApplicationType,
  DocumentType,
  SignPlanType,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { R2Service } from '../r2/r2.service.js';

// This suite writes to PostgreSQL. Use a disposable database with migrations applied.
const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('Sign plans API (PostgreSQL)', () => {
  const applicationId = `TEST-SIGN-PLANS-${randomUUID()}`;
  const fileContents = Buffer.from('sign plan contents');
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
        applicantReference: 'SIGN-PLANS-API-TEST',
        caseNumber: applicationId,
        title: 'Sign plans API test application',
        type: ApplicationType.RoadUsePermit,
      },
    });
  }, 30_000);

  beforeEach(() => {
    vi.clearAllMocks();
    r2Service.delete.mockResolvedValue({});
    r2Service.upload.mockResolvedValue({});
    r2Service.download.mockResolvedValue({
      Body: { transformToByteArray: async () => fileContents },
      ContentType: 'application/pdf',
    });
  });

  afterAll(async () => {
    await prisma?.application.deleteMany({
      where: { caseNumber: applicationId },
    });
    await authenticated?.cleanup();
    await app?.close();
  }, 30_000);

  it('creates and retrieves a sign plan by its document UUID', async () => {
    const { body: createdSignPlan } = await request(app.getHttpServer())
      .post('/api/sign-plans')
      .set('Cookie', authenticated.cookie)
      .field('applicationId', applicationId)
      .field('documentType', DocumentType.SignPlan)
      .field('group', 'A')
      .field('name', 'Sign plan')
      .field('plan', '1')
      .field('signPlanType', SignPlanType.AttachSpecificMarkingPlan)
      .attach('file', fileContents, {
        contentType: 'application/pdf',
        filename: 'sign-plan.pdf',
      })
      .expect(201);

    expect(createdSignPlan).toMatchObject({
      documentId: expect.any(String),
      group: 'A',
      plan: '1',
      signPlanType: SignPlanType.AttachSpecificMarkingPlan,
    });
    expect(r2Service.upload).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(
        new RegExp(`^applications/${applicationId}/sign-plans/.+\\.pdf$`),
      ),
      fileContents,
      'application/pdf',
    );

    await request(app.getHttpServer())
      .get(`/api/sign-plans/${createdSignPlan.documentId}`)
      .set('Cookie', authenticated.cookie)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          document: {
            applicationId,
            documentType: DocumentType.SignPlan,
            name: 'Sign plan',
            uuid: createdSignPlan.documentId,
            url: `/api/documents/${createdSignPlan.documentId}/file`,
          },
          documentId: createdSignPlan.documentId,
          group: 'A',
          plan: '1',
          signPlanType: SignPlanType.AttachSpecificMarkingPlan,
        });
      });
    await request(app.getHttpServer())
      .get(`/api/documents/${createdSignPlan.documentId}/file`)
      .set('Cookie', authenticated.cookie)
      .expect(200)
      .expect('Cache-Control', 'private, no-store')
      .expect('Content-Type', /application\/pdf/);
  });

  it('rejects a sign-plan upload without a file', async () => {
    await request(app.getHttpServer())
      .post('/api/sign-plans')
      .set('Cookie', authenticated.cookie)
      .field('applicationId', applicationId)
      .field('documentType', DocumentType.SignPlan)
      .field('name', 'Sign plan')
      .field('signPlanType', SignPlanType.AttachSpecificMarkingPlan)
      .expect(400)
      .expect(({ body }) => {
        expect(body.message).toBe('A document file is required.');
      });
    expect(r2Service.upload).not.toHaveBeenCalled();
  });

  it('rejects documents sent through the sign-plans endpoint', async () => {
    await request(app.getHttpServer())
      .post('/api/sign-plans')
      .set('Cookie', authenticated.cookie)
      .field('applicationId', applicationId)
      .field('documentType', DocumentType.Other)
      .field('name', 'Traffic plan')
      .field('signPlanType', SignPlanType.AttachSpecificMarkingPlan)
      .attach('file', fileContents, {
        contentType: 'application/pdf',
        filename: 'traffic-plan.pdf',
      })
      .expect(400)
      .expect(({ body }) => {
        expect(body.message).toBe(
          'Documents must be created through the documents module.',
        );
      });
    expect(r2Service.upload).not.toHaveBeenCalled();
  });

  it('rejects an invalid sign-plan type', async () => {
    await request(app.getHttpServer())
      .post('/api/sign-plans')
      .set('Cookie', authenticated.cookie)
      .field('applicationId', applicationId)
      .field('documentType', DocumentType.SignPlan)
      .field('name', 'Sign plan')
      .field('signPlanType', 'NotASignPlanType')
      .attach('file', fileContents, {
        contentType: 'application/pdf',
        filename: 'sign-plan.pdf',
      })
      .expect(400);
    expect(r2Service.upload).not.toHaveBeenCalled();
  });
});
