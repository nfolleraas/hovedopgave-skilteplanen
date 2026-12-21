import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ActorRole, ApplicationType } from '../../generated/prisma/enums.js';
import { findInvalidContactPersonFields } from '../contact-persons/rules/contact-person-rules.js';
import {
  type ActorDraftDto,
  ActorDraftFieldsDto,
} from './dto/actor-draft.dto.js';

/**
 * Checks that a nested draft value is an object whose known fields are text.
 * @param value - The untrusted nested value
 * @param fields - The fields that must be strings when present
 * @returns Whether the value is an object with text-only known fields
 */
function hasTextFields(value: unknown, fields: string[]): boolean {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    fields.every(
      /**
       * Checks that one known field is absent or text.
       * @param key - The field name to check
       * @returns Whether the field is absent or a string
       */
      (key) => {
        const field = (value as Record<string, unknown>)[key];
        return field === undefined || typeof field === 'string';
      },
    )
  );
}

/**
 * Validates incomplete draft structure or complete actor/contact data using actor-owned rules.
 * @param value - Untrusted actor drafts
 * @param complete - Whether submission validation is required
 * @returns Nothing when all actor drafts satisfy the selected validation level
 */
export function validateActorDrafts(
  value: unknown,
  complete: boolean,
): asserts value is ActorDraftDto[] {
  if (!Array.isArray(value))
    throw new BadRequestException('actors must be an array.');
  const keys = new Set<string>();
  const identities = new Set<string>();
  for (const actor of value) {
    if (
      !actor ||
      typeof actor !== 'object' ||
      Array.isArray(actor) ||
      typeof actor.uuid !== 'string' ||
      !actor.uuid.trim() ||
      keys.has(actor.uuid)
    )
      throw new BadRequestException('Each actor must have a unique draft ID.');
    const { uuid, ...actorFields } = actor;
    keys.add(uuid);
    if (actor.contactPersons !== undefined) {
      if (!Array.isArray(actor.contactPersons))
        throw new BadRequestException(
          'actors.contactPersons must be an array.',
        );
      if (actor.role === ActorRole.Private && actor.contactPersons.length)
        throw new BadRequestException(
          'Private actors cannot have a contact person.',
        );
    }
    for (const field of [
      'role',
      'name',
      'phoneNumber',
      'email',
      'cvrNumber',
      'department',
    ]) {
      if (actor[field] !== undefined && typeof actor[field] !== 'string')
        throw new BadRequestException(`actors.${field} must be a string.`);
    }
    for (const [field, nested, fields] of [
      [
        'address',
        actor.address,
        ['street', 'houseNumber', 'postalCode', 'city'],
      ],
      ...(actor.contactPersons ?? []).map(
        /**
         * Pairs a contact person with the text fields it may contain.
         * @param contact - The unvalidated contact person
         * @returns The field name, contact value and allowed text fields
         */
        (contact: unknown) => [
          'contactPersons',
          contact,
          ['name', 'email', 'phoneNumber', 'availability'],
        ],
      ),
    ] as [string, unknown, string[]][]) {
      if (nested !== undefined && !hasTextFields(nested, fields))
        throw new BadRequestException(
          `actors.${field} must contain text fields.`,
        );
    }
    if (!complete) continue;
    const dto = plainToInstance(ActorDraftFieldsDto, {
      ...actorFields,
      applicationCaseNumber: 'draft',
    });
    if (
      validateSync(dto, {
        whitelist: true,
        forbidNonWhitelisted: true,
      }).length ||
      dto.contactPersons?.some(
        /**
         * Checks a complete contact person against road permit rules.
         * @param contact - The contact person to check
         * @returns Whether the contact person has invalid fields
         */
        (contact) =>
          findInvalidContactPersonFields(ApplicationType.RoadUsePermit, contact)
            .length,
      )
    )
      throw new BadRequestException(
        'Actor or contact-person details are invalid.',
      );
    if (dto.role !== ActorRole.Private && !dto.contactPersons?.length) {
      throw new BadRequestException(
        'A contact person is required for non-private actors.',
      );
    }
    const identity =
      dto.role !== 'Private' && dto.cvrNumber?.trim()
        ? `cvr:${dto.cvrNumber.trim()}`
        : `email:${dto.email.trim().toLowerCase()}`;
    if (identities.has(identity))
      throw new BadRequestException(
        'An actor identity appears more than once.',
      );
    identities.add(identity);
  }
}
