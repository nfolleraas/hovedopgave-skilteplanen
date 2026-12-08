import { UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { authConfig } from '../../../config/auth.config.js';
import { AdminController } from './admin.controller.js';
import type { AdminService } from './admin.service.js';

const config = {
  ...authConfig,
  cookies: { ...authConfig.cookies, secure: true },
};

/**
 * Defines the AdminController unit tests.
 * @returns Nothing after registering the tests.
 */
describe('AdminController', () => {
  const service = { login: vi.fn() };
  const response = { cookie: vi.fn() };
  const controller = new AdminController(
    service as unknown as AdminService,
    config,
  );
  const body = { email: ' ADMIN@example.test ', password: ' password ' };

  /**
   * Resets the isolated test state before each scenario.
   * @returns Nothing after resetting the test state.
   */
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T12:00:00Z'));
    service.login.mockResolvedValue({
      accessToken: 'access',
      refreshToken: 'refresh',
      refreshTokenExpiresAt: new Date(Date.now() + 60_000),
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
   * Passes credentials and source IP the selected scenario to the service.
   * @param options - The values for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([
    {
      ip: '192.0.2.1',
      socket: { remoteAddress: '127.0.0.1' },
      expected: '192.0.2.1',
    },
    {
      ip: undefined,
      socket: { remoteAddress: '127.0.0.1' },
      expected: '127.0.0.1',
    },
    { ip: undefined, socket: {}, expected: undefined },
  ])(
    'passes credentials and source IP $expected to the service',
    async ({ expected, ...request }) => {
      // Arrange
      // Use the test fixtures provided by this suite.

      // Act
      const result = await controller.login(
        body,
        request as Request,
        response as unknown as Response,
      );

      // Assert
      expect(result).toBeUndefined();
      expect(service.login).toHaveBeenCalledExactlyOnceWith({
        ...body,
        ipAddress: expected,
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
    },
  );

  /**
   * Does not write session cookies when credentials are rejected.
   * @returns A promise resolving after the assertions complete.
   */
  it('does not write session cookies when credentials are rejected', async () => {
    // Arrange
    const error = new UnauthorizedException('Invalid email or password.');
    service.login.mockRejectedValue(error);

    // Act
    const result = controller.login(
      body,
      { socket: {} } as Request,
      response as unknown as Response,
    );

    // Assert
    await expect(result).rejects.toBe(error);
    expect(response.cookie).not.toHaveBeenCalled();
  });
});
