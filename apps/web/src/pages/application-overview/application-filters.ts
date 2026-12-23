import type { ApplicationSummary } from '../../api/applicationLookup.api';
import type { DateSelection } from '../../components/ui/date-filters/date-filters';

export const statuses: Record<string, string> = {
  Draft: 'Kladde',
  InProgress: 'Under behandling',
  Approved: 'Godkendt',
  Rejected: 'Afvist',
  ChangeRequired: 'Ændringer påkrævet',
};
export const untitled = 'Ansøgning uden titel';
export const sortColumns = [
  { key: 'title', label: 'Titel' },
  { key: 'date', label: 'Dato' },
  { key: 'status', label: 'Status' },
] as const;
export type SortColumn = (typeof sortColumns)[number]['key'];

interface OverviewFilters {
  type: string;
  status: string;
  search: string;
  dates: DateSelection;
  sortColumn: SortColumn;
  descending: boolean;
}

const calendarDay = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Copenhagen',
});

/**
 * Selects matching applications in display order without changing the source list.
 * @param items - Applications visible to the current user
 * @param options - Applied filters and ordering
 * @returns A sorted list of matching applications
 */
export function filterAndSortApplications(
  items: readonly ApplicationSummary[],
  { type, status, search, dates, sortColumn, descending }: OverviewFilters,
): ApplicationSummary[] {
  const needle = search.toLocaleLowerCase('da');
  return items
    .filter(
      /**
       * Applies the current type, status, search and inclusive date filters.
       * @param item - An authorized application summary
       * @returns Whether the summary matches every filter
       */
      (item) => {
        const date = item.createdAt
          ? calendarDay.format(new Date(item.createdAt))
          : '';
        return (
          (!type || item.type === type) &&
          (!status || item.status === status) &&
          `${item.title} ${item.caseNumber}`
            .toLocaleLowerCase('da')
            .includes(needle) &&
          (!dates.start ||
            Boolean(
              date && date >= dates.start && date <= (dates.end || dates.start),
            ))
        );
      },
    )
    .sort(
      /**
       * Sorts applications by the selected column with deterministic ties.
       * @param a - The first application
       * @param b - The second application
       * @returns The relative order of the two applications
       */
      (a, b) => {
        const caseOrder = a.caseNumber.localeCompare(b.caseNumber);
        if (sortColumn !== 'date') {
          const difference =
            sortColumn === 'title'
              ? (a.title || untitled).localeCompare(b.title || untitled, 'da')
              : (statuses[a.status] ?? a.status).localeCompare(
                  statuses[b.status] ?? b.status,
                  'da',
                );
          return (descending ? -difference : difference) || caseOrder;
        }
        if (!a.createdAt) return b.createdAt ? 1 : caseOrder;
        if (!b.createdAt) return -1;
        const difference = Date.parse(a.createdAt) - Date.parse(b.createdAt);
        return (descending ? -difference : difference) || caseOrder;
      },
    );
}
