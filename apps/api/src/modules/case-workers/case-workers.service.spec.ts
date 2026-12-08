import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { CaseWorkersRepository } from './case-workers.repository.js';
import { CaseWorkersService } from './case-workers.service.js';

const actorEmployeeNumber = 'ODENSE001';
const municipalityId = 6;
const details = {
  name: 'Anne Müller',
  email: 'anne@example.test',
  phoneNumber: '12345678',
  isSuperUser: false,
};
const input = {
  ...details,
  employeeNumber: 'SB001',
  password: 'Example password',
};

/**
 * Creates a fresh repository mock for each test.
 * @returns The caseworker repository mocks
 */
function mockRepository() {
  return {
    findActor: vi.fn<CaseWorkersRepository['findActor']>(),
    findAllByMunicipality:
      vi.fn<CaseWorkersRepository['findAllByMunicipality']>(),
    create: vi.fn<CaseWorkersRepository['create']>(),
    update: vi.fn<CaseWorkersRepository['update']>(),
    delete: vi.fn<CaseWorkersRepository['delete']>(),
  };
}

/**
 * Groups the caseworker service tests.
 * @returns Nothing
 */
function describeCaseWorkerService(): void {
  let service: CaseWorkersService;
  let repository: ReturnType<typeof mockRepository>;

  beforeEach(
    /**
     * Creates a fresh service with an authorized actor before each test.
     * @returns A promise that resolves when the operation completes
     */
    async () => {
      repository = mockRepository();
      repository.findActor.mockResolvedValue({
        isSuperUser: true,
        municipalityId,
      });

      const module = await Test.createTestingModule({
        providers: [
          CaseWorkersService,
          { provide: CaseWorkersRepository, useValue: repository },
        ],
      }).compile();
      service = module.get(CaseWorkersService);
    },
  );

  /**
   * Checks that listing stays within the actor’s municipality.
   * @returns A promise that resolves when the operation completes
   */
  async function verifyMunicipalityScope(): Promise<void> {
    const workers = [
      { ...details, employeeNumber: input.employeeNumber, municipalityId },
    ];
    repository.findAllByMunicipality.mockResolvedValue(workers);

    await expect(service.findAll(actorEmployeeNumber)).resolves.toEqual(
      workers,
    );
    expect(repository.findAllByMunicipality).toHaveBeenCalledExactlyOnceWith(
      municipalityId,
    );
  }

  it(
    'lists caseworkers only in the acting superuser’s municipality',
    verifyMunicipalityScope,
  );

  /**
   * Checks that an ordinary caseworker cannot list or create workers.
   * @returns A promise that resolves when the operation completes
   */
  async function verifyOrdinaryWorkerPermissions(): Promise<void> {
    repository.findActor.mockResolvedValue({
      isSuperUser: false,
      municipalityId,
    });

    await expect(service.findAll('SB002')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(service.create('SB002', input)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(repository.findAllByMunicipality).not.toHaveBeenCalled();
    expect(repository.create).not.toHaveBeenCalled();
  }

  it(
    'rejects listing and creation for an ordinary caseworker',
    verifyOrdinaryWorkerPermissions,
  );

  it.each([
    ['employee number', { employeeNumber: 'SB-001' }],
    ['name', { name: '123' }],
    ['email address', { email: 'invalid' }],
    ['phone number', { phoneNumber: '1234567' }],
    ['password', { password: '   ' }],
  ])(
    'rejects creation with an invalid %s',
    /**
     * Checks that invalid caseworker data cannot be saved.
     * @param _field - The field under test
     * @param invalidFields - The invalid values to submit
     * @returns A promise that resolves when the operation completes
     */
    async (_field, invalidFields) => {
      await expect(
        service.create(actorEmployeeNumber, { ...input, ...invalidFields }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(repository.create).not.toHaveBeenCalled();
    },
  );

  /**
   * Checks that the last superuser cannot remove their own role.
   * @returns A promise that resolves when the operation completes
   */
  async function verifyLastSuperuserRoleConflict(): Promise<void> {
    repository.update.mockResolvedValue({ conflict: 'lastSuperUser' });

    await expect(
      service.update(actorEmployeeNumber, actorEmployeeNumber, {
        ...details,
        isSuperUser: false,
      }),
    ).rejects.toThrow(ConflictException);
  }

  it(
    'reports a conflict when the last superuser tries to remove their own role',
    verifyLastSuperuserRoleConflict,
  );

  /**
   * Checks that the employee number is immutable.
   * @returns A promise that resolves when the operation completes
   */
  async function verifyEmployeeNumberIsImmutable(): Promise<void> {
    const update = { ...details, employeeNumber: 'SB002' };

    await expect(
      service.update(actorEmployeeNumber, input.employeeNumber, update),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.update).not.toHaveBeenCalled();
  }

  it(
    'rejects changing the employee number during an update',
    verifyEmployeeNumberIsImmutable,
  );

  /**
   * Checks that the last superuser cannot be deleted.
   * @returns A promise that resolves when the operation completes
   */
  async function verifyLastSuperuserDeletionConflict(): Promise<void> {
    repository.delete.mockResolvedValue({ conflict: 'lastSuperUser' });

    await expect(
      service.delete(actorEmployeeNumber, input.employeeNumber),
    ).rejects.toThrow(ConflictException);
    expect(repository.delete).toHaveBeenCalledExactlyOnceWith(
      actorEmployeeNumber,
      input.employeeNumber,
    );
  }

  it(
    'reports a conflict when the repository rejects deleting the last superuser',
    verifyLastSuperuserDeletionConflict,
  );
}

describe('CaseWorkersService', describeCaseWorkerService);
