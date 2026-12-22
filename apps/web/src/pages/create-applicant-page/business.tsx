import { Alert, Button, Container, Typography } from '@mui/material';
import { type ReactElement, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLoaderData } from 'react-router';
import {
  type CompanyDetails,
  lookupApplicantCompany,
} from '../../api/companies.api.js';
import { reportError } from '../../lib/report-error.js';
import type { AuthSession } from '../../types/auth.types.js';
import ApplicantForm from './applicant-form.js';

/**
 * Configures the shared creation form for business applicants.
 *
 * @returns The business applicant form with a required CVR field.
 */
export default function BusinessApplicantPage(): ReactElement {
  const session = useLoaderData<AuthSession>();
  if (
    session.tokenUse !== 'ONBOARDING' ||
    session.applicantType !== 'Business'
  ) {
    throw new Error('Business registration requires a verified CVR.');
  }
  return (
    <BusinessRegistration cvrNumber={session.cvrNumber} key={session.subject} />
  );
}

/**
 * Loads company details before allowing edits to the business registration.
 * @param props - The verified CVR from the onboarding session.
 * @returns The registration form, lookup progress or a retry action.
 */
function BusinessRegistration({
  cvrNumber,
}: {
  cvrNumber: string;
}): ReactElement {
  const { t } = useTranslation();
  const [company, setCompany] = useState<CompanyDetails>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (failed) return;
    const controller = new AbortController();
    let ignore = false;

    /**
     * Loads company details for the verified CVR and ignores cancelled lookups.
     * @returns A promise resolving after the lookup finishes.
     */
    async function loadCompany(): Promise<void> {
      try {
        const result = await lookupApplicantCompany(
          cvrNumber,
          controller.signal,
        );
        if (!ignore) setCompany(result);
      } catch (error: unknown) {
        if (ignore) return;
        reportError('Applicant CVR lookup failed', error);
        setFailed(true);
      }
    }

    void loadCompany();
    return () => {
      ignore = true;
      controller.abort();
    };
  }, [cvrNumber, failed]);

  if (company)
    return <ApplicantForm applicantType="business" company={company} />;

  const title = t('applicantRegistration.businessTitle');
  return (
    <Container component="main" id="main-content" maxWidth="md" tabIndex={-1}>
      <title>{title}</title>
      <Typography component="h1" sx={{ mt: 5, mb: 3 }} variant="h4">
        {title}
      </Typography>
      <Typography>
        {t('applicantRegistration.cvrNumber')} {cvrNumber}
      </Typography>
      {failed ? (
        <Alert
          action={
            <Button color="inherit" onClick={() => setFailed(false)}>
              {t('applicantRegistration.retry')}
            </Button>
          }
          severity="error"
        >
          {t('applicantRegistration.errors.cvrLookup')}
        </Alert>
      ) : (
        <Typography role="status">
          {t('applicantRegistration.cvrLookup')}
        </Typography>
      )}
    </Container>
  );
}
