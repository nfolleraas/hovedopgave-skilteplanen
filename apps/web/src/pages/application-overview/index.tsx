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
} from '@mui/material';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import {
  type ApplicationScope,
  type ApplicationSummary,
  getApplicationScopes,
  listApplications,
} from '../../api/applicationLookup.api';
import { routes } from '../../app/router';
import DateFilters, {
  type DateSelection,
} from '../../components/ui/date-filters/date-filters';
import { visuallyHidden } from '../../components/ui/visuallyHidden';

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
  const [dates, setDates] = useState<DateSelection>({
    start: '',
    end: '',
    order: 'newest',
  });
  const [items, setItems] = useState<ApplicationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    void getApplicationScopes().then(
      (allowed) => {
        if (!active) return;
        setScopes(allowed);
        setScope(allowed.includes('all') ? 'all' : 'mine');
      },
      () => {
        if (active) {
          setError(true);
          setLoading(false);
        }
      },
    );
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!scopes.length) return;
    let active = true;
    setLoading(true);
    setError(false);
    void listApplications(scope).then(
      (data) => {
        if (active) {
          setItems(data);
          setLoading(false);
        }
      },
      () => {
        if (active) {
          setError(true);
          setLoading(false);
          setItems([]);
        }
      },
    );
    return () => {
      active = false;
    };
  }, [scope, scopes]);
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
       * Sorts applications by creation date with deterministic case-number ties.
       * @param a - The first application
       * @param b - The second application
       * @returns The selected chronological ordering
       */
      (a, b) => {
        if (!a.createdAt)
          return b.createdAt ? 1 : a.caseNumber.localeCompare(b.caseNumber);
        if (!b.createdAt) return -1;
        const difference = Date.parse(a.createdAt) - Date.parse(b.createdAt);
        return (
          (dates.order === 'newest' ? -difference : difference) ||
          a.caseNumber.localeCompare(b.caseNumber)
        );
      },
    );
  const heading = scope === 'all' ? 'Alle ansøgninger' : 'Mine ansøgninger';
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
            <Box aria-hidden="true" component="span" sx={{ color: '#1562ad' }}>
              ☷
            </Box>{' '}
            Filtre
          </Typography>
          <TextField
            disabled={scopes.length < 2}
            fullWidth
            label="Vis ansøgninger"
            onChange={(event) =>
              setScope(event.target.value as ApplicationScope)
            }
            select
            size="small"
            value={scope}
          >
            {(scopes.length ? scopes : ['mine']).map((choice) => (
              <MenuItem key={choice} value={choice}>
                {choice === 'all' ? 'Alle ansøgninger' : 'Mine ansøgninger'}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            fullWidth
            label="Ansøgningstype"
            onChange={(event) => setType(event.target.value)}
            select
            size="small"
            slotProps={{
              select: { displayEmpty: true },
              inputLabel: { shrink: true },
            }}
            value={type}
          >
            <MenuItem value="">Alle typer</MenuItem>
            {Object.entries(types).map(([value, label]) => (
              <MenuItem key={value} value={value}>
                {label}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            fullWidth
            label="Status"
            onChange={(event) => setStatus(event.target.value)}
            select
            size="small"
            slotProps={{
              select: { displayEmpty: true },
              inputLabel: { shrink: true },
            }}
            value={status}
          >
            <MenuItem value="">Alle statusser</MenuItem>
            {Object.entries(statuses).map(([value, label]) => (
              <MenuItem key={value} value={value}>
                {label}
              </MenuItem>
            ))}
          </TextField>
          <DateFilters onChange={setDates} value={dates} />
          <Button
            fullWidth
            onClick={() => {
              setScope(scopes.includes('all') ? 'all' : 'mine');
              setType('');
              setStatus('');
              setQuery('');
              setSearch('');
              setDates({ start: '', end: '', order: 'newest' });
            }}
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
              <Typography color="text.secondary" role="status">
                {loading
                  ? 'Henter ansøgninger…'
                  : `${results.length} ansøgninger`}
              </Typography>
            </Box>
            <Box
              component="form"
              onSubmit={(event) => {
                event.preventDefault();
                setSearch(query.trim());
              }}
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
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Søg på titel eller sagsnummer"
                size="small"
                slotProps={{
                  htmlInput: { 'aria-label': 'Søg på titel eller sagsnummer' },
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
              <Button onClick={() => window.location.reload()}>
                Prøv igen
              </Button>
            </Alert>
          ) : (
            <Box
              component="table"
              sx={{
                width: '100%',
                borderCollapse: 'collapse',
                tableLayout: 'fixed',
                fontSize: 14,
                '& th': {
                  bgcolor: '#f7f9fc',
                  textAlign: 'left',
                  color: '#616161',
                },
                '& td, & th': {
                  p: '18px 16px',
                  borderBottom: '1px solid #dce4ed',
                  overflowWrap: 'anywhere',
                },
                '& th:first-of-type': { width: '38%' },
                '& th:last-child': { width: 55 },
                '& td:last-child': { textAlign: 'right' },
                '& td strong': { fontSize: 16 },
                '& a': {
                  color: '#1562ad',
                  fontWeight: 600,
                  textDecoration: 'none',
                },
                '& tr:hover, & tr:focus-within': {
                  bgcolor: '#eef6ff',
                  boxShadow: 'inset 3px 0 #1562ad',
                },
                '@media (max-width: 850px)': {
                  display: 'block',
                  width: 'auto',
                  '& tbody, & tr, & td': { display: 'block', width: 'auto' },
                  '& thead': {
                    position: 'absolute',
                    clipPath: 'inset(50%)',
                    width: '1px',
                    height: '1px',
                    overflow: 'hidden',
                  },
                  '& tr': { borderBottom: '1px solid #dce4ed', p: '12px' },
                  '& td': { border: 0, p: '6px 12px' },
                  '& td[data-label]::before': {
                    content: 'attr(data-label) ": "',
                    color: '#616161',
                  },
                  '& td:last-child a': {
                    display: 'inline-flex',
                    minHeight: 32,
                    alignItems: 'center',
                  },
                },
              }}
            >
              <thead>
                <tr>
                  <th scope="col">Titel</th>
                  <th
                    aria-sort={
                      dates.order === 'newest' ? 'descending' : 'ascending'
                    }
                    scope="col"
                  >
                    Dato {dates.order === 'newest' ? '↓' : '↑'}
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <Box component="span" sx={visuallyHidden}>
                      Handling
                    </Box>
                  </th>
                </tr>
              </thead>
              <tbody>
                {results.map((item) => (
                  <tr key={item.caseNumber}>
                    <td>
                      <strong>{item.title || 'Ansøgning uden titel'}</strong>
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
                      <Link
                        aria-label={`Åbn ansøgning ${item.caseNumber}`}
                        to={`${routes.applicationDetails}?case=${encodeURIComponent(item.caseNumber)}`}
                      >
                        Åbn ›
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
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
