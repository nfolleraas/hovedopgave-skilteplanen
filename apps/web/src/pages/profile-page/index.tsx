import {
  Alert,
  Box,
  Button,
  Container,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { type FormEvent, type ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type ApplicantProfile,
  ApplicantProfileError,
  getApplicantProfile,
  updateApplicantProfile,
} from '../../api/applicants.api.js';

/**
 * Loads and displays the configured applicant's editable profile.
 *
 * @returns The profile page with read and edit states.
 */
export default function ProfilePage(): ReactElement {
  const { t } = useTranslation();
  const [profile, setProfile] = useState<ApplicantProfile>();
  const [draft, setDraft] = useState<ApplicantProfile>();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loadError, setLoadError] = useState<'unavailable' | 'loadError'>();
  const [saveError, setSaveError] = useState<'saveError' | 'connectionError'>();
  const [fieldError, setFieldError] = useState<ApplicantProfileError>();

  useEffect(() => {
    const controller = new AbortController();
    getApplicantProfile(controller.signal)
      .then(setProfile)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(
            error instanceof ApplicantProfileError && error.status === 404
              ? 'unavailable'
              : 'loadError',
          );
        }
      });
    return () => controller.abort();
  }, []);

  const changes = draft && {
    name: draft.name.trim(),
    email: draft.email.trim().toLowerCase(),
    phoneNumber: draft.phoneNumber.trim(),
  };
  const hasChanges =
    profile &&
    changes &&
    (changes.name !== profile.name ||
      changes.email !== profile.email ||
      changes.phoneNumber !== profile.phoneNumber);

  /**
   * Submits edits and displays field errors or the saved profile.
   *
   * @param event - Submit event containing the edited profile fields.
   */
  async function save(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (!changes || !hasChanges || saving) return;
    setSaving(true);
    setSaveError(undefined);
    setFieldError(undefined);

    try {
      setProfile(await updateApplicantProfile(changes));
      setDraft(undefined);
      setSaved(true);
    } catch (error) {
      if (error instanceof ApplicantProfileError && error.fields.length) {
        setFieldError(error);
      } else {
        setSaveError(
          error instanceof ApplicantProfileError &&
            [502, 503, 504].includes(error.status)
            ? 'connectionError'
            : 'saveError',
        );
      }
    } finally {
      setSaving(false);
    }
  }

  const fields = [
    {
      name: 'name' as const,
      label: t('profile.name'),
      value: profile?.name,
      autoComplete: profile?.type === 'Business' ? 'organization' : 'name',
    },
    {
      name: 'email' as const,
      label: t('profile.email'),
      value: profile?.email,
      type: 'email',
      autoComplete: 'email',
    },
    {
      name: 'phoneNumber' as const,
      label: t('profile.phoneNumber'),
      value: profile?.phoneNumber,
      type: 'tel',
      autoComplete: 'tel-national',
    },
  ];
  const profileFields =
    profile?.type === 'Business'
      ? [
          ...fields,
          {
            name: 'cvrNumber',
            label: t('profile.cvrNumber'),
            value: profile.cvrNumber,
          },
        ]
      : fields;

  const loadMessage =
    loadError === 'unavailable'
      ? t('profile.unavailable')
      : t('profile.loadError');

  return (
    <main className="applicant-profile">
      <title>{t('navigation.profile')}</title>
      <Container maxWidth="md" sx={{ py: { xs: 4, sm: 8 } }}>
        <Typography component="h1" sx={{ mb: 3 }} variant="h4">
          {t('navigation.profile')}
        </Typography>
        <Paper sx={{ p: { xs: 2, sm: 3 } }}>
          {loadError && <Alert severity="error">{loadMessage}</Alert>}
          {!profile && !loadError && (
            <Typography role="status">{t('profile.loading')}</Typography>
          )}
          {saved && <Alert severity="success">{t('profile.saved')}</Alert>}
          {profile && draft && (
            <Box component="form" noValidate onSubmit={save}>
              <Stack spacing={2}>
                {saveError && (
                  <Alert severity="error">
                    {saveError === 'connectionError'
                      ? t('profile.connectionError')
                      : t('profile.saveError')}
                  </Alert>
                )}
                <Box className="applicant-field-grid">
                  {fields.map(({ name, label, type, autoComplete }) => {
                    const invalid = fieldError?.fields.includes(name);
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
                        onChange={(event) =>
                          setDraft({ ...draft, [name]: event.target.value })
                        }
                        required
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
                  <Button
                    disabled={saving}
                    onClick={() => setDraft(undefined)}
                    variant="outlined"
                  >
                    {t('profile.cancel')}
                  </Button>
                </Stack>
              </Stack>
            </Box>
          )}
          {profile && !draft && (
            <>
              <Box
                className="applicant-field-grid"
                component="dl"
                sx={{ my: 3 }}
              >
                {profileFields.map(({ name, label, value }) => (
                  <Box key={name}>
                    <Typography component="dt" sx={{ fontWeight: 600 }}>
                      {label}
                    </Typography>
                    <Typography
                      component="dd"
                      sx={{ m: 0, overflowWrap: 'anywhere' }}
                    >
                      {value}
                    </Typography>
                  </Box>
                ))}
              </Box>
              <Button
                onClick={() => {
                  setFieldError(undefined);
                  setSaveError(undefined);
                  setSaved(false);
                  setDraft(profile);
                }}
                variant="outlined"
              >
                {t('profile.edit')}
              </Button>
            </>
          )}
        </Paper>
      </Container>
    </main>
  );
}
