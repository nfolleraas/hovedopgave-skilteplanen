import { useEffect, useReducer } from 'react';
import { useTranslation } from 'react-i18next';
import {
  contactPersonEditReducer,
  initialContactPersonEditState,
  isDirty,
} from '../../../features/contact-persons/contact-person-edit-state.js';
import { availabilityLabelKeys } from '../../../features/contact-persons/contact-person-labels.js';
import type { ApplicationType } from '../../../types/application.types.js';
import type {
  ContactPerson,
  ContactPersonInput,
  ContactPersonPersistence,
} from '../../../types/contact-person.types.js';
import type { ActorsPageContext } from '../../actors-page/actors-page.context.js';
import type { useContactPersons } from './useContactPersons.js';

/**
 * Keeps contact edits and summary validation in the local application draft.
 * @param caseNumber - The application receiving the contacts on submission
 * @param applicationType - The application-specific contact validation rules
 * @param actorContext - Local actors containing the saved draft contacts
 * @returns Contact editor state, summary rows and local persistence operations
 */
export function useDraftContactPersons(
  caseNumber: string,
  applicationType: ApplicationType,
  actorContext: ActorsPageContext,
): ReturnType<typeof useContactPersons> & {
  persistence: ContactPersonPersistence;
} {
  const { actors, setActors } = actorContext;
  const [state, dispatch] = useReducer(contactPersonEditReducer, {
    ...initialContactPersonEditState,
    entries: actors.flatMap((actor) =>
      actor.contactPersons.map((contact) => ({
        key: contact.uuid,
        actorId: actor.uuid,
        saved: {
          ...contact,
          actorId: actor.uuid,
          applicationId: caseNumber,
        },
      })),
    ),
  });
  const { t } = useTranslation();

  useEffect(() => {
    for (const entry of state.entries) {
      if (!actors.some((actor) => actor.uuid === entry.actorId)) {
        dispatch({ type: 'removed', key: entry.key });
      }
    }
  }, [actors, state.entries]);

  /**
   * Validates and stores a contact person in its actor's draft.
   * @param actorId - The local actor owning the contact
   * @param uuid - The local contact identity
   * @param input - Complete contact values supplied by the editor
   * @returns The contact saved in the actor's local state
   */
  function saveContact(
    actorId: string,
    uuid: string,
    input: ContactPersonInput,
  ): ContactPerson {
    const actor = actors.find((item) => item.uuid === actorId);
    if (!actor) throw new Error('The contact draft has no owning actor.');
    if (actor.role === 'Private') {
      throw new Error('Private actors cannot have a contact person.');
    }
    if (!input.name || !input.phoneNumber || !input.email) {
      throw new Error(
        'The contact editor supplied incomplete contact details.',
      );
    }
    const contact: ContactPerson = {
      uuid,
      actorId,
      applicationId: caseNumber,
      name: input.name,
      phoneNumber: input.phoneNumber,
      email: input.email,
      availability: input.availability ?? 'Day',
    };
    setActors((current) =>
      current.map((item) =>
        item.uuid === actorId
          ? {
              ...item,
              contactPersons: item.contactPersons.some(
                /**
                 * Checks whether this contact person is being edited.
                 * @param existing - A contact person already on the actor
                 * @returns Whether it has the edited contact's ID
                 */
                (existing) => existing.uuid === uuid,
              )
                ? item.contactPersons.map(
                    /**
                     * Replaces the edited contact person and keeps the others.
                     * @param existing - A contact person already on the actor
                     * @returns The saved contact or the unchanged contact
                     */
                    (existing) => (existing.uuid === uuid ? contact : existing),
                  )
                : [...item.contactPersons, contact],
            }
          : item,
      ),
    );
    return contact;
  }

  /**
   * Creates a contact locally without requesting a persisted actor ID.
   * @param applicationId - The application owning the local actor
   * @param actorId - The local actor receiving the contact
   * @param input - Validated editor values
   * @returns The new contact stored in the application draft
   */
  async function create(
    applicationId: string,
    actorId: string,
    input: ContactPersonInput,
  ): Promise<ContactPerson> {
    if (applicationId !== caseNumber) {
      throw new Error('The contact draft belongs to another application.');
    }
    return saveContact(actorId, crypto.randomUUID(), input);
  }

  /**
   * Updates an existing contact inside its local actor draft.
   * @param uuid - The local contact identifier
   * @param input - Changed contact fields
   * @returns The updated draft contact
   */
  async function update(
    uuid: string,
    input: ContactPersonInput,
  ): Promise<ContactPerson> {
    const actor = actors.find((item) =>
      item.contactPersons.some((contact) => contact.uuid === uuid),
    );
    const existing = actor?.contactPersons.find((item) => item.uuid === uuid);
    if (!actor || !existing) {
      throw new Error('The contact draft being edited no longer exists.');
    }
    return saveContact(actor.uuid, uuid, { ...existing, ...input });
  }

  /**
   * Removes a saved contact from the local application snapshot.
   * @param uuid - The local contact identifier
   * @returns A promise that resolves after removing the contact
   */
  async function remove(uuid: string): Promise<void> {
    setActors((current) =>
      current.map((actor) => ({
        ...actor,
        contactPersons: actor.contactPersons.filter(
          (contact) => contact.uuid !== uuid,
        ),
      })),
    );
  }

  /**
   * Preserves the editor contract because local contacts need no load request.
   * @returns Nothing because contacts are restored with the application draft
   */
  function retry(): void {}

  const rows = state.entries.flatMap(({ saved, actorId }) => {
    const actor = actors.find((item) => item.uuid === actorId);
    return saved && actor
      ? [
          {
            id: saved.uuid,
            name: saved.name,
            actorName: actor.name,
            availability: t(availabilityLabelKeys[saved.availability]),
            phoneNumber: saved.phoneNumber,
            email: saved.email,
          },
        ]
      : [];
  });
  const errors = [
    actors.some(
      (actor) => actor.role !== 'Private' && actor.contactPersons.length === 0,
    )
      ? t('permit.errors.actorContactRequired')
      : undefined,
    isDirty(state) ? t('permit.errors.contactUnsaved') : undefined,
  ].filter((error) => error !== undefined);

  return {
    state,
    dispatch,
    load: {
      status: 'ready',
      application: { caseNumber, type: applicationType, status: 'Draft' },
    },
    rows,
    errors,
    retry,
    persistence: { create, update, delete: remove },
  };
}
