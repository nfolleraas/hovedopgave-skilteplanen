import type { PrismaService } from '../../prisma/prisma.service.js';
import { MunicipalityCaseWorkerRepository } from './municipality-case-worker.repository.js';

/**
 * Defines the MunicipalityCaseWorkerRepository unit tests.
 * @returns Nothing after registering the tests.
 */
describe('MunicipalityCaseWorkerRepository', () => {
  /**
   * Checks that each listed municipality has a matching provider binding.
   * @returns A promise resolving after checking the public projection.
   */
  it('restricts login choices to matching Keycloak realms', async () => {
    const findMany = vi.fn().mockResolvedValue([{ id: 10017, name: 'Odense' }]);
    const repository = new MunicipalityCaseWorkerRepository({
      municipality: { findMany },
    } as unknown as PrismaService);
    const realms = [
      {
        municipalityId: 10017,
        issuer: 'https://id.test',
        municipalityClaim: '10017',
      },
    ];

    await expect(repository.loginChoices([])).resolves.toEqual([]);
    expect(findMany).not.toHaveBeenCalled();
    await expect(repository.loginChoices(realms)).resolves.toEqual([
      { id: 10017, name: 'Odense' },
    ]);
    expect(findMany).toHaveBeenCalledExactlyOnceWith({
      where: { authProviders: { some: { provider: 'KEYCLOAK', OR: realms } } },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  });

  /**
   * Binds the external subject to its issuer and municipality.
   * @param record - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([
    null,
    {
      caseWorker: { employeeNumber: 'employee-1', municipalityId: 10017 },
      municipalityProvider: { municipalityId: 10017 },
    },
  ])(
    'binds the external subject to its issuer and municipality (%j)',
    async (record) => {
      // Arrange
      const findFirst = vi.fn().mockResolvedValue(record);
      const repository = new MunicipalityCaseWorkerRepository({
        caseWorkerExternalIdentity: { findFirst },
      } as unknown as PrismaService);

      // Act
      const result = await repository.findLinkedIdentity({
        issuer: 'https://identity.example.test',
        subject: 'provider-subject',
        municipalityClaim: '10017',
        name: 'Anna Jensen',
        email: 'anna@example.test',
        roles: ['caseworker'],
      });

      // Assert
      expect(result).toBe(record);
      expect(findFirst).toHaveBeenCalledExactlyOnceWith({
        where: {
          subject: 'provider-subject',
          municipalityProvider: {
            provider: 'KEYCLOAK',
            issuer: 'https://identity.example.test',
            municipalityClaim: '10017',
          },
        },
        select: {
          caseWorker: {
            select: { employeeNumber: true, municipalityId: true },
          },
          municipalityProvider: { select: { municipalityId: true } },
        },
      });
    },
  );
});
