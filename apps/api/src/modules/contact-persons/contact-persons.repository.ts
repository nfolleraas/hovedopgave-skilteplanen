import { Injectable } from '@nestjs/common';
import {
  type Actor,
  Application,
  ContactPerson,
  Prisma,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type ContactPersonWithApplication = ContactPerson & {
  application: Application;
};

export type ContactPersonApplication = Pick<
  Application,
  'caseNumber' | 'type' | 'status'
>;

@Injectable()
export class ContactPersonsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async add(
    contactPerson: Prisma.ContactPersonCreateInput,
  ): Promise<ContactPerson> {
    return await this.prisma.contactPerson.create({ data: contactPerson });
  }

  async getAllByApplication(applicationId: string): Promise<ContactPerson[]> {
    return await this.prisma.contactPerson.findMany({
      where: { applicationId },
      orderBy: { uuid: 'asc' },
    });
  }

  async getById(uuid: string): Promise<ContactPersonWithApplication> {
    return await this.prisma.contactPerson.findUniqueOrThrow({
      where: { uuid },
      include: { application: true },
    });
  }

  /**
   * Another contact person on the same application with the same phone
   * number or email, if one exists. `excludeUuid` skips the contact person
   * being edited.
   */
  async findDuplicate(
    fields: Pick<ContactPerson, 'applicationId' | 'phoneNumber' | 'email'>,
    excludeUuid?: string,
  ): Promise<ContactPerson | null> {
    return await this.prisma.contactPerson.findFirst({
      where: {
        applicationId: fields.applicationId,
        OR: [{ phoneNumber: fields.phoneNumber }, { email: fields.email }],
        ...(excludeUuid ? { uuid: { not: excludeUuid } } : {}),
      },
    });
  }

  async countByApplication(applicationId: string): Promise<number> {
    return await this.prisma.contactPerson.count({ where: { applicationId } });
  }

  async update(
    uuid: string,
    updatedContactPerson: Prisma.ContactPersonUpdateInput,
  ): Promise<ContactPerson> {
    return await this.prisma.contactPerson.update({
      where: { uuid },
      data: updatedContactPerson,
    });
  }

  async delete(uuid: string): Promise<ContactPerson> {
    return await this.prisma.contactPerson.delete({ where: { uuid } });
  }

  async getApplication(caseNumber: string): Promise<ContactPersonApplication> {
    return await this.prisma.application.findUniqueOrThrow({
      where: { caseNumber },
      select: { caseNumber: true, type: true, status: true },
    });
  }

  /**
   * Loads the actor role while checking its application membership.
   * @param actorId - The actor receiving the contact
   * @param caseNumber - The application owning the contact
   * @returns The linked actor identity and role, or null
   */
  async getActorOnApplication(
    actorId: string,
    caseNumber: string,
  ): Promise<Pick<Actor, 'uuid' | 'role'> | null> {
    return await this.prisma.actor.findFirst({
      where: { uuid: actorId, applications: { some: { caseNumber } } },
      select: { uuid: true, role: true },
    });
  }
}
