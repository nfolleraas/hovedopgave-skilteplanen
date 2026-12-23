import type { Prisma } from '../../generated/prisma/client.js';
import {
  ApplicantType,
  ApplicationType,
  Status,
  TrafficChange,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ApplicationsRepository } from './applications.repository.js';

describe('ApplicationsRepository' /**
 * Registers tests for application persistence.
 * @returns Nothing
 */, () => {
  const create = vi.fn();
  const update = vi.fn();
  const deleteApplication = vi.fn();
  const findUnique = vi.fn();
  const findMany = vi.fn();
  const findFirst = vi.fn();
  let repository: ApplicationsRepository;

  const data: Prisma.ApplicationCreateInput = {
    caseNumber: 'CASE-123',
    title: 'Test application',
    applicantReference: 'REF-123',
    type: ApplicationType.RoadUsePermit,
    trafficChanges: [TrafficChange.SpeedLimitWorkZone],
    applicant: {
      create: {
        name: 'Test Applicant',
        type: ApplicantType.Private,
        phoneNumber: '12345678',
        email: 'applicant@example.com',
        mitIdKey: 'test-mit-id',
        address: {
          create: {
            street: 'Testvej',
            houseNumber: '1',
            postalCode: '5000',
            city: 'Odense',
          },
        },
      },
    },
  };

  beforeEach(
    /**
     * Resets repository mocks before each test.
     * @returns Nothing
     */
    () => {
      create.mockReset();
      update.mockReset();
      deleteApplication.mockReset();
      findUnique.mockReset();
      findMany.mockReset();
      findFirst.mockReset();
      repository = new ApplicationsRepository({
        application: {
          create,
          update,
          delete: deleteApplication,
          findUnique,
          findMany,
          findFirst,
        },
      } as unknown as PrismaService);
    },
  );

  it('creates an application and returns the saved record', async () => {
    const saved = { caseNumber: 'CASE-123', title: 'Test application' };
    create.mockResolvedValue(saved);

    await expect(repository.create(data)).resolves.toBe(saved);
    expect(create).toHaveBeenCalledExactlyOnceWith({ data });
  });

  it('updates an application using its case number', async () => {
    const changes = { title: 'Updated application' };
    const saved = { caseNumber: 'CASE-123', ...changes };
    update.mockResolvedValue(saved);

    await expect(repository.update('CASE-123', changes)).resolves.toBe(saved);
    expect(update).toHaveBeenCalledExactlyOnceWith({
      where: { caseNumber: 'CASE-123' },
      data: changes,
    });
  });

  it('deletes an application using its case number', async () => {
    const deleted = { caseNumber: 'CASE-123' };
    deleteApplication.mockResolvedValue(deleted);

    await expect(repository.delete('CASE-123')).resolves.toBe(deleted);
    expect(deleteApplication).toHaveBeenCalledExactlyOnceWith({
      where: { caseNumber: 'CASE-123' },
    });
  });

  it('gets an application using its case number', async () => {
    const application = {
      caseNumber: 'CASE-123',
      type: ApplicationType.RoadUsePermit,
    };
    findUnique.mockResolvedValue(application);

    await expect(repository.get('CASE-123')).resolves.toBe(application);
    expect(findUnique).toHaveBeenCalledExactlyOnceWith({
      where: { caseNumber: 'CASE-123' },
    });
  });

  it('returns null when the application does not exist', async () => {
    findUnique.mockResolvedValue(null);

    await expect(repository.get('missing-case')).resolves.toBeNull();
  });

  it('limits lookup summaries to the supplied access scope' /**
   * Verifies that listing passes the authorized predicate into Prisma.
   * @returns A promise that resolves after the assertions
   */, async () => {
    findMany.mockResolvedValue([]);
    await repository.list({ municipalityId: 7 });
    expect(findMany).toHaveBeenCalledExactlyOnceWith({
      where: { municipalityId: 7 },
      select: {
        caseNumber: true,
        title: true,
        type: true,
        status: true,
        createdAt: true,
      },
    });
  });

  it('combines case-number lookup with the supplied ownership scope' /**
   * Verifies that detail lookup combines the access predicate and case number.
   * @returns A promise that resolves after the assertions
   */, async () => {
    findFirst.mockResolvedValue(null);
    await expect(
      repository.detail({ applicantId: 'owner' }, 'case-uuid'),
    ).resolves.toBeNull();
    expect(findFirst).toHaveBeenCalledExactlyOnceWith({
      where: { AND: [{ applicantId: 'owner' }, { caseNumber: 'case-uuid' }] },
      select: {
        caseNumber: true,
        applicantId: true,
        type: true,
        status: true,
        title: true,
        applicantReference: true,
        roadPermitDraft: true,
        trafficChanges: true,
        accessWays: true,
        municipality: { select: { name: true } },
        roadUsePermit: {
          select: {
            usageDescription: true,
            usage: true,
            startDate: true,
            endDate: true,
            materials: {
              select: {
                uuid: true,
                type: true,
                amount: true,
                description: true,
              },
            },
          },
        },
        areas: {
          orderBy: { uuid: 'asc' },
          include: { areaDetail: true, areaSize: true },
        },
        trafficCalmingMeasures: {
          orderBy: { id: 'asc' },
          select: {
            type: true,
            protectionLevel: true,
            scope: true,
            description: true,
          },
        },
      },
    });
  });

  it('gets all applications', async () => {
    const applications = [{ caseNumber: 'CASE-123' }];
    findMany.mockResolvedValue(applications);

    await expect(repository.getAll()).resolves.toBe(applications);
    expect(findMany).toHaveBeenCalledExactlyOnceWith();
  });

  it('returns an empty list when there are no applications', async () => {
    findMany.mockResolvedValue([]);

    await expect(repository.getAll()).resolves.toEqual([]);
  });

  it('propagates database errors from writes', async () => {
    const error = new Error('Database write failed');
    create.mockRejectedValue(error);
    update.mockRejectedValue(error);
    deleteApplication.mockRejectedValue(error);

    await expect(repository.create(data)).rejects.toBe(error);
    await expect(
      repository.update('CASE-123', { title: 'Updated' }),
    ).rejects.toBe(error);
    await expect(repository.delete('CASE-123')).rejects.toBe(error);
  });

  it('propagates database errors from reads', async () => {
    const error = new Error('Database unavailable');
    findUnique.mockRejectedValue(error);
    findMany.mockRejectedValue(error);

    await expect(repository.get('CASE-123')).rejects.toBe(error);
    await expect(repository.getAll()).rejects.toBe(error);
  });
});

describe('ApplicationsRepository review and decisions', () => {
  const findMany = vi.fn();
  const findFirst = vi.fn();
  const scope = { municipalityId: 10017 };
  const updateMany = vi.fn();
  const createAuditLog = vi.fn();
  const tx = {
    application: { updateMany },
    auditLog: { create: createAuditLog },
  };
  let repository: ApplicationsRepository;

  const write = {
    caseNumber: 'CASE-123',
    fromStatus: Status.InProgress,
    decision: Status.Approved,
    auditLog: { action: 'application.approved' },
  } as const;

  beforeEach(() => {
    vi.clearAllMocks();
    repository = new ApplicationsRepository({
      application: { findMany, findFirst },
      $transaction: vi.fn(
        /**
         * Runs the callback with the fake transaction client.
         * @param callback - The transaction body
         * @returns The callback's result
         */
        (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
      ),
    } as unknown as PrismaService);
  });

  it('lists applications with any of the requested statuses in scope', async () => {
    findMany.mockResolvedValue([]);

    await repository.findAllByStatuses(
      [Status.InProgress, Status.Approved],
      scope,
    );

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          AND: [
            scope,
            { status: { in: [Status.InProgress, Status.Approved] } },
          ],
        },
      }),
    );
  });

  it('only loads contact persons on the reviewed application', async () => {
    findFirst.mockResolvedValue(null);

    await expect(repository.findDetails('CASE-123', scope)).resolves.toBeNull();

    const { where, select } = findFirst.mock.calls[0][0];
    expect(where).toEqual({ AND: [scope, { caseNumber: 'CASE-123' }] });
    expect(select.actors.select.contactPersons.where).toEqual({
      applicationId: 'CASE-123',
    });
  });

  it('changes the status and writes the audit entry together', async () => {
    updateMany.mockResolvedValue({ count: 1 });

    await expect(repository.decide(write)).resolves.toBe(true);
    expect(updateMany).toHaveBeenCalledExactlyOnceWith({
      where: { caseNumber: 'CASE-123', status: Status.InProgress },
      data: { status: Status.Approved },
    });
    expect(createAuditLog).toHaveBeenCalledExactlyOnceWith({
      data: write.auditLog,
    });
  });

  it('writes nothing when the status changed in the meantime', async () => {
    updateMany.mockResolvedValue({ count: 0 });

    await expect(repository.decide(write)).resolves.toBe(false);
    expect(createAuditLog).not.toHaveBeenCalled();
  });
});
