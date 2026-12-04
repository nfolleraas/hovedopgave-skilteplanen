import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import type { ActorDraftDto } from './dto/actor-draft.dto.js';
import { CreateActorDto } from './dto/create-actor.dto.js';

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
    for (const [field, fields] of Object.entries({
      address: ['street', 'houseNumber', 'postalCode', 'city'],
      contactPerson: ['name', 'email', 'phoneNumber', 'availability'],
    })) {
      const nested = actor[field];
      if (
        nested !== undefined &&
        (!nested ||
          typeof nested !== 'object' ||
          Array.isArray(nested) ||
          fields.some(
            (key) =>
              nested[key] !== undefined && typeof nested[key] !== 'string',
          ))
      )
        throw new BadRequestException(
          `actors.${field} must contain text fields.`,
        );
    }
    if (!complete) continue;
    const dto = plainToInstance(CreateActorDto, {
      ...actorFields,
      applicationCaseNumber: 'draft',
    });
    if (
      validateSync(dto, {
        whitelist: true,
        forbidNonWhitelisted: true,
      }).length
    )
      throw new BadRequestException(
        'Actor or contact-person details are invalid.',
      );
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
