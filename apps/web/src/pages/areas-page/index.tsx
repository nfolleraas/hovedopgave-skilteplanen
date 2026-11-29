import { Alert, Box, CircularProgress, Container, Link } from '@mui/material';
import { useEffect, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getApplicationAreas } from '../../api/areas.api.js';
import { getApiErrorStatus } from '../../api/client.api.js';
import { routes } from '../../app/router.js';
import type { AreaApplication } from '../../types/area.types.js';
import { areaEditReducer, initialAreaEditState } from './area-edit-state.js';
import { AreasStep, type LeaveGuard } from './areas-step/areas-step.js';
import { DevApplicationList } from './components/dev-application-list.js';
import { MapStep } from './map-step/map-step.js';

type AreasView = 'map' | 'areas';

const viewLabelKeys: Record<AreasView, string> = {
  map: 'applicationWizard.steps.map',
  areas: 'applicationWizard.steps.areas',
};

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; messageKey: string }
  | { status: 'ready'; application: AreaApplication };

/** Reads the case number from `?sag=<caseNumber>`. */
function getCaseNumber(): string | null {
  return new URLSearchParams(window.location.search).get('sag');
}

/** Reads the current view from `&trin=<view>`, so a reload keeps it. */
function getViewFromUrl(): AreasView {
  const view = new URLSearchParams(window.location.search).get('trin');
  return view === 'areas' ? 'areas' : 'map';
}

function writeViewToUrl(view: AreasView): void {
  const url = new URL(window.location.href);
  if (url.searchParams.get('trin') === view) return;
  url.searchParams.set('trin', view);
  window.history.pushState(null, '', url);
}

/**
 * The map and areas of one application (UC-034–036). Without a case number,
 * it lists the test applications to choose from.
 * @returns The rendered page
 */
export default function AreasPage() {
  const { t } = useTranslation();
  const [caseNumber] = useState(getCaseNumber);
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [view, setView] = useState<AreasView>(getViewFromUrl);
  const [areaState, dispatch] = useReducer(
    areaEditReducer,
    initialAreaEditState,
  );
  // Set by the areas step so leaving it saves the open area first.
  const leaveGuard = useRef<LeaveGuard | null>(null);
  // True after the user changes view, so the first load keeps focus as is.
  const focusViewTitle = useRef(false);

  const viewLabelKey = viewLabelKeys[view];
  useEffect(() => {
    const previousTitle = document.title;
    document.title = t('applicationWizard.documentTitle', {
      step: t(viewLabelKey),
    });
    return () => {
      document.title = previousTitle;
    };
  }, [viewLabelKey, t]);

  // Move focus to the new view's heading, so screen readers announce it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs per view.
  useEffect(() => {
    if (!focusViewTitle.current) return;
    focusViewTitle.current = false;
    document.getElementById('step-title')?.focus();
  }, [view]);

  // The browser's back and forward buttons move between the views.
  useEffect(() => {
    const onPopState = () => {
      const target = getViewFromUrl();
      if (target !== 'areas') dispatch({ type: 'close' });
      focusViewTitle.current = true;
      setView(target);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!caseNumber) return;

    let isCurrent = true;
    getApplicationAreas(caseNumber)
      .then(({ application, areas }) => {
        if (!isCurrent) return;
        dispatch({ type: 'loaded', areas });
        setLoad({ status: 'ready', application });
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        setLoad({
          status: 'error',
          messageKey:
            getApiErrorStatus(error) === 404
              ? 'applicationWizard.caseNotFound'
              : 'applicationWizard.loadError',
        });
      });

    return () => {
      isCurrent = false;
    };
  }, [caseNumber]);

  function showView(target: AreasView) {
    // Collapse the areas and drop an untouched manual area when leaving.
    if (target !== 'areas') dispatch({ type: 'close' });
    focusViewTitle.current = true;
    setView(target);
    writeViewToUrl(target);
    window.scrollTo({ top: 0 });
  }

  function renderView(application: AreaApplication) {
    if (view === 'map') {
      return (
        <MapStep
          application={application}
          existingAreaCount={areaState.entries.length}
          onAddManually={() => {
            dispatch({ type: 'addManual' });
            showView('areas');
          }}
          onAreasCreated={(areas) => dispatch({ type: 'added', areas })}
          onNext={() => showView('areas')}
        />
      );
    }
    return (
      <AreasStep
        application={application}
        dispatch={dispatch}
        leaveGuard={leaveGuard}
        onBack={() => showView('map')}
        // The areas are saved, so the user returns to the application list.
        onNext={() => window.location.assign(routes.areas)}
        state={areaState}
      />
    );
  }

  return (
    <main id="main-content" tabIndex={-1}>
      <Container sx={{ py: 4 }}>
        {/* Test-only: without a case number, list applications to choose from. */}
        {!caseNumber && <DevApplicationList />}
        {caseNumber && load.status === 'loading' && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
            <CircularProgress aria-label={t('applicationWizard.loading')} />
          </Box>
        )}
        {caseNumber && load.status === 'error' && (
          <Alert severity="error">{t(load.messageKey)}</Alert>
        )}
        {caseNumber && load.status === 'ready' && (
          <>
            {/* Test-only shortcut back to the list of applications. */}
            <Link href={routes.areas} sx={{ display: 'block', mb: 2 }}>
              {t('devApplications.backToList')}
            </Link>
            {renderView(load.application)}
          </>
        )}
      </Container>
    </main>
  );
}
