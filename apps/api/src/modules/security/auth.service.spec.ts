import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service.js';
import type { JwtClaims } from './jwt/jwt.types.js';
import type { MitidApplicantRepository } from './mitid/mitid-applicant.repository.js';
import type { RefreshTokenService } from './refresh-token/refresh-token.service.js';

const claims: JwtClaims = {
  issuer: 'api',
  audience: 'web',
  subject: 'applicant-1',
  actor: 'APPLICANT',
  tokenUse: 'ACCESS',
  jwtId: 'jwt-1',
  issuedAtTime: 100,
  expirationTime: 700,
};

/**
 * Defines the AuthService unit tests.
 * @returns Nothing after registering the tests.
 */
describe('AuthService', () => {
  const refreshTokens = {
    revoke: vi.fn(),
    rotate: vi.fn(),
    revokeAll: vi.fn(),
  };
  const applicants = { findPendingBusinessCvr: vi.fn() };
  const service = new AuthService(
    refreshTokens as unknown as RefreshTokenService,
    applicants as unknown as MitidApplicantRepository,
  );

  /**
   * Resets the isolated test state before each scenario.
   * @returns Nothing after resetting the test state.
   */
  beforeEach(() => {
    vi.resetAllMocks();
  });

  /**
   * Exposes only the public authentication state.
   * @returns A promise resolving after the assertions complete.
   */
  it('exposes only the public authentication state', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const result = await service.me(claims);

    // Assert
    expect(result).toEqual({
      subject: 'applicant-1',
      actor: 'APPLICANT',
      tokenUse: 'ACCESS',
    });
  });

  /**
   * Includes the selected applicant type for onboarding.
   * @param applicantType - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each(['Private', 'Business'] as const)(
    'includes the %s applicant type for onboarding',
    async (applicantType) => {
      // Arrange
      // Use the test fixtures provided by this suite.

      // Act
      applicants.findPendingBusinessCvr.mockResolvedValue('93644300');
      const result = await service.me({
        ...claims,
        tokenUse: 'ONBOARDING',
        pendingRegistrationId: 'pending-1',
        applicantType,
      });

      // Assert
      expect(result).toEqual({
        subject: 'applicant-1',
        actor: 'APPLICANT',
        tokenUse: 'ONBOARDING',
        applicantType,
        ...(applicantType === 'Business' && { cvrNumber: '93644300' }),
      });
      expect(applicants.findPendingBusinessCvr).toHaveBeenCalledTimes(
        applicantType === 'Business' ? 1 : 0,
      );
    },
  );

  /**
   * Revokes the current token on logout.
   * @returns A promise resolving after the assertions complete.
   */
  it('revokes the current token on logout', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const result = await service.logout('refresh-token');

    // Assert
    expect(result).toBeUndefined();
    expect(refreshTokens.revoke).toHaveBeenCalledExactlyOnceWith(
      'refresh-token',
    );
  });

  /**
   * Ignores a missing logout token.
   * @param token - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([undefined, ''])(
    'ignores a missing logout token (%s)',
    async (token) => {
      // Arrange
      // Use the test fixtures provided by this suite.

      // Act
      const result = await service.logout(token);

      // Assert
      expect(result).toBeUndefined();
      expect(refreshTokens.revoke).not.toHaveBeenCalled();
    },
  );

  /**
   * Rejects a missing refresh token.
   * @param token - The value for this parameterized scenario.
   * @returns Nothing after the assertions complete.
   */
  it.each([undefined, ''])('rejects a missing refresh token (%s)', (token) => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    /**
     * Invokes the operation expected to reject invalid authentication.
     * @returns The operation result, if authentication succeeds.
     */
    const action = () => service.refresh(token);

    // Assert
    expect(action).toThrow(UnauthorizedException);
    expect(refreshTokens.rotate).not.toHaveBeenCalled();
  });

  /**
   * Returns the replacement session from rotation.
   * @returns A promise resolving after the assertions complete.
   */
  it('returns the replacement session from rotation', async () => {
    // Arrange
    const tokens = {
      accessToken: 'access',
      refreshToken: 'refresh',
      refreshTokenExpiresAt: new Date('2026-12-09T12:00:00Z'),
    };
    refreshTokens.rotate.mockResolvedValue(tokens);

    // Act
    const result = await service.refresh('old-token');

    // Assert
    expect(result).toBe(tokens);
    expect(refreshTokens.rotate).toHaveBeenCalledExactlyOnceWith('old-token');
  });

  /**
   * Returns the number of sessions revoked for the principal.
   * @returns A promise resolving after the assertions complete.
   */
  it('returns the number of sessions revoked for the principal', async () => {
    // Arrange
    const principal = { subject: 'admin-1', actor: 'ADMINISTRATOR' as const };
    refreshTokens.revokeAll.mockResolvedValue(3);

    // Act
    const result = await service.logoutAll(principal);

    // Assert
    expect(result).toBe(3);
    expect(refreshTokens.revokeAll).toHaveBeenCalledExactlyOnceWith(principal);
  });

  /**
   * Propagates token revocation failures.
   * @returns A promise resolving after the assertions complete.
   */
  it('propagates token revocation failures', async () => {
    // Arrange
    const error = new Error('Revocation failed');
    refreshTokens.revoke.mockRejectedValue(error);

    // Act
    const result = service.logout('refresh-token');

    // Assert
    await expect(result).rejects.toBe(error);
  });
});
