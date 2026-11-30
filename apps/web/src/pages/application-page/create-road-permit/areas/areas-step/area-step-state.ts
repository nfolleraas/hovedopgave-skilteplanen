import type { TFunction } from 'i18next';
import type { ApplicationType } from '../../../../../constants/domain-enums.js';
import type { AreaFormField } from '../../../../../types/area.types.js';
import {
  type AreaEditState,
  type AreaEntry,
  isDirty,
  isRoadEditable,
} from '../area-edit-state.js';
import { areaFieldLabelKeys } from '../area-labels.js';
import {
  type AreaFieldErrors,
  emptyAreaFormValues,
  toAreaFormValues,
  validateArea,
} from '../area-validation.js';

/** An area that keeps the user on the step. */
interface MissingFieldsItem {
  key: string;
  areaTitle: string;
  fieldLabels: string[];
  isUnsaved: boolean;
}

/**
 * Finds the errors in the values the user sees: the open draft or the
 * saved area.
 * @param type - The application type
 * @param state - The current edit state
 * @param entry - The area entry
 * @returns The errors keyed by field
 */
export function areaErrorsFor(
  type: ApplicationType,
  state: AreaEditState,
  entry: AreaEntry,
): AreaFieldErrors {
  const values =
    entry.key === state.activeKey && state.draft
      ? state.draft
      : entry.saved
        ? toAreaFormValues(entry.saved)
        : emptyAreaFormValues;
  return validateArea(type, values, { includeRoad: isRoadEditable(entry) });
}

/**
 * Finds the errors in the saved values, which decide whether a collapsed
 * area is missing information.
 * @param type - The application type
 * @param entry - The area entry
 * @returns The errors keyed by field
 */
export function savedAreaErrorsFor(
  type: ApplicationType,
  entry: AreaEntry,
): AreaFieldErrors {
  const values = entry.saved
    ? toAreaFormValues(entry.saved)
    : emptyAreaFormValues;
  return validateArea(type, values, { includeRoad: isRoadEditable(entry) });
}

/**
 * Builds the card title, such as "Område 2: Strandvej".
 * @param t - The translation function
 * @param state - The current edit state
 * @param entry - The area entry
 * @returns The card title
 */
export function areaTitleFor(
  t: TFunction,
  state: AreaEditState,
  entry: AreaEntry,
): string {
  const number = state.entries.indexOf(entry) + 1;
  const road =
    (entry.key === state.activeKey ? state.draft?.roadName : undefined) ||
    entry.saved?.roadName ||
    t('areas.newRoad');
  return t('areas.cardTitle', { number, road });
}

/**
 * Finds the areas that keep the user on the step: areas with missing fields
 * or unsaved changes.
 * @param t - The translation function
 * @param type - The application type
 * @param state - The current edit state
 * @returns One summary item per area that blocks the step
 */
export function getMissingFieldsItems(
  t: TFunction,
  type: ApplicationType,
  state: AreaEditState,
): MissingFieldsItem[] {
  return state.entries
    .map((entry) => {
      const errors = areaErrorsFor(type, state, entry);
      const isUnsaved =
        !entry.saved || (entry.key === state.activeKey && isDirty(state));
      return {
        key: entry.key,
        areaTitle: areaTitleFor(t, state, entry),
        fieldLabels: (Object.keys(errors) as AreaFormField[]).map((field) =>
          t(areaFieldLabelKeys[field]),
        ),
        isUnsaved,
      };
    })
    .filter((item) => item.fieldLabels.length > 0 || item.isUnsaved);
}

/**
 * Lists why the areas keep the user on the step: no saved area, areas with
 * missing fields, or areas with unsaved changes.
 * @param t - The translation function
 * @param type - The application type
 * @param state - The current edit state
 * @returns One message per problem, empty when the areas are complete
 */
export function getAreaStepErrors(
  t: TFunction,
  type: ApplicationType,
  state: AreaEditState,
): string[] {
  const errors = getMissingFieldsItems(t, type, state).map((item) =>
    item.fieldLabels.length > 0
      ? t('areas.summary.missingFields', {
          area: item.areaTitle,
          fields: item.fieldLabels.join(', '),
        })
      : t('areas.summary.unsaved', { area: item.areaTitle }),
  );
  if (!state.entries.some((entry) => entry.saved)) {
    errors.unshift(t('areas.summary.noAreas'));
  }
  return errors;
}
