import { GUARDS_METADATA } from '@nestjs/common/constants';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApplicationAuthGuard } from './application-auth.guard.js';
import type { AuthenticatedApplicationRequest } from './application-reader.js';
import { ApplicationsController } from './applications.controller.js';
import type { ApplicationsService } from './applications.service.js';

describe('ApplicationsController', () => {
  let controller: ApplicationsController;
  const service = {
    list: vi.fn(),
    scopes: vi.fn(),
    detail: vi.fn(),
    saveRevision: vi.fn(),
    resubmit: vi.fn(),
  };
  const request = {
    user: { applicantId: 'owner' },
  } as AuthenticatedApplicationRequest;
  beforeEach(() => {
    vi.resetAllMocks();
    controller = new ApplicationsController(
      service as unknown as ApplicationsService,
    );
  });
  it('guards every application endpoint', () => {
    expect(
      Reflect.getMetadata(GUARDS_METADATA, ApplicationsController),
    ).toContain(ApplicationAuthGuard);
  });
  it('passes identity and requested scope to the service', async () => {
    service.list.mockResolvedValue([]);
    await expect(controller.findAll(request, 'mine')).resolves.toEqual([]);
    expect(service.list).toHaveBeenLastCalledWith(request.user, true);
    await controller.findAll(request);
    expect(service.list).toHaveBeenLastCalledWith(request.user, false);
  });
  it('requests scope choices using the authenticated identity', async () => {
    service.scopes.mockResolvedValue(['mine']);
    await expect(controller.scopes(request)).resolves.toEqual(['mine']);
    expect(service.scopes).toHaveBeenCalledWith(request.user);
  });
  it('preserves string case numbers when loading an application', async () => {
    const application = { caseNumber: 'case-uuid' };
    service.detail.mockResolvedValue(application);
    await expect(controller.findOne(request, 'case-uuid')).resolves.toBe(
      application,
    );
    expect(service.detail).toHaveBeenCalledWith(request.user, 'case-uuid');
  });
  it('delegates corrections with identity and input unchanged', async () => {
    const input = { title: 'Rettelser' };
    await controller.saveRevision(request, 'case-uuid', input);
    expect(service.saveRevision).toHaveBeenCalledWith(
      request.user,
      'case-uuid',
      input,
    );
    await controller.resubmit(request, 'case-uuid', input);
    expect(service.resubmit).toHaveBeenCalledWith(
      request.user,
      'case-uuid',
      input,
    );
  });
});
