import { Button, Stack, Typography } from '@mui/material';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { routePaths } from '../../app/route-paths.js';

type OverviewProps = {
  title: string;
  action?: ReactElement;
  list: ReactElement | null;
  children: ReactNode;
};

/**
 * Displays an administration section with navigation, actions, and a list.
 * @param props - The section title, list, and page-specific content.
 * @returns The section with a link back to the dashboard.
 */
export default function Overview({
  title,
  action,
  list,
  children,
}: OverviewProps): ReactElement {
  const { t } = useTranslation();
  return (
    <Stack
      component="main"
      id="main-content"
      sx={{
        width: { xs: '100%', sm: '90%', lg: '75%' },
        mx: 'auto',
        boxSizing: 'border-box',
        px: { xs: 2, sm: 0 },
        py: 4,
        gap: 3,
        alignItems: 'flex-start',
      }}
      tabIndex={-1}
    >
      <title>{`${title}`}</title>
      <Button
        component={Link}
        to={routePaths.adminDashboard}
        variant="outlined"
      >
        {t('admin.back')}
      </Button>
      <Stack
        direction="row"
        sx={{
          width: '100%',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 2,
        }}
      >
        <Typography component="h1" variant="h4">
          {title}
        </Typography>
        {action}
      </Stack>
      {children}
      {list}
    </Stack>
  );
}
