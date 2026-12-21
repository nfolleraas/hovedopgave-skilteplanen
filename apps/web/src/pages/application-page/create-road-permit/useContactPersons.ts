import { useEffect, useReducer, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getApplicationContactPersons } from '../../../api/contact-persons.api.js';
import {
  contactPersonEditReducer,
  initialContactPersonEditState,
  isDirty,
} from '../../../features/contact-persons/contact-person-edit-state.js';
import { availabilityLabelKeys } from '../../../features/contact-persons/contact-person-labels.js';
import { usePendingRead } from '../../../hooks/use-pending-read.js';
import type { WizardApplication } from '../../../types/application.types.js';
import type { ActorsPageContext } from '../../actors-page/actors-page.context.js';

type ContactPersonsLoad =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; application: WizardApplication };

/**
 * Loads the draft's contact persons once. The edit state lives in the form,
 * so an open contact person survives a change of step. The actors come from
 * the actor step, which also deletes an actor's contact persons.
 * @param caseNumber - The application case number
 * @param actorContext - The actors loaded for the application
 * @param enabled - Whether to load persisted contacts
 * @returns The contact editor and summary rows
 */
export function useContactPersons(
  caseNumber: string,
  actorContext: ActorsPageContext,
  enabled = true,
) {
  const [state, dispatch] = useReducer(
    contactPersonEditReducer,
    initialContactPersonEditState,
  );
  const [load, setLoad] = useState<ContactPersonsLoad>({ status: 'loading' });
  const loadContacts = usePendingRead(getApplicationContactPersons);

  useEffect(
    /**
     * Loads persisted contacts only for a view that uses them.
     * @returns Cleanup for the contact request, or nothing when loading is skipped
     */
    () => {
      if (!enabled || load.status !== 'loading') return;

      let active = true;
      void loadContacts(caseNumber).then(
        /**
         * Loads saved contacts into the editor for the active application.
         * @param options - The application and its saved contact persons
         * @returns Nothing
         */
        ({ application, contactPersons }) => {
          if (!active) return;
          dispatch({ type: 'loaded', contactPersons });
          setLoad({ status: 'ready', application });
        },
        /**
         * Reports a failed contact load if the request is current.
         * @returns Nothing
         */
        () => {
          if (active) setLoad({ status: 'error' });
        },
      );
      /**
       * Prevents obsolete contact requests from updating the editor.
       * @returns Nothing
       */
      return () => {
        active = false;
      };
    },
    [caseNumber, enabled, load.status, loadContacts],
  );

  const { actors, isLoading, loadFailed } = actorContext;
  // Drop the contact persons of a deleted actor, as the API has done.
  useEffect(() => {
    if (isLoading || loadFailed) return;
    for (const entry of state.entries) {
      if (!actors.some(({ uuid }) => uuid === entry.actorId)) {
        dispatch({ type: 'removed', key: entry.key });
      }
    }
  }, [actors, isLoading, loadFailed, state.entries]);

  const { t } = useTranslation();
  // The saved contact persons, as the summary shows them.
  const rows = state.entries.flatMap(({ saved }) =>
    saved
      ? [
          {
            id: saved.uuid,
            name: saved.name,
            actorName:
              actors.find(({ uuid }) => uuid === saved.actorId)?.name ?? '',
            availability: t(availabilityLabelKeys[saved.availability]),
            phoneNumber: saved.phoneNumber,
            email: saved.email,
          },
        ]
      : [],
  );
  // The step is complete with a saved contact person and no open changes.
  const errors = [
    rows.length ? undefined : t('permit.errors.contactRequired'),
    isDirty(state) ? t('permit.errors.contactUnsaved') : undefined,
  ].filter((error) => error !== undefined);

  return {
    state,
    dispatch,
    load,
    rows,
    errors,
    retry: () => setLoad({ status: 'loading' }),
  };
}
