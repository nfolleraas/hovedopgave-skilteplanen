import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import type {
  ApplicationType,
  Availability,
} from '../../generated/prisma/enums.js';
import { ActorRole } from '../../generated/prisma/enums.js';
import { AuthorizationService } from '../security/authorization/authorization.service.js';
import {
  type ContactPersonApplication,
  ContactPersonsRepository,
} from './contact-persons.repository.js';
import {
  ContactPersonFieldsDto,
  CreateContactPersonDto,
} from './dto/create-contact-person.dto.js';
import { UpdateContactPersonDto } from './dto/update-contact-person.dto.js';
import {
  type ContactPersonResponse,
  toContactPersonResponse,
} from './mappers/contact-person.mapper.js';
import {
  type ContactPersonRuleInput,
  canDeleteContactPerson,
  canEditContactPersons,
  defaultAvailability,
  findInvalidContactPersonFields,
  getContactPersonFieldSet,
  trimContactPersonText,
} from './rules/contact-person-rules.js';

export interface ApplicationContactPersons {
  application: ContactPersonApplication;
  contactPersons: ContactPersonResponse[];
}

@Injectable()
export class ContactPersonsService {
  constructor(
    private readonly contactPersons: ContactPersonsRepository,
    private readonly authorization: AuthorizationService,
  ) {}

  /**
   * Lists contact persons on an accessible application.
   * @param applicationId - The application identifier.
   * @returns The application and its contact persons.
   */
  async findByApplication(
    applicationId: string,
  ): Promise<ApplicationContactPersons> {
    const application = await this.getApplication(applicationId);
    const contactPersons =
      await this.contactPersons.getAllByApplication(applicationId);

    return {
      application,
      contactPersons: contactPersons.map(toContactPersonResponse),
    };
  }

  /**
   * Loads an accessible contact person.
   * @param id - The contact-person identifier.
   * @returns The contact person.
   */
  async findOne(id: string): Promise<ContactPersonResponse> {
    return toContactPersonResponse(await this.getContactPerson(id));
  }

  /**
   * Creates a contact person for an accessible actor and application (UC-031).
   * @param dto - The validated contact-person details.
   * @returns The created contact person.
   */
  async create(dto: CreateContactPersonDto): Promise<ContactPersonResponse> {
    const application = await this.getApplication(dto.applicationId);
    this.assertEditable(application);
    await this.assertActorOnApplication(dto.actorId, application.caseNumber);
    this.assertNoUnusedFields(application.type, dto);

    const fields = trimContactPersonText(dto);
    const input = this.withResolvedAvailability(application.type, fields);
    this.assertValid(application.type, input);
    await this.assertNotDuplicate({
      applicationId: application.caseNumber,
      phoneNumber: fields.phoneNumber,
      email: fields.email,
    });

    const created = await this.contactPersons.add({
      application: { connect: { caseNumber: application.caseNumber } },
      actor: { connect: { uuid: dto.actorId } },
      name: fields.name,
      phoneNumber: fields.phoneNumber,
      email: fields.email,
      // assertValid has already checked that a value is present.
      availability: input.availability as Availability,
    });
    return toContactPersonResponse(created);
  }

  /**
   * Updates an accessible contact person's details (UC-033).
   * @param id - The contact-person identifier.
   * @param dto - The validated changes.
   * @returns The updated contact person.
   */
  async update(
    id: string,
    dto: UpdateContactPersonDto,
  ): Promise<ContactPersonResponse> {
    const existing = await this.getContactPerson(id);
    const { application } = existing;
    this.assertEditable(application);
    this.assertNoUnusedFields(application.type, dto);

    const changes = trimContactPersonText(stripUndefined(dto));
    const merged = this.withResolvedAvailability(application.type, {
      name: existing.name,
      availability: existing.availability,
      phoneNumber: existing.phoneNumber,
      email: existing.email,
      ...changes,
    });
    this.assertValid(application.type, merged);
    await this.assertNotDuplicate(
      {
        applicationId: existing.applicationId,
        phoneNumber: merged.phoneNumber as string,
        email: merged.email as string,
      },
      id,
    );

    const updated = await this.contactPersons.update(id, {
      name: changes.name,
      // assertValid has already checked that a value is present.
      availability: merged.availability as Availability,
      phoneNumber: changes.phoneNumber,
      email: changes.email,
    });

    return toContactPersonResponse(updated);
  }

  /**
   * Deletes an accessible contact person from its application (UC-032).
   * @param id - The contact-person identifier.
   * @returns A promise resolving when deletion completes.
   */
  async remove(id: string): Promise<void> {
    const contactPerson = await this.getContactPerson(id);
    this.assertEditable(contactPerson.application);

    const count = await this.contactPersons.countByApplication(
      contactPerson.applicationId,
    );
    if (!canDeleteContactPerson(count)) {
      throw new BadRequestException({
        code: 'LAST_CONTACT_PERSON',
        message: 'An application must have at least one contact person.',
      });
    }

    // TODO(UC-032 F4): log a failed delete once a log service exists. For
    // now the error reaches the client, which shows UC-032's error message.
    await this.contactPersons.delete(id);
    // TODO(UC-032 postcondition): log the deletion once a log service exists.
  }

  /**
   * Rejects reused contact phone numbers or emails on the application.
   * @param fields - The application and contact identity fields.
   * @param excludeUuid - The optional contact excluded during an update.
   * @returns A promise resolving when no duplicate exists.
   */
  private async assertNotDuplicate(
    fields: Parameters<ContactPersonsRepository['findDuplicate']>[0],
    excludeUuid?: string,
  ): Promise<void> {
    const duplicate = await this.contactPersons.findDuplicate(
      fields,
      excludeUuid,
    );
    if (duplicate) {
      throw new ConflictException({
        code: 'CONTACT_PERSON_DUPLICATE',
        message:
          'Another contact person on this application already uses this ' +
          'phone number or email.',
      });
    }
  }

  /**
   * Requires an accessible actor linked to the application (UC-040 step 7).
   * @param actorId - The actor identifier.
   * @param caseNumber - The application identifier.
   * @returns A promise resolving when the actor is accessible and linked.
   */
  private async assertActorOnApplication(
    actorId: string,
    caseNumber: string,
  ): Promise<void> {
    const actor = await this.contactPersons.getActorOnApplication(
      actorId,
      caseNumber,
    );
    if (!actor) {
      throw new NotFoundException({
        code: 'ACTOR_NOT_FOUND',
        message: `Actor ${actorId} is not on application ${caseNumber}.`,
      });
    }
    await this.authorization.requireActor(actorId);
    if (actor.role === ActorRole.Private) {
      throw new BadRequestException(
        'Private actors cannot have a contact person.',
      );
    }
  }

  /**
   * Loads an application and requires access before returning it.
   * @param applicationId - The application identifier.
   * @returns The accessible application.
   */
  private async getApplication(
    applicationId: string,
  ): Promise<ContactPersonApplication> {
    try {
      const application =
        await this.contactPersons.getApplication(applicationId);
      await this.authorization.requireApplication(applicationId);
      return application;
    } catch (error) {
      if (isRecordNotFound(error)) {
        throw new NotFoundException({
          code: 'APPLICATION_NOT_FOUND',
          message: `Application ${applicationId} was not found.`,
        });
      }
      throw error;
    }
  }

  /**
   * Loads a contact person and requires access to its application.
   * @param id - The contact-person identifier.
   * @returns The accessible contact person.
   */
  private async getContactPerson(id: string) {
    try {
      const contactPerson = await this.contactPersons.getById(id);
      await this.authorization.requireApplication(contactPerson.applicationId);
      return contactPerson;
    } catch (error) {
      if (isRecordNotFound(error)) {
        throw new NotFoundException({
          code: 'CONTACT_PERSON_NOT_FOUND',
          message: `Contact person ${id} was not found.`,
        });
      }
      throw error;
    }
  }

  /**
   * Requires an application status that permits contact changes.
   * @param application - The contact person's application.
   * @returns Nothing when the application is editable.
   */
  private assertEditable(application: ContactPersonApplication): void {
    if (!canEditContactPersons(application.status)) {
      throw new ConflictException({
        code: 'APPLICATION_NOT_EDITABLE',
        message:
          'Contact persons can only be changed while the application is a ' +
          'draft or requires changes.',
      });
    }
  }

  /**
   * Rejects a chosen availability when the application type uses Day.
   * @param type - The application type.
   * @param fields - The submitted contact fields.
   * @returns Nothing when no unused fields are submitted.
   */
  private assertNoUnusedFields(
    type: ApplicationType,
    fields: Partial<ContactPersonFieldsDto>,
  ): void {
    const fieldSet = getContactPersonFieldSet(type);
    if (!fieldSet.availability && fields.availability != null) {
      throw new BadRequestException({
        code: 'CONTACT_PERSON_FIELDS_NOT_ALLOWED',
        message: `Fields not used for ${type}: availability.`,
        invalidFields: ['availability'],
      });
    }
  }

  /**
   * Rejects missing or invalid contact details.
   * @param type - The application type.
   * @param input - The contact fields to validate.
   * @returns Nothing when the contact fields are valid.
   */
  private assertValid(
    type: ApplicationType,
    input: ContactPersonRuleInput,
  ): void {
    const invalidFields = findInvalidContactPersonFields(type, input);
    if (invalidFields.length > 0) {
      throw new BadRequestException({
        code: 'CONTACT_PERSON_INVALID',
        message:
          'Missing or invalid contact person fields: ' +
          `${invalidFields.join(', ')}.`,
        invalidFields,
      });
    }
  }

  /**
   * Sets availability to Day when the applicant cannot choose one.
   * @param type - The application type.
   * @param input - The contact fields to normalize.
   * @returns The contact fields with resolved availability.
   */
  private withResolvedAvailability(
    type: ApplicationType,
    input: ContactPersonRuleInput,
  ): ContactPersonRuleInput {
    const fieldSet = getContactPersonFieldSet(type);
    return fieldSet.availability
      ? input
      : { ...input, availability: defaultAvailability };
  }
}

/**
 * Identifies Prisma's error for a missing record.
 * @param error - The caught error.
 * @returns Whether Prisma reported a missing record.
 */
function isRecordNotFound(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2025'
  );
}

/**
 * Removes omitted properties before merging contact changes.
 * @param value - The submitted contact changes.
 * @returns The defined contact changes.
 */
function stripUndefined<T extends object>(value: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => entry !== undefined),
  ) as Partial<T>;
}
