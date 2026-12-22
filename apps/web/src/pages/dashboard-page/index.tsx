import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import CaseWorkerLayout from '../../components/layout/app-shell/case-worker-layout.js';
import { Notifications } from './notifications.js';

/**
 * Renders notifications for a validated municipality.
 * @param municipalityId - The dashboard municipality
 * @returns A list scoped to this municipality
 */
function renderNotifications(municipalityId: number): ReactElement {
  return <Notifications key={municipalityId} municipalityId={municipalityId} />;
}

/**
 * Reuses the caseworker navigation for the dashboard.
 * @returns The dashboard page
 */
export default function DashboardPage(): ReactElement {
  const [params] = useSearchParams();
  const { t } = useTranslation();
  const number = params.get('sag');
  return (
    <CaseWorkerLayout
      renderContent={renderNotifications}
      section="dashboard"
      title={
        number
          ? t('caseworker.dashboard.case', { number })
          : t('caseworker.dashboard.title')
      }
    />
  );
}
