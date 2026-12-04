import { type Dispatch, useReducer } from 'react';
import type { ApplicationType } from '../../constants/domain-enums.js';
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
  createArea: (input: AreaCreateInput) => Area;
  updateArea: (uuid: string, input: AreaInput) => Area;
}

/**
 * Keeps area edits local and restores unfinished input from the application snapshot.
 * @param caseNumber - The application case number
 * @param type - The application type used by the existing area rules
 * @param initial - The saved area editor state, including unfinished text
 * @param initialAreas - Saved area values when no editor state is present
 * @returns Local area state and editing operations without database requests
 */
export function useApplicationAreas(
  caseNumber: string,
  type: ApplicationType,
  initial?: AreaEditState,
  initialAreas: Area[] = [],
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
   * Creates local area values without writing an Area record.
   * @param input - The selected or manually entered road and area fields
   * @returns The local draft area
   */
  function createArea(input: AreaCreateInput): Area {
    return toDraftArea(input);
  }

  /**
   * Updates values for an existing local area without an API request.
   * @param uuid - The local area identifier
   * @param input - Changed area fields
   * @returns The updated draft area
   */
  function updateArea(uuid: string, input: AreaInput): Area {
    const existing = state.entries.find(
      (entry) => entry.saved?.uuid === uuid,
    )?.saved;
    if (!existing)
      throw new Error('The area draft being edited no longer exists.');
    return toDraftArea(input, existing);
  }

  return {
    load: {
      status: 'ready',
      application: { caseNumber, type, status: 'Draft' },
    },
    state,
    dispatch,
    createArea,
    updateArea,
  };
}
