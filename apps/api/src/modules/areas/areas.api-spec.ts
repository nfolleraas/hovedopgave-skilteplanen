import { randomUUID } from 'node:crypto';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../app.module.js';
import {
  ApplicationType,
  RoadOwnership,
  RoadSection,
  RoadSide,
  Status,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { R2Service } from '../r2/r2.service.js';

// This suite writes to PostgreSQL. Use a disposable database with migrations applied.
const databaseUrl = process.env.DATABASE_URL;

const road = {
  roadName: 'Strandvej',
  roadOwnership: RoadOwnership.Municipality,
  postalCode: '5000',
};

describe.skipIf(!databaseUrl)('Areas API (PostgreSQL)', () => {
  const applicationIds: string[] = [];
  let app: INestApplication<App>;
  let prisma: PrismaService;

  beforeAll(async () => {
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
    app.useGlobalPipes(
      new ValidationPipe({
        forbidNonWhitelisted: true,
        transform: true,
        whitelist: true,
      }),
    );
    await app.init();
    prisma = fixture.get(PrismaService);
  }, 30_000);

  afterAll(async () => {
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
    }
    await app?.close();
  }, 30_000);

  /**
   * Creates a road-use application for one test.
   * @param status - The status of the application
   * @returns The case number of the application
   */
  async function createApplication(status: Status = Status.Draft) {
    const caseNumber = randomUUID();
    applicationIds.push(caseNumber);
    await prisma.application.create({
      data: {
        caseNumber,
        applicantReference: 'AREAS-API-TEST',
        title: 'Areas API test application',
        type: ApplicationType.RoadUsePermit,
        status,
      },
    });
    return caseNumber;
  }

  it('creates, lists, updates, and deletes areas', async () => {
    const applicationId = await createApplication();
    const server = app.getHttpServer();

    const { body: created } = await request(server)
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

    const { body: bulk } = await request(server)
      .post('/api/areas/bulk')
      .send({
        applicationId,
        areas: [{ ...road, roadName: 'Adamsgade', isManual: true }],
      })
      .expect(201);
    expect(bulk).toEqual([
      expect.objectContaining({ roadName: 'Adamsgade', isManual: true }),
    ]);

    await request(server)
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

    const { body: updated } = await request(server)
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
    await request(server)
      .get(`/api/areas/${created.uuid}`)
      .expect(200)
      .expect(({ body }) => expect(body).toEqual(updated));

    const { areaDetailId, areaSizeId } = await prisma.area.findUniqueOrThrow({
      where: { uuid: created.uuid },
    });
    await request(server).delete(`/api/areas/${created.uuid}`).expect(204);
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

    await request(app.getHttpServer())
      .post('/api/areas')
      .send({ applicationId, ...road, unknownField: true })
      .expect(400)
      .expect(({ body }) => {
        expect(body.message).toContain(
          'property unknownField should not exist',
        );
      });
    await request(app.getHttpServer())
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
    const { body: area } = await request(app.getHttpServer())
      .post('/api/areas')
      .send({ applicationId, ...road })
      .expect(201);

    await request(app.getHttpServer())
      .delete(`/api/areas/${area.uuid}`)
      .expect(400)
      .expect(({ body }) => expect(body.code).toBe('LAST_AREA'));
    await expect(prisma.area.count({ where: { applicationId } })).resolves.toBe(
      1,
    );
  });

  it('refuses area changes once the application is submitted', async () => {
    const applicationId = await createApplication(Status.InProgress);

    await request(app.getHttpServer())
      .post('/api/areas')
      .send({ applicationId, ...road })
      .expect(409)
      .expect(({ body }) => expect(body.code).toBe('APPLICATION_NOT_EDITABLE'));
  });

  it('responds 404 for an unknown application or area', async () => {
    await request(app.getHttpServer())
      .get('/api/areas')
      .query({ applicationId: randomUUID() })
      .expect(404)
      .expect(({ body }) => expect(body.code).toBe('APPLICATION_NOT_FOUND'));
    await request(app.getHttpServer())
      .get(`/api/areas/${randomUUID()}`)
      .expect(404)
      .expect(({ body }) => expect(body.code).toBe('AREA_NOT_FOUND'));
  });
});
