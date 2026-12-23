import { AxiosError, AxiosHeaders } from 'axios';
import { useEffect, useState } from 'react';
import {
  getActors,
  createActor as persistActor,
  updateActor as updatePersistedActor,
} from '../../api/actors.api.js';
import { reportError } from '../../lib/report-error.js';
import type { ApplicationActorDraft } from '../application-page/create-road-permit/RoadPermitApplication.types';
import type {
  ActorSubmission,
  ContactPersonDraft,
  SavedActor,
} from './actor.types';

type DisplayActorValues = ActorSubmission & {
  uuid: string;
  contactPersons: SavedActor['contactPersons'];
};

/** Actor drafts saved before actors held several contact persons. */
type StoredActorDraft = ApplicationActorDraft & {
  contactPerson?: ContactPersonDraft;
};

import type { ActorsPageContext } from './actors-page.context';

/**
 * Reads contact persons from current or single-contact legacy drafts.
 * @param actor - Stored actor draft in either contact format
 * @returns The stored contact persons
 */
function storedContacts(actor: StoredActorDraft): ContactPersonDraft[] {
  if (actor.contactPersons && actor.contactPerson)
    throw new Error(
      'Invariant violated: an actor draft has both contact formats.',
    );
  if (actor.contactPersons) return actor.contactPersons;
  return actor.contactPerson ? [actor.contactPerson] : [];
}

/**
 * Restores a draft actor, giving each contact person a local editing ID.
 * @param actor - Saved frontend actor and contact values
 * @returns Display values with local editing identifiers
 */
function restoreActor(actor: StoredActorDraft): SavedActor {
  const { contactPerson: _legacy, ...current } = actor;
  return displayActor({
    ...current,
    contactPersons: storedContacts(actor).map(
      /**
       * Gives a stored contact person a local editing ID.
       * @param contact - Stored contact person values
       * @returns Contact values ready for the editor
       */
      (contact) => ({
        ...contact,
        uuid: crypto.randomUUID(),
        availability: contact.availability ?? 'AllDay',
      }),
    ),
  });
}

/**
 * Converts actor values into the existing editor's display shape.
 * @param actor - Actor values and contact persons with local editing IDs
 * @returns Display values with local editing identifiers
 */
function displayActor(actor: DisplayActorValues): SavedActor {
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
  };
}

/**
 * Edits draft actors locally or loads and saves actors by case number.
 * @param initial - Restored actor drafts
 * @param caseNumber - The case number when editing persisted actors
 * @returns Actor state and editor actions
 */
export function useApplicationActors(
  initial: StoredActorDraft[] = [],
  caseNumber?: string,
): ActorsPageContext {
  const [actors, setActors] = useState<SavedActor[]>(() =>
    initial.map(restoreActor),
  );
  const [isLoading, setIsLoading] = useState(Boolean(caseNumber));
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  // biome-ignore lint/correctness/useExhaustiveDependencies: A retry reloads the same application's actors.
  useEffect(
    /**
     * Loads actors for an existing application.
     * @returns Cleanup that cancels any in-flight request
     */
    () => {
      if (!caseNumber) return;
      const controller = new AbortController();
      setIsLoading(true);
      setLoadFailed(false);
      void getActors(controller.signal, caseNumber).then(
        /**
         * Stores actors only if the load is still current.
         * @param saved - The loaded actors
         * @returns Nothing
         */
        (saved) => {
          if (controller.signal.aborted) return;
          setActors(saved);
          setIsLoading(false);
        },
        /**
         * Reports a failed actor load unless it was canceled.
         * @param error - The load failure
         * @returns Nothing
         */
        (error: unknown) => {
          if (controller.signal.aborted) return;
          reportError('Loading application actors failed', error);
          setLoadFailed(true);
          setIsLoading(false);
        },
      );
      /**
       * Cancels the actor load when the effect is cleaned up.
       * @returns Nothing
       */
      return () => controller.abort();
    },
    [caseNumber, attempt],
  );

  /**
   * Saves draft values while retaining contacts and rejecting duplicate identities.
   * @param uuid - The local editing identifier
   * @param values - Validated editor values
   * @returns The actor saved in local state
   */
  async function save(
    uuid: string,
    values: ActorSubmission,
  ): Promise<SavedActor> {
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
      contactPersons: existing?.contactPersons ?? [],
    });
    setActors((current) =>
      existing
        ? current.map((item) => (item.uuid === uuid ? actor : item))
        : [...current, actor],
    );
    return actor;
  }

  /**
   * Adds an actor locally or persists it for the current case.
   * @param values - Validated editor values
   * @returns The newly created draft or persisted actor
   */
  async function createActor(values: ActorSubmission): Promise<SavedActor> {
    if (!caseNumber) return await save(crypto.randomUUID(), values);
    const saved = await persistActor(caseNumber, values);
    setActors(
      /**
       * Adds the persisted actor to the current list.
       * @param current - The current actor list
       * @returns The list including the saved actor
       */
      (current) => [...current, saved],
    );
    return saved;
  }

  /**
   * Updates a draft actor locally or saves changes through the API.
   * @param uuid - The actor identifier
   * @param values - Validated editor values
   * @returns A promise that resolves after updating the actor
   */
  async function updateActor(
    uuid: string,
    values: ActorSubmission,
  ): Promise<void> {
    if (!caseNumber) {
      await save(uuid, values);
      return;
    }
    const saved = await updatePersistedActor(uuid, values);
    setActors(
      /**
       * Updates the actor list with the saved record.
       * @param current - The current actor list
       * @returns The updated actor list
       */
      (current) =>
        current.map(
          /**
           * Replaces only the actor matching the edited identity.
           * @param actor - The existing actor
           * @returns The saved actor or the unchanged list entry
           */
          (actor) => (actor.uuid === uuid ? saved : actor),
        ),
    );
  }

  /**
   * Removes an actor only from the frontend draft.
   * @param uuid - The actor identifier
   * @returns A promise that resolves after removal
   */
  async function deleteActor(uuid: string): Promise<void> {
    setActors((current) => current.filter((actor) => actor.uuid !== uuid));
  }

  /**
   * Retries loading persisted actors.
   * @returns Nothing after requesting a reload
   */
  function retry(): void {
    if (caseNumber)
      setAttempt(
        /**
         * Advances the reload counter so the actor query runs again.
         * @param current - The current reload counter
         * @returns The next reload counter
         */
        (current) => current + 1,
      );
  }

  return {
    actors,
    setActors,
    deleteActor: caseNumber ? undefined : deleteActor,
    isLoading,
    loadFailed,
    retry,
    createActor,
    updateActor,
  };
}
