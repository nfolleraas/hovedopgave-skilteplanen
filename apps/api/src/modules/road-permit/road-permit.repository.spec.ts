import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import { applicationScope } from '../../../test/fixtures/authorization.js';
import { Prisma } from '../../generated/prisma/client.js';
import {
  ApplicationType,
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
  eventStart: new Date('2026-11-16'),
  eventEnd: new Date('2026-11-18'),
  usage: Usage.Construction,
} satisfies CreateRoadPermitData['roadUsePermit']['create'];

const data: CreateRoadPermitData = {
  ...applicationData,
  roadUsePermit: { create: permitData },
};

const savedDraft = {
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
    area: { count: vi.fn() },
    roadUsePermit: { create: vi.fn() },
  };
  const prisma = {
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
      data: { title: 'Road work', roadPermitDraft: savedDraft },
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
      repository.submit(application.caseNumber, data, applicationScope),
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
      repository.submit('generated-case', data, applicationScope),
    ).rejects.toThrow('The application is no longer an editable draft.');
    expect(transaction.application.update).not.toHaveBeenCalled();
    expect(transaction.roadUsePermit.create).not.toHaveBeenCalled();
  });

  it('rejects a draft without areas before writing the permit', async () => {
    transaction.application.updateMany.mockResolvedValue({ count: 1 });
    transaction.area.count.mockResolvedValue(0);

    await expect(
      repository.submit('generated-case', data, applicationScope),
    ).rejects.toMatchObject({
      response: expect.objectContaining({ code: 'AREAS_REQUIRED' }),
    });
    expect(transaction.area.count).toHaveBeenCalledExactlyOnceWith({
      where: { applicationId: 'generated-case' },
    });
    expect(transaction.application.update).not.toHaveBeenCalled();
    expect(transaction.roadUsePermit.create).not.toHaveBeenCalled();
  });

  it('rejects a submission without a contact person', async () => {
    transaction.application.updateMany.mockResolvedValue({ count: 1 });
    transaction.area.count.mockResolvedValue(1);
    transaction.contactPerson.count.mockResolvedValue(0);
    await expect(
      repository.submit('generated-case', data, applicationScope),
    ).rejects.toMatchObject({
      response: { code: 'CONTACT_PERSON_REQUIRED' },
    });
    expect(transaction.contactPerson.count).toHaveBeenCalledExactlyOnceWith({
      where: { applicationId: 'generated-case' },
    });
    expect(transaction.application.update).not.toHaveBeenCalled();
    expect(transaction.roadUsePermit.create).not.toHaveBeenCalled();
  });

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
      repository.submit('generated-case', data, applicationScope),
    ).rejects.toBe(error);
  });
});
