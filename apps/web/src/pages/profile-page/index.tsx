import { Alert, Container, Paper, Typography } from '@mui/material';
import { type FormEvent, type ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLoaderData } from 'react-router';
import {
  getProfile,
  ProfileError,
  type ProfileInput,
  type UserProfile,
  updateProfile,
} from '../../api/current-user.api.js';
import type { AuthSession } from '../../types/auth.types.js';
import { applicantInputFocusStyles } from '../create-applicant-page/applicant-styles.js';
import ProfileEditForm, { type ProfileSaveError } from './profile-edit-form.js';
import ProfileOverview from './profile-overview.js';

/**
 * Checks whether the normalized draft differs from the saved profile.
 * @param profile - Saved profile, if loaded
 * @param changes - Normalized draft, if editing
 * @returns Whether there are editable changes to save
 */
function hasProfileChanges(
  profile: UserProfile | undefined,
  changes: ProfileInput | undefined,
): boolean {
  if (!profile || !changes) return false;
  return (
    changes.name !== profile.name ||
    changes.email !== profile.email ||
    changes.phoneNumber !== profile.phoneNumber
  );
}

/**
 * Resets the profile and draft when the signed-in account changes.
 *
 * @returns The profile page with read and edit states.
 */
export default function ProfilePage(): ReactElement {
  const session = useLoaderData<AuthSession>();
  return (
    <AccountProfile
      actor={session.actor}
      key={`${session.actor}:${session.subject}`}
    />
  );
}

type ProfileLoadError = 'unavailable' | 'loadError';

/**
 * Shows the loading status or explains why the profile could not load.
 * @param props - The load error, if the request failed.
 * @returns The loading message or error alert.
 */
function ProfileLoadStatus({
  error,
}: {
  error?: ProfileLoadError;
}): ReactElement {
  const { t } = useTranslation();
  if (!error) {
    return <Typography role="status">{t('profile.loading')}</Typography>;
  }

  return (
    <Alert severity="error">
      {error === 'unavailable'
        ? t('profile.unavailable')
        : t('profile.loadError')}
    </Alert>
  );
}

/**
 * Loads and edits the signed-in user's contact details.
 * @param props - The actor authorized by the protected route.
 * @returns The account overview or edit form.
 */
function AccountProfile({
  actor,
}: {
  actor: AuthSession['actor'];
}): ReactElement {
  const { t } = useTranslation();
  const [profile, setProfile] = useState<UserProfile>();
  const [draft, setDraft] = useState<UserProfile>();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loadError, setLoadError] = useState<ProfileLoadError>();
  const [saveError, setSaveError] = useState<ProfileSaveError>();
  const [fieldError, setFieldError] = useState<ProfileError>();

  useEffect(() => {
    const controller = new AbortController();
    getProfile(actor, controller.signal)
      .then(setProfile)
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(
            error instanceof ProfileError && error.status === 404
              ? 'unavailable'
              : 'loadError',
          );
        }
      });
    return () => controller.abort();
  }, [actor]);

  const changes = draft && {
    name: actor === 'CASE_WORKER' ? draft.name : draft.name.trim(),
    email:
      actor === 'CASE_WORKER' ? draft.email : draft.email.trim().toLowerCase(),
    phoneNumber: draft.phoneNumber?.trim(),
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
      setProfile(await updateProfile(actor, changes));
      setDraft(undefined);
      setSaved(true);
    } catch (error) {
      if (error instanceof ProfileError && error.fields.length) {
        setFieldError(error);
      } else {
        setSaveError(
          error instanceof ProfileError &&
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
      readOnly: actor === 'CASE_WORKER',
      value: profile?.name,
      autoComplete: profile?.type === 'Business' ? 'organization' : 'name',
    },
    {
      name: 'email' as const,
      label: t('profile.email'),
      readOnly: actor === 'CASE_WORKER',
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
  ].filter(
    (field) => field.name !== 'phoneNumber' || actor !== 'ADMINISTRATOR',
  );

  return (
    <main id="main-content" tabIndex={-1}>
      <title>{t('navigation.profile')}</title>
      <Container
        maxWidth="md"
        sx={[{ py: { xs: 4, sm: 8 } }, applicantInputFocusStyles]}
      >
        <Typography component="h1" sx={{ mb: 3 }} variant="h4">
          {t('navigation.profile')}
        </Typography>
        <Paper sx={{ p: { xs: 2, sm: 3 } }}>
          {!profile && <ProfileLoadStatus error={loadError} />}
          {profile && actor === 'CASE_WORKER' && (
            <Alert severity="info">{t('profile.managedIdentity')}</Alert>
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
