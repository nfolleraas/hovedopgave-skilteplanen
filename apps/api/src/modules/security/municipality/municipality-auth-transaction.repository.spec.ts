import type { PrismaService } from '../../prisma/prisma.service.js';
import { MunicipalityAuthTransactionRepository } from './municipality-auth-transaction.repository.js';

/**
 * Defines the MunicipalityAuthTransactionRepository unit tests.
 * @returns Nothing after registering the tests.
 */
describe('MunicipalityAuthTransactionRepository', () => {
  const transaction = {
    authTransaction: { updateMany: vi.fn(), findUniqueOrThrow: vi.fn() },
  };
  const prisma = {
    authTransaction: { create: vi.fn() },
    /**
     * Runs a repository operation against the transaction mock.
     * @param run - The repository transaction callback.
     * @returns The result of the transaction callback.
     */
    $transaction: vi.fn((run: (tx: typeof transaction) => Promise<unknown>) =>
      run(transaction),
    ),
  };
  const repository = new MunicipalityAuthTransactionRepository(
    prisma as unknown as PrismaService,
  );
  const now = new Date('2026-12-08T12:00:00Z');

  /**
   * Resets the isolated test state before each scenario.
   * @returns Nothing after resetting the test state.
   */
  beforeEach(() => {
    vi.clearAllMocks();
  });

  /**
   * Stores the provider, hashed correlation values, and PKCE context.
   * @returns A promise resolving after the assertions complete.
   */
  it('stores the provider, hashed correlation values, and PKCE context', async () => {
    // Arrange
    const input = {
      stateHash: 'state-hash',
      nonceHash: 'nonce-hash',
      pkceVerifier: 'verifier',
      returnPath: '/applications',
      expiresAt: new Date('2026-12-08T12:10:00Z'),
    };
    const stored = { uuid: 'transaction-1', ...input };
    prisma.authTransaction.create.mockResolvedValue(stored);

    // Act
    const result = await repository.create(input);

    // Assert
    expect(result).toBe(stored);
    expect(prisma.authTransaction.create).toHaveBeenCalledExactlyOnceWith({
      data: { ...input, provider: 'KEYCLOAK', loginType: 'MUNICIPALITY' },
    });
  });

  /**
   * Consumes only one unexpired, unused transaction for this provider.
   * @returns A promise resolving after the assertions complete.
   */
  it('consumes only one unexpired, unused transaction for this provider', async () => {
    // Arrange
    const stored = {
      uuid: 'transaction-1',
      stateHash: 'state-hash',
      consumedAt: now,
    };
    transaction.authTransaction.updateMany.mockResolvedValue({ count: 1 });
    transaction.authTransaction.findUniqueOrThrow.mockResolvedValue(stored);

    // Act
    const result = await repository.consume('state-hash', now);

    // Assert
    expect(result).toBe(stored);
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(
      transaction.authTransaction.updateMany,
    ).toHaveBeenCalledExactlyOnceWith({
      where: {
        stateHash: 'state-hash',
        provider: 'KEYCLOAK',
        loginType: 'MUNICIPALITY',
        consumedAt: null,
        expiresAt: { gt: now },
      },
      data: { consumedAt: now },
    });
    expect(
      transaction.authTransaction.findUniqueOrThrow,
    ).toHaveBeenCalledExactlyOnceWith({ where: { stateHash: 'state-hash' } });
    expect(
      transaction.authTransaction.updateMany.mock.invocationCallOrder[0],
    ).toBeLessThan(
      transaction.authTransaction.findUniqueOrThrow.mock.invocationCallOrder[0],
    );
  });

  /**
   * Does not read a transaction unless exactly one was consumed.
   * @param count - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([0, 2])(
    'does not read a transaction unless exactly one was consumed (count: %s)',
    async (count) => {
      // Arrange
      transaction.authTransaction.updateMany.mockResolvedValue({ count });

      // Act
      const result = await repository.consume('state-hash', now);

      // Assert
      expect(result).toBeNull();
      expect(
        transaction.authTransaction.findUniqueOrThrow,
      ).not.toHaveBeenCalled();
    },
  );

  /**
   * Propagates a failed consumption without reading the transaction.
   * @returns A promise resolving after the assertions complete.
   */
  it('propagates a failed consumption without reading the transaction', async () => {
    // Arrange
    const error = new Error('Database unavailable');
    transaction.authTransaction.updateMany.mockRejectedValueOnce(error);

    // Act
    const result = repository.consume('state-hash', now);

    // Assert
    await expect(result).rejects.toBe(error);
    expect(
      transaction.authTransaction.findUniqueOrThrow,
    ).not.toHaveBeenCalled();
  });
});
