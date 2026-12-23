import {
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { KeycloakConfig } from '../../../config/keycloak.config.js';
import type { AuthTransaction } from '../../../generated/prisma/client.js';
import type { RefreshTokenService } from '../refresh-token/refresh-token.service.js';
import type { KeycloakProvider } from './keycloak.provider.js';
import { MunicipalityService } from './municipality.service.js';
import type { MunicipalityAuditRepository } from './municipality-audit.repository.js';
import type { MunicipalityAuthTransactionService } from './municipality-auth-transaction.service.js';
import type { MunicipalityCaseWorkerRepository } from './municipality-case-worker.repository.js';

const config: KeycloakConfig = {
  enabled: true,
  baseUrl: 'http://localhost:8080',
  backchannelBaseUrl: 'http://keycloak:8080',
  clientId: 'municipal-api',
  clientSecret: 'client-secret',
  redirectUri: 'http://localhost:5173/api/auth/municipality/callback',
  scopes: ['openid', 'profile'],
  requiredRole: 'caseworker',
};

/**
 * Defines the security test scenarios.
 * @returns Nothing after registering the tests.
 */
describe('MunicipalityService', () => {
  const odense = {
    municipalityId: 10017,
    municipalityClaim: '10017',
    issuer: 'http://localhost:8080/realms/odense-municipality',
    municipality: { id: 10017, name: 'Odense' },
  };
  const aarhus = {
    municipalityId: 10025,
    municipalityClaim: '10025',
    issuer: 'http://localhost:8080/realms/aarhus-municipality',
    municipality: { id: 10025, name: 'Aarhus' },
  };
  let transactions: {
    create: ReturnType<typeof vi.fn>;
    consume: ReturnType<typeof vi.fn>;
  };
  let keycloak: {
    supports: ReturnType<typeof vi.fn>;
    forMunicipality: ReturnType<typeof vi.fn>;
    createAuthorizationUrl: ReturnType<typeof vi.fn>;
    completeAuthorization: ReturnType<typeof vi.fn>;
  };
  let caseWorkers: {
    loginRealms: ReturnType<typeof vi.fn>;
    syncProfile: ReturnType<typeof vi.fn>;
    findLinkedIdentity: ReturnType<typeof vi.fn>;
  };
  let audit: { recordLoginSuccess: ReturnType<typeof vi.fn> };
  let refreshTokens: { issue: ReturnType<typeof vi.fn> };
  let service: MunicipalityService;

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
      consume: vi.fn().mockResolvedValue(storedTransaction()),
    };
    keycloak = {
      supports: vi.fn().mockReturnValue(true),
      forMunicipality: vi.fn().mockReturnThis(),
      createAuthorizationUrl: vi
        .fn()
        .mockResolvedValue('http://localhost:8080/authorize'),
      completeAuthorization: vi.fn().mockResolvedValue({
        issuer: `${config.baseUrl}/realms/odense-municipality`,
        subject: 'keycloak-user-id',
        municipalityClaim: '10017',
        name: 'Anna Jensen',
        email: 'anna@example.test',
        roles: ['municipal-employee', 'caseworker'],
      }),
    };
    caseWorkers = {
      loginRealms: vi.fn().mockResolvedValue([odense]),
      syncProfile: vi.fn().mockResolvedValue(true),
      findLinkedIdentity: vi.fn().mockResolvedValue({
        caseWorker: { employeeNumber: 'employee-1', municipalityId: 10017 },
        municipalityProvider: { municipalityId: 10017 },
      }),
    };
    audit = { recordLoginSuccess: vi.fn().mockResolvedValue(undefined) };
    refreshTokens = {
      issue: vi.fn().mockResolvedValue({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        refreshTokenExpiresAt: new Date('2026-11-30T12:00:00.000Z'),
      }),
    };
    service = new MunicipalityService(
      transactions as unknown as MunicipalityAuthTransactionService,
      keycloak as unknown as KeycloakProvider,
      caseWorkers as unknown as MunicipalityCaseWorkerRepository,
      audit as unknown as MunicipalityAuditRepository,
      refreshTokens as unknown as RefreshTokenService,
      config,
    );
  });

  /**
   * Exposes only public fields from eligible provider bindings.
   * @returns A promise resolving after the choice list is checked.
   */
  it('filters invalid bindings and hides issuer details', async () => {
    caseWorkers.loginRealms.mockResolvedValue([aarhus, odense]);
    keycloak.supports.mockReturnValueOnce(false);
    expect(await service.loginChoices()).toEqual([odense.municipality]);
  });

  /**
   * Rejects legacy state without selecting a default realm.
   * @returns A promise resolving after verifying no exchange occurred.
   */
  it('rejects state without a municipality prefix', async () => {
    await expect(
      service.callback({ state: 'legacy', code: 'code', error: undefined }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(keycloak.completeAuthorization).not.toHaveBeenCalled();
  });

  /**
   * Starts login with a validated local return path.
   * @returns A promise resolving after the assertions complete.
   */
  it('starts login with a validated local return path', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const result = await service.start('/cases/123', '10017');

    // Assert
    expect(result).toBe('http://localhost:8080/authorize');
    expect(transactions.create).toHaveBeenCalledWith('/cases/123', 10_017);
    expect(keycloak.createAuthorizationUrl).toHaveBeenCalledWith({
      state: 'raw-state',
      nonce: 'raw-nonce',
      codeChallenge: 'pkce-challenge',
    });
  });

  /**
   * Rejects external return paths.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects external return paths', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const result = service.start('https://attacker.example');

    // Assert
    await expect(result).rejects.toBeInstanceOf(BadRequestException);
    expect(transactions.create).not.toHaveBeenCalled();
  });

  /**
   * Reports unavailable Keycloak.
   * @returns A promise resolving after the assertions complete.
   */
  it('reports unavailable Keycloak', async () => {
    // Arrange
    const cause = new Error('network');
    keycloak.createAuthorizationUrl.mockRejectedValue(cause);

    // Act
    const result = service.start(undefined, '10017');

    // Assert
    await expect(result).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(result).rejects.toMatchObject({
      cause,
      response: { message: 'Municipality authentication is unavailable.' },
    });
    await expect(result).rejects.not.toHaveProperty('response.cause');
  });

  /**
   * Routes Aarhus login to its provider and binds the selection to state.
   * @returns A promise resolving after the assertions complete.
   */
  it('routes Aarhus login to its provider and binds the selection to state', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    caseWorkers.loginRealms.mockResolvedValue([aarhus]);
    await service.start('/cases', '10025');

    // Assert
    expect(caseWorkers.loginRealms).toHaveBeenCalledWith(10025);
    expect(keycloak.forMunicipality).toHaveBeenCalledWith(aarhus);
    expect(transactions.create).toHaveBeenCalledWith('/cases', 10_025);
  });

  /**
   * Rejects unsupported municipalities before creating a transaction.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects unsupported municipalities before creating a transaction', async () => {
    caseWorkers.loginRealms.mockResolvedValue([]);

    // Act
    const result = service.start(undefined, '10001');

    // Assert
    await expect(result).rejects.toThrow(
      'Municipality authentication is unavailable.',
    );
    expect(transactions.create).not.toHaveBeenCalled();
  });

  /**
   * Rejects a malformed municipality selection.
   * @param value - The fixture value used by this operation.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([undefined, '', '10025x', ['10025'], 'https://attacker.example'])(
    'rejects a malformed municipality selection (%j)',
    async (value) => {
      // Arrange
      // Use the test fixtures provided by this suite.

      // Act
      const result = service.start(undefined, value);

      // Assert
      await expect(result).rejects.toBeInstanceOf(BadRequestException);
      expect(transactions.create).not.toHaveBeenCalled();
    },
  );

  /**
   * Uses the state-bound Aarhus provider on callback.
   * @returns A promise resolving after the assertions complete.
   */
  it('uses the state-bound Aarhus provider on callback', async () => {
    // Arrange
    caseWorkers.loginRealms.mockResolvedValue([aarhus]);
    caseWorkers.findLinkedIdentity.mockResolvedValue({
      caseWorker: { employeeNumber: 'employee-1', municipalityId: 10025 },
      municipalityProvider: { municipalityId: 10025 },
    });
    keycloak.completeAuthorization.mockResolvedValue({
      issuer: 'http://localhost:8080/realms/aarhus-municipality',
      subject: 'aarhus-user',
      municipalityClaim: '10025',
      name: 'Anna Jensen',
      email: 'anna@example.test',
      roles: ['caseworker'],
    });

    // Act
    await service.callback({
      state: '10025.random-state',
      code: 'code',
      error: undefined,
    });

    // Assert
    expect(transactions.consume).toHaveBeenCalledWith('10025.random-state');
    expect(caseWorkers.loginRealms).toHaveBeenCalledWith(10025);
    expect(keycloak.forMunicipality).toHaveBeenCalledWith(aarhus);
    expect(refreshTokens.issue).toHaveBeenCalled();
  });

  /**
   * Rejects a claim belonging to a different selected municipality.
   * @returns A promise resolving after the assertions complete.
   */
  it('rejects a claim belonging to a different selected municipality', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const result = service.callback({
      state: '10025.random-state',
      code: 'code',
      error: undefined,
    });

    // Assert
    await expect(result).rejects.toBeInstanceOf(ForbiddenException);
    expect(refreshTokens.issue).not.toHaveBeenCalled();
  });

  /**
   * Issues and audits a session for a linked case worker.
   * @returns A promise resolving after the assertions complete.
   */
  it('issues and audits a session for a linked case worker', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const result = await service.callback({
      state: '10017.returned-state',
      code: 'authorization-code',
      error: undefined,
    });

    // Assert
    expect(result).toMatchObject({
      loginType: 'MUNICIPALITY',
      redirectPath: '/sagsbehandler/kommuner/10017/dashboard',
      returnPath: '/cases',
      status: 'authenticated',
      session: { accessToken: 'access-token' },
    });
    expect(keycloak.completeAuthorization).toHaveBeenCalledWith(
      'authorization-code',
      'pkce-verifier',
      'stored-nonce-hash',
    );
    expect(caseWorkers.syncProfile).toHaveBeenCalledWith(
      { employeeNumber: 'employee-1', municipalityId: 10017 },
      expect.objectContaining({
        name: 'Anna Jensen',
        email: 'anna@example.test',
      }),
    );
    expect(refreshTokens.issue).toHaveBeenCalledWith({
      subject: 'employee-1',
      actor: 'CASE_WORKER',
    });
    expect(audit.recordLoginSuccess).toHaveBeenCalledWith(
      'employee-1',
      expect.objectContaining({ subject: 'keycloak-user-id' }),
    );
  });

  /**
   * Prevents login when the linked profile cannot be synchronized.
   * @returns A promise resolving after checking the failed login.
   */
  it('does not issue a session after a synchronization conflict', async () => {
    caseWorkers.syncProfile.mockResolvedValue(false);
    await expect(
      service.callback({
        state: '10017.returned-state',
        code: 'authorization-code',
        error: undefined,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(refreshTokens.issue).not.toHaveBeenCalled();
  });

  /**
   * Denies an employee without the required Keycloak role.
   * @returns A promise resolving after the assertions complete.
   */
  it('denies an employee without the required Keycloak role', async () => {
    // Arrange
    keycloak.completeAuthorization.mockResolvedValue({
      issuer: `${config.baseUrl}/realms/odense-municipality`,
      subject: 'keycloak-user-id',
      municipalityClaim: '10017',
      roles: ['municipal-employee'],
    });

    // Act
    const result = service.callback({
      state: '10017.returned-state',
      code: 'authorization-code',
      error: undefined,
    });

    // Assert
    await expect(result).rejects.toBeInstanceOf(ForbiddenException);
    expect(caseWorkers.findLinkedIdentity).not.toHaveBeenCalled();
    expect(refreshTokens.issue).not.toHaveBeenCalled();
  });

  /**
   * Denies an unknown or municipality-mismatched identity.
   * @param identity - The fixture value used by this operation.
   * @returns A promise resolving after the assertions complete.
   */
  it.each([
    null,
    {
      caseWorker: { employeeNumber: 'employee-1', municipalityId: 11 },
      municipalityProvider: { municipalityId: 10017 },
    },
  ])(
    'denies an unknown or municipality-mismatched identity (%j)',
    async (identity) => {
      // Arrange
      caseWorkers.findLinkedIdentity.mockResolvedValue(identity);

      // Act
      const result = service.callback({
        state: '10017.returned-state',
        code: 'authorization-code',
        error: undefined,
      });

      // Assert
      await expect(result).rejects.toBeInstanceOf(ForbiddenException);
      expect(refreshTokens.issue).not.toHaveBeenCalled();
    },
  );

  /**
   * Consumes provider errors without exchanging a code.
   * @returns A promise resolving after the assertions complete.
   */
  it('consumes provider errors without exchanging a code', async () => {
    // Arrange
    // Use the test fixtures provided by this suite.

    // Act
    const result = service.callback({
      state: '10017.returned-state',
      code: undefined,
      error: 'access_denied',
    });

    // Assert
    await expect(result).rejects.toBeInstanceOf(UnauthorizedException);
    expect(keycloak.completeAuthorization).not.toHaveBeenCalled();
    expect(transactions.consume).toHaveBeenCalledWith('10017.returned-state');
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
    keycloak.completeAuthorization.mockRejectedValue(error);

    const result = service.callback({
      state: '10017.returned-state',
      code: 'authorization-code',
      error: undefined,
    });

    await expect(result).rejects.toBe(error);
    expect(refreshTokens.issue).not.toHaveBeenCalled();
  });

  /**
   * Hides token validation details.
   * @returns A promise resolving after the assertions complete.
   */
  it('hides token validation details', async () => {
    // Arrange
    const cause = new Error('nonce mismatch');
    keycloak.completeAuthorization.mockRejectedValue(cause);

    // Act
    const result = service.callback({
      state: '10017.returned-state',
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
 * Creates a stored authentication transaction fixture.
 * @returns The authentication transaction.
 */
function storedTransaction(): AuthTransaction {
  return {
    uuid: 'transaction-1',
    provider: 'KEYCLOAK',
    loginType: 'MUNICIPALITY',
    stateHash: 'state-hash',
    nonceHash: 'stored-nonce-hash',
    pkceVerifier: 'pkce-verifier',
    returnPath: '/cases',
    createdAt: new Date('2026-11-23T12:00:00.000Z'),
    expiresAt: new Date('2026-11-23T12:10:00.000Z'),
    consumedAt: new Date('2026-11-23T12:01:00.000Z'),
  };
}
