import type { PrismaService } from '../../prisma/prisma.service.js';
import { AdminRepository } from './admin.repository.js';

/**
 * Defines the AdminRepository unit tests.
 * @returns Nothing after registering the tests.
 */
describe('AdminRepository', () => {
  const prisma = {
    administrator: { findUnique: vi.fn() },
    authAuditEvent: { create: vi.fn() },
  };
  const repository = new AdminRepository(prisma as unknown as PrismaService);

  /**
   * Resets the isolated test state before each scenario.
   * @returns Nothing after resetting the test state.
   */
  beforeEach(() => {
    vi.resetAllMocks();
    prisma.authAuditEvent.create.mockResolvedValue({ uuid: 'audit-1' });
  });

  /**
   * Returns the login record or null.
   * @param record - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([null, { uuid: 'admin-1', passwordHash: 'stored-hash' }])(
    'returns the login record or null (%j)',
    async (record) => {
      // Arrange
      prisma.administrator.findUnique.mockResolvedValue(record);

      // Act
      const result = await repository.findByEmail('admin@example.test');

      // Assert
      expect(result).toBe(record);
      expect(prisma.administrator.findUnique).toHaveBeenCalledExactlyOnceWith({
        where: { email: 'admin@example.test' },
        select: { uuid: true, passwordHash: true },
      });
    },
  );

  /**
   * Audits a successful login with IP values.
   * @param ipAddress - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([undefined, '127.0.0.1'])(
    'audits a successful login with IP %s',
    async (ipAddress) => {
      // Arrange
      // Use the test fixtures provided by this suite.

      // Act
      const result = await repository.recordLoginSuccess('admin-1', ipAddress);

      // Assert
      expect(result).toBeUndefined();
      expect(prisma.authAuditEvent.create).toHaveBeenCalledExactlyOnceWith({
        data: {
          eventType: 'LOGIN_SUCCESS',
          actor: 'ADMINISTRATOR',
          principalId: 'admin-1',
          provider: 'LOCAL',
          success: true,
          ...(ipAddress === undefined ? {} : { ipAddress }),
        },
      });
    },
  );

  /**
   * Audits the selected scenario without storing credentials.
   * @param options - The values for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([
    {
      administratorId: undefined,
      ipAddress: undefined,
      reason: 'invalid_credentials',
    },
    {
      administratorId: 'admin-1',
      ipAddress: '127.0.0.1',
      reason: 'invalid_credentials',
    },
    {
      administratorId: undefined,
      ipAddress: '127.0.0.1',
      reason: 'rate_limited',
    },
  ] as const)(
    'audits $reason without storing credentials',
    async ({ administratorId, ipAddress, reason }) => {
      // Arrange
      // Use the test fixtures provided by this suite.

      // Act
      const result = await repository.recordLoginFailure(
        administratorId,
        ipAddress,
        reason,
      );

      // Assert
      expect(result).toBeUndefined();
      expect(prisma.authAuditEvent.create).toHaveBeenCalledExactlyOnceWith({
        data: {
          eventType: 'LOGIN_FAILURE',
          provider: 'LOCAL',
          success: false,
          metadata: { reason },
          ...(administratorId === undefined
            ? {}
            : { actor: 'ADMINISTRATOR', principalId: administratorId }),
          ...(ipAddress === undefined ? {} : { ipAddress }),
        },
      });
    },
  );

  /**
   * Propagates audit persistence failures.
   * @returns A promise resolving after the assertions complete.
   */
  it('propagates audit persistence failures', async () => {
    // Arrange
    const error = new Error('Audit unavailable');
    prisma.authAuditEvent.create.mockRejectedValue(error);

    // Act
    const result = repository.recordLoginSuccess('admin-1');
    const result1 = repository.recordLoginFailure(
      undefined,
      undefined,
      'invalid_credentials',
    );

    // Assert
    await expect(result).rejects.toBe(error);
    await expect(result1).rejects.toBe(error);
  });
});
