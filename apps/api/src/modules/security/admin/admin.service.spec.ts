import { HttpException, UnauthorizedException } from '@nestjs/common';
import type { PasswordService } from '../password/password.service.js';
import type { RefreshTokenService } from '../refresh-token/refresh-token.service.js';
import type { AdminRepository } from './admin.repository.js';
import { AdminService } from './admin.service.js';
import { AdminLoginRateLimiter } from './admin-login-rate-limiter.service.js';

/**
 * Defines the security test scenarios.
 * @returns Nothing after registering the tests.
 */
describe('AdminService', () => {
  let service: AdminService;
  let repository: {
    findByEmail: ReturnType<typeof vi.fn>;
    recordLoginSuccess: ReturnType<typeof vi.fn>;
    recordLoginFailure: ReturnType<typeof vi.fn>;
  };
  let passwordService: { verify: ReturnType<typeof vi.fn> };
  let rateLimiter: {
    isAllowed: ReturnType<typeof vi.fn>;
    recordFailure: ReturnType<typeof vi.fn>;
    reset: ReturnType<typeof vi.fn>;
  };
  let refreshTokenService: { issue: ReturnType<typeof vi.fn> };

  /**
   * Initializes isolated fixtures before the security tests.
   * @returns Nothing after fixture setup.
   */
  beforeEach(() => {
    repository = {
      findByEmail: vi.fn(),
      recordLoginSuccess: vi.fn().mockResolvedValue(undefined),
      recordLoginFailure: vi.fn().mockResolvedValue(undefined),
    };
    passwordService = { verify: vi.fn() };
    rateLimiter = {
      isAllowed: vi.fn().mockReturnValue(true),
      recordFailure: vi.fn(),
      reset: vi.fn(),
    };
    refreshTokenService = {
      issue: vi.fn().mockResolvedValue({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        refreshTokenExpiresAt: new Date('2026-11-25T12:00:00.000Z'),
      }),
    };
    service = new AdminService(
      repository as unknown as AdminRepository,
      passwordService as unknown as PasswordService,
      rateLimiter as unknown as AdminLoginRateLimiter,
      refreshTokenService as unknown as RefreshTokenService,
    );
  });

  /**
   * Normalizes credentials, issues a session, and audits a successful login.
   * @returns A promise resolving after the assertions complete.
   */
  it('normalizes credentials, issues a session, and audits a successful login', async () => {
    // Arrange
    repository.findByEmail.mockResolvedValue({
      uuid: 'admin-123',
      passwordHash: 'stored-hash',
    });
    passwordService.verify.mockResolvedValue(true);

    // Act
    const result = await service.login({
      email: ' ADMIN@example.com ',
      password: 'correct-password',
      ipAddress: '127.0.0.1',
    });

    // Assert
    expect(result).toMatchObject({ accessToken: 'access-token' });
    expect(repository.findByEmail).toHaveBeenCalledWith('admin@example.com');
    expect(refreshTokenService.issue).toHaveBeenCalledWith({
      subject: 'admin-123',
      actor: 'ADMINISTRATOR',
    });
    expect(repository.recordLoginSuccess).toHaveBeenCalledWith(
      'admin-123',
      '127.0.0.1',
    );
    expect(rateLimiter.reset).toHaveBeenCalledWith(
      'admin@example.com',
      '127.0.0.1',
    );
  });

  /**
   * Uses the generic credential error for the selected value.
   * @param options - The values for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([
    {
      record: null,
      email: 'missing@example.com',
      password: 'password',
      administratorId: undefined,
    },
    {
      record: { uuid: 'admin-123', passwordHash: 'stored-hash' },
      email: 'admin@example.com',
      password: 'wrong-password',
      administratorId: 'admin-123',
    },
  ])(
    'uses the generic credential error for $email',
    async ({ record, email, password, administratorId }) => {
      // Arrange
      repository.findByEmail.mockResolvedValue(record);
      passwordService.verify.mockResolvedValue(false);

      // Act
      const result = service.login({ email, password });

      // Assert
      await expect(result).rejects.toMatchObject({
        message: 'Invalid email or password.',
      });
      expect(repository.recordLoginFailure).toHaveBeenCalledWith(
        administratorId,
        undefined,
        'invalid_credentials',
      );
      expect(refreshTokenService.issue).not.toHaveBeenCalled();
    },
  );

  /**
   * Rejects rate-limited attempts before looking up an administrator.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects rate-limited attempts before looking up an administrator', async () => {
    // Arrange
    rateLimiter.isAllowed.mockReturnValue(false);

    // Act
    const result = service.login({
      email: 'admin@example.com',
      password: 'password',
      ipAddress: '127.0.0.1',
    });

    // Assert
    await expect(result).rejects.toMatchObject<HttpException>({ status: 429 });
    expect(repository.findByEmail).not.toHaveBeenCalled();
    expect(repository.recordLoginFailure).toHaveBeenCalledWith(
      undefined,
      '127.0.0.1',
      'rate_limited',
    );
  });

  /**
   * Returns an unauthorized error for an invalid input shape.
   * @returns A promise resolving after the assertions complete.
   */
  it('returns an unauthorized error for an invalid input shape', async () => {
    // Arrange
    passwordService.verify.mockResolvedValue(false);

    // Act
    const result = service.login({ email: null, password: null });

    // Assert
    await expect(result).rejects.toBeInstanceOf(UnauthorizedException);
    expect(repository.findByEmail).not.toHaveBeenCalled();
  });
});
