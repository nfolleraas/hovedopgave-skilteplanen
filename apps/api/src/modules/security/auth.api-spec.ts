import type { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AUTH_CONFIG, type AuthConfig } from '../../config/auth.config.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { JwtService } from './jwt/jwt.service.js';
import type { JwtClaims } from './jwt/jwt.types.js';
import { MitidApplicantRepository } from './mitid/mitid-applicant.repository.js';
import { RefreshTokenService } from './refresh-token/refresh-token.service.js';

/**
 * Sets the authentication environment before loading the module.
 * @returns Nothing after setting the test environment.
 */
vi.hoisted(() => {
  process.env.AUTH_JWT_SECRET = 'test-secret-with-at-least-32-characters';
  process.env.AUTH_JWT_ISSUER = 'ansoegningsplatformen-api';
  process.env.AUTH_JWT_AUDIENCE = 'ansoegningsplatformen-web';
  process.env.AUTH_ACCESS_TOKEN_TTL_SECONDS = '600';
  process.env.AUTH_ONBOARDING_TOKEN_TTL_SECONDS = '900';
  process.env.AUTH_REFRESH_TOKEN_TTL_SECONDS = '604800';
  process.env.AUTH_ACCESS_COOKIE_NAME = 'sk_access';
  process.env.AUTH_REFRESH_COOKIE_NAME = 'sk_refresh';
  process.env.AUTH_ACCESS_COOKIE_PATH = '/api';
  process.env.AUTH_REFRESH_COOKIE_PATH = '/api/auth';
  process.env.AUTH_COOKIE_SECURE = 'false';
});

const config: AuthConfig = {
  jwt: {
    algorithm: 'HS256',
    secret: 'test-secret-with-at-least-32-characters',
    issuer: 'ansoegningsplatformen-api',
    audience: 'ansoegningsplatformen-web',
    accessTokenTtlSeconds: 600,
    onboardingTokenTtlSeconds: 900,
    refreshTokenTtlSeconds: 604800,
  },
  cookies: {
    accessName: 'sk_access',
    refreshName: 'sk_refresh',
    accessPath: '/api',
    refreshPath: '/api/auth',
    secure: false,
    sameSite: 'lax',
  },
};

const accessClaims: JwtClaims = {
  issuer: config.jwt.issuer,
  audience: config.jwt.audience,
  subject: 'applicant-123',
  actor: 'APPLICANT',
  tokenUse: 'ACCESS',
  jwtId: 'jwt-123',
  issuedAtTime: 1_795_000_000,
  expirationTime: 1_795_000_600,
};

/**
 * Defines the security test scenarios.
 * @returns Nothing after registering the tests.
 */
describe('Authentication API', () => {
  let app: INestApplication<App>;
  let jwtService: { verify: ReturnType<typeof vi.fn> };
  let refreshTokenService: {
    rotate: ReturnType<typeof vi.fn>;
    revoke: ReturnType<typeof vi.fn>;
    revokeAll: ReturnType<typeof vi.fn>;
  };

  /**
   * Initializes isolated fixtures before the security tests.
   * @returns A promise resolving after fixture setup.
   */
  beforeEach(async () => {
    jwtService = { verify: vi.fn().mockReturnValue(accessClaims) };
    refreshTokenService = {
      rotate: vi.fn().mockResolvedValue({
        accessToken: 'replacement-access-token',
        refreshToken: 'replacement-refresh-token',
        refreshTokenExpiresAt: new Date(Date.now() + 604_800_000),
      }),
      revoke: vi.fn().mockResolvedValue(undefined),
      revokeAll: vi.fn().mockResolvedValue(2),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        AuthService,
        { provide: MitidApplicantRepository, useValue: {} },
        JwtAuthGuard,
        { provide: JwtService, useValue: jwtService },
        { provide: RefreshTokenService, useValue: refreshTokenService },
        { provide: AUTH_CONFIG, useValue: config },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
  });

  /**
   * Restores test state and releases security test fixtures.
   * @returns A promise resolving after fixture cleanup.
   */
  afterEach(async () => {
    await app.close();
  });

  /**
   * Returns 401 for a protected route without an access cookie.
   * @returns A promise resolving after the assertions complete.
   */
  it('returns 401 for a protected route without an access cookie', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const response = await request(app.getHttpServer()).get('/api/auth/me');

    // Assert
    expect(response.status).toBe(401);
  });

  /**
   * Returns authentication state for a valid access cookie.
   * @returns A promise resolving after the assertions complete.
   */
  it('returns authentication state for a valid access cookie', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const response = await request(app.getHttpServer())
      .get('/api/auth/me')
      .set('Cookie', 'sk_access=access-token');

    // Assert
    expect(response.body).toEqual({
      subject: 'applicant-123',
      actor: 'APPLICANT',
      tokenUse: 'ACCESS',
    });
    expect(response.status).toBe(200);
  });

  /**
   * Rotates the public refresh cookie and returns replacement cookies.
   * @returns A promise resolving after the assertions complete.
   */
  it('rotates the public refresh cookie and returns replacement cookies', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const response = await request(app.getHttpServer())
      .post('/api/auth/refresh')
      .set('Cookie', 'sk_refresh=current-refresh-token');

    // Assert
    expect(response.status).toBe(204);
    expect(refreshTokenService.rotate).toHaveBeenCalledWith(
      'current-refresh-token',
    );
    const rawCookies = response.headers['set-cookie'];
    const cookies: string[] = Array.isArray(rawCookies)
      ? rawCookies
      : typeof rawCookies === 'string'
        ? [rawCookies]
        : [];
    const accessCookie =
      /**
       * Identifies the request or cookie used by the assertion.
       * @param cookie - The fixture value used by this operation.
       * @returns Whether the fixture entry matches.
       */
      cookies.find((cookie) => cookie.startsWith('sk_access='));
    const refreshCookie =
      /**
       * Identifies the request or cookie used by the assertion.
       * @param cookie - The fixture value used by this operation.
       * @returns Whether the fixture entry matches.
       */
      cookies.find((cookie) => cookie.startsWith('sk_refresh='));
    expect(accessCookie).toContain('sk_access=replacement-access-token');
    expect(accessCookie).toContain('Max-Age=600');
    expect(accessCookie).toContain('Path=/api');
    expect(accessCookie).toContain('HttpOnly');
    expect(accessCookie).toContain('SameSite=Lax');
    expect(refreshCookie).toContain('sk_refresh=replacement-refresh-token');
    expect(refreshCookie).toContain('Path=/api/auth');
    expect(refreshCookie).toContain('HttpOnly');
    expect(refreshCookie).toContain('SameSite=Lax');
  });

  /**
   * Rejects refresh when the refresh cookie is missing.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects refresh when the refresh cookie is missing', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const response = await request(app.getHttpServer()).post(
      '/api/auth/refresh',
    );

    // Assert
    expect(response.status).toBe(401);
    expect(refreshTokenService.rotate).not.toHaveBeenCalled();
  });

  /**
   * Verifies logout uses the refresh cookie independently of access validity.
   * @param cookies - The session cookies supplied by the browser.
   * @returns A promise resolving after revocation and cookie removal checks.
   */
  it.each([
    'sk_access=access-token; sk_refresh=current-refresh-token',
    'sk_access=expired-token; sk_refresh=current-refresh-token',
    'sk_refresh=current-refresh-token',
  ])('revokes the current refresh token with %s', async (cookies) => {
    const response = await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Cookie', cookies);

    expect(response.status).toBe(204);
    expect(jwtService.verify).not.toHaveBeenCalled();
    expect(refreshTokenService.revoke).toHaveBeenCalledExactlyOnceWith(
      'current-refresh-token',
    );
    expect(response.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringContaining('sk_access=; Path=/api;'),
        expect.stringContaining('sk_refresh=; Path=/api/auth;'),
      ]),
    );
  });

  /**
   * Checks that repeated logout clears both cookies even without a session.
   * @returns A promise resolving after both requests complete.
   */
  it('allows repeated logout without cookies', async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await request(app.getHttpServer()).post(
        '/api/auth/logout',
      );

      expect(response.status).toBe(204);
      expect(response.headers['set-cookie']).toEqual(
        expect.arrayContaining([
          expect.stringContaining('sk_access=; Path=/api;'),
          expect.stringContaining('sk_refresh=; Path=/api/auth;'),
        ]),
      );
    }
    expect(refreshTokenService.revoke).not.toHaveBeenCalled();
  });

  /**
   * Requires authentication before revoking all sessions.
   * @returns A promise resolving after the rejected request is checked.
   */
  it('rejects logout-all with only a refresh cookie', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/logout-all')
      .set('Cookie', 'sk_refresh=current-refresh-token')
      .expect(401);

    expect(refreshTokenService.revokeAll).not.toHaveBeenCalled();
  });

  /**
   * Revokes every refresh token for logout-all.
   * @returns A promise resolving after the assertions complete.
   */
  it('revokes every refresh token for logout-all', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const response = await request(app.getHttpServer())
      .post('/api/auth/logout-all')
      .set('Cookie', 'sk_access=access-token');

    // Assert
    expect(response.status).toBe(204);
    expect(refreshTokenService.revokeAll).toHaveBeenCalledWith({
      subject: 'applicant-123',
      actor: 'APPLICANT',
    });
  });
});
