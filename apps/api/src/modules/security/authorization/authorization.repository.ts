import { Injectable } from '@nestjs/common';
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

}
