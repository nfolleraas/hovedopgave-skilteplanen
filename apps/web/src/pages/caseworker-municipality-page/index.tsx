import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { useMatch } from 'react-router';
import { routePaths } from '../../app/route-paths.js';
import CaseWorkerLayout from '../../components/layout/app-shell/case-worker-layout.js';
import UpdateMunicipality from './update-municipality.js';

/**
 * Shows the municipality overview or its edit form.
 * @returns The page within the caseworker layout
 */
export default function CaseworkerMunicipalityPage(): ReactElement {
  const { t } = useTranslation();
  const editing = Boolean(useMatch(routePaths.updateMunicipality));

  /**
   * Renders the municipality details for the selected municipality.
   * @param municipalityId - The selected municipality identifier
   * @returns The page content for the selected municipality
   */
  function renderContent(municipalityId: number): ReactElement {
    return (
      <UpdateMunicipality
        editing={editing}
        key={municipalityId}
        municipalityId={municipalityId}
      />
    );
  }

  return (
    <CaseWorkerLayout
      renderContent={renderContent}
      section={editing ? 'municipalityEdit' : 'municipality'}
      title={editing ? t('municipality.update.title') : t('caseworker.title')}
    />
  );
}
