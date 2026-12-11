import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import { AdministratorsRepository } from './administrators.repository.js';
import type { CreateAdministratorDto } from './dto/create-administrator.dto.js';

const saveError = 'Kunne ikke gemme administratoren. Se loggen for fejl.';

@Injectable()
export class AdministratorsService {
  private readonly logger = new Logger(AdministratorsService.name);

  /**
   * Connects administrator creation to its persistence layer.
   * @param repository - The administrator repository
   * @returns Nothing
   */
  constructor(private readonly repository: AdministratorsRepository) {}

  /**
   * Creates the administrator with an audit entry.
   * @param actorId - The authenticated administrator's identifier
   * @param dto - The new administrator details
   * @returns The created administrator's identifier
   */
  async create(
    actorId: string,
    dto: CreateAdministratorDto,
  ): Promise<{ uuid: string }> {
    try {
      return await this.repository.create(actorId, {
        name: dto.name,
        email: dto.email.toLowerCase(),
      });
    } catch (error) {
      if (
        error instanceof UnauthorizedException ||
        error instanceof ConflictException
      ) {
        throw error;
      }

      this.logger.error({
        action: 'administrator.create_failed',
        actorAdministratorId: actorId,
        errorType: error instanceof Error ? error.name : 'UnknownError',
        errorCode:
          error instanceof Prisma.PrismaClientKnownRequestError
            ? error.code
            : undefined,
      });
      throw new InternalServerErrorException(saveError, { cause: error });
    }
  }
}
