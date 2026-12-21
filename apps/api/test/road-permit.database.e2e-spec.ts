import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import {
  ApplicantType,
  DocumentType,
  Status,
} from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/modules/prisma/prisma.service.js';
import { R2Service } from '../src/modules/r2/r2.service.js';
import { mapCreateRoadPermit } from '../src/modules/road-permit/mappers/road-permit.mapper.js';
import { RoadPermitRepository } from '../src/modules/road-permit/road-permit.repository.js';
import { addContactPerson } from './fixtures/contact-person.js';
import { roadPermitSubmission } from './fixtures/road-permit.js';

/**
 * Leaves preseeded related records untouched in these repository tests.
 * @returns A resolved promise because no additional related writes are needed
 */
function skipRelatedWrites(): Promise<void> {
  return Promise.resolve();
}

describe('Road permit transactions (PostgreSQL)' /**
 * Registers PostgreSQL tests for transactional permit writes.
 * @returns Nothing
 */, () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let permits: RoadPermitRepository;
  let municipalityId: number;

  beforeAll(
    /**
     * Starts the API and resolves the seeded municipality for permit writes.
     * @returns A promise that resolves when test dependencies are ready
     */
    async () => {
      const fixture = await Test.createTestingModule({
        imports: [AppModule],
      })
        .overrideProvider(R2Service)
        .useValue({ upload: vi.fn(), delete: vi.fn() })
        .compile();
      app = fixture.createNestApplication();
      app.setGlobalPrefix('api');
      await app.init();
      prisma = fixture.get(PrismaService);
      permits = fixture.get(RoadPermitRepository);
      const municipalityName = roadPermitSubmission.municipalityName;
      if (!municipalityName)
        throw new Error('The fixture requires a municipality.');
      const municipality = await prisma.municipality.findFirstOrThrow({
        where: { name: municipalityName },
      });
      municipalityId = municipality.id;
    },
  );

  afterAll(async () => {
    await app?.close();
  });

  it('rolls back the application update when the linked permit write fails', /**
   * Verifies that a failed permit write leaves the original draft editable.
   * @returns A promise that resolves after verifying the rollback
   */ async () => {
    const { caseNumber } = await permits.create();
    const original = { title: 'Draft before submission' };
    await permits.update(caseNumber, original);
    await addContactPerson(prisma, caseNumber);
    const data = mapCreateRoadPermit(roadPermitSubmission, municipalityId);
    data.roadUsePermit.create.endDate = new Date(Number.NaN);

    await expect(
      permits.submit(caseNumber, data, skipRelatedWrites),
    ).rejects.toThrow('Invalid Date');
    await expect(
      prisma.application.findUniqueOrThrow({
        where: { caseNumber },
        select: {
          status: true,
          title: true,
          roadPermitDraft: true,
          applicantId: true,
        },
      }),
    ).resolves.toEqual({
      status: Status.Draft,
      title: original.title,
      roadPermitDraft: original,
      applicantId: null,
    });
    expect(
      await prisma.roadUsePermit.count({
        where: { applicationId: caseNumber },
      }),
    ).toBe(0);
    await request(app.getHttpServer())
      .patch(`/api/road-permit/${caseNumber}`)
      .send({ title: 'Draft is still editable' })
      .expect(200);
  });

  it('preserves documents linked to a draft when it is submitted', /**
   * Verifies that submission keeps the document already linked to the draft.
   * @returns A promise that resolves after verifying the submitted application
   */ async () => {
    const { caseNumber } = await permits.create();
    await addContactPerson(prisma, caseNumber);
    const document = await prisma.document.create({
      data: {
        applicationId: caseNumber,
        documentType: DocumentType.Other,
        name: 'traffic-plan.pdf',
        r2ObjectKey: `applications/${caseNumber}/documents/traffic-plan.pdf`,
        url: `/documents/${caseNumber}/traffic-plan.pdf`,
      },
    });

    await permits.submit(
      caseNumber,
      mapCreateRoadPermit(roadPermitSubmission, municipalityId),
      skipRelatedWrites,
    );

    await expect(
      prisma.document.findUniqueOrThrow({ where: { uuid: document.uuid } }),
    ).resolves.toEqual(document);
    await expect(
      prisma.application.findUniqueOrThrow({
        where: { caseNumber },
        select: { status: true },
      }),
    ).resolves.toEqual({ status: Status.InProgress });
  });
  it('links two submitted permits to the same test applicant', /**
   * Verifies that two concurrent submissions can link to one applicant.
   * @returns A promise that resolves after verifying both applicant links
   */ async () => {
    const { uuid } = await prisma.applicant.create({
      data: {
        type: ApplicantType.Private,
        name: 'Testansøger',
        email: `road-permit-transaction-${randomUUID()}@example.test`,
        phoneNumber: '00000000',
      },
    });
    const first = await permits.create();
    const second = await permits.create();
    const caseNumbers = [first.caseNumber, second.caseNumber];
    await Promise.all(
      caseNumbers.map((caseNumber) => addContactPerson(prisma, caseNumber)),
    );

    const data = mapCreateRoadPermit(roadPermitSubmission, municipalityId);
    data.applicant = { connect: { uuid, isActive: true } };
    await Promise.all(
      caseNumbers.map(
        /**
         * Submits a draft for the shared applicant.
         * @param caseNumber - The draft's case number
         * @returns A promise with the submitted application summary
         */ (caseNumber) => permits.submit(caseNumber, data, skipRelatedWrites),
      ),
    );

    const applications = await prisma.application.findMany({
      where: { caseNumber: { in: caseNumbers } },
      select: { status: true, applicantId: true },
    });
    expect(applications).toEqual([
      { status: Status.InProgress, applicantId: uuid },
      { status: Status.InProgress, applicantId: uuid },
    ]);
  });
});
