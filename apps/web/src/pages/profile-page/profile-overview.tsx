import { Box, Button, Typography } from '@mui/material';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApplicantProfile } from '../../api/applicants.api.js';
import { applicantFieldGridStyles } from '../create-applicant-page/applicant-styles.js';

interface ProfileOverviewProps {
  fields: { name: string; label: string; value?: string }[];
  profile: ApplicantProfile;
  onEdit: () => void;
}

/**
 * Displays the saved profile, including the CVR number for a business.
 * @param props - Display fields, saved profile, and callback to start editing
 * @returns The read-only profile and edit button
 */
export default function ProfileOverview({
  fields,
  profile,
  onEdit,
}: ProfileOverviewProps): ReactElement {
  const { t } = useTranslation();
  const profileFields =
    profile.type === 'Business'
      ? [
          ...fields,
          {
            name: 'cvrNumber',
            label: t('profile.cvrNumber'),
            value: profile.cvrNumber,
          },
        ]
      : fields;

  return (
    <>
      <Box component="dl" sx={[applicantFieldGridStyles, { my: 3 }]}>
        {profileFields.map(({ name, label, value }) => (
          <Box key={name}>
            <Typography component="dt" sx={{ fontWeight: 600 }}>
              {label}
            </Typography>
            <Typography component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>
              {value}
            </Typography>
          </Box>
        ))}
      </Box>
      <Button onClick={onEdit} variant="outlined">
        {t('profile.edit')}
      </Button>
    </>
  );
}
