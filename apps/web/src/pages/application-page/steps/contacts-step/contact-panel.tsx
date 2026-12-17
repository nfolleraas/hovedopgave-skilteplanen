import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  type DialogProps,
  DialogTitle,
} from '@mui/material';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  ContactPersonFieldErrors,
  ContactPersonFieldSet,
} from '../../../../features/contact-persons/contact-person-validation.js';
import type {
  ContactPersonFormField,
  ContactPersonFormValues,
} from '../../../../types/contact-person.types.js';
import { ContactForm } from './contact-form.js';
import { contactPanelIds } from './contact-step-ids.js';

interface ContactPanelProps {
  /** True for a contact person that has not been saved yet. */
  isNew: boolean;
  values: ContactPersonFormValues;
  /** Every current error; the form decides which ones to show. */
  errors: ContactPersonFieldErrors;
  /** True after the user tried to save, so every error is shown. */
  showAllErrors: boolean;
  fieldSet: ContactPersonFieldSet;
  isSaving: boolean;
  saveError: string | null;
  onChange: (field: ContactPersonFormField, value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}

/**
 * Moves initial focus to the contact dialog heading.
 * @param title - The heading element when the dialog mounts
 * @returns Nothing
 */
function focusDialogTitle(title: HTMLElement | null): void {
  title?.focus();
}

/**
 * Renders the dialog for creating or editing a contact person.
 * @param props - The contact values, validation state and form actions
 * @returns The contact form dialog
 */
export function ContactPanel({
  isNew,
  values,
  errors,
  showAllErrors,
  fieldSet,
  isSaving,
  saveError,
  onChange,
  onSave,
  onCancel,
}: ContactPanelProps) {
  const { t } = useTranslation();
  const showSummary = showAllErrors && Object.keys(errors).length > 0;

  /**
   * Handles Escape while keeping the draft open on backdrop clicks.
   * @param _event - The event requesting that the dialog close
   * @param reason - How the user requested to close the dialog
   * @returns Nothing
   */
  const closeDialog: NonNullable<DialogProps['onClose']> = (_event, reason) => {
    if (!isSaving && reason === 'escapeKeyDown') onCancel();
  };

  /**
   * Submits the contact values through the step's save handler.
   * @param event - The form submission event
   * @returns Nothing
   */
  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    onSave();
  }

  return (
    <Dialog
      aria-labelledby={contactPanelIds.title}
      disableRestoreFocus
      fullWidth
      maxWidth="sm"
      onClose={closeDialog}
      open
    >
      <DialogTitle
        id={contactPanelIds.title}
        ref={focusDialogTitle}
        tabIndex={-1}
      >
        {isNew ? t('contacts.newContact') : t('contacts.editTitle')}
      </DialogTitle>
      <Box
        component="form"
        noValidate
        onSubmit={submit}
        sx={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}
      >
        <DialogContent>
          {showSummary && (
            <Alert
              id={contactPanelIds.errorSummary}
              severity="error"
              sx={{ mb: 2 }}
            >
              {t('contacts.cannotSaveYet')}
            </Alert>
          )}
          <ContactForm
            disabled={isSaving}
            errors={errors}
            fieldSet={fieldSet}
            onChange={onChange}
            showAllErrors={showAllErrors}
            showLiveErrors={isNew}
            values={values}
          />
          {saveError && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {saveError}
            </Alert>
          )}
        </DialogContent>
        <DialogActions sx={{ flexWrap: 'wrap' }}>
          <Button
            color="inherit"
            disabled={isSaving}
            onClick={onCancel}
            sx={{ backgroundColor: '#424242', color: 'common.white' }}
            variant="contained"
          >
            {t('contacts.cancel')}
          </Button>
          <Button disabled={isSaving} type="submit" variant="contained">
            {isNew ? t('contacts.save') : t('contacts.saveChanges')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
