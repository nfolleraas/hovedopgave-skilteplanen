import { Injectable } from '@nestjs/common';
import type {
  CaseWorker,
  MunicipalityAuthProvider,
} from '../../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { VerifiedKeycloakIdentity } from './municipality.types.js';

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
   * Finds a case-worker identity link matching the verified provider claims.
   * @param identity - The verified subject, issuer, and municipality claim.
   * @returns The linked case worker and provider municipality, or null when absent.
   */
  findLinkedIdentity(
    identity: VerifiedKeycloakIdentity,
  ): Promise<LinkedCaseWorkerIdentity | null> {
    return this.prisma.caseWorkerExternalIdentity.findFirst({
      where: {
        subject: identity.subject,
        municipalityProvider: {
          provider: 'KEYCLOAK',
          issuer: identity.issuer,
          municipalityClaim: identity.municipalityClaim,
        },
      },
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
}
