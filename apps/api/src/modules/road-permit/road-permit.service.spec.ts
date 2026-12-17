import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import {
  applicationScope,
  createAuthorizationMock,
} from '../../../test/fixtures/authorization.js';
import { roadPermitSubmission as application } from '../../../test/fixtures/road-permit.js';
import {
  ApplicationType,
  MaterialType,
  TrafficChange,
  Usage,
} from '../../generated/prisma/enums.js';
import { MunicipalitiesService } from '../municipalities/municipalities.service.js';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
import { UpdateRoadPermitDto } from './dto/update-road-permit.dto.js';
import { RoadPermitRepository } from './road-permit.repository.js';
import { RoadPermitService } from './road-permit.service.js';

describe('RoadPermitService', () => {
  const municipalities = { exists: vi.fn() };
  const repository = {
    create: vi.fn(),
    submit: vi.fn(),
    findAll: vi.fn(),
    findOne: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  };
  let service: RoadPermitService;
  let authorization: ReturnType<typeof createAuthorizationMock>;

  beforeEach(async () => {
    vi.resetAllMocks();
    authorization = createAuthorizationMock();
    municipalities.exists.mockResolvedValue(true);
    const module = await Test.createTestingModule({
      providers: [
        { provide: AuthorizationService, useValue: authorization },
        RoadPermitService,
        { provide: RoadPermitRepository, useValue: repository },
        { provide: MunicipalitiesService, useValue: municipalities },
      ],
    }).compile();

    service = module.get(RoadPermitService);
  });

  /**
   * Verifies that only administrators can choose an applicant.
   * @returns Nothing after checking the repository calls.
   */
  it('requires an applicant selection exclusively for administrators', () => {
    expect(() => service.create('other')).toThrow('Only administrators');
    authorization.principal.mockReturnValue({
      actor: 'ADMINISTRATOR',
      subject: 'admin-1',
    });
    expect(() => service.create()).toThrow('Select an applicant');
    expect(repository.create).not.toHaveBeenCalled();
    service.create('selected');
    expect(repository.create).toHaveBeenCalledExactlyOnceWith('selected');
  });

  it('creates a blank draft without mapping form fields', async () => {
    const draft = { caseNumber: 'permit-1', status: 'Draft' };
    repository.create.mockResolvedValue(draft);
    await expect(service.create()).resolves.toBe(draft);
    expect(repository.create).toHaveBeenCalledExactlyOnceWith('test-applicant');
  });

  it('maps a completed road permit and submits the existing case number', async () => {
    const result = { caseNumber: 'permit-1' };
    repository.submit.mockResolvedValue(result);

    await expect(service.submit('permit-1', application)).resolves.toBe(result);
    expect(repository.submit).toHaveBeenCalledExactlyOnceWith(
      'permit-1',
      expect.objectContaining({
        title: 'Road work',
        type: ApplicationType.RoadUsePermit,
        trafficChanges: [],
        accessWays: null,
        municipality: { connect: { id: 10017 } },
        roadUsePermit: {
          create: expect.objectContaining({
            isEvent: false,
            usage: Usage.Construction,
            startDate: new Date('2026-11-16'),
            endDate: new Date('2026-11-18'),
            materials: {
              create: [
                {
                  type: MaterialType.Container,
                  amount: 2,
                  description: 'Waste',
                },
              ],
            },
          }),
        },
      }),
      applicationScope,
    );
    // The areas are saved on the draft before submission, not from the form.
    expect(repository.submit.mock.calls[0][1]).not.toHaveProperty('areas');
  });

  it.each([
    [['Påbud om ensrettet færdsel'], [TrafficChange.OnewayTraffic]],
    [
      [TrafficChange.SpeedLimitWorkZone, TrafficChange.SpeedLimitTrafficSafety],
      [TrafficChange.SpeedLimitWorkZone, TrafficChange.SpeedLimitTrafficSafety],
    ],
    [
      ['SpeedLimitWorkZoneAndTrafficSafety', TrafficChange.SpeedLimitWorkZone],
      [TrafficChange.SpeedLimitWorkZone, TrafficChange.SpeedLimitTrafficSafety],
    ],
    [
      [
        'Hastighedsbegrænsning - hensyn til trafikanter og vejarbejdere',
        'Standsning og Parkering',
      ],
      [
        TrafficChange.SpeedLimitWorkZone,
        TrafficChange.SpeedLimitTrafficSafety,
        TrafficChange.NoStoppingAndParking,
      ],
    ],
  ])('maps all selected traffic changes %j', async (selections, changes) => {
    await service.submit('permit-1', {
      ...application,
      roadMarking: { ...application.roadMarking, trafficChanges: selections },
    });
    expect(repository.submit).toHaveBeenCalledWith(
      'permit-1',
      expect.objectContaining({ trafficChanges: changes }),
      applicationScope,
    );
  });

  it.each([
    {
      changes: {
        materials: [
          ...application.materials,
          { ...application.materials[0], type: 'Unknown' },
        ],
      },
      code: 'MATERIAL_UNAVAILABLE',
      message: 'materials[1].type must be a supported material.',
    },
    {
      changes: {
        roadMarking: {
          ...application.roadMarking,
          trafficChanges: [TrafficChange.OnewayTraffic, 'Unknown'],
        },
      },
      code: 'TRAFFIC_CHANGE_UNAVAILABLE',
      message:
        'roadMarking.trafficChanges[1] must be a supported traffic change.',
    },
  ])(
    'identifies a rejected choice with $code and its index',
    async ({ changes, code, message }) => {
      await expect(
        service.submit('permit-1', { ...application, ...changes }),
      ).rejects.toMatchObject({
        response: { statusCode: 400, code, index: 1, message },
      });
      expect(repository.submit).not.toHaveBeenCalled();
    },
  );

  it('maps an event permit using the authenticated applicant', async () => {
    const eventApplication = {
      ...application,
      usageDetails: { ...application.usageDetails, usage: 'Arrangement' },
    };
    await service.submit('permit-1', eventApplication);

    expect(repository.submit).toHaveBeenCalledExactlyOnceWith(
      'permit-1',
      expect.objectContaining({
        type: ApplicationType.RoadUsePermitEvent,
        roadUsePermit: {
          create: expect.objectContaining({
            isEvent: true,
            usage: Usage.Other,
          }),
        },
      }),
      applicationScope,
    );
  });

  it.each(Object.values(MaterialType))(
    'accepts the Prisma material type %s',
    async (type) => {
      await service.submit('permit-1', {
        ...application,
        materials: [{ ...application.materials[0], type }],
      });
      expect(repository.submit).toHaveBeenCalledWith(
        'permit-1',
        expect.objectContaining({
          roadUsePermit: {
            create: expect.objectContaining({
              materials: { create: [expect.objectContaining({ type })] },
            }),
          },
        }),
        applicationScope,
      );
    },
  );

  it('propagates a repository failure when submitting a permit', async () => {
    const error = new Error('Write failed');
    repository.submit.mockRejectedValue(error);

    await expect(service.submit('permit-1', application)).rejects.toBe(error);
  });

  it('rejects an incomplete submission without writing to the repository', async () => {
    await expect(
      service.submit('permit-1', { ...application, confirmed: false }),
    ).rejects.toThrow('confirmed must be true');
    expect(repository.submit).not.toHaveBeenCalled();
  });

  /**
   * Verifies that administrators can resume drafts across applicants.
   * @returns A promise resolving after checking the list, read and save filters.
   */
  it('uses a draft-only scope for administrators', async () => {
    authorization.principal.mockReturnValue({
      actor: 'ADMINISTRATOR',
      subject: 'admin-1',
    });
    const scope = { status: 'Draft' } as const;
    authorization.applicationScope.mockReturnValue(scope);
    repository.findOne.mockResolvedValue({ roadPermitDraft: {} });
    service.findAll();
    await service.findOne('case-1');
    service.update('case-1', {});
    await service.submit('case-1', application);
    expect(repository.findAll).toHaveBeenCalledWith(scope);
    expect(repository.findOne).toHaveBeenCalledWith('case-1', scope);
    expect(repository.update).toHaveBeenCalledWith(
      'case-1',
      expect.anything(),
      scope,
    );
    expect(repository.submit).toHaveBeenCalledWith(
      'case-1',
      expect.anything(),
      scope,
    );
    expect(repository.submit.mock.calls[0][1]).not.toHaveProperty('applicant');
    expect(authorization.applicantId).not.toHaveBeenCalled();
  });

  it('returns the repository draft list', () => {
    const permits = [{ caseNumber: 'permit-1' }];
    repository.findAll.mockReturnValue(permits);

    expect(service.findAll()).toBe(permits);
    expect(repository.findAll).toHaveBeenCalledExactlyOnceWith(
      applicationScope,
    );
  });

  it.each([
    'SpeedLimitWorkZoneAndTrafficSafety',
    'Hastighedsbegrænsning - hensyn til trafikanter og vejarbejdere',
  ])(
    'expands the combined traffic change %s when saving a draft',
    (combined) => {
      service.update('permit-42', {
        roadMarking: {
          trafficChanges: [combined, TrafficChange.SpeedLimitWorkZone],
        },
      });

      expect(repository.update).toHaveBeenCalledWith(
        'permit-42',
        {
          roadMarking: {
            trafficChanges: [
              TrafficChange.SpeedLimitWorkZone,
              TrafficChange.SpeedLimitTrafficSafety,
            ],
          },
        },
        applicationScope,
      );
    },
  );

  it('loads an older draft without a saved snapshot as empty', async () => {
    repository.findOne.mockResolvedValue({
      caseNumber: 'permit-42',
      roadPermitDraft: null,
    });

    await expect(service.findOne('permit-42')).resolves.toEqual({
      caseNumber: 'permit-42',
      roadPermitDraft: {},
    });
    expect(repository.findOne).toHaveBeenCalledExactlyOnceWith(
      'permit-42',
      applicationScope,
    );
  });

  it('rejects invalid submitted fields before looking up a municipality or writing', async () => {
    await expect(
      service.submit('permit-1', { ...application, title: 42 }),
    ).rejects.toThrow('title must be a string');
    await expect(
      service.submit('permit-1', {
        ...application,
        usageDetails: { ...application.usageDetails, startDate: '2026-02-30' },
      }),
    ).rejects.toThrow('usageDetails.startDate must be a valid date');
    await expect(
      service.submit('permit-1', { ...application, materials: [] }),
    ).rejects.toThrow('materials must contain at least one material');
    await expect(
      service.submit('permit-1', {
        ...application,
        materials: [{ ...application.materials[0], quantity: -1 }],
      }),
    ).rejects.toThrow('materials[0].quantity must be a positive whole number');
    await expect(
      service.submit('permit-1', {
        ...application,
        roadMarking: { ...application.roadMarking, trafficPrecautions: [] },
      }),
    ).rejects.toThrow(
      'roadMarking.trafficPrecautions must contain at least one traffic measure',
    );
    expect(municipalities.exists).not.toHaveBeenCalled();
    expect(repository.submit).not.toHaveBeenCalled();
  });

  it('rejects a municipality outside the supported list before writing', async () => {
    municipalities.exists.mockResolvedValue(false);
    await expect(service.submit('permit-1', application)).rejects.toMatchObject(
      {
        response: {
          statusCode: 400,
          code: 'MUNICIPALITY_UNAVAILABLE',
          message: 'municipalityName must be a supported municipality.',
        },
      },
    );
    expect(municipalities.exists).toHaveBeenCalledExactlyOnceWith('Odense');
    expect(repository.submit).not.toHaveBeenCalled();
  });

  it('saves unfinished fields against the case number', () => {
    const dto = new UpdateRoadPermitDto();
    dto.title = 'Updated road work';
    dto.materials = [];
    dto.roadMarking = { trafficPrecautions: [] };
    const result = { ...dto, caseNumber: 'permit-42' };
    repository.update.mockReturnValue(result);

    expect(service.update('permit-42', dto)).toBe(result);
    expect(repository.update).toHaveBeenCalledExactlyOnceWith(
      'permit-42',
      dto,
      applicationScope,
    );
  });

  it('rejects incorrect types in unfinished fields before saving', () => {
    expect(() =>
      service.update('permit-42', { usageDetails: { city: [] } }),
    ).toThrow('usageDetails.city must be a string');
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('removes a permit by ID through the repository', () => {
    repository.remove.mockReturnValue('removed');

    expect(service.remove(42)).toBe('removed');
    expect(repository.remove).toHaveBeenCalledExactlyOnceWith(42);
  });
});
