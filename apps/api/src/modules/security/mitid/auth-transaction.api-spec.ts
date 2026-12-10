import { randomUUID } from 'node:crypto';
import { Test, type TestingModule } from '@nestjs/testing';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuthTransactionRepository } from './auth-transaction.repository.js';

/**
 * Defines the security test scenarios.
 * @returns Nothing after registering the tests.
 */
describe('OIDC authorization transaction persistence', () => {
  let moduleFixture: TestingModule;
  let prisma: PrismaService;
  let repository: AuthTransactionRepository;
  const stateHashes: string[] = [];

  /**
   * Initializes isolated fixtures before the security tests.
   * @returns A promise resolving after fixture setup.
   */
  beforeAll(async () => {
    moduleFixture = await Test.createTestingModule({
      imports: [PrismaModule],
      providers: [AuthTransactionRepository],
    }).compile();
    prisma = moduleFixture.get(PrismaService);
    repository = moduleFixture.get(AuthTransactionRepository);
  });

  /**
   * Restores test state and releases security test fixtures.
   * @returns A promise resolving after fixture cleanup.
   */
  afterEach(async () => {
    await prisma.authTransaction.deleteMany({
      where: { stateHash: { in: stateHashes.splice(0) } },
    });
  });

  /**
   * Restores test state and releases security test fixtures.
   * @returns A promise resolving after fixture cleanup.
   */
  afterAll(async () => {
    await moduleFixture.close();
  });

  /**
   * Allows exactly one concurrent callback to consume a transaction.
   * @returns A promise resolving after the assertions complete.
   */
  it('allows exactly one concurrent callback to consume a transaction', async () => {
    // Arrange
    const stateHash = randomUUID();
    stateHashes.push(stateHash);
    await createTransaction(stateHash, new Date(Date.now() + 60_000));
    const consumedAt = new Date();

    // Act
    const results = await Promise.all([
      repository.consume(stateHash, consumedAt),
      repository.consume(stateHash, consumedAt),
    ]);

    // Assert
    expect(
      /**
       * Checks whether the result matches the expected outcome.
       * @param result - The fixture value used by this operation.
       * @returns Whether this result should be included.
       */
      results.filter((result) => result !== null),
    ).toHaveLength(1);
    expect(
      /**
       * Checks whether the result matches the expected outcome.
       * @param result - The fixture value used by this operation.
       * @returns Whether this result should be included.
       */
      results.filter((result) => result === null),
    ).toHaveLength(1);
    await expect(
      prisma.authTransaction.findUniqueOrThrow({ where: { stateHash } }),
    ).resolves.toMatchObject({ consumedAt });
  });

  /**
   * Does not consume an expired transaction.
   * @returns A promise resolving after the assertions complete.
   */
  it('does not consume an expired transaction', async () => {
    // Arrange
    const stateHash = randomUUID();
    stateHashes.push(stateHash);
    await createTransaction(stateHash, new Date(Date.now() - 1_000));

    // Act
    const result = await repository.consume(stateHash, new Date());

    // Assert
    expect(result).toBeNull();
  });

  /**
   * Persists an authorization transaction fixture.
   * @param stateHash - The fixture value used by this operation.
   * @param expiresAt - The fixture value used by this operation.
   * @returns A promise resolving after the fixture is stored.
   */
  async function createTransaction(
    stateHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await repository.create({
      loginType: 'PRIVATE_APPLICANT',
      stateHash,
      nonceHash: randomUUID(),
      pkceVerifier: randomUUID(),
      returnPath: null,
      expiresAt,
    });
  }
});
