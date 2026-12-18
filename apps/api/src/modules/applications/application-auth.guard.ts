import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { getDevelopmentApplicantId } from '../../common/development-applicant.js';
import type { ApplicationReader } from './application-reader.js';

/**
 * Provides a temporary identity check until the login branch is integrated.
 * TODO(auth): Replace this placeholder with the login branch's shared auth
 * guard and adapt ApplicationReader to its authenticated identity contract.
 * The development profile fallback is never enabled outside development.
 */
@Injectable()
export class ApplicationAuthGuard implements CanActivate {
  /**
   * Requires a server identity or supplies the development applicant profile.
   * @param context - The current HTTP execution context
   * @returns Whether the authenticated request may reach its endpoint
   */
  canActivate(context: ExecutionContext): boolean {
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: ApplicationReader }>();
    const applicantId = getDevelopmentApplicantId();
    if (!request.user && applicantId) request.user = { applicantId };
    const user = request.user;
    if (
      !user ||
      !(
        (typeof user.applicantId === 'string' && user.applicantId.trim()) ||
        (typeof user.employeeNumber === 'string' && user.employeeNumber.trim())
      )
    ) {
      throw new UnauthorizedException('Log ind for at se ansøgninger.');
    }
    return true;
  }
}
