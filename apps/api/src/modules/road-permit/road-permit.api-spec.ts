import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { createAuthenticatedApplicant } from '../../../test/fixtures/authenticated-applicant.js';
import { addContactPerson } from '../../../test/fixtures/contact-person.js';
import { roadPermitSubmission } from '../../../test/fixtures/road-permit.js';
import { AppModule } from '../../app.module.js';
import { createApiValidationPipe } from '../../common/api-validation.pipe.js';
import { Status, TrafficChange } from '../../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';

// This suite writes to PostgreSQL. Use a disposable database with migrations applied.
const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('Road permit API (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let authenticated: Awaited<ReturnType<typeof createAuthenticatedApplicant>>;

  beforeAll(async () => {
    vi.stubEnv('DATABASE_URL', databaseUrl);
    const fixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = fixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(createApiValidationPipe());
    await app.init();
    prisma = fixture.get(PrismaService);
    authenticated = await createAuthenticatedApplicant(app);
  });

  afterAll(async () => {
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

  it('stores the road markings on submission and rejects a duplicate', async () => {
    const { body: draft } = await request(app.getHttpServer())
      .post('/api/road-permit')
      .set('Cookie', authenticated.cookie)
      .send({})
      .expect(201);
    const { caseNumber } = draft;
    const path = `/api/road-permit/${caseNumber}`;
    await addContactPerson(prisma, caseNumber);
    const accessWays = 'Access from the south via the service road.';
    const dto = {
      ...roadPermitSubmission,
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
      .set('Cookie', authenticated.cookie)
      .send({ roadMarking: dto.roadMarking })
      .expect(200);
    // Submission uses the areas already saved on the draft.
    await request(app.getHttpServer())
      .post('/api/areas')
      .set('Cookie', authenticated.cookie)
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
      request(app.getHttpServer())
        .post(`${path}/submit`)
        .set('Cookie', authenticated.cookie)
        .send(dto),
      request(app.getHttpServer())
        .post(`${path}/submit`)
        .set('Cookie', authenticated.cookie)
        .send(dto),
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
