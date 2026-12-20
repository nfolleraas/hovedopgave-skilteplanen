import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

// The required database field holds a non-verifiable value until login is set up.
const unprovisionedPasswordHash = 'unprovisioned';
const duplicateEmail = {
  code: 'emailInUse',
  fields: ['email'],
  message: 'E-mailadressen er allerede i brug.',
};

@Injectable()
export class AdministratorsRepository {
  /**
   * Connects the administrator repository to the database.
   * @param prisma - The application database client
   * @returns Nothing
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Saves the administrator and audit entry in one transaction.
   * @param actorId - The authenticated administrator's identifier
   * @param data - The new administrator's name and e-mail
   * @returns The created administrator's identifier
   */
  async create(
    actorId: string,
    data: { name: string; email: string },
  ): Promise<{ uuid: string }> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.prisma.$transaction(
          /**
           * Checks the actor and e-mail before writing both records atomically.
           * @param transaction - The transaction database client
           * @returns The created administrator's identifier
           */
          async (transaction) => {
            const actor = await transaction.administrator.findUnique({
              where: { uuid: actorId },
              select: { uuid: true },
            });
            if (!actor) throw new UnauthorizedException();

            const existing = await transaction.administrator.findFirst({
              where: { email: { equals: data.email, mode: 'insensitive' } },
              select: { uuid: true },
            });
            if (existing) {
              throw new ConflictException(duplicateEmail);
            }

            const target = await transaction.administrator.create({
              data: { ...data, passwordHash: unprovisionedPasswordHash },
              select: { uuid: true },
            });
            await transaction.auditLog.create({
              data: {
                action: 'administrator.created',
                details: {
                  actorAdministratorId: actor.uuid,
                  targetAdministratorId: target.uuid,
                  name: data.name,
                  email: data.email,
                },
              },
            });

            return target;
          },
          { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
        );
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError) {
          if (error.code === 'P2034' && attempt < 2) continue;
          if (error.code === 'P2002') {
            throw new ConflictException(duplicateEmail, {
              cause: error,
            });
          }
        }
        throw error;
      }
    }
  }
}
