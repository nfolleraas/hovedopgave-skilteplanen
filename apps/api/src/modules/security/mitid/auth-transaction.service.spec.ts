import { createHash } from 'node:crypto';
import { UnauthorizedException } from '@nestjs/common';
import type { AuthTransaction } from '../../../generated/prisma/client.js';
import type { AuthTransactionRepository } from './auth-transaction.repository.js';
import { AuthTransactionService } from './auth-transaction.service.js';

const NOW = new Date('2026-11-18T12:00:00.000Z');

/**
 * Defines the security test scenarios.
 * @returns Nothing after registering the tests.
 */
describe('AuthTransactionService', () => {
  let repository: {
    create: ReturnType<typeof vi.fn>;
    consume: ReturnType<typeof vi.fn>;
  };
  let service: AuthTransactionService;

  /**
   * Initializes isolated fixtures before the security tests.
   * @returns Nothing after fixture setup.
   */
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    repository = {
      create: vi.fn().mockResolvedValue({}),
      consume: vi.fn(),
    };
    service = new AuthTransactionService(
      repository as unknown as AuthTransactionRepository,
    );
  });

  /**
   * Restores test state and releases security test fixtures.
   * @returns Nothing after fixture cleanup.
   */
  afterEach(() => {
    vi.useRealTimers();
  });

  /**
   * Stores only state and nonce hashes and creates an S256 challenge.
   * @returns A promise resolving after the assertions complete.
   */
  it('stores only state and nonce hashes and creates an S256 challenge', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const result = await service.create('PRIVATE_APPLICANT', '/applications');
    const stored = repository.create.mock.calls[0][0];

    // Assert
    expect(result.state).toHaveLength(43);
    expect(result.nonce).toHaveLength(43);
    expect(stored).toEqual({
      loginType: 'PRIVATE_APPLICANT',
      stateHash: sha256Hex(result.state),
      nonceHash: sha256Hex(result.nonce),
      pkceVerifier: expect.any(String),
      returnPath: '/applications',
      expiresAt: new Date('2026-11-18T12:10:00.000Z'),
    });
    expect(stored.pkceVerifier).toHaveLength(43);
    expect(result.codeChallenge).toBe(
      createHash('sha256').update(stored.pkceVerifier).digest('base64url'),
    );
    expect(JSON.stringify(stored)).not.toContain(result.state);
    expect(JSON.stringify(stored)).not.toContain(result.nonce);
  });

  /**
   * Consumes a transaction by its state hash.
   * @returns A promise resolving after the assertions complete.
   */
  it('consumes a transaction by its state hash', async () => {
    // Arrange
    const transaction = { uuid: 'transaction-1' } as AuthTransaction;
    repository.consume.mockResolvedValue(transaction);

    // Act
    const result = await service.consume('returned-state');

    // Assert
    expect(result).toBe(transaction);
    expect(repository.consume).toHaveBeenCalledWith(
      sha256Hex('returned-state'),
      NOW,
    );
  });

  /**
   * Rejects missing, expired, or already-consumed state generically.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects missing, expired, or already-consumed state generically', async () => {
    // Arrange
    repository.consume.mockResolvedValue(null);

    // Act
    const result = service.consume(undefined);
    const result1 = service.consume('unknown-state');

    // Assert
    await expect(result).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(result1).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

/**
 * Hashes a fixture value with SHA-256.
 * @param value - The fixture value used by this operation.
 * @returns The fixture result.
 */
function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
