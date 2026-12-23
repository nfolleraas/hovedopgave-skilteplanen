import { Alert, Box, Button, Typography } from '@mui/material';
import type { ReactElement } from 'react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useSearchParams } from 'react-router';
import { apiClient } from '../../api/client.api';
import { routePaths } from '../../app/route-paths';
import { usePendingRead } from '../../hooks/use-pending-read';
import { reportError } from '../../lib/report-error.js';
import type { ApplicationType } from '../../types/application.types';
import type { Area } from '../../types/area.types';
import { RoadPermitForm } from '../application-page/create-road-permit';
import type { RoadPermitDraftSnapshot } from '../application-page/create-road-permit/RoadPermitApplication.types';

interface ApplicationDetail {
  caseNumber: string;
  type: ApplicationType;
  status: string;
  canEdit: boolean;
  formValues: RoadPermitDraftSnapshot | null;
  areas?: Area[];
}

/**
 * Requests the authorized details of an application.
 * @param caseNumber - The application case number
 * @returns The saved application details
 */
function getApplicationDetail(caseNumber: string): Promise<ApplicationDetail> {
  return apiClient.get(
    `/applications/${encodeURIComponent(caseNumber)}?view=lookup`,
  );
}

/**
 * Opens owned drafts and corrections for editing, and submitted cases for viewing.
 * @returns The editable form, read-only summary, or loading/error state
 */
export default function ApplicationDetails(): ReactElement {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const caseNumber = params.get('case');
  const [data, setData] = useState<ApplicationDetail>();
  const [error, setError] = useState(false);
  const loadDetail = usePendingRead(getApplicationDetail);
  useEffect(
    /**
     * Loads case details and discards results from obsolete requests.
     * @returns Cleanup that ignores obsolete results
     */
    () => {
      let active = true;
      setData(undefined);
      setError(false);
      if (!caseNumber) {
        setError(true);
        return;
      }
      void loadDetail(caseNumber)
        .then((result) => {
          if (active) setData(result);
        })
        .catch((cause: unknown) => {
          if (!active) return;
          reportError('Failed to load application details.', cause);
          setError(true);
        });
      /**
       * Prevents an obsolete detail request from updating the view.
       * @returns Nothing
       */
      return () => {
        active = false;
      };
    },
    [caseNumber, loadDetail],
  );
  if (
    data?.canEdit &&
    data.status === 'Draft' &&
    data.type !== 'ExcavationPermit'
  ) {
    return (
      <Navigate
        replace
        to={`${routePaths.createRoadPermit}?draft=${encodeURIComponent(data.caseNumber)}`}
      />
    );
  }
  if (!data?.formValues || data.type === 'ExcavationPermit')
    return (
      <Box component="main" id="main-content" sx={{ p: 4 }} tabIndex={-1}>
        <title>{`${t('applicationLookup.details.title')} | ${t('common.brandName')}`}</title>
        <Typography component="h1" variant="h5">
          {t('applicationLookup.details.title')}
        </Typography>
        {error ? (
          <Alert severity="error">
            {t('applicationLookup.details.loadError')}
          </Alert>
        ) : data ? (
          <Alert severity="info">
            {t('applicationLookup.details.noSavedForm')}
          </Alert>
        ) : (
          <Typography role="status">
            {t('applicationLookup.details.loading')}
          </Typography>
        )}
        <Button
          component={Link}
          sx={{ borderColor: 'primary.main', mt: 2 }}
          to={routePaths.applicationOverview}
          variant="outlined"
        >
          {t('applicationReview.details.back')}
        </Button>
      </Box>
    );
  const revision = data.canEdit && data.status === 'ChangeRequired';

  return (
    <>
      <Box sx={{ px: 4, pt: 2 }}>
        <Button
          component={Link}
          sx={{ borderColor: 'primary.main' }}
          to={routePaths.applicationOverview}
          variant="outlined"
        >
          {t('applicationReview.details.back')}
        </Button>
        {revision && (
          <Typography>{t('applicationLookup.details.revision')}</Typography>
        )}
      </Box>
      <RoadPermitForm
        applicationType={data.type}
        caseNumber={data.caseNumber}
        draft={data.formValues}
        key={data.caseNumber}
        readOnly={!data.canEdit}
        revision={revision}
        savedAreas={data.areas}
      />
    </>
  );
}
