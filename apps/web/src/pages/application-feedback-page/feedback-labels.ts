import type { TFunction } from 'i18next';
import type { Status } from '../../constants/domain-enums.js';
import type {
  FeedbackCategory,
  FeedbackTarget,
  ReviewApplication,
} from '../../types/application-feedback.types.js';
import { getMaterialTypes } from '../application-page/create-road-permit/permitOptions.js';

/**
 * Maps application statuses to translated labels.
 * @param t - The translation function
 * @returns The label for each status
 */
export function getStatusLabels(t: TFunction): Record<Status, string> {
  return {
    Draft: t('applications.status.Draft'),
    InProgress: t('applications.status.InProgress'),
    Approved: t('applications.status.Approved'),
    Rejected: t('applications.status.Rejected'),
    ChangeRequired: t('applications.status.ChangeRequired'),
  };
}

/**
 * Maps feedback categories to the name of the step they belong to.
 * @param t - The translation function
 * @returns The step name for each category
 */
export function getStepLabels(t: TFunction): Record<FeedbackCategory, string> {
  return {
    title: t('permit.steps.municipalityHeading'),
    areas: t('permit.steps.usage'),
    materials: t('permit.steps.materials'),
    actors: t('actors.title'),
    roadMarking: t('permit.steps.roadMarking'),
    documents: t('documents.title'),
  };
}

/**
 * Names the usage the applicant chose. The API stores events as another usage
 * on an event application, so the type tells the two apart.
 * @param t - The translation function
 * @param application - The type and usage of the application
 * @returns The translated usage
 */
export function getUsageLabel(
  t: TFunction,
  { type, usageDetails }: Pick<ReviewApplication, 'type' | 'usageDetails'>,
): string | undefined {
  if (!usageDetails) return undefined;
  if (type === 'RoadUsePermitEvent') return t('permit.usage.event');
  return usageDetails.usage === 'Construction'
    ? t('permit.usage.construction')
    : t('permit.usage.other');
}

/**
 * Names the field or item a comment is about.
 * @param t - The translation function
 * @param application - The application the comment belongs to
 * @param target - The commented category and item
 * @returns The field, such as "Container", or undefined when the comment
 * covers the whole step or the applicant has since removed the item
 */
export function getFieldLabel(
  t: TFunction,
  application: ReviewApplication,
  { category, itemId }: FeedbackTarget,
): string | undefined {
  switch (category) {
    case 'title':
      return t('permit.municipality.title');
    case 'areas': {
      const index = application.areas.findIndex(({ uuid }) => uuid === itemId);
      if (index === -1) return undefined;
      return t('areas.cardTitle', {
        number: index + 1,
        road: application.areas[index].roadName,
      });
    }
    case 'materials': {
      const type = application.materials.find(({ id }) => id === itemId)?.type;
      return type && (getMaterialTypes(t)[type] ?? type);
    }
    case 'actors':
      return application.actors.find(({ uuid }) => uuid === itemId)?.name;
    case 'roadMarking':
      return undefined;
    case 'documents':
      return t('documents.listTitle');
  }
}
