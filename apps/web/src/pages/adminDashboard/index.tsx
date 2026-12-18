import AccountBalanceOutlined from '@mui/icons-material/AccountBalanceOutlined';
import type DashboardOutlined from '@mui/icons-material/DashboardOutlined';
import GroupsOutlined from '@mui/icons-material/GroupsOutlined';
import PersonAddOutlined from '@mui/icons-material/PersonAddOutlined';
import SettingsOutlined from '@mui/icons-material/SettingsOutlined';
import { Stack, Typography } from '@mui/material';
import type { ReactElement } from 'react';
import { Link } from 'react-router';
import { routes } from '../../app/router';

type AdminBoxProps = {
  Icon: typeof DashboardOutlined;
  Title: string;
  Detail: string;
  Route: string;
};

/**
 * Renders a linked dashboard card for an administration task.
 * @param props - The icon, title, description, and destination.
 * @returns The administration link.
 */
export function AdminCard({
  Icon,
  Route,
  Title,
  Detail,
}: AdminBoxProps): ReactElement {
  return (
    <Stack
      component={Link}
      sx={{
        boxSizing: 'border-box',
        width: { xs: '100%', sm: 240 },
        minWidth: 0,
        overflowWrap: 'anywhere',
        p: 3,
        gap: 0.75,
        borderRadius: '12px',
        textDecoration: 'none',
        color: '#212121',
        bgcolor: '#FFFFFF',
        border: '1px solid #DCE4ED',
        boxShadow: '0 3px 12px rgba(18, 75, 122, 0.08)',
        '@media (prefers-reduced-motion: no-preference)': {
          transition:
            'background-color 160ms, color 160ms, border-color 160ms, box-shadow 160ms',
        },
        '&:hover, &:focus-visible': {
          bgcolor: '#EDF5FF',
          color: '#124B7A',
          borderColor: '#1562AD',
          boxShadow: '0 6px 18px rgba(18, 75, 122, 0.16)',
          transform: 'scale(1.2) 10s ease-in',
          transition: 'scale',
        },
        '&:focus-visible': {
          outline: '3px solid #1562AD',
          outlineOffset: 3,
        },
      }}
      to={Route}
    >
      <Icon aria-hidden sx={{ color: '#1562AD', fontSize: 30, mb: 1 }} />
      <Typography component="span" sx={{ fontWeight: 600 }} variant="h6">
        {Title}
      </Typography>
      <Typography color="#616161" variant="body2">
        {Detail}
      </Typography>
    </Stack>
  );
}

/**
 * Displays the available administration tasks.
 * @returns The responsive dashboard cards.
 */
export function adminDashboard(): ReactElement {
  const AdminCards: AdminBoxProps[] = [
    {
      Icon: AccountBalanceOutlined,
      Title: 'Opret kommune',
      Detail: 'Tilføj en ny kommune',
      Route: routes.createMunicipality,
    },
    {
      Icon: PersonAddOutlined,
      Title: 'Opret administrator',
      Detail: 'Tilføj en ny administrator',
      Route: routes.createAdministrator,
    },
    {
      Icon: GroupsOutlined,
      Title: 'Sagsbehandlere',
      Detail: 'Administrer sagsbehandlere',
      Route: '/admin/sagsbehandlere',
    },
    {
      Icon: SettingsOutlined,
      Title: 'Indstillinger',
      Detail: 'Tilpas dine indstillinger',
      Route: '/admin/indstillinger',
    },
  ];

  return (
    <Stack
      sx={{
        minHeight: '100vh',
        justifyContent: 'center',
        alignContent: 'center',
        gap: 2,
        p: { xs: 2, sm: 3 },
        flexDirection: 'row',
        flexWrap: 'wrap',
      }}
    >
      {AdminCards.map((card) => (
        <AdminCard key={card.Route} {...card} />
      ))}
    </Stack>
  );
}
