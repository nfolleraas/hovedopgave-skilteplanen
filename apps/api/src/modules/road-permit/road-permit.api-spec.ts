<<<<<<< HEAD
import { randomInt, randomUUID } from 'node:crypto';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
=======
import type { INestApplication } from '@nestjs/common';
>>>>>>> 011a03f0c213306176ad853b673fd20d20ebe6a7
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { addContactPerson } from '../../../test/fixtures/contact-person.js';
import { roadPermitSubmission } from '../../../test/fixtures/road-permit.js';
import { AppModule } from '../../app.module.js';
<<<<<<< HEAD
import {
  DocumentType,
  SignPlanType,
  Status,
  TrafficChange,
} from '../../generated/prisma/enums.js';
import { DocumentsService } from '../documents/documents.service.js';
=======
import { createApiValidationPipe } from '../../common/api-validation.pipe.js';
import { Status, TrafficChange } from '../../generated/prisma/enums.js';
>>>>>>> 011a03f0c213306176ad853b673fd20d20ebe6a7
import { PrismaService } from '../prisma/prisma.service.js';
import { R2Service } from '../r2/r2.service.js';

// This suite writes to PostgreSQL. Use a disposable database with migrations applied.
const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('Road permit API (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let uploads: DocumentsService;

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
    uploads = fixture.get(DocumentsService);
  });

  afterAll(async () => {
    await app?.close();
    vi.unstubAllEnvs();
  });

  it.each(['patch', 'post'] as const)(
    'keeps service validation for invalid %s bodies with the global pipe enabled',
    async (method) => {
      const path = '/api/road-permit/invalid-body';
      await request(app.getHttpServer())
        [method](method === 'post' ? `${path}/submit` : path)
        .send({ title: 42 })
        .expect(400)
        .expect(({ body }) => {
          expect(body.message).toBe('title must be a string.');
        });
    },
  );

  it('stores the road markings on submission and rejects a duplicate', async () => {
    const { body: draft } = await request(app.getHttpServer())
      .post('/api/road-permit')
      .send({})
      .expect(201);
    const { caseNumber } = draft;
    const path = `/api/road-permit/${caseNumber}`;
    await addContactPerson(prisma, caseNumber);
    const accessWays = 'Access from the south via the service road.';
    const dto = {
      ...roadPermitSubmission,
      applicant: {
        ...roadPermitSubmission.applicant,
        email: `${randomUUID()}@example.com`,
        cvr: String(randomInt(10000000, 100000000)),
      },
      documents: [
        await uploads.upload(
          {
            name: 'Marking plan',
            applicationId: caseNumber,
            documentType: DocumentType.SignPlan,
            signPlanType: SignPlanType.AttachSpecificMarkingPlan,
          },
          {
            buffer: Buffer.from('drawing'),
            originalname: 'plan.pdf',
            mimetype: 'application/pdf',
          } as Express.Multer.File,
        ),
      ],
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
      .send({ roadMarking: dto.roadMarking })
      .expect(200);
    // Submission uses the areas already saved on the draft.
    await request(app.getHttpServer())
      .post('/api/areas')
      .send({
        applicationId: caseNumber,
        roadName: 'Adamsgade',
        roadOwnership: 'Municipality',
        postalCode: '5000',
        houseNumberFrom: '5',
        houseNumberTo: '31',
      })
      .expect(201);

    const submissions = await Promise.all([
      request(app.getHttpServer()).post(`${path}/submit`).send(dto),
      request(app.getHttpServer()).post(`${path}/submit`).send(dto),
    ]);
    expect(submissions.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(
      await prisma.roadUsePermit.count({
        where: { applicationId: caseNumber },
      }),
    ).toBe(1);
    await expect(
      prisma.application.findUniqueOrThrow({
        where: { caseNumber },
        select: {
          status: true,
          trafficChanges: true,
          accessWays: true,
          roadPermitDraft: true,
        },
      }),
    ).resolves.toEqual({
      status: Status.InProgress,
      accessWays,
      roadPermitDraft: null,
      trafficChanges: [
        TrafficChange.SpeedLimitWorkZone,
        TrafficChange.SpeedLimitTrafficSafety,
        TrafficChange.NoStoppingAndParking,
      ],
    });
  });
});
