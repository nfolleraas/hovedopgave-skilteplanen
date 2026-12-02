import { Test } from '@nestjs/testing';
import type { Prisma } from '../../generated/prisma/client.js';
import { ApplicationType, Status } from '../../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AreasRepository } from './areas.repository.js';

const caseNumber = 'APP-123';
const application = {
  caseNumber,
  type: ApplicationType.RoadUsePermit,
  status: Status.Draft,
};
const applicationSelect = { caseNumber: true, type: true, status: true };
const areaInclude = { areaDetail: true, areaSize: true };

describe('AreasRepository', () => {
  const transaction = {
    $queryRaw: vi.fn(),
    application: { findUniqueOrThrow: vi.fn() },
    area: { create: vi.fn(), update: vi.fn(), delete: vi.fn(), count: vi.fn() },
    areaDetail: { delete: vi.fn() },
    areaSize: { delete: vi.fn() },
  };
  const prisma = {
    application: { findUniqueOrThrow: vi.fn() },
    area: { findMany: vi.fn(), findUniqueOrThrow: vi.fn() },
    $transaction: vi.fn((run: (tx: typeof transaction) => Promise<unknown>) =>
      run(transaction),
    ),
  };
  let repository: AreasRepository;

  beforeEach(async () => {
    vi.clearAllMocks();
    transaction.application.findUniqueOrThrow.mockResolvedValue(application);
    const module = await Test.createTestingModule({
      providers: [
        AreasRepository,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    repository = module.get(AreasRepository);
  });

  /**
   * Checks that the application row was locked and read in the transaction.
   */
  function expectApplicationLocked() {
    expect(transaction.$queryRaw).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      caseNumber,
    );
    expect(
      transaction.application.findUniqueOrThrow,
    ).toHaveBeenCalledExactlyOnceWith({
      where: { caseNumber },
      select: applicationSelect,
    });
  }

  it('creates every area after checking the locked application', async () => {
    const areas: Prisma.AreaCreateInput[] = [
      {
        roadName: 'Strandvej',
        postalCode: '5000',
        application: { connect: { caseNumber } },
      },
      {
        roadName: 'Adamsgade',
        postalCode: '5000',
        application: { connect: { caseNumber } },
      },
    ];
    transaction.area.create
      .mockResolvedValueOnce({ uuid: 'area-1' })
      .mockResolvedValueOnce({ uuid: 'area-2' });
    const check = vi.fn();

    await expect(repository.addMany(caseNumber, areas, check)).resolves.toEqual(
      [{ uuid: 'area-1' }, { uuid: 'area-2' }],
    );
    expectApplicationLocked();
    expect(check).toHaveBeenCalledExactlyOnceWith(application);
    expect(transaction.area.create).toHaveBeenNthCalledWith(1, {
      data: areas[0],
      include: areaInclude,
    });
    expect(transaction.area.create).toHaveBeenNthCalledWith(2, {
      data: areas[1],
      include: areaInclude,
    });
  });

  it('creates no areas when the check rejects the application', async () => {
    const check = vi.fn(() => {
      throw new Error('Not editable');
    });

    await expect(
      repository.addMany(caseNumber, [{} as Prisma.AreaCreateInput], check),
    ).rejects.toThrow('Not editable');
    expect(transaction.area.create).not.toHaveBeenCalled();
  });

  it('gets all areas of an application ordered by ID', async () => {
    const areas = [{ uuid: 'area-1' }];
    prisma.area.findMany.mockResolvedValue(areas);

    await expect(repository.getAllByApplication(caseNumber)).resolves.toBe(
      areas,
    );
    expect(prisma.area.findMany).toHaveBeenCalledExactlyOnceWith({
      where: { applicationId: caseNumber },
      include: areaInclude,
      orderBy: { uuid: 'asc' },
    });
  });

  it('gets an area with its details and application', async () => {
    const area = { uuid: 'area-1' };
    prisma.area.findUniqueOrThrow.mockResolvedValue(area);

    await expect(repository.getById('area-1')).resolves.toBe(area);
    expect(prisma.area.findUniqueOrThrow).toHaveBeenCalledExactlyOnceWith({
      where: { uuid: 'area-1' },
      include: { ...areaInclude, application: true },
    });
  });

  it('updates an area after checking the locked application', async () => {
    const data: Prisma.AreaUpdateInput = { roadName: 'Adamsgade' };
    const updated = { uuid: 'area-1', roadName: 'Adamsgade' };
    transaction.area.update.mockResolvedValue(updated);
    const check = vi.fn();

    await expect(
      repository.update('area-1', caseNumber, data, check),
    ).resolves.toBe(updated);
    expectApplicationLocked();
    expect(check).toHaveBeenCalledExactlyOnceWith(application);
    expect(transaction.area.update).toHaveBeenCalledExactlyOnceWith({
      where: { uuid: 'area-1' },
      data,
      include: areaInclude,
    });
  });

  it('deletes an area before its detail and size records', async () => {
    const area = {
      uuid: 'area-1',
      areaDetailId: 'detail-1',
      areaSizeId: 'size-1',
    };
    transaction.area.count.mockResolvedValue(2);
    transaction.area.delete.mockResolvedValue(area);
    const check = vi.fn();

    await expect(repository.delete('area-1', caseNumber, check)).resolves.toBe(
      area,
    );
    expectApplicationLocked();
    expect(transaction.area.count).toHaveBeenCalledExactlyOnceWith({
      where: { applicationId: caseNumber },
    });
    expect(check).toHaveBeenCalledExactlyOnceWith(application, 2);
    expect(transaction.area.delete).toHaveBeenCalledExactlyOnceWith({
      where: { uuid: 'area-1' },
    });
    expect(transaction.areaDetail.delete).toHaveBeenCalledExactlyOnceWith({
      where: { uuid: 'detail-1' },
    });
    expect(transaction.areaSize.delete).toHaveBeenCalledExactlyOnceWith({
      where: { uuid: 'size-1' },
    });
    // The area holds the foreign keys, so it must go first.
    expect(transaction.area.delete.mock.invocationCallOrder[0]).toBeLessThan(
      transaction.areaDetail.delete.mock.invocationCallOrder[0],
    );
  });

  it('deletes an area without details on its own', async () => {
    transaction.area.count.mockResolvedValue(2);
    transaction.area.delete.mockResolvedValue({
      uuid: 'area-1',
      areaDetailId: null,
      areaSizeId: null,
    });

    await repository.delete('area-1', caseNumber, vi.fn());

    expect(transaction.areaDetail.delete).not.toHaveBeenCalled();
    expect(transaction.areaSize.delete).not.toHaveBeenCalled();
  });

  it('deletes nothing when the check rejects the delete', async () => {
    transaction.area.count.mockResolvedValue(1);
    const check = vi.fn(() => {
      throw new Error('Last area');
    });

    await expect(
      repository.delete('area-1', caseNumber, check),
    ).rejects.toThrow('Last area');
    expect(check).toHaveBeenCalledExactlyOnceWith(application, 1);
    expect(transaction.area.delete).not.toHaveBeenCalled();
  });

  it('gets the application fields that decide how areas may change', async () => {
    prisma.application.findUniqueOrThrow.mockResolvedValue(application);

    await expect(repository.getApplication(caseNumber)).resolves.toBe(
      application,
    );
    expect(
      prisma.application.findUniqueOrThrow,
    ).toHaveBeenCalledExactlyOnceWith({
      where: { caseNumber },
      select: applicationSelect,
    });
  });
});
