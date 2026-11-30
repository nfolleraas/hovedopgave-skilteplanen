import { BadRequestException, ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '../../generated/prisma/client.js';
import {
  ApplicationType,
  Direction,
  RoadOwnership,
  RoadSection,
  RoadSide,
  Status,
} from '../../generated/prisma/enums.js';
import {
  type AreaChangeCheck,
  type AreaDeleteCheck,
  AreasRepository,
} from './areas.repository.js';
import { AreasService } from './areas.service.js';

function buildApplication(
  overrides: Partial<{ type: ApplicationType; status: Status }> = {},
) {
  return {
    caseNumber: 'APP-1',
    type: ApplicationType.ExcavationPermit,
    status: Status.Draft,
    ...overrides,
  };
}

function buildArea(overrides: Record<string, unknown> = {}) {
  return {
    uuid: 'area-1',
    roadName: 'Strandvej',
    roadOwnership: RoadOwnership.Municipality,
    postalCode: '5000',
    houseNumberFrom: null,
    houseNumberTo: null,
    alternativeDescription: null,
    isManual: false,
    areaDetailId: 'detail-1',
    areaSizeId: 'size-1',
    applicationId: 'APP-1',
    areaDetail: null,
    areaSize: null,
    application: buildApplication(),
    ...overrides,
  };
}

/** An area where the applicant has filled in all details. */
function buildCompleteArea(overrides: Record<string, unknown> = {}) {
  return buildArea({
    houseNumberFrom: '10',
    houseNumberTo: '24',
    areaDetail: {
      uuid: 'detail-1',
      roadSection: RoadSection.Pavement,
      roadSectionDescription: null,
      roadSide: RoadSide.Right,
      direction: Direction.Along,
    },
    areaSize: {
      uuid: 'size-1',
      lengthInMeters: 18,
      widthInMeters: 0.6,
      depthInMeters: 1.2,
      areaInSquareMeters: 10.8,
    },
    ...overrides,
  });
}

/** What the service passes to the repository, loosely typed for checks. */
type CreateData = Record<string, any>;

/**
 * A fake repository. The write methods run the check on `locked`, the
 * application as the transaction reads it, and on `areaCount`.
 */
function createRepositoryMock() {
  const state = { locked: buildApplication(), areaCount: 2 };
  return {
    state,
    addMany: vi.fn(
      async (
        _caseNumber: string,
        areas: CreateData[],
        check: AreaChangeCheck,
      ) => {
        check(state.locked);
        return areas.map((data) => ({ ...buildArea(), ...data }));
      },
    ),
    getAllByApplication: vi.fn(),
    getById: vi.fn(),
    update: vi.fn(
      async (
        _uuid: string,
        _caseNumber: string,
        _data: CreateData,
        check: AreaChangeCheck,
      ) => {
        check(state.locked);
        return buildArea();
      },
    ),
    delete: vi.fn(
      async (_uuid: string, _caseNumber: string, check: AreaDeleteCheck) => {
        check(state.locked, state.areaCount);
        return buildArea();
      },
    ),
    getApplication: vi.fn(),
  };
}

function notFoundError() {
  return new Prisma.PrismaClientKnownRequestError('No record was found.', {
    code: 'P2025',
    clientVersion: 'test',
  });
}

const road = {
  roadName: 'Strandvej',
  roadOwnership: RoadOwnership.Municipality,
  postalCode: '5000',
};

const completeDetails = {
  houseNumberFrom: '10',
  houseNumberTo: '24',
  roadSection: RoadSection.Pavement,
  roadSide: RoadSide.Right,
  direction: Direction.Along,
  lengthInMeters: 18,
  widthInMeters: 0.6,
  depthInMeters: 1.2,
};

describe('AreasService', () => {
  let service: AreasService;
  let repository: ReturnType<typeof createRepositoryMock>;

  beforeEach(async () => {
    repository = createRepositoryMock();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AreasService,
        { provide: AreasRepository, useValue: repository },
      ],
    }).compile();

    service = module.get<AreasService>(AreasService);
  });

  describe('findByApplication', () => {
    it('returns the application with its areas', async () => {
      repository.getApplication.mockResolvedValue(buildApplication());
      repository.getAllByApplication.mockResolvedValue([buildCompleteArea()]);

      const result = await service.findByApplication('APP-1');

      expect(result.application).toEqual(buildApplication());
      expect(result.areas).toHaveLength(1);
      expect(result.areas[0]).toMatchObject({
        uuid: 'area-1',
        roadSection: RoadSection.Pavement,
        areaInSquareMeters: 10.8,
      });
    });

    it('rejects a missing application', async () => {
      repository.getApplication.mockRejectedValue(notFoundError());

      await expect(service.findByApplication('missing')).rejects.toMatchObject({
        response: { code: 'APPLICATION_NOT_FOUND' },
      });
      expect(repository.getAllByApplication).not.toHaveBeenCalled();
    });
  });

  it('findOne rejects a missing area', async () => {
    repository.getById.mockRejectedValue(notFoundError());

    await expect(service.findOne('missing')).rejects.toMatchObject({
      response: { code: 'AREA_NOT_FOUND' },
    });
  });

  it('create stores a complete manual area with its details (UC-034 A3)', async () => {
    repository.getApplication.mockResolvedValue(buildApplication());

    await service.create({
      applicationId: 'APP-1',
      ...road,
      ...completeDetails,
      isManual: true,
    });

    const [, [data]] = repository.addMany.mock.calls[0];
    expect(data.isManual).toBe(true);
    expect(data.areaDetail).toEqual({
      create: {
        roadSection: RoadSection.Pavement,
        roadSectionDescription: null,
        roadSide: RoadSide.Right,
        direction: Direction.Along,
      },
    });
    expect(data.areaSize.create).toMatchObject({
      lengthInMeters: 18,
      widthInMeters: 0.6,
      depthInMeters: 1.2,
    });
    expect(data.areaSize.create.areaInSquareMeters).toBeCloseTo(10.8);
  });

  describe('createMany (UC-034)', () => {
    it('creates one area per road without details', async () => {
      repository.getApplication.mockResolvedValue(buildApplication());

      await service.createMany({
        applicationId: 'APP-1',
        areas: [
          road,
          {
            roadName: 'Kirkestræde',
            roadOwnership: RoadOwnership.Private,
            postalCode: '5000',
          },
        ],
      });

      const [, areas] = repository.addMany.mock.calls[0];
      expect(areas).toHaveLength(2);
      // Roads from the map step are not manual.
      expect(areas[0].isManual).toBe(false);
      expect(areas[0]).not.toHaveProperty('areaDetail');
      expect(areas[0]).not.toHaveProperty('areaSize');
    });

    it('rejects depth for road use applications (UC-034 A1)', async () => {
      repository.getApplication.mockResolvedValue(
        buildApplication({ type: ApplicationType.RoadUsePermit }),
      );

      await expect(
        service.createMany({
          applicationId: 'APP-1',
          areas: [{ ...road, depthInMeters: 1 }],
        }),
      ).rejects.toMatchObject({
        response: {
          code: 'AREA_FIELDS_NOT_ALLOWED',
          invalidFields: ['depthInMeters'],
        },
      });
      expect(repository.addMany).not.toHaveBeenCalled();
    });

    it('saves no areas when one road is invalid', async () => {
      repository.getApplication.mockResolvedValue(buildApplication());

      await expect(
        service.createMany({
          applicationId: 'APP-1',
          areas: [road, { ...road, widthInMeters: 2 }],
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.addMany).not.toHaveBeenCalled();
    });

    it('rejects new areas when the application is submitted meanwhile', async () => {
      repository.getApplication.mockResolvedValue(buildApplication());
      repository.state.locked = buildApplication({ status: Status.InProgress });

      await expect(
        service.createMany({ applicationId: 'APP-1', areas: [road] }),
      ).rejects.toMatchObject({
        response: { code: 'APPLICATION_NOT_EDITABLE' },
      });
    });

    it('rejects new areas when the application is not editable', async () => {
      repository.getApplication.mockResolvedValue(
        buildApplication({ status: Status.InProgress }),
      );

      await expect(
        service.createMany({ applicationId: 'APP-1', areas: [road] }),
      ).rejects.toMatchObject({
        response: { code: 'APPLICATION_NOT_EDITABLE' },
      });
      expect(repository.addMany).not.toHaveBeenCalled();
    });
  });

  describe('update (UC-036)', () => {
    const validUpdate = {
      houseNumberFrom: '10',
      houseNumberTo: '24',
      roadSection: RoadSection.Pavement,
      roadSide: RoadSide.Right,
      direction: 'Along' as const,
      lengthInMeters: 18,
      widthInMeters: 0.6,
      depthInMeters: 1.2,
    };

    it('saves the details and recalculates the area', async () => {
      repository.getById.mockResolvedValue(buildArea());
      repository.update.mockResolvedValue(buildArea());

      await service.update('area-1', validUpdate);

      const data = repository.update.mock.calls[0][2];
      expect(data.areaSize.upsert.update.areaInSquareMeters).toBeCloseTo(10.8);
      expect(data.areaDetail.upsert.update.roadSide).toBe(RoadSide.Right);
    });

    it('stores house number letters in uppercase', async () => {
      repository.getById.mockResolvedValue(buildArea());
      repository.update.mockResolvedValue(buildArea());

      await service.update('area-1', {
        ...validUpdate,
        houseNumberFrom: '5a',
        houseNumberTo: '9b',
      });

      const data = repository.update.mock.calls[0][2];
      expect(data.houseNumberFrom).toBe('5A');
      expect(data.houseNumberTo).toBe('9B');
    });

    it('keeps saved details that are not part of the update', async () => {
      repository.getById.mockResolvedValue(buildCompleteArea());
      repository.update.mockResolvedValue(buildCompleteArea());

      await service.update('area-1', { lengthInMeters: 25 });

      const data = repository.update.mock.calls[0][2];
      expect(data.areaSize.upsert.update).toEqual({
        lengthInMeters: 25,
        widthInMeters: 0.6,
        depthInMeters: 1.2,
        areaInSquareMeters: 15,
      });
      expect(data.areaDetail.upsert.update.roadSide).toBe(RoadSide.Right);
    });

    it('rejects an incomplete area and lists the missing fields', async () => {
      repository.getById.mockResolvedValue(buildCompleteArea());

      await expect(
        service.update('area-1', {
          houseNumberTo: null,
          roadSection: RoadSection.Other,
        }),
      ).rejects.toMatchObject({
        response: {
          code: 'AREA_INVALID',
          invalidFields: ['houseNumberTo', 'roadSectionDescription'],
        },
      });
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('rejects direction and depth for container applications', async () => {
      repository.getById.mockResolvedValue(
        buildArea({
          application: buildApplication({
            type: ApplicationType.RoadUsePermit,
          }),
        }),
      );

      await expect(service.update('area-1', validUpdate)).rejects.toMatchObject(
        {
          response: {
            code: 'AREA_FIELDS_NOT_ALLOWED',
            invalidFields: ['direction', 'depthInMeters'],
          },
        },
      );
    });

    it('rejects a new road name for an area from the map', async () => {
      repository.getById.mockResolvedValue(buildArea());

      await expect(
        service.update('area-1', {
          roadName: 'Kirkestræde',
          postalCode: '5000',
        }),
      ).rejects.toMatchObject({
        response: {
          code: 'AREA_ROAD_NOT_EDITABLE',
          invalidFields: ['roadName'],
        },
      });
      expect(repository.update).not.toHaveBeenCalled();
    });

    it('renames a manually entered road', async () => {
      repository.getById.mockResolvedValue(
        buildCompleteArea({ isManual: true }),
      );

      await service.update('area-1', { roadName: 'Kirkestræde' });

      expect(repository.update.mock.calls[0][2].roadName).toBe('Kirkestræde');
    });

    it('rejects changes when the application is submitted meanwhile', async () => {
      repository.getById.mockResolvedValue(buildArea());
      repository.state.locked = buildApplication({ status: Status.InProgress });

      await expect(
        service.update('area-1', validUpdate),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('rejects changes when the application is not editable', async () => {
      repository.getById.mockResolvedValue(
        buildArea({
          application: buildApplication({ status: Status.InProgress }),
        }),
      );

      await expect(
        service.update('area-1', validUpdate),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('remove (UC-035)', () => {
    it('deletes the area', async () => {
      repository.getById.mockResolvedValue(buildArea());

      await service.remove('area-1');

      expect(repository.delete).toHaveBeenCalledWith(
        'area-1',
        'APP-1',
        expect.any(Function),
      );
    });

    it('does not delete the last area (UC-035 F1)', async () => {
      repository.getById.mockResolvedValue(buildArea());
      // The count is read inside the delete transaction.
      repository.state.areaCount = 1;

      await expect(service.remove('area-1')).rejects.toMatchObject({
        response: { code: 'LAST_AREA' },
      });
    });

    it('does not delete when the application is not editable (UC-035 F2)', async () => {
      repository.getById.mockResolvedValue(
        buildArea({
          application: buildApplication({ status: Status.Approved }),
        }),
      );

      await expect(service.remove('area-1')).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(repository.delete).not.toHaveBeenCalled();
    });
  });
});
