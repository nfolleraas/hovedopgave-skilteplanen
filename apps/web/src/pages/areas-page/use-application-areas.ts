import { type Dispatch, useEffect, useReducer, useState } from 'react';
import { getApplicationAreas } from '../../api/areas.api.js';
import { usePendingRead } from '../../hooks/use-pending-read.js';
import type { AreaApplication } from '../../types/area.types.js';
import {
  type AreaEditAction,
  type AreaEditState,
  areaEditReducer,
  initialAreaEditState,
} from './area-edit-state.js';

export type AreasLoad =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; application: AreaApplication };

export interface ApplicationAreas {
  load: AreasLoad;
  state: AreaEditState;
  dispatch: Dispatch<AreaEditAction>;
}

/**
 * Loads the areas of an application and keeps their edit state. The state
 * lives in the form, so it survives switching between the permit steps.
 * @param caseNumber - The case number of the application
 * @param enabled - Whether the view needs the application areas
 * @returns The load status, the edit state and its dispatch function
 */
export function useApplicationAreas(
  caseNumber: string,
  enabled = true,
): ApplicationAreas {
  const [load, setLoad] = useState<AreasLoad>({ status: 'loading' });
  const [state, dispatch] = useReducer(areaEditReducer, initialAreaEditState);
  const loadAreas = usePendingRead(getApplicationAreas);

  useEffect(() => {
    if (!enabled) return;
    let isCurrent = true;
    loadAreas(caseNumber)
      .then(({ application, areas }) => {
        if (!isCurrent) return;
        dispatch({ type: 'loaded', areas });
        setLoad({ status: 'ready', application });
      })
      .catch(() => {
        if (isCurrent) setLoad({ status: 'error' });
      });

    return () => {
      isCurrent = false;
    };
  }, [caseNumber, enabled, loadAreas]);

  return { load, state, dispatch };
}
