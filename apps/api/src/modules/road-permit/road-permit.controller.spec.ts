import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { afterEach, vi } from 'vitest';
import { MaterialType } from '../../generated/prisma/enums.js';
import type { AuthenticatedApplicationRequest } from '../applications/application-reader.js';
import { CreateRoadPermitDto } from './dto/create-road-permit.dto.js';
import { UpdateRoadPermitDto } from './dto/update-road-permit.dto.js';
import { RoadPermitController } from './road-permit.controller.js';
import { RoadPermitService } from './road-permit.service.js';

describe('RoadPermitController' /**
 * Registers HTTP handler tests for road permits.
 * @returns Nothing
 */, () => {
  const service = {
    create: vi.fn(),
    submit: vi.fn(),
    findAll: vi.fn(),
    findOne: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  };
  let controller: RoadPermitController;
  const request = {
    user: { applicantId: 'owner' },
  } as AuthenticatedApplicationRequest;

  beforeEach(async () => {
    vi.resetAllMocks();
    const module = await Test.createTestingModule({
      controllers: [RoadPermitController],
      providers: [{ provide: RoadPermitService, useValue: service }],
    }).compile();

    controller = module.get(RoadPermitController);
  });

  afterEach(() => vi.unstubAllEnvs());

  it('lists all material types from the Prisma enum', () => {
    expect(controller.getMaterialTypes()).toEqual(Object.values(MaterialType));
  });

  it('returns the blank draft created by the service' /**
   * Verifies that draft creation uses the authenticated applicant.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const draft = { caseNumber: 'permit-1', status: 'Draft' };
    service.create.mockResolvedValue(draft);

    await expect(controller.create(request)).resolves.toBe(draft);
    expect(service.create).toHaveBeenCalledExactlyOnceWith('owner');
  });

  it('propagates creation failures to Nest' /**
   * Verifies that draft creation errors reach the HTTP error boundary.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const error = new Error('Creation failed');
    service.create.mockRejectedValue(error);

    await expect(controller.create(request)).rejects.toBe(error);
  });

  it('submits the given case number and propagates failures to Nest' /**
   * Verifies that submission passes the draft owner and propagates errors.
   * @returns A promise that resolves after the assertions
   */, async () => {
    const dto = new CreateRoadPermitDto();
    const submitted = { caseNumber: 'permit-1', status: 'InProgress' };
    service.submit.mockResolvedValueOnce(submitted);
    await expect(controller.submit(request, 'permit-1', dto)).resolves.toBe(
      submitted,
    );
    expect(service.submit).toHaveBeenCalledExactlyOnceWith('permit-1', dto, {
      draftOwnerId: 'owner',
    });

    const error = new Error('Submission failed');
    service.submit.mockRejectedValueOnce(error);
    await expect(controller.submit(request, 'permit-1', dto)).rejects.toBe(
      error,
    );
  });

  it('returns the draft list from the service in development' /**
   * Verifies that the development draft list is scoped to the requester.
   * @returns Nothing
   */, () => {
    vi.stubEnv('NODE_ENV', 'development');
    const permits = [{ caseNumber: 'permit-1' }];
    service.findAll.mockReturnValue(permits);

    expect(controller.findAll(request)).toBe(permits);
    expect(service.findAll).toHaveBeenCalledExactlyOnceWith('owner');
  });

  it('keeps the shared draft list unavailable in production' /**
   * Verifies that the development draft list is unavailable in production.
   * @returns Nothing
   */, () => {
    vi.stubEnv('NODE_ENV', 'production');

    expect(
      /**
       * Requests the development-only list under production settings.
       * @returns The draft summaries if the request is allowed
       */
      () => controller.findAll(request),
    ).toThrow(NotFoundException);
    expect(service.findAll).not.toHaveBeenCalled();
  });

  it('passes the case number when loading a draft' /**
   * Verifies that loading forwards the case number and authenticated owner.
   * @returns Nothing
   */, () => {
    const permit = { caseNumber: 'permit-42' };
    service.findOne.mockReturnValue(permit);

    expect(controller.findOne(request, 'permit-42')).toBe(permit);
    expect(service.findOne).toHaveBeenCalledExactlyOnceWith(
      'permit-42',
      'owner',
    );
  });

  it('passes the case number and form snapshot when saving a draft' /**
   * Verifies that saving forwards the snapshot and authenticated owner.
   * @returns Nothing
   */, () => {
    const dto = new UpdateRoadPermitDto();
    dto.title = 'Updated road work';
    const result = { ...dto, caseNumber: 'permit-42' };
    service.update.mockReturnValue(result);

    expect(controller.update(request, 'permit-42', dto)).toBe(result);
    expect(service.update).toHaveBeenCalledExactlyOnceWith(
      'permit-42',
      dto,
      'owner',
    );
  });

  it('rejects a caseworker without an applicant identity before loading a draft' /**
   * Checks that caseworker identity alone does not grant draft access.
   * @returns Nothing after asserting the rejection
   */, () => {
    const worker = {
      user: { employeeNumber: 'worker' },
    } as AuthenticatedApplicationRequest;
    expect(
      /**
       * Calls the draft handler using a caseworker-only identity.
       * @returns The draft snapshot if the request is allowed
       */
      () => controller.findOne(worker, 'permit-42'),
    ).toThrow(ForbiddenException);
    expect(service.findOne).not.toHaveBeenCalled();
  });

  it('passes the route ID as a number when removing a permit', () => {
    service.remove.mockReturnValue('removed');

    expect(controller.remove('42')).toBe('removed');
    expect(service.remove).toHaveBeenCalledExactlyOnceWith(42);
  });
});
