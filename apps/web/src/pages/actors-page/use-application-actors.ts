import { AxiosError, AxiosHeaders } from 'axios';
import { useState } from 'react';
import type { ApplicationActorDraft } from '../application-page/create-road-permit/RoadPermitApplication.types';
import type { ActorSubmission, SavedActor } from './actor.types';
import type { ActorsPageContext } from './actors-page.context';

/**
 * Restores a draft actor into the existing editor's display shape.
 * @param actor - Saved frontend actor and contact values
 * @returns Display values with local editing identifiers
 */
function displayActor(actor: ApplicationActorDraft): SavedActor {
  return {
    ...actor,
    name: actor.name ?? '',
    email: actor.email ?? '',
    phoneNumber: actor.phoneNumber ?? '',
    cvrNumber: actor.cvrNumber ?? null,
    department: actor.department ?? null,
    address: {
      street: actor.address?.street ?? '',
      houseNumber: actor.address?.houseNumber ?? '',
      postalCode: actor.address?.postalCode ?? '',
      city: actor.address?.city ?? '',
      uuid: actor.uuid,
    },
    contactPersons: actor.contactPerson
      ? [
          {
            ...actor.contactPerson,
            uuid: actor.uuid,
            availability: actor.contactPerson.availability ?? 'AllDay',
          },
        ]
      : [],
  };
}

/**
 * Edits actors locally until the application is saved or submitted.
 * @param initial - Restored actor drafts
 * @returns Local actor state and editor actions
 */
export function useApplicationActors(
  initial: ApplicationActorDraft[] = [],
): ActorsPageContext {
  const [actors, setActors] = useState<SavedActor[]>(() =>
    initial.map(displayActor),
  );

  /**
   * Saves draft values while retaining contacts and rejecting duplicate identities.
   * @param uuid - The local editing identifier
   * @param values - Validated editor values
   * @returns A promise that resolves after updating local state
   */
  async function save(uuid: string, values: ActorSubmission): Promise<void> {
    const field = values.cvrNumber?.trim() ? 'cvrNumber' : 'email';
    if (
      actors.some(
        (actor) =>
          actor.uuid !== uuid &&
          (field === 'cvrNumber'
            ? actor.cvrNumber === values.cvrNumber
            : !actor.cvrNumber &&
              actor.email.trim().toLowerCase() ===
                values.email.trim().toLowerCase()),
      )
    ) {
      throw new AxiosError('Duplicate actor', undefined, undefined, undefined, {
        status: 409,
        statusText: 'Conflict',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {
          field,
          message:
            field === 'cvrNumber'
              ? 'En aktør med dette CVR-nummer findes allerede på ansøgningen.'
              : 'En aktør med denne e-mailadresse findes allerede på ansøgningen.',
        },
      });
    }
    const existing = actors.find((actor) => actor.uuid === uuid);
    const actor = displayActor({
      ...values,
      uuid,
      contactPerson: values.contactPerson ?? existing?.contactPersons[0],
    });
    setActors((current) =>
      existing
        ? current.map((item) => (item.uuid === uuid ? actor : item))
        : [...current, actor],
    );
  }

  /**
   * Adds an actor without calling the actor API.
   * @param values - Validated editor values
   * @returns A promise that resolves after adding the actor draft
   */
  async function createActor(values: ActorSubmission): Promise<void> {
    await save(crypto.randomUUID(), values);
  }

  /**
   * Removes an actor only from the frontend draft.
   * @param uuid - The local actor identifier
   * @returns A promise that resolves after removal
   */
  async function deleteActor(uuid: string): Promise<void> {
    setActors((current) => current.filter((actor) => actor.uuid !== uuid));
  }

  /**
   * Keeps the existing editor contract without issuing a load request.
   * @returns Nothing because draft actors have already been restored
   */
  function retry(): void {}

  return {
    actors,
    setActors,
    deleteActor,
    isLoading,
    loadFailed,
    retry: () => setAttempt((current) => current + 1),
    createActor: async (values) => {
      const saved = await createActor(caseNumber, values);
      setActors((current) => [...current, saved]);
      return saved;
    },
    updateActor: async (uuid, values) => {
      const saved = await updateActor(uuid, values);
      setActors((current) =>
        current.map((actor) => (actor.uuid === uuid ? saved : actor)),
      );
    },
  };
}
