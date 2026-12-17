import { Alert, Autocomplete, Button, Stack, TextField } from '@mui/material';
import { type ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiClient } from '../../../api/client.api.js';
import type { Municipality } from '../../../api/municipalities.api.js';
import { setLoginService } from '../../../utils/login-result.js';

/**
 * Checks the identity and display name of an untrusted municipality choice.
 * @param value - One item received from the municipality API.
 * @returns Whether the item has a positive integer ID and a non-empty name.
 */
function isMunicipalityChoice(value: unknown): value is Municipality {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'number' &&
    Number.isSafeInteger(value.id) &&
    value.id > 0 &&
    'name' in value &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0
  );
}

/**
 * Loads municipality choices and starts login for the selected municipality.
 * @returns The municipality selector and login action.
 */
export function MunicipalityLogin(): ReactElement {
  const { t } = useTranslation();
  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);
  const [selectedMunicipality, setSelectedMunicipality] =
    useState<Municipality | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [loadErrorDismissed, setLoadErrorDismissed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  /* biome-ignore lint/correctness/useExhaustiveDependencies: Retrying aborts the previous request. */ // react-doctor-disable-next-line react-doctor/no-set-state-after-await-in-effect
  useEffect(() => {
    const controller = new AbortController();

    /**
     * Retrieves configured municipality login choices and reports loading failures.
     * @returns A promise that resolves after updating the dropdown state.
     */
    async function loadMunicipalities(): Promise<void> {
      setLoading(true);
      setFailed(false);
      setLoadErrorDismissed(false);
      try {
        const choices = await apiClient.get<unknown>(
          '/auth/municipality/choices',
          controller.signal,
        );
        if (!Array.isArray(choices) || !choices.every(isMunicipalityChoice)) {
          throw new Error('Invalid municipality response.');
        }
        if (!controller.signal.aborted) setMunicipalities(choices);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        // Only the active request may clear loading in finally.
        // react-doctor-disable-next-line react-doctor/no-loading-flag-reset-outside-finally
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadMunicipalities();
    return () => controller.abort();
  }, [attempt]);

  /**
   * Starts login after the selected municipality has been confirmed.
   * @returns Nothing.
   */
  function startLogin(): void {
    if (selectedMunicipality) {
      setLoginService(
        t('login.municipalityService', {
          municipality: selectedMunicipality.name,
        }),
      );
      window.location.assign(
        `/api/auth/municipality/start?municipalityId=${selectedMunicipality.id}`,
      );
    }
  }

  return (
    <Stack
      spacing={3}
      sx={{ alignItems: 'center', border: 1, borderColor: 'divider', p: 3 }}
    >
      <Stack spacing={2} sx={{ maxWidth: 360, width: '100%', mx: 'auto' }}>
        <Autocomplete
          autoHighlight
          disabled={failed}
          fullWidth
          getOptionLabel={(municipality) => municipality.name}
          id="municipality-search"
          loading={loading}
          loadingText={t('permit.municipality.loading')}
          noOptionsText={t('permit.municipality.noMatches')}
          onChange={(_event, municipality) =>
            setSelectedMunicipality(municipality)
          }
          openOnFocus
          options={municipalities}
          renderInput={(params) => (
            <TextField
              {...params}
              helperText={t('login.municipalityHelp')}
              label={t('permit.municipality.search')}
            />
          )}
          value={selectedMunicipality}
        />
        <Button
          disabled={!selectedMunicipality || loading || failed}
          onClick={startLogin}
          variant="contained"
        >
          {t('login.continueMunicipalityLogin')}
        </Button>
        {failed && (
          <>
            {!loadErrorDismissed && (
              <Alert
                closeText={t('login.closeAlert')}
                onClose={() => setLoadErrorDismissed(true)}
                severity="error"
              >
                {t('permit.municipality.loadError')}
              </Alert>
            )}
            <Button onClick={() => setAttempt(attempt + 1)} variant="outlined">
              {t('permit.municipality.retry')}
            </Button>
          </>
        )}
      </Stack>
    </Stack>
  );
}
