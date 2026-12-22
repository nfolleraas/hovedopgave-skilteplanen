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
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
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

const cardStyles = { borderRadius: '10px', boxShadow: '0 2px 12px #163a5f0d' };
const statusColors: Record<string, string> = {
  InProgress: '#1562ad',
  Approved: '#256029',
  Rejected: '#b32626',
};
const types: Record<string, string> = {
  RoadUsePermit: 'Vejtilladelse',
  RoadUsePermitEvent: 'Arrangement',
  ExcavationPermit: 'Gravetilladelse',
};
const statuses: Record<string, string> = {
  Draft: 'Kladde',
  InProgress: 'Under behandling',
  Approved: 'Godkendt',
  Rejected: 'Afvist',
  ChangeRequired: 'Ændringer påkrævet',
};
const untitled = 'Ansøgning uden titel';
const visibleRows = 10;
const overscan = 5;
const headerHeight = 48;
const sortColumns = [
  { key: 'title', label: 'Titel' },
  { key: 'date', label: 'Dato' },
  { key: 'status', label: 'Status' },
] as const;
type SortColumn = (typeof sortColumns)[number]['key'];

export const dateFormatter = new Intl.DateTimeFormat('da-DK', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Europe/Copenhagen',
});

/**
 * Displays authorized applications with combined search, filters and sorting.
 * @returns The responsive Danish application overview
 */
export default function ApplicationOverview() {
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
         * @returns Nothing
         */
        () => {
          if (active) {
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
         * @returns Nothing
         */
        () => {
          if (active) {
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
    [items, type, status, search, dates, sortColumn, descending, rowHeight],
  );

  const results = items
    .filter(
      /**
       * Applies the current type, status, search and inclusive date filters.
       * @param item - An authorized application summary
       * @returns Whether the summary matches every filter
       */
      (item) => {
        const date = item.createdAt
          ? new Intl.DateTimeFormat('sv-SE', {
              timeZone: 'Europe/Copenhagen',
            }).format(new Date(item.createdAt))
          : '';
        return (
          (!type || item.type === type) &&
          (!status || item.status === status) &&
          `${item.title} ${item.caseNumber}`
            .toLocaleLowerCase('da')
            .includes(search.toLocaleLowerCase('da')) &&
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
  const heading = scope === 'all' ? 'Alle ansøgninger' : 'Ansøgninger';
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
      <title>Ansøgninger | Skilteplanen</title>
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
            Filtre
          </Typography>
          {scopes.length > 1 && (
            <TextField
              fullWidth
              label="Vis ansøgninger"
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
                    {choice === 'all' ? 'Alle ansøgninger' : 'Ansøgninger'}
                  </MenuItem>
                ),
              )}
            </TextField>
          )}
          <TextField
            fullWidth
            label="Ansøgningstype"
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
            <MenuItem value="">Alle typer</MenuItem>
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
            label="Status"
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
            <MenuItem value="">Alle statusser</MenuItem>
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
            Nulstil filtre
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
                {heading}
              </Typography>
              {loading && (
                <Typography color="text.secondary" role="status">
                  Henter ansøgninger…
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
                placeholder="Søg på titel"
                size="small"
                slotProps={{
                  htmlInput: { 'aria-label': 'Søg på titel' },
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
                Søg
              </Button>
            </Box>
          </Box>
          {error ? (
            <Alert severity="error">
              Ansøgningerne kunne ikke hentes. Kontrollér, at du er logget ind,
              og prøv igen.
              <Button
                onClick={
                  /**
                   * Reloads the page to retry the failed application request.
                   * @returns Nothing
                   */
                  () => window.location.reload()
                }
              >
                Prøv igen
              </Button>
            </Alert>
          ) : (
            <Box
              aria-label="Ansøgningsliste"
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
                  '& th:last-child': { width: 64 },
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
                       * @param options - The column key and visible label
                       * @returns The sortable table header
                       */
                      ({ key, label }) => {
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
                              {label}{' '}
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
                        Handling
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
                        <td data-label="Dato">
                          {item.createdAt
                            ? dateFormatter.format(new Date(item.createdAt))
                            : 'Dato ukendt'}
                        </td>
                        <td data-label="Status">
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
                            aria-label={`Åbn ansøgning ${item.caseNumber}`}
                            component={Link}
                            size="small"
                            state={{ applicantView: !scopes.includes('all') }}
                            sx={{ borderColor: 'primary.main', minHeight: 32 }}
                            to={`${routePaths.applicationDetails}?case=${encodeURIComponent(item.caseNumber)}`}
                            variant="outlined"
                          >
                            Åbn ›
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
              Ingen ansøgninger matcher din søgning.
            </Typography>
          )}
        </Paper>
      </Box>
    </Box>
  );
}
