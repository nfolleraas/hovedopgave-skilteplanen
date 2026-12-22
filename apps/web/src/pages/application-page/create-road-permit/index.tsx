import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Typography,
} from '@mui/material';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { getMunicipalities } from '../../../api/municipalities.api';
import {
  getRoadPermitDraft,
  getRoadPermitMaterialTypes,
  getRoadPermitTrafficChanges,
  getRoadPermitUsageTypes,
} from '../../../api/roadPermit.api';
import { routePaths } from '../../../app/route-paths';
import {
  type DetailItem,
  MasterDetailGrid,
} from '../../../components/layout/masterDetail/masterDetail';
import { visuallyHidden } from '../../../components/ui/visuallyHidden';
import type { ApplicationType } from '../../../types/application.types';
import { useApplicationActors } from '../../actors-page/use-application-actors';
import { getAreaStepErrors } from '../../areas-page/areas-step/area-step-state.js';
import { useApplicationAreas } from '../../areas-page/use-application-areas.js';
import DocumentsPage from '../../documents-page';
import { useDraftDocuments } from '../../documents-page/hooks/use-draft-documents';
import {
  emptyMaterialDraft,
  type MaterialDraft,
  type MaterialEntry,
  type RoadMarkingDetails,
  type UsageDetails,
} from './formTypes';
import { ChooseMunicipalityAndTitlePage } from './pages/ChooseMunicipalityAndTitlePage';
import { ContactPersonsPage } from './pages/ContactPersonsPage';
import { MaterialsPage } from './pages/MaterialsPage';
import { RoadMarkingPage } from './pages/RoadMarkingPage';
import { SummaryAndSubmissionPage } from './pages/SummaryAndSubmissionPage';
import { UsageDetailsPage } from './pages/UsageDetailsPage';
import { getTrafficChangeLabels } from './permitOptions';
import type {
  RoadPermitDraft,
  RoadPermitDraftSnapshot,
} from './RoadPermitApplication.types';
import { useDraftContactPersons } from './useDraftContactPersons';
import { exampleApplicant, useRoadPermitWrites } from './useRoadPermitWrites';
import { useUnsavedDraftNavigation } from './useUnsavedDraftNavigation';
import {
  hasMaterialDraft,
  validateMunicipalityAndTitle,
  validateRequiredSignPlan,
  validateUsageDetails,
} from './validation';

/**
 * Collects the validation messages for the step summary.
 * @param errors - Field-level messages, with undefined for fields without an error
 * @returns The defined messages to show in the step summary
 */
function getValidationErrors(errors: Record<string, string | undefined>) {
  return Object.values(errors).filter((error) => error !== undefined);
}

/**
 * Opens the draft identified in the URL and loads its saved form values.
 * @returns The draft page, or a redirect to the application overview if no draft is specified
 */
export default function CreateRoadPermitPage() {
  const [params] = useSearchParams();
  const caseNumber = params.get('draft');
  if (!caseNumber) return <Navigate replace to={routePaths.application} />;

  return <RoadPermitDraftPage caseNumber={caseNumber} key={caseNumber} />;
}

/**
 * Loads a draft before allowing edits so saved data survives a page reload.
 * @param props - The case number of the draft to load
 * @returns The loading or error view, or the form populated with the saved draft
 */
function RoadPermitDraftPage({ caseNumber }: { caseNumber: string }) {
  const { t } = useTranslation();
  const [result, setResult] = useState<
    Awaited<ReturnType<typeof getRoadPermitDraft>> | { status: 'unavailable' }
  >();

  useEffect(() => {
    if (result) return;
    let active = true;
    void getRoadPermitDraft(caseNumber).then(
      (data) => {
        if (active) setResult(data);
      },
      () => {
        if (active) setResult({ status: 'unavailable' });
      },
    );
    return () => {
      active = false;
    };
  }, [caseNumber, result]);

  if (result?.status !== 'loaded') {
    return (
      <Box component="main" id="main-content" sx={{ p: 3 }} tabIndex={-1}>
        {result ? (
          <>
            <Alert severity="error">
              {
                {
                  invalid: t('permit.draft.invalidSnapshot'),
                  notFound: t('permit.draft.notFound'),
                  serviceUnavailable: t('permit.errors.serviceUnavailable'),
                  unavailable: t('permit.draft.loadError'),
                }[result.status]
              }
            </Alert>
            {(result.status === 'unavailable' ||
              result.status === 'serviceUnavailable') && (
              <Button
                onClick={() => setResult(undefined)}
                sx={{ minHeight: 44 }}
              >
                {t('permit.draft.retryLoad')}
              </Button>
            )}
            <Button
              component={Link}
              sx={{ minHeight: 44 }}
              to={routePaths.application}
            >
              {t('permit.draft.backToApplications')}
            </Button>
          </>
        ) : (
          <Typography role="status">{t('permit.draft.loading')}</Typography>
        )}
      </Box>
    );
  }
  return (
    <RoadPermitForm
      applicationType={result.applicationType}
      caseNumber={caseNumber}
      draft={result.draft}
    />
  );
}

/**
 * Loads supported choices and exposes a retry action.
 * @param load - The request that loads supported choices
 * @returns The choices and retry action; choices are undefined while loading and null on failure
 */
function usePermitChoices<T>(load: () => Promise<T[]>) {
  const [choices, setChoices] = useState<T[] | null>();

  useEffect(() => {
    if (choices !== undefined) return;

    let active = true;
    void load().then(
      (list) => {
        if (active) setChoices(list);
      },
      () => {
        if (active) setChoices(null);
      },
    );
    return () => {
      active = false;
    };
  }, [choices, load]);

  return { choices, retry: () => setChoices(undefined) };
}

/**
 * Owns the editable form values and connects them to the permit steps.
 * @param props - The application type, case number, and saved draft snapshot
 * @returns The editable permit wizard, including save and submission controls
 */
function RoadPermitForm({
  applicationType,
  caseNumber,
  draft,
}: {
  applicationType: ApplicationType;
  caseNumber: string;
  draft: RoadPermitDraftSnapshot;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [applicantReference, setApplicantReference] = useState(
    draft.applicantReference ?? '',
  );
  const [title, setTitle] = useState(draft.title ?? '');
  const [municipalityName, setMunicipalityName] = useState<string | null>(
    draft.municipalityName ?? null,
  );
  const { choices: municipalities, retry: retryMunicipalities } =
    usePermitChoices(getMunicipalities);
  const { choices: usageTypes, retry: retryUsageTypes } = usePermitChoices(
    useCallback(
      () =>
        getRoadPermitUsageTypes(
          applicationType === 'RoadUsePermitEvent'
            ? 'roadPermitEvent'
            : 'roadPermit',
        ),
      [applicationType],
    ),
  );
  const { choices: materialTypes, retry: retryMaterialTypes } =
    usePermitChoices(getRoadPermitMaterialTypes);
  const { choices: trafficChangeChoices, retry: retryTrafficChanges } =
    usePermitChoices(getRoadPermitTrafficChanges);
  const [materials, setMaterials] = useState<MaterialEntry[]>(
    draft.materials ?? [],
  );
  const [materialDraft, setMaterialDraft] = useState<MaterialDraft>({
    ...emptyMaterialDraft,
    ...draft.materialDraft,
  });
  const [usageDetails, setUsageDetails] = useState<UsageDetails>({
    usage: '',
    startDate: '',
    endDate: '',
    locationDescription: '',
    houseNumberFrom: '',
    houseNumberTo: '',
    road: '',
    postalCode: '',
    city: '',
    ...draft.usageDetails,
  });
  const actorContext = useApplicationActors(draft.actors);
  const contacts = useDraftContactPersons(
    caseNumber,
    applicationType,
    actorContext,
  );
  const [roadMarking, setRoadMarking] = useState<RoadMarkingDetails>({
    trafficChanges: [],
    accessWays: '',
    trafficPrecautions: [],
    ...draft.roadMarking,
  });
  const documentsState = useDraftDocuments(draft.documents);

  const areas = useApplicationAreas(
    caseNumber,
    applicationType,
    draft.areaDraft,
    draft.areas,
  );

  const applicant = draft.applicant
    ? { ...exampleApplicant, ...draft.applicant }
    : undefined;
  const [confirmed, setConfirmed] = useState(draft.confirmed ?? false);
  const currentDraft: RoadPermitDraft = {
    areas: areas.state.entries.flatMap(
      /**
       * Collects saved areas separately from unfinished area entries.
       * @param entry - An entry in the editable area state
       * @returns The saved area, if present, as a single-element array
       */
      (entry) => (entry.saved ? [entry.saved] : []),
    ),
    areaDraft: areas.state,
    actors: actorContext.actors.map(
      /**
       * Serializes an actor and its contact persons for the draft.
       * @param actor - The editable actor
       * @returns The actor draft, including its contact persons
       */
      (actor) => ({
        uuid: actor.uuid,
        role: actor.role,
        name: actor.name,
        phoneNumber: actor.phoneNumber,
        email: actor.email,
        cvrNumber: actor.cvrNumber ?? undefined,
        department: actor.department ?? undefined,
        address: {
          street: actor.address.street,
          houseNumber: actor.address.houseNumber,
          postalCode: actor.address.postalCode,
          city: actor.address.city,
        },
        contactPersons: actor.contactPersons.map(
          /**
           * Drops the local editing ID from a contact person.
           * @param contact - The editable contact person
           * @returns The contact person's draft values
           */
          (contact) => ({
            name: contact.name,
            email: contact.email,
            phoneNumber: contact.phoneNumber,
            availability: contact.availability,
          }),
        ),
      }),
    ),
    documents: documentsState.documents,
    applicant,
    applicantId: draft.applicantId,
    caseWorkerId: draft.caseWorkerId,
    confirmed,
    applicantReference,
    title,
    municipalityName,
    materials,
    materialDraft,
    usageDetails,
    roadMarking,
  };
  const {
    handleSave: saveDraft,
    handleSubmit,
    hasUnsavedChanges,
    isWriting,
    rejectedSelection,
    saveFailure,
    saveStatus,
    submissionFailure,
    submissionStatus,
  } = useRoadPermitWrites(caseNumber, currentDraft);
  const isUploading = documentsState.isUploading ?? false;
  const canSave = !isUploading && !isWriting && submissionStatus !== 'success';

  /**
   * Saves only after pending uploads have been added to the draft.
   * @returns Whether the draft was saved
   */
  async function handleSave(): Promise<boolean> {
    return canSave && (await saveDraft());
  }

  const { blocker, saveAndLeave } = useUnsavedDraftNavigation(
    hasUnsavedChanges || isUploading,
    handleSave,
  );

  /** Returns to the application overview after the success animation. */
  const finishSubmission = useCallback(() => {
    void navigate(routePaths.application, { replace: true });
  }, [navigate]);

  const municipalityErrors = validateMunicipalityAndTitle(
    title,
    municipalityName,
    municipalities ?? [],
    t,
  );
  const municipalityRejected = rejectedSelection?.field === 'municipality';
  if (municipalityRejected) {
    municipalityErrors.municipality = t(
      'permit.errors.municipalityUnavailable',
    );
  }
  const unavailableMaterial =
    rejectedSelection?.field === 'material'
      ? {
          type: rejectedSelection.value,
          message: t('permit.errors.materialUnavailable'),
        }
      : undefined;
  let trafficChangeError: string | undefined;
  if (rejectedSelection?.field === 'trafficChange') {
    const labels = getTrafficChangeLabels(t);
    const change = rejectedSelection.value;
    trafficChangeError = t('permit.errors.trafficChangeUnavailable', {
      change: Object.hasOwn(labels, change) ? labels[change] : change,
    });
  }
  const conflictError = t('permit.draft.conflictError');
  const serviceUnavailable = t('permit.errors.serviceUnavailable');
  const saveError = saveFailure
    ? {
        conflict: conflictError,
        network: t('permit.draft.saveNetworkError'),
        serviceUnavailable,
        unexpected: t('permit.draft.saveError'),
      }[saveFailure]
    : undefined;
  const submissionError = submissionFailure
    ? {
        conflict: conflictError,
        network: t('permit.summary.submissionNetworkError'),
        serviceUnavailable,
        unexpected: t('permit.summary.submissionError'),
      }[submissionFailure]
    : municipalityRejected
      ? municipalityErrors.municipality
      : (unavailableMaterial?.message ?? trafficChangeError);
  const usageErrors = validateUsageDetails(usageDetails, t);
  // Until the areas are loaded, the step has no saved area.
  const areaErrors =
    areas.load.status === 'ready'
      ? getAreaStepErrors(t, areas.load.application.type, areas.state)
      : [t('areas.summary.noAreas')];
  const actorError = actorContext.isLoading
    ? t('permit.actors.loading')
    : actorContext.loadFailed
      ? t('permit.actors.loadError')
      : undefined;
  const contactErrors = actorError ? [actorError] : contacts.errors;
  const materialErrors = getValidationErrors({
    materials: materials.length
      ? undefined
      : t('permit.errors.materialsRequired'),
    materialDraft: hasMaterialDraft(materialDraft)
      ? t('permit.errors.materialDraft')
      : undefined,
    unavailableMaterial: unavailableMaterial?.message,
  });
  const trafficMeasureError = roadMarking.trafficPrecautions.length
    ? undefined
    : t('permit.errors.trafficMeasureRequired');
  const confirmationError = confirmed
    ? undefined
    : t('permit.errors.confirmation');
  const signPlanErrors = getValidationErrors(
    validateRequiredSignPlan(documentsState.documents, t),
  );

  const steps: DetailItem[] = [
    {
      id: 'municipality-and-title',
      label: t('permit.steps.municipality'),
      heading: t('permit.steps.municipalityHeading'),
      headingWidth: 640,
      validationErrors: getValidationErrors(municipalityErrors),
      content: (showErrors) => (
        <ChooseMunicipalityAndTitlePage
          applicantReference={applicantReference}
          errors={
            showErrors || municipalityRejected ? municipalityErrors : undefined
          }
          municipalities={municipalities}
          municipalityName={municipalityName}
          onApplicantReferenceChange={setApplicantReference}
          onMunicipalityChange={setMunicipalityName}
          onRetryMunicipalities={retryMunicipalities}
          onTitleChange={setTitle}
          title={title}
        />
      ),
    },

    {
      id: 'usage-details',
      label: t('permit.steps.usage'),
      validationErrors: [...getValidationErrors(usageErrors), ...areaErrors],
      content: (showErrors) => (
        <UsageDetailsPage
          areas={areas}
          onChange={setUsageDetails}
          onRetryUsageTypes={retryUsageTypes}
          showErrors={showErrors}
          usageDescriptionError={
            showErrors ? usageErrors.usageDescription : undefined
          }
          usageTypes={usageTypes}
          value={usageDetails}
        />
      ),
    },
    {
      id: 'materials',
      label: t('permit.steps.materials'),
      validationErrors: materialErrors,
      content: (showErrors) => (
        <MaterialsPage
          draft={materialDraft}
          materials={materials}
          materialTypes={materialTypes}
          onDraftChange={setMaterialDraft}
          onMaterialsChange={setMaterials}
          onRetryMaterialTypes={retryMaterialTypes}
          showErrors={showErrors}
          unavailableMaterial={unavailableMaterial}
        />
      ),
    },
    {
      id: 'actors',
      label: t('actors.title'),
      validationErrors: contactErrors,
      content: (
        <ContactPersonsPage
          actorContext={actorContext}
          applicationType={applicationType}
          contacts={contacts}
        />
      ),
    },

    {
      id: 'road-marking',
      label: t('permit.steps.roadMarking'),
      validationErrors: getValidationErrors({
        trafficChange: trafficChangeError,
        trafficMeasure: trafficMeasureError,
      }),
      content: (
        <RoadMarkingPage
          onChange={setRoadMarking}
          onRetryTrafficChanges={retryTrafficChanges}
          trafficChangeChoices={trafficChangeChoices}
          trafficChangeError={trafficChangeError}
          value={roadMarking}
        />
      ),
    },
    {
      id: 'documents',
      label: t('documents.title'),
      validationErrors: signPlanErrors,
      content: (
        <DocumentsPage
          applicationId={caseNumber}
          documentsState={documentsState}
          listHeadingLevel="h3"
        />
      ),
    },
    {
      id: 'summary-and-submission',
      label: t('permit.steps.summary'),
      validationErrors: getValidationErrors({ confirmed: confirmationError }),
      content: (showErrors) => (
        <SummaryAndSubmissionPage
          actors={actorContext.actors}
          applicant={{
            ...exampleApplicant,
            ...applicant,
            department:
              draft.applicant?.department ??
              t('permit.summary.exampleDepartment'),
          }}
          applicantReference={applicantReference}
          confirmationError={showErrors ? confirmationError : undefined}
          confirmed={confirmed}
          contactPersons={contacts.rows}
          documentsState={documentsState}
          materials={materials}
          municipalityName={municipalityName}
          onConfirmedChange={setConfirmed}
          onSubmissionComplete={finishSubmission}
          roadMarking={roadMarking}
          submissionError={submissionError}
          submissionStatus={submissionStatus}
          title={title}
          usageDetails={usageDetails}
          validationErrors={
            confirmed
              ? {
                  municipality: municipalityErrors,
                  usage: usageErrors,
                  actors: actorError,
                  contact: contacts.errors,
                  materials: materialErrors,
                  trafficChange: trafficChangeError,
                  trafficMeasure: trafficMeasureError,
                }
              : undefined
          }
        />
      ),
    },
  ];
  const canSubmit =
    !isUploading &&
    saveStatus !== 'saving' &&
    (submissionStatus === 'idle' || submissionStatus === 'error') &&
    steps.every((step) => !step.validationErrors?.length);

  return (
    <Box
      aria-labelledby="permit-page-title"
      className="application-page"
      component="main"
      id="main-content"
      sx={{
        minHeight: '80svh',
        boxSizing: 'border-box',
        py: 4,
        px: { xs: 2, md: 4 },
        width: '100%',
      }}
      tabIndex={-1}
    >
      <title>{`${t('permit.title')} | ${t('common.brandName')}`}</title>
      <Typography
        component="h1"
        id="permit-page-title"
        sx={visuallyHidden}
        variant="h4"
      >
        {t('permit.title')}
      </Typography>
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: 1,
          mb: 2,
        }}
      >
        <Typography role="status" sx={{ textAlign: 'end' }}>
          {isUploading
            ? t('documents.uploading')
            : (saveError ??
              {
                idle: '',
                saving: t('permit.draft.saving'),
                saved: t('permit.draft.saved'),
              }[saveStatus])}
        </Typography>
        <Button
          disabled={!canSave}
          onClick={handleSave}
          sx={{ minHeight: 44 }}
          variant="outlined"
        >
          {t('permit.actions.saveDraft')}
        </Button>
      </Box>
      <MasterDetailGrid
        items={steps}
        onSubmit={canSubmit ? () => handleSubmit(confirmed) : undefined}
        showStepValidation
      />
      <Dialog
        aria-describedby="permit-unsaved-description"
        aria-labelledby="permit-unsaved-title"
        onClose={() => {
          if (!isWriting) blocker.reset?.();
        }}
        open={blocker.state === 'blocked' && submissionStatus !== 'success'}
      >
        <DialogTitle id="permit-unsaved-title">
          {t('permit.draft.unsavedTitle')}
        </DialogTitle>
        <DialogContent>
          <DialogContentText id="permit-unsaved-description">
            {t('permit.draft.unsavedDescription')}
          </DialogContentText>
          {(isUploading || saveStatus === 'saving') && (
            <Typography role="status" sx={{ mt: 2 }}>
              {isUploading
                ? t('documents.uploading')
                : t('permit.draft.saving')}
            </Typography>
          )}
          {saveError && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {saveError}
            </Alert>
          )}
        </DialogContent>
        <DialogActions
          sx={{
            flexWrap: 'wrap',
            gap: 1,
            '& .MuiButton-root': { minHeight: 44 },
          }}
        >
          <Button autoFocus disabled={isWriting} onClick={blocker.reset}>
            {t('permit.draft.keepEditing')}
          </Button>
          <Button disabled={isWriting} onClick={blocker.proceed}>
            {t('permit.draft.leaveWithoutSaving')}
          </Button>
          <Button
            disabled={!canSave}
            onClick={saveAndLeave}
            variant="contained"
          >
            {t('permit.draft.saveAndLeave')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
