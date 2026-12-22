import type { ApplicationType, Status } from '../../constants/domain-enums.js';
import type { SubmittedApplication } from '../../types/application-review.types.js';

/** The value of a filter that shows every application. */
export const allOption = 'all';

export type DateOrder = 'newest' | 'oldest';

/** The caseworker's choices in the filter panel. */
export interface ApplicationFilters {
  type: ApplicationType | typeof allOption;
  status: Status | typeof allOption;
  dateOrder: DateOrder;
}

export const defaultApplicationFilters: ApplicationFilters = {
  type: allOption,
  status: allOption,
  dateOrder: 'newest',
};

/**
 * Keeps the applications that match the filters and sorts them by start
 * date. Applications without a start date come last in both orders.
 * TODO: Add the "all or mine" filter when caseworker login exists.
 * @param applications - The applications from the API
 * @param filters - The caseworker's filter choices
 * @returns The matching applications in the chosen order
 */
export function filterApplications(
  applications: readonly SubmittedApplication[],
  filters: ApplicationFilters,
): SubmittedApplication[] {
  const direction = filters.dateOrder === 'newest' ? -1 : 1;

  return applications
    .filter(
      (application) =>
        (filters.type === allOption || application.type === filters.type) &&
        (filters.status === allOption || application.status === filters.status),
    )
    .sort((first, second) => {
      if (first.startDate === second.startDate) return 0;
      if (first.startDate === null) return 1;
      if (second.startDate === null) return -1;
      // ISO dates sort correctly as text.
      return first.startDate < second.startDate ? -direction : direction;
    });
}
