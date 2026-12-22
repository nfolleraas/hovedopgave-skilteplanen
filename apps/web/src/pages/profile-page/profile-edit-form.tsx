import { Alert, Box, Button, Stack, TextField } from '@mui/material';
import type { FormEvent, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { ProfileError, ProfileInput } from '../../api/current-user.api.js';
import { applicantFieldGridStyles } from '../create-applicant-page/applicant-styles.js';

export type ProfileSaveError = 'saveError' | 'connectionError';

interface ProfileEditFormProps {
  draft: ProfileInput;
  fields: {
    name: keyof ProfileInput;
    label: string;
    type?: string;
    readOnly?: boolean;
    autoComplete: string;
  }[];
  fieldError?: ProfileError;
  hasChanges: boolean;
  onCancel: () => void;
  onChange: (name: keyof ProfileInput, value: string) => void;
  onSave: (event: FormEvent<HTMLFormElement>) => void;
  saveError?: ProfileSaveError;
  saving: boolean;
}

/**
 * Renders the editable profile fields, validation errors, and save controls.
 * @param props - Draft values, field metadata, and editing callbacks
 * @returns The profile edit form
 */
export default function ProfileEditForm({
  draft,
  fields,
  fieldError,
  hasChanges,
  onCancel,
  onChange,
  onSave,
  saveError,
  saving,
}: ProfileEditFormProps): ReactElement {
  const { t } = useTranslation();
  const invalidFields = new Set(fieldError?.fields);

  return (
    <Box component="form" noValidate onSubmit={onSave}>
      <Stack spacing={2}>
        {saveError && (
          <Alert severity="error">
            {saveError === 'connectionError'
              ? t('profile.connectionError')
              : t('profile.saveError')}
          </Alert>
        )}
        <Box sx={applicantFieldGridStyles}>
          {fields.map(({ name, label, type, autoComplete, readOnly }) => {
            const invalid = invalidFields.has(name);
            return (
              <TextField
                autoComplete={autoComplete}
                disabled={saving}
                error={invalid}
                helperText={
                  invalid
                    ? fieldError?.status === 409
                      ? t('profile.duplicateEmail')
                      : t('profile.invalidField', { field: label })
                    : undefined
                }
                id={`profile-${name}`}
                key={name}
                label={label}
                name={name}
                onChange={(event) => onChange(name, event.target.value)}
                required={!readOnly}
                slotProps={{ input: { readOnly } }}
                type={type}
                value={draft[name]}
              />
            );
          })}
        </Box>
        <Stack direction="row" spacing={2}>
          <Button
            disabled={saving || !hasChanges}
            type="submit"
            variant="contained"
          >
            {t('profile.save')}
          </Button>
          <Button disabled={saving} onClick={onCancel} variant="outlined">
            {t('profile.cancel')}
          </Button>
        </Stack>
      </Stack>
    </Box>
  );
}
