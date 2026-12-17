import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  KEYCLOAK_CONFIG,
  type KeycloakConfig,
} from '../../../config/keycloak.config.js';
import { RefreshTokenService } from '../refresh-token/refresh-token.service.js';
import { validateReturnPath } from '../return-path.utils.js';
import { KeycloakProvider } from './keycloak.provider.js';
import type {
  CompletedMunicipalityAuthentication,
  MunicipalityLoginChoice,
  MunicipalityOidcCallbackInput,
  VerifiedKeycloakIdentity,
} from './municipality.types.js';
import { MunicipalityAuditRepository } from './municipality-audit.repository.js';
import { MunicipalityAuthTransactionService } from './municipality-auth-transaction.service.js';
import { MunicipalityCaseWorkerRepository } from './municipality-case-worker.repository.js';

@Injectable()
export class MunicipalityService {
  constructor(
    private readonly transactions: MunicipalityAuthTransactionService,
    private readonly keycloak: KeycloakProvider,
    private readonly caseWorkers: MunicipalityCaseWorkerRepository,
    private readonly audit: MunicipalityAuditRepository,
    private readonly refreshTokens: RefreshTokenService,
    @Inject(KEYCLOAK_CONFIG) private readonly config: KeycloakConfig,
  ) {}

  /**
   * Lists municipalities configured for case-worker login.
   * @returns Public municipality choices for the login selector.
   */
  loginChoices(): Promise<MunicipalityLoginChoice[]> {
    return this.caseWorkers.loginChoices(this.keycloak.loginRealms());
  }

  /**
   * Starts login for a supported municipality and validated return path.
   * @param returnPath - The optional untrusted local return path.
   * @param municipalityId - The optional untrusted municipality ID.
   * @returns The selected realm's authorization URL.
   */
  async start(returnPath?: unknown, municipalityId?: unknown): Promise<string> {
    const safeReturnPath = validateReturnPath(returnPath);
    const selectedId =
      municipalityId === undefined
        ? 10_017
        : parseMunicipalityId(municipalityId);

    try {
      const provider = this.keycloak.forMunicipality(selectedId);
      const transaction = await this.transactions.create(
        safeReturnPath,
        selectedId,
      );
      return await provider.createAuthorizationUrl(transaction);
    } catch (error: unknown) {
      throw new ServiceUnavailableException(
        'Municipality authentication is unavailable.',
        { cause: error },
      );
    }
  }

  /**
   * Completes the state-bound municipal authentication flow.
   * @param input - The untrusted provider callback.
   * @returns The verified municipal session.
   */
  async callback(
    input: MunicipalityOidcCallbackInput,
  ): Promise<CompletedMunicipalityAuthentication> {
    const transaction = await this.transactions.consume(input.state);
    // The full state hash is consumed before trusting its municipality prefix.
    // Transactions started before municipality selection used an unprefixed state.
    const selectedId =
      typeof input.state === 'string' && input.state.includes('.')
        ? parseMunicipalityId(input.state.split('.')[0])
        : 10_017;

    if (typeof input.error === 'string' && input.error.length > 0) {
      throw new UnauthorizedException('Identity provider rejected the login.');
    }

    if (typeof input.code !== 'string' || input.code.length === 0) {
      throw new UnauthorizedException('Invalid identity provider response.');
    }

    let identity: VerifiedKeycloakIdentity;

    try {
      identity = await this.keycloak
        .forMunicipality(selectedId)
        .completeAuthorization(
          input.code,
          transaction.pkceVerifier,
          transaction.nonceHash,
        );
    } catch (error: unknown) {
      if (error instanceof ServiceUnavailableException) {
        throw error;
      }

      throw new UnauthorizedException('Invalid identity provider response.', {
        cause: error,
      });
    }

    const requiredRole = this.enabledConfig().requiredRole;

    if (
      identity.municipalityClaim !== String(selectedId) ||
      !identity.roles.includes(requiredRole)
    ) {
      throw unavailableCaseWorker();
    }

    const linkedIdentity = await this.caseWorkers.findLinkedIdentity(identity);

    if (
      !linkedIdentity ||
      linkedIdentity.caseWorker.municipalityId !==
        linkedIdentity.municipalityProvider.municipalityId
    ) {
      throw unavailableCaseWorker();
    }

    if (
      !(await this.caseWorkers.syncProfile(linkedIdentity.caseWorker, identity))
    ) {
      throw unavailableCaseWorker();
    }
    const employeeNumber = linkedIdentity.caseWorker.employeeNumber;
    const session = await this.refreshTokens.issue({
      subject: employeeNumber,
      actor: 'CASE_WORKER',
    });
    await this.audit.recordLoginSuccess(employeeNumber, identity);

    return {
      loginType: 'MUNICIPALITY',
      returnPath: transaction.returnPath,
      status: 'authenticated',
      session,
    };
  }

  /**
   * Requires enabled municipal authentication configuration.
   * @returns The enabled Keycloak configuration.
   */
  private enabledConfig(): Extract<KeycloakConfig, { enabled: true }> {
    if (!this.config.enabled) {
      throw new ServiceUnavailableException(
        'Municipality authentication is unavailable.',
      );
    }

    return this.config;
  }
}

/**
 * Creates the public error for an inaccessible case-worker account.
 * @returns The forbidden account error.
 */
function unavailableCaseWorker(): ForbiddenException {
  return new ForbiddenException(
    'Case-worker account is unavailable. Contact the municipality superuser.',
  );
}

/**
 * Validates an explicitly selected municipality ID before creating a transaction.
 * @param value - The untrusted municipality query value or validated state prefix.
 * @returns The numeric municipality ID.
 */
function parseMunicipalityId(value: unknown): number {
  if (
    typeof value !== 'string' ||
    !/^\d+$/.test(value) ||
    !Number.isSafeInteger(Number(value))
  ) {
    throw new BadRequestException('Invalid municipality ID.');
  }
  return Number(value);
}
