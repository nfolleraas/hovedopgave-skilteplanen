import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { JwtClaims } from '../jwt/jwt.types.js';
import type { Principal } from './authorization.types.js';

@Injectable()
export class AuthorizationRepository {
  /**
   * Creates the repository for current principals and resource permissions.
   * @param prisma - The application database client.
   * @returns The authorization repository.
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolves current domain permissions without trusting mutable JWT data.
   * @param claims - The verified access-token claims.
   * @returns The eligible principal or null when access has been removed.
   */
  async resolve(claims: JwtClaims): Promise<Principal | null> {
    const { actor, subject } = claims;
    if (actor === 'APPLICANT') {
      const applicant = await this.prisma.applicant.findUnique({
        where: { uuid: subject },
        select: { isActive: true },
      });
      return applicant?.isActive ? { actor, subject } : null;
    }
    if (actor === 'CASE_WORKER') {
      const worker = await this.prisma.caseWorker.findUnique({
        where: { employeeNumber: subject },
        select: { municipalityId: true, isSuperUser: true },
      });
      return worker ? { actor, subject, ...worker } : null;
    }
    const administrator = await this.prisma.administrator.findUnique({
      where: { uuid: subject },
      select: { uuid: true },
    });
    return administrator ? { actor, subject } : null;
  }

  /**
   * Checks application access within the caller's ownership or municipality.
   * @param caseNumber - The requested application identifier.
   * @param scope - The current principal's application scope.
   * @returns Whether the application is within scope.
   */
  async applicationAllowed(
    caseNumber: string,
    scope: Prisma.ApplicationWhereInput,
  ): Promise<boolean> {
    return (
      (await this.prisma.application.count({
        where: { AND: [scope, { caseNumber }] },
      })) > 0
    );
  }

  /**
   * Checks document access through its owning application.
   * @param uuid - The requested document identifier.
   * @param scope - The current principal's application scope.
   * @returns Whether the document belongs to an accessible application.
   */
  async documentAllowed(
    uuid: string,
    scope: Prisma.ApplicationWhereInput,
  ): Promise<boolean> {
    return (
      (await this.prisma.document.count({
        where: { uuid, application: scope },
      })) > 0
    );
  }

  /**
   * Checks every application and contact-person relationship before exposing a shared actor.
   * @param uuid - The requested actor identifier.
   * @param scope - The current principal's application scope.
   * @returns Whether all linked records are accessible and at least one application exists.
   */
  async actorAllowed(
    uuid: string,
    scope: Prisma.ApplicationWhereInput,
  ): Promise<boolean> {
    return (
      (await this.prisma.actor.count({
        where: {
          uuid,
          applications: { some: scope, every: scope },
          contactPersons: { every: { application: scope } },
        },
      })) > 0
    );
  }

  /**
   * Resolves a supported municipality selected by name.
   * @param name - The municipality name validated by the submission parser.
   * @returns The matching municipality or null.
   */
  municipality(name: string): Promise<{ id: number } | null> {
    return this.prisma.municipality.findFirst({
      where: { name },
      select: { id: true },
    });
  }
}
