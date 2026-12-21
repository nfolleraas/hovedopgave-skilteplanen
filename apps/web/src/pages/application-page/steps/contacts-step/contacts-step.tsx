import { type Dispatch, type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createContactPerson,
  updateContactPerson,
} from '../../../../api/contact-persons.api.js';
import {
  type ContactPersonEditAction,
  type ContactPersonEditState,
  type ContactPersonEntry,
  getActiveEntry,
  isDirty,
} from '../../../../features/contact-persons/contact-person-edit-state.js';
import {
  canEditContactPersons,
  getContactPersonFieldSet,
  toContactPersonInput,
  validateContactPerson,
} from '../../../../features/contact-persons/contact-person-validation.js';
import { usePendingFocus } from '../../../../hooks/use-pending-focus.js';
import type { WizardApplication } from '../../../../types/application.types.js';
import type {
  ContactPerson,
  ContactPersonFormField,
  ContactPersonPersistence,
} from '../../../../types/contact-person.types.js';
import { ContactList } from './contact-list.js';
import { ContactPanel } from './contact-panel.js';
import { saveErrorMessage } from './contact-step-errors.js';
import {
  contactFieldId,
  contactListIds,
  contactPanelIds,
} from './contact-step-ids.js';
import { ContactsStepHeader } from './contacts-step-header.js';
import { DeleteContactDialog } from './delete-contact-dialog.js';
import { UnsavedChangesDialog } from './unsaved-changes-dialog.js';
import {
  type ContactNotice,
  useContactDeletion,
} from './use-contact-deletion.js';

interface ContactsStepProps {
  persistence?: ContactPersonPersistence;
  maxContactsPerActor?: number;
  application: WizardApplication;
  /** The actors on the application. A contact person belongs to one. */
  actors: { uuid: string; name: string }[];
  state: ContactPersonEditState;
  dispatch: Dispatch<ContactPersonEditAction>;
  /**
   * Renders the actors, each with `contactsFor(actor)` as its contacts.
   * `addContactFor(actor)` opens a new contact person form for an actor.
   */
  children: (
    contactsFor: (actorId: string) => ReactNode,
    addContactFor: (actorId: string) => void,
  ) => ReactNode;
}

/**
 * Contact persons on the application: create (UC-031), delete (UC-032) and
 * update (UC-033). The contact persons are listed inside the actor they
 * belong to, and the form opens there. The road-permit form renders the
 * heading and the step navigation and checks the step.
 * @param props - Application, editor state, persistence and actor rendering
 * @returns The contact editor, feedback and confirmation dialogs
 */
export function ContactsStep({
  persistence,
  maxContactsPerActor,
  application,
  actors,
  state,
  dispatch,
  children,
}: ContactsStepProps) {
  const { t } = useTranslation();
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContactPerson | null>(null);
  const [notice, setNotice] = useState<ContactNotice | null>(null);
  // Element to focus after the next render, e.g. when a button disappears.
  // It waits while a dialog holds focus.
  const setFocusId = usePendingFocus(
    state.pendingKey !== null || deleteTarget !== null,
  );

  const { type } = application;
  const fieldSet = getContactPersonFieldSet(type);
  const canEdit = canEditContactPersons(application.status);
  const active = getActiveEntry(state);
  const savedCount = state.entries.filter((entry) => entry.saved).length;
  const errors = state.draft ? validateContactPerson(type, state.draft) : {};
  const hasUnsavedChanges = isDirty(state);

  // Warn before the tab is closed or reloaded with unsaved changes.
  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasUnsavedChanges]);

  function nameOf(entry: ContactPersonEntry): string {
    return entry.saved?.name || t('contacts.newContact');
  }

  function actorName(actorId: string): string {
    return actors.find((actor) => actor.uuid === actorId)?.name ?? '';
  }

  /**
   * When a contact person disappears, focus the next one of the same actor,
   * or that actor's Add button.
   */
  function focusAfterRemoving(key: string) {
    const removed = state.entries.find((entry) => entry.key === key);
    if (!removed) return;
    const saved = state.entries.filter(
      (entry) => entry.saved && entry.actorId === removed.actorId,
    );
    const index = saved.findIndex((entry) => entry.key === key);
    const remaining = saved.filter((entry) => entry.key !== key);
    const next = remaining[Math.min(index, remaining.length - 1)];
    setFocusId(
      next
        ? contactListIds.edit(next.key)
        : contactListIds.add(removed.actorId),
    );
  }

  /**
   * Saves the open form. Invalid input keeps the form open with the errors
   * shown and focus on the first invalid field (UC-031 F1–F4, UC-033
   * F1–F4). After saving, the form closes and focus moves to the contact
   * person's Edit button.
   * @returns Whether valid contact details were saved successfully
   */
  async function save(): Promise<boolean> {
    if (!active || !state.draft || isSaving) return false;

    const fieldErrors = validateContactPerson(type, state.draft);
    const [firstInvalid] = Object.keys(fieldErrors) as ContactPersonFormField[];
    if (firstInvalid) {
      dispatch({ type: 'showErrors' });
      setFocusId(contactFieldId(firstInvalid));
      return false;
    }

    setIsSaving(true);
    setSaveError(null);
    try {
      const input = toContactPersonInput(type, state.draft);
      const contactPerson = active.saved
        ? await (persistence?.update ?? updateContactPerson)(
            active.saved.uuid,
            input,
          )
        : await (persistence?.create ?? createContactPerson)(
            application.caseNumber,
            active.actorId,
            input,
          );
      dispatch({ type: 'saved', key: active.key, contactPerson });
      setFocusId(contactListIds.edit(contactPerson.uuid));
      setNotice({
        severity: 'success',
        message: active.saved
          ? t('contacts.updated', { name: contactPerson.name })
          : t('contacts.created', { name: contactPerson.name }),
      });
      return true;
    } catch (error) {
      // The draft stays in state, so the user's input is kept (UC-033 F5).
      setSaveError(saveErrorMessage(t, error));
      setFocusId(contactPanelIds.title);
      return false;
    } finally {
      setIsSaving(false);
    }
  }

  /**
   * Opens the new contact dialog for the selected actor.
   * @param actorId - The actor receiving the new contact person
   * @returns Nothing
   */
  function handleAdd(actorId: string): void {
    setSaveError(null);
    setNotice(null);
    setFocusId(null);
    dispatch({ type: 'addNew', actorId });
  }

  /**
   * Opens the contact dialog with the selected contact person's saved values.
   * @param entry - The contact person to edit
   * @returns Nothing
   */
  function handleEdit(entry: ContactPersonEntry): void {
    setSaveError(null);
    setNotice(null);
    setFocusId(null);
    dispatch({ type: 'open', key: entry.key });
  }

  function handleCancel() {
    if (!active) return;
    setSaveError(null);
    setFocusId(
      active.saved
        ? contactListIds.edit(active.key)
        : contactListIds.add(active.actorId),
    );
    dispatch({ type: 'cancel' });
  }

  const { isDeleting, deleteError, handleDelete, confirmDelete } =
    useContactDeletion({
      dispatch,
      savedCount,
      deleteTarget,
      setDeleteTarget,
      setNotice,
      focusAfterRemoving,
      deleteRequest: persistence?.delete,
    });

  const contactForm = state.draft && active && (
    <ContactPanel
      errors={errors}
      fieldSet={fieldSet}
      isNew={!active.saved}
      isSaving={isSaving}
      // A new form starts without "left field" errors.
      key={active.key}
      onCancel={handleCancel}
      onChange={(field, value) => dispatch({ type: 'change', field, value })}
      onSave={() => void save()}
      saveError={saveError}
      showAllErrors={state.showErrors}
      values={state.draft}
    />
  );

  const pendingEntry = state.entries.find(
    (entry) => entry.key === state.pendingKey,
  );

  return (
    <>
      <ContactsStepHeader
        canEdit={canEdit}
        notice={notice}
        onCloseNotice={() => setNotice(null)}
      />

      {children(
        (actorId) => (
          <ContactList
            actorId={actorId}
            actorName={actorName(actorId)}
            addDisabled={
              hasUnsavedChanges ||
              isSaving ||
              (maxContactsPerActor !== undefined &&
                state.entries.filter(
                  (entry) => entry.saved && entry.actorId === actorId,
                ).length >= maxContactsPerActor)
            }
            canEdit={canEdit}
            entries={state.entries.filter(
              (entry) => entry.saved && entry.actorId === actorId,
            )}
            onAdd={handleAdd}
            onDelete={handleDelete}
            onEdit={handleEdit}
          />
        ),
        handleAdd,
      )}

      {contactForm}

      <DeleteContactDialog
        actorName={deleteTarget ? actorName(deleteTarget.actorId) : ''}
        contactPerson={deleteTarget}
        error={deleteError}
        isDeleting={isDeleting}
        onCancel={() => {
          // UC-032 A1: cancelling keeps the contact person.
          if (deleteTarget) {
            setFocusId(contactListIds.delete(deleteTarget.uuid));
          }
          setDeleteTarget(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
      <UnsavedChangesDialog
        contactTitle={active ? nameOf(active) : ''}
        onCancel={() => {
          if (state.pendingKey) {
            setFocusId(contactListIds.edit(state.pendingKey));
          }
          dispatch({ type: 'cancelPending' });
        }}
        onDiscard={() => {
          setSaveError(null);
          setFocusId(contactPanelIds.title);
          dispatch({ type: 'discardAndOpenPending' });
        }}
        onSave={async () => {
          const saved = await save();
          // The reducer opens the waiting contact person after saving.
          if (saved) setFocusId(contactPanelIds.title);
          else dispatch({ type: 'cancelPending' });
        }}
        open={pendingEntry !== undefined}
      />
    </>
  );
}
