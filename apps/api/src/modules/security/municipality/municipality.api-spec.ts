import {
  type INestApplication,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AUTH_CONFIG, type AuthConfig } from '../../../config/auth.config.js';
import { MunicipalityController } from './municipality.controller.js';
import { MunicipalityService } from './municipality.service.js';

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

/**
 * Defines the security test scenarios.
 * @returns Nothing after registering the tests.
 */
describe('Municipality authentication API', () => {
  let app: INestApplication<App>;
  let service: {
    loginChoices: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    callback: ReturnType<typeof vi.fn>;
  };

  /**
   * Initializes isolated fixtures before the security tests.
   * @returns A promise resolving after fixture setup.
   */
  beforeEach(async () => {
    service = {
      loginChoices: vi.fn(),
      start: vi
        .fn()
        .mockResolvedValue('http://localhost:8080/realms/demo/authorize'),
      callback: vi.fn().mockResolvedValue({
        loginType: 'MUNICIPALITY',
        redirectPath: '/sagsbehandler/kommuner/10017/dashboard',
        returnPath: '/cases',
        status: 'authenticated',
        session: {
          accessToken: 'access-token',
          refreshToken: 'refresh-token',
          refreshTokenExpiresAt: new Date(Date.now() + 604_800_000),
        },
      }),
    };
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [MunicipalityController],
      providers: [
        { provide: MunicipalityService, useValue: service },
        { provide: AUTH_CONFIG, useValue: config },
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
    config.cookies.secure = false;
    await app.close();
  });

  /**
   * Loads the configured choices before a municipality is selected.
   * @returns A promise resolving after verifying the login response.
   */
  it('returns login choices without starting authentication', async () => {
    const choices = [{ id: 10017, name: 'Odense' }];
    service.loginChoices.mockResolvedValue(choices);

    await request(app.getHttpServer())
      .get('/api/auth/municipality/choices')
      .expect(200, choices);
    expect(service.start).not.toHaveBeenCalled();
  });

  /**
   * Redirects login through the backend-created authorization URL.
   * @returns A promise resolving after the assertions complete.
   */
  it('redirects login through the backend-created authorization URL', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const response = await request(app.getHttpServer()).get(
      '/api/auth/municipality/start?returnPath=%2Fcases&municipalityId=10025',
    );

    // Assert
    expect(response.headers.location).toBe(
      'http://localhost:8080/realms/demo/authorize',
    );
    expect(response.status).toBe(302);
    expect(service.start).toHaveBeenCalledWith('/cases', '10025');
  });

  /**
   * Hands browser start errors to component state without query parameters.
   * @returns A promise resolving after the assertions complete.
   */
  it('hands browser start errors to component state without query parameters', async () => {
    // Arrange
    service.start.mockRejectedValueOnce(
      new ServiceUnavailableException(
        'Municipality authentication is unavailable.',
      ),
    );

    // Act
    const response = await request(app.getHttpServer())
      .get('/api/auth/municipality/start?municipalityId=10001')
      .accept('html');

    // Assert
    expect(String(response.headers['set-cookie'])).toMatch(
      /sk_login_result=provider-unavailable; Max-Age=60; Path=\/login;.*SameSite=Lax/,
    );
    expect(response.headers.location).toBe('/login');
    expect(response.status).toBe(302);
  });

  /**
   * Preserves the unavailable JSON error without a notice cookie.
   * @returns A promise resolving after the assertions complete.
   */
  it('preserves the unavailable JSON error without a notice cookie', async () => {
    // Arrange
    service.start.mockRejectedValueOnce(
      new ServiceUnavailableException(
        'Municipality authentication is unavailable.',
      ),
    );

    // Act
    const response = await request(app.getHttpServer())
      .get('/api/auth/municipality/start?municipalityId=10001')
      .accept('json');

    // Assert
    expect(response.status).toBe(503);
    expect(response.body.message).toBe(
      'Municipality authentication is unavailable.',
    );
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  /**
   * Verifies that a successful browser callback bypasses the homepage.
   * @returns A promise resolving after checking the dashboard redirect.
   */
  it('redirects a signed-in worker directly to the municipal dashboard', async () => {
    await request(app.getHttpServer())
      .get('/api/auth/municipality/callback?state=state&code=code')
      .accept('html')
      .expect(303)
      .expect('Location', '/sagsbehandler/kommuner/10017/dashboard');
  });

  /**
   * Hands callback cancellation to a temporary browser notice.
   * @returns A promise resolving after the assertions complete.
   */
  it('hands callback cancellation to a temporary browser notice', async () => {
    // Arrange
    service.callback.mockRejectedValueOnce(new UnauthorizedException());

    // Act
    const response = await request(app.getHttpServer())
      .get('/api/auth/municipality/callback?state=state&error=access_denied')
      .accept('html');

    // Assert
    expect(String(response.headers['set-cookie'])).toMatch(
      /sk_login_result=cancelled;/,
    );
    expect(response.headers.location).toBe('/login');
    expect(response.status).toBe(303);
  });

  /**
   * Retains the configured Secure attribute for browser notices.
   * @returns A promise resolving after the assertions complete.
   */
  it('retains the configured Secure attribute for browser notices', async () => {
    // Arrange
    config.cookies.secure = true;
    service.start.mockRejectedValueOnce(new ServiceUnavailableException());

    // Act
    const response = await request(app.getHttpServer())
      .get('/api/auth/municipality/start?municipalityId=10001')
      .accept('html');

    // Assert
    expect(String(response.headers['set-cookie'])).toMatch(
      /sk_login_result=provider-unavailable;.*Secure; SameSite=Lax/,
    );
    expect(response.status).toBe(302);
  });

  /**
   * Sets Skilteplanen cookies without returning Keycloak claims.
   * @returns A promise resolving after the assertions complete.
   */
  it('sets Skilteplanen cookies without returning Keycloak claims', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const response = await request(app.getHttpServer()).get(
      '/api/auth/municipality/callback?state=state&code=code',
    );

    // Assert
    expect(response.body).toEqual({
      status: 'authenticated',
      loginType: 'MUNICIPALITY',
    });
    expect(response.status).toBe(200);
    expect(response.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringContaining('sk_access=access-token'),
        expect.stringContaining('sk_refresh=refresh-token'),
      ]),
    );
    expect(service.callback).toHaveBeenCalledWith({
      state: 'state',
      code: 'code',
      error: undefined,
    });
  });
});
