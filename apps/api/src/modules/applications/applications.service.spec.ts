import { ConflictException, Logger, NotFoundException } from '@nestjs/common';
import {
  type AuthorizationMock,
  createAuthorizationMock,
} from '../../../test/fixtures/authorization.js';
import { ApplicationType, Status } from '../../generated/prisma/enums.js';
import type { AuthorizationService } from '../security/authorization/authorization.service.js';
import type {
  ApplicationDetailsRecord,
  ApplicationsRepository,
  DecisionTarget,
} from './applications.repository.js';
import { ApplicationsService } from './applications.service.js';

/**
 * Builds a decision target with optional overrides.
 * @param overrides - The fields to replace
 * @returns The decision target
 */
function buildTarget(overrides: Partial<DecisionTarget> = {}): DecisionTarget {
  return {
    caseNumber: 'CASE-1',
    type: ApplicationType.RoadUsePermit,
    status: Status.InProgress,
    applicantId: 'applicant-1',
    ...overrides,
  };
}

/**
 * Builds a review record with optional overrides.
 * @param overrides - The fields to replace
 * @returns The review record
 */
function buildDetails(
  overrides: Partial<ApplicationDetailsRecord> = {},
): ApplicationDetailsRecord {
  return {
    caseNumber: 'CASE-1',
    title: 'Stillads',
    type: ApplicationType.RoadUsePermit,
    status: Status.InProgress,
    trafficChanges: [],
    accessWays: null,
    municipality: { name: 'Odense' },
    roadUsePermit: {
      startDate: new Date('2026-12-01T00:00:00.000Z'),
      endDate: new Date('2026-12-05T00:00:00.000Z'),
      usage: 'Construction',
      usageDescription: null,
      materials: [],
    },
    areas: [],
    trafficCalmingMeasures: [],
    actors: [],
    documents: [
      {
        uuid: 'document-1',
        name: 'plan.pdf',
        documentType: 'SignPlan',
        url: 'https://files.example.test/plan.pdf',
        date: new Date('2026-11-30T10:00:00.000Z'),
      },
    ],
    applicant: null,
    ...overrides,
  };
}

describe('ApplicationsService', () => {
  let repository: {
    findAllByStatuses: ReturnType<typeof vi.fn>;
    findDetails: ReturnType<typeof vi.fn>;
    findDecisionTarget: ReturnType<typeof vi.fn>;
    decide: ReturnType<typeof vi.fn>;
  };
  let authorization: AuthorizationMock;
  let service: ApplicationsService;
  const scope = { municipalityId: 10017 };

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    repository = {
      findAllByStatuses: vi.fn(),
      findDetails: vi.fn(),
      findDecisionTarget: vi.fn().mockResolvedValue(buildTarget()),
      decide: vi.fn().mockResolvedValue(true),
    };
    authorization = createAuthorizationMock();
    authorization.principal.mockReturnValue({
      actor: 'CASE_WORKER',
      subject: 'EMP-1',
      municipalityId: 10017,
      isSuperUser: false,
    });
    authorization.applicationScope.mockReturnValue(scope);
    service = new ApplicationsService(
      repository as unknown as ApplicationsRepository,
      authorization as unknown as AuthorizationService,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists submitted applications with their permit start date', async () => {
    repository.findAllByStatuses.mockResolvedValue([
      {
        caseNumber: 'CASE-1',
        title: 'Stillads',
        type: ApplicationType.RoadUsePermit,
        status: Status.InProgress,
        roadUsePermit: { startDate: new Date('2026-12-01T00:00:00.000Z') },
      },
    ]);

    await expect(service.findSubmitted()).resolves.toEqual([
      {
        caseNumber: 'CASE-1',
        title: 'Stillads',
        type: ApplicationType.RoadUsePermit,
        status: Status.InProgress,
        startDate: '2026-12-01T00:00:00.000Z',
      },
    ]);
    expect(repository.findAllByStatuses).toHaveBeenCalledWith(
      [Status.InProgress, Status.Approved, Status.Rejected],
      scope,
    );
  });

  it('returns the review details with ISO dates', async () => {
    repository.findDetails.mockResolvedValue(buildDetails());

    const details = await service.findOne('CASE-1');

    expect(details.municipalityName).toBe('Odense');
    expect(details.permit?.startDate).toBe('2026-12-01T00:00:00.000Z');
    expect(details.documents[0].date).toBe('2026-11-30T10:00:00.000Z');
    expect(repository.findDetails).toHaveBeenCalledWith('CASE-1', scope);
  });

  it.each([
    ['missing', null],
    ['a draft', buildDetails({ status: Status.Draft })],
  ])('reports %s application as not found (F1)', async (_, record) => {
    repository.findDetails.mockResolvedValue(record);

    await expect(service.findOne('CASE-1')).rejects.toMatchObject({
      response: { code: 'APPLICATION_NOT_FOUND' },
    });
  });

  it('approves the application and logs the decision', async () => {
    await expect(service.approve('CASE-1')).resolves.toEqual({
      caseNumber: 'CASE-1',
      status: Status.Approved,
    });
    expect(repository.decide).toHaveBeenCalledExactlyOnceWith({
      caseNumber: 'CASE-1',
      fromStatus: Status.InProgress,
      decision: Status.Approved,
      auditLog: {
        action: 'application.approved',
        actorEmployeeNumber: 'EMP-1',
        targetApplicantId: 'applicant-1',
        details: {
          caseNumber: 'CASE-1',
          type: ApplicationType.RoadUsePermit,
          decision: Status.Approved,
        },
      },
    });
    expect(Logger.prototype.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'application.approved',
        caseNumber: 'CASE-1',
        type: ApplicationType.RoadUsePermit,
        decision: Status.Approved,
      }),
    );
    expect(Logger.prototype.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'application.notificationPlaceholder',
        decision: Status.Approved,
      }),
    );
  });

  it('rejects the application with a rejection audit entry (A1)', async () => {
    await expect(service.reject('CASE-1')).resolves.toEqual({
      caseNumber: 'CASE-1',
      status: Status.Rejected,
    });
    expect(repository.decide).toHaveBeenCalledWith(
      expect.objectContaining({
        decision: Status.Rejected,
        auditLog: expect.objectContaining({ action: 'application.rejected' }),
      }),
    );
    expect(Logger.prototype.log).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'application.rejected',
        decision: Status.Rejected,
      }),
    );
  });

  it('reports a missing application before writing anything', async () => {
    repository.findDecisionTarget.mockResolvedValue(null);

    await expect(service.approve('CASE-1')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(repository.findDecisionTarget).toHaveBeenCalledWith('CASE-1', scope);
    expect(repository.decide).not.toHaveBeenCalled();
  });

  it.each([Status.Approved, Status.Rejected, Status.ChangeRequired])(
    'refuses to decide an application that is %s',
    async (status) => {
      repository.findDecisionTarget.mockResolvedValue(buildTarget({ status }));

      await expect(service.reject('CASE-1')).rejects.toMatchObject({
        response: { code: 'APPLICATION_NOT_DECIDABLE' },
      });
      expect(repository.decide).not.toHaveBeenCalled();
    },
  );

  it('reports a conflict when another caseworker decided first', async () => {
    repository.decide.mockResolvedValue(false);

    await expect(service.approve('CASE-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(Logger.prototype.log).not.toHaveBeenCalled();
    expect(Logger.prototype.warn).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'application.approved.failed' }),
    );
  });

  it('logs and rethrows a failed write without notifying (F2)', async () => {
    const failure = new Error('Database unavailable');
    repository.decide.mockRejectedValue(failure);

    await expect(service.approve('CASE-1')).rejects.toBe(failure);
    expect(Logger.prototype.error).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'application.approved.failed' }),
      failure.stack,
    );
    expect(Logger.prototype.log).not.toHaveBeenCalled();
  });

  it('keeps a saved decision when a post-commit step fails', async () => {
    const failure = new Error('Logging unavailable');
    vi.mocked(Logger.prototype.log).mockImplementationOnce(() => {
      throw failure;
    });

    await expect(service.approve('CASE-1')).resolves.toEqual({
      caseNumber: 'CASE-1',
      status: Status.Approved,
    });
    expect(Logger.prototype.error).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'application.approved.postCommitFailed',
      }),
      failure.stack,
    );
    expect(Logger.prototype.error).not.toHaveBeenCalledWith(
      expect.objectContaining({ action: 'application.approved.failed' }),
      expect.anything(),
    );
  });
});
