import SearchOutlinedIcon from '@mui/icons-material/SearchOutlined';
import {
  Alert,
  Box,
  Button,
  InputAdornment,
  MenuItem,
  Paper,
  TextField,
  Typography,
  useMediaQuery,
} from '@mui/material';
import type { ReactElement } from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { generatePath, Link, useLoaderData, useLocation } from 'react-router';
import {
  type ApplicationScope,
  type ApplicationSummary,
  getApplicationScopes,
  listApplications,
} from '../../api/applicationLookup.api';
import { routePaths } from '../../app/route-paths';
import DateFilters, {
  type DateSelection,
} from '../../components/ui/date-filters/date-filters';
import { visuallyHidden } from '../../components/ui/visuallyHidden';
import { usePendingRead } from '../../hooks/use-pending-read';
import { reportError } from '../../lib/report-error.js';
import type { SentFeedbackState } from '../../types/application-feedback.types.js';
import type { AuthSession } from '../../types/auth.types.js';
import {
  filterAndSortApplications,
  type SortColumn,
  sortColumns,
} from './application-filters';

const cardStyles = { borderRadius: '10px', boxShadow: '0 2px 12px #163a5f0d' };
const statusColors: Record<string, string> = {
  InProgress: '#1562ad',
  Approved: '#256029',
  Rejected: '#b32626',
};
const visibleRows = 10;
const overscan = 5;
const headerHeight = 48;

/**
 * Reads the title of the application whose feedback was just sent.
 * @param state - The router state, which can come from any navigation
 * @returns The title, or undefined when the page was not opened after a send
 */
function getSentFeedbackTitle(state: unknown): string | undefined {
  const title = (state as Partial<SentFeedbackState> | null)?.sentFeedbackTitle;
  return typeof title === 'string' ? title : undefined;
}

/**
 * Selects the page that opens an application.
 * @param caseNumber - The application's case number
 * @param isCaseWorker - Whether the signed-in user is a caseworker
 * @returns The path to the review page or the details page
 */
function getApplicationPath(caseNumber: string, isCaseWorker: boolean): string {
  return isCaseWorker
    ? generatePath(routePaths.reviewApplication, { caseNumber })
    : `${routePaths.applicationDetails}?case=${encodeURIComponent(caseNumber)}`;
}

/**
 * Displays authorized applications with combined search, filters and sorting.
 * @returns The responsive application overview
 */
export default function ApplicationOverview(): ReactElement {
  const { t, i18n } = useTranslation();
  const isCaseWorker = useLoaderData<AuthSession>()?.actor === 'CASE_WORKER';
  const sentFeedbackTitle = getSentFeedbackTitle(useLocation().state);
  const [confirmationClosed, setConfirmationClosed] = useState(false);
  const language = i18n.resolvedLanguage ?? i18n.language;
  const dateFormatter = new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Europe/Copenhagen',
  });
  const types = {
    RoadUsePermit: t('applicationLookup.types.RoadUsePermit'),
    RoadUsePermitEvent: t('applicationLookup.types.RoadUsePermitEvent'),
    ExcavationPermit: t('applicationReview.types.ExcavationPermit'),
  };
  const statuses: Record<string, string> = {
    // Caseworkers cannot see drafts, so they cannot filter by them either.
    ...(!isCaseWorker && { Draft: t('applicationReview.statuses.Draft') }),
    InProgress: t('applicationLookup.statuses.InProgress'),
    Approved: t('applicationReview.statuses.Approved'),
    Rejected: t('applicationReview.statuses.Rejected'),
    ChangeRequired: t('applicationLookup.statuses.ChangeRequired'),
  };
  const columnLabels = {
    title: t('applicationReview.list.columns.title'),
    date: t('applicationReview.filters.dateOrder'),
    status: t('applicationReview.list.columns.status'),
  };
  const scopeLabels = {
    all: t('applicationLookup.allApplications'),
    mine: t('applicationLookup.title'),
  };
  const untitled = t('applicationReview.list.untitled');
  const [scope, setScope] = useState<ApplicationScope>('mine');
  const [scopes, setScopes] = useState<ApplicationScope[]>([]);
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [sortColumn, setSortColumn] = useState<SortColumn>('date');
  const [textDescending, setTextDescending] = useState(false);
  const [dates, setDates] = useState<DateSelection>({
    start: '',
    end: '',
    order: 'newest',
  });
  const descending =
    sortColumn === 'date' ? dates.order === 'newest' : textDescending;
  const [items, setItems] = useState<ApplicationSummary[]>([]);
  const [firstRow, setFirstRow] = useState(0);
  const scrollRegion = useRef<HTMLDivElement>(null);
  const rowHeight = useMediaQuery('(max-width: 850px)') ? 208 : 80;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const loadScopes = usePendingRead(getApplicationScopes);
  useEffect(
    /**
     * Loads the list scopes before requesting applications.
     * @returns Cleanup that ignores obsolete scope results
     */
    () => {
      let active = true;
      void loadScopes('scopes').then(
        /**
         * Chooses the broadest scope allowed by the server.
         * @param allowed - The server-authorized scopes
         * @returns Nothing
         */
        (allowed) => {
          if (!active) return;
          setScopes(allowed);
          setScope(allowed.includes('all') ? 'all' : 'mine');
        },
        /**
         * Shows a loading error if the available scopes cannot be established.
         * @param cause - The original request failure
         * @returns Nothing
         */
        (cause: unknown) => {
          if (active) {
            reportError('Failed to load application scopes.', cause);
            setError(true);
            setLoading(false);
          }
        },
      );
      /**
       * Prevents stale scope results from updating the page.
       * @returns Nothing
       */
      return () => {
        active = false;
      };
    },
    [loadScopes],
  );
  useEffect(
    /**
     * Reloads the applications when an authorized scope changes.
     * @returns Cleanup that ignores obsolete list results, or nothing before scopes load
     */
    () => {
      if (!scopes.length) return;
      let active = true;
      setLoading(true);
      setError(false);
      void listApplications(scope).then(
        /**
         * Displays the received applications if the list request is still current.
         * @param data - The application summaries for the current scope
         * @returns Nothing
         */
        (data) => {
          if (active) {
            setItems(data);
            setLoading(false);
          }
        },
        /**
         * Clears the results and reports a failure for the active request.
         * @param cause - The original request failure
         * @returns Nothing
         */
        (cause: unknown) => {
          if (active) {
            reportError('Failed to load applications.', cause);
            setError(true);
            setLoading(false);
            setItems([]);
          }
        },
      );
      /**
       * Prevents stale list results from updating the page.
       * @returns Nothing
       */
      return () => {
        active = false;
      };
    },
    [scope, scopes],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: Each dependency changes the scroll coordinate system.
  useLayoutEffect(
    /**
     * Returns the list to the top when the results or row height change.
     * @returns Nothing
     */
    () => {
      if (scrollRegion.current) scrollRegion.current.scrollTop = 0;
      setFirstRow(0);
    },
    [
      items,
      type,
      status,
      search,
      dates,
      sortColumn,
      descending,
      rowHeight,
      language,
    ],
  );

  const results = filterAndSortApplications(items, {
    type,
    status,
    search,
    dates,
    sortColumn,
    descending,
    language,
    statuses,
    untitled,
  });
  const lastRow = Math.min(firstRow + visibleRows + overscan, results.length);
  return (
    <Box
      component="main"
      id="main-content"
      sx={{
        bgcolor: '#f7f9fc',
        py: 4,
        px: 2.5,
        minHeight: '80vh',
        color: '#212121',
        '& :focus-visible': { outline: '2px solid #1562ad', outlineOffset: 3 },
      }}
      tabIndex={-1}
    >
      <title>{`${scopeLabels.mine} | ${t('common.brandName')}`}</title>
      <Box role="status" sx={{ maxWidth: 1240, mx: 'auto' }}>
        {sentFeedbackTitle !== undefined && !confirmationClosed && (
          <Alert
            onClose={() => setConfirmationClosed(true)}
            severity="success"
            sx={{ mb: 3 }}
          >
            {t('applicationFeedback.sent', { title: sentFeedbackTitle })}
          </Alert>
        )}
      </Box>
      <Box
        sx={{
          maxWidth: 1240,
          mx: 'auto',
          display: 'grid',
          gridTemplateColumns: '268px minmax(0, 1fr)',
          gap: '28px',
          alignItems: 'start',
          '@media (max-width: 850px)': { gridTemplateColumns: '1fr' },
        }}
      >
        <Paper
          aria-labelledby="filter-heading"
          component="aside"
          sx={{
            ...cardStyles,
            p: 3,
            display: 'flex',
            flexDirection: 'column',
            gap: 3,
          }}
        >
          <Typography
            component="h2"
            id="filter-heading"
            sx={{ fontSize: 20, m: 0, fontWeight: 700 }}
          >
            {t('applicationLookup.filters')}
          </Typography>
          {scopes.length > 1 && (
            <TextField
              fullWidth
              label={t('applicationLookup.scope')}
              onChange={
                /**
                 * Applies the selected application access scope.
                 * @param event - The scope selection event
                 * @returns Nothing
                 */
                (event) => setScope(event.target.value as ApplicationScope)
              }
              select
              size="small"
              value={scope}
            >
              {scopes.map(
                /**
                 * Renders one permitted application scope.
                 * @param choice - The available scope
                 * @returns The scope menu item
                 */
                (choice) => (
                  <MenuItem key={choice} value={choice}>
                    {scopeLabels[choice]}
                  </MenuItem>
                ),
              )}
            </TextField>
          )}
          <TextField
            fullWidth
            label={t('applicationReview.filters.type')}
            onChange={
              /**
               * Filters the list by the selected application type.
               * @param event - The application type selection event
               * @returns Nothing
               */
              (event) => setType(event.target.value)
            }
            select
            size="small"
            slotProps={{
              select: { displayEmpty: true },
              inputLabel: { shrink: true },
            }}
            value={type}
          >
            <MenuItem value="">
              {t('applicationReview.filters.allTypes')}
            </MenuItem>
            {Object.entries(types).map(
              /**
               * Renders a type option from its value and display label.
               * @param options - The type value and its display label
               * @returns The application type menu item
               */
              ([value, label]) => (
                <MenuItem key={value} value={value}>
                  {label}
                </MenuItem>
              ),
            )}
          </TextField>
          <TextField
            fullWidth
            label={columnLabels.status}
            onChange={
              /**
               * Filters the list by the selected status.
               * @param event - The application status selection event
               * @returns Nothing
               */
              (event) => setStatus(event.target.value)
            }
            select
            size="small"
            slotProps={{
              select: { displayEmpty: true },
              inputLabel: { shrink: true },
            }}
            value={status}
          >
            <MenuItem value="">
              {t('applicationReview.filters.allStatuses')}
            </MenuItem>
            {Object.entries(statuses).map(
              /**
               * Renders a status option from its value and display label.
               * @param options - The status value and its display label
               * @returns The status menu item
               */
              ([value, label]) => (
                <MenuItem key={value} value={value}>
                  {label}
                </MenuItem>
              ),
            )}
          </TextField>
          <DateFilters
            onChange={
              /**
               * Applies the date selection and activates chronological sorting.
               * @param selection - The applied date filter and order
               * @returns Nothing
               */
              (selection) => {
                setDates(selection);
                setSortColumn('date');
              }
            }
            value={dates}
          />
          <Button
            fullWidth
            onClick={
              /**
               * Restores the default filters and newest-first ordering.
               * @returns Nothing
               */
              () => {
                setScope(scopes.includes('all') ? 'all' : 'mine');
                setType('');
                setStatus('');
                setQuery('');
                setSearch('');
                setSortColumn('date');
                setDates({ start: '', end: '', order: 'newest' });
              }
            }
            variant="outlined"
          >
            {t('applicationReview.filters.reset')}
          </Button>
        </Paper>
        <Paper
          aria-labelledby="results-heading"
          component="section"
          sx={cardStyles}
        >
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: 2.5,
              p: 3,
              alignItems: 'center',
              flexWrap: 'wrap',
              '@media (max-width: 850px)': {
                alignItems: 'stretch',
                flexDirection: 'column',
              },
            }}
          >
            <Box>
              <Typography component="h1" id="results-heading" variant="h5">
                {scopeLabels[scope]}
              </Typography>
              {loading && (
                <Typography color="text.secondary" role="status">
                  {t('applicationReview.list.loading')}
                </Typography>
              )}
            </Box>
            <Box
              component="form"
              onSubmit={
                /**
                 * Applies the submitted search text without navigating.
                 * @param event - The search form submission event
                 * @returns Nothing
                 */
                (event) => {
                  event.preventDefault();
                  setSearch(query.trim());
                }
              }
              sx={{
                display: 'flex',
                gap: 1,
                flex: 1,
                maxWidth: 390,
                '& .MuiTextField-root': { flex: 1 },
                '@media (max-width: 850px)': { maxWidth: 'none' },
              }}
            >
              <TextField
                onChange={
                  /**
                   * Updates the pending search text before submission.
                   * @param event - The search input event
                   * @returns Nothing
                   */
                  (event) => setQuery(event.target.value)
                }
                placeholder={t('applicationLookup.searchLabel')}
                size="small"
                slotProps={{
                  htmlInput: {
                    'aria-label': t('applicationLookup.searchLabel'),
                  },
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchOutlinedIcon fontSize="small" />
                      </InputAdornment>
                    ),
                  },
                }}
                sx={{
                  // Keep MUI's focused field border without the global input halo.
                  '#root & .MuiInputBase-input:focus-visible': {
                    outline: 'none',
                    boxShadow: 'none',
                  },
                }}
                value={query}
              />
              <Button type="submit" variant="contained">
                {t('applicationLookup.search')}
              </Button>
            </Box>
          </Box>
          {error ? (
            <Alert severity="error">
              {t('applicationLookup.loadError')}
              <Button
                onClick={
                  /**
                   * Reloads the page to retry the failed application request.
                   * @returns Nothing
                   */
                  () => window.location.reload()
                }
              >
                {t('applicationReview.retry')}
              </Button>
            </Alert>
          ) : (
            <Box
              aria-label={t('applicationLookup.listLabel')}
              onScroll={
                /**
                 * Aligns the rendered window with the scroll position.
                 * @param event - The list scroll event
                 * @returns Nothing
                 */
                (event) => {
                  setFirstRow(
                    Math.max(
                      0,
                      Math.floor(event.currentTarget.scrollTop / rowHeight),
                    ),
                  );
                }
              }
              ref={scrollRegion}
              role="region"
              sx={{
                maxHeight: `min(70vh, ${visibleRows * rowHeight + headerHeight}px)`,
                overflowY: 'auto',
                overflowAnchor: 'none',
              }}
              tabIndex={0}
            >
              <Box
                aria-rowcount={results.length + 1}
                component="table"
                sx={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  tableLayout: 'fixed',
                  fontSize: 14,
                  '& thead': {
                    position: 'sticky',
                    top: 0,
                    zIndex: 1,
                    bgcolor: '#f7f9fc',
                  },
                  '& thead tr': { height: headerHeight },
                  '& tbody tr[data-result]': {
                    height: rowHeight,
                    boxSizing: 'border-box',
                  },
                  '& tbody tr[inert] td': { p: 0, border: 0 },
                  '& th': {
                    bgcolor: '#f7f9fc',
                    textAlign: 'left',
                    color: '#616161',
                  },
                  '& td, & th': {
                    p: '8px 16px',
                    borderBottom: '1px solid #dce4ed',
                    overflowWrap: 'anywhere',
                  },
                  '& th:first-of-type': { width: '38%' },
                  '& th:last-child': { width: '4.5rem' },
                  '& th button': {
                    background: 'none',
                    border: 0,
                    color: 'inherit',
                    cursor: 'pointer',
                    font: 'inherit',
                    minHeight: 24,
                    minWidth: 24,
                    p: 0,
                    textAlign: 'left',
                  },
                  '& td:last-child': { textAlign: 'right' },
                  '& td strong': {
                    fontSize: 16,
                    display: '-webkit-box',
                    WebkitBoxOrient: 'vertical',
                    WebkitLineClamp: 2,
                    overflow: 'hidden',
                  },
                  '& tr:hover, & tr:focus-within': {
                    bgcolor: '#eef6ff',
                    boxShadow: 'inset 3px 0 #1562ad',
                  },
                  '@media (max-width: 850px)': {
                    display: 'block',
                    width: 'auto',
                    '& tbody, & tr, & td': { display: 'block', width: 'auto' },
                    '& thead': { display: 'block' },
                    '& thead tr': { display: 'flex', alignItems: 'center' },
                    '& thead th, & thead th:first-of-type': {
                      width: 'auto',
                      p: '0 8px',
                      border: 0,
                    },
                    '& thead th:last-child': { width: 0, p: 0 },
                    '& tbody tr[data-result]': {
                      borderBottom: '1px solid #dce4ed',
                      p: '12px',
                    },
                    '& td': { border: 0, p: '6px 12px' },
                    '& td[data-label]::before': {
                      content: 'attr(data-label) ": "',
                      color: '#616161',
                    },
                  },
                }}
              >
                <thead>
                  <tr>
                    {sortColumns.map(
                      /**
                       * Renders an accessible sorting control for one column.
                       * @param key - The sortable column key
                       * @returns The sortable table header
                       */
                      (key) => {
                        const active = sortColumn === key;
                        const direction = descending
                          ? 'descending'
                          : 'ascending';
                        const pointsDown = active ? descending : key === 'date';
                        return (
                          <th
                            aria-sort={active ? direction : undefined}
                            key={key}
                            scope="col"
                          >
                            <button
                              onClick={
                                /**
                                 * Selects the column or reverses its active order.
                                 * @returns Nothing
                                 */
                                () => {
                                  setSortColumn(key);
                                  if (key === 'date') {
                                    setDates({
                                      ...dates,
                                      order:
                                        active && descending
                                          ? 'oldest'
                                          : 'newest',
                                    });
                                  } else {
                                    setTextDescending(active && !descending);
                                  }
                                }
                              }
                              type="button"
                            >
                              {columnLabels[key]}{' '}
                              <Box
                                aria-hidden="true"
                                component="span"
                                sx={{
                                  display: 'inline-block',
                                  fontWeight: active ? 900 : 400,
                                  transform: pointsDown
                                    ? 'rotate(180deg)'
                                    : 'rotate(0deg)',
                                  '@media (prefers-reduced-motion: no-preference)':
                                    { transition: 'transform 150ms ease' },
                                }}
                              >
                                ↑
                              </Box>
                            </button>
                          </th>
                        );
                      },
                    )}
                    <th scope="col">
                      <Box component="span" sx={visuallyHidden}>
                        {t('applicationLookup.action')}
                      </Box>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {firstRow > 0 && (
                    <tr inert style={{ height: firstRow * rowHeight }}>
                      <td colSpan={4} />
                    </tr>
                  )}
                  {results.slice(firstRow, lastRow).map(
                    /**
                     * Renders an application at its position in the full list.
                     * @param item - The application to display
                     * @param index - Its position in the rendered window
                     * @returns The application row
                     */
                    (item, index) => (
                      <tr
                        aria-rowindex={firstRow + index + 2}
                        data-result
                        key={item.caseNumber}
                      >
                        <td>
                          <strong>{item.title || untitled}</strong>
                        </td>
                        <td data-label={columnLabels.date}>
                          {item.createdAt
                            ? dateFormatter.format(new Date(item.createdAt))
                            : t('applicationLookup.unknownDate')}
                        </td>
                        <td data-label={columnLabels.status}>
                          <Box
                            component="span"
                            sx={{
                              color: statusColors[item.status] ?? '#3d5267',
                              fontSize: 14,
                            }}
                          >
                            {statuses[item.status] ?? item.status}
                          </Box>
                        </td>
                        <td>
                          <Button
                            aria-label={t('applicationLookup.openCase', {
                              caseNumber: item.caseNumber,
                            })}
                            component={Link}
                            size="small"
                            sx={{
                              borderColor: 'primary.main',
                              minHeight: 32,
                              minWidth: '4.5rem',
                              whiteSpace: 'nowrap',
                            }}
                            to={getApplicationPath(
                              item.caseNumber,
                              isCaseWorker,
                            )}
                            variant="outlined"
                          >
                            {t('applicationLookup.open')} ›
                          </Button>
                        </td>
                      </tr>
                    ),
                  )}
                  {lastRow < results.length && (
                    <tr
                      inert
                      style={{ height: (results.length - lastRow) * rowHeight }}
                    >
                      <td colSpan={4} />
                    </tr>
                  )}
                </tbody>
              </Box>
            </Box>
          )}
          {!loading && !error && !results.length && (
            <Typography component="p" sx={{ p: 3 }}>
              {t('applicationLookup.noMatches')}
            </Typography>
          )}
        </Paper>
      </Box>
    </Box>
  );
}
