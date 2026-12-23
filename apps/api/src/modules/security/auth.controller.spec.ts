import { UnauthorizedException } from '@nestjs/common';
import type { Response } from 'express';
import { authConfig } from '../../config/auth.config.js';
import { AuthController } from './auth.controller.js';
import type { AuthService } from './auth.service.js';
import type { AuthenticatedRequest } from './auth-request.types.js';
import type { JwtClaims } from './jwt/jwt.types.js';

const config = {
  ...authConfig,
  cookies: {
    ...authConfig.cookies,
    accessName: 'test_access',
    refreshName: 'test_refresh',
    secure: true,
  },
};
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
 * Defines the AuthController unit tests.
 * @returns Nothing after registering the tests.
 */
describe('AuthController', () => {
  const service = {
    me: vi.fn(),
    logout: vi.fn(),
    logoutAll: vi.fn(),
    refresh: vi.fn(),
  };
  const response = { cookie: vi.fn(), clearCookie: vi.fn() };
  const controller = new AuthController(
    service as unknown as AuthService,
    config,
  );
  let request: AuthenticatedRequest;

  /**
   * Resets the isolated test state before each scenario.
   * @returns Nothing after resetting the test state.
   */
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T12:00:00Z'));
    request = {
      auth: claims,
      headers: { cookie: 'unrelated=value; test_refresh=refresh%2Btoken' },
    } as AuthenticatedRequest;
  });

  /**
   * Restores real timers after each scenario.
   * @returns Nothing after restoring the timers.
   */
  afterEach(() => {
    vi.useRealTimers();
  });

  /**
   * Passes validated claims to the session service.
   * @returns Nothing after the assertions complete.
   */
  it('passes validated claims to the session service', () => {
    // Arrange
    const session = {
      subject: 'applicant-1',
      actor: 'APPLICANT',
      tokenUse: 'ACCESS',
    };
    service.me.mockReturnValue(session);

    // Act
    const result = controller.me(request);

    // Assert
    expect(result).toBe(session);
    expect(service.me).toHaveBeenCalledExactlyOnceWith(claims, undefined);
  });

  /**
   * Rejects session and logout-all requests without claims.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects session and logout-all requests without claims', async () => {
    // Arrange
    delete request.auth;

    // Act
    /**
     * Invokes the operation expected to reject invalid authentication.
     * @returns The operation result, if authentication succeeds.
     */
    const action = () => controller.me(request);
    const result = controller.logoutAll(
      request,
      response as unknown as Response,
    );

    // Assert
    expect(action).toThrow(UnauthorizedException);
    await expect(result).rejects.toBeInstanceOf(UnauthorizedException);
    expect(service.me).not.toHaveBeenCalled();
    expect(service.logoutAll).not.toHaveBeenCalled();
    expect(response.clearCookie).not.toHaveBeenCalled();
  });

  /**
   * Clears both configured cookies after values.
   * @param method - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each(['logout', 'logoutAll'] as const)(
    'clears both configured cookies after %s',
    async (method) => {
      // Arrange
      // Use the test fixtures provided by this suite.

      // Act
      await controller[method](request, response as unknown as Response);

      // Assert
      if (method === 'logout') {
        expect(service.logout).toHaveBeenCalledExactlyOnceWith('refresh+token');
      } else {
        expect(service.logoutAll).toHaveBeenCalledExactlyOnceWith({
          subject: 'applicant-1',
          actor: 'APPLICANT',
        });
      }
      expect(response.clearCookie).toHaveBeenCalledTimes(2);
      expect(response.clearCookie).toHaveBeenNthCalledWith(1, 'test_access', {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: config.cookies.accessPath,
      });
      expect(response.clearCookie).toHaveBeenNthCalledWith(2, 'test_refresh', {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: config.cookies.refreshPath,
      });
      expect(service[method].mock.invocationCallOrder[0]).toBeLessThan(
        response.clearCookie.mock.invocationCallOrder[0],
      );
    },
  );

  /**
   * Allows logout without a refresh cookie.
   * @returns A promise resolving after the assertions complete.
   */
  it('allows logout without a refresh cookie', async () => {
    // Arrange
    request.headers = {};

    // Act
    await controller.logout(request, response as unknown as Response);

    // Assert
    expect(service.logout).toHaveBeenCalledExactlyOnceWith(undefined);
    expect(response.clearCookie).toHaveBeenCalledTimes(2);
  });

  /**
   * Writes rotated tokens with the configured cookie attributes and lifetimes.
   * @returns A promise resolving after the assertions complete.
   */
  it('writes rotated tokens with the configured cookie attributes and lifetimes', async () => {
    // Arrange
    service.refresh.mockResolvedValue({
      accessToken: 'new-access',
      refreshToken: 'new-refresh',
      refreshTokenExpiresAt: new Date(Date.now() + 60_000),
    });

    // Act
    await controller.refresh(request, response as unknown as Response);

    // Assert
    expect(service.refresh).toHaveBeenCalledExactlyOnceWith('refresh+token');
    expect(response.cookie).toHaveBeenCalledTimes(2);
    expect(response.cookie).toHaveBeenNthCalledWith(
      1,
      'test_access',
      'new-access',
      {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: config.cookies.accessPath,
        maxAge: config.jwt.accessTokenTtlSeconds * 1000,
      },
    );
    expect(response.cookie).toHaveBeenNthCalledWith(
      2,
      'test_refresh',
      'new-refresh',
      {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: config.cookies.refreshPath,
        maxAge: 60_000,
      },
    );
  });

  /**
   * Passes a missing or malformed refresh cookie to the service.
   * @param cookie - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([undefined, 'test_refresh=%ZZ'])(
    'passes a missing or malformed refresh cookie to the service (%s)',
    async (cookie) => {
      // Arrange
      request.headers.cookie = cookie;
      service.refresh.mockRejectedValue(new UnauthorizedException());

      // Act
      const result = controller.refresh(
        request,
        response as unknown as Response,
      );

      // Assert
      await expect(result).rejects.toBeInstanceOf(UnauthorizedException);
      expect(service.refresh).toHaveBeenCalledExactlyOnceWith(undefined);
      expect(response.cookie).not.toHaveBeenCalled();
    },
  );

  /**
   * Does not alter cookies when values fails.
   * @param method - The value for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each(['logout', 'logoutAll', 'refresh'] as const)(
    'does not alter cookies when %s fails',
    async (method) => {
      // Arrange
      const error = new Error('Session operation failed');
      service[method].mockRejectedValue(error);

      // Act
      const result = controller[method](
        request,
        response as unknown as Response,
      );

      // Assert
      await expect(result).rejects.toBe(error);
      expect(response.cookie).not.toHaveBeenCalled();
      expect(response.clearCookie).not.toHaveBeenCalled();
    },
  );
});
