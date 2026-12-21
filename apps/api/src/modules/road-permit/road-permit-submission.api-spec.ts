import { randomInt, randomUUID } from 'node:crypto';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { roadPermitSubmission } from '../../../test/fixtures/road-permit.js';
import { AppModule } from '../../app.module.js';
import {
  ActorRole,
  ApplicantType,
  Availability,
  DocumentType,
  SignPlanType,
  Status,
} from '../../generated/prisma/enums.js';
import { ActorsService } from '../actors/actors.service.js';
import { AreasService } from '../areas/areas.service.js';
import {
  documentRetentionMs,
  readDocumentUploads,
} from '../documents/document-uploads.validation.js';
import { DocumentsService } from '../documents/documents.service.js';
import type { DocumentDraftReferenceDto } from '../documents/dto/document-draft-reference.dto.js';
import type { DocumentUploadTrackingDto } from '../documents/dto/document-upload-tracking.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { R2Service } from '../r2/r2.service.js';
import type { CreateRoadPermitDto } from './dto/create-road-permit.dto.js';
import { mapCreateRoadPermit } from './mappers/road-permit.mapper.js';
import { RoadPermitRepository } from './road-permit.repository.js';

interface SubmissionFixture {
  caseNumber: string;
  dto: CreateRoadPermitDto;
  document: DocumentDraftReferenceDto;
}

describe.skipIf(!process.env.DATABASE_URL)(
  'Atomic submission with R2 uploads',
  /**
   * Registers database tests for atomic submission and private upload retention.
   * @returns Nothing after registering the integration tests
   */ () => {
    let app: INestApplication;
    let prisma: PrismaService;
    let permits: RoadPermitRepository;
    let uploads: DocumentsService;
    let actors: ActorsService;
    let areas: AreasService;
    let applicantId: string;
    const cases: string[] = [];
    const r2 = {
      upload: vi.fn(),
      delete: vi.fn(),
      list: vi.fn(),
      download: vi.fn(),
    };

    beforeAll(
      /**
       * Starts the API with real database access and isolated object storage.
       * @returns A promise that resolves when the application is ready
       */ async () => {
        vi.stubEnv('R2_BUCKET_NAME', 'test-private-documents');
        vi.stubEnv('NODE_ENV', 'development');
        const module = await Test.createTestingModule({ imports: [AppModule] })
          .overrideProvider(R2Service)
          .useValue(r2)
          .compile();
        app = module.createNestApplication();
        app.setGlobalPrefix('api');
        app.useGlobalPipes(
          new ValidationPipe({
            transform: true,
            whitelist: true,
            forbidNonWhitelisted: true,
          }),
        );
        await app.init();
        prisma = module.get(PrismaService);
        permits = module.get(RoadPermitRepository);
        uploads = module.get(DocumentsService);
        actors = module.get(ActorsService);
        areas = module.get(AreasService);
      },
    );

    beforeEach(
      /**
       * Creates an isolated draft owner and resets storage mocks.
       * @returns Nothing after restoring the storage responses
       */ async () => {
        applicantId = randomUUID();
        await prisma.applicant.create({
          data: {
            uuid: applicantId,
            name: 'Draft owner',
            type: ApplicantType.Private,
            phoneNumber: '12345678',
            email: `${applicantId}@example.test`,
          },
        });
        vi.stubEnv('DEV_PROFILE_APPLICANT_ID', applicantId);
        vi.clearAllMocks();
        r2.upload.mockResolvedValue({});
        r2.delete.mockResolvedValue({});
        r2.list.mockResolvedValue({ Contents: [] });
        r2.download.mockResolvedValue({
          Body: {
            transformToByteArray: /**
             * Returns deterministic file bytes from the mocked storage response.
             * @returns A promise that resolves with the downloaded fixture bytes
             */ async () => new Uint8Array([1, 2, 3]),
          },
        });
      },
    );

    afterEach(
      /**
       * Removes each test application and its related fixture records.
       * @returns A promise that resolves after database cleanup
       */ async () => {
        const applicantIds = [applicantId];
        const addressIds: string[] = [];
        for (const caseNumber of cases.splice(0)) {
          const application = await prisma.application.findUnique({
            where: { caseNumber },
            include: { actors: true, applicant: true },
          });
          if (!application) continue;
          if (application.applicantId)
            applicantIds.push(application.applicantId);
          if (application.applicant?.addressId)
            addressIds.push(application.applicant.addressId);
          addressIds.push(
            ...application.actors.map(
              /**
               * Selects the actor address for fixture cleanup.
               * @param actor - The actor created by the test application
               * @returns The actor's address identifier
               */ (actor) => actor.addressId,
            ),
          );
          const actorIds = application.actors.map(
            /**
             * Selects the actor identifier for fixture cleanup.
             * @param actor - The actor created by the test application
             * @returns The actor identifier
             */ (actor) => actor.uuid,
          );
          await prisma.contactPerson.deleteMany({
            where: { applicationId: caseNumber },
          });
          await prisma.material.deleteMany({
            where: { roadUsePermitId: caseNumber },
          });
          const storedAreas = await prisma.area.findMany({
            where: { applicationId: caseNumber },
          });
          await prisma.area.deleteMany({
            where: { applicationId: caseNumber },
          });
          await prisma.areaDetail.deleteMany({
            where: {
              uuid: {
                in: storedAreas.flatMap(
                  /**
                   * Selects an optional area-detail identifier for fixture cleanup.
                   * @param area - The stored area created by the test
                   * @returns The detail identifier or an empty list when absent
                   */ (area) => area.areaDetailId ?? [],
                ),
              },
            },
          });
          await prisma.areaSize.deleteMany({
            where: {
              uuid: {
                in: storedAreas.flatMap(
                  /**
                   * Selects an optional area-size identifier for fixture cleanup.
                   * @param area - The stored area created by the test
                   * @returns The size identifier or an empty list when absent
                   */ (area) => area.areaSizeId ?? [],
                ),
              },
            },
          });
          await prisma.trafficCalmingMeasure.deleteMany({
            where: { applicationId: caseNumber },
          });
          await prisma.application.delete({ where: { caseNumber } });
          await prisma.actor.deleteMany({ where: { uuid: { in: actorIds } } });
        }
        await prisma.applicant.deleteMany({
          where: { uuid: { in: applicantIds } },
        });
        await prisma.address.deleteMany({
          where: { uuid: { in: addressIds } },
        });
      },
    );

    afterAll(
      /**
       * Closes the test application and restores stubbed environment values.
       * @returns A promise that resolves after application shutdown
       */ async () => {
        await app?.close();
        vi.unstubAllEnvs();
      },
    );

    /**
     * Uploads a sign plan through the application upload boundary.
     * @param applicationId - The draft receiving the private upload
     * @returns Completed document display metadata
     */
    async function uploadSignPlan(
      applicationId: string,
    ): Promise<DocumentDraftReferenceDto> {
      const response = await request(app.getHttpServer())
        .post('/api/documents/uploads')
        .field('applicationId', applicationId)
        .field('name', 'Marking plan')
        .field('documentType', DocumentType.SignPlan)
        .field('signPlanType', SignPlanType.AttachSpecificMarkingPlan)
        .attach('file', Buffer.from('drawing'), {
          filename: 'plan.pdf',
          contentType: 'application/pdf',
        })
        .expect(201);
      return response.body as DocumentDraftReferenceDto;
    }

    /**
     * Starts an isolated application with a local actor and a completed private upload.
     * @returns The application ID and its complete submission snapshot
     */
    async function fixture(): Promise<SubmissionFixture> {
      const { caseNumber } = await permits.create(applicantId);
      cases.push(caseNumber);
      const document = await uploadSignPlan(caseNumber);
      const dto: CreateRoadPermitDto = {
        ...roadPermitSubmission,
        areas: [
          ...(roadPermitSubmission.areas ?? []),
          {
            ...(roadPermitSubmission.areas?.[0] ?? {}),
            uuid: 'local-area-2',
            roadName: 'Second road',
            isManual: true,
          },
        ],
        applicant: {
          ...roadPermitSubmission.applicant,
          email: `${randomUUID()}@example.com`,
          cvr: String(randomInt(10000000, 100000000)),
        },
        actors: [
          {
            uuid: randomUUID(),
            role: ActorRole.Contractor,
            name: 'Atomic actor',
            phoneNumber: '12345678',
            email: `${randomUUID()}@example.com`,
            cvrNumber: '12345678',
            department: 'Construction',
            contactPerson: {
              name: 'Anna Jensen',
              email: 'anna@example.com',
              phoneNumber: '87654321',
              availability: Availability.Day,
            },
            address: {
              street: `Atomic street ${caseNumber}`,
              houseNumber: '1',
              postalCode: '5000',
              city: 'Odense',
            },
          },
        ],
        documents: [document],
      };
      return { caseNumber, dto, document };
    }

    /**
     * Loads trusted receipts for assertions without reading environment files.
     * @param caseNumber - The application to inspect
     * @returns The application's persisted upload receipts
     */
    async function receipts(
      caseNumber: string,
    ): Promise<DocumentUploadTrackingDto[]> {
      const application = await prisma.application.findUniqueOrThrow({
        where: { caseNumber },
      });
      return readDocumentUploads(application.documentUploads);
    }

    /**
     * Moves an upload's cleanup deadline into the past for deterministic retention checks.
     * @param caseNumber - The owning application
     * @returns A promise that resolves after adjusting the receipt deadline
     */
    async function expire(caseNumber: string): Promise<void> {
      const metadata = await receipts(caseNumber);
      for (const upload of metadata)
        upload.cleanupAfter = new Date(0).toISOString();
      await prisma.application.update({
        where: { caseNumber },
        data: { documentUploads: JSON.parse(JSON.stringify(metadata)) },
      });
    }

    it('saves and restores incomplete actor and contact drafts without creating records', /**
     * Checks that incomplete actor snapshots restore without creating records.
     * @returns A promise that resolves after checking restoration and submission rejection
     */ async () => {
      const { caseNumber } = await permits.create(applicantId);
      cases.push(caseNumber);
      const snapshot = {
        actors: [
          {
            uuid: 'local',
            name: '',
            address: { street: '' },
            contactPerson: { email: '' },
          },
        ],
        applicant: { name: '' },
        documents: [],
      };
      await request(app.getHttpServer())
        .patch(`/api/road-permit/${caseNumber}`)
        .send(snapshot)
        .expect(200);
      const restored = await request(app.getHttpServer())
        .get(`/api/road-permit/${caseNumber}`)
        .expect(200);
      expect(restored.body.roadPermitDraft).toEqual(snapshot);
      expect(
        await prisma.actor.count({
          where: { applications: { some: { caseNumber } } },
        }),
      ).toBe(0);
      await request(app.getHttpServer())
        .post(`/api/road-permit/${caseNumber}/submit`)
        .send({ ...roadPermitSubmission, ...snapshot })
        .expect(400);
    });

    it('restores complete areas and unfinished editor input without creating area records', /**
     * Checks that unfinished area input restores without creating area records.
     * @returns A promise that resolves after verifying restoration and malformed input rejection
     */ async () => {
      const { caseNumber, dto } = await fixture();
      const snapshot = {
        ...dto,
        areaDraft: {
          entries: [
            { key: 'local-area-1', saved: dto.areas?.[0], source: 'search' },
            { key: 'new-3', saved: null, source: 'manual' },
          ],
          activeKey: 'new-3',
          draft: { roadName: 'Unfinished road', lengthInMeters: '1,' },
          showErrors: false,
          pendingKey: null,
          nextTempId: 4,
        },
      };
      await request(app.getHttpServer())
        .patch(`/api/road-permit/${caseNumber}`)
        .send(snapshot)
        .expect(200);
      const restored = await request(app.getHttpServer())
        .get(`/api/road-permit/${caseNumber}`)
        .expect(200);
      expect(restored.body.roadPermitDraft).toEqual(snapshot);
      expect(
        await prisma.area.count({ where: { applicationId: caseNumber } }),
      ).toBe(0);
      await request(app.getHttpServer())
        .patch(`/api/road-permit/${caseNumber}`)
        .send({
          ...snapshot,
          areaDraft: {
            ...snapshot.areaDraft,
            draft: { lengthInMeters: { invalid: true } },
          },
        })
        .expect(400);
      const unchanged = await request(app.getHttpServer())
        .get(`/api/road-permit/${caseNumber}`)
        .expect(200);
      expect(unchanged.body.roadPermitDraft).toEqual(snapshot);
    });

    it('rejects missing, incomplete, duplicate, or invalid areas before any submission writes', /**
     * Checks that invalid area selections fail before submission writes.
     * @returns A promise that resolves after verifying validation and unchanged records
     */ async () => {
      const { caseNumber, dto } = await fixture();
      await request(app.getHttpServer())
        .post(`/api/road-permit/${caseNumber}/submit`)
        .send({ ...dto, areas: [] })
        .expect(422);
      for (const invalidAreas of [
        [{ uuid: 'partial', roadName: 'Draft road' }],
        [{ ...dto.areas?.[0], lengthInMeters: 0 }],
        [{ ...dto.areas?.[0], roadSection: 'Unknown' }],
        [dto.areas?.[0], dto.areas?.[0]],
        [{ ...dto.areas?.[0], direction: 'Along' }],
      ]) {
        await request(app.getHttpServer())
          .post(`/api/road-permit/${caseNumber}/submit`)
          .send({ ...dto, areas: invalidAreas })
          .expect(400);
      }
      expect(
        await prisma.area.count({ where: { applicationId: caseNumber } }),
      ).toBe(0);
      expect(
        await prisma.document.count({ where: { applicationId: caseNumber } }),
      ).toBe(0);
      expect(
        await prisma.actor.count({
          where: { applications: { some: { caseNumber } } },
        }),
      ).toBe(0);
      expect(
        await prisma.application.findUniqueOrThrow({ where: { caseNumber } }),
      ).toMatchObject({ status: 'Draft' });
    });

    it('restores server-owned preview metadata instead of trusting client-supplied URLs', /**
     * Checks that saved document previews use server-owned upload metadata.
     * @returns A promise that resolves after verifying the restored document reference
     */ async () => {
      const { caseNumber, dto, document } = await fixture();
      await request(app.getHttpServer())
        .patch(`/api/road-permit/${caseNumber}`)
        .send({
          ...dto,
          documents: [
            {
              ...document,
              name: 'Forged',
              url: 'https://other.example.com/file',
            },
          ],
        })
        .expect(200);
      const restored = await request(app.getHttpServer())
        .get(`/api/road-permit/${caseNumber}`)
        .expect(200);
      expect(restored.body.roadPermitDraft.documents).toEqual([document]);
    });

    it('creates only a receipt before submission and previews its private object within the application scope', /**
     * Checks that staged uploads create receipts and enforce preview scope.
     * @returns A promise that resolves after verifying storage metadata and preview access
     */ async () => {
      const { caseNumber, document } = await fixture();
      expect(
        await prisma.document.count({ where: { applicationId: caseNumber } }),
      ).toBe(0);
      const [upload] = await receipts(caseNumber);
      expect(upload).toMatchObject({
        completed: true,
        saved: false,
        deleting: false,
      });
      expect(r2.upload).toHaveBeenCalledWith(
        upload.r2ObjectKey,
        Buffer.from('drawing'),
        'application/pdf',
        'test-private-documents',
      );
      await request(app.getHttpServer()).get(document.url).expect(200);
      await request(app.getHttpServer())
        .get(
          `/api/documents/uploads/${document.uuid}/file?applicationId=another-case`,
        )
        .expect(404);
    });

    it('rolls back area, detail, size, actor, contact, document and permit writes, restores the snapshot, and safely retries', /**
     * Checks that failed submissions roll back every related write and allow retry.
     * @returns A promise that resolves after verifying rollback and successful retry
     */ async () => {
      const { caseNumber, dto, document } = await fixture();
      await request(app.getHttpServer())
        .patch(`/api/road-permit/${caseNumber}`)
        .send(dto)
        .expect(200);
      const createdDetailIds: string[] = [];
      const createdSizeIds: string[] = [];
      const municipalityName = dto.municipalityName;
      if (!municipalityName)
        throw new Error('The fixture requires a municipality.');
      const municipality = await prisma.municipality.findFirstOrThrow({
        where: { name: municipalityName },
      });
      const invalid = mapCreateRoadPermit(dto, municipality.id);
      invalid.roadUsePermit.create.endDate = new Date(Number.NaN);
      await expect(
        permits.submit(
          caseNumber,
          invalid,
          /**
           * Writes related submission records before the deliberately invalid permit.
           * @param transaction - The transaction shared by all submission writes
           * @returns A promise that resolves after creating the related records
           */ async (transaction) => {
            await uploads.attach(transaction, caseNumber, dto.documents ?? []);
            await areas.createForSubmission(
              transaction,
              areas.prepareSubmission(
                caseNumber,
                'RoadUsePermit',
                dto.areas ?? [],
              ),
            );
            const writtenAreas = await transaction.area.findMany({
              where: { applicationId: caseNumber },
            });
            createdDetailIds.push(
              ...writtenAreas.flatMap(
                /**
                 * Selects optional detail identifiers to verify transaction rollback.
                 * @param area - An area created inside the submission transaction
                 * @returns The detail identifier or an empty list when absent
                 */ (area) => area.areaDetailId ?? [],
              ),
            );
            createdSizeIds.push(
              ...writtenAreas.flatMap(
                /**
                 * Selects optional size identifiers to verify transaction rollback.
                 * @param area - An area created inside the submission transaction
                 * @returns The size identifier or an empty list when absent
                 */ (area) => area.areaSizeId ?? [],
              ),
            );
            await actors.createForSubmission(
              transaction,
              caseNumber,
              dto.actors ?? [],
            );
          },
        ),
      ).rejects.toThrow('Invalid Date');
      expect(createdDetailIds).toHaveLength(2);
      expect(createdSizeIds).toHaveLength(2);
      expect(
        await prisma.areaSize.count({
          where: { uuid: { in: createdSizeIds } },
        }),
      ).toBe(0);
      expect(
        await prisma.areaDetail.count({
          where: { uuid: { in: createdDetailIds } },
        }),
      ).toBe(0);
      const restored = await request(app.getHttpServer())
        .get(`/api/road-permit/${caseNumber}`)
        .expect(200);
      expect(restored.body).toMatchObject({
        status: Status.Draft,
        roadPermitDraft: dto,
      });
      expect(
        await prisma.actor.count({ where: { email: dto.actors?.[0].email } }),
      ).toBe(0);
      expect(
        await prisma.address.count({
          where: { street: dto.actors?.[0].address.street },
        }),
      ).toBe(0);
      expect(
        await prisma.applicant.count({ where: { email: dto.applicant.email } }),
      ).toBe(0);
      expect(
        await prisma.document.findUnique({ where: { uuid: document.uuid } }),
      ).toBeNull();
      expect(
        await prisma.signPlan.findUnique({
          where: { documentId: document.uuid },
        }),
      ).toBeNull();
      const application = await prisma.application.findUniqueOrThrow({
        where: { caseNumber },
        include: {
          contactPersons: true,
          areas: true,
          trafficCalmingMeasures: true,
          roadUsePermit: true,
        },
      });
      expect(application).toMatchObject({
        status: Status.Draft,
        applicantId,
        contactPersons: [],
        areas: [],
        trafficCalmingMeasures: [],
        roadUsePermit: null,
      });
      expect(
        await prisma.area.count({ where: { applicationId: caseNumber } }),
      ).toBe(0);
      expect((await receipts(caseNumber))[0].completed).toBe(true);
      expect(r2.delete).not.toHaveBeenCalled();
      await request(app.getHttpServer())
        .post(`/api/road-permit/${caseNumber}/submit`)
        .send(restored.body.roadPermitDraft)
        .expect(201);
      await request(app.getHttpServer())
        .post(`/api/road-permit/${caseNumber}/submit`)
        .send(dto)
        .expect(409);
      expect(
        await prisma.actor.count({
          where: { applications: { some: { caseNumber } } },
        }),
      ).toBe(1);
      expect(
        await prisma.document.count({ where: { applicationId: caseNumber } }),
      ).toBe(1);
      expect(
        await prisma.contactPerson.findFirstOrThrow({
          where: { applicationId: caseNumber },
        }),
      ).toMatchObject({
        name: 'Anna Jensen',
        email: 'anna@example.com',
        phoneNumber: '87654321',
        availability: Availability.Day,
      });
      expect(
        await prisma.application.findUniqueOrThrow({ where: { caseNumber } }),
      ).toMatchObject({
        status: Status.InProgress,
        roadPermitDraft: null,
        documentUploads: [],
      });
      const committedAreas = await prisma.area.findMany({
        where: { applicationId: caseNumber },
        include: { areaDetail: true, areaSize: true },
      });
      expect(committedAreas).toHaveLength(2);
      expect(committedAreas).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            roadName: 'Adamsgade',
            isManual: false,
            areaDetail: expect.objectContaining({
              roadSection: 'Pavement',
              roadSide: 'Right',
            }),
            areaSize: expect.objectContaining({
              lengthInMeters: 18,
              widthInMeters: 0.6,
              areaInSquareMeters: expect.closeTo(10.8),
            }),
          }),
          expect.objectContaining({ roadName: 'Second road', isManual: true }),
        ]),
      );
      await request(app.getHttpServer()).get(document.url).expect(200);
    });

    it('keeps saved documents beyond seven days and resets the grace period when a reference is removed', /**
     * Checks that saved references protect uploads and removal resets retention.
     * @returns A promise that resolves after verifying retention and later submission
     */ async () => {
      const { caseNumber, dto } = await fixture();
      await request(app.getHttpServer())
        .patch(`/api/road-permit/${caseNumber}`)
        .send(dto)
        .expect(200);
      expect((await receipts(caseNumber))[0]).toMatchObject({
        saved: true,
        cleanupAfter: null,
      });
      await expire(caseNumber);
      await uploads.cleanup();
      expect(r2.delete).not.toHaveBeenCalled();
      await request(app.getHttpServer())
        .patch(`/api/road-permit/${caseNumber}`)
        .send({ ...dto, documents: [] })
        .expect(200);
      const [removed] = await receipts(caseNumber);
      expect(removed.saved).toBe(false);
      expect(new Date(removed.cleanupAfter ?? '').getTime()).toBeGreaterThan(
        Date.now() + documentRetentionMs - 10000,
      );
      await request(app.getHttpServer())
        .patch(`/api/road-permit/${caseNumber}`)
        .send(dto)
        .expect(200);
      await expire(caseNumber);
      await request(app.getHttpServer())
        .post(`/api/road-permit/${caseNumber}/submit`)
        .send(dto)
        .expect(201);
    });

    it('cleans a saved document omitted at submission without another draft save', /**
     * Verifies that an omitted saved upload expires while the attached upload remains available.
     * @returns A promise that resolves after checking retention and both previews
     */ async () => {
      const { caseNumber, dto } = await fixture();
      const omitted = await uploads.upload(
        {
          name: 'Photo',
          applicationId: caseNumber,
          documentType: DocumentType.Other,
        },
        {
          buffer: Buffer.from('image'),
          originalname: 'photo.png',
          mimetype: 'image/png',
        } as Express.Multer.File,
      );
      await request(app.getHttpServer())
        .patch(`/api/road-permit/${caseNumber}`)
        .send({ ...dto, documents: [...(dto.documents ?? []), omitted] })
        .expect(200);
      await request(app.getHttpServer())
        .post(`/api/road-permit/${caseNumber}/submit`)
        .send(dto)
        .expect(201);
      const [remaining] = await receipts(caseNumber);
      expect(remaining).toMatchObject({ uuid: omitted.uuid, saved: false });
      expect(new Date(remaining.cleanupAfter ?? '').getTime()).toBeGreaterThan(
        Date.now() + documentRetentionMs - 10000,
      );
      await expire(caseNumber);
      await uploads.cleanup();
      expect(await receipts(caseNumber)).toEqual([]);
      await request(app.getHttpServer()).get(omitted.url).expect(404);
      const attached = await prisma.document.findFirstOrThrow({
        where: { applicationId: caseNumber },
      });
      await request(app.getHttpServer()).get(attached.url).expect(200);
    });

    it('rejects foreign, incomplete and duplicate upload references without submission records', /**
     * Checks that foreign, incomplete and duplicate upload references are rejected.
     * @returns A promise that resolves after verifying rejection without submission records
     */ async () => {
      const first = await fixture();
      const second = await fixture();
      for (const references of [
        [second.document],
        [first.document, first.document],
      ]) {
        await request(app.getHttpServer())
          .post(`/api/road-permit/${first.caseNumber}/submit`)
          .send({ ...first.dto, documents: references })
          .expect(400);
      }
      const metadata = await receipts(first.caseNumber);
      metadata[0].completed = false;
      await prisma.application.update({
        where: { caseNumber: first.caseNumber },
        data: { documentUploads: JSON.parse(JSON.stringify(metadata)) },
      });
      await request(app.getHttpServer())
        .post(`/api/road-permit/${first.caseNumber}/submit`)
        .send(first.dto)
        .expect(400);
      expect(
        await prisma.actor.count({
          where: { applications: { some: { caseNumber: first.caseNumber } } },
        }),
      ).toBe(0);
      expect(
        await prisma.document.count({
          where: { applicationId: first.caseNumber },
        }),
      ).toBe(0);
    });

    it('commits explicit contacts and multiple documents exactly once under concurrent submission', /**
     * Checks that concurrent submissions commit contacts and documents once.
     * @returns A promise that resolves after verifying the single successful submission
     */ async () => {
      const { caseNumber, dto } = await fixture();
      const other = await uploads.upload(
        {
          name: 'Photo',
          applicationId: caseNumber,
          documentType: DocumentType.Other,
          signPlanType: 'invalid-sign-plan-type',
        },
        {
          buffer: Buffer.from('image'),
          originalname: 'photo.png',
          mimetype: 'image/png',
        } as Express.Multer.File,
      );
      dto.documents?.push(other);
      if (!dto.actors?.[0]) throw new Error('Missing fixture actor.');
      dto.actors[0].contactPerson = {
        name: 'Anna Jensen',
        email: 'anna@example.com',
        phoneNumber: '87654321',
        availability: Availability.Day,
      };
      const results = await Promise.all([
        request(app.getHttpServer())
          .post(`/api/road-permit/${caseNumber}/submit`)
          .send(dto),
        request(app.getHttpServer())
          .post(`/api/road-permit/${caseNumber}/submit`)
          .send(dto),
      ]);
      expect(
        results
          .map(
            /**
             * Selects the HTTP status for each concurrent submission response.
             * @param result - The response from a submission request
             * @returns The response status code
             */ (result) => result.status,
          )
          .sort(),
      ).toEqual([201, 409]);
      expect(
        await prisma.document.count({ where: { applicationId: caseNumber } }),
      ).toBe(2);
      expect(
        await prisma.document.findUniqueOrThrow({
          where: { uuid: other.uuid },
          include: { signPlan: true },
        }),
      ).toMatchObject({ signPlan: null });
      expect(
        await prisma.contactPerson.findFirstOrThrow({
          where: { applicationId: caseNumber },
        }),
      ).toMatchObject(dto.actors[0].contactPerson);
      expect(r2.upload).toHaveBeenCalledTimes(2);
    });

    it('retains failed cleanup receipts for retry and never cleans attached files', /**
     * Checks that failed cleanup remains retryable and protects attached files.
     * @returns A promise that resolves after verifying cleanup retry and attached records
     */ async () => {
      const orphan = await fixture();
      const submitted = await fixture();
      await request(app.getHttpServer())
        .post(`/api/road-permit/${submitted.caseNumber}/submit`)
        .send(submitted.dto)
        .expect(201);
      const attached = await prisma.document.findFirstOrThrow({
        where: { applicationId: submitted.caseNumber },
      });
      r2.list.mockResolvedValue({
        Contents: [{ Key: attached.r2ObjectKey, LastModified: new Date(0) }],
      });
      await expire(orphan.caseNumber);
      r2.delete.mockRejectedValueOnce(new Error('Storage unavailable'));
      await expect(uploads.cleanup()).rejects.toThrow('Storage unavailable');
      expect((await receipts(orphan.caseNumber))[0].deleting).toBe(true);
      await request(app.getHttpServer())
        .patch(`/api/road-permit/${orphan.caseNumber}`)
        .send(orphan.dto)
        .expect(400);
      await uploads.cleanup();
      expect(await receipts(orphan.caseNumber)).toEqual([]);
      expect(r2.delete).not.toHaveBeenCalledWith(
        attached.r2ObjectKey,
        'test-private-documents',
      );
      expect(
        await prisma.document.count({
          where: { applicationId: submitted.caseNumber },
        }),
      ).toBe(1);
    });

    it('cleans an old object after its application is deleted', /**
     * Checks that cleanup removes old uploads after their application is deleted.
     * @returns A promise that resolves after verifying the storage deletion
     */ async () => {
      const { caseNumber } = await fixture();
      const [upload] = await receipts(caseNumber);
      await prisma.application.delete({ where: { caseNumber } });
      r2.list.mockResolvedValue({
        Contents: [{ Key: upload.r2ObjectKey, LastModified: new Date(0) }],
      });
      await uploads.cleanup();
      expect(r2.delete).toHaveBeenCalledWith(
        upload.r2ObjectKey,
        'test-private-documents',
      );
    });
  },
);
