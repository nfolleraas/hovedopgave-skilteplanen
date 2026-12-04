import { BadRequestException } from '@nestjs/common';
import { ActorRole, Availability } from '../../generated/prisma/enums.js';
import { validateActorDrafts } from './actor-draft.validation.js';

const actor = {
  uuid: 'local-actor',
  role: ActorRole.Private,
  name: 'Anna Jensen',
  email: 'anna@example.com',
  phoneNumber: '12345678',
  address: {
    street: 'Testvej',
    houseNumber: '1',
    postalCode: '5000',
    city: 'Odense',
  },
  contactPerson: {
    name: 'Bo Jensen',
    email: 'bo@example.com',
    phoneNumber: '87654321',
    availability: Availability.Day,
  },
};

it('accepts a local draft ID and valid optional contact details', /**
 * Checks that strict validation preserves the supported submission shapes.
 * @returns Nothing after validating actors with and without a contact
 */ (): void => {
  expect(() => validateActorDrafts([actor], true)).not.toThrow();
  expect(() =>
    validateActorDrafts([{ ...actor, contactPerson: undefined }], true),
  ).not.toThrow();
});

it.each(['unexpectedProperty', 'uuid', 'actor', 'application'])(
  'rejects the unknown contact-person field %s with a bad request',
  /**
   * Checks that unknown contact data cannot reach submission persistence.
   * @param field - The unexpected contact-person field supplied by the caller
   * @returns Nothing after checking the validation failure
   */
  (field): void => {
    const input = {
      ...actor,
      contactPerson: { ...actor.contactPerson, [field]: true },
    };

    expect(() => validateActorDrafts([input], true)).toThrow(
      BadRequestException,
    );
  },
);

it('continues to accept unfinished actor and contact drafts', /**
 * Checks that submission requirements are not imposed on unfinished drafts.
 * @returns Nothing after validating the incomplete snapshot
 */ (): void => {
  expect(() =>
    validateActorDrafts(
      [{ uuid: 'local-actor', contactPerson: { email: '' } }],
      false,
    ),
  ).not.toThrow();
});
