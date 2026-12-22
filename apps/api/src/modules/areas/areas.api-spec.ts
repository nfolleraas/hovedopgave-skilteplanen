import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../app.module.js';
import { createApiValidationPipe } from '../../common/api-validation.pipe.js';
import { authConfig } from '../../config/auth.config.js';
import {
  ApplicationType,
  RoadOwnership,
  RoadSection,
  RoadSide,
  Status,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { R2Service } from '../r2/r2.service.js';
import { JwtService } from '../security/jwt/jwt.service.js';

// This suite writes to PostgreSQL. Use a disposable database with migrations applied.
const databaseUrl = process.env.DATABASE_URL;

const road = {
  roadName: 'Strandvej',
  roadOwnership: RoadOwnership.Municipality,
  postalCode: '5000',
};

describe.skipIf(!databaseUrl)('Areas API (PostgreSQL)', () => {
  const applicationIds: string[] = [];
  const applicantId = randomUUID();
  let client: ReturnType<typeof request.agent>;
  let app: INestApplication<App>;
  let prisma: PrismaService;

  /**
   * Starts the API and authenticates a persisted applicant for area requests.
   * @returns A promise resolving when the authenticated client is ready.
   */
  async function startTestApplication(): Promise<void> {
    const fixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      // Areas never use file storage, so the suite needs no R2 settings.
      .overrideProvider(R2Service)
      .useValue({})
      .compile();
    app = fixture.createNestApplication();
    app.setGlobalPrefix('api');
    // The same global pipe as main.ts, which validates the area DTOs.
    // biome-ignore lint/correctness/useHookAtTopLevel: NestJS configures request validation here.
    app.useGlobalPipes(createApiValidationPipe());
    await app.init();
    prisma = fixture.get(PrismaService);
    await prisma.applicant.create({
      data: {
        uuid: applicantId,
        name: 'Areas test applicant',
        type: 'Private',
        mitIdKey: applicantId,
        email: `areas-${applicantId}@example.test`,
        phoneNumber: '12345678',
      },
    });
    const token = app.get(JwtService).createAccessToken({
      subject: applicantId,
      actor: 'APPLICANT',
    });
    client = request
      .agent(app.getHttpServer())
      .set('Cookie', `${authConfig.cookies.accessName}=${token}`);
  }

  beforeAll(startTestApplication, 30_000);

  /**
   * Deletes the suite's areas, applications, and applicant before closing the API.
   * @returns A promise resolving when fixture cleanup completes.
   */
  async function cleanUpTestApplication(): Promise<void> {
    if (prisma) {
      const areas = await prisma.area.findMany({
        where: { applicationId: { in: applicationIds } },
      });
      // The areas hold the foreign keys, so they are deleted first.
      await prisma.area.deleteMany({
        where: { applicationId: { in: applicationIds } },
      });
      await prisma.areaDetail.deleteMany({
        where: {
          uuid: { in: areas.flatMap((area) => area.areaDetailId ?? []) },
        },
      });
      await prisma.areaSize.deleteMany({
        where: { uuid: { in: areas.flatMap((area) => area.areaSizeId ?? []) } },
      });
      await prisma.application.deleteMany({
        where: { caseNumber: { in: applicationIds } },
      });
      await prisma.applicant.deleteMany({ where: { uuid: applicantId } });
    }
    await app?.close();
  }

  afterAll(cleanUpTestApplication, 30_000);

  /**
   * Creates a road-use application for one test.
   * @param status - The status of the application
   * @returns The case number of the application
   */
  async function createApplication(
    status: Status = Status.Draft,
  ): Promise<string> {
    const caseNumber = randomUUID();
    applicationIds.push(caseNumber);
    await prisma.application.create({
      data: {
        caseNumber,
        applicantReference: 'AREAS-API-TEST',
        applicantId,
        title: 'Areas API test application',
        type: ApplicationType.RoadUsePermit,
        status,
      },
    });
    return caseNumber;
  }

  /**
   * Verifies every area endpoint rejects requests without an access cookie.
   * @returns A promise resolving when rejection and persistence checks complete.
   */
  async function verifyUnauthenticatedRequests(): Promise<void> {
    const applicationId = await createApplication();
    const area = await prisma.area.create({
      data: { applicationId, ...road },
    });
    const anonymous = request(app.getHttpServer());

    await anonymous
      .post('/api/areas')
      .send({ applicationId, ...road })
      .expect(401);
    await anonymous
      .post('/api/areas/bulk')
      .send({ applicationId, areas: [road] })
      .expect(401);
    await anonymous.get('/api/areas').query({ applicationId }).expect(401);
    await anonymous.get(`/api/areas/${area.uuid}`).expect(401);
    await anonymous
      .patch(`/api/areas/${area.uuid}`)
      .send({ houseNumberFrom: '10' })
      .expect(401);
    await anonymous.delete(`/api/areas/${area.uuid}`).expect(401);
    expect(await prisma.area.findMany({ where: { applicationId } })).toEqual([
      area,
    ]);
  }

  it('rejects unauthenticated area requests', verifyUnauthenticatedRequests);

  it('creates, lists, updates, and deletes areas', async () => {
    const applicationId = await createApplication();

    const { body: created } = await client
      .post('/api/areas')
      .send({ applicationId, ...road, houseNumberFrom: ' 10 ' })
      .expect(201);
    expect(created).toMatchObject({
      applicationId,
      ...road,
      houseNumberFrom: '10',
      isManual: false,
      roadSection: null,
      areaInSquareMeters: null,
    });

    const { body: bulk } = await client
      .post('/api/areas/bulk')
      .send({
        applicationId,
        areas: [{ ...road, roadName: 'Adamsgade', isManual: true }],
      })
      .expect(201);
    expect(bulk).toEqual([
      expect.objectContaining({ roadName: 'Adamsgade', isManual: true }),
    ]);

    await client
      .get('/api/areas')
      .query({ applicationId })
      .expect(200)
      .expect(({ body }) => {
        expect(body.application).toEqual({
          caseNumber: applicationId,
          type: ApplicationType.RoadUsePermit,
          status: Status.Draft,
        });
        expect(
          body.areas.map((area: { uuid: string }) => area.uuid).sort(),
        ).toEqual([created.uuid, bulk[0].uuid].sort());
      });

    const { body: updated } = await client
      .patch(`/api/areas/${created.uuid}`)
      .send({
        roadSection: RoadSection.Pavement,
        roadSide: RoadSide.Right,
        houseNumberTo: '24',
        lengthInMeters: 18,
        widthInMeters: 0.6,
      })
      .expect(200);
    expect(updated).toMatchObject({
      uuid: created.uuid,
      roadSection: RoadSection.Pavement,
      areaInSquareMeters: expect.closeTo(10.8),
    });
    await client
      .get(`/api/areas/${created.uuid}`)
      .expect(200)
      .expect(({ body }) => expect(body).toEqual(updated));

    const { areaDetailId, areaSizeId } = await prisma.area.findUniqueOrThrow({
      where: { uuid: created.uuid },
    });
    await client.delete(`/api/areas/${created.uuid}`).expect(204);
    await expect(
      prisma.area.findUnique({ where: { uuid: created.uuid } }),
    ).resolves.toBeNull();
    // The detail and size records are deleted with the area.
    await expect(
      prisma.areaDetail.count({ where: { uuid: areaDetailId ?? '' } }),
    ).resolves.toBe(0);
    await expect(
      prisma.areaSize.count({ where: { uuid: areaSizeId ?? '' } }),
    ).resolves.toBe(0);
  });

  it('rejects unknown and invalid fields with the global pipe', async () => {
    const applicationId = await createApplication();

    await client
      .post('/api/areas')
      .send({ applicationId, ...road, unknownField: true })
      .expect(400)
      .expect(({ body }) => {
        expect(body.message).toContain(
          'property unknownField should not exist',
        );
      });
    await client
      .post('/api/areas')
      .send({ applicationId, ...road, postalCode: '50' })
      .expect(400)
      .expect(({ body }) => {
        expect(body.message).toContain('postalCode must be 4 digits');
      });
    await expect(prisma.area.count({ where: { applicationId } })).resolves.toBe(
      0,
    );
  });

  it('keeps the last area of an application', async () => {
    const applicationId = await createApplication();
    const { body: area } = await client
      .post('/api/areas')
      .send({ applicationId, ...road })
      .expect(201);

    await client
      .delete(`/api/areas/${area.uuid}`)
      .expect(400)
      .expect(({ body }) => expect(body.code).toBe('LAST_AREA'));
    await expect(prisma.area.count({ where: { applicationId } })).resolves.toBe(
      1,
    );
  });

  it('refuses area changes once the application is submitted', async () => {
    const applicationId = await createApplication(Status.InProgress);

    await client
      .post('/api/areas')
      .send({ applicationId, ...road })
      .expect(409)
      .expect(({ body }) => expect(body.code).toBe('APPLICATION_NOT_EDITABLE'));
  });

  it('responds 404 for an unknown application or area', async () => {
    await client
      .get('/api/areas')
      .query({ applicationId: randomUUID() })
      .expect(404)
      .expect(({ body }) => expect(body.code).toBe('APPLICATION_NOT_FOUND'));
    await client
      .get(`/api/areas/${randomUUID()}`)
      .expect(404)
      .expect(({ body }) => expect(body.code).toBe('AREA_NOT_FOUND'));
  });
});
