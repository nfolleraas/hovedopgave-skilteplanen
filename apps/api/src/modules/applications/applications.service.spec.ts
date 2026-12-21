import {
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { RoadPermitService } from '../road-permit/road-permit.service.js';
import type { ApplicationsRepository } from './applications.repository.js';
import { ApplicationsService } from './applications.service.js';

/**
 * Creates isolated service dependencies for authorization tests.
 * @returns The service and its repository and permit service doubles
 */
function fixture() {
  const repository = {
    findActiveApplicant: vi.fn().mockResolvedValue({ uuid: 'owner' }),
    findCaseworker: vi.fn().mockResolvedValue({ municipalityId: 7 }),
    list: vi.fn().mockResolvedValue([]),
    detail: vi.fn().mockResolvedValue(null),
  };
  const permits = { saveRevision: vi.fn(), submit: vi.fn() };
  return {
    repository,
    permits,
    service: new ApplicationsService(
      repository as unknown as ApplicationsRepository,
      permits as unknown as RoadPermitService,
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
    await expect(service.scopes({ applicantId: 'owner' })).resolves.toEqual([
      'mine',
    ]);
  });
  it('offers both scopes to verified caseworkers' /**
   * Verifies that a recognized caseworker is offered both scopes.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service } = fixture();
    await expect(service.scopes({ employeeNumber: 'worker' })).resolves.toEqual(
      ['all', 'mine'],
    );
  });
  it('lets the owner edit changes-required applications but not other submitted statuses' /**
   * Verifies that corrections are editable only by the owner in the right status.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service, repository } = fixture();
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
    await expect(
      service.detail({ applicantId: 'owner' }, 'revision'),
    ).resolves.toMatchObject({
      canEdit: true,
      summaryOnly: false,
      formValues: { title: 'Rettelser' },
    });
    await expect(
      service.detail({ employeeNumber: 'worker' }, 'revision'),
    ).resolves.toMatchObject({ canEdit: false, summaryOnly: false });
    repository.detail.mockResolvedValue({
      ...application,
      status: 'InProgress',
    });
    await expect(
      service.detail({ applicantId: 'owner' }, 'revision'),
    ).resolves.toMatchObject({ canEdit: false, formValues: null });
  });
  it('rejects correction writes by caseworkers before calling the permit service' /**
   * Verifies that a non-owner cannot save or resubmit corrections.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service, repository, permits } = fixture();
    repository.detail.mockResolvedValue({
      caseNumber: 'revision',
      status: 'ChangeRequired',
      applicantId: 'owner',
      roadPermitDraft: {},
      areas: [],
      roadUsePermit: null,
    });
    const identity = { employeeNumber: 'worker' };
    await expect(
      service.saveRevision(identity, 'revision', {}),
    ).rejects.toThrow(ForbiddenException);
    await expect(service.resubmit(identity, 'revision', {})).rejects.toThrow(
      ForbiddenException,
    );
    expect(permits.saveRevision).not.toHaveBeenCalled();
    expect(permits.submit).not.toHaveBeenCalled();
  });
  it('allows only the owner to edit a draft' /**
   * Verifies that only the owner can edit a draft.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service, repository } = fixture();
    repository.detail.mockResolvedValue({
      caseNumber: 'draft',
      status: 'Draft',
      applicantId: 'owner',
      roadPermitDraft: { title: 'Kladde' },
      areas: [],
      roadUsePermit: null,
    });
    await expect(
      service.detail({ applicantId: 'owner' }, 'draft'),
    ).resolves.toMatchObject({
      canEdit: true,
      formValues: { title: 'Kladde' },
    });
    await expect(
      service.detail({ employeeNumber: 'worker' }, 'draft'),
    ).resolves.toMatchObject({ canEdit: false });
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
    await expect(
      service.detail({ applicantId: 'owner' }, 'submitted'),
    ).resolves.toMatchObject({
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
    await service.list({ applicantId: 'owner' }, false);
    expect(repository.list).toHaveBeenCalledWith({ applicantId: 'owner' });
  });
  it('resolves caseworker municipality from the database' /**
   * Verifies that caseworker access comes from current database membership.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service, repository } = fixture();
    await service.list({ employeeNumber: 'worker' }, false);
    expect(repository.list).toHaveBeenCalledWith({ municipalityId: 7 });
  });
  it('does not treat municipality applications as own submissions' /**
   * Verifies that the own-submissions scope does not include municipal cases.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service, repository } = fixture();
    await service.list({ employeeNumber: 'worker' }, true);
    expect(repository.list).toHaveBeenCalledWith({ caseNumber: { in: [] } });
  });
  it('applies the same scope to direct case URLs' /**
   * Verifies that a direct case lookup uses the same access rules as the list.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service, repository } = fixture();
    await expect(
      service.detail({ applicantId: 'owner' }, 'other-case'),
    ).rejects.toThrow(NotFoundException);
    expect(repository.detail).toHaveBeenCalledWith(
      { applicantId: 'owner' },
      'other-case',
    );
  });
  it('rejects inactive applicants before querying applications' /**
   * Verifies that an inactive applicant is rejected before any application lookup.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const { service, repository } = fixture();
    repository.findActiveApplicant.mockResolvedValue(null);
    await expect(
      service.list({ applicantId: 'inactive' }, false),
    ).rejects.toThrow(UnauthorizedException);
    expect(repository.list).not.toHaveBeenCalled();
  });
});
