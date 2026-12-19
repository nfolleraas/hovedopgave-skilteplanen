import { Status } from '../../../generated/prisma/enums.js';

/** The parts of an application a caseworker can comment on. */
export const feedbackCategories = [
  'title',
  'areas',
  'materials',
  'actors',
  'roadMarking',
  'documents',
] as const;

export type FeedbackCategory = (typeof feedbackCategories)[number];

/** What a comment is about. */
export interface FeedbackTarget {
  category: FeedbackCategory;
  itemId?: string | null;
}

/** The IDs of the items on an application that can be commented on. */
export type FeedbackItemIds = Record<
  'areas' | 'materials' | 'actors',
  readonly string[]
>;

/**
 * Checks whether a caseworker may give feedback for an application status.
 * Only an application under review can be sent back (UC-011).
 * @param status - The status of the application
 * @returns True if feedback may be sent
 */
export function canGiveFeedback(status: Status): boolean {
  return status === Status.InProgress;
}

/**
 * Checks that the commented item is on the application. The title, the road
 * marking and the documents are only commented on as a whole.
 * @param target - The commented category and item
 * @param itemIds - The IDs of the items on the application
 * @returns True if the target can be commented on
 */
export function isFeedbackTargetValid(
  { category, itemId }: FeedbackTarget,
  itemIds: FeedbackItemIds,
): boolean {
  if (itemId === undefined || itemId === null) return true;

  switch (category) {
    case 'areas':
    case 'materials':
    case 'actors':
      return itemIds[category].includes(itemId);
    default:
      return false;
  }
}
