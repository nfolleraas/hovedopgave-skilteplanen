import { Injectable } from '@nestjs/common';
import type {
  CaseWorker,
  MunicipalityAuthProvider,
} from '../../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  MunicipalityLoginChoice,
  MunicipalityLoginRealm,
  VerifiedKeycloakIdentity,
} from './municipality.types.js';

export type LinkedCaseWorkerIdentity = {
  caseWorker: Pick<CaseWorker, 'employeeNumber' | 'municipalityId'>;
  municipalityProvider: Pick<MunicipalityAuthProvider, 'municipalityId'>;
};

@Injectable()
export class MunicipalityCaseWorkerRepository {
  /**
   * Creates the repository for case-worker external identity links.
   * @param prisma - The application database client.
   * @returns The case-worker identity repository.
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Reads Keycloak bindings in selector order, optionally for one municipality.
   * @param municipalityId - The selected municipality, or undefined for all.
   * @returns Stored realm bindings with public municipality details.
   */
  loginRealms(
    municipalityId?: number,
  ): Promise<
    (MunicipalityLoginRealm & { municipality: MunicipalityLoginChoice })[]
  > {
    return this.prisma.municipalityAuthProvider.findMany({
      where: {
        provider: 'KEYCLOAK',
        ...(municipalityId === undefined
          ? {}
          : { municipalityId, municipalityClaim: String(municipalityId) }),
      },
      select: {
        municipalityId: true,
        issuer: true,
        municipalityClaim: true,
        municipality: { select: { id: true, name: true } },
      },
      orderBy: { municipality: { name: 'asc' } },
    });
  }

  /**
   * Finds a case-worker identity link matching the verified provider claims.
   * @param identity - The verified subject, issuer, and municipality claim.
   * @returns The linked case worker and provider municipality, or null when absent.
   */
  findLinkedIdentity(
    identity: VerifiedKeycloakIdentity,
  ): Promise<LinkedCaseWorkerIdentity | null> {
    return this.prisma.caseWorkerExternalIdentity.findFirst({
      where: identityFilter(identity),
      select: {
        caseWorker: {
          select: { employeeNumber: true, municipalityId: true },
        },
        municipalityProvider: {
          select: { municipalityId: true },
        },
      },
    });
  }

  /**
   * Copies verified contact fields while serializing municipal email changes.
   * @param worker - The case worker authorized by the identity link.
   * @param identity - Verified claims for this login.
   * @returns Whether the link is still valid and the email is available.
   */
  syncProfile(
    worker: LinkedCaseWorkerIdentity['caseWorker'],
    identity: VerifiedKeycloakIdentity,
  ): Promise<boolean> {
    const { municipalityId, employeeNumber } = worker;
    const { name, email } = identity;
    return this.prisma.$transaction(
      /**
       * Rechecks the link and prevents conflicting writes during login.
       * @param tx - Active database transaction.
       * @returns Whether the profile is synchronized.
       */
      async (tx) => {
        await tx.$executeRaw`SELECT id FROM "Municipality" WHERE id = ${municipalityId} FOR NO KEY UPDATE`;
        const duplicate = await tx.caseWorker.findFirst({
          where: {
            municipalityId,
            employeeNumber: { not: employeeNumber },
            email: { equals: email, mode: 'insensitive' },
          },
          select: { employeeNumber: true },
        });
        if (duplicate) return false;
        const result = await tx.caseWorker.updateMany({
          where: {
            employeeNumber,
            municipalityId,
            externalIdentities: {
              some: identityFilter(identity, municipalityId),
            },
          },
          data: { name, email },
        });
        return result.count === 1;
      },
    );
  }
}

/**
 * Matches an external account by its provider and immutable subject.
 * @param identity - Verified claims for the selected realm.
 * @param municipalityId - Current local municipality when synchronizing.
 * @returns The identity link filter used for reads and updates.
 */
function identityFilter(
  identity: VerifiedKeycloakIdentity,
  municipalityId?: number,
) {
  return {
    subject: identity.subject,
    municipalityProvider: {
      provider: 'KEYCLOAK' as const,
      issuer: identity.issuer,
      municipalityClaim: identity.municipalityClaim,
      ...(municipalityId === undefined ? {} : { municipalityId }),
    },
  };
}
