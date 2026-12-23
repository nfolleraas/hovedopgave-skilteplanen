import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { CurrentAuthSession } from './auth.types.js';
import type { Principal } from './authorization/authorization.types.js';
import type { JwtClaims } from './jwt/jwt.types.js';
import { MitidApplicantRepository } from './mitid/mitid-applicant.repository.js';
import { RefreshTokenService } from './refresh-token/refresh-token.service.js';
import type {
  RefreshSessionTokens,
  RefreshTokenPrincipal,
} from './refresh-token/refresh-token.types.js';

@Injectable()
export class AuthService {
  /**
   * Creates the authentication application service.
   * @param refreshTokenService - The service managing refresh-token sessions.
   * @param applicants - Repository for verified MitID registrations.
   */
  constructor(
    private readonly refreshTokenService: RefreshTokenService,
    private readonly applicants: MitidApplicantRepository,
  ) {}

  /**
   * Returns the stable authentication state represented by validated claims.
   * @param claims - The claims attached by the authentication guard.
   * @param principal - The current account resolved by the authorization guard.
   * @returns The current principal and token purpose.
   */
  async me(
    claims: JwtClaims,
    principal?: Principal,
  ): Promise<CurrentAuthSession> {
    if (claims.actor === 'CASE_WORKER') {
      if (
        principal?.actor !== 'CASE_WORKER' ||
        principal.subject !== claims.subject ||
        claims.tokenUse !== 'ACCESS'
      ) {
        throw new UnauthorizedException('Caseworker session is unavailable.');
      }
      return {
        subject: principal.subject,
        actor: principal.actor,
        tokenUse: claims.tokenUse,
        municipalityId: principal.municipalityId,
      };
    }

    let cvrNumber: string | null = null;
    if (
      claims.tokenUse === 'ONBOARDING' &&
      claims.applicantType === 'Business'
    ) {
      cvrNumber = claims.pendingRegistrationId
        ? await this.applicants.findPendingBusinessCvr(
            claims.pendingRegistrationId,
          )
        : null;
      if (!cvrNumber) {
        throw new UnauthorizedException('Registration is unavailable.');
      }
    }
    return {
      ...(cvrNumber && { cvrNumber }),
      subject: claims.subject,
      actor: claims.actor,
      tokenUse: claims.tokenUse,
      ...(claims.applicantType && { applicantType: claims.applicantType }),
    };
  }

  /**
   * Revokes the current refresh token when one is present.
   * @param refreshToken - The opaque refresh token from the request cookie.
   * @returns A promise resolving after the supplied refresh token is revoked.
   */
  async logout(refreshToken: string | undefined): Promise<void> {
    if (refreshToken) {
      await this.refreshTokenService.revoke(refreshToken);
    }
  }

  /**
   * Rotates a refresh token and issues replacement session tokens.
   * @param refreshToken - The opaque refresh token from the request cookie.
   * @returns The replacement access and refresh tokens.
   * @throws UnauthorizedException when the cookie is missing.
   */
  refresh(refreshToken: string | undefined): Promise<RefreshSessionTokens> {
    if (!refreshToken) {
      throw new UnauthorizedException('Invalid refresh token.');
    }

    return this.refreshTokenService.rotate(refreshToken);
  }

  /**
   * Revokes all refresh tokens belonging to one access-token principal.
   * @param principal - The authenticated principal.
   * @returns The number of revoked sessions.
   */
  logoutAll(principal: RefreshTokenPrincipal): Promise<number> {
    return this.refreshTokenService.revokeAll(principal);
  }
}
