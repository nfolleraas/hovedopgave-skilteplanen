import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import { applicationScope } from '../../../test/fixtures/authorization.js';
import { Prisma } from '../../generated/prisma/client.js';
import {
  ApplicationType,
  DocumentType,
  Status,
  TrafficChange,
  Usage,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateRoadPermitData } from './mappers/road-permit.mapper.js';
import { RoadPermitRepository } from './road-permit.repository.js';

const applicationData = {
  title: 'Road work',
  applicantReference: 'ref-1',
  type: ApplicationType.RoadUsePermit,
  trafficChanges: [TrafficChange.SpeedLimitWorkZone],
} satisfies Omit<CreateRoadPermitData, 'roadUsePermit'>;

const permitData = {
  isEvent: false,
  startDate: new Date('2026-11-16'),
  endDate: new Date('2026-11-18'),
  eventStart: null,
  eventEnd: null,
  usage: Usage.Construction,
} satisfies CreateRoadPermitData['roadUsePermit']['create'];

const data: CreateRoadPermitData = {
  ...applicationData,
  roadUsePermit: { create: permitData },
};

const savedDraft = {
  applicantReference: 'Project 007',
  title: 'Road work',
  municipalityName: null,
  materials: [],
  materialDraft: { type: '', quantity: '1', notes: '' },
  usageDetails: {
    usage: '',
    startDate: '',
    endDate: '',
    road: '',
    houseNumberFrom: '',
    houseNumberTo: '',
    postalCode: '',
    city: '',
    locationDescription: '',
  },
  roadMarking: { trafficChanges: [], accessWays: '', trafficPrecautions: [] },
};

describe('RoadPermitRepository', () => {
  const transaction = {
    application: { updateMany: vi.fn(), update: vi.fn() },
    contactPerson: { count: vi.fn() },
    actor: { count: vi.fn() },
    area: { count: vi.fn() },
    roadUsePermit: { create: vi.fn(), update: vi.fn() },
    document: { count: vi.fn() },
  };
  const prisma = {
    applicant: { findUnique: vi.fn() },
    caseWorker: { findUnique: vi.fn() },
    application: {
      create: vi.fn(),
      updateMany: vi.fn(),
      findFirst: vi.fn(),
      findMany: vi.fn(),
    },
    $transaction: vi.fn((run: (tx: typeof transaction) => Promise<unknown>) =>
      run(transaction),
    ),
  };
  const writeRelated = vi.fn<Parameters<RoadPermitRepository['submit']>[3]>();
  let repository: RoadPermitRepository;

  beforeEach(async () => {
    vi.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        RoadPermitRepository,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    repository = module.get(RoadPermitRepository);
  });

  it.each([true, false])(
    'reports applicant existence as %s',
    /**
     * Checks applicant lookup results for existing and missing identifiers.
     * @param exists - Whether Prisma finds the applicant
     * @returns A promise that resolves after verifying the lookup result
     */
    async (exists): Promise<void> => {
      prisma.applicant.findUnique.mockResolvedValue(
        exists ? { uuid: 'applicant-1' } : null,
      );

      await expect(repository.applicantExists('applicant-1')).resolves.toBe(
        exists,
      );
      expect(prisma.applicant.findUnique).toHaveBeenCalledExactlyOnceWith({
        where: { uuid: 'applicant-1' },
        select: { uuid: true },
      });
    },
  );

  it.each([true, false])(
    'reports caseworker existence as %s',
    /**
     * Checks caseworker lookup results for existing and missing employee numbers.
     * @param exists - Whether Prisma finds the caseworker
     * @returns A promise that resolves after verifying the lookup result
     */
    async (exists): Promise<void> => {
      prisma.caseWorker.findUnique.mockResolvedValue(
        exists ? { employeeNumber: 'CW001' } : null,
      );

      await expect(repository.caseWorkerExists('CW001')).resolves.toBe(exists);
      expect(prisma.caseWorker.findUnique).toHaveBeenCalledExactlyOnceWith({
        where: { employeeNumber: 'CW001' },
        select: { employeeNumber: true },
      });
    },
  );

  it('creates an empty application in Draft status', async () => {
    const draft = { caseNumber: 'generated-case', status: Status.Draft };
    prisma.application.create.mockResolvedValue(draft);
    await expect(repository.create('test-applicant')).resolves.toEqual(draft);
    expect(prisma.application.create).toHaveBeenCalledExactlyOnceWith({
      data: {
        applicant: { connect: { uuid: 'test-applicant', isActive: true } },
        title: '',
        applicantReference: '',
        type: ApplicationType.RoadUsePermit,
        status: Status.Draft,
        roadPermitDraft: {},
      },
      select: { caseNumber: true, status: true },
    });
  });

  it('saves corrections only for the owner while changes are required' /**
   * Verifies that correction saves require ownership and change-required status.
   * @returns A promise that resolves after the assertions
   */, async () => {
    prisma.application.updateMany.mockResolvedValue({ count: 1 });
    await expect(
      repository.update(
        'revision',
        savedDraft,
        { applicantId: 'owner' },
        undefined,
        true,
      ),
    ).resolves.toMatchObject({ status: Status.ChangeRequired });
    expect(prisma.application.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            { applicantId: 'owner' },
            { status: Status.ChangeRequired, type: expect.any(Object) },
            { caseNumber: 'revision' },
          ],
        },
      }),
    );
  });

  it('resubmits by updating the existing permit and discarding unfinished values' /**
   * Verifies that resubmission updates the permit and clears the draft snapshot.
   * @returns A promise that resolves after the assertions
   */, async () => {
    transaction.application.updateMany.mockResolvedValue({ count: 1 });
    transaction.area.count.mockResolvedValue(1);
    transaction.contactPerson.count.mockResolvedValue(1);
    transaction.document.count.mockResolvedValue(1);
    transaction.application.update.mockResolvedValue({
      caseNumber: 'revision',
      status: Status.InProgress,
    });
    await repository.submit(
      'revision',
      data,
      { applicantId: 'owner' },
      writeRelated,
      true,
    );
    expect(transaction.application.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            { applicantId: 'owner' },
            { status: Status.ChangeRequired, type: expect.any(Object) },
            { caseNumber: 'revision', applicant: { isActive: true } },
          ],
        },
        data: { status: Status.InProgress },
      }),
    );
    expect(transaction.application.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          roadPermitDraft: Prisma.DbNull,
          trafficCalmingMeasures: { deleteMany: {} },
        }),
      }),
    );
    expect(transaction.roadUsePermit.create).not.toHaveBeenCalled();
    expect(transaction.roadUsePermit.update).toHaveBeenCalledWith({
      where: { caseNumber: 'revision' },
      data: { ...permitData, materials: { deleteMany: {}, create: undefined } },
    });
  });

  it('rejects a revision without an attached sign plan' /**
   * Checks that only sign plans attached to this case satisfy resubmission.
   * @returns A promise that resolves after verifying no permit data was written
   */, async (): Promise<void> => {
    transaction.application.updateMany.mockResolvedValue({ count: 1 });
    transaction.area.count.mockResolvedValue(1);
    transaction.contactPerson.count.mockResolvedValue(1);
    transaction.document.count.mockResolvedValue(0);

    await expect(
      repository.submit(
        'revision',
        data,
        { applicantId: 'owner' },
        writeRelated,
        true,
      ),
    ).rejects.toThrow('At least one completed sign plan is required.');
    expect(transaction.document.count).toHaveBeenCalledExactlyOnceWith({
      where: {
        applicationId: 'revision',
        documentType: DocumentType.SignPlan,
      },
    });
    expect(transaction.application.update).not.toHaveBeenCalled();
    expect(transaction.roadUsePermit.update).not.toHaveBeenCalled();
  });

  it('rejects corrections after status or ownership changes' /**
   * Verifies that stale or non-owner correction writes are rejected.
   * @returns A promise that resolves after the assertions
   */, async () => {
    transaction.application.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      repository.submit(
        'revision',
        data,
        { applicantId: 'wrong-owner' },
        writeRelated,
        true,
      ),
    ).rejects.toThrow('The application is no longer an editable draft.');
    expect(transaction.roadUsePermit.update).not.toHaveBeenCalled();
    prisma.application.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      repository.update(
        'revision',
        savedDraft,
        { applicantId: 'wrong-owner' },
        undefined,
        true,
      ),
    ).rejects.toThrow('The application is no longer an editable draft.');
  });

  it('saves an incomplete draft against its existing case number', async () => {
    prisma.application.updateMany.mockResolvedValue({ count: 1 });
    await expect(
      repository.update('generated-case', savedDraft, applicationScope),
    ).resolves.toEqual({
      caseNumber: 'generated-case',
      status: Status.Draft,
    });
    expect(prisma.application.updateMany).toHaveBeenCalledExactlyOnceWith({
      where: {
        AND: [
          applicationScope,
          {
            type: {
              in: [
                ApplicationType.RoadUsePermit,
                ApplicationType.RoadUsePermitEvent,
              ],
            },
            status: Status.Draft,
            roadUsePermit: null,
          },
          { caseNumber: 'generated-case' },
        ],
      },
      data: {
        title: 'Road work',
        applicantReference: 'Project 007',
        roadPermitDraft: savedDraft,
      },
    });
    expect(prisma.application.create).not.toHaveBeenCalled();
  });

  it('queries only Draft applications and marks the ones the permit form can open', async () => {
    prisma.application.findMany.mockResolvedValue([
      {
        caseNumber: 'draft-1',
        title: 'Road work',
        type: ApplicationType.RoadUsePermit,
        roadUsePermit: null,
      },
      {
        caseNumber: 'draft-2',
        title: 'Linked permit',
        type: ApplicationType.RoadUsePermit,
        roadUsePermit: { applicationId: 'draft-2' },
      },
    ]);

    await expect(repository.findAll(applicationScope)).resolves.toEqual([
      { caseNumber: 'draft-1', title: 'Road work', canResume: true },
      { caseNumber: 'draft-2', title: 'Linked permit', canResume: false },
    ]);
    expect(prisma.application.findMany).toHaveBeenCalledExactlyOnceWith({
      where: { AND: [applicationScope, { status: Status.Draft }] },
      select: {
        caseNumber: true,
        title: true,
        type: true,
        roadUsePermit: { select: { applicationId: true } },
      },
      orderBy: [{ title: 'asc' }, { caseNumber: 'asc' }],
    });
  });

  it('rejects writes against applications outside the editable draft state', async () => {
    prisma.application.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      repository.update('generated-case', savedDraft, applicationScope),
    ).rejects.toThrow('The application is no longer an editable draft.');
  });

  it.each([ApplicationType.RoadUsePermit, ApplicationType.RoadUsePermitEvent])(
    'loads the saved %s draft snapshot and application type by case number',
    async (type) => {
      const draft = {
        caseNumber: 'generated-case',
        type,
        status: Status.Draft,
        roadPermitDraft: savedDraft,
      };
      prisma.application.findFirst.mockResolvedValue(draft);
      await expect(
        repository.findOne('generated-case', applicationScope),
      ).resolves.toEqual(draft);
      expect(prisma.application.findFirst).toHaveBeenCalledExactlyOnceWith({
        where: {
          AND: [
            applicationScope,
            {
              type: {
                in: [
                  ApplicationType.RoadUsePermit,
                  ApplicationType.RoadUsePermitEvent,
                ],
              },
              status: Status.Draft,
              roadUsePermit: null,
            },
            { caseNumber: 'generated-case' },
          ],
        },
        select: {
          caseNumber: true,
          type: true,
          status: true,
          roadPermitDraft: true,
        },
      });
    },
  );

  it('restricts the submission type lookup to the caller scope', /**
   * Checks that an inaccessible draft fails before category validation.
   * @returns A promise resolving after the scoped lookup is verified
   */ async (): Promise<void> => {
    prisma.application.findFirst.mockResolvedValueOnce(null);
    await expect(
      repository.getSubmissionType('hidden', applicationScope, false),
    ).rejects.toThrow('no longer an editable draft');
    expect(prisma.application.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: expect.arrayContaining([
            applicationScope,
            { caseNumber: 'hidden' },
          ]),
        },
      }),
    );
  });

  it('submits the draft and links its permit in one transaction', async () => {
    const application = {
      caseNumber: 'generated-case',
      status: Status.InProgress,
    };
    transaction.application.updateMany.mockResolvedValue({ count: 1 });
    transaction.contactPerson.count.mockResolvedValue(1);
    transaction.application.update.mockResolvedValue(application);
    transaction.area.count.mockResolvedValue(1);

    await expect(
      repository.submit(
        application.caseNumber,
        data,
        applicationScope,
        writeRelated,
      ),
    ).resolves.toEqual(application);
    expect(transaction.application.updateMany).toHaveBeenCalledExactlyOnceWith({
      where: {
        AND: [
          applicationScope,
          {
            type: {
              in: [
                ApplicationType.RoadUsePermit,
                ApplicationType.RoadUsePermitEvent,
              ],
            },
            status: Status.Draft,
            roadUsePermit: null,
          },
          { caseNumber: application.caseNumber, applicant: { isActive: true } },
        ],
      },
      data: { status: Status.InProgress },
    });
    expect(prisma.$transaction).toHaveBeenCalledExactlyOnceWith(
      expect.any(Function),
    );
    expect(writeRelated).toHaveBeenCalledExactlyOnceWith(transaction);
    expect(transaction.application.update).toHaveBeenCalledExactlyOnceWith({
      where: { caseNumber: application.caseNumber, status: Status.InProgress },
      data: { ...applicationData, roadPermitDraft: Prisma.DbNull },
    });
    expect(transaction.roadUsePermit.create).toHaveBeenCalledExactlyOnceWith({
      data: {
        ...permitData,
        applicationId: application.caseNumber,
        application: { connect: { caseNumber: application.caseNumber } },
      },
    });
  });

  it('skips creating a second permit when the draft cannot be claimed', async () => {
    transaction.application.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      repository.submit('generated-case', data, applicationScope, writeRelated),
    ).rejects.toThrow('The application is no longer an editable draft.');
    expect(transaction.application.update).not.toHaveBeenCalled();
    expect(transaction.roadUsePermit.create).not.toHaveBeenCalled();
  });

  it('rejects a draft without areas before writing the permit', async () => {
    transaction.application.updateMany.mockResolvedValue({ count: 1 });
    transaction.area.count.mockResolvedValue(0);

    await expect(
      repository.submit('generated-case', data, applicationScope, writeRelated),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'AREAS_REQUIRED' }),
    });
    expect(transaction.area.count).toHaveBeenCalledExactlyOnceWith({
      where: { applicationId: 'generated-case' },
    });
    expect(transaction.application.update).not.toHaveBeenCalled();
    expect(transaction.roadUsePermit.create).not.toHaveBeenCalled();
  });

  it('accepts a private actor as their own contact', /**
   * Verifies that private actors need no separate contact record.
   * @returns A promise resolving after submission succeeds.
   */ async () => {
    transaction.application.updateMany.mockResolvedValue({ count: 1 });
    transaction.area.count.mockResolvedValue(1);
    transaction.contactPerson.count.mockResolvedValue(0);
    transaction.actor.count.mockResolvedValue(1);
    transaction.application.update.mockResolvedValue({
      caseNumber: 'generated-case',
      status: Status.InProgress,
    });
    await repository.submit(
      'generated-case',
      data,
      applicationScope,
      writeRelated,
    );
    expect(transaction.actor.count).toHaveBeenCalledWith({
      where: {
        applications: { some: { caseNumber: 'generated-case' } },
        role: 'Private',
      },
    });
  });

  it('rejects a submission without a contact person', async () => {
    transaction.application.updateMany.mockResolvedValue({ count: 1 });
    transaction.area.count.mockResolvedValue(1);
    transaction.contactPerson.count.mockResolvedValue(0);
    await expect(
      repository.submit('generated-case', data, applicationScope, writeRelated),
    ).rejects.toMatchObject({
      response: { code: 'CONTACT_PERSON_REQUIRED' },
    });
    expect(transaction.contactPerson.count).toHaveBeenCalledExactlyOnceWith({
      where: { applicationId: 'generated-case' },
    });
    expect(transaction.application.update).not.toHaveBeenCalled();
    expect(transaction.roadUsePermit.create).not.toHaveBeenCalled();
  });

  /**
   * Verifies that an invalid runtime caller cannot start a submission.
   * @returns A promise that resolves after verifying the rejected call
   */
  async function verifyMissingRelatedWrites(): Promise<void> {
    await expect(
      // @ts-expect-error Deliberately omit the required callback at runtime.
      repository.submit('generated-case', data, applicationScope),
    ).rejects.toThrow('Road-permit submission requires related record writes.');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  }

  it('rejects submission without related writes', verifyMissingRelatedWrites);

  it('rejects the transaction when the permit write fails', async () => {
    const error = new Error('Permit write failed');
    transaction.application.updateMany.mockResolvedValue({ count: 1 });
    transaction.contactPerson.count.mockResolvedValue(1);
    transaction.application.update.mockResolvedValue({
      caseNumber: 'generated-case',
    });
    transaction.area.count.mockResolvedValue(1);
    transaction.roadUsePermit.create.mockRejectedValue(error);

    await expect(
      repository.submit('generated-case', data, applicationScope, writeRelated),
    ).rejects.toBe(error);
  });
});
