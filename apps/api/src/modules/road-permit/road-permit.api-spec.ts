import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createAuthenticatedApplicant } from '../../../test/fixtures/authenticated-applicant.js';
import { addContactPerson } from '../../../test/fixtures/contact-person.js';
import { roadPermitSubmission } from '../../../test/fixtures/road-permit.js';
import { AppModule } from '../../app.module.js';
import { createApiValidationPipe } from '../../common/api-validation.pipe.js';
import {
  DocumentType,
  SignPlanType,
  Status,
  TrafficChange,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { R2Service } from '../r2/r2.service.js';
import { JwtService } from '../security/jwt/jwt.service.js';

// This suite writes to PostgreSQL. Use a disposable database with migrations applied.
const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('Road permit API (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let adminId: string;
  let authenticated: Awaited<ReturnType<typeof createAuthenticatedApplicant>>;

  beforeAll(async () => {
    vi.stubEnv('DATABASE_URL', databaseUrl);
    vi.stubEnv('R2_BUCKET_NAME', 'test-private-documents');
    const fixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(R2Service)
      .useValue({ upload: vi.fn().mockResolvedValue({}), delete: vi.fn() })
      .compile();
    app = fixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(createApiValidationPipe());
    await app.init();
    prisma = fixture.get(PrismaService);
    authenticated = await createAuthenticatedApplicant(app);
    const admin = await prisma.administrator.create({
      data: {
        name: 'Test administrator',
        email: `admin-${authenticated.applicantId}@example.com`,
        passwordHash: 'unused',
      },
    });
    adminId = admin.uuid;
  });

  afterAll(async () => {
    if (adminId)
      await prisma.administrator.delete({ where: { uuid: adminId } });
    await authenticated?.cleanup();
    await app?.close();
    vi.unstubAllEnvs();
  });

  it.each(['patch', 'post'] as const)(
    'keeps service validation for invalid %s bodies with the global pipe enabled',
    async (method) => {
      const path = '/api/road-permit/invalid-body';
      await request(app.getHttpServer())
        [method](method === 'post' ? `${path}/submit` : path)
        .set('Cookie', authenticated.cookie)
        .send({ title: 42 })
        .expect(400)
        .expect(({ body }) => {
          expect(body.message).toBe('title must be a string.');
        });
    },
  );

  /**
   * Verifies draft access, owner preservation and duplicate submission protection.
   * @param actor - The authenticated role creating and submitting the draft.
   * @returns A promise resolving after checking the persisted permit.
   */
  it.each(['APPLICANT', 'ADMINISTRATOR'] as const)(
    'submits as %s without changing ownership and rejects a duplicate',
    async (actor) => {
      const admin = actor === 'ADMINISTRATOR';
      const cookie = admin
        ? `sk_access=${app.get(JwtService).createAccessToken({ subject: adminId, actor })}`
        : authenticated.cookie;
      const { body: draft } = await request(app.getHttpServer())
        .post('/api/road-permit')
        .set('Cookie', cookie)
        .send(admin ? { applicantId: authenticated.applicantId } : {})
        .expect(201);
      const { caseNumber } = draft;
      const path = `/api/road-permit/${caseNumber}`;
      await addContactPerson(prisma, caseNumber);
      for (const resource of [
        `/api/actors?caseNumber=${caseNumber}`,
        `/api/contact-persons?applicationId=${caseNumber}`,
        `/api/documents?applicationId=${caseNumber}`,
      ]) {
        await request(app.getHttpServer())
          .get(resource)
          .set('Cookie', cookie)
          .expect(200);
      }
      const accessWays = 'Access from the south via the service road.';
      const { body: upload } = await request(app.getHttpServer())
        .post('/api/documents/uploads')
        .set('Cookie', cookie)
        .field('name', 'Marking plan')
        .field('applicationId', caseNumber)
        .field('documentType', DocumentType.SignPlan)
        .field('signPlanType', SignPlanType.AttachSpecificMarkingPlan)
        .attach('file', Buffer.from('drawing'), 'plan.pdf')
        .expect(201);
      const dto = {
        ...roadPermitSubmission,
        documents: [upload],
        municipalityName: authenticated.municipalityName,
        roadMarking: {
          ...roadPermitSubmission.roadMarking,
          accessWays,
          trafficChanges: [
            TrafficChange.SpeedLimitWorkZone,
            TrafficChange.SpeedLimitTrafficSafety,
            TrafficChange.NoStoppingAndParking,
          ],
        },
      };
      await request(app.getHttpServer())
        .patch(path)
        .set('Cookie', cookie)
        .send({ roadMarking: dto.roadMarking })
        .expect(200);
      const submissions = await Promise.all([
        request(app.getHttpServer())
          .post(`${path}/submit`)
          .set('Cookie', cookie)
          .send(dto),
        request(app.getHttpServer())
          .post(`${path}/submit`)
          .set('Cookie', cookie)
          .send(dto),
      ]);
      expect(submissions.map(({ status }) => status).sort()).toEqual([
        201, 409,
      ]);
      expect(
        await prisma.roadUsePermit.count({
          where: { applicationId: caseNumber },
        }),
      ).toBe(1);
      await expect(
        prisma.application.findUniqueOrThrow({
          where: { caseNumber },
          select: {
            applicantId: true,
            status: true,
            trafficChanges: true,
            accessWays: true,
            roadPermitDraft: true,
          },
        }),
      ).resolves.toEqual({
        applicantId: authenticated.applicantId,
        status: Status.InProgress,
        accessWays,
        roadPermitDraft: null,
        trafficChanges: [
          TrafficChange.SpeedLimitWorkZone,
          TrafficChange.SpeedLimitTrafficSafety,
          TrafficChange.NoStoppingAndParking,
        ],
      });
    },
  );
});
