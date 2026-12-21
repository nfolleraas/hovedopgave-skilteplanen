import { BadRequestException } from '@nestjs/common';
import { ActorRole, Availability } from '../../generated/prisma/enums.js';
import { validateActorDrafts } from './actor-draft.validation.js';

const actor = {
  uuid: 'local-actor',
  role: ActorRole.Contractor,
  cvrNumber: '12345678',
  name: 'Anna Jensen',
  email: 'anna@example.com',
  phoneNumber: '12345678',
  address: {
    street: 'Testvej',
    houseNumber: '1',
    postalCode: '5000',
    city: 'Odense',
  },
  contactPersons: [
    {
      name: 'Bo Jensen',
      email: 'bo@example.com',
      phoneNumber: '87654321',
      availability: Availability.Day,
    },
    {
      name: 'Ida Jensen',
      email: 'ida@example.com',
      phoneNumber: '87654322',
      availability: Availability.AllDay,
    },
  ],
};
const [contact] = actor.contactPersons;

it('accepts a local draft ID and valid optional contact details', /**
 * Checks that strict validation preserves the supported submission shapes.
 * @returns Nothing after validating actors with and without a contact
 */ (): void => {
  expect(() => validateActorDrafts([actor], true)).not.toThrow();
  expect(() =>
    validateActorDrafts(
      [{ ...actor, role: ActorRole.Private, contactPersons: [] }],
      true,
    ),
  ).not.toThrow();
});

it.each([false, true])(
  'rejects private actor contacts with complete=%s',
  /**
   * Checks that private contacts are rejected for drafts and submissions.
   * @param complete - Whether the snapshot is being submitted
   * @returns Nothing after asserting the role restriction
   */ (complete): void => {
    expect(() =>
      validateActorDrafts([{ ...actor, role: ActorRole.Private }], complete),
    ).toThrow('Private actors cannot have a contact person.');
  },
);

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
      contactPersons: [contact, { ...contact, [field]: true }],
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
      [{ uuid: 'local-actor', contactPersons: [{ email: '' }] }],
      false,
    ),
  ).not.toThrow();
});

it.each([
  ActorRole.Supplier,
  ActorRole.Contractor,
  ActorRole.NetworkOperator,
  ActorRole.ProjectCoordinator,
])(
  'requires a contact for submitted %s actors while allowing unfinished drafts',
  /**
   * Checks that business actors require real contacts only at submission.
   * @param role - The business actor role requiring a submitted contact
   * @returns Nothing after checking draft and submission validation
   */
  (role): void => {
    const input = {
      ...actor,
      role,
      cvrNumber: '12345678',
      contactPersons: [],
    };

    expect(() => validateActorDrafts([input], false)).not.toThrow();
    expect(() => validateActorDrafts([input], true)).toThrow(
      'A contact person is required for non-private actors.',
    );
    expect(() =>
      validateActorDrafts([{ ...input, contactPersons: [contact] }], true),
    ).not.toThrow();
  },
);

it.each([
  { name: '' },
  { name: '   ' },
  { email: 'invalid' },
  { phoneNumber: '123' },
  { availability: 'Unknown' },
])(
  'rejects invalid submitted contact details: %j',
  /**
   * Checks that nested actor contacts follow the existing contact-person rules.
   * @param fields - Invalid values overriding the valid contact fixture
   * @returns Nothing after checking the validation failure
   */
  (fields): void => {
    /**
     * Validates an actor with malformed contact details.
     * @returns Nothing when validation succeeds
     */
    function validate(): void {
      validateActorDrafts(
        [{ ...actor, contactPersons: [contact, { ...contact, ...fields }] }],
        true,
      );
    }

    expect(validate).toThrow(BadRequestException);
  },
);

it.each([{}, 'contact', [null]])(
  'rejects malformed contact person lists: %j',
  /**
   * Checks that unfinished drafts still require a list of contact objects.
   * @param contactPersons - The malformed contact person list
   * @returns Nothing after checking the validation failure
   */
  (contactPersons): void => {
    expect(() =>
      validateActorDrafts([{ uuid: 'local-actor', contactPersons }], false),
    ).toThrow(BadRequestException);
  },
);
