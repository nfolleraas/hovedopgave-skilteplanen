import type { TFunction } from 'i18next';
import type { Municipality } from '../../../api/municipalities.api';
import { isDirty } from '../../../features/contact-persons/contact-person-edit-state';
import { validateRoadLocation } from '../../../utils/validateRoadLocation';
import type { ActorsPageContext } from '../../actors-page/actors-page.context';
import type { Document } from '../../documents-page/document.types';
import type { MaterialDraft, UsageDetails } from './formTypes';
import type { useContactPersons } from './useContactPersons';

/** Requires a nonblank title and a municipality from the supported list. */
export function validateMunicipalityAndTitle(
  title: string,
  municipalityName: string | null,
  municipalities: Municipality[],
  t: TFunction,
) {
  return {
    title: title.trim() ? undefined : t('permit.errors.title'),
    municipality: municipalities.some(({ name }) => name === municipalityName)
      ? undefined
      : t('permit.errors.municipality'),
  };
}
/** Checks whether the material editor has an active edit or unsaved input. */
export function hasMaterialDraft(draft: MaterialDraft) {
  return Boolean(
    draft.editingId ||
      draft.type ||
      draft.quantity !== '1' ||
      draft.notes.trim(),
  );
}

/**
 * Validates the usage, conditional description, dates and road location.
 * @param value - The permit details entered so far
 * @param t - The active translation function
 * @returns Validation messages keyed by field
 */
export function validateUsageDetails(value: UsageDetails, t: TFunction) {
  let endDate: string | undefined;
  if (!value.endDate) {
    endDate = t('permit.errors.endDate');
  } else if (
    value.startDate &&
    Number(value.endDate.replaceAll('-', '')) <
      Number(value.startDate.replaceAll('-', ''))
  ) {
    endDate = t('permit.errors.dateOrder');
  }

  return {
    usage: value.usage ? undefined : t('permit.errors.usage'),
    usageDescription:
      (value.usage === 'Other' || value.usage === 'Andet') &&
      !value.usageDescription?.trim()
        ? t('permit.errors.usageDescription')
        : undefined,
    startDate: value.startDate ? undefined : t('permit.errors.startDate'),
    endDate,
    ...validateRoadLocation(value, t),
  };
}

/** Requires at least one sign plan; other uploaded documents are optional. */
export function validateRequiredSignPlan(documents: Document[], t: TFunction) {
  return {
    signPlan: documents.some(({ documentType }) => documentType === 'SignPlan')
      ? undefined
      : t('permit.errors.signPlanRequired'),
  };
}
/**
 * Collects the validation messages for the step summary.
 * @param errors - Field-level messages, with undefined for fields without an error
 * @returns The defined messages to show in the step summary
 */
export function getValidationErrors(
  errors: Record<string, string | undefined>,
) {
  return Object.values(errors).filter((error) => error !== undefined);
}

/**
 * Checks actor loading, required contacts and unsaved edits.
 * @param actorContext - Actors and their loading state
 * @param contacts - The draft or persisted contact editor
 * @param t - Translator for validation messages
 * @returns Separate actor and contact errors for the summary
 */
export function validateContacts(
  actorContext: ActorsPageContext,
  contacts: ReturnType<typeof useContactPersons>,
  t: TFunction,
) {
  const actorError = actorContext.isLoading
    ? t('permit.actors.loading')
    : actorContext.loadFailed
      ? t('permit.actors.loadError')
      : undefined;
  const contactLoadError =
    contacts.load.status === 'loading'
      ? t('permit.contact.loading')
      : contacts.load.status === 'error'
        ? t('permit.contact.loadError')
        : undefined;
  const contactValidationErrors = getValidationErrors({
    load: contactLoadError,
    required:
      !actorError &&
      !contactLoadError &&
      actorContext.actors.some(
        (actor) =>
          actor.role !== 'Private' &&
          !contacts.state.entries.some(
            (entry) => entry.actorId === actor.uuid && entry.saved,
          ),
      )
        ? t('permit.errors.actorContactRequired')
        : undefined,
    unsaved: isDirty(contacts.state)
      ? t('permit.errors.contactUnsaved')
      : undefined,
  });
  return { actorError, contactValidationErrors };
}
