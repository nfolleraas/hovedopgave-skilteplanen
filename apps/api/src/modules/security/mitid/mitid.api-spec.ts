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

describe('MitID authentication API', () => {
  let app: INestApplication<App>;
  let service: {
    startPrivate: ReturnType<typeof vi.fn>;
    startBusiness: ReturnType<typeof vi.fn>;
    callback: ReturnType<typeof vi.fn>;
  };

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

  afterEach(async () => {
    await app.close();
  });

  it('redirects private login to the server-created authorization URL', async () => {
    await request(app.getHttpServer())
      .get('/api/auth/mitid/private/start?returnPath=%2Fapplications')
      .expect(302)
      .expect('Location', 'https://signicat.example/authorize-private');

    expect(service.startPrivate).toHaveBeenCalledWith('/applications');
  });

  it('sets session cookies without exposing provider claims', async () => {
    const response = await request(app.getHttpServer())
      .get('/api/auth/mitid/callback?state=state&code=code')
      .expect(200)
      .expect({ status: 'authenticated', loginType: 'PRIVATE_APPLICANT' });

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

  it('returns registration-required with a restricted onboarding cookie', async () => {
    service.callback.mockResolvedValueOnce({
      loginType: 'PRIVATE_APPLICANT',
      returnPath: null,
      identity: { subject: 'provider-subject' },
      status: 'registration-required',
      onboardingToken: 'onboarding-token',
    });

    const response = await request(app.getHttpServer())
      .get('/api/auth/mitid/callback?state=state&code=code')
      .expect(200)
      .expect({
        status: 'registration-required',
        loginType: 'PRIVATE_APPLICANT',
      });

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
    const response = await request(app.getHttpServer())
      .get('/api/auth/mitid/callback?state=state&code=code')
      .accept('html')
      .expect(303)
      .expect('Location', '/login');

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
    service.callback.mockResolvedValueOnce({
      loginType,
      status: 'registration-required',
      onboardingToken: 'onboarding-token',
    });

    await request(app.getHttpServer())
      .get('/api/auth/mitid/callback?state=state&code=code')
      .accept('html')
      .expect(303)
      .expect('Location', path);
  }

  it.each([
    ['PRIVATE_APPLICANT', '/opret-privat'],
    ['BUSINESS_APPLICANT', '/opret-erhverv'],
  ])('redirects unknown %s logins to %s', expectBrowserRegistration);

  /**
   * Verifies that browser error redirects carry the result in a temporary cookie.
   * @returns A promise that resolves after checking the start and callback errors.
   */
  async function expectBrowserErrors(): Promise<void> {
    service.startPrivate.mockRejectedValueOnce(
      new ServiceUnavailableException(),
    );
    await request(app.getHttpServer())
      .get('/api/auth/mitid/private/start')
      .accept('html')
      .expect(302)
      .expect('Location', '/login')
      .expect('Set-Cookie', /sk_login_result=provider-unavailable;/);

    service.callback.mockRejectedValueOnce(new UnauthorizedException());
    await request(app.getHttpServer())
      .get('/api/auth/mitid/callback?state=state&error=access_denied')
      .accept('html')
      .expect(303)
      .expect('Location', '/login')
      .expect('Set-Cookie', /sk_login_result=cancelled;/);

    service.callback.mockRejectedValueOnce(new ForbiddenException());
    await request(app.getHttpServer())
      .get('/api/auth/mitid/callback?state=state&code=code')
      .accept('html')
      .expect(303)
      .expect('Location', '/login')
      .expect('Set-Cookie', /sk_login_result=forbidden;/);
  }

  it(
    'maps unavailable, cancelled, and forbidden browser logins to status notices',
    expectBrowserErrors,
  );

  it('sets the same applicant session cookies for a resolved business', async () => {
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

    const response = await request(app.getHttpServer())
      .get('/api/auth/mitid/callback?state=state&code=code')
      .expect(200)
      .expect({
        status: 'authenticated',
        loginType: 'BUSINESS_APPLICANT',
      });

    expect(response.headers['set-cookie']).toEqual(
      expect.arrayContaining([
        expect.stringContaining('sk_access=business-access-token'),
        expect.stringContaining('sk_refresh=business-refresh-token'),
      ]),
    );
  });
});
