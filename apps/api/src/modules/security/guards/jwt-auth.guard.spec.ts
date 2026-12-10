import { type ExecutionContext, UnauthorizedException } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import type { AuthConfig } from '../../../config/auth.config.js';
import type { AuthenticatedRequest } from '../auth-request.types.js';
import { ALLOW_ANY_AUTHENTICATED_KEY } from '../decorators/allow-any-authenticated.decorator.js';
import { ALLOW_ONBOARDING_KEY } from '../decorators/allow-onboarding.decorator.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import type { JwtService } from '../jwt/jwt.service.js';
import type { JwtClaims } from '../jwt/jwt.types.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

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
 * Creates an HTTP execution context with an optional Cookie header.
 * @param cookie - The raw Cookie header supplied to the guard.
 * @returns The execution context and request used by the test.
 */
function createContext(cookie?: string): {
  context: ExecutionContext;
  request: AuthenticatedRequest;
} {
  const request = {
    headers: { ...(cookie === undefined ? {} : { cookie }) },
  } as AuthenticatedRequest;
  const context = {
    /**
     * Returns the fixture value used by the test.
     * @returns The fixture expression result.
     */
    switchToHttp: () => ({
      /**
       * Returns the fixture value used by the test.
       * @returns The fixture expression result.
       */
      getRequest: () => request,
    }),
    /**
     * Returns the fixture value used by the test.
     * @returns The fixture expression result.
     */
    getHandler: () => createContext,
    /**
     * Returns the fixture value used by the test.
     * @returns The fixture expression result.
     */
    getClass: () => JwtAuthGuard,
  } as unknown as ExecutionContext;

  return { context, request };
}

/**
 * Defines the security test scenarios.
 * @returns Nothing after registering the tests.
 */
describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;
  let jwtService: { verify: ReturnType<typeof vi.fn> };
  let reflector: { getAllAndOverride: ReturnType<typeof vi.fn> };

  /**
   * Initializes isolated fixtures before the security tests.
   * @returns Nothing after fixture setup.
   */
  beforeEach(() => {
    jwtService = { verify: vi.fn() };
    reflector = { getAllAndOverride: vi.fn().mockReturnValue(false) };
    guard = new JwtAuthGuard(
      reflector as unknown as Reflector,
      jwtService as unknown as JwtService,
      config,
    );
  });

  /**
   * Allows a public route without reading an access token.
   * @returns Nothing after the assertions complete.
   */
  it('allows a public route without reading an access token', () => {
    // Arrange
    /**
     * Implements the mocked dependency for this test.
     * @param key - The fixture value used by this operation.
     * @returns The mock response.
     */
    reflector.getAllAndOverride.mockImplementation(
      (key) => key === IS_PUBLIC_KEY,
    );
    const { context } = createContext();

    // Act
    const result = guard.canActivate(context);

    // Assert
    expect(result).toBe(true);
    expect(jwtService.verify).not.toHaveBeenCalled();
  });

  /**
   * Accepts a valid access-token cookie and attaches its claims.
   * @returns Nothing after the assertions complete.
   */
  it('accepts a valid access-token cookie and attaches its claims', () => {
    // Arrange
    jwtService.verify.mockReturnValue(accessClaims);
    const { context, request } = createContext(
      'theme=dark; sk_access=signed%2Ejwt%2Etoken; locale=da',
    );

    // Act
    const result = guard.canActivate(context);

    // Assert
    expect(result).toBe(true);
    expect(jwtService.verify).toHaveBeenCalledWith('signed.jwt.token');
    expect(request.auth).toEqual(accessClaims);
  });

  /**
   * Denies a request without the access-token cookie.
   * @returns Nothing after the assertions complete.
   */
  it('denies a request without the access-token cookie', () => {
    // Arrange
    const { context } = createContext('theme=dark');

    // Act
    /**
     * Invokes the operation expected to reject invalid authentication.
     * @returns The operation result, if authentication succeeds.
     */
    const action = () => guard.canActivate(context);

    // Assert
    expect(action).toThrow(UnauthorizedException);
    expect(jwtService.verify).not.toHaveBeenCalled();
  });

  /**
   * Denies a valid onboarding token on a normal route.
   * @returns Nothing after the assertions complete.
   */
  it('denies a valid onboarding token on a normal route', () => {
    // Arrange
    jwtService.verify.mockReturnValue({
      ...accessClaims,
      subject: 'pending-123',
      tokenUse: 'ONBOARDING',
      pendingRegistrationId: 'pending-123',
      applicantType: 'Private',
    });
    const { context } = createContext('sk_access=onboarding-token');

    // Act
    /**
     * Invokes the operation expected to reject invalid authentication.
     * @returns The operation result, if authentication succeeds.
     */
    const action = () => guard.canActivate(context);

    // Assert
    expect(action).toThrow(UnauthorizedException);
  });

  /**
   * Allows a valid onboarding token on an onboarding route.
   * @returns Nothing after the assertions complete.
   */
  it('allows a valid onboarding token on an onboarding route', () => {
    // Arrange
    /**
     * Implements the mocked dependency for this test.
     * @param key - The fixture value used by this operation.
     * @returns The mock response.
     */
    reflector.getAllAndOverride.mockImplementation(
      (key) => key === ALLOW_ONBOARDING_KEY,
    );
    const onboardingClaims: JwtClaims = {
      ...accessClaims,
      subject: 'pending-123',
      tokenUse: 'ONBOARDING',
      pendingRegistrationId: 'pending-123',
      applicantType: 'Private',
    };
    jwtService.verify.mockReturnValue(onboardingClaims);
    const { context, request } = createContext('sk_access=onboarding-token');

    // Act
    const result = guard.canActivate(context);

    // Assert
    expect(result).toBe(true);
    expect(request.auth).toEqual(onboardingClaims);
  });

  /**
   * Denies an access token on an onboarding-only route.
   * @returns Nothing after the assertions complete.
   */
  it('denies an access token on an onboarding-only route', () => {
    // Arrange
    /**
     * Implements the mocked dependency for this test.
     * @param key - The fixture value used by this operation.
     * @returns The mock response.
     */
    reflector.getAllAndOverride.mockImplementation(
      (key) => key === ALLOW_ONBOARDING_KEY,
    );
    jwtService.verify.mockReturnValue(accessClaims);
    const { context } = createContext('sk_access=access-token');

    // Act
    /**
     * Invokes the operation expected to reject invalid authentication.
     * @returns The operation result, if authentication succeeds.
     */
    const action = () => guard.canActivate(context);

    // Assert
    expect(action).toThrow(UnauthorizedException);
  });

  /**
   * Allows an onboarding token on a shared authenticated route.
   * @returns Nothing after the assertions complete.
   */
  it('allows an onboarding token on a shared authenticated route', () => {
    // Arrange
    /**
     * Implements the mocked dependency for this test.
     * @param key - The fixture value used by this operation.
     * @returns The mock response.
     */
    reflector.getAllAndOverride.mockImplementation(
      (key) => key === ALLOW_ANY_AUTHENTICATED_KEY,
    );
    const onboardingClaims: JwtClaims = {
      ...accessClaims,
      subject: 'pending-123',
      tokenUse: 'ONBOARDING',
      pendingRegistrationId: 'pending-123',
      applicantType: 'Private',
    };
    jwtService.verify.mockReturnValue(onboardingClaims);
    const { context, request } = createContext('sk_access=onboarding-token');

    // Act
    const result = guard.canActivate(context);

    // Assert
    expect(result).toBe(true);
    expect(request.auth).toEqual(onboardingClaims);
  });

  /**
   * Denies a malformed cookie value before JWT validation.
   * @returns Nothing after the assertions complete.
   */
  it('denies a malformed cookie value before JWT validation', () => {
    // Arrange
    const { context } = createContext('sk_access=%E0%A4%A');

    // Act
    /**
     * Invokes the operation expected to reject invalid authentication.
     * @returns The operation result, if authentication succeeds.
     */
    const action = () => guard.canActivate(context);

    // Assert
    expect(action).toThrow(UnauthorizedException);
    expect(jwtService.verify).not.toHaveBeenCalled();
  });

  /**
   * Propagates JWT validation failures.
   * @returns Nothing after the assertions complete.
   */
  it('propagates JWT validation failures', () => {
    // Arrange
    /**
     * Implements the mocked dependency for this test.
     * @returns The mock response.
     */
    jwtService.verify.mockImplementation(() => {
      throw new UnauthorizedException('Invalid access token.');
    });
    const { context } = createContext('sk_access=invalid-token');

    // Act
    /**
     * Invokes the operation expected to reject invalid authentication.
     * @returns The operation result, if authentication succeeds.
     */
    const action = () => guard.canActivate(context);

    // Assert
    expect(action).toThrow(UnauthorizedException);
  });
});
