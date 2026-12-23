import { type Dispatch, useEffect, useReducer, useState } from 'react';
import {
  getApplicationAreas,
  createArea as persistArea,
  deleteArea as removePersistedArea,
  updateArea as updatePersistedArea,
} from '../../api/areas.api.js';
import type { ApplicationType } from '../../constants/domain-enums.js';
import { usePendingRead } from '../../hooks/use-pending-read.js';
import { reportError } from '../../lib/report-error.js';
import type {
  Area,
  AreaApplication,
  AreaCreateInput,
  AreaInput,
} from '../../types/area.types.js';
import {
  type AreaEditAction,
  type AreaEditState,
  areaEditReducer,
  initialAreaEditState,
} from './area-edit-state.js';
import { emptyAreaFormValues } from './area-validation.js';

export type AreasLoad =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; application: AreaApplication };

export interface ApplicationAreas {
  load: AreasLoad;
  state: AreaEditState;
  dispatch: Dispatch<AreaEditAction>;
  createArea: (input: AreaCreateInput) => Area | Promise<Area>;
  updateArea: (uuid: string, input: AreaInput) => Area | Promise<Area>;
  deleteArea?: (uuid: string) => Promise<void>;
}

/**
 * Restores draft areas locally or loads and saves areas through the API.
 * @param caseNumber - The application case number
 * @param type - The application type used by the existing area rules
 * @param initial - The saved area editor state, including unfinished text
 * @param initialAreas - Saved area values when no editor state is present
 * @param persisted - Whether to use the existing application areas API
 * @returns Area state and editing operations
 */
export function useApplicationAreas(
  caseNumber: string,
  type: ApplicationType,
  initial?: AreaEditState,
  initialAreas: Area[] = [],
  persisted = false,
): ApplicationAreas {
  const restored = initial
    ? {
        ...initial,
        draft: initial.draft
          ? { ...emptyAreaFormValues, ...initial.draft }
          : null,
      }
    : areaEditReducer(initialAreaEditState, {
        type: 'loaded',
        areas: initialAreas,
      });
  const [state, dispatch] = useReducer(areaEditReducer, restored);
  const [load, setLoad] = useState<AreasLoad>({ status: 'loading' });
  const loadAreas = usePendingRead(getApplicationAreas);
  useEffect(
    /**
     * Loads database-backed areas for existing applications.
     * @returns Cleanup that ignores stale results
     */
    () => {
      if (!persisted) return;
      let active = true;
      void loadAreas(caseNumber).then(
        /**
         * Populates the editor with the stored areas and application state.
         * @param options - The loaded application and its saved areas
         * @returns Nothing
         */
        ({ application, areas }) => {
          if (!active) return;
          dispatch({ type: 'loaded', areas });
          setLoad({ status: 'ready', application });
        },
        /**
         * Reports a failed area load only while the view is active.
         * @param cause - The original request failure
         * @returns Nothing
         */
        (cause: unknown) => {
          if (!active) return;
          reportError('Failed to load application areas.', cause);
          setLoad({ status: 'error' });
        },
      );
      /**
       * Prevents results from an obsolete area request from reaching the editor.
       * @returns Nothing
       */
      return () => {
        active = false;
      };
    },
    [caseNumber, loadAreas, persisted],
  );

  /**
   * Builds display values with a local identity and calculated size.
   * @param input - New or updated area fields
   * @param existing - The existing draft area when editing
   * @returns The area kept in frontend draft state
   */
  function toDraftArea(input: AreaCreateInput, existing?: Area): Area {
    const area: Area = {
      uuid: existing?.uuid ?? crypto.randomUUID(),
      applicationId: caseNumber,
      roadName: '',
      roadOwnership: null,
      postalCode: '',
      houseNumberFrom: null,
      houseNumberTo: null,
      alternativeDescription: null,
      isManual: false,
      roadSection: null,
      roadSectionDescription: null,
      roadSide: null,
      direction: null,
      lengthInMeters: null,
      widthInMeters: null,
      depthInMeters: null,
      areaInSquareMeters: null,
      ...existing,
      ...input,
    };
    area.areaInSquareMeters =
      area.lengthInMeters !== null && area.widthInMeters !== null
        ? area.lengthInMeters * area.widthInMeters
        : null;
    return area;
  }

  /**
   * Creates a draft area or saves it through the API.
   * @param input - The selected or manually entered road and area fields
   * @returns The draft area or a promise for the persisted area
   */
  function createArea(input: AreaCreateInput): Area | Promise<Area> {
    return persisted ? persistArea(caseNumber, input) : toDraftArea(input);
  }

  /**
   * Updates a draft area or saves changes through the API.
   * @param uuid - The draft or persisted area identifier
   * @param input - Changed area fields
   * @returns The updated area or a promise for the persisted area
   */
  function updateArea(uuid: string, input: AreaInput): Area | Promise<Area> {
    if (persisted) return updatePersistedArea(uuid, input);
    const existing = state.entries.find(
      (entry) => entry.saved?.uuid === uuid,
    )?.saved;
    if (!existing)
      throw new Error('The area draft being edited no longer exists.');
    return toDraftArea(input, existing);
  }

  return {
    load: persisted
      ? load
      : {
          status: 'ready',
          application: { caseNumber, type, status: 'Draft' },
        },
    state,
    dispatch,
    createArea,
    updateArea,
    deleteArea: persisted ? removePersistedArea : undefined,
  };
}
