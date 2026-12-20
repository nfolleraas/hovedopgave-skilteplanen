import { UnauthorizedException } from '@nestjs/common';
import type { AuthConfig } from '../../../config/auth.config.js';
import { JwtService } from './jwt.service.js';
import type { JwtClaims } from './jwt.types.js';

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

/**
 * Creates a valid access-token claim set for a test.
 * @returns A valid set of internal JWT claims.
 */
function createClaims(): JwtClaims {
  const issuedAtTime = Math.floor(Date.now() / 1_000);

  return {
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
    subject: 'applicant-123',
    actor: 'APPLICANT',
    tokenUse: 'ACCESS',
    jwtId: 'jwt-123',
    issuedAtTime,
    expirationTime: issuedAtTime + config.jwt.accessTokenTtlSeconds,
  };
}

/**
 * Defines the security test scenarios.
 * @returns Nothing after registering the tests.
 */
describe('JwtService', () => {
  let service: JwtService;

  /**
   * Initializes isolated fixtures before the security tests.
   * @returns Nothing after fixture setup.
   */
  beforeEach(() => {
    service = new JwtService(config);
  });

  /**
   * Signs standard JWT claims and verifies them as internal claims.
   * @returns Nothing after the assertions complete.
   */
  it('signs standard JWT claims and verifies them as internal claims', () => {
    // Arrange
    const claims = createClaims();

    // Act
    const token = service.sign(claims);
    const [encodedHeader, encodedPayload] = token.split('.');
    const header = JSON.parse(
      Buffer.from(encodedHeader, 'base64url').toString('utf8'),
    );
    const payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    );
    const result = service.verify(token);

    // Assert
    expect(header).toEqual({ alg: 'HS256', typ: 'JWT' });
    expect(payload).toMatchObject({
      iss: claims.issuer,
      aud: claims.audience,
      sub: claims.subject,
      jti: claims.jwtId,
      iat: claims.issuedAtTime,
      exp: claims.expirationTime,
    });
    expect(result).toEqual(claims);
  });

  /**
   * Creates an access token with the configured access lifetime.
   * @returns Nothing after the assertions complete.
   */
  it('creates an access token with the configured access lifetime', () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const token = service.createAccessToken({
      subject: 'case-worker-123',
      actor: 'CASE_WORKER',
    });
    const claims = service.verify(token);

    // Assert
    expect(claims).toMatchObject({
      subject: 'case-worker-123',
      actor: 'CASE_WORKER',
      tokenUse: 'ACCESS',
    });
    expect(claims.expirationTime - claims.issuedAtTime).toBe(600);
    expect(claims.pendingRegistrationId).toBeUndefined();
  });

  /**
   * Creates an onboarding token with registration claims and lifetime.
   * @returns Nothing after the assertions complete.
   */
  it('creates an onboarding token with registration claims and lifetime', () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const token = service.createOnboardingToken({
      pendingRegistrationId: 'pending-123',
      applicantType: 'Business',
    });
    const claims = service.verify(token);

    // Assert
    expect(claims).toMatchObject({
      subject: 'pending-123',
      actor: 'APPLICANT',
      tokenUse: 'ONBOARDING',
      pendingRegistrationId: 'pending-123',
      applicantType: 'Business',
    });
    expect(claims.expirationTime - claims.issuedAtTime).toBe(900);
  });

  /**
   * Rejects onboarding claims used with an access token purpose.
   * @returns Nothing after the assertions complete.
   */
  it('rejects onboarding claims used with an access token purpose', () => {
    // Arrange
    const claims = {
      ...createClaims(),
      pendingRegistrationId: 'pending-123',
      applicantType: 'Private' as const,
    };

    // Act
    /**
     * Invokes the operation expected to reject invalid authentication.
     * @returns The operation result, if authentication succeeds.
     */
    const action = () => service.sign(claims);

    // Assert
    expect(action).toThrow(UnauthorizedException);
  });

  /**
   * Checks that parsing errors stay internal to the authentication exception.
   * @returns Nothing after checking the cause and public response.
   */
  function checkTokenError(): void {
    const header = Buffer.from('invalid json').toString('base64url');
    try {
      service.verify(`${header}.payload.signature`);
    } catch (error: unknown) {
      if (!(error instanceof UnauthorizedException)) throw error;
      expect(error.cause).toBeInstanceOf(SyntaxError);
      expect(error.getResponse()).toEqual({
        statusCode: 401,
        message: 'Invalid access token.',
        error: 'Unauthorized',
      });
      return;
    }
    throw new Error('Expected the malformed token to be rejected.');
  }

  it('keeps JWT parsing errors out of the public response', checkTokenError);

  /**
   * Rejects a token with a modified payload.
   * @returns Nothing after the assertions complete.
   */
  it('rejects a token with a modified payload', () => {
    // Arrange
    const token = service.sign(createClaims());
    const [encodedHeader, , signature] = token.split('.');
    const modifiedPayload = Buffer.from(
      JSON.stringify({ subject: 'different-user' }),
    ).toString('base64url');

    // Act
    /**
     * Invokes the operation expected to reject invalid authentication.
     * @returns The operation result, if authentication succeeds.
     */
    const action = () =>
      service.verify(`${encodedHeader}.${modifiedPayload}.${signature}`);

    // Assert
    expect(action).toThrow(UnauthorizedException);
  });

  /**
   * Rejects claims with a different audience.
   * @returns Nothing after the assertions complete.
   */
  it('rejects claims with a different audience', () => {
    // Arrange
    const claims = createClaims();
    const token = new JwtService({
      ...config,
      jwt: { ...config.jwt, audience: 'different-audience' },
    }).sign({ ...claims, audience: 'different-audience' });

    // Act
    /**
     * Invokes the operation expected to reject invalid authentication.
     * @returns The operation result, if authentication succeeds.
     */
    const action = () => service.verify(token);

    // Assert
    expect(action).toThrow(UnauthorizedException);
  });

  /**
   * Rejects expired claims before signing.
   * @returns Nothing after the assertions complete.
   */
  it('rejects expired claims before signing', () => {
    // Arrange
    const now = Math.floor(Date.now() / 1_000);
    const claims = { ...createClaims(), expirationTime: now - 1 };

    // Act
    /**
     * Invokes the operation expected to reject invalid authentication.
     * @returns The operation result, if authentication succeeds.
     */
    const action = () => service.sign(claims);

    // Assert
    expect(action).toThrow(UnauthorizedException);
  });
});
