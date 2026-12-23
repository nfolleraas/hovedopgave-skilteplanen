import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../app.module.js';
import { createApiValidationPipe } from '../../common/api-validation.pipe.js';
import {
  ActorRole,
  ApplicantType,
  ApplicationType,
  Availability,
  MaterialType,
  Status,
  Usage,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { R2Service } from '../r2/r2.service.js';
import { JwtService } from '../security/jwt/jwt.service.js';

// This suite writes to PostgreSQL. Use a disposable database with migrations applied.
const databaseUrl = process.env.DATABASE_URL;
const marker = randomUUID();
const employeeNumber = `SB-${marker}`;
const applicantId = randomUUID();
const address = {
  street: 'Testvej',
  houseNumber: '1',
  postalCode: '5000',
  city: 'Odense',
};

describe.skipIf(!databaseUrl)('Feedback API (PostgreSQL)', () => {
  const caseNumbers: string[] = [];
  const addressIds: string[] = [];
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let municipalityId: number | undefined;
  let actorId: string;
  let caseworker: ReturnType<typeof request.agent>;

  beforeAll(async () => {
    const fixture = await Test.createTestingModule({ imports: [AppModule] })
      // Feedback never uses file storage, so the suite needs no R2 settings.
      .overrideProvider(R2Service)
      .useValue({})
      .compile();
    app = fixture.createNestApplication();
    app.setGlobalPrefix('api');
    // The same global pipe as main.ts, which validates the feedback DTOs.
    app.useGlobalPipes(createApiValidationPipe());
    await app.init();
    prisma = fixture.get(PrismaService);
    const token = app
      .get(JwtService)
      .createAccessToken({ actor: 'CASE_WORKER', subject: employeeNumber });
    caseworker = request
      .agent(app.getHttpServer())
      .set('Cookie', `sk_access=${token}`);

    const municipality = await prisma.municipality.create({
      data: {
        name: `Feedback test ${marker}`,
        region: 'Region Syddanmark',
        email: 'municipality@example.test',
        phoneNumber: '12345678',
        address: { create: address },
      },
    });
    municipalityId = municipality.id;
    addressIds.push(municipality.addressId);
    await prisma.caseWorker.create({
      data: {
        employeeNumber,
        name: 'Mette Test',
        email: `${marker}@example.test`,
        phoneNumber: '12345678',
        municipalityId,
      },
    });
    await prisma.applicant.create({
      data: {
        uuid: applicantId,
        name: 'Anders Test',
        type: ApplicantType.Private,
        // Private applicants must have a MitID identity.
        mitIdKey: `mitid-${marker}`,
        phoneNumber: '12345678',
        email: `applicant-${marker}@example.test`,
      },
    });
    const actor = await prisma.actor.create({
      data: {
        name: 'Entreprenør',
        role: ActorRole.Contractor,
        phoneNumber: '12345678',
        email: 'actor@example.test',
        address: { create: address },
      },
    });
    actorId = actor.uuid;
    addressIds.push(actor.addressId);
  }, 60_000);

  afterAll(async () => {
    if (prisma) {
      const where = { applicationId: { in: caseNumbers } };
      await prisma.feedback.deleteMany({ where });
      await prisma.area.deleteMany({ where });
      await prisma.contactPerson.deleteMany({ where });
      await prisma.material.deleteMany({
        where: { roadUsePermitId: { in: caseNumbers } },
      });
      await prisma.application.deleteMany({
        where: { caseNumber: { in: caseNumbers } },
      });
      await prisma.notification.deleteMany({ where: { applicantId } });
      await prisma.auditLog.deleteMany({
        where: { actorEmployeeNumber: employeeNumber },
      });
      if (actorId) await prisma.actor.delete({ where: { uuid: actorId } });
      await prisma.applicant.deleteMany({ where: { uuid: applicantId } });
      await prisma.caseWorker.deleteMany({ where: { employeeNumber } });
      if (municipalityId !== undefined) {
        await prisma.municipality.delete({ where: { id: municipalityId } });
      }
      await prisma.address.deleteMany({ where: { uuid: { in: addressIds } } });
    }
    await app?.close();
  }, 30_000);

  /**
   * Creates an application with an area, a material and a contact person.
   * @param status - The status of the application
   * @param inMunicipality - Whether it belongs to the caseworker's municipality
   * @returns The case number of the application
   */
  async function createApplication(
    status: Status = Status.InProgress,
    inMunicipality = true,
  ): Promise<string> {
    const caseNumber = randomUUID();
    caseNumbers.push(caseNumber);
    const date = new Date('2027-02-01');
    await prisma.application.create({
      data: {
        caseNumber,
        applicantReference: '',
        title: 'Feedback API test application',
        type: ApplicationType.RoadUsePermit,
        status,
        applicant: { connect: { uuid: applicantId } },
        ...(inMunicipality && {
          municipality: { connect: { id: municipalityId } },
        }),
        actors: { connect: { uuid: actorId } },
        areas: { create: { roadName: 'Strandvej', postalCode: '5000' } },
        contactPersons: {
          create: {
            name: `Contact ${caseNumber}`,
            email: 'contact@example.test',
            phoneNumber: '12345678',
            availability: Availability.Day,
            actor: { connect: { uuid: actorId } },
          },
        },
        roadUsePermit: {
          create: {
            applicationId: caseNumber,
            isEvent: false,
            startDate: date,
            endDate: date,
            eventStart: date,
            eventEnd: date,
            usage: Usage.Construction,
            materials: {
              create: {
                type: MaterialType.Container,
                amount: 2,
                description: '',
              },
            },
          },
        },
      },
    });
    return caseNumber;
  }

  /**
   * Sends comments on an application.
   * @param applicationId - The case number of the application
   * @param comments - The comments to send
   * @returns The pending request
   */
  function send(applicationId: string, comments: object[]): request.Test {
    return caseworker.post('/api/feedback').send({ applicationId, comments });
  }

  it('reads an application and sends several comments at once', async () => {
    const applicationId = await createApplication();
    await createApplication();

    const { body: before } = await caseworker
      .get('/api/feedback')
      .query({ applicationId })
      .expect(200);
    expect(before).toMatchObject({
      application: {
        status: Status.InProgress,
        usageDetails: { usage: Usage.Construction },
        materials: [{ type: MaterialType.Container, quantity: 2 }],
        // The actor's contact person on the other application is left out.
        actors: [{ contactPersons: [{ name: `Contact ${applicationId}` }] }],
      },
      feedback: [],
    });

    const areaId = before.application.areas[0].uuid;
    const { body: sent } = await send(applicationId, [
      { category: 'areas', itemId: areaId, message: ' Forkert husnr. ' },
      { category: 'title', message: 'Uklar titel.' },
    ]).expect(201);
    expect(sent.application.status).toBe(Status.ChangeRequired);
    expect(sent.feedback).toHaveLength(2);
    expect(sent.feedback).toContainEqual({
      id: expect.any(String),
      authorName: 'Mette Test',
      category: 'areas',
      itemId: areaId,
      message: 'Forkert husnr.',
      createdAt: expect.any(String),
      replies: [],
    });

    await expect(
      prisma.auditLog.findFirst({
        where: { actorEmployeeNumber: employeeNumber },
      }),
    ).resolves.toMatchObject({
      action: 'application.feedbackSent',
      details: { caseNumber: applicationId, commentCount: 2 },
    });
  });

  it('notifies the applicant about feedback on each application', async () => {
    const comments = [{ category: 'title', message: 'Uklar titel.' }];
    const applicationIds = [
      await createApplication(),
      await createApplication(),
    ];
    for (const applicationId of applicationIds) {
      await send(applicationId, comments).expect(201);
      await expect(
        prisma.notification.findMany({ where: { applicantId, applicationId } }),
      ).resolves.toMatchObject([{ isRead: false, message: 'Feedback' }]);
    }
  });

  it('lets only one of two concurrent requests send feedback', async () => {
    const applicationId = await createApplication();
    const comments = [{ category: 'title', message: 'Uklar titel.' }];
    const responses = await Promise.all([
      send(applicationId, comments),
      send(applicationId, comments),
    ]);
    expect(responses.map(({ status }) => status).sort()).toEqual([201, 409]);
    await expect(
      prisma.feedback.count({ where: { applicationId } }),
    ).resolves.toBe(1);
  });

  it('saves nothing when one comment is about an unknown item', async () => {
    const applicationId = await createApplication();
    const { body } = await send(applicationId, [
      { category: 'title', message: 'Uklar titel.' },
      { category: 'areas', itemId: 'unknown', message: 'Forkert husnr.' },
    ]).expect(400);
    expect(body.code).toBe('FEEDBACK_ITEM_NOT_FOUND');
    await expect(
      prisma.application.findUniqueOrThrow({
        where: { caseNumber: applicationId },
        include: { feedbacks: true },
      }),
    ).resolves.toMatchObject({ status: Status.InProgress, feedbacks: [] });
  });

  it('requires a caseworker session', async () => {
    const applicationId = await createApplication();
    const anonymous = request(app.getHttpServer());

    await anonymous.get('/api/feedback').query({ applicationId }).expect(401);
    await anonymous
      .post('/api/feedback')
      .send({ applicationId, comments: [] })
      .expect(401);
  });

  it('hides drafts and applications outside the caseworker municipality', async () => {
    const draft = await createApplication(Status.Draft);
    const foreign = await createApplication(Status.InProgress, false);

    for (const applicationId of [draft, foreign]) {
      const { body: error } = await caseworker
        .get('/api/feedback')
        .query({ applicationId })
        .expect(404);
      expect(error.code).toBe('APPLICATION_NOT_FOUND');
    }
    await send(foreign, [
      { category: 'title', message: 'Uklar titel.' },
    ]).expect(404);
    await expect(
      prisma.application.findUniqueOrThrow({
        where: { caseNumber: foreign },
        include: { feedbacks: true },
      }),
    ).resolves.toMatchObject({ status: Status.InProgress, feedbacks: [] });
  });
});
