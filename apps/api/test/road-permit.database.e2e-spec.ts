import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { DocumentType, Status } from '../src/generated/prisma/enums.js';
import { PrismaService } from '../src/modules/prisma/prisma.service.js';
import { mapCreateRoadPermit } from '../src/modules/road-permit/mappers/road-permit.mapper.js';
import { RoadPermitRepository } from '../src/modules/road-permit/road-permit.repository.js';
import { addContactPerson } from './fixtures/contact-person.js';
import { roadPermitSubmission } from './fixtures/road-permit.js';

describe('Road permit transactions (PostgreSQL)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let permits: RoadPermitRepository;

  beforeAll(async () => {
    const fixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = fixture.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    prisma = fixture.get(PrismaService);
    permits = fixture.get(RoadPermitRepository);
  });

  afterAll(async () => {
    await app?.close();
  });

  /**
   * Saves an area on the draft, which submission requires (UC-034).
   * @param applicationId - The case number of the draft
   * @returns A promise that resolves when the area is saved
   */
  async function saveArea(applicationId: string): Promise<void> {
    await prisma.area.create({
      data: { applicationId, roadName: 'Adamsgade', postalCode: '5000' },
    });
  }

  it('rejects a submission without a contact person and keeps the draft', async () => {
    const { caseNumber } = await permits.create();
    await saveArea(caseNumber);
    await request(app.getHttpServer())
      .post(`/api/road-permit/${caseNumber}/submit`)
      .send(roadPermitSubmission)
      .expect(400)
      .expect(({ body }) => expect(body.code).toBe('CONTACT_PERSON_REQUIRED'));
    await expect(
      prisma.application.findUniqueOrThrow({
        where: { caseNumber },
        select: { status: true },
      }),
    ).resolves.toEqual({ status: Status.Draft });
  });

  it('rolls back the application update when the linked permit write fails', async () => {
    const { caseNumber } = await permits.create();
    const original = { title: 'Draft before submission' };
    await permits.update(caseNumber, original);
    await saveArea(caseNumber);
    await addContactPerson(prisma, caseNumber);
    const data = mapCreateRoadPermit(roadPermitSubmission);
    data.roadUsePermit.create.endDate = new Date(Number.NaN);

    await expect(permits.submit(caseNumber, data)).rejects.toThrow(
      'Invalid Date',
    );
    await expect(
      prisma.application.findUniqueOrThrow({
        where: { caseNumber },
        select: {
          status: true,
          title: true,
          roadPermitDraft: true,
          applicantId: true,
          roadPermitApplicant: true,
        },
      }),
    ).resolves.toEqual({
      status: Status.Draft,
      title: original.title,
      roadPermitDraft: original,
      applicantId: null,
      roadPermitApplicant: null,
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

  it('preserves documents linked to a draft when it is submitted', async () => {
    const { caseNumber } = await permits.create();
    await saveArea(caseNumber);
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

    await permits.submit(caseNumber, mapCreateRoadPermit(roadPermitSubmission));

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
  it('accepts two permits with the same submitted applicant details', async () => {
    const where = { email: roadPermitSubmission.applicant.email };
    const applicantCount = await prisma.applicant.count({ where });
    const first = await permits.create();
    const second = await permits.create();
    const caseNumbers = [first.caseNumber, second.caseNumber];
    await Promise.all(caseNumbers.map(saveArea));
    await Promise.all(
      caseNumbers.map((caseNumber) => addContactPerson(prisma, caseNumber)),
    );

    await Promise.all(
      caseNumbers.map((caseNumber) =>
        permits.submit(caseNumber, mapCreateRoadPermit(roadPermitSubmission)),
      ),
    );

    const applications = await prisma.application.findMany({
      where: { caseNumber: { in: caseNumbers } },
      select: { status: true, applicantId: true, roadPermitApplicant: true },
    });
    expect(applications).toHaveLength(2);
    for (const application of applications) {
      expect(application).toMatchObject({
        status: Status.InProgress,
        applicantId: null,
        roadPermitApplicant: {
          email: roadPermitSubmission.applicant.email,
          cvrNumber: roadPermitSubmission.applicant.cvr,
        },
      });
    }
    await expect(prisma.applicant.count({ where })).resolves.toBe(
      applicantCount,
    );
  });
});
