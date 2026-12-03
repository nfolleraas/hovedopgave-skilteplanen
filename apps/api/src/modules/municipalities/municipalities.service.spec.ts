import { BadRequestException, Logger, NotFoundException } from '@nestjs/common';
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

describe('MunicipalitiesService', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('henter en kommune, der findes', async () => {
    const { service, repository } = createTestService();
    repository.findById.mockResolvedValue(municipality);

    const result = await service.findById(1);

    expect(result).toEqual(municipality);
    expect(repository.findById).toHaveBeenCalledWith(1);
  });

  it('giver 404, hvis kommunen ikke findes', async () => {
    const { service, repository } = createTestService();
    repository.findById.mockResolvedValue(null);

    await expect(service.findById(999)).rejects.toThrow(NotFoundException);
  });

  it('logger opdateringen med den godkendte medarbejders nummer', async () => {
    const { service, repository } = createTestService();
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    repository.update.mockResolvedValue({
      municipality,
      changedFields: ['email'],
    });

    const result = await service.update(1, municipality, 'DEMO-001');

    expect(repository.update).toHaveBeenCalledWith(1, municipality);
    expect(result).toEqual(municipality);
    expect(log).toHaveBeenCalledExactlyOnceWith({
      municipalityId: municipality.id,
      employeeNumber: 'DEMO-001',
      employeeNumberSource: 'mock',
      timestamp: expect.any(String),
      type: 'municipality',
      change: 'updated',
      changedFields: ['email'],
    });
  });

  it('logger ikke en opdatering uden ændringer', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => {});
    const { service, repository } = createTestService();
    repository.update.mockResolvedValue({ municipality, changedFields: [] });

    await expect(service.update(1, municipality, 'DEMO-001')).resolves.toEqual(
      municipality,
    );
    expect(log).not.toHaveBeenCalled();
  });

  it('afviser ugyldigt telefonnummer ved opdatering', async () => {
    const { service, repository } = createTestService();

    await expect(
      service.update(
        1,
        { ...municipality, phoneNumber: '1234567' },
        'DEMO-001',
      ),
    ).rejects.toThrow(BadRequestException);

    expect(repository.update).not.toHaveBeenCalled();
  });

  it('afviser opdatering af en kommune, der ikke findes', async () => {
    const { service, repository } = createTestService();

    repository.update.mockRejectedValue(new NotFoundException());

    await expect(service.update(999, municipality, 'DEMO-001')).rejects.toThrow(
      NotFoundException,
    );
  });
});
