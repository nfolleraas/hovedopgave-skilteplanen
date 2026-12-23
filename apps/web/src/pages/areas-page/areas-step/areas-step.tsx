import { type Dispatch, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getApiErrorCode } from '../../../api/client.api.js';
import { usePendingFocus } from '../../../hooks/use-pending-focus.js';
import type {
  Area,
  AreaApplication,
  AreaCreateInput,
  AreaInput,
} from '../../../types/area.types.js';
import {
  type AreaEditAction,
  type AreaEditState,
  type AreaEntry,
  getActiveEntry,
  isRoadEditable,
} from '../area-edit-state.js';
import {
  canDeleteArea,
  canEditAreas,
  getAreaFieldSet,
  toAreaInput,
  validateArea,
} from '../area-validation.js';
import { areaCardIds } from './area-card-ids.js';
import { AreaList } from './area-list.js';
import { areaTitleFor } from './area-step-state.js';
import { type AreasNotice, AreasStepHeader } from './areas-step-header.js';
import { DeleteAreaDialog } from './delete-area-dialog.js';
import { UnsavedChangesDialog } from './unsaved-changes-dialog.js';

interface AreasStepProps {
  onSaveDates: (startDate: string, endDate: string) => void;
  createArea: (input: AreaCreateInput) => Area | Promise<Area>;
  updateArea: (uuid: string, input: AreaInput) => Area | Promise<Area>;
  deleteArea?: (uuid: string) => Promise<void>;
  application: AreaApplication;
  state: AreaEditState;
  dispatch: Dispatch<AreaEditAction>;
  /** Shows every field error after the step was validated. */
  showErrors: boolean;
}

/**
 * The areas section (UC-034–036): lists the areas of the application and
 * lets the user edit, save and delete them. The step's validation blocks
 * Næste while an area is missing fields or has unsaved changes.
 * @param props - The application, edit state and whether to show errors
 * @returns The rendered section
 */
export function AreasStep({
  onSaveDates,
  createArea,
  updateArea,
  deleteArea,
  application,
  state,
  dispatch,
  showErrors,
}: AreasStepProps) {
  const { t } = useTranslation();
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Area | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<AreasNotice | null>(null);
  // Element to focus after the next render, e.g. when a button disappears.
  // It waits while a dialog holds focus.
  const setFocusId = usePendingFocus(
    state.pendingKey !== null || deleteTarget !== null,
  );

  const { type } = application;
  const fieldSet = getAreaFieldSet(type);
  const canEdit = canEditAreas(application.status);
  const active = getActiveEntry(state);
  const savedCount = state.entries.filter((entry) => entry.saved).length;
  /**
   * Gets the heading of an area, such as its road name.
   * @param entry - The area
   * @returns The translated title
   */
  const titleFor = (entry: AreaEntry) => areaTitleFor(t, state, entry);

  /**
   * Focuses the next area or the add button when an area disappears.
   * @param key - The removed area key
   * @returns Nothing after requesting focus
   */
  function focusAfterRemoving(key: string) {
    const index = state.entries.findIndex((entry) => entry.key === key);
    const remaining = state.entries.filter((entry) => entry.key !== key);
    const next = remaining[Math.min(index, remaining.length - 1)];
    setFocusId(next ? areaCardIds.title(next.key) : areaCardIds.addManual);
  }

  /**
   * Saves the open area. With `manageFocus`, focus moves to the first
   * invalid field or, after saving, to the area's heading.
   * @param options - Whether to move keyboard focus after saving
   * @returns Whether the local area was saved
   */
  async function save({ manageFocus = false } = {}): Promise<boolean> {
    if (!active || !state.draft || isSaving) return false;

    const includeRoad = isRoadEditable(active);
    const errors = validateArea(type, state.draft, { includeRoad });
    if (Object.keys(errors).length > 0) {
      dispatch({ type: 'showErrors' });
      const [field] = Object.keys(errors);
      if (manageFocus && field) setFocusId(`area-${active.key}-${field}`);
      return false;
    }

    setIsSaving(true);
    setSaveError(null);
    try {
      const input = toAreaInput(type, state.draft, { includeRoad });
      // Only manual roads are created here; searched roads come from the
      // map step. The application snapshot preserves the source on reload.
      const area = active.saved
        ? await updateArea(active.saved.uuid, input)
        : await createArea({
            ...input,
            isManual: includeRoad,
          });
      if (state.draft.startDate && state.draft.endDate) {
        onSaveDates(state.draft.startDate, state.draft.endDate);
      }
      dispatch({ type: 'saved', key: active.key, area });
      // The saved area collapses and a new area gets a new key, so focus
      // moves to the area's Edit button, where the user can continue.
      if (manageFocus) setFocusId(areaCardIds.edit(area.uuid));
      setNotice({
        severity: 'success',
        message: t('areas.saved', { area: titleFor(active) }),
      });
      return true;
    } catch (error) {
      // The draft stays in state, so the user's input is kept.
      setSaveError(
        getApiErrorCode(error) === 'APPLICATION_NOT_EDITABLE'
          ? t('areas.notEditable')
          : t('areas.saveError'),
      );
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  /**
   * Starts deleting an area. An unsaved area is dropped at once, the last
   * saved area is refused, and other saved areas ask for confirmation.
   * @param entry - The area to delete
   * @returns Nothing after selecting or removing the area
   */
  function handleDelete(entry: AreaEntry) {
    setNotice(null);
    if (!entry.saved) {
      focusAfterRemoving(entry.key);
      dispatch({ type: 'cancel' });
      return;
    }
    if (!canDeleteArea(savedCount)) {
      setNotice({ severity: 'error', message: t('areas.lastAreaError') });
      return;
    }
    setDeleteError(null);
    setDeleteTarget(entry.saved);
  }

  /**
   * Removes the confirmed area from the local application draft.
   * @returns A promise that resolves when the request has finished
   */
  async function confirmDelete() {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteArea?.(deleteTarget.uuid);
      focusAfterRemoving(deleteTarget.uuid);
      dispatch({ type: 'removed', key: deleteTarget.uuid });
      setNotice({
        severity: 'success',
        message: t('areas.deleted', { road: deleteTarget.roadName }),
      });
      setDeleteTarget(null);
    } catch (error) {
      setDeleteError(
        getApiErrorCode(error) === 'LAST_AREA'
          ? t('areas.lastAreaError')
          : getApiErrorCode(error) === 'APPLICATION_NOT_EDITABLE'
            ? t('areas.notEditable')
            : t('areas.deleteError'),
      );
    } finally {
      setIsDeleting(false);
    }
  }

  const pendingEntry = state.entries.find(
    (entry) => entry.key === state.pendingKey,
  );

  return (
    <section aria-labelledby="areas-title">
      <AreasStepHeader
        canEdit={canEdit}
        notice={notice}
        onCloseNotice={() => setNotice(null)}
      />

      <AreaList
        canEdit={canEdit}
        dispatch={dispatch}
        fieldSet={fieldSet}
        isSaving={isSaving}
        onCancel={(entry) => {
          setSaveError(null);
          // The area collapses, so focus returns to its Edit button. A new,
          // unsaved area disappears.
          if (entry.saved) setFocusId(areaCardIds.edit(entry.key));
          else focusAfterRemoving(entry.key);
          dispatch({ type: 'cancel' });
        }}
        onDelete={handleDelete}
        onEdit={(entry) => {
          setSaveError(null);
          // The Edit button disappears once the card is expanded.
          setFocusId(areaCardIds.title(entry.key));
          dispatch({ type: 'open', key: entry.key });
        }}
        onSave={() => void save({ manageFocus: true })}
        saveError={saveError}
        state={showErrors ? { ...state, showErrors: true } : state}
        type={type}
      />

      <DeleteAreaDialog
        area={deleteTarget}
        error={deleteError}
        isDeleting={isDeleting}
        onCancel={() => {
          if (deleteTarget) {
            setFocusId(areaCardIds.delete(deleteTarget.uuid));
          }
          setDeleteTarget(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
      {/* Focus on the pending area's heading was requested by its Edit button. */}
      <UnsavedChangesDialog
        areaTitle={active ? titleFor(active) : ''}
        onCancel={() => {
          if (state.pendingKey) {
            setFocusId(areaCardIds.edit(state.pendingKey));
          }
          dispatch({ type: 'cancelPending' });
        }}
        onDiscard={() => {
          setSaveError(null);
          dispatch({ type: 'discardAndOpenPending' });
        }}
        onSave={async () => {
          const pendingKey = state.pendingKey;
          const saved = await save({ manageFocus: true });
          if (saved && pendingKey) {
            setFocusId(areaCardIds.title(pendingKey));
          }
          if (!saved) dispatch({ type: 'cancelPending' });
        }}
        open={pendingEntry !== undefined}
      />
    </section>
  );
}
