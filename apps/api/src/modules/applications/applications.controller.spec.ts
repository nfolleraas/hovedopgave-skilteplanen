import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ROLE_POLICY } from '../security/authorization/require-roles.decorator.js';
import { ApplicationsController } from './applications.controller.js';
import type { ApplicationsService } from './applications.service.js';

describe('ApplicationsController' /**
 * Registers tests for routing application requests.
 * @returns Nothing
 */, () => {
  let controller: ApplicationsController;
  const service = {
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
