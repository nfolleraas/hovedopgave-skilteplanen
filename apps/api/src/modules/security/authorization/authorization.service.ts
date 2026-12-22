import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Scope,
  UnauthorizedException,
} from '@nestjs/common';
import { REQUEST } from '@nestjs/core';
import type { Prisma } from '../../../generated/prisma/client.js';
import type { AuthenticatedRequest } from '../auth-request.types.js';
import { AuthorizationRepository } from './authorization.repository.js';
import type { Principal } from './authorization.types.js';

@Injectable({ scope: Scope.REQUEST })
export class AuthorizationService {
  /**
   * Creates authorization checks bound to the current HTTP request.
   * @param request - The request containing the resolved current principal.
   * @param repository - The repository for scoped resource lookups.
   * @returns The request authorization service.
   */
  constructor(
    @Inject(REQUEST) private readonly request: AuthenticatedRequest,
    private readonly repository: AuthorizationRepository,
  ) {}

  /**
   * Requires a current database principal attached by the global guard.
   * @returns The eligible current principal.
   */
  principal(): Principal {
    if (!this.request.principal)
      throw new UnauthorizedException('Authentication required.');
    return this.request.principal;
  }

  /**
   * Restricts application queries by ownership, municipality or draft status.
   * @returns The mandatory resource scope for a domain query.
   */
  applicationScope(): Prisma.ApplicationWhereInput {
    const principal = this.principal();
    if (principal.actor === 'APPLICANT')
      return { applicantId: principal.subject };
    if (principal.actor === 'CASE_WORKER')
      return { municipalityId: principal.municipalityId };
    if (principal.actor === 'ADMINISTRATOR') return { status: 'Draft' };
    throw new ForbiddenException('Application access denied.');
  }

  /**
   * Requires the current principal to be an applicant.
   * @returns The authenticated applicant identifier.
   */
  applicantId(): string {
    const principal = this.principal();
    if (principal.actor !== 'APPLICANT')
      throw new ForbiddenException('Applicant access required.');
    return principal.subject;
  }

  /**
   * Requires access to an application before reading or changing its resources.
   * @param caseNumber - The application identifier supplied by the caller.
   * @returns A promise resolving when the application is accessible.
   */
  async requireApplication(caseNumber: string): Promise<void> {
    if (
      !(await this.repository.applicationAllowed(
        caseNumber,
        this.applicationScope(),
      ))
    ) {
      throw new NotFoundException('Application not found.');
    }
  }

  /**
   * Requires access to the owning application before document or sign-plan operations.
   * @param uuid - The document identifier supplied by the caller.
   * @returns A promise resolving when the document is accessible.
   */
  async requireDocument(uuid: string): Promise<void> {
    if (
      !(await this.repository.documentAllowed(uuid, this.applicationScope()))
    ) {
      throw new NotFoundException('Document not found.');
    }
  }

  /**
   * Requires access to every application affected by a shared actor operation.
   * @param uuid - The actor identifier supplied by the caller.
   * @returns A promise resolving when the actor and its contacts are accessible.
   */
  async requireActor(uuid: string): Promise<void> {
    if (!(await this.repository.actorAllowed(uuid, this.applicationScope()))) {
      throw new NotFoundException('Actor not found.');
    }
  }

  /**
   * Resolves the selected municipality for persisted application scoping.
   * @param name - The selected supported municipality name.
   * @returns The municipality identifier or null for an unsupported selection.
   */
  async municipalityId(name: string): Promise<number | null> {
    return (await this.repository.municipality(name))?.id ?? null;
  }
}
