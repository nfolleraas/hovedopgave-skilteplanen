import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { VerifiedKeycloakIdentity } from './municipality.types.js';

@Injectable()
export class MunicipalityAuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Records a successful municipal login with its verified provider identity.
   * @param employeeNumber - The authenticated case worker employee number.
   * @param identity - The verified Keycloak identity used for the login.
   * @returns A promise resolving after the audit event is stored.
   */
  async recordLoginSuccess(
    employeeNumber: string,
    identity: VerifiedKeycloakIdentity,
  ): Promise<void> {
    await this.prisma.authAuditEvent.create({
      data: {
        eventType: 'LOGIN_SUCCESS',
        actor: 'CASE_WORKER',
        principalId: employeeNumber,
        provider: 'KEYCLOAK',
        success: true,
        metadata: {
          loginType: 'MUNICIPALITY',
          providerSubject: identity.subject,
          municipalityClaim: identity.municipalityClaim,
        },
      },
    });
  }
}
