import { createHash } from 'node:crypto';
import { UnauthorizedException } from '@nestjs/common';
import type { AuthTransaction } from '../../../generated/prisma/client.js';
import type { MunicipalityAuthTransactionRepository } from './municipality-auth-transaction.repository.js';
import { MunicipalityAuthTransactionService } from './municipality-auth-transaction.service.js';

const NOW = new Date('2026-11-23T12:00:00.000Z');

/**
 * Defines the security test scenarios.
 * @returns Nothing after registering the tests.
 */
describe('MunicipalityAuthTransactionService', () => {
  let repository: {
    create: ReturnType<typeof vi.fn>;
    consume: ReturnType<typeof vi.fn>;
  };
  let service: MunicipalityAuthTransactionService;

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
    service = new MunicipalityAuthTransactionService(
      repository as unknown as MunicipalityAuthTransactionRepository,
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
   * Stores hashes and creates an S256 PKCE challenge.
   * @returns A promise resolving after the assertions complete.
   */
  it('stores hashes and creates an S256 PKCE challenge', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const result = await service.create('/cases', 10_017);
    const stored = repository.create.mock.calls[0][0];

    // Assert
    expect(stored).toEqual({
      stateHash: sha256Hex(result.state),
      nonceHash: sha256Hex(result.nonce),
      pkceVerifier: expect.any(String),
      returnPath: '/cases',
      expiresAt: new Date('2026-11-23T12:10:00.000Z'),
    });
    expect(result.codeChallenge).toBe(
      createHash('sha256').update(stored.pkceVerifier).digest('base64url'),
    );
  });

  /**
   * Binds municipality selection into the persisted state hash.
   * @returns A promise resolving after the assertions complete.
   */
  it('binds municipality selection into the persisted state hash', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const result = await service.create('/cases', 10_025);

    // Assert
    expect(result.state).toMatch(/^10025\.[A-Za-z0-9_-]+$/);
    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({ stateHash: sha256Hex(result.state) }),
    );
  });

  /**
   * Rejects a state with a tampered municipality selection.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects a state with a tampered municipality selection', async () => {
    // Arrange
    const transaction = await service.create('/cases', 10_025);
    const tampered = transaction.state.replace('10025.', '10017.');
    repository.consume.mockResolvedValue(null);

    // Act
    const result = service.consume(tampered);

    // Assert
    await expect(result).rejects.toBeInstanceOf(UnauthorizedException);
    expect(repository.consume).toHaveBeenCalledWith(sha256Hex(tampered), NOW);
  });

  /**
   * Consumes state once and rejects invalid state generically.
   * @returns A promise resolving after the assertions complete.
   */
  it('consumes state once and rejects invalid state generically', async () => {
    // Arrange
    const transaction = { uuid: 'transaction-1' } as AuthTransaction;
    repository.consume
      .mockResolvedValueOnce(transaction)
      .mockResolvedValue(null);

    // Act
    const result = await service.consume('returned-state');
    const result1 = service.consume('returned-state');
    const result2 = service.consume(undefined);

    // Assert
    expect(result).toBe(transaction);
    expect(repository.consume).toHaveBeenCalledWith(
      sha256Hex('returned-state'),
      NOW,
    );
    await expect(result1).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(result2).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

/**
 * Hashes an authentication fixture value.
 * @param value - The value to hash.
 * @returns The hexadecimal hash.
 */
function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
