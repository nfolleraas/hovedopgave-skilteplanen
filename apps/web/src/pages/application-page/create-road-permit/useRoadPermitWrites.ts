import { AxiosError, isAxiosError } from 'axios';
import { useRef, useState } from 'react';
import { apiClient } from '../../../api/client.api';
import {
  saveRoadPermitDraft,
  submitRoadPermitApplication,
} from '../../../api/roadPermit.api';
import type { SavedActor } from '../../actors-page/actor.types';
import type { CompanyInformation, SubmissionStatus } from './formTypes';
import type {
  RoadPermitApplication,
  RoadPermitDraft,
} from './RoadPermitApplication.types';

export const exampleApplicant: CompanyInformation = {
  name: 'Eksempel Entreprise ApS',
  department: 'Vej og anlæg',
  address1: '',
  address2: '',
  postalCode: '',
  city: '',
  contactPerson: 'Anna Jensen',
  directPhone: '12345678',
  mobile: '23456789',
  email: 'kontakt@example.com',
  companyPhone: '34567890',
  cvr: '00000000',
};

type WriteFailure =
  | 'conflict'
  | 'network'
  | 'serviceUnavailable'
  | 'unexpected';
type RejectedSelection =
  | { field: 'municipality'; value: string | null }
  | { field: 'material' | 'trafficChange'; value: string };

/**
 * Classifies an application write failure for user-facing feedback.
 * @param error - The value caught from the application write request
 * @returns The failure category used to select feedback for the user
 */
function getWriteFailure(error: unknown): WriteFailure {
  if (!isAxiosError(error)) return 'unexpected';
  if (error.response?.status === 409) return 'conflict';
  if (error.response?.status === 503) return 'serviceUnavailable';
  if (
    !error.response &&
    (error.code === AxiosError.ERR_NETWORK ||
      error.code === AxiosError.ECONNABORTED ||
      error.code === AxiosError.ETIMEDOUT)
  ) {
    return 'network';
  }
  return 'unexpected';
}

/**
 * Resolves the API's index against the submitted snapshot, even after edits.
 * @param error - The value caught from the application write request
 * @param application - The submitted snapshot used to resolve the rejected value
 * @returns The rejected field and submitted value, or undefined if neither can be resolved
 */
function getRejectedSelection(
  error: unknown,
  application: RoadPermitApplication,
): RejectedSelection | undefined {
  if (
    !isAxiosError<{ code?: string; index?: number }>(error) ||
    error.response?.status !== 400
  )
    return;

  const { code, index } = error.response.data ?? {};
  if (code === 'MUNICIPALITY_UNAVAILABLE') {
    return { field: 'municipality', value: application.municipalityName };
  }
  if (typeof index !== 'number') return;
  if (code === 'MATERIAL_UNAVAILABLE') {
    const material = application.materials[index];
    if (material) return { field: 'material', value: material.type };
  }
  if (code === 'TRAFFIC_CHANGE_UNAVAILABLE') {
    const change = application.roadMarking.trafficChanges[index];
    if (change !== undefined) return { field: 'trafficChange', value: change };
  }
}

/**
 * Saves and submits the complete current application snapshot.
 * @param caseNumber - The application draft's case number
 * @param currentDraft - The current permit form snapshot
 * @param revision - Whether this edits an application requiring changes
 * @param revisionActor - The primary persisted actor for a revision
 * @returns The permit write state and action handlers
 */
export function useRoadPermitWrites(
  caseNumber: string,
  currentDraft: RoadPermitDraft,
  revision = false,
  revisionActor?: SavedActor,
) {
  const [submissionStatus, setSubmissionStatus] =
    useState<SubmissionStatus>('idle');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>(
    'idle',
  );
  const [saveFailure, setSaveFailure] = useState<WriteFailure>();
  const [submissionFailure, setSubmissionFailure] = useState<
    WriteFailure | RejectedSelection
  >();
  const writePending = useRef(false);
  const currentSnapshot = JSON.stringify(currentDraft);
  const [savedSnapshot, setSavedSnapshot] = useState(currentSnapshot);
  const hasUnsavedChanges =
    currentSnapshot !== savedSnapshot && submissionStatus !== 'success';

  /**
   * Saves the current snapshot without requiring a complete application.
   * @returns A promise that resolves to true on save, or false if saving fails or is skipped
   */
  async function handleSave() {
    if (writePending.current || submissionStatus === 'success') return false;

    writePending.current = true;
    setSaveFailure(undefined);
    setSaveStatus('saving');
    try {
      if (revision) {
        await apiClient.patch(
          `/applications/${encodeURIComponent(caseNumber)}/revision`,
          currentDraft,
        );
      } else {
        await saveRoadPermitDraft(caseNumber, currentDraft);
      }
      setSavedSnapshot(currentSnapshot);
      setSaveStatus('saved');
      return true;
    } catch (error) {
      setSaveFailure(getWriteFailure(error));
      setSaveStatus('idle');
      return false;
    } finally {
      writePending.current = false;
    }
  }

  /**
   * Submits the completed permit with the primary actor as legacy contact data.
   * @param confirmed - Whether the applicant confirmed the summary
   * @returns A promise that resolves after the submission attempt
   */
  async function handleSubmit(confirmed: boolean): Promise<void> {
    if (!confirmed || writePending.current || submissionStatus === 'success')
      return;

    const { title, municipalityName, materials, usageDetails, roadMarking } =
      currentDraft;
    const primaryActor = revisionActor ?? currentDraft.actors?.[0];
    const application: RoadPermitApplication = {
      ...(!revision && {
        areas: currentDraft.areas ?? [],
        actors: currentDraft.actors ?? [],
        documents: currentDraft.documents ?? [],
      }),
      applicantId: currentDraft.applicantId,
      caseWorkerId: currentDraft.caseWorkerId,
      title,
      applicantReference: currentDraft.applicantReference,
      municipalityName,
      materials,
      usageDetails: {
        ...usageDetails,
        postalCode: usageDetails.postalCode.trim(),
        city: usageDetails.city.trim(),
      },
      contactInformation: {
        name: primaryActor?.name ?? '',
        phone: primaryActor?.phoneNumber ?? '',
        email: primaryActor?.email ?? '',
      },
      roadMarking,
      applicant: currentDraft.applicant ?? exampleApplicant,
      confirmed,
    };

    writePending.current = true;
    setSaveFailure(undefined);
    setSaveStatus('idle');
    setSubmissionFailure(undefined);
    setSubmissionStatus('sending');
    try {
      if (revision) {
        await apiClient.post(
          `/applications/${encodeURIComponent(caseNumber)}/resubmit`,
          application,
        );
      } else {
        await submitRoadPermitApplication(caseNumber, application);
      }
      setSubmissionStatus('success');
    } catch (error) {
      setSubmissionFailure(
        getRejectedSelection(error, application) ?? getWriteFailure(error),
      );
      setSubmissionStatus('error');
    } finally {
      writePending.current = false;
    }
  }

  const rejectedSelection =
    typeof submissionFailure === 'object' ? submissionFailure : undefined;
  const rejectionStillSelected =
    rejectedSelection &&
    {
      municipality: currentDraft.municipalityName === rejectedSelection.value,
      material: currentDraft.materials.some(
        ({ type }) => type === rejectedSelection.value,
      ),
      trafficChange: currentDraft.roadMarking.trafficChanges.includes(
        rejectedSelection.value ?? '',
      ),
    }[rejectedSelection.field];

  return {
    handleSave,
    handleSubmit,
    hasUnsavedChanges,
    isWriting: saveStatus === 'saving' || submissionStatus === 'sending',
    rejectedSelection: rejectionStillSelected ? rejectedSelection : undefined,
    saveFailure,
    saveStatus,
    submissionFailure:
      typeof submissionFailure === 'string' ? submissionFailure : undefined,
    submissionStatus,
  };
}
