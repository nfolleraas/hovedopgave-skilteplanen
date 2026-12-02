import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from '../auth-request.types.js';
import { ALLOW_ANY_AUTHENTICATED_KEY } from '../decorators/allow-any-authenticated.decorator.js';
import { ALLOW_ONBOARDING_KEY } from '../decorators/allow-onboarding.decorator.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import { AuthorizationRepository } from './authorization.repository.js';
import type { RolePolicy } from './authorization.types.js';
import { ROLE_POLICY } from './require-roles.decorator.js';

@Injectable()
export class AuthorizationGuard implements CanActivate {
  /**
   * Creates the guard that resolves current permissions after JWT authentication.
   * @param reflector - The reader for explicit route authorization policies.
   * @param repository - The repository that resolves eligible domain principals.
   * @returns The current-principal and role guard.
   */
  constructor(
    private readonly reflector: Reflector,
    private readonly repository: AuthorizationRepository,
  ) {}

  /**
   * Requires current database eligibility and explicit permission for protected routes.
   * @param context - The route and request being authorized.
   * @returns Whether the request may reach its resource checks.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets))
      return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.auth)
      throw new UnauthorizedException('Authentication required.');
    const shared = this.reflector.getAllAndOverride<boolean>(
      ALLOW_ANY_AUTHENTICATED_KEY,
      targets,
    );
    const onboarding = this.reflector.getAllAndOverride<boolean>(
      ALLOW_ONBOARDING_KEY,
      targets,
    );
    // Pending-registration validation belongs to the applicant onboarding feature.
    if (request.auth.tokenUse === 'ONBOARDING') {
      if (shared || onboarding) return true;
      throw new ForbiddenException('Registration must be completed first.');
    }
    const principal = await this.repository.resolve(request.auth);
    if (!principal) throw new UnauthorizedException('Account is unavailable.');
    request.principal = principal;
    const policy = this.reflector.getAllAndOverride<RolePolicy>(
      ROLE_POLICY,
      targets,
    );
    if (!policy) {
      if (shared) return true;
      throw new ForbiddenException(
        'No authorization policy permits this operation.',
      );
    }
    if (!policy.actors.includes(principal.actor))
      throw new ForbiddenException('Insufficient permissions.');
    if (
      policy.municipalSuperuser &&
      (principal.actor !== 'CASE_WORKER' || !principal.isSuperUser)
    ) {
      throw new ForbiddenException('Municipal superuser access required.');
    }
    return true;
  }
}
