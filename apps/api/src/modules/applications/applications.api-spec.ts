import { randomBytes, randomUUID } from 'node:crypto';
import { type INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../app.module.js';
import { createApiValidationPipe } from '../../common/api-validation.pipe.js';
import {
  ApplicantType,
  ApplicationType,
  Status,
  Usage,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { R2Service } from '../r2/r2.service.js';

const marker = randomBytes(4).toString('hex');
const submittedCase = randomUUID();
const otherSubmittedCase = randomUUID();
const draftCase = randomUUID();

describe('Applications API (UC-008)', () => {
  const prisma = new PrismaService();
  let app: INestApplication<App>;
  let applicant: { uuid: string; addressId: string | null } | undefined;

  beforeAll(async () => {
    applicant = await prisma.applicant.create({
      data: {
        name: 'Test Ansøger',
        type: ApplicantType.Private,
        phoneNumber: '12345678',
        email: `applicant-${marker}@example.test`,
        address: {
          create: {
            street: 'Vestergade',
            houseNumber: '4',
            postalCode: '5000',
            city: 'Odense C',
          },
        },
      },
      select: { uuid: true, addressId: true },
    });
    const applicantId = applicant.uuid;
    await prisma.application.create({
      data: {
        caseNumber: submittedCase,
        title: `Stillads ${marker}`,
        applicantReference: marker,
        type: ApplicationType.RoadUsePermit,
        status: Status.InProgress,
        applicantId,
        roadUsePermit: {
          create: {
            applicationId: submittedCase,
            isEvent: false,
            startDate: new Date('2026-12-01T00:00:00.000Z'),
            endDate: new Date('2026-12-05T00:00:00.000Z'),
            eventStart: new Date('2026-12-01T00:00:00.000Z'),
            eventEnd: new Date('2026-12-05T00:00:00.000Z'),
            usage: Usage.Construction,
          },
        },
      },
    });
    await prisma.application.createMany({
      data: [
        {
          caseNumber: otherSubmittedCase,
          title: `Container ${marker}`,
          applicantReference: marker,
          type: ApplicationType.RoadUsePermit,
          status: Status.InProgress,
          applicantId,
        },
        {
          caseNumber: draftCase,
          title: `Kladde ${marker}`,
          applicantReference: marker,
          type: ApplicationType.RoadUsePermit,
          status: Status.Draft,
          applicantId,
        },
      ],
    });

    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      // The review does not use file storage, so R2 needs no configuration.
      .overrideProvider(R2Service)
      .useValue({})
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(createApiValidationPipe());
    await app.init();
  });

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app?.close();
    const caseNumbers = [submittedCase, otherSubmittedCase, draftCase];
    await prisma.application.deleteMany({
      where: { caseNumber: { in: caseNumbers } },
    });
    if (applicant) {
      await prisma.auditLog.deleteMany({
        where: { targetApplicantId: applicant.uuid },
      });
      await prisma.applicant.delete({ where: { uuid: applicant.uuid } });
      if (applicant.addressId) {
        await prisma.address.delete({ where: { uuid: applicant.addressId } });
      }
    }
    await prisma.$disconnect();
  });

  it('lists submitted applications but not drafts', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/api/applications')
      .expect(200);
    const caseNumbers = body.map(
      /**
       * Reads a listed application's case number.
       * @param options - The listed application
       * @returns The case number
       */
      ({ caseNumber }: { caseNumber: string }) => caseNumber,
    );

    expect(caseNumbers).toEqual(
      expect.arrayContaining([submittedCase, otherSubmittedCase]),
    );
    expect(caseNumbers).not.toContain(draftCase);
    expect(body).toContainEqual({
      caseNumber: submittedCase,
      title: `Stillads ${marker}`,
      type: ApplicationType.RoadUsePermit,
      status: Status.InProgress,
      startDate: '2026-12-01T00:00:00.000Z',
    });
  });

  it('returns the review details and hides drafts (F1)', async () => {
    const client = request(app.getHttpServer());
    const { body } = await client
      .get(`/api/applications/${submittedCase}`)
      .expect(200);

    expect(body).toMatchObject({
      caseNumber: submittedCase,
      permit: { usage: Usage.Construction },
      applicant: { name: 'Test Ansøger' },
    });
    const { body: error } = await client
      .get(`/api/applications/${draftCase}`)
      .expect(404);
    expect(error.code).toBe('APPLICATION_NOT_FOUND');
  });

  it('approves once, logs it, and refuses a second decision', async () => {
    const client = request(app.getHttpServer());
    const { body } = await client
      .post(`/api/applications/${submittedCase}/approve`)
      .expect(201);

    expect(body).toEqual({
      caseNumber: submittedCase,
      status: Status.Approved,
    });
    const saved = await prisma.application.findUniqueOrThrow({
      where: { caseNumber: submittedCase },
    });
    expect(saved.status).toBe(Status.Approved);
    const audit = await prisma.auditLog.findMany({
      where: { targetApplicantId: applicant?.uuid },
      select: { action: true, targetApplicantId: true, details: true },
    });
    expect(audit).toContainEqual({
      action: 'application.approved',
      targetApplicantId: applicant?.uuid,
      details: {
        caseNumber: submittedCase,
        type: ApplicationType.RoadUsePermit,
        decision: Status.Approved,
      },
    });

    const { body: error } = await client
      .post(`/api/applications/${submittedCase}/reject`)
      .expect(409);
    expect(error.code).toBe('APPLICATION_NOT_DECIDABLE');
  });

  it('rejects a submitted application (A1)', async () => {
    await request(app.getHttpServer())
      .post(`/api/applications/${otherSubmittedCase}/reject`)
      .expect(201);

    const saved = await prisma.application.findUniqueOrThrow({
      where: { caseNumber: otherSubmittedCase },
    });
    expect(saved.status).toBe(Status.Rejected);
  });

  it('keeps approved and rejected applications in the list', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/api/applications')
      .expect(200);
    const statuses = Object.fromEntries(
      body.map(
        /**
         * Pairs a listed application's case number with its status.
         * @param options - The listed application
         * @returns The case number and status
         */
        ({ caseNumber, status }: { caseNumber: string; status: string }) => [
          caseNumber,
          status,
        ],
      ),
    );

    expect(statuses[submittedCase]).toBe(Status.Approved);
    expect(statuses[otherSubmittedCase]).toBe(Status.Rejected);
    expect(statuses[draftCase]).toBeUndefined();
  });

  it('does not decide a draft', async () => {
    await request(app.getHttpServer())
      .post(`/api/applications/${draftCase}/approve`)
      .expect(404);

    const saved = await prisma.application.findUniqueOrThrow({
      where: { caseNumber: draftCase },
    });
    expect(saved.status).toBe(Status.Draft);
  });
});
