import { Alert, Box, Button, Typography } from '@mui/material';
import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router';
import { apiClient } from '../../api/client.api';
import { routes } from '../../app/router';
import type { ApplicationType } from '../../types/application.types';
import { RoadPermitForm } from '../application-page/create-road-permit';
import type { RoadPermitDraftSnapshot } from '../application-page/create-road-permit/RoadPermitApplication.types';

interface ApplicationDetail {
  caseNumber: string;
  type: ApplicationType;
  status: string;
  canEdit: boolean;
  formValues: RoadPermitDraftSnapshot | null;
}

/**
 * Opens owned drafts and corrections for editing, and submitted cases for viewing.
 * @returns The editable form, read-only form, or loading/error state
 */
export default function ApplicationDetails() {
  const [params] = useSearchParams();
  const caseNumber = params.get('case');
  const [data, setData] = useState<ApplicationDetail>();
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    setData(undefined);
    setError(false);
    if (!caseNumber) {
      setError(true);
      return;
    }
    void apiClient
      .get<ApplicationDetail>(`/applications/${encodeURIComponent(caseNumber)}`)
      .then(
        (result) => {
          if (active) setData(result);
        },
        () => {
          if (active) setError(true);
        },
      );
    return () => {
      active = false;
    };
  }, [caseNumber]);
  if (
    data?.canEdit &&
    data.status === 'Draft' &&
    data.type !== 'ExcavationPermit'
  ) {
    return (
      <Navigate
        replace
        to={`${routes.createRoadPermit}?draft=${encodeURIComponent(data.caseNumber)}`}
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
        <Button component={Link} to={routes.applicationOverview}>
          Tilbage til ansøgninger
        </Button>
      </Box>
    );
  return (
    <>
      <Box sx={{ px: 4, pt: 2 }}>
        <Button component={Link} to={routes.applicationOverview}>
          Tilbage til ansøgninger
        </Button>
        <Typography>
          {data.canEdit
            ? 'Ret ansøgningen og indsend den igen.'
            : 'Ansøgningen vises skrivebeskyttet.'}
        </Typography>
      </Box>
      <RoadPermitForm
        applicationType={data.type}
        caseNumber={data.caseNumber}
        draft={data.formValues}
        key={data.caseNumber}
        readOnly={!data.canEdit}
        revision={data.canEdit && data.status === 'ChangeRequired'}
      />
    </>
  );
}
