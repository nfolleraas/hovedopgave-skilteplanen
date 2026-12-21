import { Box, Typography } from '@mui/material';
import { type ReactElement, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Notifications } from '../dashboard-page/notifications.js';

/**
 * Displays the applicant dashboard or the selected application.
 * @returns The main page for the active applicant
 */
export default function HomePage(): ReactElement {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const number = params.get('sag');
  const title = number
    ? t('caseworker.dashboard.case', { number })
    : t('home.title');
  const previous = useRef(number);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(
    /**
     * Announces navigation between the case and dashboard without stealing initial focus.
     * @returns Nothing
     */
    (): void => {
      if (previous.current !== number) heading.current?.focus();
      previous.current = number;
    },
    [number],
  );
  return (
    <Box
      component="main"
      id="main-content"
      sx={{ maxWidth: 850, mx: 'auto', p: { xs: 2, sm: 4 } }}
      tabIndex={-1}
    >
      <title>{`${title} | ${t('common.brandName')}`}</title>
      <Typography
        component="h1"
        data-route-heading=""
        key={title}
        ref={heading}
        sx={{ mb: 4, fontWeight: 600, overflowWrap: 'anywhere' }}
        tabIndex={-1}
        variant="h4"
      >
        {title}
      </Typography>
      <Notifications municipalityId={null} />
    </Box>
  );
}
