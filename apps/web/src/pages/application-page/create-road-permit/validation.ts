import type { TFunction } from 'i18next';
import type { Municipality } from '../../../api/municipalities.api';
import { validateRoadLocation } from '../../../utils/validateRoadLocation';
import type { Document } from '../../documents-page/document.types';
import type {
  ContactInformation,
  MaterialDraft,
  MaterialDraft,
  UsageDetails,
  UsageDetails,
} from './formTypes';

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

/** Validates the usage type, date order, and road location fields. */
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
    startDate: value.startDate ? undefined : t('permit.errors.startDate'),
    endDate,
    ...validateRoadLocation(value, t),
  };
}

/** Checks the contact name, normalized phone number, and email format. */
export function validateContactInformation(
  value: ContactInformation,
  t: TFunction,
) {
  const phone = value.phone.replace(/[\s().-]/g, '');
  const validPhone = /^(?:\d{8}|(?:\+|00)[1-9]\d{6,14})$/.test(phone);
  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.email.trim());

  return {
    name: value.name.trim() ? undefined : t('permit.errors.contactName'),
    phone: validPhone ? undefined : t('permit.errors.contactPhone'),
    email: validEmail ? undefined : t('permit.errors.contactEmail'),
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
