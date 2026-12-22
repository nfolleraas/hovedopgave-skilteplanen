import { Alert, Box, Button, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router';
import { getApplicationScopes } from '../../api/applicationLookup.api';
import { apiClient } from '../../api/client.api';
import { routePaths } from '../../app/route-paths';
import { usePendingRead } from '../../hooks/use-pending-read';
import type { ApplicationType } from '../../types/application.types';
import type { Area } from '../../types/area.types';
import { RoadPermitForm } from '../application-page/create-road-permit';
import type { RoadPermitDraftSnapshot } from '../application-page/create-road-permit/RoadPermitApplication.types';

interface ApplicationDetail {
  caseNumber: string;
  type: ApplicationType;
  status: string;
  canEdit: boolean;
  summaryOnly?: boolean;
  formValues: RoadPermitDraftSnapshot | null;
  areas?: Area[];
}

/**
 * Requests the authorized details of an application.
 * @param caseNumber - The application case number
 * @returns The saved application details
 */
function getApplicationDetail(caseNumber: string): Promise<ApplicationDetail> {
  return apiClient.get(`/applications/${encodeURIComponent(caseNumber)}`);
}

/**
 * Opens owned drafts and corrections for editing, and submitted cases for viewing.
 * @returns The editable form, read-only form, or loading/error state
 */
export default function ApplicationDetails() {
  const [params] = useSearchParams();
  const caseNumber = params.get('case');
  const { state } = useLocation();
  const applicantView =
    typeof state?.applicantView === 'boolean' ? state.applicantView : undefined;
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
        .then(
          /**
           * Uses the authorized detail or the overview's display hint for older APIs.
           * @param result - The authorized application detail
           * @returns A promise that resolves after setting the view
           */
          async (result) => {
            if (!active) return;
            const summaryOnly =
              result.summaryOnly ??
              (!result.canEdit &&
                result.formValues !== null &&
                result.type !== 'ExcavationPermit' &&
                (applicantView ??
                  !(await getApplicationScopes()).includes('all')));
            if (active) setData({ ...result, summaryOnly });
          },
        )
        .catch(
          /**
           * Reports a failure to load the application or its viewing mode.
           * @returns Nothing
           */
          () => {
            if (active) setError(true);
          },
        );
      /**
       * Prevents an obsolete detail request from updating the view.
       * @returns Nothing
       */
      return () => {
        active = false;
      };
    },
    [applicantView, caseNumber, loadDetail],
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
        <title>Vis ansøgning | Skilteplanen</title>
        <Typography component="h1" variant="h5">
          Vis ansøgning
        </Typography>
        {error ? (
          <Alert severity="error">
            Ansøgningen kunne ikke åbnes. Den findes ikke, eller du har ikke
            adgang.
          </Alert>
        ) : data ? (
          <Alert severity="info">
            Denne ansøgning har ikke et gemt formulargrundlag, der kan vises.
          </Alert>
        ) : (
          <Typography role="status">Henter ansøgning…</Typography>
        )}
        <Button
          component={Link}
          sx={{ borderColor: 'primary.main', mt: 2 }}
          to={routePaths.applicationOverview}
          variant="outlined"
        >
          Tilbage til ansøgninger
        </Button>
      </Box>
    );
  const revision = data.canEdit && data.status === 'ChangeRequired';
  const outlinedBack = data.summaryOnly || revision;

  return (
    <>
      <Box sx={{ px: 4, pt: 2 }}>
        <Button
          component={Link}
          sx={outlinedBack ? { borderColor: 'primary.main' } : undefined}
          to={routePaths.applicationOverview}
          variant={outlinedBack ? 'outlined' : 'text'}
        >
          Tilbage til ansøgninger
        </Button>
        {!data.summaryOnly && (
          <Typography>
            {data.canEdit
              ? 'Ret ansøgningen og indsend den igen.'
              : 'Ansøgningen vises skrivebeskyttet.'}
          </Typography>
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
        summaryOnly={data.summaryOnly}
      />
    </>
  );
}
