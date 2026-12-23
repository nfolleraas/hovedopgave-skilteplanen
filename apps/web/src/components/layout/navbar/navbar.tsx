import AccountCircleOutlinedIcon from '@mui/icons-material/AccountCircleOutlined';
import {
  Alert,
  AppBar,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  ListSubheader,
  Menu,
  MenuItem,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { type ReactElement, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Link,
  matchPath,
  useLocation,
  useRevalidator,
  useRouteLoaderData,
} from 'react-router';
import { logout } from '../../../api/auth.api.js';
import {
  dashboardPath,
  protectedRouteId,
  routePaths,
} from '../../../app/route-paths.js';
import type { AuthSession } from '../../../types/auth.types.js';

/**
 * Renders translated navigation, marks the active section, and provides session actions.
 * @returns The navbar, user menu, and logout dialog.
 */
export default function Navbar(): ReactElement {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  const session = useRouteLoaderData<AuthSession>(protectedRouteId);
  const dashboard = dashboardPath(session);
  const { revalidate } = useRevalidator();
  const isAuthenticated = session?.tokenUse === 'ACCESS';
  const [logoutState, setLogoutState] = useState<'idle' | 'pending' | 'failed'>(
    'idle',
  );
  const theme = useTheme();
  const desktop = useMediaQuery(theme.breakpoints.up('md'));
  const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
  const menuOpen = Boolean(menuAnchor);
  const currentLanguage = i18n.resolvedLanguage ?? i18n.language;
  /**
   * Changes the interface language and closes the user menu.
   * @param language - The selected interface language.
   * @returns Nothing.
   */
  function selectLanguage(language: 'en' | 'da'): void {
    void i18n.changeLanguage(language);
    setMenuAnchor(null);
  }

  /**
   * Ends the session and lets the protected route loader return to login.
   * @returns A promise that resolves after logout and session revalidation.
   */
  async function signOut(): Promise<void> {
    if (logoutState === 'pending') return;
    setMenuAnchor(null);
    setLogoutState('pending');
    try {
      await logout();
      await revalidate();
      setLogoutState('idle');
    } catch {
      setLogoutState('failed');
    }
  }

  /**
   * Closes the logout error dialog after the request finishes.
   * @returns Nothing.
   */
  function closeLogoutDialog(): void {
    if (logoutState === 'failed') setLogoutState('idle');
  }

  const navigationItems = [
    { label: t('caseworker.dashboard.title'), path: dashboard },
    {
      label: t('applicationLookup.title'),
      path: routePaths.applicationOverview,
    },
  ];
  if (session?.actor !== 'CASE_WORKER') {
    navigationItems.push({
      label: t('navigation.application'),
      path: routePaths.application,
    });
  }
  const activeTab = navigationItems.findIndex(
    (item) =>
      matchPath(
        { path: item.path, end: item.path === routePaths.home },
        pathname,
      ) !== null ||
      // Caseworkers open the review pages from the application overview.
      (item.path === routePaths.applicationOverview &&
        matchPath(
          { path: routePaths.reviewApplication, end: false },
          pathname,
        ) !== null),
  );

  const userMenu = (
    <>
      <IconButton
        aria-controls={menuOpen ? 'user-menu' : undefined}
        aria-expanded={menuOpen ? 'true' : undefined}
        aria-haspopup="menu"
        aria-label={t('navigation.openUserMenu')}
        color="inherit"
        onClick={(event) => setMenuAnchor(event.currentTarget)}
        sx={{ minWidth: 44, minHeight: 44 }}
      >
        <AccountCircleOutlinedIcon fontSize="large" />
        <Box component="span" sx={{ fontSize: 14, ml: 1 }}>
          {t('navigation.profile')} ⌄
        </Box>
      </IconButton>
      <Menu
        anchorEl={menuAnchor}
        id="user-menu"
        onClose={() => setMenuAnchor(null)}
        open={menuOpen}
      >
        {isAuthenticated && (
          <MenuItem
            component={Link}
            onClick={() => setMenuAnchor(null)}
            to={routePaths.profile}
          >
            {t('navigation.profile')}
          </MenuItem>
        )}
        {isAuthenticated && (
          <MenuItem onClick={() => setMenuAnchor(null)}>
            {t('navigation.settings')}
          </MenuItem>
        )}
        {isAuthenticated && (
          <MenuItem onClick={signOut}>{t('navigation.logOut')}</MenuItem>
        )}
        {isAuthenticated && <Divider />}
        <ListSubheader>{t('navigation.language')}</ListSubheader>
        <MenuItem
          aria-checked={currentLanguage.startsWith('da')}
          onClick={() => selectLanguage('da')}
          role="menuitemradio"
          selected={currentLanguage.startsWith('da')}
        >
          <Box
            aria-hidden="true"
            component="span"
            sx={{ fontSize: '1.25rem', mr: 1.5 }}
          >
            🇩🇰
          </Box>
          {t('navigation.danish')}
        </MenuItem>
        <MenuItem
          aria-checked={currentLanguage.startsWith('en')}
          onClick={() => selectLanguage('en')}
          role="menuitemradio"
          selected={currentLanguage.startsWith('en')}
        >
          <Box
            aria-hidden="true"
            component="span"
            sx={{ fontSize: '1.25rem', mr: 1.5 }}
          >
            🇬🇧
          </Box>
          {t('navigation.english')}
        </MenuItem>
      </Menu>
    </>
  );

  return (
    <>
      <AppBar
        color="primary"
        component="header"
        elevation={0}
        position="static"
        sx={{ color: 'common.white' }}
      >
        <Toolbar
          sx={{
            columnGap: { xs: 1, md: 3 },
            rowGap: 1,
            flexWrap: { xs: 'wrap', sm: 'nowrap' },
            minHeight: 76,
            justifyContent: 'space-between',
            px: { xs: 2, sm: 3 },
            py: { xs: 1, sm: 0 },
          }}
        >
          <Box
            aria-label={t('navigation.goToDashboard')}
            component={Link}
            sx={{
              display: 'block',
              flexShrink: 0,
              maxWidth: { xs: 'calc(100% - 64px)', sm: 'none' },
              width: 280,
            }}
            to={dashboard}
          >
            <Box
              alt={t('common.brandName')}
              component="img"
              src="/Logo/Logo.webp"
              sx={{
                display: 'block',
                height: 44,
                // Crop the transparent padding above and below the artwork.
                objectFit: 'cover',
                width: '100%',
              }}
            />
          </Box>

          {!desktop && userMenu}
          <Box
            aria-label={t('navigation.main')}
            component="nav"
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              minWidth: 0,
              flex: { xs: '0 0 100%', md: '1 1 auto' },
              mr: { lg: 12 },
            }}
          >
            {navigationItems.map((item, index) => (
              <Box
                aria-current={
                  index === activeTab
                    ? pathname === item.path
                      ? 'page'
                      : 'location'
                    : undefined
                }
                component={Link}
                key={item.path}
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  minHeight: 48,
                  minWidth: 0,
                  // Keeps all tabs on one row on a 412 px wide phone.
                  px: { xs: 1.5, md: 2 },
                  color: 'common.white',
                  fontWeight: 600,
                  overflowWrap: 'anywhere',
                  fontSize: '0.875rem',
                  borderBottom: '2px solid',
                  borderColor:
                    index === activeTab ? 'common.white' : 'transparent',
                  boxSizing: 'border-box',
                  textDecoration: 'none',
                  '&:hover': {
                    textDecoration: 'underline',
                    textUnderlineOffset: '0.3em',
                  },
                }}
                to={item.path}
              >
                {item.label}
              </Box>
            ))}
          </Box>

          {desktop && userMenu}
        </Toolbar>
      </AppBar>
      <Dialog
        aria-labelledby="logout-dialog-title"
        onClose={closeLogoutDialog}
        open={logoutState !== 'idle'}
      >
        <DialogTitle id="logout-dialog-title">
          {t('navigation.logOut')}
        </DialogTitle>
        <DialogContent>
          {logoutState === 'pending' && (
            <Box
              role="status"
              sx={{ display: 'flex', alignItems: 'center', gap: 2 }}
            >
              <CircularProgress aria-hidden="true" size={20} />
              <Typography>{t('login.signingOut')}</Typography>
            </Box>
          )}
          {logoutState === 'failed' && (
            <Alert severity="error">{t('login.logoutFailed')}</Alert>
          )}
        </DialogContent>
        {logoutState === 'failed' && (
          <DialogActions>
            <Button autoFocus onClick={closeLogoutDialog}>
              {t('login.closeLogout')}
            </Button>
            <Button onClick={signOut}>{t('login.retryLogout')}</Button>
          </DialogActions>
        )}
      </Dialog>
    </>
  );
}
