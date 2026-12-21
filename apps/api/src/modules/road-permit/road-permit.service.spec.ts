import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import { roadPermitSubmission as application } from '../../../test/fixtures/road-permit.js';
import {
  ActorRole,
  ApplicationType,
  MaterialType,
  TrafficChange,
  Usage,
} from '../../generated/prisma/enums.js';
import { ActorsService } from '../actors/actors.service.js';
import { AreasService } from '../areas/areas.service.js';
import { DocumentsService } from '../documents/documents.service.js';
import { MunicipalitiesService } from '../municipalities/municipalities.service.js';
import { UpdateRoadPermitDto } from './dto/update-road-permit.dto.js';
import { RoadPermitRepository } from './road-permit.repository.js';
import { RoadPermitService } from './road-permit.service.js';

describe('RoadPermitService', /**
 * Registers road-permit service tests with isolated module dependencies.
 * @returns Nothing after registering the tests
 */ () => {
  const municipalities = { exists: vi.fn() };
  const repository = {
    applicantExists: vi.fn(),
    caseWorkerExists: vi.fn(),
    create: vi.fn(),
    submit: vi.fn(),
    findAll: vi.fn(),
    findOne: vi.fn(),
    getSubmissionType: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
  };
  let service: RoadPermitService;

  beforeEach(
    /**
     * Resets mocks and creates the service with isolated dependencies.
     * @returns A promise that resolves when the service is ready
     */ async () => {
      vi.resetAllMocks();
      municipalities.exists.mockResolvedValue(true);
      repository.getSubmissionType.mockResolvedValue(
        ApplicationType.RoadUsePermit,
      );
      repository.applicantExists.mockResolvedValue(true);
      repository.caseWorkerExists.mockResolvedValue(true);
      const module = await Test.createTestingModule({
        providers: [
          RoadPermitService,
          {
            provide: AreasService,
            useValue: {
              prepareSubmission: vi.fn().mockReturnValue([]),
              createForSubmission: vi.fn(),
            },
          },
          {
            provide: ActorsService,
            useValue: { createForSubmission: vi.fn() },
          },
          {
            provide: DocumentsService,
            useValue: { attach: vi.fn(), saveDraft: vi.fn() },
          },
          { provide: RoadPermitRepository, useValue: repository },
          { provide: MunicipalitiesService, useValue: municipalities },
        ],
      }).compile();

      service = module.get(RoadPermitService);
    },
  );

  it('creates a blank draft without mapping form fields', /**
   * Checks that blank draft creation delegates without mapping form fields.
   * @returns A promise that resolves after verifying draft creation
   */ async () => {
    const draft = { caseNumber: 'permit-1', status: 'Draft' };
    repository.create.mockResolvedValue(draft);
    await expect(service.create()).resolves.toBe(draft);
    expect(repository.create).toHaveBeenCalledExactlyOnceWith();
  });

  it('rejects a business actor without a contact before submission writes', /**
   * Checks that missing contacts fail before entering the submission transaction.
   * @returns A promise that resolves after verifying no persistence was requested
   */ async (): Promise<void> => {
    await expect(
      service.submit('permit-1', {
        ...application,
        actors: [
          {
            uuid: 'local-actor',
            role: ActorRole.Contractor,
            name: 'Contractor',
            email: 'contractor@example.com',
            phoneNumber: '12345678',
            cvrNumber: '12345678',
            address: {
              street: 'Testvej',
              houseNumber: '1',
              postalCode: '5000',
              city: 'Odense',
            },
          },
        ],
      }),
    ).rejects.toThrow('A contact person is required for non-private actors.');
    expect(repository.submit).not.toHaveBeenCalled();
    expect(municipalities.exists).not.toHaveBeenCalled();
  });

  it('maps a completed road permit and submits the existing case number', /**
   * Checks permit mapping without inventing an applicant relation.
   * @returns A promise that resolves after checking the submission data
   */ async (): Promise<void> => {
    const result = { caseNumber: 'permit-1' };
    repository.submit.mockResolvedValue(result);

    await expect(
      service.submit('permit-1', {
        ...application,
        applicantReference: 'Project 007',
      }),
    ).resolves.toBe(result);
    expect(repository.submit).toHaveBeenCalledExactlyOnceWith(
      'permit-1',
      expect.objectContaining({
        title: 'Road work',
        applicantReference: 'Project 007',
        type: ApplicationType.RoadUsePermit,
        trafficChanges: [],
        accessWays: null,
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
      expect.any(Function),
    );
    // Areas are created by the area module through the shared transaction callback.
    expect(repository.submit.mock.calls[0][1]).not.toHaveProperty('areas');
    expect(repository.submit.mock.calls[0][1]).not.toHaveProperty('applicant');
    expect(repository.applicantExists).not.toHaveBeenCalled();
    expect(repository.caseWorkerExists).not.toHaveBeenCalled();
  });

  it.each([
    ['applicantId', 'applicantExists', 'Applicant not found.'],
    ['caseWorkerId', 'caseWorkerExists', 'Caseworker not found.'],
  ] as const)(
    'rejects an unknown %s before starting submission writes',
    /**
     * Checks that missing related records produce a not-found error before writes.
     * @param field - The submitted relation identifier
     * @param lookup - The repository lookup for the related record
     * @param message - The expected not-found message
     * @returns A promise that resolves after verifying rejection without writes
     */
    async (field, lookup, message): Promise<void> => {
      repository[lookup].mockResolvedValue(false);

      await expect(
        service.submit('permit-1', { ...application, [field]: 'missing' }),
      ).rejects.toMatchObject({
        response: { statusCode: 404, message },
      });
      expect(repository[lookup]).toHaveBeenCalledExactlyOnceWith('missing');
      expect(repository.submit).not.toHaveBeenCalled();
    },
  );

  it('submits existing applicant and caseworker relations after validation', /**
   * Checks that valid relation identifiers retain their Prisma connect mappings.
   * @returns A promise that resolves after verifying lookups and submission data
   */ async (): Promise<void> => {
    await service.submit('permit-1', {
      ...application,
      applicantId: 'applicant-1',
      caseWorkerId: 'CW001',
    });

    expect(repository.applicantExists).toHaveBeenCalledExactlyOnceWith(
      'applicant-1',
    );
    expect(repository.caseWorkerExists).toHaveBeenCalledExactlyOnceWith(
      'CW001',
    );
    expect(repository.submit).toHaveBeenCalledExactlyOnceWith(
      'permit-1',
      expect.objectContaining({
        applicant: { connect: { uuid: 'applicant-1' } },
        caseWorker: { connect: { employeeNumber: 'CW001' } },
      }),
      expect.any(Function),
    );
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
  ])(
    'maps all selected traffic changes %j',
    /**
     * Checks that traffic selections map to distinct supported changes.
     * @param selections - The submitted traffic selections
     * @param changes - The expected normalized traffic changes
     * @returns A promise that resolves after verifying the submitted changes
     */ async (selections, changes) => {
      await service.submit('permit-1', {
        ...application,
        roadMarking: { ...application.roadMarking, trafficChanges: selections },
      });
      expect(repository.submit).toHaveBeenCalledWith(
        'permit-1',
        expect.objectContaining({ trafficChanges: changes }),
        expect.any(Function),
      );
    },
  );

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
    /**
     * Checks that unsupported choices identify the failing field and index.
     * @param options - Invalid field values and their expected error details
     * @returns A promise that resolves after verifying rejection without writes
     */ async ({ changes, code, message }) => {
      await expect(
        service.submit('permit-1', { ...application, ...changes }),
      ).rejects.toMatchObject({
        response: { statusCode: 400, code, index: 1, message },
      });
      expect(repository.submit).not.toHaveBeenCalled();
    },
  );

  it('keeps event dates empty for a regular draft with legacy event usage', /**
   * Verifies that only the draft type can enable event dates.
   * @returns A promise that resolves after checking the mapped permit
   */ async () => {
    await service.submit('permit-1', {
      ...application,
      usageDetails: { ...application.usageDetails, usage: 'Arrangement' },
    });
    expect(repository.submit).toHaveBeenCalledWith(
      'permit-1',
      expect.objectContaining({
        type: ApplicationType.RoadUsePermit,
        roadUsePermit: {
          create: expect.objectContaining({
            isEvent: false,
            eventStart: null,
            eventEnd: null,
          }),
        },
      }),
      expect.any(Function),
    );
  });

  it('maps an event permit using the explicitly supplied applicant', /**
   * Checks that an explicit applicant ID becomes the event permit relation.
   * @returns A promise that resolves after checking the applicant mapping
   */ async (): Promise<void> => {
    const uuid = 'fb2e0cd3-a79b-45ed-a6fa-19f82ad03dcf';
    repository.getSubmissionType.mockResolvedValueOnce(
      ApplicationType.RoadUsePermitEvent,
    );
    const eventApplication = {
      ...application,
      applicantId: uuid,
      usageDetails: { ...application.usageDetails, usage: 'Arrangement' },
    };
    await service.submit('permit-1', eventApplication);

    expect(repository.submit).toHaveBeenCalledExactlyOnceWith(
      'permit-1',
      expect.objectContaining({
        type: ApplicationType.RoadUsePermitEvent,
        applicant: { connect: { uuid } },
        roadUsePermit: {
          create: expect.objectContaining({
            isEvent: true,
            usage: Usage.Other,
          }),
        },
      }),
      expect.any(Function),
    );
  });

  it.each([
    [ApplicationType.RoadUsePermit, Usage.MarketStand],
    [ApplicationType.RoadUsePermitEvent, Usage.Construction],
  ])(
    'rejects mismatched usage for %s',
    /**
     * Checks that incompatible usage choices fail before writing.
     * @param type - The saved draft type
     * @param usage - A usage from the opposite category
     * @returns A promise that resolves after verifying rejection
     */ async (type, usage) => {
      repository.getSubmissionType.mockResolvedValueOnce(type);
      await expect(
        service.submit('permit-1', {
          ...application,
          usageDetails: { ...application.usageDetails, usage },
        }),
      ).rejects.toThrow('usageDetails.usage');
      expect(repository.submit).not.toHaveBeenCalled();
    },
  );

  it.each([undefined, '', '   '])(
    'rejects Other with a missing or blank description (%s)',
    /**
     * Verifies that an incomplete description prevents submission.
     * @param usageDescription - The missing or blank description
     * @returns A promise that resolves after verifying rejection
     */ async (usageDescription) => {
      await expect(
        service.submit('permit-1', {
          ...application,
          usageDetails: {
            ...application.usageDetails,
            usage: Usage.Other,
            usageDescription,
          },
        }),
      ).rejects.toThrow('usageDetails.usageDescription');
      expect(repository.submit).not.toHaveBeenCalled();
    },
  );

  it.each(Object.values(Usage))(
    'persists the Prisma usage type %s',
    /**
     * Verifies that every usage reaches the database unchanged.
     * @param usage - A supported Prisma value
     * @returns A promise that resolves after checking the mapped permit
     */ async (usage) => {
      const isEvent =
        usage === Usage.MarketStand ||
        usage === Usage.OutdoorServing ||
        usage === Usage.ProductDisplay ||
        usage === Usage.Other;
      const type = isEvent
        ? ApplicationType.RoadUsePermitEvent
        : ApplicationType.RoadUsePermit;
      repository.getSubmissionType.mockResolvedValueOnce(type);
      await service.submit('permit-1', {
        ...application,
        usageDetails: {
          ...application.usageDetails,
          usage,
          usageDescription: ' Film shoot ',
        },
      });
      expect(repository.submit).toHaveBeenCalledWith(
        'permit-1',
        expect.objectContaining({
          type,
          roadUsePermit: {
            create: expect.objectContaining({
              usage,
              isEvent,
              eventStart: isEvent ? new Date('2026-11-16') : null,
              eventEnd: isEvent ? new Date('2026-11-18') : null,
              usageDescription: usage === Usage.Other ? 'Film shoot' : null,
            }),
          },
        }),
        expect.any(Function),
      );
    },
  );

  it.each(Object.values(MaterialType))(
    'accepts the Prisma material type %s',
    /**
     * Checks that each supported material type reaches the permit mapping.
     * @param type - The supported material type
     * @returns A promise that resolves after verifying the mapped material
     */ async (type) => {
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
        expect.any(Function),
      );
    },
  );

  it('propagates a repository failure when submitting a permit', /**
   * Checks that submission preserves an unexpected repository failure.
   * @returns A promise that resolves after verifying the propagated error
   */ async () => {
    const error = new Error('Write failed');
    repository.submit.mockRejectedValue(error);

    await expect(service.submit('permit-1', application)).rejects.toBe(error);
  });

  it('rejects an incomplete submission without writing to the repository', /**
   * Checks that an unconfirmed submission is rejected before persistence.
   * @returns A promise that resolves after verifying rejection without writes
   */ async () => {
    await expect(
      service.submit('permit-1', { ...application, confirmed: false }),
    ).rejects.toThrow('confirmed must be true');
    expect(repository.submit).not.toHaveBeenCalled();
  });

  it('returns the repository draft list', /**
   * Checks that draft listing delegates to the repository.
   * @returns Nothing after verifying the returned draft list
   */ () => {
    const permits = [{ caseNumber: 'permit-1' }];
    repository.findAll.mockReturnValue(permits);

    expect(service.findAll()).toBe(permits);
    expect(repository.findAll).toHaveBeenCalledExactlyOnceWith();
  });

  it.each([
    'SpeedLimitWorkZoneAndTrafficSafety',
    'Hastighedsbegrænsning - hensyn til trafikanter og vejarbejdere',
  ])(
    'expands the combined traffic change %s when saving a draft',
    /**
     * Checks that combined traffic selections expand without duplicates.
     * @param combined - The combined traffic selection being saved
     * @returns Nothing after verifying the normalized draft
     */ (combined) => {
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
        expect.any(Function),
      );
    },
  );

  it('loads an older draft without a saved snapshot as empty', /**
   * Checks that a legacy draft without a snapshot loads as empty.
   * @returns A promise that resolves after verifying the restored draft
   */ async () => {
    repository.findOne.mockResolvedValue({
      caseNumber: 'permit-42',
      roadPermitDraft: null,
    });

    await expect(service.findOne('permit-42')).resolves.toEqual({
      caseNumber: 'permit-42',
      roadPermitDraft: {},
    });
    expect(repository.findOne).toHaveBeenCalledExactlyOnceWith('permit-42');
  });

  it('rejects invalid submitted fields before looking up a municipality or writing', /**
   * Checks that invalid submission fields fail before lookups or writes.
   * @returns A promise that resolves after verifying all validation failures
   */ async () => {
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

  it('rejects a municipality outside the supported list before writing', /**
   * Checks that an unsupported municipality is rejected before persistence.
   * @returns A promise that resolves after verifying the municipality error
   */ async () => {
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

  it('saves unfinished fields against the case number', /**
   * Checks that unfinished fields are saved against the existing case number.
   * @returns Nothing after verifying the saved draft request
   */ () => {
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
      expect.any(Function),
    );
  });

  it('rejects incorrect types in unfinished fields before saving', /**
   * Checks that malformed draft fields are rejected before saving.
   * @returns Nothing after verifying the validation error
   */ () => {
    expect(
      /**
       * Attempts to save an invalid city value to exercise draft validation.
       * @returns The save result if validation unexpectedly succeeds
       */ () => service.update('permit-42', { usageDetails: { city: [] } }),
    ).toThrow('usageDetails.city must be a string');
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('removes a permit by ID through the repository', /**
   * Checks that removal delegates the numeric permit ID to the repository.
   * @returns Nothing after verifying the removal request
   */ () => {
    repository.remove.mockReturnValue('removed');

    expect(service.remove(42)).toBe('removed');
    expect(repository.remove).toHaveBeenCalledExactlyOnceWith(42);
  });
});
