import { Alert, Container, Paper, Typography } from '@mui/material';
import { type FormEvent, type ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  type ApplicantProfile,
  ApplicantProfileError,
  type ApplicantProfileInput,
  getApplicantProfile,
  updateApplicantProfile,
} from '../../api/applicants.api.js';
import { applicantInputFocusStyles } from '../../lib/applicant-input-styles.js';
import ProfileEditForm, { type ProfileSaveError } from './profile-edit-form.js';
import ProfileOverview from './profile-overview.js';

/**
 * Checks whether the normalized draft differs from the saved profile.
 * @param profile - Saved profile, if loaded
 * @param changes - Normalized draft, if editing
 * @returns Whether there are editable changes to save
 */
function hasProfileChanges(
  profile: ApplicantProfile | undefined,
  changes: ApplicantProfileInput | undefined,
): boolean {
  if (!profile || !changes) return false;
  return (
    changes.name !== profile.name ||
    changes.email !== profile.email ||
    changes.phoneNumber !== profile.phoneNumber
  );
}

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
  const [saveError, setSaveError] = useState<ProfileSaveError>();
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
  const hasChanges = hasProfileChanges(profile, changes);

  /**
   * Submits edits and displays field errors or the saved profile.
   *
   * @param event - Submit event containing the edited profile fields.
   * @returns A promise that resolves after the save attempt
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
  const loadMessage =
    loadError === 'unavailable'
      ? t('profile.unavailable')
      : t('profile.loadError');

  return (
    <main className="applicant-profile" id="main-content" tabIndex={-1}>
      <title>{t('navigation.profile')}</title>
      <Container
        maxWidth="md"
        sx={[{ py: { xs: 4, sm: 8 } }, applicantInputFocusStyles]}
      >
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
            <ProfileEditForm
              draft={draft}
              fieldError={fieldError}
              fields={fields}
              hasChanges={hasChanges}
              onCancel={() => setDraft(undefined)}
              onChange={(name, value) => setDraft({ ...draft, [name]: value })}
              onSave={save}
              saveError={saveError}
              saving={saving}
            />
          )}
          {profile && !draft && (
            <ProfileOverview
              fields={fields}
              onEdit={() => {
                setFieldError(undefined);
                setSaveError(undefined);
                setSaved(false);
                setDraft(profile);
              }}
              profile={profile}
            />
          )}
        </Paper>
      </Container>
    </main>
  );
}
