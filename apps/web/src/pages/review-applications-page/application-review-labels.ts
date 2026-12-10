import type { TFunction } from 'i18next';
import type { ApplicationType, Status } from '../../constants/domain-enums.js';

/**
 * Maps application statuses to translated labels.
 * @param t - The translation function
 * @returns The label for each status
 */
export function getStatusLabels(t: TFunction): Record<Status, string> {
  return {
    Draft: t('applicationReview.statuses.Draft'),
    InProgress: t('applicationReview.statuses.InProgress'),
    Approved: t('applicationReview.statuses.Approved'),
    Rejected: t('applicationReview.statuses.Rejected'),
    ChangeRequired: t('applicationReview.statuses.ChangeRequired'),
  };
}

/**
 * Maps application types to translated labels.
 * @param t - The translation function
 * @returns The label for each application type
 */
export function getApplicationTypeLabels(
  t: TFunction,
): Record<ApplicationType, string> {
  return {
    ExcavationPermit: t('applicationReview.types.ExcavationPermit'),
    RoadUsePermit: t('applicationReview.types.RoadUsePermit'),
    RoadUsePermitEvent: t('applicationReview.types.RoadUsePermitEvent'),
  };
}

/**
 * Maps the stored usage values that the road-permit form can produce to
 * translated labels. Other values are shown as stored.
 * @param t - The translation function
 * @returns The label for each known usage
 */
export function getStoredUsageLabels(t: TFunction): Record<string, string> {
  return {
    Construction: t('permit.usage.construction'),
    Other: t('permit.usage.other'),
  };
}

/**
 * Formats a stored date in the selected language. UTC keeps the calendar day
 * the applicant chose, as in the road-permit summary.
 * @param value - The ISO date from the API
 * @param language - The selected interface language
 * @returns The formatted date
 */
export function formatReviewDate(value: string, language?: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(language, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(date);
}
