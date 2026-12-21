import { AxiosError, AxiosHeaders } from 'axios';
import { useEffect, useState } from 'react';
import {
  getActors,
  createActor as persistActor,
  updateActor as updatePersistedActor,
} from '../../api/actors.api.js';
import { reportError } from '../../lib/report-error.js';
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
 * @param caseNumber - The case number when editing persisted actors
 * @returns Actor state and editor actions
 */
export function useApplicationActors(
  initial: ApplicationActorDraft[] = [],
  caseNumber?: string,
): ActorsPageContext {
  const [actors, setActors] = useState<SavedActor[]>(() =>
    initial.map(displayActor),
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
        (saved) => {
          if (controller.signal.aborted) return;
          setActors(saved);
          setIsLoading(false);
        },
        (error: unknown) => {
          if (controller.signal.aborted) return;
          reportError('Loading application actors failed', error);
          setLoadFailed(true);
          setIsLoading(false);
        },
      );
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
      contactPerson: values.contactPerson ?? existing?.contactPersons[0],
    });
    setActors((current) =>
      existing
        ? current.map((item) => (item.uuid === uuid ? actor : item))
        : [...current, actor],
    );
    return actor;
  }

  /**
   * Adds an actor without calling the actor API.
   * @param values - Validated editor values
   * @returns The newly created local actor draft
   */
  async function createActor(values: ActorSubmission): Promise<SavedActor> {
    if (!caseNumber) return await save(crypto.randomUUID(), values);
    const saved = await persistActor(caseNumber, values);
    setActors((current) => [...current, saved]);
    return saved;
  }

  /**
   * Updates an actor in the local application draft.
   * @param uuid - The local actor identifier
   * @param values - Validated editor values
   * @returns A promise that resolves after updating the actor draft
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
    setActors((current) =>
      current.map((actor) => (actor.uuid === uuid ? saved : actor)),
    );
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
   * Retries loading persisted actors.
   * @returns Nothing after requesting a reload
   */
  function retry(): void {
    if (caseNumber) setAttempt((current) => current + 1);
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
