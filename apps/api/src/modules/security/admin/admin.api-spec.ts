import { createHash, randomUUID } from 'node:crypto';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { AppModule } from '../../../app.module.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { JwtService } from '../jwt/jwt.service.js';
import { PasswordService } from '../password/password.service.js';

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
  process.env.SIGNICAT_ENABLED = 'true';
  process.env.SIGNICAT_ISSUER_URL =
    'https://example.sandbox.signicat.dev/auth/open';
  process.env.SIGNICAT_CLIENT_ID = 'sandbox-client-id';
  process.env.SIGNICAT_CLIENT_SECRET = 'sandbox-client-secret';
  process.env.SIGNICAT_REDIRECT_URI =
    'https://application.example/api/auth/mitid/callback';
  process.env.SIGNICAT_PRIVATE_SCOPES = 'openid profile mitid-extra';
  process.env.SIGNICAT_BUSINESS_SCOPES =
    'openid profile mitid-extra mitid-business';
});

/**
 * Defines the security test scenarios.
 * @returns Nothing after registering the tests.
 */
describe('Administrator authentication API', () => {
  const administratorId = randomUUID();
  const email = `admin-e2e-${administratorId}@example.com`;
  const password = 'correct horse battery staple';
  let app: INestApplication<App>;
  let jwtService: JwtService;
  let prisma: PrismaService;

  /**
   * Initializes isolated fixtures before the security tests.
   * @returns A promise resolving after fixture setup.
   */
  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        forbidNonWhitelisted: true,
        transform: true,
        whitelist: true,
      }),
    );
    await app.init();

    jwtService = app.get(JwtService);
    prisma = app.get(PrismaService);
    const passwordService = app.get(PasswordService);
    const passwordHash = await passwordService.hash(password);

    await prisma.administrator.create({
      data: {
        uuid: administratorId,
        name: 'E2E Administrator',
        email,
        passwordHash,
      },
    });
  });

  /**
   * Restores test state and releases security test fixtures.
   * @returns A promise resolving after fixture cleanup.
   */
  afterAll(async () => {
    await prisma.refreshToken.deleteMany({
      where: { actor: 'ADMINISTRATOR', principalId: administratorId },
    });
    await prisma.authAuditEvent.deleteMany({
      where: { principalId: administratorId },
    });
    await prisma.administrator.deleteMany({
      where: { uuid: administratorId },
    });
    await app.close();
  });

  /**
   * Authenticates multipart credentials and persists the session and audit event.
   * @returns A promise resolving after the assertions complete.
   */
  it('authenticates multipart credentials and persists the session and audit event', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const response = await request(app.getHttpServer())
      .post('/api/auth/admin/login')
      .field('email', ` ${email.toUpperCase()} `)
      .field('password', password);

    // Assert
    expect(response.status).toBe(204);
    const cookies = response.headers['set-cookie'] ?? [];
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
    expect(accessCookie).toContain('Path=/api;');
    expect(accessCookie).toContain('HttpOnly');
    expect(refreshCookie).toContain('Path=/api/auth;');
    expect(refreshCookie).toContain('HttpOnly');
    const accessToken = accessCookie
      ?.split(';', 1)[0]
      ?.slice('sk_access='.length);
    const refreshToken = refreshCookie
      ?.split(';', 1)[0]
      ?.slice('sk_refresh='.length);
    expect(accessToken).toBeDefined();
    expect(refreshToken).toBeDefined();
    expect(jwtService.verify(accessToken ?? '')).toMatchObject({
      subject: administratorId,
      actor: 'ADMINISTRATOR',
      tokenUse: 'ACCESS',
    });
    const storedRefreshToken = await prisma.refreshToken.findUnique({
      where: {
        tokenHash: createHash('sha256')
          .update(refreshToken ?? '')
          .digest('hex'),
      },
    });
    const successAuditEvent = await prisma.authAuditEvent.findFirst({
      where: {
        eventType: 'LOGIN_SUCCESS',
        principalId: administratorId,
        provider: 'LOCAL',
        success: true,
      },
    });
    expect(storedRefreshToken).toMatchObject({
      principalId: administratorId,
      actor: 'ADMINISTRATOR',
    });
    expect(successAuditEvent).not.toBeNull();
  });

  /**
   * Returns the generic credential error and persists a failed audit event.
   * @returns A promise resolving after the assertions complete.
   */
  it('returns the generic credential error and persists a failed audit event', async () => {
    // Arrange
    const auditEventsBefore = await prisma.authAuditEvent.count({
      where: {
        eventType: 'LOGIN_FAILURE',
        principalId: administratorId,
      },
    });

    // Act
    const response = await request(app.getHttpServer())
      .post('/api/auth/admin/login')
      .send({ email, password: 'wrong-password' });

    // Assert
    expect(response.status).toBe(401);
    expect(response.body.message).toBe('Invalid email or password.');
    expect(response.headers['set-cookie']).toBeUndefined();
    await expect(
      prisma.authAuditEvent.count({
        where: {
          eventType: 'LOGIN_FAILURE',
          principalId: administratorId,
        },
      }),
    ).resolves.toBe(auditEventsBefore + 1);
  });
});
