import type { PrismaService } from '../../prisma/prisma.service.js';
import { RefreshTokenRepository } from './refresh-token.repository.js';

const now = new Date('2026-12-08T12:00:00Z');
const expiresAt = new Date('2026-12-09T12:00:00Z');
const principal = { subject: 'applicant-1', actor: 'APPLICANT' as const };
const storedToken = {
  uuid: 'token-1',
  tokenHash: 'old-hash',
  principalId: principal.subject,
  actor: principal.actor,
  expiresAt,
  revokedAt: null,
  replacedById: null,
};
const rotationInput = {
  tokenHash: 'old-hash',
  replacementId: 'token-2',
  replacementHash: 'new-hash',
  rotatedAt: now,
};

/**
 * Defines the RefreshTokenRepository unit tests.
 * @returns Nothing after registering the tests.
 */
describe('RefreshTokenRepository', () => {
  const transaction = {
    applicant: { findUnique: vi.fn() },
    caseWorker: { findUnique: vi.fn() },
    administrator: { findUnique: vi.fn() },
    refreshToken: {
      create: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      delete: vi.fn(),
    },
    authAuditEvent: { create: vi.fn() },
  };
  const prisma = {
    /**
     * Runs a repository operation against the transaction mock.
     * @param run - The repository transaction callback.
     * @returns The result of the transaction callback.
     */
    $transaction: vi.fn((run: (tx: typeof transaction) => Promise<unknown>) =>
      run(transaction),
    ),
  };
  const repository = new RefreshTokenRepository(
    prisma as unknown as PrismaService,
  );

  /**
   * Resets the isolated test state before each scenario.
   * @returns Nothing after resetting the test state.
   */
  beforeEach(() => {
    vi.clearAllMocks();
    transaction.applicant.findUnique.mockResolvedValue({ isActive: true });
    transaction.caseWorker.findUnique.mockResolvedValue({
      employeeNumber: 'employee-1',
    });
    transaction.administrator.findUnique.mockResolvedValue({
      uuid: 'admin-1',
    });
    transaction.refreshToken.findUnique.mockResolvedValue({ ...storedToken });
    transaction.refreshToken.updateMany.mockResolvedValue({ count: 1 });
    transaction.refreshToken.create.mockResolvedValue({ uuid: 'token-2' });
    transaction.authAuditEvent.create.mockResolvedValue({ uuid: 'audit-1' });
  });

  /**
   * Creates a hashed token only for an eligible the selected scenario.
   * @param options - The values for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([
    {
      actor: 'APPLICANT',
      subject: 'applicant-1',
      model: 'applicant',
      where: { uuid: 'applicant-1' },
      select: { isActive: true },
    },
    {
      actor: 'CASE_WORKER',
      subject: 'employee-1',
      model: 'caseWorker',
      where: { employeeNumber: 'employee-1' },
      select: { employeeNumber: true },
    },
    {
      actor: 'ADMINISTRATOR',
      subject: 'admin-1',
      model: 'administrator',
      where: { uuid: 'admin-1' },
      select: { uuid: true },
    },
  ] as const)(
    'creates a hashed token only for an eligible $actor',
    async ({ actor, subject, model, where, select }) => {
      // Arrange
      const tokenPrincipal = { actor, subject };

      // Act
      const result = await repository.create({
        tokenHash: 'hash',
        principal: tokenPrincipal,
        expiresAt,
      });

      // Assert
      expect(result).toBe(true);
      expect(prisma.$transaction).toHaveBeenCalledOnce();
      expect(transaction[model].findUnique).toHaveBeenCalledExactlyOnceWith({
        where,
        select,
      });
      expect(transaction.refreshToken.create).toHaveBeenCalledExactlyOnceWith({
        data: { tokenHash: 'hash', principalId: subject, actor, expiresAt },
      });
      expect(
        transaction[model].findUnique.mock.invocationCallOrder[0],
      ).toBeLessThan(
        transaction.refreshToken.create.mock.invocationCallOrder[0],
      );
    },
  );

  /**
   * Does not create a token for a missing principal.
   * @param options - The principal and model for this scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([
    { actor: 'APPLICANT', subject: 'applicant-1', model: 'applicant' },
    { actor: 'CASE_WORKER', subject: 'employee-1', model: 'caseWorker' },
    { actor: 'ADMINISTRATOR', subject: 'admin-1', model: 'administrator' },
  ] as const)(
    'does not create a token for a missing $actor',
    async ({ actor, subject, model }) => {
      // Arrange
      transaction[model].findUnique.mockResolvedValue(null);

      // Act
      const result = await repository.create({
        tokenHash: 'hash',
        principal: { actor, subject },
        expiresAt,
      });

      // Assert
      expect(result).toBe(false);
      expect(transaction.refreshToken.create).not.toHaveBeenCalled();
    },
  );

  /**
   * Does not create sessions for inactive applicants.
   * @returns A promise resolving after the assertions complete.
   */
  it('does not create sessions for inactive applicants', async () => {
    // Arrange
    transaction.applicant.findUnique.mockResolvedValue({ isActive: false });

    // Act
    const result = await repository.create({
      tokenHash: 'hash',
      principal,
      expiresAt,
    });

    // Assert
    expect(result).toBe(false);
    expect(transaction.refreshToken.create).not.toHaveBeenCalled();
  });

  /**
   * Rotates atomically, preserves absolute expiry, and audits success.
   * @returns A promise resolving after the assertions complete.
   */
  it('rotates atomically, preserves absolute expiry, and audits success', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const result = await repository.rotate(rotationInput);

    // Assert
    expect(result).toEqual({
      status: 'rotated',
      principal,
      expiresAt,
    });
    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(transaction.refreshToken.findUnique).toHaveBeenCalledExactlyOnceWith(
      { where: { tokenHash: 'old-hash' } },
    );
    expect(transaction.refreshToken.create).toHaveBeenCalledExactlyOnceWith({
      data: {
        uuid: 'token-2',
        tokenHash: 'new-hash',
        principalId: 'applicant-1',
        actor: 'APPLICANT',
        expiresAt,
      },
    });
    expect(transaction.refreshToken.updateMany).toHaveBeenCalledExactlyOnceWith(
      {
        where: {
          uuid: 'token-1',
          revokedAt: null,
          replacedById: null,
          expiresAt: { gt: now },
        },
        data: { revokedAt: now, replacedById: 'token-2' },
      },
    );
    expect(transaction.authAuditEvent.create).toHaveBeenCalledExactlyOnceWith({
      data: {
        eventType: 'REFRESH_SUCCESS',
        actor: 'APPLICANT',
        principalId: 'applicant-1',
        success: true,
      },
    });
    expect(transaction.refreshToken.delete).not.toHaveBeenCalled();
  });

  /**
   * Rejects unknown tokens without writes or audit events.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects unknown tokens without writes or audit events', async () => {
    // Arrange
    transaction.refreshToken.findUnique.mockResolvedValue(null);

    // Act
    const result = await repository.rotate(rotationInput);

    // Assert
    expect(result).toEqual({
      status: 'invalid',
    });
    expect(transaction.refreshToken.create).not.toHaveBeenCalled();
    expect(transaction.refreshToken.updateMany).not.toHaveBeenCalled();
    expect(transaction.authAuditEvent.create).not.toHaveBeenCalled();
  });

  /**
   * Rejects unusable tokens and audits the selected scenario.
   * @param options - The values for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([
    {
      changes: { replacedById: 'replacement-1' },
      eventType: 'REFRESH_REUSE',
      metadata: undefined,
    },
    {
      changes: { revokedAt: now },
      eventType: 'REFRESH_FAILURE',
      metadata: { reason: 'already_revoked' },
    },
    {
      changes: { expiresAt: now },
      eventType: 'REFRESH_FAILURE',
      metadata: { reason: 'expired' },
    },
    {
      changes: { expiresAt: new Date(now.getTime() - 1) },
      eventType: 'REFRESH_FAILURE',
      metadata: { reason: 'expired' },
    },
  ])(
    'rejects unusable tokens and audits $eventType ($changes)',
    async ({ changes, eventType, metadata }) => {
      // Arrange
      transaction.refreshToken.findUnique.mockResolvedValue({
        ...storedToken,
        ...changes,
      });

      // Act
      const result = await repository.rotate(rotationInput);

      // Assert
      expect(result).toEqual({
        status: 'invalid',
      });
      expect(transaction.authAuditEvent.create).toHaveBeenCalledExactlyOnceWith(
        {
          data: {
            eventType,
            actor: 'APPLICANT',
            principalId: 'applicant-1',
            success: false,
            ...(metadata === undefined ? {} : { metadata }),
          },
        },
      );
      expect(transaction.applicant.findUnique).not.toHaveBeenCalled();
      expect(transaction.refreshToken.create).not.toHaveBeenCalled();
      expect(transaction.refreshToken.updateMany).not.toHaveBeenCalled();
    },
  );

  /**
   * Revokes the token when its applicant is unavailable.
   * @param record - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([null, { isActive: false }])(
    'revokes the token when its applicant is unavailable (%j)',
    async (record) => {
      // Arrange
      transaction.applicant.findUnique.mockResolvedValue(record);

      // Act
      const result = await repository.rotate(rotationInput);

      // Assert
      expect(result).toEqual({
        status: 'invalid',
      });
      expect(
        transaction.refreshToken.updateMany,
      ).toHaveBeenCalledExactlyOnceWith({
        where: { uuid: 'token-1', revokedAt: null },
        data: { revokedAt: now },
      });
      expect(transaction.refreshToken.create).not.toHaveBeenCalled();
      expect(transaction.authAuditEvent.create).toHaveBeenCalledExactlyOnceWith(
        {
          data: {
            eventType: 'REFRESH_FAILURE',
            actor: 'APPLICANT',
            principalId: 'applicant-1',
            success: false,
            metadata: { reason: 'principal_unavailable' },
          },
        },
      );
    },
  );

  /**
   * Deletes the unused replacement when another rotation wins.
   * @returns A promise resolving after the assertions complete.
   */
  it('deletes the unused replacement when another rotation wins', async () => {
    // Arrange
    transaction.refreshToken.updateMany.mockResolvedValue({ count: 0 });

    // Act
    const result = await repository.rotate(rotationInput);

    // Assert
    expect(result).toEqual({
      status: 'invalid',
    });
    expect(transaction.refreshToken.create).toHaveBeenCalledOnce();
    expect(transaction.refreshToken.delete).toHaveBeenCalledExactlyOnceWith({
      where: { uuid: 'token-2' },
    });
    expect(transaction.authAuditEvent.create).toHaveBeenCalledExactlyOnceWith({
      data: {
        eventType: 'REFRESH_REUSE',
        actor: 'APPLICANT',
        principalId: 'applicant-1',
        success: false,
      },
    });
  });

  /**
   * Revokes one active token and audits logout.
   * @returns A promise resolving after the assertions complete.
   */
  it('revokes one active token and audits logout', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const result = await repository.revoke('old-hash', now);

    // Assert
    expect(result).toBeUndefined();
    expect(transaction.refreshToken.findUnique).toHaveBeenCalledExactlyOnceWith(
      { where: { tokenHash: 'old-hash' } },
    );
    expect(transaction.refreshToken.updateMany).toHaveBeenCalledExactlyOnceWith(
      {
        where: { uuid: 'token-1', revokedAt: null },
        data: { revokedAt: now },
      },
    );
    expect(transaction.authAuditEvent.create).toHaveBeenCalledExactlyOnceWith({
      data: {
        eventType: 'LOGOUT',
        actor: 'APPLICANT',
        principalId: 'applicant-1',
        success: true,
      },
    });
  });

  /**
   * Ignores unknown logout tokens.
   * @returns A promise resolving after the assertions complete.
   */
  it('ignores unknown logout tokens', async () => {
    // Arrange
    transaction.refreshToken.findUnique.mockResolvedValue(null);

    // Act
    const result = await repository.revoke('unknown-hash', now);

    // Assert
    expect(result).toBeUndefined();
    expect(transaction.refreshToken.updateMany).not.toHaveBeenCalled();
    expect(transaction.authAuditEvent.create).not.toHaveBeenCalled();
  });

  /**
   * Does not audit a token that was already revoked.
   * @returns A promise resolving after the assertions complete.
   */
  it('does not audit a token that was already revoked', async () => {
    // Arrange
    transaction.refreshToken.updateMany.mockResolvedValue({ count: 0 });

    // Act
    await repository.revoke('old-hash', now);

    // Assert
    expect(transaction.authAuditEvent.create).not.toHaveBeenCalled();
  });

  /**
   * Revokes all active sessions for only this principal.
   * @param count - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([0, 3])(
    'revokes all active sessions for only this principal (count: %s)',
    async (count) => {
      // Arrange
      transaction.refreshToken.updateMany.mockResolvedValue({ count });

      // Act
      const result = await repository.revokeAll(principal, now);

      // Assert
      expect(result).toBe(count);
      expect(
        transaction.refreshToken.updateMany,
      ).toHaveBeenCalledExactlyOnceWith({
        where: {
          principalId: 'applicant-1',
          actor: 'APPLICANT',
          revokedAt: null,
        },
        data: { revokedAt: now },
      });
      expect(transaction.authAuditEvent.create).toHaveBeenCalledExactlyOnceWith(
        {
          data: {
            eventType: 'LOGOUT',
            actor: 'APPLICANT',
            principalId: 'applicant-1',
            success: true,
            metadata: { scope: 'all', revokedTokenCount: count },
          },
        },
      );
    },
  );

  /**
   * Propagates rotation write failures without reporting success.
   * @returns A promise resolving after the assertions complete.
   */
  it('propagates rotation write failures without reporting success', async () => {
    // Arrange
    const error = new Error('Write failed');
    transaction.refreshToken.create.mockRejectedValueOnce(error);

    // Act
    const result = repository.rotate(rotationInput);

    // Assert
    await expect(result).rejects.toBe(error);
    expect(transaction.refreshToken.updateMany).not.toHaveBeenCalled();
    expect(transaction.authAuditEvent.create).not.toHaveBeenCalled();
  });
});
