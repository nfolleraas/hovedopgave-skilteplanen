import {
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { authConfig } from '../../../config/auth.config.js';
import type { AuthTransaction } from '../../../generated/prisma/client.js';
import type { JwtService } from '../jwt/jwt.service.js';
import type { RefreshTokenService } from '../refresh-token/refresh-token.service.js';
import type { AuthTransactionService } from './auth-transaction.service.js';
import { MitidService } from './mitid.service.js';
import type { MitidApplicantRepository } from './mitid-applicant.repository.js';
import type { MitidAuditRepository } from './mitid-audit.repository.js';
import type { SignicatProvider } from './signicat.provider.js';

/**
 * Defines the security test scenarios.
 * @returns Nothing after registering the tests.
 */
describe('MitidService', () => {
  let transactions: {
    create: ReturnType<typeof vi.fn>;
    consume: ReturnType<typeof vi.fn>;
  };
  let signicat: {
    createAuthorizationUrl: ReturnType<typeof vi.fn>;
    completeAuthorization: ReturnType<typeof vi.fn>;
  };
  let applicants: {
    createPendingRegistration: ReturnType<typeof vi.fn>;
    findPrivateByMitidKey: ReturnType<typeof vi.fn>;
    findBusinessByCvr: ReturnType<typeof vi.fn>;
  };
  let audit: { recordBusinessLoginSuccess: ReturnType<typeof vi.fn> };
  let refreshTokens: { issue: ReturnType<typeof vi.fn> };
  let service: MitidService;

  /**
   * Initializes isolated fixtures before the security tests.
   * @returns Nothing after fixture setup.
   */
  beforeEach(() => {
    transactions = {
      create: vi.fn().mockResolvedValue({
        state: 'raw-state',
        nonce: 'raw-nonce',
        codeChallenge: 'pkce-challenge',
      }),
      consume: vi.fn(),
    };
    signicat = {
      createAuthorizationUrl: vi
        .fn()
        .mockResolvedValue('https://signicat.example/authorize'),
      completeAuthorization: vi.fn().mockResolvedValue({
        issuer: 'https://signicat.example',
        subject: 'provider-subject',
        mitidUuid: 'f5276262-9145-4616-8faf-23e8e683d665',
      }),
    };
    applicants = {
      createPendingRegistration: vi
        .fn()
        .mockResolvedValue({ uuid: 'pending-id' }),
      findPrivateByMitidKey: vi.fn().mockResolvedValue(null),
      findBusinessByCvr: vi.fn().mockResolvedValue(null),
    };
    audit = {
      recordBusinessLoginSuccess: vi.fn().mockResolvedValue(undefined),
    };
    refreshTokens = {
      issue: vi.fn().mockResolvedValue({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        refreshTokenExpiresAt: new Date('2026-11-25T12:00:00.000Z'),
      }),
    };
    service = new MitidService(
      transactions as unknown as AuthTransactionService,
      signicat as unknown as SignicatProvider,
      applicants as unknown as MitidApplicantRepository,
      audit as unknown as MitidAuditRepository,
      refreshTokens as unknown as RefreshTokenService,
      {
        createOnboardingToken: vi.fn().mockReturnValue('onboarding-token'),
      } as unknown as JwtService,
      authConfig,
    );
  });

  /**
   * Starts private login with a validated local return path.
   * @returns A promise resolving after the assertions complete.
   */
  it('starts private login with a validated local return path', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const result = await service.startPrivate('/applications/123');

    // Assert
    expect(result).toBe('https://signicat.example/authorize');
    expect(transactions.create).toHaveBeenCalledWith(
      'PRIVATE_APPLICANT',
      '/applications/123',
    );
    expect(signicat.createAuthorizationUrl).toHaveBeenCalledWith({
      loginType: 'PRIVATE_APPLICANT',
      state: 'raw-state',
      nonce: 'raw-nonce',
      codeChallenge: 'pkce-challenge',
    });
  });

  /**
   * Uses the business login context and rejects external return URLs.
   * @returns A promise resolving after the assertions complete.
   */
  it('uses the business login context and rejects external return URLs', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    await service.startBusiness();
    const result = service.startBusiness('https://attacker.example');
    const result1 = service.startBusiness('//attacker.example');

    // Assert
    expect(transactions.create).toHaveBeenCalledWith(
      'BUSINESS_APPLICANT',
      null,
    );
    await expect(result).rejects.toBeInstanceOf(BadRequestException);
    await expect(result1).rejects.toBeInstanceOf(BadRequestException);
  });

  /**
   * Returns a generic unavailable response when Signicat cannot start.
   * @returns A promise resolving after the assertions complete.
   */
  it('returns a generic unavailable response when Signicat cannot start', async () => {
    // Arrange
    const cause = new Error('network');
    signicat.createAuthorizationUrl.mockRejectedValue(cause);

    // Act
    const result = service.startPrivate();

    // Assert
    await expect(result).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(result).rejects.toMatchObject({
      cause,
      response: { message: 'MitID authentication is unavailable.' },
    });
    await expect(result).rejects.not.toHaveProperty('response.cause');
  });

  /**
   * Consumes the transaction and validates the authorization code.
   * @returns A promise resolving after the assertions complete.
   */
  it('consumes the transaction and validates the authorization code', async () => {
    // Arrange
    transactions.consume.mockResolvedValue(
      storedTransaction({ returnPath: '/applications' }),
    );

    // Act
    const result = await service.callback({
      state: 'returned-state',
      code: 'authorization-code',
      error: undefined,
    });

    // Assert
    expect(result).toMatchObject({
      loginType: 'PRIVATE_APPLICANT',
      returnPath: '/applications',
      identity: { subject: 'provider-subject' },
      status: 'registration-required',
      onboardingToken: 'onboarding-token',
    });
    expect(applicants.createPendingRegistration).toHaveBeenCalledWith(
      expect.objectContaining({
        applicantType: 'Private',
        externalIdentityKey: 'f5276262-9145-4616-8faf-23e8e683d665',
      }),
    );
    expect(transactions.consume).toHaveBeenCalledWith('returned-state');
    expect(signicat.completeAuthorization).toHaveBeenCalledWith(
      'authorization-code',
      'pkce-verifier',
      'stored-nonce-hash',
    );
    expect(applicants.findPrivateByMitidKey).toHaveBeenCalledWith(
      'f5276262-9145-4616-8faf-23e8e683d665',
    );
  });

  /**
   * Issues an applicant session for an active private applicant.
   * @returns A promise resolving after the assertions complete.
   */
  it('issues an applicant session for an active private applicant', async () => {
    // Arrange
    transactions.consume.mockResolvedValue(storedTransaction());
    applicants.findPrivateByMitidKey.mockResolvedValue({
      uuid: 'applicant-123',
      isActive: true,
    });

    // Act
    const result = await service.callback({
      state: 'returned-state',
      code: 'authorization-code',
      error: undefined,
    });

    // Assert
    expect(result).toMatchObject({
      status: 'authenticated',
      session: {
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
      },
    });
    expect(refreshTokens.issue).toHaveBeenCalledWith({
      subject: 'applicant-123',
      actor: 'APPLICANT',
    });
    expect(audit.recordBusinessLoginSuccess).not.toHaveBeenCalled();
  });

  /**
   * Denies an inactive private applicant without issuing a session.
   * @returns A promise resolving after the assertions complete.
   */
  it('denies an inactive private applicant without issuing a session', async () => {
    // Arrange
    transactions.consume.mockResolvedValue(storedTransaction());
    applicants.findPrivateByMitidKey.mockResolvedValue({
      uuid: 'applicant-123',
      isActive: false,
    });

    // Act
    const result = service.callback({
      state: 'returned-state',
      code: 'authorization-code',
      error: undefined,
    });

    // Assert
    await expect(result).rejects.toBeInstanceOf(ForbiddenException);
    expect(refreshTokens.issue).not.toHaveBeenCalled();
  });

  /**
   * Rejects private login without the stable MitID UUID claim.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects private login without the stable MitID UUID claim', async () => {
    // Arrange
    transactions.consume.mockResolvedValue(storedTransaction());
    signicat.completeAuthorization.mockResolvedValue({
      issuer: 'https://signicat.example',
      subject: 'provider-subject',
    });

    // Act
    const result = service.callback({
      state: 'returned-state',
      code: 'authorization-code',
      error: undefined,
    });

    // Assert
    await expect(result).rejects.toBeInstanceOf(UnauthorizedException);
    expect(applicants.findPrivateByMitidKey).not.toHaveBeenCalled();
  });

  /**
   * Returns registration-required for an unknown verified business.
   * @returns A promise resolving after the assertions complete.
   */
  it('returns registration-required for an unknown verified business', async () => {
    // Arrange
    transactions.consume.mockResolvedValue(
      storedTransaction({ loginType: 'BUSINESS_APPLICANT' }),
    );
    signicat.completeAuthorization.mockResolvedValue({
      issuer: 'https://signicat.example',
      subject: 'provider-subject',
      organisationCvr: '95338926',
      employeeUuid: 'eea6df96-c347-4cd3-ab08-7df0af052e83',
    });

    // Act
    const result = await service.callback({
      state: 'returned-state',
      code: 'authorization-code',
      error: undefined,
    });

    // Assert
    expect(result).toMatchObject({
      loginType: 'BUSINESS_APPLICANT',
      status: 'registration-required',
      onboardingToken: 'onboarding-token',
    });
    expect(applicants.findPrivateByMitidKey).not.toHaveBeenCalled();
    expect(applicants.findBusinessByCvr).toHaveBeenCalledWith('95338926');
    expect(applicants.createPendingRegistration).toHaveBeenCalledWith(
      expect.objectContaining({
        applicantType: 'Business',
        cvrNumber: '95338926',
        externalIdentityKey: 'eea6df96-c347-4cd3-ab08-7df0af052e83',
      }),
    );
    expect(refreshTokens.issue).not.toHaveBeenCalled();
    expect(audit.recordBusinessLoginSuccess).not.toHaveBeenCalled();
  });

  /**
   * Issues an applicant session for an active business applicant.
   * @returns A promise resolving after the assertions complete.
   */
  it('issues an applicant session for an active business applicant', async () => {
    // Arrange
    transactions.consume.mockResolvedValue(
      storedTransaction({ loginType: 'BUSINESS_APPLICANT' }),
    );
    signicat.completeAuthorization.mockResolvedValue({
      issuer: 'https://signicat.example',
      subject: 'provider-subject',
      organisationCvr: '95338926',
      employeeUuid: 'eea6df96-c347-4cd3-ab08-7df0af052e83',
    });
    applicants.findBusinessByCvr.mockResolvedValue({
      uuid: 'business-applicant-123',
      isActive: true,
    });

    // Act
    const result = await service.callback({
      state: 'returned-state',
      code: 'authorization-code',
      error: undefined,
    });

    // Assert
    expect(result).toMatchObject({
      loginType: 'BUSINESS_APPLICANT',
      status: 'authenticated',
      identity: {
        organisationCvr: '95338926',
        employeeUuid: 'eea6df96-c347-4cd3-ab08-7df0af052e83',
      },
      session: { accessToken: 'access-token' },
    });
    expect(refreshTokens.issue).toHaveBeenCalledWith({
      subject: 'business-applicant-123',
      actor: 'APPLICANT',
    });
    expect(audit.recordBusinessLoginSuccess).toHaveBeenCalledWith(
      'business-applicant-123',
      {
        organisationCvr: '95338926',
        employeeUuid: 'eea6df96-c347-4cd3-ab08-7df0af052e83',
        providerSubject: 'provider-subject',
      },
    );
  });

  /**
   * Denies an inactive business applicant without issuing a session.
   * @returns A promise resolving after the assertions complete.
   */
  it('denies an inactive business applicant without issuing a session', async () => {
    // Arrange
    transactions.consume.mockResolvedValue(
      storedTransaction({ loginType: 'BUSINESS_APPLICANT' }),
    );
    signicat.completeAuthorization.mockResolvedValue({
      issuer: 'https://signicat.example',
      subject: 'provider-subject',
      organisationCvr: '95338926',
      employeeUuid: 'eea6df96-c347-4cd3-ab08-7df0af052e83',
    });
    applicants.findBusinessByCvr.mockResolvedValue({
      uuid: 'business-applicant-123',
      isActive: false,
    });

    // Act
    const result = service.callback({
      state: 'returned-state',
      code: 'authorization-code',
      error: undefined,
    });

    // Assert
    await expect(result).rejects.toBeInstanceOf(ForbiddenException);
    expect(refreshTokens.issue).not.toHaveBeenCalled();
    expect(audit.recordBusinessLoginSuccess).not.toHaveBeenCalled();
  });

  /**
   * Rejects business login without employee relationship evidence.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects business login without employee relationship evidence', async () => {
    // Arrange
    transactions.consume.mockResolvedValue(
      storedTransaction({ loginType: 'BUSINESS_APPLICANT' }),
    );
    signicat.completeAuthorization.mockResolvedValue({
      issuer: 'https://signicat.example',
      subject: 'provider-subject',
      organisationCvr: '95338926',
    });

    // Act
    const result = service.callback({
      state: 'returned-state',
      code: 'authorization-code',
      error: undefined,
    });

    // Assert
    await expect(result).rejects.toBeInstanceOf(UnauthorizedException);
    expect(applicants.findBusinessByCvr).not.toHaveBeenCalled();
  });

  /**
   * Consumes provider errors without attempting a token exchange.
   * @returns A promise resolving after the assertions complete.
   */
  it('consumes provider errors without attempting a token exchange', async () => {
    // Arrange
    transactions.consume.mockResolvedValue(storedTransaction());

    // Act
    const result = service.callback({
      state: 'returned-state',
      code: undefined,
      error: 'access_denied',
    });

    // Assert
    await expect(result).rejects.toBeInstanceOf(UnauthorizedException);
    expect(signicat.completeAuthorization).not.toHaveBeenCalled();
  });

  /**
   * Verifies an outage preserves the original exception and prevents login.
   * @returns A promise resolving after the callback is checked.
   */
  it('preserves provider outages during callback', async () => {
    transactions.consume.mockResolvedValue(storedTransaction());
    const error = new ServiceUnavailableException('Provider unavailable.', {
      cause: new Error('Connection refused'),
    });
    signicat.completeAuthorization.mockRejectedValue(error);

    const result = service.callback({
      state: 'returned-state',
      code: 'authorization-code',
      error: undefined,
    });

    await expect(result).rejects.toBe(error);
    expect(refreshTokens.issue).not.toHaveBeenCalled();
  });

  /**
   * Returns a generic authentication error for invalid provider tokens.
   * @returns A promise resolving after the assertions complete.
   */
  it('returns a generic authentication error for invalid provider tokens', async () => {
    // Arrange
    transactions.consume.mockResolvedValue(storedTransaction());
    const cause = new Error('nonce mismatch');
    signicat.completeAuthorization.mockRejectedValue(cause);

    // Act
    const result = service.callback({
      state: 'returned-state',
      code: 'authorization-code',
      error: undefined,
    });

    // Assert
    await expect(result).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(result).rejects.toMatchObject({
      cause,
      response: { message: 'Invalid identity provider response.' },
    });
    await expect(result).rejects.not.toHaveProperty('response.cause');
  });
});

/**
 * Creates the test fixture.
 * @param overrides - The fixture value used by this operation.
 * @returns The fixture result.
 */
function storedTransaction(
  overrides: Partial<AuthTransaction> = {},
): AuthTransaction {
  return {
    uuid: 'transaction-1',
    provider: 'SIGNICAT',
    loginType: 'PRIVATE_APPLICANT',
    stateHash: 'stored-state-hash',
    nonceHash: 'stored-nonce-hash',
    pkceVerifier: 'pkce-verifier',
    returnPath: null,
    createdAt: new Date('2026-11-18T12:00:00.000Z'),
    expiresAt: new Date('2026-11-18T12:10:00.000Z'),
    consumedAt: new Date('2026-11-18T12:01:00.000Z'),
    ...overrides,
  };
}
