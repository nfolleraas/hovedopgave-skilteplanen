import { randomInt, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { roadPermitSubmission } from '../../../test/fixtures/road-permit.js';
import { AppModule } from '../../app.module.js';
import { createApiValidationPipe } from '../../common/api-validation.pipe.js';
import {
  ApplicantType,
  DocumentType,
  SignPlanType,
  Status,
  TrafficChange,
} from '../../generated/prisma/enums.js';
import { DocumentsService } from '../documents/documents.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { R2Service } from '../r2/r2.service.js';

// This suite writes to PostgreSQL. Use a disposable database with migrations applied.
const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)(
  'Road permit API (PostgreSQL)' /**
   * Registers PostgreSQL tests for road-permit endpoints.
   * @returns Nothing
   */,
  () => {
    let app: INestApplication<App>;
    let prisma: PrismaService;
    let uploads: DocumentsService;
    const applicantId = randomUUID();
    let draftId: string | undefined;

    beforeAll(
      /**
       * Starts the API and provisions its development draft owner.
       * @returns A promise that resolves when the fixture is ready
       */
      async () => {
        vi.stubEnv('DATABASE_URL', databaseUrl);
        vi.stubEnv('NODE_ENV', 'development');
        vi.stubEnv('DEV_PROFILE_APPLICANT_ID', applicantId);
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
        await prisma.applicant.create({
          data: {
            uuid: applicantId,
            name: 'Road permit test applicant',
            type: ApplicantType.Private,
            phoneNumber: '12345678',
            email: `${applicantId}@example.test`,
          },
        });
      },
    );

    afterAll(
      /**
       * Detaches the test owner and closes the application.
       * @returns A promise that resolves after cleanup
       */
      async () => {
        try {
          if (draftId) {
            await prisma.application.updateMany({
              where: { caseNumber: draftId, applicantId },
              data: { applicantId: null },
            });
          }
          await prisma?.applicant.deleteMany({ where: { uuid: applicantId } });
        } finally {
          await app?.close();
          vi.unstubAllEnvs();
        }
      },
    );

    it.each(['patch', 'post'] as const)(
      'keeps service validation for invalid %s bodies with the global pipe enabled',
      /**
       * Checks field validation for a draft save or submission.
       * @param method - The HTTP method under test
       * @returns A promise that resolves after verifying the response
       */
      async (method) => {
        const path = '/api/road-permit/invalid-body';
        await request(app.getHttpServer())
          [method](method === 'post' ? `${path}/submit` : path)
          .send({ title: 42 })
          .expect(400)
          .expect(
            /**
             * Checks the validation message returned by the API.
             * @param options - The HTTP response
             * @returns Nothing
             */
            ({ body }) => {
              expect(body.message).toBe('title must be a string.');
            },
          );
      },
    );

    it('stores the road markings on submission and rejects a duplicate' /**
     * Verifies atomic road-marking persistence across concurrent submissions.
     * @returns A promise that resolves after the assertions
     */, async () => {
      const { body: draft } = await request(app.getHttpServer())
        .post('/api/road-permit')
        .send({})
        .expect(201);
      const { caseNumber } = draft;
      draftId = caseNumber;
      const path = `/api/road-permit/${caseNumber}`;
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
      const submissions = await Promise.all([
        request(app.getHttpServer()).post(`${path}/submit`).send(dto),
        request(app.getHttpServer()).post(`${path}/submit`).send(dto),
      ]);
      expect(
        submissions
          .map(
            /**
             * Extracts the HTTP status from each submission response.
             * @param options - The HTTP response
             * @returns The response status
             */
            ({ status }) => status,
          )
          .sort(),
      ).toEqual([201, 409]);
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
  },
);
