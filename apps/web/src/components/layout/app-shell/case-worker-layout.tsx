import {
  Alert,
  Box,
  List,
  ListItemButton,
  ListItemText,
  Typography,
} from '@mui/material';
import type { ReactElement, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { generatePath, Link, useParams } from 'react-router';
import { routePaths } from '../../../app/route-paths.js';
import SidebarLayout from './sidebar-layout.js';

/**
 * Focuses the heading when a different page or municipality is shown so
 * keyboard and screen reader users have the new page context.
 * @param heading - The heading to focus when mounted
 * @returns Nothing
 */
function focusHeading(heading: HTMLHeadingElement | null): void {
  heading?.focus();
}

interface CaseWorkerLayoutProps {
  title: string;
  section: 'dashboard' | 'municipality' | 'municipalityEdit' | 'caseWorkers';
  renderContent: (municipalityId: number) => ReactNode;
}

/**
 * Renders the shared sidebar and supplies a valid municipality ID to the page.
 * @param props - The title, active navigation section, and content renderer
 * @returns The caseworker page layout
 */
export default function CaseWorkerLayout({
  title,
  section,
  renderContent,
}: CaseWorkerLayoutProps): ReactElement {
  const { t } = useTranslation();
  const { municipalityId } = useParams();
  const editing = section === 'municipalityEdit';
  const listing = section === 'caseWorkers';
  const id = Number(municipalityId);
  const validId =
    /^\d+$/.test(municipalityId ?? '') && id > 0 && id <= 2147483647;
  const params = { municipalityId: String(id) };
  const listPath = generatePath(routePaths.caseWorkerList, params);
  const editPath = generatePath(routePaths.updateMunicipality, params);

  return (
    <SidebarLayout
      menuLabel={t('caseworker.openMenu')}
      renderSidebar={
        /**
         * Renders the links for the selected municipality.
         * @param onNavigate - A callback for closing the mobile drawer
         * @returns The sidebar navigation
         */
        (onNavigate) => (
          <>
            <Typography sx={{ px: 2, py: 2 }} variant="h6">
              {t('caseworker.title')}
            </Typography>

            <List aria-label={t('caseworker.title')} component="nav">
              {validId && (
                <ListItemButton
                  aria-current={section === 'dashboard' ? 'page' : undefined}
                  component={Link}
                  onClick={onNavigate}
                  selected={section === 'dashboard'}
                  to={generatePath(routePaths.dashboard, params)}
                >
                  <ListItemText primary={t('caseworker.dashboard.overview')} />
                </ListItemButton>
              )}
              {validId && (
                <ListItemButton
                  aria-current={editing ? 'page' : undefined}
                  component={Link}
                  onClick={onNavigate}
                  selected={editing}
                  to={editPath}
                >
                  <ListItemText primary={t('municipality.update.title')} />
                </ListItemButton>
              )}
              {validId && (
                <ListItemButton
                  aria-current={listing ? 'page' : undefined}
                  component={Link}
                  onClick={onNavigate}
                  selected={listing}
                  to={listPath}
                >
                  <ListItemText primary={t('caseworker.management.title')} />
                </ListItemButton>
              )}
            </List>
          </>
        )
      }
    >
      <title>{title}</title>
      <Box
        sx={{
          width: '100%',
          maxWidth: { xs: 850, lg: listing ? 1120 : 850 },
          mx: { lg: 'auto' },
        }}
      >
        <Typography
          component="h1"
          data-route-heading
          key={`${id}-${title}`}
          ref={focusHeading}
          sx={{
            mb: 4,
            fontSize: { xs: '1.5rem', sm: '2.125rem' },
            fontWeight: 600,
            overflowWrap: 'anywhere',
          }}
          tabIndex={-1}
          variant="h4"
        >
          {title}
        </Typography>
        {!validId && (
          <Alert severity="error">
            {section === 'dashboard'
              ? t('caseworker.dashboard.error')
              : listing
                ? t('caseworker.management.loadError')
                : t('municipality.update.loadError')}
          </Alert>
        )}
        {validId && renderContent(id)}
      </Box>
    </SidebarLayout>
  );
}
