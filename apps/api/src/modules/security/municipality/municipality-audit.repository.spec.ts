import type { PrismaService } from '../../prisma/prisma.service.js';
import { MunicipalityAuditRepository } from './municipality-audit.repository.js';

/**
 * Defines the MunicipalityAuditRepository unit tests.
 * @returns Nothing after registering the tests.
 */
describe('MunicipalityAuditRepository', () => {
  /**
   * Records only the verified municipal identity and login outcome.
   * @returns A promise resolving after the assertions complete.
   */
  it('records only the verified municipal identity and login outcome', async () => {
    // Arrange
    const create = vi.fn().mockResolvedValue({ uuid: 'audit-1' });
    const repository = new MunicipalityAuditRepository({
      authAuditEvent: { create },
    } as unknown as PrismaService);

    // Act
    const result = await repository.recordLoginSuccess('employee-1', {
      issuer: 'https://identity.example.test',
      subject: 'provider-subject',
      municipalityClaim: '10017',
      name: 'Anna Jensen',
      email: 'anna@example.test',
      roles: ['caseworker'],
    });

    // Assert
    expect(result).toBeUndefined();
    expect(create).toHaveBeenCalledExactlyOnceWith({
      data: {
        eventType: 'LOGIN_SUCCESS',
        actor: 'CASE_WORKER',
        principalId: 'employee-1',
        provider: 'KEYCLOAK',
        success: true,
        metadata: {
          loginType: 'MUNICIPALITY',
          providerSubject: 'provider-subject',
          municipalityClaim: '10017',
        },
      },
    });
  });

  /**
   * Propagates audit storage failures.
   * @returns A promise resolving after the assertions complete.
   */
  it('propagates audit storage failures', async () => {
    // Arrange
    const error = new Error('Audit unavailable');
    const create = vi.fn().mockRejectedValue(error);
    const repository = new MunicipalityAuditRepository({
      authAuditEvent: { create },
    } as unknown as PrismaService);

    // Act
    const result = repository.recordLoginSuccess('employee-1', {
      issuer: 'https://identity.example.test',
      subject: 'provider-subject',
      municipalityClaim: '10017',
      name: 'Anna Jensen',
      email: 'anna@example.test',
      roles: ['caseworker'],
    });

    // Assert
    await expect(result).rejects.toBe(error);
  });
});
