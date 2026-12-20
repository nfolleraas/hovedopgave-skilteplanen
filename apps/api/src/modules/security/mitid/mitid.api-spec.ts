import {
  ForbiddenException,
  type INestApplication,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AUTH_CONFIG, type AuthConfig } from '../../../config/auth.config.js';
import { MitidController } from './mitid.controller.js';
import { MitidService } from './mitid.service.js';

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
describe('MitID authentication API', () => {
  let app: INestApplication<App>;
  let service: {
    startPrivate: ReturnType<typeof vi.fn>;
    startBusiness: ReturnType<typeof vi.fn>;
    callback: ReturnType<typeof vi.fn>;
  };

  /**
   * Initializes isolated fixtures before the security tests.
   * @returns A promise resolving after fixture setup.
   */
  beforeEach(async () => {
    service = {
      startPrivate: vi
        .fn()
        .mockResolvedValue('https://signicat.example/authorize-private'),
      startBusiness: vi
        .fn()
        .mockResolvedValue('https://signicat.example/authorize-business'),
      callback: vi.fn().mockResolvedValue({
        loginType: 'PRIVATE_APPLICANT',
        returnPath: null,
        identity: { subject: 'provider-subject' },
        status: 'authenticated',
        session: {
          accessToken: 'access-token',
          refreshToken: 'refresh-token',
          refreshTokenExpiresAt: new Date(Date.now() + 604_800_000),
        },
      }),
    };
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [MitidController],
      providers: [
        { provide: MitidService, useValue: service },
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
    await app.close();
  });

  /**
   * Redirects private login to the server-created authorization URL.
   * @returns A promise resolving after the assertions complete.
   */
  it('redirects private login to the server-created authorization URL', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const response = await request(app.getHttpServer()).get(
      '/api/auth/mitid/private/start?returnPath=%2Fapplications',
    );

    // Assert
    expect(response.headers.location).toBe(
      'https://signicat.example/authorize-private',
    );
    expect(response.status).toBe(302);
    expect(service.startPrivate).toHaveBeenCalledWith('/applications');
  });

  /**
   * Routes business login to the business authorization flow.
   * @returns A promise resolving after the redirect assertions complete.
   */
  it('redirects business login using the business provider', async () => {
    const response = await request(app.getHttpServer()).get(
      '/api/auth/mitid/business/start?returnPath=%2Fapplications',
    );

    expect(response.status).toBe(302);
    expect(response.headers.location).toBe(
      'https://signicat.example/authorize-business',
    );
    expect(service.startBusiness).toHaveBeenCalledWith('/applications');
    expect(service.startPrivate).not.toHaveBeenCalled();
  });

  /**
   * Sets session cookies without exposing provider claims.
   * @returns A promise resolving after the assertions complete.
   */
  it('sets session cookies without exposing provider claims', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const response = await request(app.getHttpServer()).get(
      '/api/auth/mitid/callback?state=state&code=code',
    );

    // Assert
    expect(response.body).toEqual({
      status: 'authenticated',
      loginType: 'PRIVATE_APPLICANT',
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

  /**
   * Returns registration-required with a restricted onboarding cookie.
   * @returns A promise resolving after the assertions complete.
   */
  it('returns registration-required with a restricted onboarding cookie', async () => {
    // Arrange
    service.callback.mockResolvedValueOnce({
      loginType: 'PRIVATE_APPLICANT',
      returnPath: null,
      identity: { subject: 'provider-subject' },
      status: 'registration-required',
      onboardingToken: 'onboarding-token',
    });

    // Act
    const response = await request(app.getHttpServer()).get(
      '/api/auth/mitid/callback?state=state&code=code',
    );

    // Assert
    expect(response.body).toEqual({
      status: 'registration-required',
      loginType: 'PRIVATE_APPLICANT',
    });
    expect(response.status).toBe(200);
    expect(response.headers['set-cookie']).toEqual([
      expect.stringMatching(
        /^sk_access=onboarding-token; Max-Age=900;.*HttpOnly/,
      ),
      expect.stringContaining('sk_refresh=;'),
    ]);
  });

  /**
   * Verifies that browser callbacks retain the cookies and navigate to the login page.
   * @returns A promise that resolves after the redirect assertions.
   */
  async function expectBrowserSession(): Promise<void> {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const response = await request(app.getHttpServer())
      .get('/api/auth/mitid/callback?state=state&code=code')
      .accept('html');

    // Assert
    expect(response.headers.location).toBe('/login');
    expect(response.status).toBe(303);
    expect(response.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringContaining('sk_access=access-token'),
        expect.stringContaining('sk_login_result=authenticated;'),
      ]),
    );
    expect(response.text).not.toContain('provider-subject');
  }

  it('redirects browser callbacks with session cookies', expectBrowserSession);

  /**
   * Verifies that browser applicants reach their registration form.
   * @param loginType - The verified applicant login type.
   * @param path - The expected registration page.
   * @returns A promise that resolves after the redirect assertions.
   */
  async function expectBrowserRegistration(
    loginType: string,
    path: string,
  ): Promise<void> {
    // Arrange
    service.callback.mockResolvedValueOnce({
      loginType,
      status: 'registration-required',
      onboardingToken: 'onboarding-token',
    });

    // Act
    const response = await request(app.getHttpServer())
      .get('/api/auth/mitid/callback?state=state&code=code')
      .accept('html');

    // Assert
    expect(response.headers.location).toBe(path);
    expect(response.status).toBe(303);
  }

  it.each([
    ['PRIVATE_APPLICANT', '/opret-privat'],
    ['BUSINESS_APPLICANT', '/opret-erhverv'],
  ])('redirects unknown %s logins to %s', expectBrowserRegistration);

  /**
   * Maps browser the selected value errors to a status notice.
   * @param options - The values for this parameterized scenario.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([
    {
      method: 'startPrivate',
      path: '/api/auth/mitid/private/start',
      error: new ServiceUnavailableException(),
      status: 302,
      notice: 'provider-unavailable',
    },
    {
      method: 'callback',
      path: '/api/auth/mitid/callback?state=state&error=access_denied',
      error: new UnauthorizedException(),
      status: 303,
      notice: 'cancelled',
    },
    {
      method: 'callback',
      path: '/api/auth/mitid/callback?state=state&code=code',
      error: new ForbiddenException(),
      status: 303,
      notice: 'forbidden',
    },
  ] as const)(
    'maps browser $notice errors to a status notice',
    async ({ method, path, error, status, notice }) => {
      // Arrange
      service[method].mockRejectedValueOnce(error);

      // Act
      const response = await request(app.getHttpServer())
        .get(path)
        .accept('html');

      // Assert
      expect(response.status).toBe(status);
      expect(response.headers.location).toBe('/login');
      expect(response.headers['set-cookie']).toEqual(
        expect.arrayContaining([
          expect.stringContaining(`sk_login_result=${notice};`),
        ]),
      );
    },
  );

  /**
   * Sets the same applicant session cookies for a resolved business.
   * @returns A promise resolving after the assertions complete.
   */
  it('sets the same applicant session cookies for a resolved business', async () => {
    // Arrange
    service.callback.mockResolvedValueOnce({
      loginType: 'BUSINESS_APPLICANT',
      returnPath: null,
      identity: {
        subject: 'provider-subject',
        organisationCvr: '95338926',
        employeeUuid: 'eea6df96-c347-4cd3-ab08-7df0af052e83',
      },
      status: 'authenticated',
      session: {
        accessToken: 'business-access-token',
        refreshToken: 'business-refresh-token',
        refreshTokenExpiresAt: new Date(Date.now() + 604_800_000),
      },
    });

    // Act
    const response = await request(app.getHttpServer()).get(
      '/api/auth/mitid/callback?state=state&code=code',
    );

    // Assert
    expect(response.body).toEqual({
      status: 'authenticated',
      loginType: 'BUSINESS_APPLICANT',
    });
    expect(response.status).toBe(200);
    expect(response.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringContaining('sk_access=business-access-token'),
        expect.stringContaining('sk_refresh=business-refresh-token'),
      ]),
    );
  });
});
