import { Alert, Button, Stack, TextField } from '@mui/material';
import { isAxiosError } from 'axios';
import { type FormEvent, type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getSession, login } from '../../../api/auth.api.js';
import type { AuthSession } from '../../../types/auth.types.js';

type AdminLoginProps = {
  onLogin: (session: AuthSession) => void;
};

/**
 * Renders the administrator credential form and reports its login result.
 * @param props - The callback for a verified administrator session.
 * @returns The administrator login form.
 */
export function AdminLogin({ onLogin }: AdminLoginProps): ReactElement {
  const { t } = useTranslation();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  /**
   * Submits the credentials and reads the resulting browser session.
   * @param event - The administrator form submission.
   * @returns A promise that resolves after the login attempt.
   */
  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      await login(new FormData(event.currentTarget));
      const session = await getSession();
      if (session?.actor !== 'ADMINISTRATOR' || session.tokenUse !== 'ACCESS') {
        setError(t('login.sessionUnavailable'));
        return;
      }
      onLogin(session);
    } catch (failure) {
      const status = isAxiosError(failure)
        ? failure.response?.status
        : undefined;
      if (status === 400 || status === 401 || status === 403) {
        setError(t('login.invalidCredentials'));
      } else if (status === 429) {
        setError(t('login.tryLater'));
      } else {
        setError(
          t('login.providerUnavailable', {
            service: t('login.administratorService'),
          }),
        );
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <Stack
      spacing={3}
      sx={{ alignItems: 'center', border: 1, borderColor: 'divider', p: 3 }}
    >
      <Stack
        component="form"
        onSubmit={submit}
        spacing={2}
        sx={{ maxWidth: 360, width: '100%', mx: 'auto' }}
      >
        <TextField
          autoComplete="username"
          label={t('login.email')}
          name="email"
          required
          type="email"
        />
        <TextField
          autoComplete="current-password"
          label={t('login.password')}
          name="password"
          required
          type="password"
        />
        {error && (
          <Alert
            closeText={t('login.closeAlert')}
            onClose={() => setError('')}
            severity="error"
          >
            {error}
          </Alert>
        )}
        <Button disabled={pending} type="submit" variant="contained">
          {pending ? t('login.signingIn') : t('login.title')}
        </Button>
      </Stack>
    </Stack>
  );
}
