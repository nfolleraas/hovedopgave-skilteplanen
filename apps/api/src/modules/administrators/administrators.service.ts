import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { UpdateContactDto } from '../../common/update-contact.dto.js';
import { Prisma } from '../../generated/prisma/client.js';
import {
  type AdministratorProfile,
  AdministratorsRepository,
} from './administrators.repository.js';

@Injectable()
export class AdministratorsService {
  constructor(private readonly repository: AdministratorsRepository) {}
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
}
