import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Status } from '../../generated/prisma/enums.js';
import { ROLE_POLICY } from '../security/authorization/require-roles.decorator.js';
import { ApplicationsController } from './applications.controller.js';
import type { ApplicationsService } from './applications.service.js';

describe('ApplicationsController' /**
 * Registers tests for routing application requests.
 * @returns Nothing
 */, () => {
  let controller: ApplicationsController;
  const service = {
    isCaseWorker: vi.fn(() => false),
    list: vi.fn(),
    scopes: vi.fn(),
    detail: vi.fn(),
    saveRevision: vi.fn(),
    resubmit: vi.fn(),
  };
  beforeEach(
    /**
     * Resets the service doubles and recreates the controller.
     * @returns Nothing
     */
    () => {
      vi.resetAllMocks();
      controller = new ApplicationsController(
        service as unknown as ApplicationsService,
      );
    },
  );
  it('requires an applicant for revision endpoints' /**
   * Checks that only applicants can access the correction routes.
   * @returns Nothing
   */, () => {
    expect(
      Reflect.getMetadata(
        ROLE_POLICY,
        ApplicationsController.prototype.saveRevision,
      ),
    ).toEqual({ actors: ['APPLICANT'] });
    expect(
      Reflect.getMetadata(
        ROLE_POLICY,
        ApplicationsController.prototype.resubmit,
      ),
    ).toEqual({ actors: ['APPLICANT'] });
  });
  it('passes the requested scope to the service' /**
   * Verifies that listing forwards the requested scope.
   * @returns A promise that resolves after the assertions
   */, async () => {
    service.list.mockResolvedValue([]);
    await expect(controller.findAll('mine')).resolves.toEqual([]);
    expect(service.list).toHaveBeenLastCalledWith(true);
    await controller.findAll('all');
    expect(service.list).toHaveBeenLastCalledWith(false);
    await controller.findAll();
    expect(service.list).toHaveBeenLastCalledWith(false);
  });
  it('rejects unsupported scopes before listing applications' /**
   * Verifies that invalid and empty scope values fail with a bad request.
   * @returns Nothing
   */, () => {
    for (const scope of ['min', '']) {
      expect(() => controller.findAll(scope)).toThrow(
        'scope must be either all or mine.',
      );
    }
    expect(service.list).not.toHaveBeenCalled();
  });
  it('requests scope choices for the current session' /**
   * Verifies that scope choices are resolved by the request-scoped service.
   * @returns A promise that resolves after the assertions
   */, async () => {
    service.scopes.mockResolvedValue(['mine']);
    await expect(controller.scopes()).resolves.toEqual(['mine']);
    expect(service.scopes).toHaveBeenCalledWith();
  });
  it('preserves string case numbers when loading an application' /**
   * Verifies that case numbers are forwarded without numeric conversion.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const application = { caseNumber: 'case-uuid' };
    service.detail.mockResolvedValue(application);
    await expect(controller.findOne('case-uuid')).resolves.toBe(application);
    expect(service.detail).toHaveBeenCalledWith('case-uuid');
  });
  it('delegates corrections with input unchanged' /**
   * Verifies that both correction endpoints forward the original input.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const input = { title: 'Rettelser' };
    await controller.saveRevision('case-uuid', input);
    expect(service.saveRevision).toHaveBeenCalledWith('case-uuid', input);
    await controller.resubmit('case-uuid', input);
    expect(service.resubmit).toHaveBeenCalledWith('case-uuid', input);
  });
});

describe('ApplicationsController caseworker review', () => {
  const service = {
    isCaseWorker: vi.fn(() => true),
    detail: vi.fn(),
    list: vi.fn(),
    findSubmitted: vi.fn(),
    findOne: vi.fn(),
    approve: vi.fn(),
    reject: vi.fn(),
  };
  let controller: ApplicationsController;

  beforeEach(() => {
    vi.clearAllMocks();
    controller = new ApplicationsController(
      service as unknown as ApplicationsService,
    );
  });

  it('uses lookup data when a caseworker explicitly opens the overview', async () => {
    await controller.findAll('all');
    await controller.findOne('CASE-1', 'lookup');
    expect(service.list).toHaveBeenCalledWith(false);
    expect(service.detail).toHaveBeenCalledWith('CASE-1');
  });

  it('lists the submitted applications', async () => {
    service.findSubmitted.mockResolvedValue([]);

    await expect(controller.findAll()).resolves.toEqual([]);
  });

  it('loads one application by case number', async () => {
    const details = { caseNumber: 'CASE-1' };
    service.findOne.mockResolvedValue(details);

    await expect(controller.findOne('CASE-1')).resolves.toBe(details);
    expect(service.findOne).toHaveBeenCalledWith('CASE-1');
  });

  it('approves by case number', async () => {
    const result = { caseNumber: 'CASE-1', status: Status.Approved };
    service.approve.mockResolvedValue(result);

    await expect(controller.approve('CASE-1')).resolves.toBe(result);
    expect(service.approve).toHaveBeenCalledWith('CASE-1');
  });

  it('rejects by case number', async () => {
    const result = { caseNumber: 'CASE-1', status: Status.Rejected };
    service.reject.mockResolvedValue(result);

    await expect(controller.reject('CASE-1')).resolves.toBe(result);
    expect(service.reject).toHaveBeenCalledWith('CASE-1');
  });
});
