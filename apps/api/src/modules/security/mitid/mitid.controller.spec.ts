import {
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { authConfig } from '../../../config/auth.config.js';
import { MitidController } from './mitid.controller.js';
import type { MitidService } from './mitid.service.js';

const config = {
  ...authConfig,
  cookies: { ...authConfig.cookies, secure: true },
};

/**
 * Defines the MitidController unit tests.
 * @returns Nothing after registering the tests.
 */
describe('MitidController', () => {
  const service = {
    startPrivate: vi.fn(),
    startBusiness: vi.fn(),
    callback: vi.fn(),
  };
  const response = {
    req: { headers: { accept: 'application/json' } },
    cookie: vi.fn(),
    clearCookie: vi.fn(),
    vary: vi.fn(),
    redirect: vi.fn(),
    json: vi.fn(),
  };
  const controller = new MitidController(
    service as unknown as MitidService,
    config,
  );

  /**
   * Resets the isolated test state before each scenario.
   * @returns Nothing after resetting the test state.
   */
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T12:00:00Z'));
    response.req.headers.accept = 'application/json';
    service.callback.mockResolvedValue({
      status: 'authenticated',
      loginType: 'PRIVATE_APPLICANT',
      returnPath: null,
      session: {
        accessToken: 'access',
        refreshToken: 'refresh',
        refreshTokenExpiresAt: new Date(Date.now() + 60_000),
      },
    });
  });
  /**
   * Restores real timers after each scenario.
   * @returns Nothing after restoring the timers.
   */
  afterEach(() => {
    vi.useRealTimers();
  });

  /**
   * Verifies that each route starts its matching MitID login flow.
   * @param method - The controller method under test.
   * @returns A promise resolving after the assertions complete.
   */
  it.each(['startPrivate', 'startBusiness'] as const)(
    '%s starts the matching login flow with the original return path',
    async (method): Promise<void> => {
      // Arrange
      service[method].mockResolvedValue(
        'https://provider.example.test/authorize',
      );
      const returnPath = ['/untrusted'];

      // Act
      const result = await controller[method](
        response.req as Request,
        response as unknown as Response,
        returnPath,
      );

      // Assert
      expect(result).toEqual({
        url: 'https://provider.example.test/authorize',
      });
      expect(service[method]).toHaveBeenCalledExactlyOnceWith(returnPath);
      expect(response.cookie).not.toHaveBeenCalled();
    },
  );

  /**
   * Returns a browser login notice when the provider is unavailable.
   * @returns A promise resolving after the assertions complete.
   */
  it('returns a browser login notice when the provider is unavailable', async () => {
    // Arrange
    response.req.headers.accept = 'text/html';
    service.startPrivate.mockRejectedValue(new ServiceUnavailableException());

    // Act
    const result = await controller.startPrivate(
      response.req as Request,
      response as unknown as Response,
    );

    // Assert
    expect(result).toEqual({ url: '/login' });
    expect(response.cookie).toHaveBeenCalledExactlyOnceWith(
      'sk_login_result',
      'provider-unavailable',
      {
        httpOnly: false,
        secure: true,
        sameSite: 'lax',
        path: '/login',
        maxAge: 60_000,
      },
    );
  });

  /**
   * Preserves provider startup errors for JSON clients.
   * @returns A promise resolving after the assertions complete.
   */
  it('preserves provider startup errors for JSON clients', async () => {
    // Arrange
    const error = new ServiceUnavailableException();
    service.startPrivate.mockRejectedValue(error);

    // Act
    const result = controller.startPrivate(
      response.req as Request,
      response as unknown as Response,
    );

    // Assert
    await expect(result).rejects.toBe(error);
    expect(response.cookie).not.toHaveBeenCalled();
  });

  /**
   * Writes session cookies and returns only the public callback outcome.
   * @returns A promise resolving after the assertions complete.
   */
  it('writes session cookies and returns only the public callback outcome', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    await controller.callback(response as unknown as Response, 'state', 'code');

    // Assert
    expect(service.callback).toHaveBeenCalledExactlyOnceWith({
      state: 'state',
      code: 'code',
      error: undefined,
    });
    expect(response.vary).toHaveBeenCalledExactlyOnceWith('Accept');
    expect(response.json).toHaveBeenCalledExactlyOnceWith({
      status: 'authenticated',
      loginType: 'PRIVATE_APPLICANT',
    });
    expect(response.cookie).toHaveBeenCalledTimes(2);
    expect(response.cookie).toHaveBeenNthCalledWith(
      1,
      config.cookies.accessName,
      'access',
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
      config.cookies.refreshName,
      'refresh',
      {
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: config.cookies.refreshPath,
        maxAge: 60_000,
      },
    );
    expect(response.redirect).not.toHaveBeenCalled();
  });

  /**
   * Redirects authenticated browsers to the login outcome.
   * @returns A promise resolving after the assertions complete.
   */
  it('redirects authenticated browsers to the login outcome', async () => {
    // Arrange
    response.req.headers.accept = 'text/html';

    // Act
    await controller.callback(response as unknown as Response, 'state', 'code');

    // Assert
    expect(response.redirect).toHaveBeenCalledExactlyOnceWith(303, '/login');
    expect(response.cookie).toHaveBeenCalledWith(
      'sk_login_result',
      'authenticated',
      expect.objectContaining({ httpOnly: false }),
    );
    expect(response.json).not.toHaveBeenCalled();
  });

  /**
   * Preserves callback errors for JSON clients without writing cookies.
   * @returns A promise resolving after the assertions complete.
   */
  it('preserves callback errors for JSON clients without writing cookies', async () => {
    // Arrange
    const error = new UnauthorizedException();
    service.callback.mockRejectedValue(error);

    // Act
    const result = controller.callback(
      response as unknown as Response,
      ['state'],
      undefined,
      'access_denied',
    );

    // Assert
    await expect(result).rejects.toBe(error);
    expect(service.callback).toHaveBeenCalledExactlyOnceWith({
      state: ['state'],
      code: undefined,
      error: 'access_denied',
    });
    expect(response.cookie).not.toHaveBeenCalled();
    expect(response.json).not.toHaveBeenCalled();
    expect(response.redirect).not.toHaveBeenCalled();
  });

  /**
   * Maps a cancelled browser callback to a login notice.
   * @returns A promise resolving after the assertions complete.
   */
  it('maps a cancelled browser callback to a login notice', async () => {
    // Arrange
    response.req.headers.accept = 'text/html';
    service.callback.mockRejectedValue(new UnauthorizedException());

    // Act
    await controller.callback(
      response as unknown as Response,
      'state',
      undefined,
      'access_denied',
    );

    // Assert
    expect(response.redirect).toHaveBeenCalledExactlyOnceWith(303, '/login');
    expect(response.cookie).toHaveBeenCalledExactlyOnceWith(
      'sk_login_result',
      'cancelled',
      {
        httpOnly: false,
        secure: true,
        sameSite: 'lax',
        path: '/login',
        maxAge: 60_000,
      },
    );
    expect(response.clearCookie).not.toHaveBeenCalled();
  });

  /**
   * Sets a restricted onboarding cookie for the selected scenario.
   * @param options - The values for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([
    { loginType: 'PRIVATE_APPLICANT', redirectPath: '/opret-privat' },
    { loginType: 'BUSINESS_APPLICANT', redirectPath: '/opret-erhverv' },
  ])(
    'sets a restricted onboarding cookie for $loginType',
    async ({ loginType, redirectPath }) => {
      // Arrange
      response.req.headers.accept = 'text/html';
      service.callback.mockResolvedValue({
        status: 'registration-required',
        loginType,
        onboardingToken: 'onboarding',
      });

      // Act
      await controller.callback(
        response as unknown as Response,
        'state',
        'code',
      );

      // Assert
      expect(response.cookie).toHaveBeenCalledExactlyOnceWith(
        config.cookies.accessName,
        'onboarding',
        {
          httpOnly: true,
          secure: true,
          sameSite: 'lax',
          path: config.cookies.accessPath,
          maxAge: config.jwt.onboardingTokenTtlSeconds * 1000,
        },
      );
      expect(response.clearCookie).toHaveBeenCalledExactlyOnceWith(
        config.cookies.refreshName,
        {
          httpOnly: true,
          secure: true,
          sameSite: 'lax',
          path: config.cookies.refreshPath,
        },
      );
      expect(response.redirect).toHaveBeenCalledExactlyOnceWith(
        303,
        redirectPath,
      );
      expect(response.json).not.toHaveBeenCalled();
    },
  );
});
