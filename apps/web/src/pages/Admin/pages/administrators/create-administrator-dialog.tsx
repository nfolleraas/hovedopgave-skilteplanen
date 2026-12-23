import {
  Alert,
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
} from '@mui/material';
import { type FormEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  createAdministrator,
  readAdministratorSaveError,
} from '../../../../api/administrators.api.js';

// This pattern mirrors CreateAdministratorDto on the API.
const namePattern = String.raw`\p{L}+(?: \p{L}+)*`;
// Match the email constraint used by the municipality contact fields.
const emailPattern = /[^@]+@[^@]+\.[^@]+/.source;

type FieldErrors = {
  name?: 'required' | 'invalid';
  email?: 'invalid' | 'duplicate';
};

/**
 * Creates an administrator without leaving the overview.
 * @param props - Dialog dismissal and list refresh callbacks.
 * @returns The administrator creation dialog.
 */
export default function CreateAdministratorDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: () => void;
}): ReactElement {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<
    'success' | 'error' | 'unauthorized' | 'invalid' | 'connection'
  >();
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const resultMessages = {
    success: t('admin.createAdministrator.success'),
    error: t('admin.createAdministrator.error'),
    unauthorized: t('admin.createAdministrator.unauthorized'),
    invalid: t('admin.createAdministrator.invalid'),
    connection: t('admin.createAdministrator.connectionError'),
  };

  /**
   * Saves the form and keeps its values available if the request fails.
   * @param event - The submitted form event
   * @returns A promise that resolves after the result is shown
   */
  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (saving) return;

    const form = event.currentTarget;
    const name = form.elements.namedItem('name');
    const email = form.elements.namedItem('email');
    if (
      !(name instanceof HTMLInputElement && email instanceof HTMLInputElement)
    ) {
      throw new Error('Administrator form is missing a required control');
    }

    setResult(undefined);
    const errors: FieldErrors = {};
    if (!name.validity.valid) {
      errors.name = name.value.trim() ? 'invalid' : 'required';
    }
    if (!email.validity.valid) errors.email = 'invalid';
    setFieldErrors(errors);
    if (errors.name || errors.email) {
      (errors.name ? name : email).focus();
      return;
    }
    setSaving(true);
    try {
      await createAdministrator({
        name: name.value,
        email: email.value,
      });
      form.reset();
      setResult('success');
      onSaved();
    } catch (error) {
      const { status, code, fields } = readAdministratorSaveError(error);
      if (status === 409 && code === 'emailInUse') {
        setFieldErrors({ email: 'duplicate' });
      } else if (status === 400 && fields.length > 0) {
        setFieldErrors({
          name: fields.includes('name') ? 'invalid' : undefined,
          email: fields.includes('email') ? 'invalid' : undefined,
        });
      } else if (status === 401) {
        setResult('unauthorized');
      } else if (status === 400) {
        setResult('invalid');
      } else if (status && [502, 503, 504].includes(status)) {
        setResult('connection');
      } else {
        setResult('error');
      }
    } finally {
      setSaving(false);
    }
  }

  const nameError =
    fieldErrors.name === 'required'
      ? t('admin.createAdministrator.requiredName')
      : fieldErrors.name === 'invalid'
        ? t('admin.createAdministrator.nameHelp')
        : undefined;
  const emailError =
    fieldErrors.email === 'duplicate'
      ? t('admin.createAdministrator.duplicate')
      : fieldErrors.email === 'invalid'
        ? t('admin.createAdministrator.invalidEmail')
        : undefined;

  return (
    <Dialog
      aria-labelledby="create-administrator-heading"
      fullWidth
      maxWidth="sm"
      onClose={saving ? undefined : onClose}
      open
    >
      <DialogTitle id="create-administrator-heading">
        {t('admin.createAdministrator.title')}
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={3}>
          {result && (
            <Alert
              role={result === 'success' ? 'status' : 'alert'}
              severity={result === 'success' ? 'success' : 'error'}
            >
              {resultMessages[result]}
            </Alert>
          )}
          <Stack
            aria-busy={saving}
            component="form"
            noValidate
            onSubmit={submit}
            spacing={3}
          >
            <TextField
              autoComplete="section-new-admin name"
              disabled={saving}
              error={nameError !== undefined}
              helperText={nameError ?? t('admin.createAdministrator.nameHelp')}
              id="new-administrator-name"
              label={t('admin.createAdministrator.name')}
              name="name"
              required
              slotProps={{ htmlInput: { pattern: namePattern } }}
            />
            <TextField
              autoComplete="section-new-admin email"
              disabled={saving}
              error={emailError !== undefined}
              helperText={emailError}
              id="new-administrator-email"
              label={t('admin.createAdministrator.email')}
              name="email"
              required
              slotProps={{ htmlInput: { pattern: emailPattern } }}
              type="email"
            />
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              spacing={2}
              sx={{ justifyContent: 'flex-end' }}
            >
              <Button disabled={saving} onClick={onClose} variant="outlined">
                {result === 'success'
                  ? t('admin.close')
                  : t('admin.createAdministrator.cancel')}
              </Button>
              <Button disabled={saving} type="submit" variant="contained">
                {saving
                  ? t('admin.createAdministrator.saving')
                  : t('admin.createAdministrator.save')}
              </Button>
            </Stack>
          </Stack>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
