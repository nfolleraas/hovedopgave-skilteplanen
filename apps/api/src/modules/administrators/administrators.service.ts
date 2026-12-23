import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { UpdateContactDto } from '../../common/update-contact.dto.js';
import { Prisma } from '../../generated/prisma/client.js';
import {
  type AdministratorProfile,
  AdministratorsRepository,
} from './administrators.repository.js';
import type { CreateAdministratorDto } from './dto/create-administrator.dto.js';

const saveError = 'Kunne ikke gemme administratoren. Se loggen for fejl.';

@Injectable()
export class AdministratorsService {
  private readonly logger = new Logger(AdministratorsService.name);

  /**
   * Connects administrator operations to its persistence layer.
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

  /**
   * Loads the signed-in administrator's contact details.
   * @param uuid - Administrator identifier.
   * @returns The current administrator profile.
   */
  async getProfile(uuid: string): Promise<AdministratorProfile> {
    const profile = await this.repository.findProfile(uuid);
    if (!profile) throw new NotFoundException();
    return profile;
  }
  /**
   * Saves contact details using the login email format.
   * @param uuid - Administrator identifier.
   * @param input - Validated contact changes.
   * @returns The saved administrator profile.
   */
  async updateProfile(
    uuid: string,
    input: UpdateContactDto,
  ): Promise<AdministratorProfile> {
    if (input.name === undefined && input.email === undefined)
      throw new BadRequestException('No profile fields supplied');
    try {
      return await this.repository.updateProfile(uuid, {
        name: input.name?.trim().normalize('NFC'),
        email: input.email?.toLowerCase(),
      });
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002')
          throw new ConflictException('Email already in use');
        if (error.code === 'P2025') throw new NotFoundException();
      }
      throw error;
    }
  }

  /**
   * Retrieves the administrator view of municipalities.
   * @returns The dashboard rows ordered by name.
   */
  municipalities(): ReturnType<AdministratorsRepository['municipalities']> {
    return this.repository.municipalities();
  }

  /**
   * Retrieves the administrator view of case workers.
   * @returns The dashboard rows ordered by name.
   */
  caseWorkers(): ReturnType<AdministratorsRepository['caseWorkers']> {
    return this.repository.caseWorkers();
  }

  /**
   * Retrieves the administrator view of administrators.
   * @returns The dashboard rows ordered by name.
   */
  administrators(): ReturnType<AdministratorsRepository['administrators']> {
    return this.repository.administrators();
  }
}
