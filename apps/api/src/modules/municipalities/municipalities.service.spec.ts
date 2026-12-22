import { Logger, NotFoundException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MunicipalitiesRepository } from './municipalities.repository.js';
import { MunicipalitiesService } from './municipalities.service.js';

const municipality = {
  id: 1,
  name: 'Odense Kommune',
  region: 'Syddanmark',
  email: 'kontakt@odense.dk',
  phoneNumber: '12345678',
  address: {
    street: 'Flakhaven',
    houseNumber: '2',
    postalCode: '5000',
    city: 'Odense C',
  },
};

/**
 * Creates a municipality service with a mock repository so tests can verify
 * service calls without connecting to the database.
 * @returns The service and its repository mocks
 */
function createTestService() {
  const repository = {
    findById: vi.fn(),
    update: vi.fn(),
  };

  const service = new MunicipalitiesService(
    repository as unknown as MunicipalitiesRepository,
  );

  return { service, repository };
}

/**
 * Groups the municipality service tests.
 * @returns Nothing
 */
function describeMunicipalitiesService(): void {
  afterEach(
    /**
     * Restores logger spies and other mocks after each test.
     * @returns Nothing
     */
    () => {
      vi.restoreAllMocks();
    },
  );

  /**
   * Checks that an existing municipality can be retrieved.
   * @returns A promise that resolves when the operation completes
   */
  async function verifyExistingMunicipality(): Promise<void> {
    const { service, repository } = createTestService();
    repository.findById.mockResolvedValue(municipality);

    const result = await service.findById(1);

    expect(result).toEqual(municipality);
    expect(repository.findById).toHaveBeenCalledWith(1);
  }

  it('henter en kommune, der findes', verifyExistingMunicipality);

  /**
   * Checks that a missing municipality is reported as not found.
   * @returns A promise that resolves when the operation completes
   */
  async function verifyMissingMunicipality(): Promise<void> {
    const { service, repository } = createTestService();
    repository.findById.mockResolvedValue(null);

    await expect(service.findById(999)).rejects.toThrow(NotFoundException);
  }

  it('giver 404, hvis kommunen ikke findes', verifyMissingMunicipality);

  /**
   * Checks that the update log identifies the authorized actor.
   * @returns A promise that resolves when the operation completes
   */
  async function verifyUpdateAuditLog(): Promise<void> {
    const { service, repository } = createTestService();
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(
      /**
       * Suppresses logger output while the test inspects the spy.
       * @returns Nothing
       */
      () => {},
    );
    repository.update.mockResolvedValue({
      municipality,
      changedFields: ['email'],
    });

    const patch = {
      email: municipality.email,
      expected: { email: municipality.email },
    };
    const result = await service.update(1, patch, 'DEMO-001');

    expect(repository.update).toHaveBeenCalledWith(1, patch, 'DEMO-001');
    expect(result).toEqual(municipality);
    expect(log).toHaveBeenCalledExactlyOnceWith({
      municipalityId: municipality.id,
      employeeNumber: 'DEMO-001',
      employeeNumberSource: 'authenticated',
      timestamp: expect.any(String),
      type: 'municipality',
      change: 'updated',
      changedFields: ['email'],
    });
  }

  it(
    'logger opdateringen med den godkendte medarbejders nummer',
    verifyUpdateAuditLog,
  );

  /**
   * Checks that a no-op update produces no log event.
   * @returns A promise that resolves when the operation completes
   */
  async function verifyUnchangedMunicipalityIsNotLogged(): Promise<void> {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(
      /**
       * Suppresses logger output while the test inspects the spy.
       * @returns Nothing
       */
      () => {},
    );
    const { service, repository } = createTestService();
    repository.update.mockResolvedValue({ municipality, changedFields: [] });

    await expect(
      service.update(
        1,
        { ...municipality, expected: municipality },
        'DEMO-001',
      ),
    ).resolves.toEqual(municipality);
    expect(log).not.toHaveBeenCalled();
  }

  it(
    'logger ikke en opdatering uden ændringer',
    verifyUnchangedMunicipalityIsNotLogged,
  );

  /**
   * Checks that an invalid phone number prevents an update.
   * @returns A promise that resolves when the operation completes
   */
  async function verifyInvalidPhoneNumber(): Promise<void> {
    const { service, repository } = createTestService();

    await expect(
      service.update(
        1,
        {
          phoneNumber: '1234567',
          expected: { phoneNumber: municipality.phoneNumber },
        },
        'DEMO-001',
      ),
    ).rejects.toMatchObject({ response: { code: 'invalidPhoneNumber' } });

    expect(repository.update).not.toHaveBeenCalled();
  }

  it('afviser ugyldigt telefonnummer ved opdatering', verifyInvalidPhoneNumber);

  /**
   * Checks that updating a missing municipality fails.
   * @returns A promise that resolves when the operation completes
   */
  async function verifyMissingMunicipalityUpdate(): Promise<void> {
    const { service, repository } = createTestService();

    repository.update.mockRejectedValue(new NotFoundException());

    await expect(
      service.update(
        999,
        { ...municipality, expected: municipality },
        'DEMO-001',
      ),
    ).rejects.toThrow(NotFoundException);
  }

  it(
    'afviser opdatering af en kommune, der ikke findes',
    verifyMissingMunicipalityUpdate,
  );
}

describe('MunicipalitiesService', describeMunicipalitiesService);
