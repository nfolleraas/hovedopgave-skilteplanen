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
import type { DocumentDraftReferenceDto } from '../documents/dto/document-draft-reference.dto.js';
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

  /**
   * Uploads a sign plan for a permit submission.
   * @param caseNumber - The draft receiving the plan
   * @param cookie - The submitting user's session
   * @returns The uploaded document reference
   */
  async function uploadSignPlan(
    caseNumber: string,
    cookie: string,
  ): Promise<DocumentDraftReferenceDto> {
    const { body: upload } = await request(app.getHttpServer())
      .post('/api/documents/uploads')
      .set('Cookie', cookie)
      .field('name', 'Marking plan')
      .field('applicationId', caseNumber)
      .field('documentType', DocumentType.SignPlan)
      .field('signPlanType', SignPlanType.AttachSpecificMarkingPlan)
      .attach('file', Buffer.from('drawing'), 'plan.pdf')
      .expect(201);
    return upload;
  }

  it('only lets the owner save and resubmit a permit requiring changes' /**
   * Checks both correction routes against the same persisted permit.
   * @returns A promise resolving after checking the resubmitted permit
   */, async (): Promise<void> => {
    const owner = request
      .agent(app.getHttpServer())
      .set('Cookie', authenticated.cookie);
    const {
      body: { caseNumber },
    } = await owner.post('/api/road-permit').send({}).expect(201);
    const dto = {
      actors: [],
      ...roadPermitSubmission,
      applicantReference: 'Project 007',
      usageDetails: {
        ...roadPermitSubmission.usageDetails,
        usage: 'Other',
        usageDescription: 'Filming',
      },
      areas: ['Odense C', 'Odense S'].map(
        /**
         * Creates distinct locations for the round-trip check.
         * @param city - City entered by the applicant
         * @returns A complete area draft
         */
        (city) => ({ ...roadPermitSubmission.areas?.[0], uuid: city, city }),
      ),
      municipalityName: authenticated.municipalityName,
      documents: [await uploadSignPlan(caseNumber, authenticated.cookie)],
    };
    await owner
      .post(`/api/road-permit/${caseNumber}/submit`)
      .send(dto)
      .expect(201);
    const path = `/api/applications/${caseNumber}`;
    const where = { caseNumber };
    await prisma.application.update({
      where,
      data: { status: Status.ChangeRequired },
    });
    const other = await createAuthenticatedApplicant(app);
    const admin = app
      .get(JwtService)
      .createAccessToken({ actor: 'ADMINISTRATOR', subject: adminId });
    const revision = { title: 'Unfinished correction' };
    const { body: detail } = await owner.get(path).expect(200);
    expect(detail.formValues).toMatchObject({
      applicantReference: dto.applicantReference,
      usageDetails: { usage: 'Other', usageDescription: 'Filming' },
    });
    expect(detail.areas).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ city: 'Odense C' }),
        expect.objectContaining({ city: 'Odense S' }),
      ]),
    );
    const corrected = {
      ...roadPermitSubmission,
      applicantReference: detail.formValues.applicantReference,
      usageDetails: detail.formValues.usageDetails,
      municipalityName: dto.municipalityName,
      title: 'Corrected permit',
    };
    const routes = [
      { method: 'patch', url: `${path}/revision`, body: revision },
      { method: 'post', url: `${path}/resubmit`, body: corrected },
    ] as const;
    try {
      for (const { method, url, body } of routes) {
        await request(app.getHttpServer())[method](url).send(body).expect(401);
        await request(app.getHttpServer())
          [method](url)
          .set('Cookie', `sk_access=${admin}`)
          .send(body)
          .expect(403);
        await request(app.getHttpServer())
          [method](url)
          .set('Cookie', other.cookie)
          .send(body)
          .expect(404);
      }
    } finally {
      await other.cleanup();
    }
    await expect(
      prisma.application.findUniqueOrThrow({ where }),
    ).resolves.toMatchObject({
      title: dto.title,
      status: Status.ChangeRequired,
      roadPermitDraft: null,
    });
    await owner
      .patch(`${path}/revision`)
      .send(revision)
      .expect(200, { caseNumber, status: Status.ChangeRequired });
    await expect(
      prisma.application.findUniqueOrThrow({ where }),
    ).resolves.toMatchObject({
      status: Status.ChangeRequired,
      roadPermitDraft: revision,
    });
    await owner
      .post(`${path}/resubmit`)
      .send(corrected)
      .expect(201, { caseNumber, status: Status.InProgress });
    for (const { method, url, body } of routes) {
      await owner[method](url).send(body).expect(403);
    }
    await expect(
      prisma.application.findUniqueOrThrow({ where }),
    ).resolves.toMatchObject({
      title: corrected.title,
      applicantReference: dto.applicantReference,
      applicantId: authenticated.applicantId,
      status: Status.InProgress,
      roadPermitDraft: null,
    });
  });

  it('hides the category of another applicant’s draft', /**
   * Compares inaccessible and missing drafts before category validation.
   * @returns A promise resolving after both responses are checked
   */ async (): Promise<void> => {
    const { body: draft } = await request(app.getHttpServer())
      .post('/api/road-permit')
      .set('Cookie', authenticated.cookie)
      .send({})
      .expect(201);
    const other = await createAuthenticatedApplicant(app);
    try {
      for (const id of [draft.caseNumber, 'missing-draft']) {
        await request(app.getHttpServer())
          .post(`/api/road-permit/${id}/submit`)
          .set('Cookie', other.cookie)
          .send({
            ...roadPermitSubmission,
            usageDetails: {
              ...roadPermitSubmission.usageDetails,
              usage: 'MarketStand',
            },
          })
          .expect(409);
      }
    } finally {
      await other.cleanup();
    }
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
      const upload = await uploadSignPlan(caseNumber, cookie);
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
