import {
  ConflictException,
  ForbiddenException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import {
  type AuthorizationMock,
  createAuthorizationMock,
} from '../../../test/fixtures/authorization.js';
import { ApplicationType, Status } from '../../generated/prisma/enums.js';
import type { RoadPermitService } from '../road-permit/road-permit.service.js';
import type { AuthenticatedRequest } from '../security/auth-request.types.js';
import type { AuthorizationRepository } from '../security/authorization/authorization.repository.js';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
import type { Principal } from '../security/authorization/authorization.types.js';
import type {
  ApplicationDetailsRecord,
  ApplicationsRepository,
  DecisionTarget,
} from './applications.repository.js';
import { ApplicationsService } from './applications.service.js';

const owner = { actor: 'APPLICANT', subject: 'owner' } satisfies Principal;
const worker = {
  actor: 'CASE_WORKER',
  subject: 'worker',
  municipalityId: 7,
  isSuperUser: false,
} satisfies Principal;

/**
 * Creates isolated service dependencies for authorization tests.
 * @param principal - The current principal resolved by the global guard
 * @returns The service and its repository and permit service doubles
 */
function fixture(principal: Principal | null = owner) {
  const request = { principal: principal ?? undefined } as AuthenticatedRequest;
  const repository = {
    list: vi.fn().mockResolvedValue([]),
    detail: vi.fn().mockResolvedValue(null),
  };
  const permits = { saveRevision: vi.fn(), submit: vi.fn() };
  return {
    repository,
    permits,
    request,
    service: new ApplicationsService(
      repository as unknown as ApplicationsRepository,
      permits as unknown as RoadPermitService,
      new AuthorizationService(request, {} as AuthorizationRepository),
    ),
  };
}

describe('ApplicationsService authorization' /**
 * Registers tests for authorization in the applications service.
 * @returns Nothing
 */, () => {
  it('offers only own applications to applicants' /**
   * Verifies that an applicant is offered only their own submissions.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service } = fixture();
    await expect(service.scopes()).resolves.toEqual(['mine']);
  });
  it('offers only municipality-wide listings to caseworkers' /**
   * Verifies that a caseworker is offered only the municipality-wide list.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service } = fixture(worker);
    await expect(service.scopes()).resolves.toEqual(['all']);
  });
  it('lets the owner edit changes-required applications but not other submitted statuses' /**
   * Verifies that corrections are editable only by the owner in the right status.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service, repository, request } = fixture();
    const application = {
      caseNumber: 'revision',
      type: 'RoadUsePermit',
      status: 'ChangeRequired',
      applicantId: 'owner',
      roadPermitDraft: { title: 'Rettelser' },
      areas: [],
      roadUsePermit: null,
    };
    repository.detail.mockResolvedValue(application);
    await expect(service.detail('revision')).resolves.toMatchObject({
      canEdit: true,
      summaryOnly: false,
      formValues: { title: 'Rettelser' },
    });
    request.principal = worker;
    await expect(service.detail('revision')).resolves.toMatchObject({
      canEdit: false,
      summaryOnly: true,
    });
    request.principal = owner;
    repository.detail.mockResolvedValue({
      ...application,
      status: 'InProgress',
    });
    request.principal = worker;
    await expect(service.detail('revision')).resolves.toMatchObject({
      canEdit: false,
      formValues: null,
    });
  });
  it('rejects correction writes by caseworkers before calling the permit service' /**
   * Verifies that a non-owner cannot save or resubmit corrections.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service, repository, permits } = fixture(worker);
    repository.detail.mockResolvedValue({
      caseNumber: 'revision',
      status: 'ChangeRequired',
      applicantId: 'owner',
      roadPermitDraft: {},
      areas: [],
      roadUsePermit: null,
    });
    await expect(service.saveRevision('revision', {})).rejects.toThrow(
      ForbiddenException,
    );
    await expect(service.resubmit('revision', {})).rejects.toThrow(
      ForbiddenException,
    );
    expect(permits.saveRevision).not.toHaveBeenCalled();
    expect(permits.submit).not.toHaveBeenCalled();
  });
  it('allows only the owner to edit a draft' /**
   * Verifies that only the owner can edit a draft.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service, repository, request } = fixture();
    repository.detail.mockResolvedValue({
      caseNumber: 'draft',
      status: 'Draft',
      applicantId: 'owner',
      roadPermitDraft: { title: 'Kladde' },
      areas: [],
      roadUsePermit: null,
    });
    await expect(service.detail('draft')).resolves.toMatchObject({
      canEdit: true,
      formValues: { title: 'Kladde' },
    });
    request.principal = worker;
    await expect(service.detail('draft')).resolves.toMatchObject({
      canEdit: false,
    });
  });
  it('reconstructs submitted applications without a draft snapshot' /**
   * Verifies that submitted permit data reconstructs the form without a snapshot.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service, repository } = fixture();
    repository.detail.mockResolvedValue({
      caseNumber: 'submitted',
      type: 'RoadUsePermit',
      status: 'InProgress',
      applicantId: 'owner',
      title: 'Gemt ansøgning',
      roadPermitDraft: null,
      municipality: { name: 'Odense' },
      areas: [],
      trafficChanges: [],
      trafficCalmingMeasures: [],
      accessWays: null,
      roadUsePermit: {
        isEvent: false,
        usage: 'Construction',
        startDate: new Date('2026-12-01'),
        endDate: new Date('2026-12-11'),
        materials: [
          {
            uuid: 'material',
            type: 'Container',
            amount: 2,
            description: 'Container',
          },
        ],
      },
    });
    await expect(service.detail('submitted')).resolves.toMatchObject({
      canEdit: false,
      summaryOnly: true,
      formValues: {
        title: 'Gemt ansøgning',
        municipalityName: 'Odense',
        materials: [
          {
            id: 'material',
            type: 'Container',
            quantity: 2,
            notes: 'Container',
          },
        ],
        usageDetails: { startDate: '2026-12-01', endDate: '2026-12-11' },
      },
    });
  });
  it('limits applicants to their active identity' /**
   * Verifies that applicant listings use the active applicant's identity.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service, repository } = fixture();
    await service.list(false);
    expect(repository.list).toHaveBeenCalledWith({ applicantId: 'owner' });
  });
  it('uses the caseworker municipality on the verified principal' /**
   * Verifies that caseworker access uses the current municipality resolved by the guard.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service, repository } = fixture(worker);
    await service.list(false);
    expect(repository.list).toHaveBeenCalledWith({ municipalityId: 7 });
  });
  it('does not treat municipality applications as own submissions' /**
   * Verifies that the own-submissions scope does not include municipal cases.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service, repository } = fixture(worker);
    await service.list(true);
    expect(repository.list).not.toHaveBeenCalled();
  });
  it('applies the same scope to direct case URLs' /**
   * Verifies that a direct case lookup uses the same access rules as the list.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service, repository } = fixture();
    await expect(service.detail('other-case')).rejects.toThrow(
      NotFoundException,
    );
    expect(repository.detail).toHaveBeenCalledWith(
      { applicantId: 'owner' },
      'other-case',
    );
  });
  it('rejects requests without a verified principal before querying applications' /**
   * Verifies that a missing principal is rejected before any application lookup.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service, repository } = fixture(null);
    await expect(service.list(false)).rejects.toThrow(UnauthorizedException);
    expect(repository.list).not.toHaveBeenCalled();
  });
});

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
      {} as RoadPermitService,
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
