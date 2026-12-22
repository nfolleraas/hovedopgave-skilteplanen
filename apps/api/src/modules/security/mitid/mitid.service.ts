import {
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { AUTH_CONFIG, type AuthConfig } from '../../../config/auth.config.js';
import { JwtService } from '../jwt/jwt.service.js';
import { RefreshTokenService } from '../refresh-token/refresh-token.service.js';
import { validateReturnPath } from '../return-path.utils.js';
import { AuthTransactionService } from './auth-transaction.service.js';
import type {
  CompletedMitidAuthentication,
  MitidLoginType,
  OidcCallbackInput,
} from './mitid.types.js';
import { MitidApplicantRepository } from './mitid-applicant.repository.js';
import { MitidAuditRepository } from './mitid-audit.repository.js';
import { SignicatProvider } from './signicat.provider.js';

@Injectable()
export class MitidService {
  private readonly logger = new Logger(MitidService.name);

  /**
   * Creates the MitID authentication orchestration service.
   * @param transactions - The service for one-time OIDC transaction handling.
   * @param signicat - The adapter for Signicat discovery, tokens, and identity claims.
   * @param applicants - The repository for private and business applicant lookup.
   * @param audit - The repository that records verified business employee logins.
   * @param refreshTokens - The service that creates authenticated applicant sessions.
   * @param jwt - The service that signs onboarding tokens.
   * @param config - The configured onboarding lifetime.
   * @returns The MitID authentication service.
   */
  constructor(
    private readonly transactions: AuthTransactionService,
    private readonly signicat: SignicatProvider,
    private readonly applicants: MitidApplicantRepository,
    private readonly audit: MitidAuditRepository,
    private readonly refreshTokens: RefreshTokenService,
    private readonly jwt: JwtService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  /**
   * Starts private-person authentication with server-controlled Signicat settings.
   * @param returnPath - An optional untrusted application return path.
   * @returns The Signicat authorization URL for the new transaction.
   */
  startPrivate(returnPath?: unknown): Promise<string> {
    return this.start('PRIVATE_APPLICANT', returnPath);
  }

  /**
   * Starts business authentication with server-controlled Signicat settings.
   * @param returnPath - An optional untrusted application return path.
   * @returns The Signicat authorization URL for the new transaction.
   */
  startBusiness(returnPath?: unknown): Promise<string> {
    return this.start('BUSINESS_APPLICANT', returnPath);
  }

  /**
   * Validates a Signicat callback and resolves its application authentication result.
   * @param input - The untrusted state, code, and provider error query values.
   * @returns A session for an active applicant or a registration-required result.
   * @throws UnauthorizedException when the transaction or provider response is invalid.
   * @throws ForbiddenException when the matched applicant is inactive.
   */
  async callback(
    input: OidcCallbackInput,
  ): Promise<CompletedMitidAuthentication> {
    let stage = 'transaction consumption';
    try {
      this.logger.debug({
        message: 'MitID callback received.',
        hasState: typeof input.state === 'string' && input.state.length > 0,
        hasCode: typeof input.code === 'string' && input.code.length > 0,
        hasProviderError:
          typeof input.error === 'string' && input.error.length > 0,
      });
      const transaction = await this.transactions.consume(input.state);

      this.logger.debug({
        message: 'MitID transaction consumed.',
        loginType: transaction.loginType,
      });
      stage = 'provider callback validation';

      if (typeof input.error === 'string' && input.error.length > 0) {
        throw new UnauthorizedException(
          'Identity provider rejected the login.',
        );
      }

      if (typeof input.code !== 'string' || input.code.length === 0) {
        throw new UnauthorizedException('Invalid identity provider response.');
      }

      let identity: CompletedMitidAuthentication['identity'];

      stage = 'Signicat authorization completion';
      try {
        identity = await this.signicat.completeAuthorization(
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

      stage = 'applicant resolution and session or onboarding creation';
      this.logger.debug({
        message: 'MitID identity verified.',
        loginType: transaction.loginType,
        hasMitidUuid: identity.mitidUuid !== undefined,
        hasOrganisationCvr: identity.organisationCvr !== undefined,
        hasEmployeeUuid: identity.employeeUuid !== undefined,
      });

      if (transaction.loginType === 'PRIVATE_APPLICANT') {
        return await this.resolvePrivateApplicant(
          identity,
          transaction.returnPath,
        );
      }

      return await this.resolveBusinessApplicant(
        identity,
        transaction.returnPath,
      );
    } catch (error: unknown) {
      this.logger.warn({
        message: 'MitID callback failed.',
        stage,
        errorType: error instanceof Error ? error.name : 'Unknown',
        causeType:
          error instanceof Error && error.cause instanceof Error
            ? error.cause.name
            : undefined,
      });
      throw error;
    }
  }

  /**
   * Resolves a business identity through verified organization and employee claims.
   * @param identity - The normalized Signicat identity containing CVR and employee UUID.
   * @param returnPath - The validated local path retained by the transaction.
   * @returns A business applicant session or a registration-required result.
   * @throws UnauthorizedException when required business relationship claims are absent.
   * @throws ForbiddenException when the matched business applicant is inactive.
   */
  private async resolveBusinessApplicant(
    identity: CompletedMitidAuthentication['identity'],
    returnPath: string | null,
  ): Promise<CompletedMitidAuthentication> {
    if (!identity.organisationCvr || !identity.employeeUuid) {
      this.logger.warn('MitID business login is missing required claims.');
      throw new UnauthorizedException('Invalid identity provider response.');
    }

    const applicant = await this.applicants.findBusinessByCvr(
      identity.organisationCvr,
    );

    if (!applicant) {
      return this.startRegistration('BUSINESS_APPLICANT', identity, returnPath);
    }

    if (!applicant.isActive) {
      this.logger.warn('MitID applicant account is inactive.');
      throw new ForbiddenException('Applicant account is unavailable.');
    }

    const session = await this.refreshTokens.issue({
      subject: applicant.uuid,
      actor: 'APPLICANT',
    });
    await this.audit.recordBusinessLoginSuccess(applicant.uuid, {
      organisationCvr: identity.organisationCvr,
      employeeUuid: identity.employeeUuid,
      providerSubject: identity.subject,
    });

    return {
      loginType: 'BUSINESS_APPLICANT',
      returnPath,
      identity,
      status: 'authenticated',
      session,
    };
  }

  /**
   * Resolves a private identity through its stable MitID UUID.
   * @param identity - The normalized Signicat identity containing the MitID UUID.
   * @param returnPath - The validated local path retained by the transaction.
   * @returns A private applicant session or a registration-required result.
   * @throws UnauthorizedException when the stable MitID UUID is absent.
   * @throws ForbiddenException when the matched private applicant is inactive.
   */
  private async resolvePrivateApplicant(
    identity: CompletedMitidAuthentication['identity'],
    returnPath: string | null,
  ): Promise<CompletedMitidAuthentication> {
    if (!identity.mitidUuid) {
      this.logger.warn('MitID private login is missing mitid_uuid.');
      throw new UnauthorizedException('Invalid identity provider response.');
    }

    const applicant = await this.applicants.findPrivateByMitidKey(
      identity.mitidUuid,
    );

    if (!applicant) {
      return this.startRegistration('PRIVATE_APPLICANT', identity, returnPath);
    }

    if (!applicant.isActive) {
      this.logger.warn('MitID applicant account is inactive.');
      throw new ForbiddenException('Applicant account is unavailable.');
    }

    const session = await this.refreshTokens.issue({
      subject: applicant.uuid,
      actor: 'APPLICANT',
    });

    return {
      loginType: 'PRIVATE_APPLICANT',
      returnPath,
      identity,
      status: 'authenticated',
      session,
    };
  }

  /**
   * Creates a pending registration and signs its onboarding token.
   * @param loginType - The verified login context.
   * @param identity - The normalized Signicat identity.
   * @param returnPath - The validated local path retained by the transaction.
   * @returns The registration-required outcome and restricted token.
   */
  private async startRegistration(
    loginType: MitidLoginType,
    identity: CompletedMitidAuthentication['identity'],
    returnPath: string | null,
  ): Promise<CompletedMitidAuthentication> {
    this.logger.debug({
      message: 'MitID applicant not found; starting registration.',
      loginType,
    });
    const isPrivate = loginType === 'PRIVATE_APPLICANT';
    const applicantType = isPrivate ? 'Private' : 'Business';
    const registration = await this.applicants.createPendingRegistration({
      applicantType,
      provider: 'SIGNICAT',
      externalIdentityKey: isPrivate
        ? identity.mitidUuid
        : identity.employeeUuid,
      cvrNumber: isPrivate ? null : identity.organisationCvr,
      providerSubject: identity.subject,
      providerTenantId: identity.issuer,
      expiresAt: new Date(
        Date.now() + this.config.jwt.onboardingTokenTtlSeconds * 1_000,
      ),
    });

    return {
      loginType,
      returnPath,
      identity,
      status: 'registration-required',
      onboardingToken: this.jwt.createOnboardingToken({
        applicantType,
        pendingRegistrationId: registration.uuid,
      }),
    };
  }

  /**
   * Creates a transaction and builds the provider redirect for one login context.
   * @param loginType - The server-selected private or business login context.
   * @param returnPath - The optional untrusted local return path.
   * @returns The Signicat authorization URL.
   * @throws BadRequestException when the return path is unsafe.
   * @throws ServiceUnavailableException when Signicat cannot start authentication.
   */
  private async start(
    loginType: MitidLoginType,
    returnPath: unknown,
  ): Promise<string> {
    this.logger.debug({ message: 'Starting MitID login.', loginType });
    const safeReturnPath = validateReturnPath(returnPath);
    const transaction = await this.transactions.create(
      loginType,
      safeReturnPath,
    );

    try {
      return await this.signicat.createAuthorizationUrl({
        loginType,
        ...transaction,
      });
    } catch (error: unknown) {
      this.logger.warn({
        message: 'MitID authorization redirect creation failed.',
        loginType,
        errorType: error instanceof Error ? error.name : 'Unknown',
      });
      throw new ServiceUnavailableException(
        'MitID authentication is unavailable.',
        { cause: error },
      );
    }
  }
}
