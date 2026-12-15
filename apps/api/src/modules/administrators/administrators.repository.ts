import { Injectable } from '@nestjs/common';
import type { UpdateContactDto } from '../../common/update-contact.dto.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const profileFields = {
  uuid: true,
  name: true,
  email: true,
} satisfies Prisma.AdministratorSelect;
export type AdministratorProfile = Prisma.AdministratorGetPayload<{
  select: typeof profileFields;
}>;

@Injectable()
export class AdministratorsRepository {
  constructor(private readonly prisma: PrismaService) {}
  /**
   * Loads public account fields for one administrator.
   * @param uuid - Signed-in administrator identifier.
   * @returns The profile if the administrator exists.
   */
  findProfile(uuid: string): Promise<AdministratorProfile | null> {
    return this.prisma.administrator.findUnique({
      where: { uuid },
      select: profileFields,
    });
  }
  /**
   * Updates only the administrator's editable fields.
   * @param uuid - Signed-in administrator identifier.
   * @param data - Validated contact fields.
   * @returns The saved profile.
   */
  updateProfile(
    uuid: string,
    data: UpdateContactDto,
  ): Promise<AdministratorProfile> {
    return this.prisma.administrator.update({
      where: { uuid },
      data: { name: data.name, email: data.email },
      select: profileFields,
    });
  }
}
